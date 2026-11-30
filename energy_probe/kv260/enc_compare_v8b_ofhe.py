"""Records per joule: V8b rev5 vs OpenFHE 1.5.1 (CPU), same definition (FPGA encrypt only, k=8, 30 s sustain,
first/last frame exact). Whole-board energy from the ESP32 + INA228 probe on the 12 V input (uncalibrated, K=1).

usage: python enc_compare_v8b_ofhe.py OUT REPS [--blocks] [--seed N] [--dry-cycles 2] [--sigma 0] [--scaling-bits 29]
  without --blocks  the 2026-11-23 protocol: V8b x REPS, then OpenFHE x1 x REPS, then OpenFHE x4 x REPS, one idle
                    window per board state
  with --blocks     REPS blocks; each block runs every configuration once in its usual board state (V8b loaded for
                    V8b, PL empty for OpenFHE), the two states in a random order drawn from the recorded seed. Every
                    idle window comes after a 30 s cool-down; after each load or unload the board state is checked
                    (/dev/edgefhe_v8b_dma present or absent, the active app recorded). Slow drift and steps then fall on
                    every configuration of a block alike, and analyze_compare.py gives a paired per-block CI. What is
                    not balanced: V8b always follows its own idle window, the second OpenFHE run of a block has no idle
                    window of its own, and the cool-down may leave a different heat tail after OpenFHE than after V8b
                    (this affects the net values, not the gross ones). A warm-up run of each configuration comes first
                    (warmup=true, no probe B/E, left out of the statistics). --dry-cycles loads and unloads V8b that
                    many times before anything is measured.
  --sigma / --scaling-bits are passed to openfhe_sustain (0 / 29 reproduce 2026-11-23; 4.5 / 30 match V8b); the values
                    the program reports are checked against them, so an old binary that ignores them stops the run.
The board states are those of the 2026-11-23 sessions, but the run order and the idle windows differ, so
`analyze_compare.py --sessions` does not pool the two protocols. The session is the unit of replication: run several
sessions (separate boots, preferably separate days) and compare them with `python analyze_compare.py --sessions DIR...`.

KV_PW must be in the environment; in PowerShell set it without echo and without the history file:
  $s = Read-Host 'KV260 password' -AsSecureString; $env:KV_PW = [Net.NetworkCredential]::new('', $s).Password
runs.json and probe.csv are rewritten after every window, so an aborted session keeps what it measured."""
import argparse, json, os, random, re, sys, threading, time
import serial
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kv_console import KV, stream

ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
ap.add_argument("out")
ap.add_argument("reps", type=int)
ap.add_argument("--blocks", action="store_true", help="interleaved blocks (see the module text)")
ap.add_argument("--seed", type=int, default=None)
ap.add_argument("--dry-cycles", type=int, default=2, help="--blocks: V8b load/unload cycles before measuring")
ap.add_argument("--sigma", type=float, default=0.0)
ap.add_argument("--scaling-bits", type=int, default=29)
A = ap.parse_args()
OUT, REPS, SECS = A.out, A.reps, 30
COOL, WARMUP = 30.0, 15.0           # --blocks: cool-down before every idle window; length of the warm-up runs
if os.path.isdir(OUT) and os.listdir(OUT):
    raise SystemExit(f"STOP the output folder {OUT} is not empty")
os.makedirs(OUT, exist_ok=True)
SEED = A.seed if A.seed is not None else int(time.time()) & 0x7FFFFFFF
pw = os.environ["KV_PW"]
probe = serial.Serial(); probe.port = "COM5"; probe.baudrate = 115200; probe.timeout = 1
probe.dtr = False; probe.rts = False; probe.open()          # do not toggle the ESP32 reset lines on open
lock = threading.Lock(); stop = threading.Event()
rows, esp_results = [], []
log = {"protocol": "blocks" if A.blocks else "contiguous", "seed": SEED if A.blocks else None, "events": [], "idle": [],
       "runs": [], "orders": [], "secs": SECS, "reps": REPS, "openfhe_args": {"sigma": A.sigma, "scaling_bits": A.scaling_bits},
       "env": {}}

