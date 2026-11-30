# V8b rev6 候選改動（2026-11-30）

本文件整理 2026-11-30 深度分析中，針對 V8b rev5 硬體（`v8b_rev5/hardware/hls/v8b.cpp`）提出的改動，供有 Vitis／Vivado 的組員合成與上板驗證。`v8b_rev5/` 是凍結的版本，本次沒有修改其中任何檔案。

## 驗證層級

| 代號 | 意義 |
|---|---|
| [C] | 一般 C++ 逐位元比對。只證明算術正確，看不到 II、延遲與資源 |
| [S] | Vitis csynth 與 cosim：管線、FIFO 深度、死結 |
| [V] | Vivado：時序與資源 |
| [B] | 上板，重跑 983,040 字的數學驗收 |

數字標記：**【實測·routed】**為 rev5 的 Vivado 報告；**【推導】**為精確計算；**【估計】**為排程模型推算，尚未合成。

## 已在本機完成 [C] 的兩項

[rev6_bitexact_test.cpp](rev6_bitexact_test.cpp) 不需要 HLS 標頭，任何 Linux 加 g++ 即可執行。2026-11-30 在 x86-64 上的結果：

```text
A9 q=998244353 (c=119, k=23): 101048680 products, 0 mismatches
A9 q=1004535809 (c=479, k=21): 101048680 products, 0 mismatches
A9 q=469762049 (c=7, k=26): 101048680 products, 0 mismatches
A6 NTT addresses: 10240 (stage, cycle) cases, 0 mismatches
REV6_BITEXACT_PASS
```

### A9：Montgomery 乘法器改用 Proth 質數形式

- **現況**：`mont()`（v8b.cpp:41-51）每次乘積用 3 個 DSP 乘法：a·b、p_lo·qp、m·q。依 rev5 routed 報告，每個 Montgomery 乘法器占 11 個 DSP【實測·routed】。
- **依據**：三個質數都是 q = c·2ᵏ + 1，且 k ≥ 16（119·2²³+1、479·2²¹+1、7·2²⁶+1）。
  - 因為 q·(2−q) ≡ 1 (mod 2³²)，可得 −q⁻¹ = q − 2，也就是現有的 QP【推導】。
  - 因此 m = c·p_lo·2ᵏ − p_lo (mod 2³²)，只需 p_lo 的低 32−k 位元乘上 c。
  - m·q = (m·c)≪k + m，其中乘 c 可用移位加減完成（119 = 2⁷−2³−1；479 = 2⁹−2⁵−1；7 = 2³−1）。
  - p + m·q 的低 32 位元必為 0，且只有 p_lo ≠ 0 時才進位，因此 t = p_hi + (m·q)_hi + [p_lo ≠ 0]，省去 65 位元加法。
- **預期**：每個乘法器從 11 個 DSP 降到約 4 個；整個設計從 531 個 DSP 降到約 216 個【估計】。每個 stage 的管線深度約少 3 個週期。
- **[C] 範圍**：涵蓋 rev5 實際使用的輸入範圍。
  - 蝶形運算與逐點乘法的 a < q、b < q。
  - `residue64` 的 a 最大到 2³²−1、b = R2MOD。
  - 各種邊界值，以及大量 p_lo = 0 的情況。
- **尚待**：[S][V][B]。

### A6：NTT 位址計算不用除法器

- **現況**：`ct_stage` 與 `gs_stage`（v8b.cpp:385-387、426-428）以有號整數的 `/len`、`%len`、`/(2·len)` 計算位址。routed 設計因此生成了 sdiv、urem、udiv 核心（hierarchical.rpt:316-321、349-351）。這與 CHANGES_FROM_V1:101 所寫的「PL 內不用通用除法器」不符。
- **改法**：len 一定是 2 的冪，傳入 log₂len，改用無號整數的 `>>` 與 `& (len−1)`。
- **預期**：每個 limb 省 1,661 LUT 與 1,879 FF，三個 limb 合計 4,983 LUT 與 5,637 FF【實測·routed，被移除的除法器面積】。每次 stage 呼叫約少 31 個週期【估計】。
- **[C] 範圍**：所有 stage（len ≥ 4）× 512 個 cycle，j0、a0、a1 與 twiddle 索引完全一致。
- **尚待**：[S][V][B]。

## 尚未實作的候選（依預期效益排序）

