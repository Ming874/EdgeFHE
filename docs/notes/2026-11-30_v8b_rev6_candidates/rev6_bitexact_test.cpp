// Bit-exactness tests of two V8b rev6 candidates against the rev5 arithmetic (v8b_rev5/hardware/hls/v8b.cpp).
// Plain C++17, no HLS headers: it checks the arithmetic only. DSP counts, latency and timing need csynth/Vivado.
//
//   A9  Proth-form Montgomery multiplier. Every rev5 prime is q = c*2^k + 1 with k >= 16, so -q^-1 mod 2^32 = q - 2
//       (q*(2-q) = 1 - c^2*2^(2k) = 1 mod 2^32). Then m = -p*q^-1 = c*p_lo*2^k - p_lo (mod 2^32) needs only the low
//       32-k bits of c*p_lo, m*q = (m*c)<<k + m needs a shift-add by the small constant c, and the low half of p + m*q
//       is 0 with a carry exactly when p_lo != 0, so t = p_hi + (m*q)_hi + [p_lo != 0]. rev5 (v8b.cpp:41-51) uses three
//       DSP multipliers per Montgomery product (32x32, 32x32 low, 32x32); the candidate keeps only the a*b product.
//   A6  NTT address arithmetic without dividers. ct_stage/gs_stage (v8b.cpp:385-387, 426-428) compute j0, a0, a1 and
//       the twiddle index with signed '/' and '%' by len = 2^s; the routed design instantiates sdiv/urem/udiv cores for
//       them (hierarchical.rpt:316-321, 349-351). With len a power of two and every value non-negative, shifts and
//       masks give the same numbers.
//
// build and run (any x86-64 or aarch64 Linux with g++):  g++ -O2 -std=c++17 rev6_bitexact_test.cpp -o t && ./t
#include <cstdint>
#include <cstdio>
#include <cstdlib>

typedef uint32_t u32;
typedef uint64_t u64;
typedef unsigned __int128 u128;

struct Prime { u32 q, qp, c; int k; };
// q, qp = -q^-1 mod 2^32 and the Proth form, from v8b_rev5/hardware/hls/v8_tables.hpp (V8_Q, V8_QP)
static const Prime PRIMES[3] = {
    {998244353u, 998244351u, 119u, 23},      // 119 * 2^23 + 1
    {1004535809u, 1004535807u, 479u, 21},    // 479 * 2^21 + 1
    {469762049u, 469762047u, 7u, 26},        // 7 * 2^26 + 1
};

// rev5: v8b.cpp:41-51, with the 65-bit sum of the HLS code as a 128-bit integer
static u32 mont_rev5(u32 a, u32 b, u32 q, u32 qp) {
    const u64 p = u64(a) * b;
    const u32 m = u32(p) * qp;
    const u64 mq = u64(m) * q;
    const u128 t = (u128(p) + mq) >> 32;
    return t >= q ? u32(t - q) : u32(t);
}

// multiplication by the small constant c as the shift-adds the HLS code would use
static u64 mul_c(u64 x, u32 c) {
    switch (c) {
        case 119: return (x << 7) - (x << 3) - x;   // 128 - 8 - 1
        case 479: return (x << 9) - (x << 5) - x;   // 512 - 32 - 1
        case 7: return (x << 3) - x;                // 8 - 1
    }
    std::abort();
}

// candidate A9
static u32 mont_proth(u32 a, u32 b, const Prime& P) {
    const u64 p = u64(a) * b;                                   // the one full multiplier left
    const u32 plo = u32(p), phi = u32(p >> 32);
    const u32 mask = (1u << (32 - P.k)) - 1;
    const u32 m = (u32(mul_c(plo & mask, P.c) & mask) << P.k) - plo;   // c*p_lo*2^k - p_lo  (mod 2^32)
    const u64 mq = (mul_c(m, P.c) << P.k) + m;                  // m*q, below 2^62 for these primes
    const u32 t = phi + u32(mq >> 32) + (plo != 0 ? 1u : 0u);   // (p + m*q) / 2^32, below 2^31
    return t >= P.q ? t - P.q : t;
}