def say(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)

def save():
    """write what has been measured so far (called after every window and at the end)"""
    with lock:
        snap = list(rows)
    tmp = os.path.join(OUT, "probe.csv.tmp")          # write, then rename: a kill during the write keeps the last copy
    with open(tmp, "w", newline="\n") as f:
        f.write("host_s,t_ms,V,I_mA,P_mW,E_J\n")
        for r in snap:
            f.write(f"{r[0]:.3f},{int(r[1])},{r[2]:.4f},{r[3]:.2f},{r[4]:.1f},{r[5]:.3f}\n")
    os.replace(tmp, os.path.join(OUT, "probe.csv"))
    log["esp_results"] = esp_results
    tmp = os.path.join(OUT, "runs.json.tmp")
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        json.dump(log, f, indent=1, ensure_ascii=False)
    os.replace(tmp, os.path.join(OUT, "runs.json"))

def quiet(fn, *a):
    """run fn; report and swallow any error (clean-up steps that must not stop the next one)"""
    try:
        return fn(*a)
    except Exception as e:
        say(f"{getattr(fn, '__name__', 'step')} failed:", e)

def probe_send(s):
    with lock:
        probe.write((s + "\n").encode())

def logger():
    while not stop.is_set():
        try:
            line = probe.readline().decode(errors="ignore").strip()
        except serial.SerialException as e:              # the probe went away: say so, do not die silently
            log["events"].append({"t": time.time(), "probe_error": str(e)})
            say("PROBE LOST:", e)
            return
        if not line:
            continue
        if line.startswith("# result"):
            esp_results.append({"t": time.time(), "line": line}); continue
        if line.startswith("#"):
            continue
        p = line.split(",")
        if len(p) == 5:
            try:
                r = [time.time()] + [float(x) for x in p]
            except ValueError:
                continue
            with lock:
                rows.append(r)

def probe_alive(sec):
    t0 = time.time(); b = b""
    while time.time() - t0 < sec:
        b += probe.read(4096)
        if b.count(b",") > 8: return True
    return False
if not probe_alive(2.0):
    probe.rts = True; time.sleep(0.15); probe.rts = False   # one normal reset (IO0 stays high)
    if not probe_alive(5.0): raise SystemExit("STOP probe on COM5 sends no data")
probe.reset_input_buffer()
threading.Thread(target=logger, daemon=True).start()
time.sleep(1)
kv = KV("COM6"); kv.login("ubuntu", pw)

def sudo():
    if not kv.sudo_refresh(pw):
        raise RuntimeError("sudo refused the password in KV_PW")

def stat():
    rc, out = kv.run("head -1 /proc/stat", 10)
    f = [int(x) for x in re.findall(r"cpu\s+((?:\d+\s+){6,}\d+)", out)[-1].split()]
    return sum(f), f[3] + f[4]

def util(a, b):
    return 1 - (b[1] - a[1]) / (b[0] - a[0])

TEMPS = ("for f in /sys/class/hwmon/hwmon*/temp*_input; do [ -r \"$f\" ] && echo \"$f $(cat $f)\"; done 2>/dev/null; true")

def temps():
    try:
        return kv.run(TEMPS, 10)[1][-300:]
    except RuntimeError:
        return None

