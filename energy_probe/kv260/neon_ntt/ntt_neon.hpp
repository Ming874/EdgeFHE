// AArch64 Advanced SIMD (NEON) version of edgefhe::fast::Ntt::transform, for the ARM baseline ladder of the energy
// comparison (a stronger ARM-only point than the scalar code; docs/notes/2026-10-18_professor_feedback_analysis.md).
// It lives outside v8b_rev5 on purpose: the product's profile id commits to the source hash of edgefhe_fast.hpp
// (v8b_rev5/software/client/PROFILE_DESCRIPTOR.json), so the demo client keeps the scalar code.
//
// Same algorithm and tables as the scalar code (Harvey butterflies, Shoup products, lazy range [0,4q)), four 32-bit
// lanes at a time, hence bit-identical by construction:
//   shoup  est = high 32 bits of x*w' (unsigned vmull_u32 / vmull_high_u32; a signed vqdmulh would differ), then
//          x*w - est*q mod 2^32 (vmulq_u32, vmlsq_u32)
//   csub   min(r, r - m) (vminq_u32): equals the scalar mask form for r < 2m and m < 2^31 (all q < 2^30), no branch
// The stages with butterfly span h < 4 (s = 0, 1) stay scalar: their twiddle tables hold only h words, a 4-lane load
// would read past them. The bit-reversal permutation stays scalar (public, data-independent addresses).
// Secret data (NTT(s) in decryption) can remain in SIMD registers or spill slots; the product's explicit_bzero rules
// do not cover that, which is one more reason this stays a baseline kernel.
#pragma once
#include "edgefhe_fast.hpp"

#if defined(__aarch64__)
#include <arm_neon.h>

namespace edgefhe { namespace fast { namespace neon {

static inline uint32x4_t shoup4(uint32x4_t x, uint32x4_t w, uint32x4_t ws, uint32x4_t q) {
  const uint64x2_t lo = vmull_u32(vget_low_u32(x), vget_low_u32(ws));
  const uint64x2_t hi = vmull_high_u32(x, ws);
  const uint32x4_t est = vcombine_u32(vshrn_n_u64(lo, 32), vshrn_n_u64(hi, 32));
  return vmlsq_u32(vmulq_u32(x, w), est, q);                 // [0, 2q)
}
static inline uint32x4_t csub4(uint32x4_t r, uint32x4_t m) { return vminq_u32(r, vsubq_u32(r, m)); }

// in place; input canonical [0, q); output canonical; same contract as Ntt::transform
inline void transform(const Ntt& n, uint32_t* v, bool inverse) {
  const Plan& p = *n.p;
  const uint32_t q = p.q, q2 = 2 * q;
  const uint32x4_t Q = vdupq_n_u32(q), Q2 = vdupq_n_u32(q2);
  if (!inverse)
    for (size_t i = 0; i < degree; i += 4)
      vst1q_u32(v + i, shoup4(vld1q_u32(v + i), vld1q_u32(p.twist.data() + i), vld1q_u32(p.twist_shoup.data() + i), Q));
  for (size_t k = 0; k < n.bitrev_pairs.size(); k += 2) std::swap(v[n.bitrev_pairs[k]], v[n.bitrev_pairs[k + 1]]);
  for (size_t s = 0, h = 1; s < 12; s++, h *= 2) {
    const uint32_t* roots = (inverse ? p.inverse_root[s] : p.root[s]).data();
    const uint32_t* factors = (inverse ? p.inverse_shoup[s] : p.shoup[s]).data();
    for (size_t b = 0; b < degree; b += 2 * h) {
      uint32_t* lo = v + b;
      uint32_t* hi = v + b + h;
      if (h < 4) {
        for (size_t j = 0; j < h; j++) {
          const uint32_t a = csub(lo[j], q2);
          const uint32_t t = shoup(hi[j], roots[j], factors[j], q);
          lo[j] = a + t;
          hi[j] = a - t + q2;
        }
        continue;
      }
      for (size_t j = 0; j < h; j += 4) {
        const uint32x4_t a = csub4(vld1q_u32(lo + j), Q2);                                        // [0, 2q)
        const uint32x4_t t = shoup4(vld1q_u32(hi + j), vld1q_u32(roots + j), vld1q_u32(factors + j), Q);
        vst1q_u32(lo + j, vaddq_u32(a, t));                                                       // [0, 4q)
        vst1q_u32(hi + j, vaddq_u32(vsubq_u32(a, t), Q2));                                        // (0, 4q)
      }
    }
  }
  if (inverse)
    for (size_t i = 0; i < degree; i += 4)
      vst1q_u32(v + i, csub4(shoup4(vld1q_u32(v + i), vld1q_u32(p.untwist.data() + i),
                                    vld1q_u32(p.untwist_shoup.data() + i), Q), Q));
  else
    for (size_t i = 0; i < degree; i += 4) vst1q_u32(v + i, csub4(csub4(vld1q_u32(v + i), Q2), Q));
}

}}}  // namespace edgefhe::fast::neon
#endif
