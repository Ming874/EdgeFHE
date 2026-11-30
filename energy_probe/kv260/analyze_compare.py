"""Records per joule from one session of enc_compare_v8b_ofhe.py (summary.json and power_trace.png), or the comparison
of several sessions.

usage: python analyze_compare.py DIR                 one session -> DIR/summary.json, DIR/power_trace.png
       python analyze_compare.py --sessions DIR...   several analysed sessions (each with summary.json)

Per run: gross rec/J = records / (mean power over the run x seconds); net rec/J subtracts the idle power of the run's
board state, from the idle window of the same block (protocol "blocks") or the one window of the state ("contiguous",
the 2026-11-23 protocol). Warm-up runs and runs without a PASS line are left out; a run whose window holds fewer than
80% of the expected probe samples is reported and left out too.
Protocol "blocks": summary.json["blocks"] holds, per ratio, the per-block values and a 95% CI from t(n_blocks - 1) on
the log ratios (paired by block; each block's net ratio uses that block's idle windows, so the idle variation is in
the spread). Protocol "contiguous" has no blocks; the per-run CI in make_report.py assumes independent runs.
--sessions: the session is the unit of replication. It refuses sessions of different protocols or OpenFHE arguments.
With two sessions it reports both values and a Welch test of their difference (log scale); with three or more, the
mean with a t(n - 1) CI and the 95% prediction interval for one further session."""
import json, math, os, re, sys, statistics as st
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
TARGET, PROBE_HZ = "V8b", 10.0


def session(d):
    log = json.load(open(os.path.join(d, "runs.json"), encoding="utf-8"))
    rows = [list(map(float, l.split(","))) for l in open(os.path.join(d, "probe.csv")).read().splitlines()[1:]]

    def mean_p(a, b):
        ps = [r[4] / 1000 for r in rows if a <= r[0] <= b]
        return (st.mean(ps) if ps else float("nan")), len(ps)

    idle, idle_by = {}, {}
    for w in log["idle"]:
        a, b = w["start"] + 2, w["end"] - 1
        p, n = mean_p(a, b)
        short = n < 0.8 * PROBE_HZ * (b - a)                 # the probe dropped out: no baseline from this window
        if short:
            p = float("nan")
        idle_by[(w["version"], w.get("block"))] = p
        if not short:
            idle.setdefault(w["version"], []).append(p)
        print(f"idle {w['version']:12s}{'' if w.get('block') is None else ' block %-3s' % w['block']} {p:.3f} W  "
              f"(n={n}, CPU {w['cpu'] * 100:.1f}%){'  LEFT OUT: too few probe samples' if short else ''}")
    esp = [re.findall(r"result (\S+) records=(\d+) E_J=([\d.]+) rec_per_J=([\d.]+)", e["line"])[0]
           for e in log.get("esp_results", [])]
    out, dropped = [], []
    print(f"\n{'version':9s} rep  sec    records   rec/s    P_run  P_idle  rec/J(gross) rec/J(net) ESP32 rec/J  CPU")
    for i, r in enumerate(log["runs"]):
        if r.get("warmup"):
            continue
        if r.get("passed") is not True or "parsed" not in r:
            dropped.append((r["version"], r.get("rep"), "no PASS line")); continue
        sec = float(r["parsed"]["seconds"]); a = r["t_begin"]; b = a + sec
        p, n = mean_p(a + 0.3, b - 0.3)
        if n < 0.8 * PROBE_HZ * (sec - 0.6):
            dropped.append((r["version"], r.get("rep"), f"{n} probe samples")); continue
        label = r.get("baseline", r["version"])
        pi = idle_by.get((label, r.get("block")), idle_by.get((label, None)))
        e = p * sec
        g = r["records"] / e; net = r["records"] / ((p - pi) * sec)
        k = sum(1 for q in log["runs"][:i] if q["version"] == r["version"] and not q.get("warmup"))
        ej = [x for x in esp if x[0] == r["version"]]
        espv = float(ej[k][3]) if k < len(ej) and int(ej[k][1]) == r["records"] else float("nan")
        cpu = r.get("cpu") if r.get("cpu") is not None else float("nan")
        out.append({"version": r["version"], "rep": r["rep"], "block": r.get("block"), "sec": sec, "records": r["records"],
                    "rec_s": r["records"] / sec, "P_run": p, "P_idle": pi, "E_J": e, "rpj_gross": g, "rpj_net": net,
                    "esp_rpj": espv, "cpu": cpu,
                    "ms_frame": float(r["parsed"].get("mean_ioctl_ms") or r["parsed"].get("mean_frame_ms")
                                      or float(r["parsed"].get("mean_ct_ms", "nan")) * float(r["parsed"].get("k", 8)))})
        print(f"{r['version']:9s} {r['rep']:3d} {sec:6.2f} {r['records']:9d} {r['records']/sec:8.0f} {p:7.3f} {pi:7.3f} "
              f"{g:12.0f} {net:10.0f} {espv:11.0f} {cpu*100:5.1f}%")
    for v, rep, why in dropped:
        print(f"LEFT OUT {v} rep {rep}: {why}")
    print()
    summ = {}
    for v in dict.fromkeys(o["version"] for o in out):
        xs = [o for o in out if o["version"] == v]
        def f(k):                                     # finite values only: a missing probe result is NaN
            v = [o[k] for o in xs if isinstance(o[k], (int, float)) and math.isfinite(o[k])]
            return (st.mean(v) if v else float("nan"), st.stdev(v) if len(v) > 1 else 0)
        summ[v] = {k: f(k) for k in ("rec_s", "P_run", "rpj_gross", "rpj_net", "esp_rpj", "cpu", "ms_frame")}
        s = summ[v]
        print(f"{v:9s} n={len(xs)}  rec/s {s['rec_s'][0]:.0f}±{s['rec_s'][1]:.0f}  P_run {s['P_run'][0]:.3f}±{s['P_run'][1]:.3f} W  "
              f"rec/J gross {s['rpj_gross'][0]:.0f}±{s['rpj_gross'][1]:.0f}  net {s['rpj_net'][0]:.0f}±{s['rpj_net'][1]:.0f}  "
              f"ESP32 {s['esp_rpj'][0]:.0f}  CPU {s['cpu'][0]*100:.1f}%  frame {s['ms_frame'][0]:.3f} ms")
    vs = list(summ)
    if TARGET in summ:
        for b in [v for v in vs if v != TARGET]:
            print(f"\nratio {TARGET}/{b}: gross {summ[TARGET]['rpj_gross'][0]/summ[b]['rpj_gross'][0]:.2f}x  "
                  f"net {summ[TARGET]['rpj_net'][0]/summ[b]['rpj_net'][0]:.2f}x  "
                  f"throughput {summ[TARGET]['rec_s'][0]/summ[b]['rec_s'][0]:.2f}x  "
                  f"power {summ[TARGET]['P_run'][0]/summ[b]['P_run'][0]:.3f}x")
    # OpenFHE parameters as the program reported them (an old binary ignores the requested ones; see enc_compare)
    actual = [r.get("openfhe_actual") for r in log["runs"] if isinstance(r.get("openfhe_actual"), dict)]
    args = ({"sigma": round(float(actual[0]["sigma"]), 2), "scaling_bits": int(actual[0]["scaling_bits"])} if actual
            else {"sigma": 3.19, "scaling_bits": 29})       # sessions before 2026-11-30: the binary's defaults
    temps = [int(x) / 1000 for r in log["runs"] for k in ("temp_before", "temp_after")
             for x in re.findall(r"temp\d*_input (\d+)", r.get(k) or "")]
    if temps:
        print(f"board temperatures during the runs: {min(temps):.1f}–{max(temps):.1f} °C")
    result = {"protocol": log.get("protocol", "contiguous"), "seed": log.get("seed"), "openfhe_args": args,
              "runs": out, "idle_W": {k: st.mean(v) for k, v in idle.items()}, "left_out": dropped,
              "temperature_C": [min(temps), max(temps)] if temps else None}
    if result["protocol"] == "blocks":
        result["blocks"] = paired_blocks(out)
    json.dump(result, open(os.path.join(d, "summary.json"), "w", newline="\n"), indent=1)
    plot(d, log, rows)