def env():
    """the session's environment, once, before anything is loaded (every command reads /dev/null, never the tty)"""
    sudo()
    cmds = {
        "date_utc": "date -u +%Y-%m-%dT%H:%M:%SZ",
        "uptime_boot": "uptime; cat /proc/sys/kernel/random/boot_id",
        "cpufreq": "for c in 0 1 2 3; do d=/sys/devices/system/cpu/cpu$c/cpufreq; "
                   "echo cpu$c $(cat $d/scaling_governor $d/scaling_cur_freq 2>/dev/null); done",
        "apps": "sudo xmutil listapps </dev/null 2>&1 | grep -E ' [0-9]+,' | tail -n 8",
        "ethernet": "for i in /sys/class/net/eth*; do echo $(basename $i) $(cat $i/operstate); done",
        "temps": TEMPS,
        "sha256": "sha256sum ~/edgefhe-v8b-r5/test/board_enc_check ~/edgefhe-v8b-r5/scripts/*.sh "
                  "~/openfhe_bench/build/openfhe_sustain ~/.local/openfhe-v1.5.1/lib/libOPENFHE*.so </dev/null 2>&1",
        "openfhe_build": "grep -hE '^(CMAKE_BUILD_TYPE|WITH_NATIVEOPT|CMAKE_CXX_FLAGS)[:=]' /dev/null "
                         "~/openfhe_bench/build/CMakeCache.txt </dev/null 2>&1",
        "repo_commit": "git -C ~/EdgeFHE_repo rev-parse HEAD </dev/null 2>&1",
    }
    for k, c in cmds.items():
        try:
            log["env"][k] = kv.run(c, 30)[1][:4000]
        except RuntimeError as e:
            log["env"][k] = f"TIMEOUT {e}"[:300]
            raise                                          # the console is unusable for this session: stop here
    say("environment recorded:", ", ".join(log["env"]))

def must(cmd, marker, timeout):
    sudo()
    rc, out = kv.run(cmd, timeout)
    ok = marker in out
    log["events"].append({"t": time.time(), "cmd": cmd, "rc": rc, "ok": ok, "tail": out[-800:]})
    say(("OK  " if ok else "FAIL"), cmd[:70], "->", marker)
    if not ok:
        raise RuntimeError(f"{marker} missing:\n{out[-1500:]}")

def idle(label, state, block=None):  # label = baseline name used by the runs that follow
    probe_send(f"S{state}")
    a = stat(); t0 = time.time(); time.sleep(SECS); t1 = time.time(); b = stat()
    log["idle"].append({"version": label, "state": state, "block": block, "start": t0, "end": t1, "cpu": util(a, b)})
    say(f"idle {label}{'' if block is None else f' (block {block})'}: cpu {util(a, b) * 100:.1f}%")
    save()

def sustain(label, row, rep, cmd, pass_tag, baseline=None, kind="FPGA", block=None, warmup=False, secs=SECS):
    probe_send(f"SRUN {label} ({kind}){' warm-up' if warmup else ''}")
    info = {"version": label, "rep": rep, "block": block, "warmup": warmup, "lines": [], "baseline": baseline or label,
            "passed": False, "temp_before": temps()}
    def on_line(line, t):
        info["lines"].append(line)
        if line.startswith("SUSTAIN_BEGIN"):
            if not warmup:                    # warm-ups send no B/E: every probe result belongs to a measured run
                probe_send("B")
            info["t_begin"] = t
        elif "SUSTAIN_PASS" in line or "SUSTAIN_FAIL" in line:
            info["t_end"] = t
            kvs = dict(re.findall(r"(\w+)=([-\d.]+)", line))
            info["parsed"] = kvs; info["passed"] = pass_tag in line
            info["records"] = int(kvs["ciphertexts"]) * 2048 // 4
            if not warmup:
                probe_send(f"E{row},{label},{info['records']}")
    sudo()
    # CPU use sampled on the board 5 s to (secs - 5) s after start (inside the sustain loop)
    bg = "(sleep 5; head -1 /proc/stat > /tmp/cpu_a; sleep %d; head -1 /proc/stat > /tmp/cpu_b) & " % max(1, int(secs) - 10)
    try:
        info["rc"] = stream(kv, bg + cmd, secs + 120, on_line)
        rc, out = kv.run("sleep 1; cat /tmp/cpu_a /tmp/cpu_b", 15)
        g = [[int(x) for x in s.split()] for s in re.findall(r"cpu\s+((?:\d+\s+){6,}\d+)", out)][-2:]
        info["cpu"] = util((sum(g[0]), g[0][3] + g[0][4]), (sum(g[1]), g[1][3] + g[1][4])) if len(g) == 2 else None
    finally:
        info["temp_after"] = temps()
        log["runs"].append(info)
        save()
    say(f"{label} {'warm-up' if warmup else f'rep {rep}'}: passed={info['passed']} records={info.get('records')} "
        f"cpu {(info['cpu'] or 0) * 100:.1f}%")
    if not info["passed"]:
        raise RuntimeError(f"{label} run failed:\n" + "\n".join(info["lines"][-15:]))

