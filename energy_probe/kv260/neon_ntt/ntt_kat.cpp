// Known-answer test of the NEON NTT (ntt_neon.hpp) against two references:
//   * the frozen Plan::transform (frozen_sdk core.cpp): the independent reference (the product's v5 self-test compares
//     fast::Ntt with itself and cannot catch an error in a shared kernel)
//   * the product's scalar fast::Ntt::transform
// for the three primes, forward and inverse, random canonical inputs plus edge inputs (all 0, all 1, all q-1, a single
// 1, alternating 0/q-1). On a host without NEON (x86) only the scalar kernel is checked. Timing is not done here: the
// ARM baseline is measured with the partition tools (same flags, pinning and probe energy as the other modules).
//
// build from the repository root (KV260, any aarch64 Linux, or x86 for the scalar check), one command line:
//   g++ -O3 -fno-fast-math -std=c++17 energy_probe/kv260/neon_ntt/ntt_kat.cpp
//       v8b_rev5/software/client/vendor/frozen_sdk/src/client/baseline/core.cpp -Ienergy_probe/kv260/neon_ntt
//       -Iv8b_rev5/software/client/vendor/application/native
//       -Iv8b_rev5/software/client/vendor/frozen_sdk/src/client/baseline -o ntt_kat -lpthread
//   (on a PC: aarch64-linux-gnu-g++ ... -static, then qemu-aarch64 ./ntt_kat)
// run:  ./ntt_kat [random vectors per prime and direction = 2000]
#include "ntt_neon.hpp"
#include <algorithm>
#include <cstdio>
#include <cstdlib>
#include <random>
#include <vector>

using namespace edgefhe;

int main(int argc, char** argv) {
    const int vectors = argc > 1 ? std::max(1, std::atoi(argv[1])) : 2000;
    fast::NttSet set;
    std::mt19937_64 rng(20261130);
    long checked = 0, bad_scalar = 0, bad_neon = 0;
#if defined(__aarch64__)
    const bool have_neon = true;
#else
    const bool have_neon = false;
#endif
    for (size_t l = 0; l < 3; l++) {
        const uint32_t q = primes[l];
        std::vector<Poly> inputs;
        for (uint32_t c : {0u, 1u, q - 1}) inputs.emplace_back(degree, c);
        Poly one(degree, 0); one[0] = 1; inputs.push_back(one);
        Poly alt(degree); for (size_t i = 0; i < degree; i++) alt[i] = i % 2 ? q - 1 : 0; inputs.push_back(alt);
        for (int k = 0; k < vectors; k++) { Poly x(degree); for (auto& v : x) v = uint32_t(rng() % q); inputs.push_back(x); }
        for (bool inverse : {false, true}) {
            for (const Poly& x : inputs) {
                const Poly ref = set.plans[l].transform(x, inverse);
                Poly s = x; set.ntt[l].transform(s.data(), inverse);
                ++checked;
                if (s != ref && ++bad_scalar <= 3) std::printf("scalar MISMATCH q=%u inverse=%d\n", q, int(inverse));
#if defined(__aarch64__)
                Poly v = x; fast::neon::transform(set.ntt[l], v.data(), inverse);
                if (v != ref && ++bad_neon <= 3) std::printf("NEON MISMATCH q=%u inverse=%d\n", q, int(inverse));
#endif
            }
        }
    }
    std::printf("NTT_KAT transforms=%ld scalar_mismatch=%ld neon_mismatch=%ld neon=%s\n", checked, bad_scalar, bad_neon,
                have_neon ? "checked" : "not built (no aarch64)");
    const bool ok = bad_scalar == 0 && bad_neon == 0;
    std::printf(ok ? "NTT_KAT_PASS\n" : "NTT_KAT_FAIL\n");
    return ok ? 0 : 1;
}