| 代號 | 改動 | 預期效益【估計】 | 代價 | 驗證 |
|---|---|---|---|---|
| A8 | 第二個 GS 引擎：c0 與 c1 的 INTT 並行；一次逐點乘同時算兩個乘積 | 每密文 26,136 → 16,851 週期（−35.5%）；再加 A7 與第二個 ChaCha 核心後約 14,800 週期（k=8 frame 約 624 µs，−41%） | 每個 limb 多 88 DSP、4 個 BRAM36；有 A9 時 DSP 成本幾乎抵銷 | [C][S][V][B] |
| A7 | limb 內的迴圈融合：(a) 逐點乘 a 併入 store c0；(b) store 併入最後一級 GS；(c) u 載入併入 CT 第 0 級 | 每密文約 −19%（k=8 frame 約 867 µs） | (c) 要改取樣順序，參考模型（`sampler_b.hpp`、`v8b_ref.hpp`）須同步修改 | (a)(b)：[C][S][B]；(c)：新參考 |
| A5 | ChaCha 產生器與 CDT／ternary 分成兩個 dataflow 程序；us FIFO 改為 8 位元寬、1024 深 | 與 A6 一起做時，每密文 −7.2% | 小 | [C][S][B] |
| A11 | 蝶形運算改用 lazy reduction（4q < 2³²），目標 250 MHz | 每密文約 −20%（若時序能收斂） | MMCM 與 supervisor 的 2.000 倍率檢查都要改；風險高 | [C][S][V][B] |
| A10 | 密文改以 NTT 域輸出，三次轉換彼此獨立，可平行 | 每密文約 12–14k 週期（未建模） | 線上格式變更：PL、雲端、ARM 解密要一起改 | 新參考 [C][S][B] |
| A12 | URAM 打包：每個 72 位元字放 2 個係數 | 省 18 個 URAM（URAM 是用量最高的資源，42/64） | 小 | [C][S][V] |
| A4 | CKKS 編碼移進 PL（2048 點 special FFT） | 每密文約 14 µs；MM2S 從 32 KiB 降到 8 KiB | 需要新的定點參考與精度分析 | 新參考 [C][S][B] |

**系統層的提醒（A4）**：

- 持續吞吐目前卡在 ARM 端的編碼與串行的 ioctl：每個 frame 2.286 ms，PL 只忙 47%。
- 因此 A5–A12 只會讓 PL 本身變快。在編碼加速約 1.4 倍、或驅動改成非同步雙緩衝之前，端到端吞吐不會改變。

## 不建議做的項目

| 項目 | 理由 |
|---|---|
| 在 PL 由種子展開均勻多項式 | a 已快取在 URAM，每次租約只載入一次 |
| 以 NTT 域編碼省一次 NTT | m 是在係數域的 store 時加入，沒有可省的 NTT |
| Shoup twiddle | 每個乘法器 8 DSP 加上兩倍 ROM，不如 A9 |
| 即時產生 twiddle | BRAM 只用 45%，不是瓶頸 |
| PL 內跨 frame 串流 | 每 frame 暴露的固定開銷只有約 11.5 µs（1.1%） |

## 文件勘誤（rev5 文件，不改凍結版本，記錄於此）

- **CDT 尾端**：PL 的 CDT63 實作是 |e| ≤ 42。
  - 依據：frozen_math/cdt63_table.hpp:5-6 的 K=42；v8b.cpp:160-169。
  - `SECURITY_ASSESSMENT_zh-TW.md:13` 的「±55」是 ARM 端 OpenFHE DGG(4.5) 的檢查界，用在金鑰誤差與 CPU 路徑，不適用於 PL。
  - 重算結果：表格等於 floor(CDF·2⁶³)，42 項全部吻合；P(|e|>42) ≈ 2⁻⁶⁸·²；每個樣本與理想分布的統計距離約 2⁻⁶⁰·¹，對安全的影響可忽略。
- **時脈與 NTT 週期**：「100 MHz、每個 limb NTT 6,180 週期」是 V1 的數字。rev5 為 200 MHz（WNS +0.087 ns），每次 NTT 約 6,732 週期（12 個 stage × 561，校準模型），比 6,144 的下界多約 10%，主因是 A6 的除法器。
- **安全位元數**：「lattice-estimator 最低 128.77 bits」在 repo 裡沒有腳本與輸出，無法重現；可重現的估算見 [security_estimate/](security_estimate/)。
- **亂數構造**：正確。每個 frame 以 getrandom 取 32 B 的種子；同一 frame 內 nonce 與 counter 不重用。
  - 縱深防禦建議：nonce 第 15 字放遞增的 frame 計數。
  - 低信心待查：v8b.cpp:368 的 `c` 結構含種子，可能在暫存器中留到下一個 frame，須在 [S] 的 RTL 確認。