V8B = "cd ~/edgefhe-v8b-r5 && sudo test/board_enc_check sustain {secs} 8"
OFHE = "cd ~/openfhe_bench && OMP_NUM_THREADS={t} ./build/openfhe_sustain {secs} 8 {t} " + f"{A.sigma:g} {A.scaling_bits}"

def board_state(expect_loaded):
    """after a load or unload: the V8b device node must be present (loaded) or absent (unloaded); the active app is
    recorded. The text markers of the board scripts alone do not prove the state."""
    sudo()
    _rc, out = kv.run("test -e /dev/edgefhe_v8b_dma && echo NODE_PRESENT || echo NODE_ABSENT; "
                      "sudo xmutil listapps </dev/null 2>&1 | grep ' 0,' | tail -n 1", 30)
    present = "NODE_PRESENT" in out
    log["events"].append({"t": time.time(), "board_state": out[-300:], "expect_loaded": expect_loaded})
    if present != expect_loaded:
        raise RuntimeError(f"board state is not {'V8b loaded' if expect_loaded else 'PL empty'}: {out[-300:]}")
    return out.strip().splitlines()[-1] if out.strip() else ""

def load_v8b():
    probe_send("SLOADING V8b")
    must("cd ~/edgefhe-v8b-r5 && bash scripts/02_load_pl.sh 2>&1 | tail -n 4", "V8B_R5_PL_LOADED_AFI_PROVIDER_APPLIED", 180)
    must("cd ~/edgefhe-v8b-r5 && bash scripts/04_insmod.sh 2>&1 | tail -n 4", "V8B_PROXY_READY", 60)
    return board_state(True)

def unload_v8b():
    must("cd ~/edgefhe-v8b-r5 && bash scripts/99_unload.sh 2>&1 | tail -n 3", "V8B_R5_UNLOADED", 60)
    return board_state(False)

def run_v8b(rep, block=None, warmup=False, secs=SECS):
    sustain("V8b", 0, rep, V8B.format(secs=int(secs)), "V8B_BOARD_SUSTAIN_PASS", block=block, warmup=warmup, secs=secs)

def run_ofhe(t, rep, block=None, warmup=False, secs=SECS):
    sustain(f"OpenFHE{t}", 1 if t == 1 else 2, rep, OFHE.format(t=t, secs=int(secs)), "OPENFHE_SUSTAIN_PASS",
            baseline="OpenFHE", kind=f"CPU x{t}", block=block, warmup=warmup, secs=secs)
    # the parameters the program used, not only the ones asked for: an old binary ignores the extra arguments
    head = next((l for l in log["runs"][-1]["lines"] if "sigma=" in l and "scaling_bits=" in l), "")
    got = dict(re.findall(r"(sigma|scaling_bits)=([\d.]+)", head))
    want_sigma = A.sigma if A.sigma > 0 else 3.19
    log["runs"][-1]["openfhe_actual"] = got or "no parameter line (binary older than 2026-11-30: sigma 3.19, 29 bits)"
    if not got and A.sigma == 0 and A.scaling_bits == 29:
        return                                  # an old binary runs exactly the defaults that were asked for
    if not got or abs(float(got["sigma"]) - want_sigma) > 0.01 or int(got["scaling_bits"]) != A.scaling_bits:
        save()
        raise RuntimeError(f"openfhe_sustain did not report the requested parameters (sigma {want_sigma}, scaling bits "
                           f"{A.scaling_bits}): {head or 'no parameter line; rebuild ~/openfhe_bench'}")