static u64 rng_state = 0x9E3779B97F4A7C15ull;
static u64 next64() {                                           // splitmix64
    u64 z = (rng_state += 0x9E3779B97F4A7C15ull);
    z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ull;
    z = (z ^ (z >> 27)) * 0x94D049BB133111EBull;
    return z ^ (z >> 31);
}

static int check_a9(long random_pairs) {
    int fails = 0;
    for (const Prime& P : PRIMES) {
        if (u32(P.q * (2u - P.q)) != 1u || u32(P.q - 2u) != P.qp || u64(P.c) * (u64(1) << P.k) + 1 != P.q) {
            std::printf("A9 prime %u: Proth form or qp does not hold\n", P.q);
            return 1;
        }
        long n = 0, bad = 0;
        auto one = [&](u32 a, u32 b) {
            ++n;
            if (mont_rev5(a, b, P.q, P.qp) != mont_proth(a, b, P)) {
                if (++bad <= 5) std::printf("A9 MISMATCH q=%u a=%u b=%u\n", P.q, a, b);
            }
        };
        // the ranges v8b.cpp uses: a < q with b < q (butterflies, pointwise), and a up to 2^32 - 1 with b = R2MOD < q
        // (residue64: H < 2^31, L < 2^32); edge values on both sides
        const u32 ea[] = {0u, 1u, 2u, P.q - 2, P.q - 1, P.q, P.q + 1, 1u << 16, 1u << 31, 0x7FFFFFFFu, 0xFFFFFFFFu,
                          0xFFFFFFFEu, u32(P.c) << P.k};
        const u32 eb[] = {0u, 1u, 2u, P.q - 2, P.q - 1, 1u << 16, u32(P.c) << P.k, P.q / 2};
        for (u32 a : ea) for (u32 b : eb) one(a, b);
        for (long i = 0; i < random_pairs; i++) {
            const u64 r = next64();
            const u32 b = u32(r % P.q);
            one(u32(r >> 32) % P.q, b);                         // both reduced
            one(u32(next64()), b);                              // a over the full 32 bits
        }
        for (u32 a = 0; a < (1u << 20); a++) one(a << 12, 1u << 20);   // p_lo == 0 often: the carry term
        std::printf("A9 q=%u (c=%u, k=%d): %ld products, %ld mismatches\n", P.q, P.c, P.k, n, bad);
        fails += bad != 0;
    }
    return fails;
}

static int check_a6() {
    const int N = 4096;
    long n = 0, bad = 0;
    for (int s = 0; s < 12; s++) {
        // ct_stage: len = N >> (s+1), m = 1 << s; gs_stage: len = 1 << s, h = N >> (s+1); the shared formulas below
        const int lens[2] = {N >> (s + 1), 1 << s};
        for (int which = 0; which < 2; which++) {
            const int len = lens[which];
            if (len < 4) continue;                              // the len >= 4 branch holds the divisions
            int lg = 0;
            while ((1 << lg) < len) lg++;
            const int base = which == 0 ? (1 << s) : (N >> (s + 1));
            for (int c = 0; c < N / 8; c++) {
                const int j0 = ((4 * c) / len) * 2 * len + (4 * c) % len;            // rev5
                const int a0 = j0 / 4, a1 = (j0 + len) / 4, ti = base + j0 / (2 * len);
                const u32 uc = u32(4 * c);                                          // candidate: unsigned, shifts
                const u32 j0s = ((uc >> lg) << (lg + 1)) | (uc & u32(len - 1));
                const u32 a0s = j0s >> 2, a1s = (j0s + u32(len)) >> 2, tis = u32(base) + (j0s >> (lg + 1));
                ++n;
                if (u32(j0) != j0s || u32(a0) != a0s || u32(a1) != a1s || u32(ti) != tis) {
                    if (++bad <= 5) std::printf("A6 MISMATCH s=%d len=%d c=%d\n", s, len, c);
                }
            }
        }
    }
    std::printf("A6 NTT addresses: %ld (stage, cycle) cases, %ld mismatches\n", n, bad);
    return bad != 0;
}

int main(int argc, char** argv) {
    const long pairs = argc > 1 ? std::atol(argv[1]) : 50000000L;
    const int f = check_a9(pairs) + check_a6();
    std::printf(f ? "REV6_BITEXACT_FAIL\n" : "REV6_BITEXACT_PASS\n");
    return f ? 1 : 0;
}
