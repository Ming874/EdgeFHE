"""Reproducible security estimate of the V8b rev5 parameters with the lattice-estimator (Albrecht et al.), run by
run_estimate.sh inside the sagemath/sagemath container. The output (estimate_v8b.json and the log) is what the
security statement of the V8b documents should cite, instead of the unreproducible "128.77 bits".

Instances (v8b_rev5/docs/PARAMETERS_zh-TW.md):
  keygen      b = -a*s + e: secret s uniform ternary, n = 4096 samples, error discrete Gaussian sigma 4.5
  encryption  c0 = b*u + e0 + m, c1 = a*u + e1: secret u uniform ternary, 2n samples, the same error
  q           the exact product of the three primes (log2 q = 88.606), not 2^88.6
Calibration  the HE Standard 128-bit classical boundary point for n = 4096 (log2 q = 109, ternary secret, sigma 3.2);
             an estimate near 128 bits there shows that the cost models are applied the way the standard applied them.
Cost models  MATZOV (the estimator's default) and ADPS16 (core-SVP, a lower-bound style reference). Every attack the
             estimator runs is reported with its rop and beta.

usage (inside the container): sage -python estimate_v8b.py OUT.json"""
import json, math, sys, time

from estimator import LWE, ND, RC

Q = 998244353 * 1004535809 * 469762049
N = 4096
CASES = [
    ("v8b_keygen", LWE.Parameters(n=N, q=Q, Xs=ND.Uniform(-1, 1), Xe=ND.DiscreteGaussian(4.5), m=N, tag="v8b_keygen")),
    ("v8b_encryption", LWE.Parameters(n=N, q=Q, Xs=ND.Uniform(-1, 1), Xe=ND.DiscreteGaussian(4.5), m=2 * N,
                                      tag="v8b_encryption")),
    ("he_standard_128_boundary", LWE.Parameters(n=N, q=2 ** 109, Xs=ND.Uniform(-1, 1), Xe=ND.DiscreteGaussian(3.2),
                                                m=N, tag="he_standard_128_boundary")),
]
MODELS = [("MATZOV", RC.MATZOV), ("ADPS16", RC.ADPS16)]


def bits(x):
    return float(math.log2(x)) if x and x > 0 else None


def main(out):
    result = {"log2_q": math.log2(Q), "q": str(Q), "n": N, "models": [m for m, _ in MODELS], "cases": {}}
    for name, params in CASES:
        result["cases"][name] = {}
        for mname, model in MODELS:
            t0 = time.time()
            est = LWE.estimate(params, red_cost_model=model, jobs=4)
            row = {}
            for attack, cost in est.items():
                row[attack] = {"log2_rop": bits(cost.get("rop")), "beta": int(cost["beta"]) if "beta" in cost else None}
            best = min((v["log2_rop"] for v in row.values() if v["log2_rop"] is not None), default=None)
            result["cases"][name][mname] = {"attacks": row, "min_log2_rop": best, "seconds": round(time.time() - t0, 1)}
            print(f"ESTIMATE {name} {mname}: min {best:.1f} bits", flush=True)
    with open(out, "w") as f:
        json.dump(result, f, indent=1)
    print("written", out)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "estimate_v8b.json")