try:
    env()
    say("active app before:", (log["env"].get("apps") or "?").strip().splitlines()[-1:])
    if not A.blocks:
        # ---- the 2026-11-23 protocol ----
        load_v8b()
        idle("V8b", "IDLE (V8b loaded)")
        for r in range(1, REPS + 1):
            run_v8b(r)
        unload_v8b()
        idle("OpenFHE", "IDLE (PL empty)")
        for r in range(1, REPS + 1):
            run_ofhe(1, r)
        for r in range(1, REPS + 1):
            run_ofhe(4, r)
    else:
        rng = random.Random(SEED)
        say(f"blocks: {REPS}, seed {SEED}, dry load/unload cycles {A.dry_cycles}")
        for _ in range(max(0, A.dry_cycles)):       # the repeated transition, exercised before anything is measured
            load_v8b(); unload_v8b()
        load_v8b()
        run_v8b(0, block=0, warmup=True, secs=WARMUP)
        unload_v8b()
        run_ofhe(4, 0, block=0, warmup=True, secs=WARMUP)
        run_ofhe(1, 0, block=0, warmup=True, secs=WARMUP)
        loaded = False
        for b in range(1, REPS + 1):
            states = rng.sample(["V8b", "OpenFHE"], 2)
            ofhe = rng.sample([4, 1], 2)
            log["orders"].append({"block": b, "states": states, "openfhe_threads": ofhe})
            say(f"block {b}/{REPS}: {' → '.join(states)} (OpenFHE x{ofhe[0]} then x{ofhe[1]})")
            for st in states:
                if st == "V8b":
                    if not loaded:
                        load_v8b(); loaded = True
                    time.sleep(COOL)
                    idle("V8b", "IDLE (V8b loaded)", block=b)
                    run_v8b(b, block=b)
                else:
                    if loaded:
                        unload_v8b(); loaded = False
                    time.sleep(COOL)
                    idle("OpenFHE", "IDLE (PL empty)", block=b)
                    for t in ofhe:
                        run_ofhe(t, b, block=b)
        if loaded:
            unload_v8b()
finally:
    try:
        quiet(probe_send, "SRESTORING default app")            # the restore does not depend on the probe
        sudo()
        rc, out = kv.run("bash ~/edgefhe-v8b-r5/scripts/99_unload.sh >/dev/null 2>&1; "
                         "lsmod | grep -q '^u_dma_buf' && sudo rmmod u_dma_buf; sudo xmutil unloadapp </dev/null >/dev/null 2>&1; "
                         "sudo xmutil loadapp k26-starter-kits </dev/null 2>&1 | tail -n 1; "
                         "sudo xmutil listapps </dev/null | grep ' 0,'", 120)
        log["restore"] = out[-500:]
        log["restore_ok"] = "loaded to slot 0" in out
        say("restore:", "OK" if log["restore_ok"] else "CHECK THE BOARD", "|", out.strip().splitlines()[-1] if out.strip() else "?")
        quiet(probe_send, "SIDLE (default app)")
    except Exception as e:
        log["restore"] = f"FAILED {type(e).__name__}: {e}"[:300]; log["restore_ok"] = False
        say("RESTORE FAILED, restore the default app by hand:", e)
    finally:
        time.sleep(1); stop.set(); time.sleep(1.2)
        save()                                                 # first the data, then the ports
        say("saved", OUT, "rows", len(rows))
        quiet(kv.logout)
        quiet(probe.close)
