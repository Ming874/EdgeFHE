# 參考文獻總表

累積文獻表，最後增補 2026-12-18。本檔原為 `docs/notes/2026-10-18_references.md`（10-18 的 156 筆查證紀錄），12-18 改名並依本專題的主張重新分組。

- **編號**：舊編號 1–156 不變；新條目從 157 起編號，編號不重用。每筆的錨點 `#ref-N` 固定，可直接連結。
- **本專題的主張**（分組依據）：我們在一般商用的邊緣 SoC（KV260）上量測 client 端 CKKS 加密，畫出「資料速率 × 上行成本」的地圖，並說明加速之後瓶頸如何轉移。我們不宣稱最快、第一或最低能耗。與任何文獻比較前，先對齊 N、模數數量、公鑰或對稱加密、取樣是否在硬體，以及量測邊界（晶片核心或整板、實測或估計）。
- **核對**欄（內容核對層級）：「全文」＝已讀全文（PDF、arXiv HTML 或作者版）；「程式碼」＝讀了公開的 artifact，論文本身未讀；「轉引」＝數字取自他人論文的比較表、作者海報或投影片；「摘要」＝只讀摘要或 metadata；「待下載」＝自動抓取被擋，需要手動下載全文後再核對；「—」＝只做書目查證。10-18 原表（編號 1–156）只做書目查證；其中重要條目的核對層級記在下方各組的「既有條目」表。
- 「摘要」「轉引」層級的數字，對外引用前要先讀原文。