def paired_blocks(out):
    from scipy import stats
    blocks = sorted({o["block"] for o in out if o["block"]})
    res = {"n_blocks": len(blocks)}
    print(f"\npaired by block ({len(blocks)} blocks; 95% CI from t on the log ratios)")
    for other in sorted({o["version"] for o in out} - {TARGET}):
        entry = {}
        for kind, key in (("gross", "rpj_gross"), ("net", "rpj_net"), ("speed", "rec_s")):
            per = []
            for b in blocks:
                t = [o[key] for o in out if o["block"] == b and o["version"] == TARGET]
                u = [o[key] for o in out if o["block"] == b and o["version"] == other]
                if t and u and math.isfinite(t[0]) and math.isfinite(u[0]) and t[0] > 0 and u[0] > 0:
                    per.append(t[0] / u[0])
            if len(per) >= 2:
                logs = [math.log(x) for x in per]
                m, s = st.mean(logs), st.stdev(logs)
                h = stats.t.ppf(0.975, len(logs) - 1) * s / math.sqrt(len(logs))
                tv = m / (s / math.sqrt(len(logs))) if s > 0 else float("inf")
                p = float(2 * stats.t.sf(abs(tv), len(logs) - 1))     # paired t test of log ratio = 0 (ratio = 1)
                d = [x - m for x in logs]
                r1 = sum(a * b for a, b in zip(d, d[1:])) / sum(x * x for x in d) if len(d) > 2 and s > 0 else 0.0
                entry[kind] = {"ratio": math.exp(m), "ci95": [math.exp(m - h), math.exp(m + h)], "p": p,
                               "lag1_autocorr": r1, "per_block": per}
                print(f"   {TARGET}/{other:9s} {kind:5s} {math.exp(m):.3f} [{math.exp(m - h):.3f}, {math.exp(m + h):.3f}]  "
                      f"per block {', '.join(f'{x:.3f}' for x in per)}"
                      + (f"  lag-1 autocorrelation {r1:.2f}: the CI is too narrow" if r1 > 0.2 else ""))
        res[f"{TARGET}/{other}"] = entry
    if len(blocks) < 5:
        print("   fewer than 5 blocks: the CI is wide and itself uncertain")
    return res