**目錄**：[R1 直接競爭者](#r1-直接競爭者client-端-ckks-與-he-硬體) · [R2 能耗參考點](#r2-能耗參考點晶片量測與合成估計) · [R3 ARM 與嵌入式軟體基準](#r3-arm-與嵌入式軟體基準) · [R4 HHE 與密文縮減](#r4-hhe密文縮減與協定替代路線) · [R5 系統與方法框架](#r5-系統與方法框架速率上行與端到端) · [R6 基礎理論與平台文件](#r6-基礎理論參數安全與平台文件) · [R7 非學術來源](#r7-非學術來源) · [10-18 原始查證表](#2026-10-18-原始查證表編號-1156) · [統計](#統計)

## 依主張的優先閱讀（2026-12-18）

1. [157](#ref-157) Kurina, FPT 2026：唯一以持續速率報告的 client CKKS 加速器，也是我們最需要說明口徑差異的對手。
2. [158](#ref-158) AIE-HE, ICPP 2026：同廠異質晶片上「CPU 與加速器重疊」的 client CKKS。
3. [148](#ref-148) Garimella, ASPLOS 2023：以到達率評估的方法前例。
4. [176](#ref-176) Beyond Latency, Sensors 2026：感測器–閘道–雲端部署評估，最接近的方法鄰居。
5. [3](#ref-3) Aloha-HE, DATE 2024：完整 client CKKS 管線的 FPGA 基準。
6. [159](#ref-159) ReFHE-NTT, FCCM 2026（與 [1](#ref-1)）：同一塊 KV260 上的 NTT 卸載。
7. [163](#ref-163) ESSCIRC 2023 與 [164](#ref-164) ISSCC 2025：晶片量測的加密能耗參考點。
8. [179](#ref-179) Huang, MobiSys 2012：上行每位元能耗，地圖中上行成本軸的依據。
9. [57](#ref-57) SEAL-Embedded：同參數的嵌入式 CPU 基準（尚未在 A53 上量）。
10. [15](#ref-15) PASTA on Edge 與 [175](#ref-175) PervPPML：HHE 路線的 client 與 server 成本。

## R1. 直接競爭者：client 端 CKKS 與 HE 硬體

單一密文的延遲與面積競賽已經很擁擠，N=4096 的最高加密速率也已有人報告（[19](#ref-19)）。所以我們的差異只放在量測口徑：一般商用邊緣 SoC、Linux 下的持續速率、外部探針量的整板能耗，以及上行成本。

| 編號 | 題目與作者 | 出處 | 是什麼、為什麼引用（關鍵數字） | 核對 | 連結 | 查證 |
|---|---|---|---|---|---|---|
| 157 | <a id="ref-157"></a>**A Combined Streaming FPGA Architecture for Client-Side CKKS Encoding and Encryption**<br>Joseph Kurina, Bogdan Pasca, Süleyman Sırrı Demirsoy, Sunwoong Kim | FPT 2026（arXiv 2610.27204） | Agilex 7 PCIe 卡（471 MHz）上的串流 encode＋encrypt；N=8192、6×30-bit、**對稱加密、取樣在 host**；5,143 ct/s（含 PCIe 傳輸，不含輸入準備），約為單一 SEAL-Embedded worker（113 ct/s）的 45 倍；**沒有功耗**。吞吐量明顯高於我們的 PL，比較時要寫清楚口徑 | 全文 | [論文](https://arxiv.org/abs/2610.27204) · [全文](https://arxiv.org/pdf/2610.27204) · [程式碼](https://github.com/joekurina/FPT26_Agilex7_CKKS_Accelerator) | 已查證（OpenAlex；FPT 2026 已接受，暫以 arXiv 版引用） |
| 158 | <a id="ref-158"></a>**AIE-HE: Accelerating Client-Side Processing of Homomorphic Encryption on AMD AI Engine**<br>Haruto Katakura, Ai Nozaki, et al. | ICPP 2026 | Ryzen 7940HS 內建的 XDNA NPU（AIE-ML）做 CKKS 公鑰加密，CPU 前後處理與 NPU 的 NTT 重疊；N=2^13、5×30-bit 時 encode＋encrypt 12.1 ms；最高 5.48×（相對同機 SEAL，建置方式未說明）出現在 N=2^17；N=2^12 時 NPU 的 NTT 比 CPU 慢（0.91×）；沒有吞吐量、沒有能耗 | 全文 | [論文](https://doi.org/10.1145/3832810.3832849)（CC-BY） | 已查證（OpenAlex） |
| 159 | <a id="ref-159"></a>**ReFHE-NTT: Resource-Driven NTT FPGA Architecture for Fully Homomorphic Encryption**<br>Valentino Guerrini, Giuseppe Sorrentino, Alessandro Barenghi, Davide Conficconi | FCCM 2026 | [1](#ref-1) 的完整版。開源 artifact 顯示 KV260 上只有一個 64-bit NTT kernel（每週期 1 個蝶形，Mersenne 版 16 DSP），取樣、逐點乘、FFT 都留在 A53；亂數用 C `rand()`，5 個 RNS 模數用同一個質數，encode 只裝 8 個 slot；artifact 沒有功耗量測。同板同題，但不是完整的 client 加密管線 | 程式碼（論文待下載） | [論文](https://doi.org/10.1109/FCCM68464.2026.00033) · [程式碼](https://github.com/necst/ReFHE-NTT) | 已查證（OpenAlex） |
| 160 | <a id="ref-160"></a>**An Efficient Hardware Accelerator for CKKS En/Decoding and En/Decryption With Dynamic Twiddle Factor Generation**<br>Pengfei Sun, Makoto Ikeda | IEEE TVLSI 2026 | client 端 encode／encrypt／decrypt／decode 加速器：NTT 與 FFT 共用乘法器、動態產生 twiddle；28 nm 與 UltraScale+；面積少 40% 以上、端到端 1.2×；摘要沒有提到能耗。說明面積與延遲的賽道已經擁擠 | 摘要 | [論文](https://doi.org/10.1109/TVLSI.2026.3695913) | 已查證（OpenAlex） |
| 161 | <a id="ref-161"></a>**A Unified Hardware Accelerator for Privacy Preserving LLMs Client-Side Based on CKKS Homomorphic Encryption**<br>Peiyang Lin, Jianwen Liao, Wei Liu, et al. | ICASSP 2026 | LLM 輸入用的 client CKKS 加速器（four-step FFT／NTT、radix-4 可重組蝶形）；encrypt／decrypt 7.53–10.66×；平台未知 | 摘要 | [論文](https://doi.org/10.1109/ICASSP55912.2026.11463721) | 已查證（OpenAlex） |
| 162 | <a id="ref-162"></a>**A RISC-V Extended Infrastructure for Edge FHE Through Software and Hardware Co-Design**<br>Zhihua Fan, Jing Xue, Wenming Li, et al. | IEEE TCAD 2025 | 邊緣 FHE 的 RISC-V 指令擴充＋向量＋多執行緒；11.5× 速度、7.05× 能效（方法未知）；多核軟體平行的對照 | 摘要 | [論文](https://doi.org/10.1109/TCAD.2025.3639390) | 已查證（OpenAlex） |

既有條目（書目見 10-18 原表）：

| 編號 | 名稱 | 用途與關鍵數字 | 核對 |
|---|---|---|---|
| [1](#ref-1) | Guerrini, DATE 2026 | KV260＋HEAAN 的 NTT 卸載，encode 4.47×、encrypt 3.63×（相對自家單執行緒 C++）；只有 2 頁延伸摘要，細節見 [159](#ref-159) | 摘要（待下載） |
| [3](#ref-3) | Aloha-HE, DATE 2024 | client CKKS 全部步驟都在 FPGA；N=8192、3×54-bit；encode＋encrypt 在 Kintex-7 為 1.87 ms、PYNQ-Z2 為 3.04 ms（含資料傳輸、單一密文、bare-metal）。DNA-HHE 表中的 2.14 ms 是重複加上 FFT。**論文沒有能耗**；5.8 mJ/Enc 只出現在海報，CPU 端數字等於 15 W TDP × 時間 | 全文 |
| [10](#ref-10) | CAEA, TCAS-II 2025 | Kintex-7、N=8192、3×54-bit；10,804 LUT、60 DSP；encode＋encrypt 1.78 ms；取樣不在硬體（誤差經 DMA 送入）；沒有能耗資訊 | 轉引（DNA-HHE 表；待下載） |
| [13](#ref-13) | ABC-FHE, DAC 2025 | 28 nm ASIC（合成＋cycle 模擬），N=2^16、可 bootstrapping；相對 i7＋Lattigo 1,112×；絕對延遲只畫在圖上 | 全文 |
| [4](#ref-4)、[22](#ref-22) | RISE, TVLSI 2023；RACE, ISLPED 2022 | 與我們同參數（N=4096、3×30-bit）的 RISC-V SoC；12 nm、RTL 模擬、bare-metal。工作負載用影片 fps 與 5G 頻寬推估（來源是 [183](#ref-183)、[184](#ref-184)） | 全文 |
| [19](#ref-19) | Lee et al., Sensors 2023 | Alveo U250 在 N=4096 時 14,493 enc/s（只算加密模組、從已編碼的多項式開始、用滿 DSP、沒有功耗）：「N=4096 最快的加密」已有人報告 | 全文 |
| [7](#ref-7) | Di Matteo, IEEE Access 2023 | ZCU106（與 KV260 同屬 Zynq US+）＋RISC-V 軟核；對稱加密、只卸載 NTT；encode＋encrypt 7.79 ms | 轉引（開放存取，待下載） |
| [5](#ref-5) | CHOCO-TACO, ASPLOS 2022 | client-aided 推論＋client 加解密加速；45 nm 合成的模擬 ASIC，能耗由模型推得 | 全文 |
| [24](#ref-24) | Mert, Öztürk, Savaş, TVLSI 2020（2019 early access） | 最早的 FPGA BFV 加解密架構；5 篇種子論文都引用，屬領域核心 | — |

## R2. 能耗參考點：晶片量測與合成估計

我們用外部探針量整板能耗，這一組提供能耗的參考點。比較時一定要寫出量測邊界（晶片核心或整板、實測或合成估計、BFV 或 CKKS），不宣稱最低能耗。

| 編號 | 題目與作者 | 出處 | 是什麼、為什麼引用（關鍵數字） | 核對 | 連結 | 查證 |
|---|---|---|---|---|---|---|
| 163 | <a id="ref-163"></a>**A 10.33 μJ/encryption Homomorphic Encryption Engine in 28nm CMOS with 4096-degree 109-bit Polynomials for Resource-Constrained IoT Clients**<br>Siddharth Das, McKenzie van der Hagen, Swarali Patil, et al. | ESSCIRC 2023 | 28 nm BFV 加解密測試晶片，N=4096、log q=109；**10.33 µJ/encryption**（60 MHz、0.64 V，核心 1.69 mm²，晶片實測）。與我們同 N 的晶片能耗點，只含晶片、不是整板 | 摘要（待下載） | [論文](https://doi.org/10.1109/ESSCIRC59616.2023.10268762) | 已查證（OpenAlex） |
| 164 | <a id="ref-164"></a>**A 28nm 4.05µJ/Encryption 8.72kHMul/s Reconfigurable Multi-Scheme Fully Homomorphic Encryption Processor for Encrypted Client-Server Computing**<br>Sijia Lu, Wenping Zhu, Bohan Yang, et al. | ISSCC 2025（17.2） | 28 nm 多方案（BGV／BFV／CKKS）FHE 處理器，**4.05 µJ/encryption**、8.72 kHMul/s（晶片實測） | 摘要 | [論文](https://doi.org/10.1109/ISSCC49661.2025.10904812) | 已查證（OpenAlex） |
| 165 | <a id="ref-165"></a>**Enabling Energy-Efficient Homomorphic Encryption Evaluation via eDRAM-Based In-Situ Computing in an Edge Processor**<br>Luchang Lei, Yongqing Zhu, Xinhang Zou, et al. | IEEE JSSC 2025 | 28 nm eDRAM 記憶體內運算的邊緣處理器（含 RISC-V）；「620-k-Op/J CKKS encryption」、3.04 M-NTT/J（4096 點、19-bit、0.8 V）。前身為 ESSERC 2024 | 摘要 | [論文](https://doi.org/10.1109/JSSC.2025.3568186) | 已查證（OpenAlex） |
| 166 | <a id="ref-166"></a>**A 55nm 50nJ/encode 13nJ/decode Homomorphic Encryption Crypto-Engine for IoT Nodes to Enable Secure Computation on Encrypted Data**<br>Insik Yoon, Ningyuan Cao, Anvesha Amaravati, Arijit Raychowdhury | CICC 2019 | 最早的 client HE 晶片能耗（55 nm，50 nJ/encode）；但 N=16，只是玩具參數 | 摘要（轉引自 RISE） | [論文](https://doi.org/10.1109/CICC.2019.8780277) | 已查證（OpenAlex） |

既有條目（能耗口徑對照）：

| 編號 | 名稱 | 用途與關鍵數字 | 核對 |
|---|---|---|---|
| [22](#ref-22) | RACE | N=4096 每次加密 42.94 ms、1.47 mJ；這是合成估計，只含核心與 SRAM，不能與整板實測直接比 | 全文 |
| [13](#ref-13) | ABC-FHE | 5.654 W，28 nm 合成估計 | 全文 |
| [15](#ref-15) | PASTA on Edge | 1.2 W 是 ASIC 合成估計，不是量測 | 全文 |
| [3](#ref-3) | Aloha-HE | 論文沒有能耗；海報的 5.8 vs 73.5 mJ/Enc（12.7×）看不出量測方法 | 全文（論文）、轉引（海報） |
| [18](#ref-18) | HHEML | 1.505 W，沒有說明量測方法 | 全文 |

## R3. ARM 與嵌入式軟體基準

外部 CPU 基準依強弱分成四階：L0＝OpenFHE 1.5.1 預設建置（已量）；L1＝SEAL-Embedded（同參數、同儕審查）；L2＝調校過的最新 OpenFHE／SEAL；L3＝依已發表 NEON 技術自建的 CPU 路徑。目前對外引用的「約 9.4–9.5 倍」（每焦耳筆數）只相對 L0；L1–L3 尚未量。

| 編號 | 題目與作者 | 出處 | 是什麼、為什麼引用（關鍵數字） | 核對 | 連結 | 查證 |
|---|---|---|---|---|---|---|
| 167 | <a id="ref-167"></a>**Zeppelin: Client-Side BFV Encryption and Decryption for Helium-Powered Microcontrollers**<br>Muhammad Saif ul Islam, Karar Haider, Manaal Malik, et al. | arXiv 2610.08301（2026，預印本） | Cortex-M55（Helium）上的 BFV client，n=4096；同一顆核心上純量與向量版的消融：NTT 2.55–2.79×、對稱加密 1.84×；公鑰 encode＋encrypt 8.81 ms；seeded 密文減半；能耗是 datasheet 功率 × 時間的估計。我們做 NEON 消融時的範本 | 全文 | [論文](https://arxiv.org/abs/2610.08301) · [全文](https://arxiv.org/pdf/2610.08301) | 已查證（OpenAlex） |
| 168 | <a id="ref-168"></a>**Privacy-Preserving Machine Learning with Homomorphic Encryption: A Complete Benchmark for Medical Image Analysis**<br>Lucas Castro Truppel Machado, Thaís Bardini Idalino | SBSeg 2026 | Raspberry Pi 3B+（4×A53）上以 USB 電表量 HE CNN 的 client：加密一張影像 2.16 s、6.5 J（N=2^16、27.3 MB 密文）。已有邊緣 client HE 能耗的實測，所以我們不能宣稱「第一個」 | 全文 | [論文](https://doi.org/10.5753/sbseg.2026.29325) · [全文](https://sol.sbc.org.br/index.php/sbseg/article/download/44338/44101) | 已查證（OpenAlex） |
| 169 | <a id="ref-169"></a>**Exploiting Data Redundancy in CKKS Encoding for High-Speed Homomorphic Encryption**<br>Amir Sabbagh Molahosseini, Hans Vandierendonck | AsiaCCS 2024 | 利用資料冗餘加速 CKKS 編碼；我們加速加密之後，下一個瓶頸是 ARM 上的編碼 | 摘要 | [論文](https://doi.org/10.1145/3634737.3656292) | 已查證（OpenAlex） |
| 170 | <a id="ref-170"></a>**On Exploiting Single-Trace Side-Channel Leakage of SEAL-Embedded Library**<br>Yanbin Li, Yikang Guo, Tingyu Gu, Chunpeng Ge | IEEE TIFS 2026 | 由 SEAL-Embedded 的拒絕取樣做單 trace 側通道攻擊，在 Cortex-M4 上還原 99% 的金鑰係數；我們的 PL 取樣器需要說明洩漏立場 | 摘要 | [論文](https://doi.org/10.1109/TIFS.2026.3688912) | 已查證（OpenAlex） |

既有條目：

| 編號 | 名稱 | 用途與關鍵數字 | 核對 |
|---|---|---|---|
| [60](#ref-60) | OpenFHE | L0 基準（1.5.1 預設建置；A53 約 382 ct/s，我們實測） | — |
| [57](#ref-57) | SEAL-Embedded, TCHES 2021 | 同參數（N=4096、3×30-bit）；2,048 個值的非對稱加密在 Cortex-A7 為 77 ms、M4 為 737 ms；L1 基準，**尚未在 A53 上量**；Kurina 也用它當 CPU 基準 | 摘要（開放存取，出版社擋自動抓取） |
| [56](#ref-56)、[59](#ref-59) | Neon NTT；SLOTHY | L3 的 NEON NTT 來源；A55 約 1.7 cycles/蝶形。FHE 尺寸的 A53 NEON NTT 尚無同儕審查的成果 | 轉引 |
| [61](#ref-61) | SVE on Neoverse, IOLTS 2026 | SVE 只讓 HE 乘法快 8–14% | 摘要 |
| [65](#ref-65) | TFHE-SBC | Pi Zero 2W（4×A53）以串接的 UM24 USB 電表量 client TFHE 加密，約 5 mJ；閒置 600 mW。方法清楚的 A53 client 能耗實測（TFHE） | 全文 |
| [66](#ref-66) | Rahman et al., NSysS 2024 | Pi 4 上各函式庫約 5.2–5.7 W（搜尋片段），方法無法核對 | 摘要 |

## R4. HHE、密文縮減與協定替代路線

HHE 與「client 免 encode」都把 client 運算與上行量轉嫁給 server。地圖若把 HHE 當對照，要同時報上行位元組、server transciphering 成本，以及裝置暴露時的 masking 成本。在同一塊板上實際跑 HHE 之前，不把「CKKS vs HHE」列為貢獻。

| 編號 | 題目與作者 | 出處 | 是什麼、為什麼引用（關鍵數字） | 核對 | 連結 | 查證 |
|---|---|---|---|---|---|---|
| 171 | <a id="ref-171"></a>**Iasta: An Efficient Cipher for Hybrid Homomorphic Encryption in Cloud-Assisted IoT**<br>Bo Yang, Liquan Chen, Chenyue Yin, et al. | IEEE TDSC 2026 | 雲輔助 IoT 用的新整數 HHE 密碼；在 SEAL 中 client 吞吐量為 PASTA 的 2 倍、儲存減半。另有預印本（ePrint 2026/1866）宣稱攻擊成本約 2^80，未查證 | 摘要 | [論文](https://doi.org/10.1109/TDSC.2026.3715690) | 已查證（OpenAlex） |
| 172 | <a id="ref-172"></a>**The HHE Land: Exploring the Landscape of Hybrid Homomorphic Encryption**<br>Hossein Abdinasibfar, Camille Nuoskala, Antonis Michalas | ACM CSUR 2026 | HHE 綜述，含 client-server 的 Go benchmark 與攻擊分類；任何 HHE 比較都會被要求引用 | 摘要 | [論文](https://doi.org/10.1145/3807507) · [全文](https://dl.acm.org/doi/pdf/10.1145/3807507) | 已查證（OpenAlex） |
| 173 | <a id="ref-173"></a>**SASTA: Single-Fault Nonce Respecting Differential Attack on Hybrid Homomorphic Encryption**<br>Aikata Aikata, Ahaan Dabholkar, Dhiman Saha, Sujoy Sinha Roy | AsiaCCS 2026 | 單一故障、遵守 nonce 的 HHE 差分攻擊（含 HERA）；HHE 路線在裝置暴露時的安全成本 | 摘要（ePrint 被擋） | [論文](https://doi.org/10.1145/3779208.3806080) · [全文](https://eprint.iacr.org/2024/041) | 已查證（OpenAlex） |
| 174 | <a id="ref-174"></a>**A Performance Driven Decision Framework for Hybrid Homomorphic Encryption**<br>Hannah Meinhardt, Clemens Krüger, Dominik Schoop | SECRYPT 2026 | 在同一台 Raspberry Pi 上比較直接 TFHE 與 Kreyvium→TFHE，並提出選擇框架；目前唯一「同平台直接 HE vs HHE」的工作（TFHE、純軟體） | 摘要（待下載，網站有 CAPTCHA） | [論文](https://doi.org/10.5220/0014968600004103) | 已查證（OpenAlex） |
| 175 | <a id="ref-175"></a>**A Pervasive, Efficient and Private Future: Realizing Privacy-Preserving Machine Learning Through Hybrid Homomorphic Encryption**（PervPPML）<br>Khoa Nguyen, Mindaugas Budzys, Eugene Frimpong, et al. | IEEE DASC 2024 | PASTA＋BFV，每筆 4 個整數特徵的線性模型：client 每筆 2 ms、上傳 56 B，但 server transciphering 每筆約 12 s、回傳 1.83 MB；單筆時直接 BFV（7 ms）比 HHE（9 ms）快。與我們 4 特徵模型最接近的 HHE 數據（桌機量測） | 全文 | [論文](https://doi.org/10.1109/DASC64200.2024.00013) · [全文](https://arxiv.org/abs/2409.06422) | 已查證（OpenAlex） |

既有條目：

| 編號 | 名稱 | 用途與關鍵數字 | 核對 |
|---|---|---|---|
| [15](#ref-15) | PASTA on Edge, DATE 2025 | 「快 97 倍」的條件：合成的 ASIC、以每元素正規化、對稱與公鑰不同、不含 server transciphering。FPGA 上每元素並不比公鑰 CKKS client 快（0.67 vs Aloha-HE 0.46 µs/元素）；Fig. 8 的 fps 無法由文中的密文大小重算 | 全文 |
| [11](#ref-11) | Presto, ISLPED 2026 | arXiv v1：VCU118 上的 HERA／Rubato keystream，Rubato 1.6 µJ、4.1 W；只量 keystream。原表「PS/PL 分工、板上 PMBus」的描述出自會議版，尚未核對 | 全文（arXiv v1） |
| [18](#ref-18) | HHEML（已發表於 FPT 2025） | PYNQ-Z2 上 PASTA client 6.5 ms（含 DMA 與乙太網路），但每張 MNIST 的 server transciphering 要 9,397.5 s | 全文 |
| [14](#ref-14) | DNA-HHE（已發表於 ISCAS 2026） | CKKS＋Rubato 雙模；「傳輸占 16.7–50.6%」是晶片內匯流排加 DMA，不是網路；沒有能耗 | 全文 |
| [16](#ref-16)、[23](#ref-23)、[20](#ref-20) | RtF／HERA；Rubato；HERMES | 都是單執行緒桌機。CKKS-only 的膨脹率 23–35，HHE 只有 1.2–1.6；換算 server transciphering 每個 slot 約 0.4–2.2 ms（N=2^16） | 全文 |
| [17](#ref-17) | HHE 功耗分析攻擊, DATE 2026 | Cortex-M4 上 HERA 用不到 40 條 trace 就能還原金鑰；一階 masking 讓 HERA 慢約 127 倍 | 全文 |
| [12](#ref-12) | Privacy at your Fingertips, EuroS&P 2026 | Boosted-Deflation：client 免 encode／decode、通訊最多減 97%，但 server 要做 bootstrapping，只適用可 bootstrapping 的大參數；我們 N=4096 的 leveled 參數不適用，引用時要說明原因 | 全文（作者版） |

## R5. 系統與方法框架：速率、上行與端到端

這一組提供地圖兩個軸的依據：到達率與佇列的評估方法、上行鏈路的每位元能耗，以及真實工作負載的資料速率。

| 編號 | 題目與作者 | 出處 | 是什麼、為什麼引用（關鍵數字） | 核對 | 連結 | 查證 |
|---|---|---|---|---|---|---|
| 176 | <a id="ref-176"></a>**Beyond Latency: Deployment Assessment of Homomorphically Encrypted Inference in Sensor–Gateway–Cloud Systems**<br>Mahwish Naz, Hojong Choi, Hyunyoung Oh | MDPI Sensors 2026 | 感測器–閘道–雲端的 HE 推論部署評估（先檢查准入條件，再排序成本）；以 NetEm 模擬 100／200 Mbps WAN。閘道與 server 都是工作站、**沒有量能耗**、工作負載每小時 1 筆。最接近的方法鄰居 | 全文 | [論文](https://doi.org/10.3390/s26227289) · [全文](https://www.mdpi.com/1424-8220/26/22/7289) | 已查證（OpenAlex） |
| 177 | <a id="ref-177"></a>**SAFHE-Edge: A Raspberry-Pi-Validated adaptive Homomorphic-Encryption security controller for IoT-Edge intrusion detection**<br>Hamid El Bouabidi, Mohamed El Ghmary, Mohamed Amnai | Results in Engineering 2026 | Raspberry Pi 4 上 CKKS 的即時佇列實驗（24,000 個請求、p95、期限）；是軟體推論路由，不是依速率配置的加密器 | 摘要（待下載） | [論文](https://doi.org/10.1016/j.rineng.2026.112800) | 已查證（OpenAlex） |
| 178 | <a id="ref-178"></a>**Energy Consumption of TLS, Searchable Encryption and Fully Homomorphic Encryption**<br>Marc Damie, Mihai Pop, Merijn Posthuma | LNCS 2026 | 隱私技術的能耗：FHE 約為明文的 100 到 100,000 倍；以 RAPL 估計、client 與 server 合併、不含網路、只測 TFHE。量測方法的對照 | 全文 | [論文](https://doi.org/10.1007/978-3-032-20026-6_18) · [全文](https://arxiv.org/abs/2508.04583) | 已查證（OpenAlex） |
| 179 | <a id="ref-179"></a>**A Close Examination of Performance and Power Characteristics of 4G LTE Networks**<br>Junxian Huang, Feng Qian, Alexandre Gerber, et al. | MobiSys 2012 | LTE／3G／Wi-Fi 的功耗模型；上行邊際能耗 Wi-Fi 283、LTE 438、3G 869 nJ/bit，另有 LTE 的尾端能耗。上行成本軸的依據 | 全文（作者博士論文同表） | [論文](https://doi.org/10.1145/2307636.2307658) · [全文](https://web.eecs.umich.edu/~zmao/Papers/Thesis/JunxianHuangThesis2013.pdf) | 已查證（OpenAlex） |
| 180 | <a id="ref-180"></a>**A Variegated Look at 5G in the Wild: Performance, Power, and QoE Implications**<br>Arvind Narayanan, Xumiao Zhang, Ruiyang Zhu, et al. | SIGCOMM 2021 | 5G 實測：低吞吐時上行每位元能效比 4G 差最多 74%，高吞吐時最多好 2 倍；具體數值只畫在圖上 | 全文 | [論文](https://doi.org/10.1145/3452296.3472923) · [全文](https://par.nsf.gov/servlets/purl/10291906) | 已查證（OpenAlex） |
| 181 | <a id="ref-181"></a>**An Empirical NB-IoT Power Consumption Model for Battery Lifetime Estimation**<br>Mads Lauridsen, Rasmus Krigslund, Marek Rohr, Germán Corrales Madueño | IEEE VTC 2018-Spring | NB-IoT 商用裝置發射約 716 mW，上行功耗與資料率無關；低速鏈路下傳輸能耗遠大於加密 | 全文 | [論文](https://doi.org/10.1109/VTCSpring.2018.8417653) · [全文](https://vbn.aau.dk/ws/files/279633819/vtcSpring2018.pdf) | 已查證（OpenAlex） |
| 182 | <a id="ref-182"></a>**Understanding the Limits of LoRaWAN**<br>Ferran Adelantado, Xavier Vilajosana, Pere Tuset-Peiró, et al. | IEEE Commun. Mag. 2017 | LoRaWAN 0.3–27 kbps、1% duty cycle；換算一個約 98 KB 的密文最快也要約 12.5 小時，這類鏈路不適合直接送 CKKS 密文 | 全文 | [論文](https://doi.org/10.1109/MCOM.2017.1600613) · [全文](https://arxiv.org/abs/1607.08011) | 已查證（OpenAlex） |
| 183 | <a id="ref-183"></a>**An intrusion oriented heuristic for efficient resource management in end-to-end wireless video surveillance systems**<br>Muhammad Arslan Usman, Muhammad Rehan Usman, Soo Young Shin | IEEE CCNC 2018 | RACE→RISE→PASTA on Edge→Fingertips 這條研究線估計影片速率的共同來源；與 [184](#ref-184) 一起引用，指出這個領域的工作負載速率沒有實測根據 | —（只確認引用關係） | [論文](https://doi.org/10.1109/CCNC.2018.8319177) | 已查證（OpenAlex） |
| 184 | <a id="ref-184"></a>**Four-Port MIMO Cognitive Radio System for Midband 5G Applications**<br>Sreenath Reddy Thummaluru, Mohammad Ameen, Raghvendra Kumar Chaudhary | IEEE TAP 2019 | 同一條研究線的「中頻 5G 頻寬 12.5–112.5 MBps」來源；它是天線設計論文，不是網路量測 | —（只確認引用關係） | [論文](https://doi.org/10.1109/TAP.2019.2918476) | 已查證（OpenAlex） |
| 185 | <a id="ref-185"></a>**Review of Applications and Practicalities of Synchronized Waveform Monitoring**<br>Steven M. Blair, Kevin Kawal, Panagiotis N. Papadopoulos, Qiteng Hong | SGSMA 2024 | 變電站波形串流（IEC 61850-9-2 Sampled Values，8 通道 4 kHz，約 5 Mbps）；高速率工作負載的例子 | 全文 | [論文](https://doi.org/10.1109/SGSMA58694.2024.10571536) · [全文](https://strathprints.strath.ac.uk/89877/1/Blair-etal-SGSMA-2024-Review-of-applications-and-practicalities-of-synchronized-waveform-monitoring.pdf) | 已查證（OpenAlex） |
| 186 | <a id="ref-186"></a>**PTB-XL, a large publicly available electrocardiography dataset**<br>Patrick Wagner, Nils Strodthoff, Ralf-Dieter Bousseljot, et al. | Scientific Data 2020 | 12 導程 ECG、500 Hz；醫療串流的速率依據 | 摘要（資料集頁） | [論文](https://doi.org/10.1038/s41597-020-0495-6) · [資料](https://physionet.org/content/ptb-xl/1.0.3/) | 已查證（OpenAlex） |
| 187 | <a id="ref-187"></a>**MIMII Dataset: Sound Dataset for Malfunctioning Industrial Machine Investigation and Inspection**<br>Harsh Purohit, Ryo Tanabe, Kenji Ichige, et al. | DCASE 2019 Workshop | 8 通道麥克風、16 kHz 的工業機台聲音；多通道聲學監測的速率依據 | 摘要（資料集頁） | [論文](https://doi.org/10.33682/m76f-d618) · [資料](https://zenodo.org/records/3384388) | 已查證（OpenAlex） |
| 188 | <a id="ref-188"></a>**Potential of Homomorphic Encryption for Cloud Computing Use Cases in Manufacturing**<br>Raphael Kiesel, Marvin Lakatsch, Alexander Mann, et al. | J. Cybersecurity and Privacy 2023 | 製造業預測維護的 HE 用例；製程資料屬營業秘密，是不上傳明文的動機（同儕審查的出處） | 全文 | [論文](https://doi.org/10.3390/jcp3010004) | 已查證（OpenAlex） |

既有條目：

| 編號 | 名稱 | 用途與關鍵數字 | 核對 |
|---|---|---|---|
| [148](#ref-148) | Garimella et al., ASPLOS 2023 | 以 Poisson 到達率評估私密推論，指出只看單次推論會漏掉最多 88% 的端到端開銷；client 是 Atom 板，能耗用 PowerTOP 估計。我們沿用「到達率 → 佇列 → 瓶頸位置」的評估方式 | 全文 |
| [95](#ref-95) | LogCA, ISCA 2017 | 卸載的 break-even 模型：每次呼叫的固定成本與批次大小 k 的關係 | — |
| [101](#ref-101) | Hill & Marty, 2008 | Amdahl 定律：加密加速後瓶頸轉移到編碼 | — |
| [131](#ref-131) | Hoefler & Belli, SC 2015 | 效能報告的 12 條規則（多次量測、信賴區間、基準要強） | — |

## R6. 基礎理論、參數安全與平台文件

189–198 是 10-16 提案簡報參考文獻中，10-18 原表沒有收錄的 10 筆（9 筆基礎文獻與平台文件，另加原本只以人名出現的 Amdahl 1967）。

| 編號 | 題目與作者 | 出處 | 用途 | 核對 | 連結 | 查證 |
|---|---|---|---|---|---|---|
| 189 | <a id="ref-189"></a>**Fully homomorphic encryption using ideal lattices**<br>Craig Gentry | STOC 2009 | 第一個 FHE 構造；動機段的歷史起點 | — | [論文](https://doi.org/10.1145/1536414.1536440) | 已查證（OpenAlex） |
| 190 | <a id="ref-190"></a>**An Algorithm for the Machine Calculation of Complex Fourier Series**<br>James W. Cooley, John W. Tukey | Math. Comp. 19(90), 1965 | FFT 與 NTT 的蝶形結構（ARM 端的 IFFT 編碼、PL 端的 NTT） | — | [論文](https://doi.org/10.1090/S0025-5718-1965-0178586-1) | 已查證（OpenAlex） |
| 191 | <a id="ref-191"></a>**Modular Multiplication Without Trial Division**<br>Peter L. Montgomery | Math. Comp. 44(170), 1985 | 不用除法的模乘；PL 的 Montgomery 乘法器 | — | [論文](https://doi.org/10.1090/S0025-5718-1985-0777282-X) | 已查證（OpenAlex） |
| 192 | <a id="ref-192"></a>**Implementing the Rivest Shamir and Adleman Public Key Encryption Algorithm on a Standard Digital Signal Processor**<br>Paul Barrett | CRYPTO '86, LNCS 263 | Barrett 模約化；與 Montgomery 的對照（9 篇種子論文引用） | — | [論文](https://doi.org/10.1007/3-540-47721-7_24) | 書目依出版社（OpenAlex 紀錄年份有誤） |
| 193 | <a id="ref-193"></a>**On lattices, learning with errors, random linear codes, and cryptography**<br>Oded Regev | STOC 2005 | LWE 問題 | — | [論文](https://doi.org/10.1145/1060590.1060603) | 已查證（OpenAlex） |
| 194 | <a id="ref-194"></a>**On Ideal Lattices and Learning with Errors over Rings**<br>Vadim Lyubashevsky, Chris Peikert, Oded Regev | EUROCRYPT 2010, LNCS 6110 | RLWE 問題，CKKS 安全性的基礎 | — | [論文](https://doi.org/10.1007/978-3-642-13190-5_1) · [全文](https://eprint.iacr.org/2012/230) | 書目依出版社 |
| 195 | <a id="ref-195"></a>**Validity of the single processor approach to achieving large scale computing capabilities**<br>Gene M. Amdahl | AFIPS SJCC 1967 | 加速比的上限；瓶頸轉移敘事的原始出處 | — | [論文](https://doi.org/10.1145/1465482.1465560) | 已查證（OpenAlex） |
| 196 | <a id="ref-196"></a>**AXI DMA LogiCORE IP Product Guide (PG021)**<br>AMD | AMD 文件 | V8b 使用的 AXI DMA 簡單模式、burst 與中斷設定 | — | [文件](https://docs.amd.com/r/en-US/pg021_axi_dma) | 連結可開（2026-12-18） |
| 197 | <a id="ref-197"></a>**Vitis High-Level Synthesis User Guide (UG1399)**<br>AMD | AMD 文件 | HLS 的 DATAFLOW、II、FIFO 等 pragma | — | [文件](https://docs.amd.com/r/en-US/ug1399-vitis-hls) | 連結可開（2026-12-18） |
| 198 | <a id="ref-198"></a>**Kria K26 SOM Data Sheet (DS987)**<br>AMD | AMD 文件 | K26 SOM 規格（4×Cortex-A53、PL 資源） | — | [文件](https://docs.amd.com/r/en-US/ds987-k26-som) | 連結可開（2026-12-18） |

既有條目：[134](#ref-134) CKKS；[144](#ref-144) Full-RNS CKKS；[77](#ref-77) Longa–Naehrig；[78](#ref-78) Harvey；[123](#ref-123) UG1085（PS／PL 介面）；[130](#ref-130) HE Security Standard 與 [132](#ref-132) Security Guidelines（「128 位元等級的參數」的依據：N=4096 時 logQ ≤ 109；新版指南為 106，後者有 3 篇種子論文引用）；[141](#ref-141)–[143](#ref-143) 稀疏 secret 攻擊（說明 V3–V5 的稀疏參數為何被淘汰）。

## R7. 非學術來源

10-11 規劃簡報用來說明研究動機的法規、事件、產品與資料來源。這些只支撐動機，不支撐效能主張。「連結」欄的狀態是 2026-12-18 自動開啟的結果。

| 編號 | 來源 | 內容與用途 | 連結 |
|---|---|---|---|
| 199 | <a id="ref-199"></a>臺灣《個人資料保護法》第 6 條（全國法規資料庫；簡報擷取日 2026-11-10） | 病歷、醫療、健康檢查等個資原則上不得蒐集、處理或利用，另列例外；「雲端不應取得明文」的法律依據 | [條文](https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=I0050021&flno=6)（可開） |
| 200 | <a id="ref-200"></a>GDPR（Regulation (EU) 2016/679）第 9 條第 1 項（EUR-Lex） | 基因、生物特徵與健康資料的處理原則上禁止 | [條文](https://eur-lex.europa.eu/eli/reg/2016/679/oj)（可開） |
| 201 | <a id="ref-201"></a>iThome，2025-03-05 報導 | 臺灣兩家大型醫院 2025 年 2–3 月遭同一勒索軟體攻擊；駭客聲稱握有 1,660 萬筆病人資料（**未經官方證實**） | 簡報只記出處與日期，網址待補 |
| 202 | <a id="ref-202"></a>美國衛生及公共服務部（HHS），Change Healthcare 事件說明 | 2024 年事件，約 1.927 億人受影響 | [說明頁](https://www.hhs.gov/hipaa/for-professionals/special-topics/change-healthcare-cybersecurity-incident-frequently-asked-questions/index.html)（自動開啟 403，待人工確認） |
| 203 | <a id="ref-203"></a>DARPA，DPRIVE 計畫頁（計畫已結束，頁面留存） | 資料運算前必須解密；FHE 是解法但太慢，所以投資硬體加速（目標是伺服器晶片） | [計畫頁](https://www.darpa.mil/research/programs/data-protection-in-virtual-environments)（可開） |
| 204 | <a id="ref-204"></a>TEE.fail 研究團隊網站 | Intel 與 AMD 可信執行環境的保證可被低成本攻破；說明不依賴可信硬體的保護有其必要 | [網站](https://tee.fail/)（可開） |
| 205 | <a id="ref-205"></a>Microsoft Research，Password Monitor（2021） | Edge 瀏覽器以 HE 檢查密碼是否外洩，微軟取不到密碼；裝置端加密的商業前例 | [文章](https://www.microsoft.com/en-us/research/blog/password-monitor-safeguarding-passwords-in-microsoft-edge/)（可開） |
| 206 | <a id="ref-206"></a>AMD，KV260 Vision AI Starter Kit 產品頁 | 平台規格與定位（一般商用的邊緣 SoC 板） | [產品頁](https://www.amd.com/en/products/system-on-modules/kria/k26/kv260-vision-starter-kit.html)（可開） |
| 207 | <a id="ref-207"></a>UCI Machine Learning Repository，CDC Diabetes Health Indicators | 253,680 筆；健康風險模型的資料來源。模型只驗證流程，不宣稱醫療用途 | [資料集](https://archive.ics.uci.edu/dataset/891/cdc+diabetes+health+indicators)（可開） |
| 208 | <a id="ref-208"></a>衛生福利部國民健康署，糖尿病統計 | 臺灣約 200 多萬糖尿病病友、每年約增 25,000 人；應用情境的背景數字 | 簡報只記機構名稱，網址待補 |
| 209 | <a id="ref-209"></a>Bluetooth SIG，血壓計的藍牙標準規格 | 早期規劃以藍牙讀血壓計；2026-11-20 起展示改用虛構問卷，不再讀健康裝置，只留作追溯 | 簡報未寫規格名稱，待補 |

Apple 的 Swift Homomorphic Encryption（2024，iPhone 來電辨識）見 [68](#ref-68)。

## 2026-10-18 原始查證表（編號 1–156）

以下是 10-18 的原始表格，只做書目查證。數字的核對層級與更正，以上方 R1–R7 為準。

- **優先度**：★★★ 先讀（定位與基準點的核心）；★★ 重要；★ 需要時再讀。
- **查證**：「已查證」＝題名、出處與連結都確認；「已查證（修正）」＝確認存在，但修正了部分欄位；題名與連結都由查證代理逐篇比對過 DOI（Crossref）或官方頁面。
- **連結**：「論文」優先用 DOI；「全文」是可免費閱讀的版本（arXiv、IACR ePrint、作者頁面、NSF PAR）。IEEE、ACM 的全文多半要透過學校圖書館。
- 有些數字只來自摘要或其他論文的比較表；引用前請讀原文核對。12-18 的核對結果：Aloha-HE 已讀全文；Guerrini 仍只有摘要；CAEA 仍是轉引（見 R1）。

## 建議閱讀順序（2026-10-18 版，先讀這 16 篇）

本順序依 10-18 的「切分方法」定位排序；依目前主張的順序見上方[依主張的優先閱讀](#依主張的優先閱讀2026-12-18)。

| 順序 | 編號 | 題目 | 出處 | 為什麼先讀 |
|---|---|---|---|---|
| 1 | [1](#ref-1) | Exploring a Resource-Efficient NTT FPGA Accelerator for Fully Homomorphic Encryption | DATE 2026 | 同板同題的直接對手：KV260 上 NTT 加速器接進 HEAAN（encode 4.47×、encrypt 3.63×，僅摘要）；全文至 12-18 仍未取得；同組的完整版 ReFHE-NTT 見 [159](#ref-159) |
| 2 | [3](#ref-3) | Aloha-HE: A Low-Area Hardware Accelerator for Client-Side Operations in Homomorphic Encryption | DATE 2024 | 整條 CKKS client（含 FFT 編碼）放進 FPGA，MIT 開源；client 加速器的基準，也是可移植的 RTL |
| 3 | [57](#ref-57) | SEAL-Embedded: A Homomorphic Encryption Library for the Internet of Things | TCHES 2021 | SEAL-Embedded：與我們幾乎同參數的 IoT CKKS client 函式庫（MIT）；ARM 端的首要基準（基準階梯 L1），尚未在 A53 上量 |
| 4 | [6](#ref-6) | FPGA-Based High-Performance Parallel Architecture for Homomorphic Computing on Encrypted Data | HPCA 2019 | 唯一找到的頂會 ARM＋FPGA（ZCU102）HE 系統；DMA、分塊、通訊成本的同家族基準；原始碼 HEAT |
| 5 | [81](#ref-81) | Software/Hardware Codesign of the Post Quantum Cryptography Algorithm NTRUEncrypt Using High-Level Synthesis and Register-Transfer Level Design Methodologies | FPL 2019 | GMU：同一顆 A53 上 NTRU 的 profiling、卸載、分層報告；DMA 占呼叫一半，整體只快 2.4–3.9× |
| 6 | [5](#ref-5) | Client-Optimized Algorithms and Acceleration for Encrypted Compute Offloading | ASPLOS 2022 | CHOCO-TACO：client 端加速的頂會代表；證明只加速 NTT 不夠；31,340 種組態的設計空間探索 |
| 7 | [4](#ref-4) | RISE: RISC-V SoC for En/Decryption Acceleration on the Edge for Homomorphic Encryption | IEEE TVLSI 2023 | RISE：與我們同參數（N=4096、3×30-bit）的 client SoC；依 profiling 逐版卸載（含取樣）的方法範例 |
| 8 | [10](#ref-10) | A Compact and Efficient Hardware Accelerator for RNS-CKKS En/Decoding and En/Decryption | IEEE TCAS-II 2025 | CAEA：目前最精簡的 client encode／encrypt／decrypt／decode 加速器（Kintex-7、Zynq US+） |
| 9 | [2](#ref-2) | High-Throughput FPGA Acceleration of the Number Theoretic Transform for FV Homomorphic Encryption | HEART 2026 | ZCU102 上 N=4096、30-bit 的 NTT 乘法，開源（衍生自 HEAT）；同參數的 FPGA 乘法基準 |
| 10 | [39](#ref-39) | OpenNTT: An Automated Toolchain for Compiling High-Performance NTT Accelerators in FHE (journal extension: A Flexible Hardware Design Tool for Fast Fourier and Number-Theoretic Transformation Architectures, IEEE TCAD vol. 45, no. 5, 2026, early access 2025, DOI 10.1109/TCAD.2025.3595834) | ICCAD 2024 | OpenNTT：MIT 開源 NTT 產生器，N=4096 範例已在 PYNQ-Z2 上板；首選的 PL 對照組 |
| 11 | [56](#ref-56) | Neon NTT: Faster Dilithium, Kyber, and Saber on Cortex-A72 and Apple M1 | TCHES 2022 | Neon NTT：ARMv8 NEON NTT 的 SOTA（約 2.2 cycles/butterfly）；ARM NTT 節點的下界參考 |
| 12 | [95](#ref-95) | LogCA: A High-Level Performance Model for Hardware Accelerators | ISCA 2017 | LogCA：加速器卸載模型與 break-even granularity；說明每次呼叫的固定成本要靠批次攤提 |
| 13 | [97](#ref-97) | Multiprocessor Scheduling with the Aid of Network Flow Algorithms | IEEE TSE 1977 | Stone：雙處理器 min-cut 指派；我們切分模型的理論基礎 |
| 14 | [96](#ref-96) | Performance-Effective and Low-Complexity Task Scheduling for Heterogeneous Computing | IEEE TPDS 2002 | HEFT：異質處理器上 DAG 排程（makespan）的標準演算法 |
| 15 | [130](#ref-130) | Homomorphic Encryption Security Standard (v1.1) | HomomorphicEncryption.org 2018 | HE 安全標準：N=4096 時 logQ ≤ 109（128-bit classical） |
| 16 | [131](#ref-131) | Scientific Benchmarking of Parallel Computing Systems: Twelve Ways to Tell the Masses when Reporting Performance Results | SC 2015 | Hoefler & Belli：平行系統效能報告的 12 條規則；回應教授第 1 點的方法依據 |

## 分類（10-18 原表）

- [A. 最接近的研究（定位用）](#a-最接近的研究定位用)（9 篇）
- [B. Client 端加速器與替代路線（HHE）](#b-client-端加速器與替代路線hhe)（15 篇）
- [C. FPGA／ASIC FHE 加速器（架構與資料搬移的參考）](#c-fpgaasic-fhe-加速器架構與資料搬移的參考)（14 篇）
- [D. NTT 核心與可重用的硬體 IP](#d-ntt-核心與可重用的硬體-ip)（17 篇）
- [E. ARM 軟體基準與函式庫](#e-arm-軟體基準與函式庫)（24 篇）
- [F. ARM＋FPGA 軟硬體協同設計（格密碼與其他應用）](#f-armfpga-軟硬體協同設計格密碼與其他應用)（15 篇）
- [G. 軟硬體切分理論與效能模型](#g-軟硬體切分理論與效能模型)（18 篇）
- [H. 資料搬移、快取一致性與延遲隱藏](#h-資料搬移快取一致性與延遲隱藏)（17 篇）
- [I. 安全參數與公平評測](#i-安全參數與公平評測)（18 篇）
- [J. 隱私推論應用與定位](#j-隱私推論應用與定位)（9 篇）

## A. 最接近的研究（定位用）

| 編號 | 優先 | 題目與作者 | 出處 | 為什麼讀 | 連結 | 查證 |
|---|---|---|---|---|---|---|
| 1 | ★★★ | <a id="ref-1"></a>**Exploring a Resource-Efficient NTT FPGA Accelerator for Fully Homomorphic Encryption**<br>Valentino Guerrini, Giuseppe Sorrentino, Davide Conficconi | DATE 2026 | 同板同題的直接對手：KV260 上 NTT 加速器接進 HEAAN（encode 4.47×、encrypt 3.63×，僅摘要）；全文至 12-18 仍未取得；同組的完整版 ReFHE-NTT 見 [159](#ref-159) | [論文](https://doi.org/10.23919/DATE69613.2026.11539423) · [全文](https://researchr.org/publication/GuerriniSC26/bibtex) | 已查證（修正） |
| 2 | ★★★ | <a id="ref-2"></a>**High-Throughput FPGA Acceleration of the Number Theoretic Transform for FV Homomorphic Encryption**<br>Benjamin Steeg, Zahra Mojtahedin, Hassan Nassar, et al. | HEART 2026 | ZCU102 上 N=4096、30-bit 的 NTT 乘法，開源（衍生自 HEAT）；同參數的 FPGA 乘法基準 | [論文](https://doi.org/10.1145/3814576.3814577) · [全文](https://publikationen.bibliothek.kit.edu/1000197244/190278055) · [程式碼](https://github.com/B-Ste/fpga_ntt_accelerator) | 已查證 |
| 3 | ★★★ | <a id="ref-3"></a>**Aloha-HE: A Low-Area Hardware Accelerator for Client-Side Operations in Homomorphic Encryption**<br>Florian Krieger, Florian Hirner, Ahmet Can Mert, et al. | DATE 2024 | 整條 CKKS client（含 FFT 編碼）放進 FPGA，MIT 開源；client 加速器的基準，也是可移植的 RTL | [論文](https://doi.org/10.23919/DATE58400.2024.10546608) · [全文](https://eprint.iacr.org/2023/1736) · [程式碼](https://github.com/flokrieger/Aloha-HE) | 已查證 |
| 4 | ★★★ | <a id="ref-4"></a>**RISE: RISC-V SoC for En/Decryption Acceleration on the Edge for Homomorphic Encryption**<br>Zahra Azad, Guowei Yang, Rashmi Agrawal, et al. | IEEE TVLSI 2023 | RISE：與我們同參數（N=4096、3×30-bit）的 client SoC；依 profiling 逐版卸載（含取樣）的方法範例 | [論文](https://doi.org/10.1109/TVLSI.2023.3288754) · [全文](https://arxiv.org/abs/2302.07104) | 已查證（修正） |
| 5 | ★★★ | <a id="ref-5"></a>**Client-Optimized Algorithms and Acceleration for Encrypted Compute Offloading**<br>McKenzie van der Hagen, Brandon Lucia | ASPLOS 2022 | CHOCO-TACO：client 端加速的頂會代表；證明只加速 NTT 不夠；31,340 種組態的設計空間探索 | [論文](https://doi.org/10.1145/3503222.3507737) · [全文](https://par.nsf.gov/servlets/purl/10404550) | 已查證（修正） |
| 6 | ★★★ | <a id="ref-6"></a>**FPGA-Based High-Performance Parallel Architecture for Homomorphic Computing on Encrypted Data**<br>Sujoy Sinha Roy, Furkan Turan, Kimmo Järvinen, et al. | HPCA 2019 | 唯一找到的頂會 ARM＋FPGA（ZCU102）HE 系統；DMA、分塊、通訊成本的同家族基準；原始碼 HEAT | [論文](https://doi.org/10.1109/HPCA.2019.00052) · [全文](https://eprint.iacr.org/2019/160) · [程式碼](https://github.com/KULeuven-COSIC/HEAT) | 已查證 |
| 7 | ★★ | <a id="ref-7"></a>**VLSI Design and FPGA Implementation of an NTT Hardware Accelerator for Homomorphic SEAL-Embedded Library**<br>Stefano Di Matteo, Matteo Lo Gerfo, Sergio Saponara | IEEE Access 2023 | ZCU106 上為 SEAL-Embedded 做 NTT 加速；kernel 約 1000× vs 整體約 20× 的對照（基準是 RISC-V 軟核） | [論文](https://doi.org/10.1109/ACCESS.2023.3295245) · [全文](https://ieeexplore.ieee.org/document/10182260) | 已查證（修正） |
| 8 | ★ | <a id="ref-8"></a>**基于Zynq平台的BFV全同态加密算法高效实现 (Efficient implementation for BFV fully homomorphic encryption algorithm based on Zynq platform)**<br>杨亚涛 (Yang Yatao), 曹景沛 (Cao Jingpei), 陈亮宇 (Chen Liangyu), et al. | 通信學報 2024 | Zynq 上的 BFV 加速（中文期刊）；傳輸占乘法時間的比例可對照 | [論文](https://doi.org/10.11959/j.issn.1000-436x.2024160) | 已查證 |
| 9 | ★ | <a id="ref-9"></a>**Design and Verification of a Hardware Accelerator for Homomorphic Encryption**<br>作者姓名未顯示於紀錄頁（指導教授 Prof. Sergio Saponara；共同指導 Stefano Di Matteo），University of Pisa | 比薩大學碩士論文 2022 | ZCU106 上把 SEAL-Embedded 的加密搬到 PL；基準是 RISC-V 軟核，屬弱基準的例子 | [論文](https://etd.adm.unipi.it/t/etd-06032022-224653) | 已查證（修正） |

## B. Client 端加速器與替代路線（HHE）

| 編號 | 優先 | 題目與作者 | 出處 | 為什麼讀 | 連結 | 查證 |
|---|---|---|---|---|---|---|
| 10 | ★★★ | <a id="ref-10"></a>**A Compact and Efficient Hardware Accelerator for RNS-CKKS En/Decoding and En/Decryption**<br>Jianfei Wang, Chen Yang, Jia Hou, et al. | IEEE TCAS-II 2025 | CAEA：目前最精簡的 client encode／encrypt／decrypt／decode 加速器（Kintex-7、Zynq US+） | [論文](https://doi.org/10.1109/TCSII.2024.3454024) | 已查證（修正） |
| 11 | ★★ | <a id="ref-11"></a>**Presto: Hardware Acceleration of Ciphers for Hybrid Homomorphic Encryption**<br>Yeonsoo Jeon, Lewis Liu, Mattan Erez et al. | ISLPED 2026 | Presto：HHE 密碼在 ARM＋FPGA（PS/PL）上分工，以 PS-only 為基準、用板上 PMBus 量功耗；以 FIFO 解耦亂數產生、prefetch 金鑰來隱藏傳輸（引用請用 ISLPED 版；程式碼連結是 server 端 GPU 實作。12-18 註：arXiv v1 的平台是 VCU118，PS/PL 的描述尚未核對，見 R4） | [論文](https://doi.org/10.1145/3816440.3818571) · [全文](https://dl.acm.org/doi/pdf/10.1145/3816440.3818571) · [程式碼](https://github.com/asdfvg123/HEonGPU/tree/rtf) | 已查證（修正） |
| 12 | ★★ | <a id="ref-12"></a>**Privacy at your Fingertips: Enabling Rapid Client-Side Operations in Fully Homomorphic Encryption**<br>Aikata Aikata, Florian Krieger, Sujoy Sinha Roy | EuroS&P 2026 | 主張 client 可以完全不做 encode／decode，減少 97% client 運算與通訊；演算法層的替代路線 | [論文](https://eprint.iacr.org/2026/515) · [全文](https://eprint.iacr.org/2026/515.pdf) | 已查證（修正） |
| 13 | ★★ | <a id="ref-13"></a>**ABC-FHE: A Resource-Efficient Accelerator Enabling Bootstrappable Parameters for Client-Side Fully Homomorphic Encryption**<br>Sungwoong Yune, Hyojeong Lee, Adiwena Putra, et al. | DAC 2025 | ABC-FHE：client 端 ASIC，NTT 與 FFT 共用可重組引擎、雙緩衝 scratchpad、on-chip PRNG | [論文](https://doi.org/10.1109/DAC63849.2025.11132592) · [全文](https://arxiv.org/abs/2506.08461) | 已查證（修正） |
| 14 | ★★ | <a id="ref-14"></a>**DNA-HHE: Dual-mode Near-network Accelerator for Hybrid Homomorphic Encryption on the Edge**<br>Yifan Zhao, Xinglong Yu, Yi Sun, et al. | ISCAS 2026（arXiv 2512.18589；DOI 10.1109/ISCAS66217.2026.11562271） | DNA-HHE：CKKS＋Rubato 雙模 client 加速器；密文傳輸占端到端 16.7–50.6%；附 Aloha-HE／CAEA 的比較表 | [論文](https://arxiv.org/abs/2512.18589) · [全文](https://arxiv.org/pdf/2512.18589) | 已查證 |
| 15 | ★★ | <a id="ref-15"></a>**PASTA on Edge: Cryptoprocessor for Hybrid Homomorphic Encryption**<br>Aikata Aikata, Daniel Sanz Sobrino, Sujoy Sinha Roy | DATE 2025 | PASTA on Edge：HHE client 處理器，宣稱比公鑰 FHE client 加速器快 97× | [論文](https://eprint.iacr.org/2024/1919) · [全文](https://eprint.iacr.org/2024/1919.pdf) | 已查證 |
| 16 | ★★ | <a id="ref-16"></a>**Transciphering Framework for Approximate Homomorphic Encryption**<br>Jihoon Cho, Jincheol Ha, Seongkwang Kim et al. | ASIACRYPT 2021 | HERA／RtF：近似 HE 的 transciphering 框架，client 加密 1.6 µs | [論文](https://doi.org/10.1007/978-3-030-92078-4_22) · [全文](https://eprint.iacr.org/2020/1335) · [程式碼](https://github.com/KAIST-CryptLab/RtF-Transciphering) | 已查證（修正） |
| 17 | ★ | <a id="ref-17"></a>**Attacking and Securing Hybrid Homomorphic Encryption Against Power Analysis**<br>Aikata Aikata, Maciej Czuprynko, Nedžma Musovic et al. | DATE 2026 | HHE 的功耗分析攻擊與防護（HERA 40 條 trace 即可還原金鑰） | [論文](https://eprint.iacr.org/2025/2302) | 已查證 |
| 18 | ★ | <a id="ref-18"></a>**HHEML: Hybrid Homomorphic Encryption for Privacy-Preserving Machine Learning on Edge**<br>Yu Hin Chan, Hao Yang, Shiyu Shen, et al. | FPT 2025（arXiv 2510.20243；DOI 10.1109/ICFPT67023.2025.00045） | HHEML：PYNQ-Z2 上的 HHE client，ARM 只做編排 | [論文](https://arxiv.org/abs/2510.20243) · [全文](https://arxiv.org/pdf/2510.20243) | 已查證 |
| 19 | ★ | <a id="ref-19"></a>**Configurable Encryption and Decryption Architectures for CKKS-Based Homomorphic Encryption**<br>Jaehyeok Lee, Phap Ngoc Duong, Hanho Lee | MDPI Sensors 2023 | 可設定的 CKKS 加解密架構，用掉整顆大型 FPGA；層級較低，僅供參考 | [論文](https://doi.org/10.3390/s23177389) · [全文](https://pmc.ncbi.nlm.nih.gov/articles/PMC10490559/) | 已查證 |
| 20 | ★ | <a id="ref-20"></a>**HERMES: Efficient Ring Packing Using MLWE Ciphertexts and Application to Transciphering**<br>Youngjin Bae, Jung Hee Cheon, Jaehyung Kim et al. | CRYPTO 2023 | HERMES：transciphering 的 server 端成本比較 | [論文](https://doi.org/10.1007/978-3-031-38551-3_2) · [全文](https://eprint.iacr.org/2023/1244) | 已查證（修正） |
| 21 | ★ | <a id="ref-21"></a>**Pasta: A Case for Hybrid Homomorphic Encryption**<br>Christoph Dobraunig, Lorenzo Grassi, Lukas Helminger et al. | TCHES 2023 | Pasta：為 HHE 設計的對稱密碼 | [論文](https://doi.org/10.46586/tches.v2023.i3.30-73) · [全文](https://eprint.iacr.org/2021/731) · [程式碼](https://artifacts.iacr.org/tches/2023/a13/) | 已查證 |
| 22 | ★ | <a id="ref-22"></a>**RACE: RISC-V SoC for En/decryption Acceleration on the Edge for Homomorphic Computation**<br>Zahra Azad, Guowei Yang, Rashmi Agrawal, et al. | ISLPED 2022 | RACE：RISE 的前身，只卸載加解密；可看兩版之間切分如何演進 | [論文](https://doi.org/10.1145/3531437.3539725) | 已查證（修正） |
| 23 | ★ | <a id="ref-23"></a>**Rubato: Noisy Ciphers for Approximate Homomorphic Encryption**<br>Jincheol Ha, Seongkwang Kim, Byeonghak Lee et al. | EUROCRYPT 2022 | Rubato：近似 HE 用的 noisy cipher（部分參數已被攻破） | [論文](https://doi.org/10.1007/978-3-031-06944-4_20) · [全文](https://eprint.iacr.org/2022/537) · [程式碼](https://github.com/KAIST-CryptLab/Rubato) | 已查證 |
| 24 | ★ | <a id="ref-24"></a>**Design and Implementation of Encryption/Decryption Architectures for BFV Homomorphic Encryption Scheme**<br>Ahmet Can Mert, Erdinç Öztürk, Erkay Savaş | IEEE TVLSI 2020 | BFV 加解密的硬體架構（Mert 等）；client 端加解密硬體的早期參考 | [論文](https://doi.org/10.1109/TVLSI.2019.2943127) · [全文](https://research.sabanciuniv.edu/id/eprint/40087/) | 已查證（修正） |

## C. FPGA／ASIC FHE 加速器（架構與資料搬移的參考）

| 編號 | 優先 | 題目與作者 | 出處 | 為什麼讀 | 連結 | 查證 |
|---|---|---|---|---|---|---|
| 25 | ★★ | <a id="ref-25"></a>**SoK: Fully Homomorphic Encryption Accelerators**<br>Junxue Zhang, Xiaodian Cheng, Liu Yang, et al. | ACM CSUR 2024 | FHE 加速器的 SoK 綜述（以 server 端為主），快速掌握全貌 | [論文](https://doi.org/10.1145/3676955) · [全文](https://arxiv.org/abs/2212.01713) | 已查證 |
| 26 | ★★ | <a id="ref-26"></a>**ARK: Fully Homomorphic Encryption Accelerator with Runtime Data Generation and Inter-Operation Key Reuse**<br>Jongmin Kim, Gwangho Lee, Sangpyo Kim et al. | MICRO 2022 | ARK：runtime data generation 與 inter-operation key reuse，用計算換搬移 | [論文](https://doi.org/10.1109/MICRO56248.2022.00086) · [全文](https://arxiv.org/abs/2205.00922) | 已查證（修正） |
| 27 | ★★ | <a id="ref-27"></a>**coxHE: A software-hardware co-design framework for FPGA acceleration of homomorphic computation**<br>Mingqin Han, Yilan Zhu, Qian Lou, et al. | DATE 2022 | coxHE：解析延遲模型＋資源模型＋誤差模型做設計空間探索，求 Pareto 解；建模方法可借用 | [論文](https://past.date-conference.com/proceedings-archive/2022/html/0412.html) · [全文](https://past.date-conference.com/proceedings-archive/2022/pdf/0412.pdf) | 已查證 |
| 28 | ★★ | <a id="ref-28"></a>**HEAWS: An Accelerator for Homomorphic Encryption on the Amazon AWS FPGA**<br>Furkan Turan, Sujoy Sinha Roy, Ingrid Verbauwhede | IEEE TC 2020 | HEAWS：Linux driver＋XDMA 的 HE 加速器，明言 HW/SW 介面效率至關重要 | [論文](https://doi.org/10.1109/TC.2020.2988765) · [全文](https://lirias.kuleuven.be/retrieve/64b791f7-4849-4d26-b942-526a8a0e5804) | 已查證（修正） |
| 29 | ★★ | <a id="ref-29"></a>**HEAX: An Architecture for Computing on Encrypted Data**<br>M. Sadegh Riazi, Kim Laine, Blake Pelton, et al. | ASPLOS 2020 | HEAX：金鑰留在 FPGA、雙緩衝與四緩衝、每次至少傳一整個多項式；ops/s 的報告格式 | [論文](https://doi.org/10.1145/3373376.3378523) · [全文](https://arxiv.org/abs/1909.09731) | 已查證（修正） |
| 30 | ★ | <a id="ref-30"></a>**FPGA Acceleration of Fully Homomorphic Encryption with Adaptive Key Switching**<br>Zhihan Xu, Jayashree Adivarahan, Rajgopal Kannan, et al. | arXiv 2026（預印本） | 以效能模型在 runtime 選擇 key-switching 演算法；模型導向決策的例子 | [論文](https://arxiv.org/abs/2609.09423) · [全文](https://arxiv.org/pdf/2609.09423) | 已查證 |
| 31 | ★ | <a id="ref-31"></a>**CASA: A Compact and Scalable Accelerator for Approximate Homomorphic Encryption**<br>Pengzhou He, Samira Carolina Oliva Madrigal, Çetin Kaya Koç, et al. | TCHES 2024 | CASA：ZCU102 上精簡的 CKKS key switching；ADP 正規化與 AXI 頻寬檢查 | [論文](https://doi.org/10.46586/tches.v2024.i2.451-480) · [全文](https://tches.iacr.org/index.php/TCHES/article/view/11436) | 已查證（修正） |
| 32 | ★ | <a id="ref-32"></a>**FAB: An FPGA-based Accelerator for Bootstrappable Fully Homomorphic Encryption**<br>Rashmi Agrawal, Leo de Castro, Guowei Yang, et al. | HPCA 2023 | FAB：金鑰預載到 HBM、kernel 執行中不與 host 交換資料、key prefetch | [論文](https://doi.org/10.1109/HPCA56546.2023.10070953) · [全文](https://arxiv.org/pdf/2207.11872) | 已查證（修正） |
| 33 | ★ | <a id="ref-33"></a>**FPT: A Fixed-Point Accelerator for Torus Fully Homomorphic Encryption**<br>Michiel Van Beirendonck, Jan-Pieter D'Anvers, Furkan Turan, et al. | CCS 2023 | FPT：TFHE 的 FPGA 加速器，FFT 定點化的參考 | [論文](https://doi.org/10.1145/3576915.3623159) · [全文](https://arxiv.org/abs/2211.13696) · [程式碼](https://github.com/KULeuven-COSIC/fpt-demo) | 已查證 |
| 34 | ★ | <a id="ref-34"></a>**Medha: Microcoded Hardware Accelerator for computing on Encrypted Data**<br>Ahmet Can Mert, Aikata, Sunmin Kwon, et al. | TCHES 2023 | Medha：小參數全部 on-chip，硬體 PRNG 產生一半的金鑰 | [論文](https://doi.org/10.46586/tches.v2023.i1.463-500) · [全文](https://tches.iacr.org/index.php/TCHES/article/view/9959) | 已查證 |
| 35 | ★ | <a id="ref-35"></a>**Poseidon: Practical Homomorphic Encryption Accelerator**<br>Yinghao Yang, Huaizhi Zhang, Shengyu Fan, et al. | HPCA 2023 | Poseidon：以 operator fusion 為主的 FPGA HE 加速器 | [論文](https://doi.org/10.1109/HPCA56546.2023.10070984) | 已查證 |
| 36 | ★ | <a id="ref-36"></a>**CraterLake: A Hardware Accelerator for Efficient Unbounded Computation on Encrypted Data**<br>Nikola Samardzic, Axel Feldmann, Aleksandar Krastev, et al. | ISCA 2022 | CraterLake：在晶片上由 seed 產生 key-switch hint 的亂數部分 | [論文](https://doi.org/10.1145/3470496.3527393) · [全文](https://people.csail.mit.edu/sanchez/papers/2022.craterlake.isca.pdf) | 已查證 |
| 37 | ★ | <a id="ref-37"></a>**F1: A Fast and Programmable Accelerator for Fully Homomorphic Encryption**<br>Nikola Samardzic, Axel Feldmann, Aleksandar Krastev et al. | MICRO 2021 | F1：FHE ASIC；也是「不要只跟單核比」這個批評的出處 | [論文](https://doi.org/10.1145/3466752.3480070) · [全文](https://arxiv.org/abs/2109.05371) | 已查證 |
| 38 | ★ | <a id="ref-38"></a>**HEPCloud: An FPGA-based Multicore Processor for FV Somewhat Homomorphic Function Evaluation**<br>Sujoy Sinha Roy, Kimmo Järvinen, Jo Vliegen et al. | IEEE TC 2018 | HEPCloud：26.67 s 的乘法中只有 3.36 s 是計算——資料搬移吃掉加速的經典案例 | [論文](https://doi.org/10.1109/TC.2018.2816640) · [全文](https://hdl.handle.net/10138/308151) | 已查證 |

## D. NTT 核心與可重用的硬體 IP

| 編號 | 優先 | 題目與作者 | 出處 | 為什麼讀 | 連結 | 查證 |
|---|---|---|---|---|---|---|
| 39 | ★★★ | <a id="ref-39"></a>**OpenNTT: An Automated Toolchain for Compiling High-Performance NTT Accelerators in FHE (journal extension: A Flexible Hardware Design Tool for Fast Fourier and Number-Theoretic Transformation Architectures, IEEE TCAD vol. 45, no. 5, 2026, early access 2025, DOI 10.1109/TCAD.2025.3595834)**<br>Florian Krieger, Florian Hirner, Ahmet Can Mert et al. | ICCAD 2024 | OpenNTT：MIT 開源 NTT 產生器，N=4096 範例已在 PYNQ-Z2 上板；首選的 PL 對照組 | [論文](https://doi.org/10.1145/3676536.3697123) · [全文](https://eprint.iacr.org/2024/1740) · [程式碼](https://github.com/flokrieger/OpenNTT) | 已查證（修正） |
| 40 | ★★ | <a id="ref-40"></a>**Proteus: A Pipelined NTT Architecture Generator**<br>Florian Hirner, Ahmet Can Mert, Sujoy Sinha Roy | IEEE TVLSI 2024 | Proteus：SDF／MDC 串流 NTT 產生器（開源），邊收資料邊計算 | [論文](https://doi.org/10.1109/TVLSI.2024.3377366) · [全文](https://eprint.iacr.org/2023/267) · [程式碼](https://github.com/florianhirner/proteus) | 已查證 |
| 41 | ★★ | <a id="ref-41"></a>**An Extensive Study of Flexible Design Methods for the Number Theoretic Transform**<br>Ahmet Can Mert, Emre Karabulut, Erdinç Öztürk et al. | IEEE TC 2022 | 參數化 NTT（開源 parametric-ntt）；RTL vs HLS 的大規模比較與 N=4096 數據點 | [論文](https://doi.org/10.1109/TC.2020.3017930) · [全文](https://research.ece.ncsu.edu/wp-content/uploads/sites/8/Transactions_on_Computers.pdf) · [程式碼](https://github.com/acmert/parametric-ntt) | 已查證 |
| 42 | ★★ | <a id="ref-42"></a>**NTTGen: A Framework for Generating Low Latency NTT Implementations on FPGA**<br>Yang Yang, Sanmukh R. Kuppannagari, Rajgopal Kannan et al. | CF 2022 | NTTGen：N=4096、6×30-bit 的 24.7 µs 數據點；30-bit butterfly 只用 4–12 個 DSP，是 DSP 效率的基準 | [論文](https://doi.org/10.1145/3528416.3530225) · [全文](https://par.nsf.gov/servlets/purl/10336851) | 已查證 |
| 43 | ★★ | <a id="ref-43"></a>**OpenFHE Hardware Abstraction Layer (math HAL: integers, finite-field vectors, NTT; lattice HAL: DCRTPoly backends)**<br>OpenFHE development team (forum answer by Yuriy Polyakov) | OpenFHE GitHub | OpenFHE 硬體抽象層：把 KV260 後端接到標準函式庫，做「只換後端」的公平比較 | [論文](https://github.com/openfheorg/openfhe-development/tree/main/src/core/include/lattice/hal) · [全文](https://openfhe.discourse.group/t/integrating-fpga-based-function-call-with-openfhe/694) · [程式碼](https://github.com/openfheorg/openfhe-development) | 已查證 |
| 44 | ★ | <a id="ref-44"></a>**Efficient Conflict-Free NTT Hardware Architecture with Single-Port RAMs: Applications to ML-DSA**<br>Henrique S. Ogawa, Thales B. Paiva, Marcos A. Simplicio Jr, et al. | ePrint 2026/621（預印本） | 以 AXI-Stream＋DMA 卸載的 ML-DSA NTT，只用單埠 RAM；介面與 BRAM 用量的對照 | [論文](https://eprint.iacr.org/2026/621) | 已查證 |
| 45 | ★ | <a id="ref-45"></a>**A Survey on High-Level Synthesis Approaches for Number Theoretic Transform on FPGAs**<br>Wei He, Sunwoong Kim | MWSCAS 2025 | HLS NTT 綜述：多數 HLS NTT 把 twiddle 存 BRAM；HLS 與 RTL 的資源比約 1.00–1.53 | [論文](https://doi.org/10.1109/MWSCAS53549.2025.11244458) · [全文](https://par.nsf.gov/servlets/purl/10629642) | 已查證（修正） |
| 46 | ★ | <a id="ref-46"></a>**Polynomial Vectorization using Number Theoretic Transforms: A Real World Case Study Using Vitis HLS Code Analyzer (Vitis HLS Design Tutorial 01-Polynomial_Vectorization)**<br>AMD (Xilinx) Vitis-Tutorials team | AMD Vitis Tutorials 2025 | 官方 Vitis HLS 的 NTT 範例（Kyber）；可確認 AMD 沒有 FHE 等級的 NTT 函式庫 | [論文](https://github.com/Xilinx/Vitis-Tutorials/tree/2025.1/Vitis_HLS/Design_Tutorials/01-Polynomial_Vectorization) · [程式碼](https://github.com/Xilinx/Vitis-Tutorials/tree/2025.1/Vitis_HLS/Design_Tutorials/01-Polynomial_Vectorization) | 已查證（修正） |
| 47 | ★ | <a id="ref-47"></a>**NTTSuite: Number Theoretic Transform Benchmarks for Accelerating Encrypted Computation**<br>Juran Ding, Yuanzhe Liu, Lingbin Sun, et al. | arXiv 2024（預印本） | NTTSuite：NTT 基準測試集（含 FPGA 上的 Pease 實作） | [論文](https://arxiv.org/abs/2405.11353) · [全文](https://arxiv.org/pdf/2405.11353) · [程式碼](https://github.com/Dragon201701/NTTSuite) | 已查證 |
| 48 | ★ | <a id="ref-48"></a>**SAM: A Scalable Accelerator for Number Theoretic Transform Using Multi-Dimensional Decomposition**<br>Cheng Wang, Mingyu Gao | ICCAD 2023 | SAM：依「計算延遲＝搬移延遲」決定 prefetch 與 double-buffer 的深度 | [論文](https://doi.org/10.1109/ICCAD57390.2023.10323744) · [全文](https://people.iiis.tsinghua.edu.cn/~gaomy/pubs/sam.iccad23.pdf) | 已查證（修正） |
| 49 | ★ | <a id="ref-49"></a>**Scalable and Conflict-Free NTT Hardware Accelerator Design: Methodology, Proof, and Implementation**<br>Jianan Mu, Yi Ren, Wen Wang et al. | IEEE TCAD 2023 | 可擴展、無衝突的 NTT 加速器設計方法與證明 | [論文](https://doi.org/10.1109/TCAD.2022.3205552) | 已查證（修正） |
| 50 | ★ | <a id="ref-50"></a>**CFNTT: Scalable Radix-2/4 NTT Multiplication Architecture with an Efficient Conflict-free Memory Mapping Scheme**<br>Xiangren Chen, Bohan Yang, Shouyi Yin et al. | TCHES 2022 | CFNTT：radix-2/4 的無衝突記憶體映射，可減少 33% 模乘 | [論文](https://doi.org/10.46586/tches.v2022.i1.94-126) · [全文](https://tches.iacr.org/index.php/TCHES/article/download/9291/8857) | 已查證 |
| 51 | ★ | <a id="ref-51"></a>**Intel Homomorphic Encryption Acceleration Library for FPGAs (HEXL-FPGA), versions 1.0-2.0**<br>Yan Meng, Shahzad Butt, Yong Wang, et al. (Intel) | Intel GitHub（已封存） | HEXL-FPGA：Intel 的開源 HE FPGA 函式庫，只支援 PAC D5005，2023 年封存 | [論文](https://github.com/intel/hexl-fpga) · [程式碼](https://github.com/intel/hexl-fpga) | 已查證 |
| 52 | ★ | <a id="ref-52"></a>**A Compact Hardware Implementation of CCA-Secure Key Exchange Mechanism CRYSTALS-KYBER on FPGA**<br>Yufei Xing, Shuguo Li | TCHES 2021 | Kyber 的精簡 FPGA 實作；NTT 結構參考 | [論文](https://doi.org/10.46586/tches.v2021.i2.328-356) · [全文](https://tches.iacr.org/index.php/TCHES/article/download/8797/8397) | 已查證 |
| 53 | ★ | <a id="ref-53"></a>**A Hard Crystal - Implementing Dilithium on Reconfigurable Hardware**<br>Georg Land, Pascal Sasdrich, Tim Güneysu | CARDIS 2021 | Dilithium 的 FPGA 實作；NTT 結構參考 | [論文](https://doi.org/10.1007/978-3-030-97348-3_12) · [全文](https://eprint.iacr.org/2021/355) · [程式碼](https://github.com/Chair-for-Security-Engineering/dilithium-artix7) | 已查證（修正） |
| 54 | ★ | <a id="ref-54"></a>**Hardware Architecture of a Number Theoretic Transform for a Bootstrappable RNS-based Homomorphic Encryption Scheme**<br>Sunwoong Kim, Keewoo Lee, Wonhee Cho, et al. | FCCM 2020 | bootstrappable RNS HE 的 NTT 硬體架構，on-the-fly twiddle 產生 | [論文](https://doi.org/10.1109/FCCM48280.2020.00017) | 已查證 |
| 55 | ★ | <a id="ref-55"></a>**Compact Ring-LWE Cryptoprocessor**<br>Sujoy Sinha Roy, Frederik Vercauteren, Nele Mentens et al. | CHES 2014 | 精簡的 Ring-LWE 處理器；把加密所需的 NTT 次數從 5 次減為 4 次 | [論文](https://doi.org/10.1007/978-3-662-44709-3_21) · [全文](https://eprint.iacr.org/2013/866) | 已查證 |

## E. ARM 軟體基準與函式庫

| 編號 | 優先 | 題目與作者 | 出處 | 為什麼讀 | 連結 | 查證 |
|---|---|---|---|---|---|---|
| 56 | ★★★ | <a id="ref-56"></a>**Neon NTT: Faster Dilithium, Kyber, and Saber on Cortex-A72 and Apple M1**<br>Hanno Becker, Vincent Hwang, Matthias J. Kannwischer, et al. | TCHES 2022 | Neon NTT：ARMv8 NEON NTT 的 SOTA（約 2.2 cycles/butterfly）；ARM NTT 節點的下界參考 | [論文](https://doi.org/10.46586/tches.v2022.i1.221-244) · [全文](https://eprint.iacr.org/2021/986) · [程式碼](https://artifacts.iacr.org/tches/2022/a2/) | 已查證（修正） |
| 57 | ★★★ | <a id="ref-57"></a>**SEAL-Embedded: A Homomorphic Encryption Library for the Internet of Things**<br>Deepika Natarajan, Wei Dai | TCHES 2021 | SEAL-Embedded：與我們幾乎同參數的 IoT CKKS client 函式庫（MIT）；ARM 端的首要基準（基準階梯 L1），尚未在 A53 上量 | [論文](https://doi.org/10.46586/tches.v2021.i3.756-779) · [全文](https://tches.iacr.org/index.php/TCHES/article/view/8991) · [程式碼](https://github.com/microsoft/SEAL-Embedded) | 已查證 |
| 58 | ★★ | <a id="ref-58"></a>**Microsoft SEAL: encryptor.cpp and util/rlwe.cpp (encrypt_zero_asymmetric / encrypt_zero_symmetric)**<br>Microsoft Research | Microsoft SEAL GitHub | SEAL 的 encrypt_zero_asymmetric／symmetric 原始碼：公鑰以 NTT 形式常駐、seeded 對稱密文的實作 | [論文](https://github.com/microsoft/SEAL/blob/v4.7.0/native/src/seal/util/rlwe.cpp) · [全文](https://github.com/microsoft/SEAL/blob/v4.7.0/native/src/seal/encryptor.cpp) · [程式碼](https://github.com/microsoft/SEAL) | 已查證（修正） |
| 59 | ★★ | <a id="ref-59"></a>**Fast and Clean: Auditable high-performance assembly via constraint solving**<br>Amin Abdulrahman, Hanno Becker, Matthias J. Kannwischer et al. | TCHES 2024 | SLOTHY：A55／A72 上 NTT 的最佳化組語（A55 Dilithium NTT 1,728 cycles） | [論文](https://doi.org/10.46586/tches.v2024.i1.87-132) · [全文](https://eprint.iacr.org/2022/1303) · [程式碼](https://github.com/slothy-optimizer/slothy) | 已查證（修正） |
| 60 | ★★ | <a id="ref-60"></a>**OpenFHE: Open-Source Fully Homomorphic Encryption Library**<br>Ahmad Al Badawi, Jack Bates, Flavio Bergamaschi, et al. | WAHC 2022 | OpenFHE 函式庫論文；A53 上的函式庫基準，也是硬體抽象層的入口 | [論文](https://doi.org/10.1145/3560827.3563379) · [全文](https://eprint.iacr.org/2022/915) · [程式碼](https://github.com/openfheorg/openfhe-development) | 已查證（修正） |
| 61 | ★ | <a id="ref-61"></a>**SVE-Based Acceleration of Homomorphic Encryption Arithmetic on ARM Neoverse Processors**<br>Massimiliano Donati, Guido Falai, Samuele Bartorelli, et al. | IOLTS 2026 | ARM Neoverse 上用 SVE 加速 HE，只快 8–14% | [論文](https://doi.org/10.1109/IOLTS69666.2026.11633692) · [全文](https://zenodo.org/records/20699758) | 已查證（修正） |
| 62 | ★ | <a id="ref-62"></a>**eBACS: ECRYPT Benchmarking of Cryptographic Systems - Measurements of key-encapsulation mechanisms on one machine: aarch64; Cortex-A53; Broadcom BCM2837B0; 4 x 1400MHz; pi3bplus, supercop-20241022**<br>Daniel J. Bernstein, Tanja Lange (editors) | eBACS／SUPERCOP 網站 | 有多台 Cortex-A53 的密碼學 benchmark；可用來校準我們的 A53 | [論文](https://bench.cr.yp.to/results-kem/aarch64-pi3bplus.html) · [全文](https://bench.cr.yp.to/computers.html) | 已查證（修正） |
| 63 | ★ | <a id="ref-63"></a>**mlkem-native: Secure, fast, and portable C90 implementation of ML-KEM / FIPS 203**<br>PQ Code Package (pq-code-package), Post-Quantum Cryptography Alliance / Linux Foundation | mlkem-native GitHub | 經形式化驗證的 FIPS 202／203 實作（含 AArch64）；可直接重用的 SHAKE | [論文](https://github.com/pq-code-package/mlkem-native) | 已查證（修正） |
| 64 | ★ | <a id="ref-64"></a>**Accelerating NTT with RISC-V Vector Extension for Fully Homomorphic Encryption**<br>Tiago B. Rodrigues, Alexandre Rodrigues, Manuel Goulão, et al. | TCHES 2025 | RISC-V 向量擴充加速 NTT：NTT 快 27×，但 CKKS 端到端只快 1.94×（Amdahl 的證據） | [論文](https://doi.org/10.46586/tches.v2025.i4.711-736) · [全文](https://tches.iacr.org/index.php/TCHES/article/view/12426) · [程式碼](https://github.com/hpc-ulisboa/NTT-RVV-CHES2025) | 已查證（修正） |
| 65 | ★ | <a id="ref-65"></a>**TFHE-SBC: Software Designs for Fully Homomorphic Encryption over the Torus on Single Board Computers**<br>Marin Matsumoto, Ai Nozaki, Hideki Takase, et al. | arXiv 2025（預印本） | TFHE 在單板電腦（A53 級）上的軟體；同時報 ms、KiB、mJ 的方式可參考 | [論文](https://arxiv.org/abs/2503.02559) · [全文](https://arxiv.org/html/2503.02559v2) | 已查證 |
| 66 | ★ | <a id="ref-66"></a>**Benchmarking Fully Homomorphic Encryption Libraries in IoT Devices**<br>Taimur Rahman, Anas Mohammad Ishfaqul Muktadir Osmani, Mohammad Shahriar Rahman, et al. | NSysS 2024 | IoT 裝置上的 FHE 函式庫 benchmark（只有相對排名） | [論文](https://doi.org/10.1145/3704522.3704546) · [全文](https://dl.acm.org/doi/pdf/10.1145/3704522.3704546) | 已查證（修正） |
| 67 | ★ | <a id="ref-67"></a>**Lattigo v6**<br>EPFL-LDS and Tune Insight SA | Lattigo GitHub | Lattigo v6：Go 的 HE 函式庫，可自訂模數，ARM64 可跑 | [論文](https://github.com/tuneinsight/lattigo) | 已查證（修正） |
| 68 | ★ | <a id="ref-68"></a>**Swift Homomorphic Encryption (swift-homomorphic-encryption: BFV, Private Information Retrieval, Private Nearest Neighbor Search)**<br>Apple (announcement by Fabian Boemer, Karl Tarbe, Rehan Rishi) | Apple GitHub 2024 | Swift HE：已量產的 CPU-only client（BFV），說明 client 端用 CPU 已可行 | [論文](https://github.com/apple/swift-homomorphic-encryption) · [全文](https://www.swift.org/blog/announcing-swift-homomorphic-encryption/) | 已查證 |
| 69 | ★ | <a id="ref-69"></a>**SoK: New Insights into Fully Homomorphic Encryption Libraries via Standardized Benchmarks**<br>Charles Gouert, Dimitris Mouris, Nektarios Georgios Tsoutsos | PoPETs 2023 | FHE 函式庫的標準化 benchmark SoK；橫向比較的方法 | [論文](https://doi.org/10.56553/popets-2023-0075) · [全文](https://petsymposium.org/popets/2023/popets-2023-0075.pdf) · [程式碼](https://github.com/TrustworthyComputing/T2-FHE-Compiler-and-Benchmarks) | 已查證（修正） |
| 70 | ★ | <a id="ref-70"></a>**Evaulation of Homomorphic Encryption Implementation on Iot Device**<br>Goran Đorđević, Milan Marković, Pavle Vuletić | JITA 2022 | RPi 4 上 SEAL／PALISADE 的 CKKS 時間；層級低、條件不完整，僅參考 | [論文](https://doi.org/10.7251/JIT2201032DJ) · [全文](https://doisrpska.nub.rs/index.php/jita/article/download/8724/8449/19689) | 已查證（修正） |
| 71 | ★ | <a id="ref-71"></a>**Hybrid Scalar/Vector Implementations of Keccak and SPHINCS+ on AArch64**<br>Hanno Becker, Matthias J. Kannwischer | INDOCRYPT 2022 | AArch64 上 scalar／vector 混合的 Keccak；SHAKE 取樣節點的 ARM 基準 | [論文](https://doi.org/10.1007/978-3-031-22912-1_12) · [全文](https://eprint.iacr.org/2022/1243) | 已查證（修正） |
| 72 | ★ | <a id="ref-72"></a>**Compact Dilithium Implementations on Cortex-M3 and Cortex-M4**<br>Denisa O. C. Greconici, Matthias J. Kannwischer, Amber Sprenkels | TCHES 2021 | Dilithium 在 Cortex-M3／M4 上的 NTT | [論文](https://doi.org/10.46586/tches.v2021.i1.1-24) · [全文](https://eprint.iacr.org/2020/1278) · [程式碼](https://github.com/dilithium-cortexm/dilithium-cortexm) | 已查證 |
| 73 | ★ | <a id="ref-73"></a>**Intel HEXL: Accelerating Homomorphic Encryption with Intel AVX512-IFMA52**<br>Fabian Boemer, Sejun Kim, Gelila Seifu, et al. | WAHC 2021 | Intel HEXL：x86 AVX-512 的 HE 核心；NTT 快 6.26× 但 BFV 乘法只快 1.50×（Amdahl） | [論文](https://doi.org/10.1145/3474366.3486926) · [全文](https://arxiv.org/abs/2103.16400) · [程式碼](https://github.com/IntelLabs/hexl) | 已查證（修正） |
| 74 | ★ | <a id="ref-74"></a>**Cortex-M4 optimizations for {R,M}LWE schemes**<br>Erdem Alkim, Yusuf Alper Bilgin, Murat Cenk, et al. | TCHES 2020 | Cortex-M4 上 {R,M}LWE 的最佳化 | [論文](https://doi.org/10.13154/tches.v2020.i3.336-357) · [全文](https://eprint.iacr.org/2020/012) · [程式碼](https://github.com/erdemalkim/NewHope-Compact-M4) | 已查證（修正） |
| 75 | ★ | <a id="ref-75"></a>**Faster AVX2 optimized NTT multiplication for Ring-LWE lattice cryptography**<br>Gregor Seiler | ePrint 2018/039 | Seiler：AVX2 的 NTT 乘法；向量化技巧參考 | [論文](https://eprint.iacr.org/2018/039) | 已查證 |
| 76 | ★ | <a id="ref-76"></a>**Post-Quantum Key Exchange on ARMv8-A: A New Hope for NEON Made Simple**<br>Silvan Streit, Fabrizio De Santis | IEEE TC 2018 | NewHope 在 ARMv8 NEON 上的實作；A53 上 NEON NTT 比 C 快 8.3× | [論文](https://doi.org/10.1109/TC.2017.2773524) · [全文](https://eprint.iacr.org/2017/388) | 已查證（修正） |
| 77 | ★ | <a id="ref-77"></a>**Speeding up the Number Theoretic Transform for Faster Ideal Lattice-Based Cryptography**<br>Patrick Longa, Michael Naehrig | CANS 2016 | Longa–Naehrig：合併 twist 的負循環 NTT 與 lazy reduction | [論文](https://doi.org/10.1007/978-3-319-48965-0_8) · [全文](https://eprint.iacr.org/2016/504) · [程式碼](https://www.microsoft.com/en-us/research/project/lattice-cryptography-library/) | 已查證（修正） |
| 78 | ★ | <a id="ref-78"></a>**Faster arithmetic for number-theoretic transforms**<br>David Harvey | J. Symb. Comput. 2014 | Harvey：lazy butterfly 的 NTT 算術（SEAL、HEXL 都採用） | [論文](https://doi.org/10.1016/j.jsc.2013.09.002) · [全文](https://arxiv.org/abs/1205.2926) | 已查證（修正） |
| 79 | ★ | <a id="ref-79"></a>**The Design and Implementation of FFTW3**<br>Matteo Frigo, Steven G. Johnson | Proc. IEEE 2005 | FFTW3：支援 aarch64 NEON 的 FFT 函式庫，可替換自寫的編碼 FFT | [論文](https://doi.org/10.1109/JPROC.2004.840301) · [全文](https://www.fftw.org/fftw-paper-ieee.pdf) · [程式碼](https://www.fftw.org/) | 已查證 |

## F. ARM＋FPGA 軟硬體協同設計（格密碼與其他應用）

| 編號 | 優先 | 題目與作者 | 出處 | 為什麼讀 | 連結 | 查證 |
|---|---|---|---|---|---|---|
| 80 | ★★★ | <a id="ref-80"></a>**Implementing and Benchmarking Three Lattice-Based Post-Quantum Cryptography Algorithms Using Software/Hardware Codesign**<br>Viet B. Dang, Farnoud Farahmand, Michal Andrzejczak, et al. | FPT 2019 | GMU：三種格密碼 KEM 的軟硬體協同；以同一顆 A53 為基準，封裝快 7.1–28.4× | [論文](https://doi.org/10.1109/ICFPT47387.2019.00032) · [全文](https://par.nsf.gov/servlets/purl/10174989) | 已查證 |
| 81 | ★★★ | <a id="ref-81"></a>**Software/Hardware Codesign of the Post Quantum Cryptography Algorithm NTRUEncrypt Using High-Level Synthesis and Register-Transfer Level Design Methodologies**<br>Farnoud Farahmand, Duc Tri Nguyen, Viet B. Dang, et al. | FPL 2019 | GMU：同一顆 A53 上 NTRU 的 profiling、卸載、分層報告；DMA 占呼叫一半，整體只快 2.4–3.9× | [論文](https://doi.org/10.1109/FPL.2019.00042) · [全文](https://par.nsf.gov/servlets/purl/10174985) · [程式碼](https://cryptography.gmu.edu/athena/index.php?id=PQC) | 已查證（修正） |
| 82 | ★★ | <a id="ref-82"></a>**Evaluating the Potential for Hardware Acceleration of Four NTRU-Based Key Encapsulation Mechanisms Using Software/Hardware Codesign**<br>Farnoud Farahmand, Viet B. Dang, Duc Tri Nguyen, et al. | PQCrypto 2019 | GMU：ZCU102 A53 上四種 NTRU KEM；傳輸占加速器呼叫的 78–89%；「零通訊上限」分析 | [論文](https://doi.org/10.1007/978-3-030-25510-7_2) · [全文](https://par.nsf.gov/servlets/purl/10108523) | 已查證 |
| 83 | ★★ | <a id="ref-83"></a>**Synetgy: Algorithm-hardware Co-design for ConvNet Accelerators on Embedded FPGAs**<br>Yifan Yang, Qijing Huang, Bichen Wu, et al. | FPGA 2019 | Synetgy：Ultra96（A53＋Linux）上呼叫開銷大於計算；batch 1→16 幀率提升 1.6× | [論文](https://doi.org/10.1145/3289602.3293902) · [全文](https://arxiv.org/abs/1811.08634) · [程式碼](https://github.com/Yang-YiFan/DiracDeltaNet) | 已查證 |
| 84 | ★★ | <a id="ref-84"></a>**eSLAM: An Energy-Efficient Accelerator for Real-Time ORB-SLAM on FPGA Platform**<br>Runze Liu, Jianlei Yang, Yiran Chen, et al. | DAC 2019 | eSLAM：逐階段量 ARM vs FPGA 再切分並加管線；正是教授要的「量測、連線、找最佳解」呈現格式 | [論文](https://doi.org/10.1145/3316781.3317820) · [全文](https://arxiv.org/abs/1906.05096) | 已查證 |
| 85 | ★★ | <a id="ref-85"></a>**LegUp: High-Level Synthesis for FPGA-Based Processor/Accelerator Systems**<br>Andrew Canis, Jongsok Choi, Mark Aldham, et al. | FPGA 2011 | LegUp：profiling 驅動的軟硬體切分，比較多個切分點 | [論文](https://doi.org/10.1145/1950413.1950423) · [全文](https://janders.eecg.utoronto.ca/pdfs/fpga60-legup.pdf) | 已查證（修正） |
| 86 | ★ | <a id="ref-86"></a>**High-Speed Hardware Architectures and FPGA Benchmarking of CRYSTALS-Kyber, NTRU, and Saber**<br>Viet Ba Dang, Kamyar Mohajerani, Kris Gaj | IEEE TC 2023 | Kyber、NTRU、Saber 的高速硬體架構與 FPGA 基準（GMU） | [論文](https://doi.org/10.1109/TC.2022.3222954) · [全文](https://eprint.iacr.org/2021/1508) | 已查證 |
| 87 | ★ | <a id="ref-87"></a>**PQC-HA: A Framework for Prototyping and In-Hardware Evaluation of Post-Quantum Cryptography Hardware Accelerators**<br>Richard Sattel, Christoph Spang, Carsten Heinz, et al. | arXiv 2023（預印本） | PQC-HA：PQC 硬體的原型與板上評估流程（含 KAT 驗證） | [論文](https://arxiv.org/abs/2308.06621) · [全文](https://arxiv.org/pdf/2308.06621) · [程式碼](https://github.com/esa-tu-darmstadt/PQC-HA-TaPaSCo-Runtime) | 已查證 |
| 88 | ★ | <a id="ref-88"></a>**NTT Architecture for a Linux-Ready RISC-V Fully-Homomorphic Encryption Accelerator**<br>Rogério Paludo, Leonel Sousa | IEEE TCAS-I 2022 | 可跑 Linux 的 RISC-V FHE 加速器（緊耦合的 NTT 單元） | [論文](https://doi.org/10.1109/TCSI.2022.3166550) | 已查證 |
| 89 | ★ | <a id="ref-89"></a>**High-Level Synthesis in Implementing and Benchmarking Number Theoretic Transform in Lattice-Based Post-Quantum Cryptography Using Software/Hardware Codesign**<br>Duc Tri Nguyen, Viet B. Dang, Kris Gaj | ARC 2020 | GMU 以 HLS 實作 NTT 的軟硬體協同（FPT 2019 的延伸版） | [論文](https://doi.org/10.1007/978-3-030-44534-8_19) · [全文](https://par.nsf.gov/biblio/10174991) | 已查證 |
| 90 | ★ | <a id="ref-90"></a>**RISQ-V: Tightly Coupled RISC-V Accelerators for Post-Quantum Cryptography**<br>Tim Fritzmann, Georg Sigl, Johanna Sepúlveda | TCHES 2020 | RISQ-V：緊耦合的 RISC-V 指令擴充，與鬆耦合 AXI DMA 的對照 | [論文](https://doi.org/10.13154/tches.v2020.i4.239-280) · [全文](https://eprint.iacr.org/2020/446) | 已查證 |
| 91 | ★ | <a id="ref-91"></a>**A High-Level Synthesis Approach to the Software/Hardware Codesign of NTT-Based Post-Quantum Cryptography Algorithms (extended: High-Level Synthesis in Implementing and Benchmarking Number Theoretic Transform in Lattice-Based Post-Quantum Cryptography Using Software/Hardware Codesign, ARC 2020, LNCS pp. 247-257, DOI 10.1007/978-3-030-44534-8_19)**<br>Duc Tri Nguyen, Viet B. Dang, Kris Gaj | FPT 2019 | GMU 用 HLS 做 NTT 軟硬體協同；HLS 與 RTL 的時脈只差 2–5% | [論文](https://doi.org/10.1109/ICFPT47387.2019.00070) · [全文](https://par.nsf.gov/servlets/purl/10174988) | 已查證（修正） |
| 92 | ★ | <a id="ref-92"></a>**Sapphire: A Configurable Crypto-Processor for Post-Quantum Lattice-based Protocols**<br>Utsav Banerjee, Tenzin S. Ukyab, Anantha P. Chandrakasan | TCHES 2019 | Sapphire：可設定的格密碼處理器 | [論文](https://doi.org/10.13154/tches.v2019.i4.17-61) · [全文](https://eprint.iacr.org/2019/1140) | 已查證 |
| 93 | ★ | <a id="ref-93"></a>**FINN: A Framework for Fast, Scalable Binarized Neural Network Inference**<br>Yaman Umuroglu, Nicholas J. Fraser, Giulio Gambardella, et al. | FPGA 2017 | FINN：Zynq 上 dataflow pipeline 依吞吐量目標分配資源 | [論文](https://doi.org/10.1145/3020078.3021744) · [全文](https://arxiv.org/abs/1612.07119) · [程式碼](https://github.com/Xilinx/finn) | 已查證 |
| 94 | ★ | <a id="ref-94"></a>**SDSoC: A Higher-level Programming Environment for Zynq SoC and Ultrascale+ MPSoC**<br>Vinod Kathail, James Hwang, Welson Sun et al. | FPGA 2016 | SDSoC：Zynq 的高階軟硬體開發環境與 data mover | [論文](https://doi.org/10.1145/2847263.2847284) | 已查證（修正） |

## G. 軟硬體切分理論與效能模型

| 編號 | 優先 | 題目與作者 | 出處 | 為什麼讀 | 連結 | 查證 |
|---|---|---|---|---|---|---|
| 95 | ★★★ | <a id="ref-95"></a>**LogCA: A High-Level Performance Model for Hardware Accelerators**<br>Muhammad Shoaib Bin Altaf, David A. Wood | ISCA 2017 | LogCA：加速器卸載模型與 break-even granularity；說明每次呼叫的固定成本要靠批次攤提 | [論文](https://doi.org/10.1145/3079856.3080216) · [全文](https://research.cs.wisc.edu/multifacet/papers/isca17_logca.pdf) | 已查證（修正） |
| 96 | ★★★ | <a id="ref-96"></a>**Performance-Effective and Low-Complexity Task Scheduling for Heterogeneous Computing**<br>Haluk Topcuoglu, Salim Hariri, Min-You Wu | IEEE TPDS 2002 | HEFT：異質處理器上 DAG 排程（makespan）的標準演算法 | [論文](https://doi.org/10.1109/71.993206) · [程式碼](https://github.com/ANRGUSC/saga) | 已查證 |
| 97 | ★★★ | <a id="ref-97"></a>**Multiprocessor Scheduling with the Aid of Network Flow Algorithms**<br>Harold S. Stone | IEEE TSE 1977 | Stone：雙處理器 min-cut 指派；我們切分模型的理論基礎 | [論文](https://doi.org/10.1109/TSE.1977.233840) | 已查證 |
| 98 | ★★ | <a id="ref-98"></a>**Gables: A Roofline Model for Mobile SoCs**<br>Mark D. Hill, Vijay Janapa Reddi | HPCA 2019 | Gables：SoC 版的 Roofline，給出吞吐量上界 | [論文](https://doi.org/10.1109/HPCA.2019.00047) · [全文](https://research.cs.wisc.edu/multifacet/papers/hpca19_gables.pdf) | 已查證 |
| 99 | ★★ | <a id="ref-99"></a>**Co-Designing Accelerators and SoC Interfaces using gem5-Aladdin**<br>Yakun Sophia Shao, Sam Likun Xi, Vijayalakshmi Srinivasan et al. | MICRO 2016 | gem5-Aladdin：加速器與 SoC 介面（DMA vs coherent）一起設計，在 Zynq 上驗證 | [論文](https://doi.org/10.1109/MICRO.2016.7783751) · [全文](https://people.eecs.berkeley.edu/~ysshao/assets/papers/shao2016-micro.pdf) · [程式碼](https://github.com/harvard-acc/gem5-aladdin) | 已查證 |
| 100 | ★★ | <a id="ref-100"></a>**StarPU: A Unified Platform for Task Scheduling on Heterogeneous Multicore Architectures**<br>Cédric Augonnet, Samuel Thibault, Raymond Namyst, et al. | CCPE 2011 | StarPU：異質任務排程與資料預取的 runtime | [論文](https://doi.org/10.1002/cpe.1631) · [全文](https://www.par.univie.ac.at/project/peppher/publications/Published/ccpe10.pdf) · [程式碼](https://github.com/starpu-runtime/starpu) | 已查證 |
| 101 | ★★ | <a id="ref-101"></a>**Amdahl's Law in the Multicore Era**<br>Mark D. Hill, Michael R. Marty | IEEE Computer 2008 | Hill & Marty：多核時代的 Amdahl 定律 | [論文](https://doi.org/10.1109/MC.2008.209) · [全文](https://research.cs.wisc.edu/multifacet/papers/ieeecomputer08_amdahl_multicore.pdf) · [程式碼](https://research.cs.wisc.edu/multifacet/amdahl/) | 已查證 |
| 102 | ★★ | <a id="ref-102"></a>**Finding Optimal Hardware/Software Partitions**<br>Zoltán Ádám Mann, András Orbán, Péter Arató | FMSD 2007 | 最佳軟硬體切分（ILP、branch-and-bound） | [論文](https://doi.org/10.1007/s10703-007-0039-0) · [全文](http://www.cs.bme.hu/~manusz/publications/FMSD-2007/Mann_Orban_Arato_FMSD_2007.pdf) | 已查證（修正） |
| 103 | ★★ | <a id="ref-103"></a>**Partitioning Problems in Parallel, Pipeline, and Distributed Computing**<br>Shahid H. Bokhari | IEEE TC 1988 | Bokhari：平行、管線與分散式的分割問題（bottleneck 目標） | [論文](https://doi.org/10.1109/12.75137) · [全文](https://ntrs.nasa.gov/citations/19860008527) | 已查證（修正） |
| 104 | ★ | <a id="ref-104"></a>**A Comprehensive Methodology to Optimize FPGA Designs via the Roofline Model**<br>Marco Siracusa, Emanuele Del Sozzo, Marco Rabozzi, et al. | IEEE TC 2022 | 用 Roofline 模型最佳化 FPGA 設計的完整方法 | [論文](https://doi.org/10.1109/TC.2021.3111761) · [全文](https://escholarship.org/uc/item/6m06x3xv) | 已查證 |
| 105 | ★ | <a id="ref-105"></a>**Accelerometer: Understanding Acceleration Opportunities for Data Center Overheads at Hyperscale**<br>Akshitha Sriraman, Abhishek Dhanotia | ASPLOS 2020 | Accelerometer：同步與非同步卸載的解析模型 | [論文](https://doi.org/10.1145/3373376.3378450) · [全文](https://research.facebook.com/file/241696107831409/Accelerometer-Understanding-Acceleration-Opportunities-for-Data-Center-Overheads-at-Hyperscale.pdf) | 已查證 |
| 106 | ★ | <a id="ref-106"></a>**Scheduling on Two Types of Resources: A Survey**<br>Olivier Beaumont, Louis-Claude Canon, Lionel Eyraud-Dubois, et al. | ACM CSUR 2020 | 兩類資源（CPU＋加速器）排程的綜述 | [論文](https://doi.org/10.1145/3387110) · [全文](https://arxiv.org/abs/1909.11365) · [程式碼](https://gitlab.inria.fr/eyrauddu/pmtool) | 已查證 |
| 107 | ★ | <a id="ref-107"></a>**Roofline: An Insightful Visual Performance Model for Multicore Architectures**<br>Samuel Williams, Andrew Waterman, David Patterson | CACM 2009 | Roofline 模型原始論文 | [論文](https://doi.org/10.1145/1498765.1498785) · [全文](https://www2.eecs.berkeley.edu/Pubs/TechRpts/2008/EECS-2008-134.html) | 已查證 |
| 108 | ★ | <a id="ref-108"></a>**Low-complex Dynamic Programming Algorithm for Hardware/Software Partitioning**<br>Jigang Wu, Thambipillai Srikanthan | IPL 2006 | Wu & Srikanthan：軟硬體切分的低複雜度動態規劃 | [論文](https://doi.org/10.1016/j.ipl.2005.12.008) | 已查證（修正） |
| 109 | ★ | <a id="ref-109"></a>**The Extended Partitioning Problem: Hardware/Software Mapping, Scheduling, and Implementation-bin Selection**<br>Asawaree Kalavade, Edward A. Lee | DAES 1997 | Kalavade & Lee：extended partitioning（含 implementation bins） | [論文](https://doi.org/10.1023/A:1008872518365) · [全文](https://ptolemy.berkeley.edu/publications/papers/97/daem-partitioning-95/daem.pdf) | 已查證（修正） |
| 110 | ★ | <a id="ref-110"></a>**Hardware-Software Cosynthesis for Digital Systems**<br>Rajesh K. Gupta, Giovanni De Micheli | IEEE D&T 1993 | Gupta & De Micheli：軟硬體共合成 | [論文](https://doi.org/10.1109/54.232470) · [全文](https://infoscience.epfl.ch/handle/20.500.14299/67023) | 已查證 |
| 111 | ★ | <a id="ref-111"></a>**Hardware-Software Cosynthesis for Microcontrollers**<br>Rolf Ernst, Jörg Henkel, Thomas Benner | IEEE D&T 1993 | Ernst 等：COSYMA 微控制器軟硬體共合成 | [論文](https://doi.org/10.1109/54.245964) | 已查證 |
| 112 | ★ | <a id="ref-112"></a>**A Shortest Tree Algorithm for Optimal Assignments Across Space and Time in a Distributed Processor System**<br>Shahid H. Bokhari | IEEE TSE 1981 | Bokhari：跨空間與時間的最佳指派；資料常駐的理論依據 | [論文](https://doi.org/10.1109/TSE.1981.226469) | 已查證 |

## H. 資料搬移、快取一致性與延遲隱藏

| 編號 | 優先 | 題目與作者 | 出處 | 為什麼讀 | 連結 | 查證 |
|---|---|---|---|---|---|---|
| 113 | ★★ | <a id="ref-113"></a>**u-dma-buf: User space mappable DMA buffer device driver for Linux**<br>Ichiro Kawazome (GitHub: ikwzm) | u-dma-buf GitHub | u-dma-buf：可 mmap 的 DMA buffer 驅動，支援 zero-copy 與 cache 控制 | [論文](https://github.com/ikwzm/udmabuf) · [程式碼](https://github.com/ikwzm/udmabuf) | 已查證（修正） |
| 114 | ★★ | <a id="ref-114"></a>**Cohmeleon: Learning-Based Orchestration of Accelerator Coherence in Heterogeneous SoCs**<br>Joseph Zuckerman, Davide Giri, Jihye Kwon, et al. | MICRO 2021 | Cohmeleon：加速器一致性模式的選擇；並行負載下成本會改變 | [論文](https://doi.org/10.1145/3466752.3480065) · [全文](https://arxiv.org/abs/2109.06382) · [程式碼](https://github.com/sld-columbia/esp) | 已查證 |
| 115 | ★★ | <a id="ref-115"></a>**Does Fully Homomorphic Encryption Need Compute Acceleration?**<br>Leo de Castro, Rashmi Agrawal, Rabia Yazicigil, et al. | arXiv 2021 | FHE 是 memory-bound 而不是 compute-bound；搬移才是瓶頸 | [論文](https://arxiv.org/abs/2112.06396) · [全文](https://arxiv.org/pdf/2112.06396) | 已查證 |
| 116 | ★★ | <a id="ref-116"></a>**Linux DMA From User Space 2.0 (dma-proxy kernel driver and dma-proxy-test application)**<br>AMD/Xilinx (Xilinx Wiki Projects) | AMD Wiki／GitHub | Xilinx dma-proxy：官方的 user-space DMA 驅動範例（多 buffer、非阻塞提交） | [論文](https://xilinx-wiki.atlassian.net/wiki/spaces/A/pages/1027702787/Linux+DMA+From+User+Space+2.0) · [程式碼](https://github.com/Xilinx-Wiki-Projects/software-prototypes/tree/master/linux-user-space-dma) | 已查證（修正） |
| 117 | ★★ | <a id="ref-117"></a>**Analysis and Optimization of I/O Cache Coherency Strategies for SoC-FPGA Device**<br>Seung Won Min, Sitao Huang, Mohamed El-Hadedy et al. | FPL 2019 | SoC-FPGA 的 I/O 一致性策略（讀 non-cacheable 最多慢 30×），附決策樹 | [論文](https://doi.org/10.1109/FPL.2019.00055) · [全文](https://arxiv.org/abs/1908.01261) | 已查證（修正） |
| 118 | ★★ | <a id="ref-118"></a>**Unexpected Diversity: Quantitative Memory Analysis for Zynq UltraScale+ Systems**<br>Kristiyan Manev, Anuj Vaishnav, Dirk Koch | FPT 2019 | Zynq US+ 記憶體量測：有效吞吐只有理論值的 75–92.5% | [論文](https://doi.org/10.1109/ICFPT47387.2019.00029) · [全文](https://research.manchester.ac.uk/files/137731499/FPT19_paper_14.pdf) | 已查證（修正） |
| 119 | ★★ | <a id="ref-119"></a>**Accelerators and Coherence: An SoC Perspective**<br>Davide Giri, Paolo Mantovani, Luca P. Carloni | IEEE Micro 2018 | 從 SoC 觀點看加速器與快取一致性；小 footprint 時驅動與 flush 才是主成本 | [論文](https://doi.org/10.1109/MM.2018.2877288) · [全文](https://sld.cs.columbia.edu/pubs/giri_ieeemicro18.pdf) | 已查證 |
| 120 | ★★ | <a id="ref-120"></a>**A Quantitative Analysis of the Memory Architecture of FPGA-SoCs**<br>Matthias Göbel, Ahmed Elhossini, Chi Ching Chi, et al. | ARC 2017 | FPGA-SoC 記憶體架構的量化分析（NEON 讀 non-cached 256 MiB/s，cached 751 MiB/s） | [論文](https://doi.org/10.1007/978-3-319-56258-2_21) · [全文](https://depositonce.tu-berlin.de/items/6b694fb1-9aa8-4a21-b932-c9ae10448689) | 已查證 |
| 121 | ★★ | <a id="ref-121"></a>**Decoupled Access/Execute Computer Architectures**<br>James E. Smith | ISCA 1982 | Decoupled Access/Execute：延遲隱藏（先取資料、運算時直接用）的理論源頭 | [論文](https://doi.org/10.1145/1067649.801719) · [全文](https://dl.acm.org/doi/pdf/10.1145/1067649.801719) | 已查證 |
| 122 | ★ | <a id="ref-122"></a>**Dynamic DMA mapping Guide (Linux kernel documentation, core-api/dma-api-howto)**<br>David S. Miller, Richard Henderson, Jakub Jelinek | Linux kernel 文件 | Linux DMA API：streaming mapping 與 dma_sync 的正式用法 | [論文](https://docs.kernel.org/core-api/dma-api-howto.html) | 已查證 |
| 123 | ★ | <a id="ref-123"></a>**Zynq UltraScale+ Device Technical Reference Manual (UG1085)**<br>AMD (Xilinx) | AMD UG1085 | Zynq UltraScale+ 技術手冊：HP／HPC／ACP 介面與一致性 | [論文](https://docs.amd.com/v/u/en-US/ug1085-zynq-ultrascale-trm) | 已查證 |
| 124 | ★ | <a id="ref-124"></a>**MAD: Memory-Aware Design Techniques for Accelerating Fully Homomorphic Encryption**<br>Rashmi Agrawal, Leo de Castro, Chiraag Juvekar, et al. | MICRO 2023 | MAD：FHE 的記憶體感知設計（提高 arithmetic intensity） | [論文](https://doi.org/10.1145/3613424.3614302) · [全文](https://dspace.mit.edu/handle/1721.1/153275) | 已查證 |
| 125 | ★ | <a id="ref-125"></a>**Over 100x Faster Bootstrapping in Fully Homomorphic Encryption through Memory-centric Optimization with GPUs**<br>Wonkyung Jung, Sangpyo Kim, Jung Ho Ahn, et al. | TCHES 2021 | GPU 上 bootstrapping 的 kernel fusion（memory-centric 最佳化） | [論文](https://doi.org/10.46586/tches.v2021.i4.114-148) · [全文](https://eprint.iacr.org/2021/508) · [程式碼](https://github.com/scale-snu/ckks-gpu-core) | 已查證 |
| 126 | ★ | <a id="ref-126"></a>**PYNQ pynq.allocate (physically contiguous PS-PL buffers with flush/invalidate) and Kria-PYNQ for KV260**<br>AMD/Xilinx PYNQ project | PYNQ 文件 | pynq.allocate：實體連續的 PS-PL buffer 與 flush／invalidate | [論文](https://pynq.readthedocs.io/en/latest/pynq_libraries/allocate.html) · [程式碼](https://github.com/Xilinx/Kria-PYNQ) | 已查證 |
| 127 | ★ | <a id="ref-127"></a>**A Quantitative Analysis on Microarchitectures of Modern CPU-FPGA Platforms**<br>Young-kyu Choi, Jason Cong, Zhenman Fang, et al. | DAC 2016 | 現代 CPU-FPGA 平台的微架構量化（以 payload 掃描量延遲與頻寬） | [論文](https://doi.org/10.1145/2897937.2897972) · [全文](https://vast.cs.ucla.edu/sites/default/files/publications/quantitative-analysis-microarchitectures.pdf) · [程式碼](https://vast.cs.ucla.edu/ubench-cpu-fpga) | 已查證（修正） |
| 128 | ★ | <a id="ref-128"></a>**Optimizing FPGA-based Accelerator Design for Deep Convolutional Neural Networks**<br>Chen Zhang, Peng Li, Guangyu Sun et al. | FPGA 2015 | CNN 加速器的 ping-pong buffer 與 roofline 設計 | [論文](https://doi.org/10.1145/2684746.2689060) · [全文](https://www.cl.cam.ac.uk/research/srg/han/ACS-P35/readinglist/fpga2015_chen.pdf) | 已查證（修正） |
| 129 | ★ | <a id="ref-129"></a>**Energy and Performance Exploration of Accelerator Coherency Port Using Xilinx ZYNQ**<br>Mohammadsadegh Sadri, Christian Weis, Norbert Wehn et al. | FPGAworld 2013 | Zynq ACP 的效能與能耗探索 | [論文](https://doi.org/10.1145/2513683.2513688) | 已查證 |

## I. 安全參數與公平評測

| 編號 | 優先 | 題目與作者 | 出處 | 為什麼讀 | 連結 | 查證 |
|---|---|---|---|---|---|---|
| 130 | ★★★ | <a id="ref-130"></a>**Homomorphic Encryption Security Standard (v1.1)**<br>Martin Albrecht, Melissa Chase, Hao Chen, et al. | HomomorphicEncryption.org 2018 | HE 安全標準：N=4096 時 logQ ≤ 109（128-bit classical） | [論文](https://homomorphicencryption.org/wp-content/uploads/2018/11/HomomorphicEncryptionStandardv1.1.pdf) · [全文](https://homomorphicencryption.org/standard/) | 已查證 |
| 131 | ★★★ | <a id="ref-131"></a>**Scientific Benchmarking of Parallel Computing Systems: Twelve Ways to Tell the Masses when Reporting Performance Results**<br>Torsten Hoefler, Roberto Belli | SC 2015 | Hoefler & Belli：平行系統效能報告的 12 條規則；回應教授第 1 點的方法依據 | [論文](https://doi.org/10.1145/2807591.2807644) · [全文](https://htor.inf.ethz.ch/publications/img/hoefler-scientific-benchmarking.pdf) | 已查證（修正） |
| 132 | ★★ | <a id="ref-132"></a>**Security Guidelines for Implementing Homomorphic Encryption**<br>Jean-Philippe Bossuat, Rosario Cammarota, Ilaria Chillotti, et al. | IACR CiC 2025 | 新版 HE 安全指南（N=4096 為 106）與公開腳本 | [論文](https://doi.org/10.62056/anxra69p1) · [全文](https://eprint.iacr.org/2024/463) · [程式碼](https://github.com/gong-cr/FHE-Security-Guidelines) | 已查證 |
| 133 | ★★ | <a id="ref-133"></a>**On the Security of Homomorphic Encryption on Approximate Numbers**<br>Baiyu Li, Daniele Micciancio | EUROCRYPT 2021 | Li–Micciancio：CKKS 的 IND-CPA^D 攻擊（解密結果外流就能還原金鑰） | [論文](https://doi.org/10.1007/978-3-030-77870-5_23) · [全文](https://eprint.iacr.org/2020/1533) | 已查證 |
| 134 | ★★ | <a id="ref-134"></a>**Homomorphic Encryption for Arithmetic of Approximate Numbers**<br>Jung Hee Cheon, Andrey Kim, Miran Kim, et al. | ASIACRYPT 2017 | CKKS 原始論文 | [論文](https://doi.org/10.1007/978-3-319-70694-8_15) · [全文](https://eprint.iacr.org/2016/421) | 已查證 |
| 135 | ★ | <a id="ref-135"></a>**Benchmarking Attacks on Learning with Errors**<br>Emily Wenger, Eshika Saxena, Mohamed Malhou, et al. | IEEE S&P 2025 | LWE 攻擊的實測 benchmark：低 Hamming weight 的 secret 實務上可被還原 | [論文](https://doi.org/10.1109/SP61157.2025.00058) · [全文](https://arxiv.org/abs/2408.00882) · [程式碼](https://github.com/facebookresearch/LWE-benchmarking) | 已查證 |
| 136 | ★ | <a id="ref-136"></a>**Attacks Against the IND-CPA^D Security of Exact FHE Schemes**<br>Jung Hee Cheon, Hyeongmin Choe, Alain Passelègue et al. | CCS 2024 | exact FHE（BFV 等）的 IND-CPA^D 攻擊 | [論文](https://doi.org/10.1145/3658644.3690341) · [全文](https://eprint.iacr.org/2024/127) | 已查證 |
| 137 | ★ | <a id="ref-137"></a>**FIPS 203: Module-Lattice-Based Key-Encapsulation Mechanism Standard**<br>National Institute of Standards and Technology (NIST) | NIST FIPS 203, 2024 | ML-KEM 標準：SHAKE、CBD 與 SampleNTT（可直接借用的取樣方法） | [論文](https://doi.org/10.6028/NIST.FIPS.203) · [全文](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.203.pdf) | 已查證 |
| 138 | ★ | <a id="ref-138"></a>**Key Recovery Attacks on Approximate Homomorphic Encryption with Non-Worst-Case Noise Flooding Countermeasures**<br>Qian Guo, Denis Nabokov, Elias Suvanto et al. | USENIX Security 2024 | 在 OpenFHE 上用 1 個解密輸出還原金鑰 | [論文](https://www.usenix.org/conference/usenixsecurity24/presentation/guo-qian) · [全文](https://www.usenix.org/system/files/usenixsecurity24-guo-qian_1.pdf) · [程式碼](https://github.com/d-nabokov/KRAonCKKS) | 已查證 |
| 139 | ★ | <a id="ref-139"></a>**Exposing Side-Channel Leakage of SEAL Homomorphic Encryption Library**<br>Furkan Aydin, Aydin Aysu | ASHES 2022 | SEAL 的側通道洩漏（NTT 處理三元係數時）；edge 部署要考慮 | [論文](https://doi.org/10.1145/3560834.3563833) · [全文](https://par.nsf.gov/servlets/purl/10402072) | 已查證 |
| 140 | ★ | <a id="ref-140"></a>**Securing Approximate Homomorphic Encryption Using Differential Privacy**<br>Baiyu Li, Daniele Micciancio, Mark Schultz-Wu et al. | CRYPTO 2022 | 以差分隱私保護 CKKS（noise flooding） | [論文](https://doi.org/10.1007/978-3-031-15802-5_20) · [全文](https://eprint.iacr.org/2022/816) | 已查證 |
| 141 | ★ | <a id="ref-141"></a>**A Hybrid of Dual and Meet-in-the-Middle Attack on Sparse and Ternary Secret LWE**<br>Jung Hee Cheon, Minki Hhan, Seungwan Hong, et al. | IEEE Access 2019 | 稀疏與三元 secret 的 dual＋meet-in-the-middle 攻擊；說明 V3–V5 的稀疏參數為何被淘汰 | [論文](https://doi.org/10.1109/ACCESS.2019.2925425) · [全文](https://eprint.iacr.org/2019/1114) · [程式碼](https://github.com/swanhong/HybridLWEAttack) | 已查證 |
| 142 | ★ | <a id="ref-142"></a>**On the Feasibility and Impact of Standardising Sparse-secret LWE Parameter Sets for Homomorphic Encryption**<br>Benjamin R. Curtis, Rachel Player | WAHC 2019 | 把稀疏 secret 參數標準化的可行性與影響；說明 V3–V5 的稀疏參數為何被淘汰 | [論文](https://doi.org/10.1145/3338469.3358940) · [全文](https://eprint.iacr.org/2019/1148) | 已查證 |
| 143 | ★ | <a id="ref-143"></a>**Revisiting the Hybrid Attack on Sparse Secret LWE and Application to HE Parameters**<br>Yongha Son, Jung Hee Cheon | WAHC 2019 | 稀疏 secret 的 hybrid attack 與 HE 參數；說明 V3–V5 的稀疏參數為何被淘汰 | [論文](https://doi.org/10.1145/3338469.3358941) · [全文](https://eprint.iacr.org/2019/1019) | 已查證（修正） |
| 144 | ★ | <a id="ref-144"></a>**A Full RNS Variant of Approximate Homomorphic Encryption**<br>Jung Hee Cheon, Kyoohyung Han, Andrey Kim et al. | SAC 2018 | Full-RNS 版本的 CKKS | [論文](https://doi.org/10.1007/978-3-030-10970-7_16) · [全文](https://eprint.iacr.org/2018/931) · [程式碼](https://github.com/KyoohyungHan/FullRNS-HEAAN) | 已查證 |
| 145 | ★ | <a id="ref-145"></a>**On Practical Discrete Gaussian Samplers for Lattice-Based Cryptography**<br>James Howe, Ayesha Khalid, Ciara Rafferty et al. | IEEE TC 2018 | 硬體 discrete Gaussian sampler 的實務比較 | [論文](https://doi.org/10.1109/TC.2016.2642962) · [全文](https://pure.qub.ac.uk/en/publications/on-practical-discrete-gaussian-samplers-for-lattice-based-cryptog/) | 已查證 |
| 146 | ★ | <a id="ref-146"></a>**On Dual Lattice Attacks Against Small-Secret LWE and Parameter Choices in HElib and SEAL**<br>Martin R. Albrecht | EUROCRYPT 2017 | 小 secret LWE 的 dual attack；HElib／SEAL 的參數被下修 | [論文](https://doi.org/10.1007/978-3-319-56614-6_4) · [全文](https://eprint.iacr.org/2017/047) | 已查證（修正） |
| 147 | ★ | <a id="ref-147"></a>**On the concrete hardness of Learning with Errors**<br>Martin R. Albrecht, Rachel Player, Sam Scott | J. Math. Cryptol. 2015 | LWE 具體難度與 lattice-estimator | [論文](https://doi.org/10.1515/jmc-2015-0016) · [全文](https://eprint.iacr.org/2015/046) · [程式碼](https://github.com/malb/lattice-estimator) | 已查證（修正） |

## J. 隱私推論應用與定位

| 編號 | 優先 | 題目與作者 | 出處 | 為什麼讀 | 連結 | 查證 |
|---|---|---|---|---|---|---|
| 148 | ★★ | <a id="ref-148"></a>**Characterizing and Optimizing End-to-End Systems for Private Inference**<br>Karthik Garimella, Zahra Ghodsi, Nandan Kumar Jha, et al. | ASPLOS 2023 | 私密推論端到端系統的特性化；以到達率決定預算 pool 的大小 | [論文](https://doi.org/10.1145/3582016.3582065) · [全文](https://arxiv.org/abs/2207.07177) | 已查證 |
| 149 | ★★ | <a id="ref-149"></a>**Delphi: A Cryptographic Inference Service for Neural Networks**<br>Pratyush Mishra, Ryan Lehmkuhl, Akshayaram Srinivasan, et al. | USENIX Security 2020 | Delphi：離線／線上拆分，把與輸入無關的運算預先做好 | [論文](https://www.usenix.org/conference/usenixsecurity20/presentation/mishra) · [全文](https://www.usenix.org/system/files/sec20-mishra_0.pdf) · [程式碼](https://github.com/mc2-project/delphi) | 已查證 |
| 150 | ★ | <a id="ref-150"></a>**Survey on Fully Homomorphic Encryption, Theory, and Applications**<br>Chiara Marcolla, Victor Sucasas, Marc Manzano et al. | Proc. IEEE 2022 | FHE 理論與應用綜述 | [論文](https://doi.org/10.1109/JPROC.2022.3205665) · [全文](https://eprint.iacr.org/2022/1602) | 已查證 |
| 151 | ★ | <a id="ref-151"></a>**Low Latency Privacy Preserving Inference**<br>Alon Brutzkus, Ran Gilad-Bachrach, Oren Elisha | ICML 2019 | LoLa：單筆內 packing 的低延遲 HE 推論 | [論文](https://proceedings.mlr.press/v97/brutzkus19a.html) · [全文](https://arxiv.org/abs/1812.10659) · [程式碼](https://github.com/microsoft/CryptoNets) | 已查證（修正） |
| 152 | ★ | <a id="ref-152"></a>**GAZELLE: A Low Latency Framework for Secure Neural Network Inference**<br>Chiraag Juvekar, Vinod Vaikuntanathan, Anantha Chandrakasan | USENIX Security 2018 | Gazelle：client-server 切分的隱私推論 | [論文](https://www.usenix.org/conference/usenixsecurity18/presentation/juvekar) · [全文](https://www.usenix.org/system/files/conference/usenixsecurity18/sec18-juvekar.pdf) · [程式碼](https://github.com/chiraag/gazelle_mpc) | 已查證（修正） |
| 153 | ★ | <a id="ref-153"></a>**Logistic regression model training based on the approximate homomorphic encryption**<br>Andrey Kim, Yongsoo Song, Miran Kim et al. | BMC Med Genomics 2018 | HE 上的 logistic regression 訓練（sigmoid 多項式近似） | [論文](https://doi.org/10.1186/s12920-018-0401-7) · [全文](https://pmc.ncbi.nlm.nih.gov/articles/PMC6180367) | 已查證 |
| 154 | ★ | <a id="ref-154"></a>**Secure Logistic Regression Based on Homomorphic Encryption: Design and Evaluation**<br>Miran Kim, Yongsoo Song, Shuang Wang et al. | JMIR Med Inform 2018 | HE 上的安全 logistic regression | [論文](https://doi.org/10.2196/medinform.8805) · [全文](https://pmc.ncbi.nlm.nih.gov/articles/PMC5930176) | 已查證 |
| 155 | ★ | <a id="ref-155"></a>**CryptoNets: Applying Neural Networks to Encrypted Data with High Throughput and Accuracy**<br>Ran Gilad-Bachrach, Nathan Dowlin, Kim Laine et al. | ICML 2016 | CryptoNets：跨筆 batching 的吞吐導向 HE 推論 | [論文](https://proceedings.mlr.press/v48/gilad-bachrach16.html) · [全文](https://proceedings.mlr.press/v48/gilad-bachrach16.pdf) · [程式碼](https://github.com/microsoft/CryptoNets) | 已查證 |
| 156 | ★ | <a id="ref-156"></a>**Private Predictive Analysis on Encrypted Medical Data**<br>Joppe W. Bos, Kristin Lauter, Michael Naehrig | J. Biomed. Inform. 2014 | 加密醫療資料的預測分析；只算線性部分時的參數成本 | [論文](https://doi.org/10.1016/j.jbi.2014.04.003) · [全文](https://eprint.iacr.org/2014/336) | 已查證 |

## 統計

共 209 筆。

- 10-18 原表 156 篇（重複的 OpenFHE 條目已合併）；查證狀態：已查證（修正） 63 篇、已查證 93 篇。
- 12-18 增補 53 筆：文獻 157–188（32 筆，書目以 OpenAlex 逐筆比對）、基礎理論與平台文件 189–198（10 筆）、非學術來源 199–209（11 筆）。
- 尚未編號的候選（只見於 12-18 的文獻定位筆記，書目未查證）：AutoNTT（FCCM 2025）、OLA（FPGA 2025）、End-to-End NTT on FPGA for FHE（arXiv 2611.03325）、High-precision RNS-CKKS on smaller word-size architectures（WAHC 2023）、Enc2（MobiCom 2023）、CryptOracle（arXiv 2510.03565）、兩篇 2026 年 FHE 硬體綜述（MDPI Cryptography、ACM TRETS）。