def sessions(dirs):
    from scipy import stats
    S = [(os.path.basename(os.path.normpath(d)), json.load(open(os.path.join(d, "summary.json"), encoding="utf-8")))
         for d in dirs]
    keys = {(s.get("protocol", "contiguous"), json.dumps(s.get("openfhe_args", {"sigma": 0.0, "scaling_bits": 29}),
                                                          sort_keys=True)) for _n, s in S}
    if len(keys) > 1:
        raise SystemExit("SESSIONS_REFUSED the sessions differ in protocol or OpenFHE arguments: %s" % sorted(keys))
    print(f"{len(S)} sessions, protocol {keys.pop()[0]}; the session is the unit of replication")
    for other in ("OpenFHE4", "OpenFHE1"):
        for kind, key in (("gross", "rpj_gross"), ("speed", "rec_s")):
            vals = []
            for name, s in S:
                t = [r[key] for r in s["runs"] if r["version"] == TARGET]
                u = [r[key] for r in s["runs"] if r["version"] == other]
                if len(t) > 1 and len(u) > 1:
                    lr = math.log(st.mean(t) / st.mean(u))
                    va = (st.stdev(t) / st.mean(t)) ** 2 / len(t)          # delta method on the log ratio
                    vb = (st.stdev(u) / st.mean(u)) ** 2 / len(u)
                    df = (va + vb) ** 2 / (va ** 2 / (len(t) - 1) + vb ** 2 / (len(u) - 1))   # Welch-Satterthwaite
                    vals.append((name, lr, math.sqrt(va + vb), df))
            if not vals:
                continue
            print(f"\n{TARGET}/{other} {kind}: " + ", ".join(f"{n} {math.exp(lr):.3f}" for n, lr, _se, _df in vals))
            if len(vals) == 2:
                (_a, la, sa, da), (_b, lb, sb, db) = vals
                tval = (la - lb) / math.sqrt(sa ** 2 + sb ** 2)
                df = (sa ** 2 + sb ** 2) ** 2 / (sa ** 4 / da + sb ** 4 / db)      # Welch-Satterthwaite
                print(f"   two sessions: difference {math.exp(la - lb) * 100 - 100:+.2f}%, Welch t={tval:.2f}, "
                      f"df={df:.1f}, p={2 * stats.t.sf(abs(tval), df):.3f} (do the sessions agree within their own run "
                      f"noise? a step in the board power during one session also shows up here); no CI over two sessions")
            elif len(vals) >= 3:
                logs = [lr for _n, lr, _se, _df in vals]
                n, m, s = len(logs), st.mean(logs), st.stdev(logs)
                tq = stats.t.ppf(0.975, n - 1)
                ci = (math.exp(m - tq * s / math.sqrt(n)), math.exp(m + tq * s / math.sqrt(n)))
                pi = (math.exp(m - tq * s * math.sqrt(1 + 1 / n)), math.exp(m + tq * s * math.sqrt(1 + 1 / n)))
                print(f"   mean {math.exp(m):.3f}, 95% CI [{ci[0]:.3f}, {ci[1]:.3f}], 95% prediction interval for one "
                      f"more session [{pi[0]:.3f}, {pi[1]:.3f}], between-session SD {s * 100:.2f}% (log)")


def plot(d, log, rows):
    import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
    fig, ax = plt.subplots(figsize=(11, 3.8)); t0 = rows[0][0]
    ax.plot([r[0] - t0 for r in rows], [r[4] / 1000 for r in rows], lw=0.7, color="#1f5fbf")
    col = {"V8b": "#e67e22", "edgefhe2": "#2e7d32", "OpenFHE1": "#7b1fa2", "OpenFHE4": "#c2185b"}
    for w in log["idle"]:
        ax.axvspan(w["start"] - t0, w["end"] - t0, color="#9e9e9e", alpha=0.15)
    for r in log["runs"]:
        if "t_begin" in r and "parsed" in r:
            ax.axvspan(r["t_begin"] - t0, r["t_begin"] + float(r["parsed"]["seconds"]) - t0,
                       color=col.get(r["version"], "#888"), alpha=0.08 if r.get("warmup") else 0.2)
    ax.set_xlabel("time (s)"); ax.set_ylabel("12 V input power (W)"); ax.grid(alpha=0.3)
    ax.set_title("grey = idle, orange = V8b, green = edgefhe2, purple = OpenFHE x1, pink = OpenFHE x4 (pale = warm-up)")
    fig.tight_layout(); fig.savefig(os.path.join(d, "power_trace.png"), dpi=110); print("plot saved")


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--sessions":
        sessions(sys.argv[2:])
    else:
        session(sys.argv[1])
