# EdgeFHE 研究計畫（RESEARCH_PLAN）

最後更新：2026-12-18（第 7 版，依六輪對抗審查修正；審查紀錄見 STATUS 第 5 節）。本文件是研究方向、實驗與其優先順序的唯一正本。

- 實測數字與證據路徑見 [STATUS.md](STATUS.md) 第 2 節（本計畫用到的輸入集中在 2.9）；量測、隔離與工具規則只寫在 [MEASUREMENT.md](MEASUREMENT.md)，本文件只指向它；文獻見 [REFERENCES.md](REFERENCES.md)。
- 第 4 節只放推導與估計，不重抄實測值；對應實驗完成前，推導值不得當成實測引用。
- 改方向時，先改本文件，並在 STATUS 第 5 節的決策紀錄寫一行。

## 1. 核心主訴

**一句話：** 我們在商用邊緣 SoC（AMD KV260）上，以外接探針分場次量測硬體加速 client 端 RNS-CKKS 加密的整板成本，與同板、同參數下調校過的最強軟體比較，回答：工作負載速率多高時，PL 卸載在整板能耗與 CPU 核心上划算，以及決定這個速率的是什麼。

主要貢獻是量測本身（第 3 節缺口 1）。成本模型是簡單的線性資源模型，價值在於用實測常數讓設計者判斷何時值得加速，不在於模型新穎。預期成果：

1. **能耗損益平衡速率 R*_E，以及它對配置待機差的敏感度。** R*_E 是 PL 與軟體兩條 client 全程（只上傳）整板功率線的交點（第 5 節）。驗證過的主結果只對 OpenFHE NATIVEOPT，因為它能端到端執行；SEAL 若在只計加密時較強，對 SEAL 的 R*_E 另報並標為模型值。R*_E 以區間回報，並畫成待機差 ΔP_idle 的函數線。現有資料只支持「接網路線時，V8b 已載入比板子預設狀態高約 0.82–0.92 W（依時窗取法）」（STATUS 2.9）；這個差有多少來自加速器電路、有多少來自平台設定（例如風扇控制），現有資料無法解析，由 E1 查證。推導顯示 R*_E 約為軟體容量 C_sw 的 0.7 倍以上，對調校後的軟體可能超過 1.3 倍（第 4 節）。
2. **成本地圖。** 以「速率 × 鏈路」為座標，畫出 PL 與軟體的整板能耗與核心佔用，每條線在容量上限處截止。軟體的上限由 CPU 決定，以算術即可推得；需要實測的是 PL client 在 GbE 上的綁定資源。rev4 的系統層實測顯示，ARM 核心時間、集中在一顆核心的網卡軟中斷與鏈路三者的容量相近（第 4 節）：round-trip（含展示的上下行比例 d = 4）預期由 ARM 綁住，只上傳時三者相近。E4 以 d 與 online 核心數選點，讓預測的 ARM 容量 ÷ 鏈路容量跨過 1。

無線鏈路只以文獻的每位元能耗畫一條量級參考線，不實測。模型結構預期可以移植；常數只量一塊板。

**English (target abstract; bracketed values are filled in after the experiments):** Client-side CKKS encryption is the price an edge data owner pays to outsource storage and simple analytics without revealing its data. Prior client accelerators report latency, area or power at a single operating point (synthesis estimates or chip-level measurements), so a designer cannot tell at what workload rate acceleration pays off at the board level. On a commodity edge SoC (AMD Kria KV260) we meter the whole board externally at its 12 V input across independent sessions and compare programmable-logic CKKS encryption (N = 4096, three ~30-bit primes, 128-bit-level parameters) with tuned software on the same board and parameters. A linear, resource-constrained cost model with measured constants (per-configuration idle power, per-ciphertext incremental energy, core time and pairwise interaction) is validated on held-out wired-network rate points to within [x]%. It gives the energy break-even rate of offload, [R] ciphertexts per second ([r]× the software's own capacity), and its sensitivity to the idle-power difference between configurations, whose source we trace to [source]. The model's structure is expected to carry over to other boards; its constants are measured on one.

**不是本專題的主訴**（文獻已有人做，或證據不支持）：最快的加密器、最小面積、「第一個在 Zynq 上」、晶片層級最低能耗、影像推論加速、綁定單一應用情境、瓶頸遷移本身（多數由算術決定）。

## 2. 範圍與威脅模型

- **工作負載：** 深度 1、只乘明文權重的仿射函數，參數 N = 4096、L = 3，不做 rescale 與 key switching。
  - 3 個約 30 位元的質數（約 2^88.6）容納 Δ = 2^30 的輸入乘以 2^30 縮放的權重（尺度 2^60）、展示模型約 −2^59.2 的偏差項（`demo/model/cdc-diabetes-lr4-v1.json` 的 `bias_int`），以及累加與誤差；client 在完整的 3 個質數下解密。
  - 2 limb 裝不下展示模型的輸出；要用 2 limb，權重縮放須依凍結的 no-wrap 係數界重算並大幅降低，所以密文格式不在本計畫內。
  - 更大的 N 或更深的模型只給縮放關係：運算量 ∝ N log N · L，位元組 ∝ N · L。
- **路徑：** 以上行為主（正規化 → 編碼 → 加密 → DMA → TLS 與網卡）。server 的運算成本不量。
- **核心情境：** 擁有者的多台裝置只持有擁有者的 CKKS 公鑰，加密後上傳；雲端儲存密文並做深度 1 的仿射分析（彙總、平均、線性評分）；擁有者在自己可信的機器上解密結果。雲端假設為半誠實（honest-but-curious）。非學術的需求來源見 REFERENCES R7。
- **round-trip 模式：** 板上以固定金鑰、用產品 client 的解密程式解密回傳的結果，用來量回程成本。展示實例（單次查詢、每份表單一把新金鑰）另加每份表單的金鑰產生與公鑰載入，以 t_key · R ÷ d 的推導項表示，不實測。
- **不在範圍內**（報告中列為已知限制）：
  - 結果的完整性與重放：CKKS 不提供完整性，雲端若竄改或重放密文，擁有者無法察覺。
  - 第三方專有模型評分：權重可由 m + 1 筆自選輸入還原（m 為特徵數），查詢配額無效。
  - 公開解密值：須考慮 IND-CPA^D，或只公開四捨五入後的值。
  - 多方門檻解密；在 PL 中做 seeded 對稱加密（私鑰會進入 PL）。

## 3. 缺口與差異

不爭最快、最小、第一或晶片能耗；各方向的代表文獻見 REFERENCES R1–R2。缺口的判定依據是已讀的全文、引用圖與摘要；Meinhardt 2026 與 SAFHE-Edge 2026 只讀到摘要，同一塊 KV260 上最近的 Guerrini DATE 2026／ReFHE-NTT 本文尚未讀（對外宣稱缺口 1 之前必須先讀）。

1. **硬體加速 client CKKS 的整板實測能耗：** 已讀文獻中，沒有一篇在 Linux 下以外接儀器量測硬體加速 client CKKS 的整板能耗。軟體 HE 在 A53 板上已有整板量測（TFHE-SBC、SBSeg 2026），所以「硬體加速」這個限定詞必須保留。
2. **多速率評估：** 沒有一篇把硬體加速的 client 加密器放在多個實際速率下實測。相關做法：Garimella ASPLOS 2023 量測端到端私密推論系統（client 是 Atom 板，能耗以 PowerTOP 估計，純軟體）；SAFHE-Edge 2026 在 Pi 4 上做軟體 CKKS 的佇列評估（摘要）；RISE／RACE 與我們同參數，以影片 fps 與 5G 頻寬推估工作負載速率，沒有實測。
3. **含上行鏈路的 client 能耗：** 只部分開放。Beyond Latency 2026 用 NetEm 量延遲、不量能耗；Damie LNCS 2026 量 TFHE 的能耗但不含網路。

**我們的差異只有四項：**

- 在 Linux 下以外接儀器量測的整板能耗，以場次為複本單位；
- 取樣在晶片上完成，能持續每秒數千個密文；
- 逐段實測，包含 Linux DMA、TLS 與網卡；
- 以實測常數驗證的成本模型；模型失準時，回報差在哪一項（待機、增量或交互項）。批次化在 A53＋FPGA 上已有前例（Synetgy，ref-83，非 HE），我們不宣稱批次本身是新的。

**整板 mJ 與晶片 µJ 的量測邊界不同，不得排名。**

## 4. 現有數據已經告訴我們的事（推導與估計；輸入見 STATUS 2.1–2.4、2.9）

| 觀察 | 推導 | 對主訴的意義 |
|---|---|---|
| GbE 只上傳時，PL client 的三個上限相近 | 98,304 B 的密文：原始線速約 1,272 ct/s，扣 TCP 與 TLS 開銷後估計約 1,195 ct/s（B_link 由 E3 實測）。PL 加密本身每秒 2,360–3,557 個，不是上限。產品 client 每上傳密文的核心時間約 3.3 + 5.5 ÷ d ms（rev4 系統層，含 TLS 與 SHA 摘要，STATUS 2.9），只上傳時 4 核約 1,200 ct/s；網卡軟中斷集中在一顆核心，約 7 ms／MB，只上傳時該核心約 1,450 ct/s | 只上傳時 PL 由鏈路、ARM 或軟中斷核心中哪一個綁住，算術分不出來，需要實測。軟體由 CPU 綁住（4 執行緒只計加密 ≤ 452 ct/s），由算術決定 |
| round-trip 預期由 ARM 綁住 | 以上列的核心時間，4 核 ARM 容量：d = 1 約 450、d = 2 約 660、d = 4 約 850、d = 10 約 1,030 ct/s；軟中斷核心每上傳密文要處理 (1 + 1 ÷ d) 個密文的流量，d = 1 約 730、d = 4 約 1,160 ct/s；鏈路約 1,195。產品 client 的 enc_ms、dec_ms 是 3 lane 的牆鐘延遲，只有核心時間的約一半，不能直接相加 | 展示的 d = 4 預期由 ARM 綁住；ARM 容量要到只上傳才接近鏈路，所以鏈路側的點可能做不出來（E4 的備案） |
| R*_E 約為軟體容量的 0.7 倍以上 | R*_E = ΔP_idle ÷ (e_sw − e_pl)。只計加密的初值，以接網路線的 0.82–0.92 W：對 OpenFHE 預設（4 執行緒，Δe 約 3.3 mJ）約 250–280 ct/s，為其只計加密 4 核容量（約 383）的 0.65–0.73 倍；對規格程式 4 執行緒（Δe 約 2.6 mJ）約 315–355（452 的 0.70–0.79 倍）；[估計] 若調校後的軟體比規格程式快 2 倍、增量能耗減半（Δe 約 1.15 mJ），約 710–800（約 900 的 0.78–0.88 倍）。端到端時，編碼、TLS 與網卡軟中斷兩種配置都有，在 Δe 中大致相消，但使 C_sw 縮小約 10–50%（以 rev4 的網路核心成本估計），所以 R*_E ÷ C_sw 約 0.7 以上，對調校後的軟體可能超過 1.3 | 預期結果 (1)：對預設建置，PL 在 R*_E 到 C_sw 之間與 C_sw 以上省整板能耗；對調校後的軟體，R*_E 可能超過 C_sw，即單板軟體容量內 PL 不省整板能耗，省的是核心與容量。若待機差只有數十 mW，R*_E 只有每秒 10–20 個密文，但這只是推導值，本計畫內無法驗證 |
| 各段成本不可直接相加 | 編碼與 PL 同時執行，加成預測比實測 ΔP 低：以單核編碼能耗算低 14%，以 4 執行緒編碼能耗算低 9.5%（STATUS 2.9） | 約三分之一的「非加成」是增量隨核心數上升；模型要分開這兩項 |
| 單核容量 | OpenFHE 單執行緒只計加密每顆核心約 97 ct/s；規格程式含編碼約 100 ct/s | 以 80% 使用率計，每顆核心約 80 ct/s：這是「軟體需要超過 n 顆核心」的門檻，不是損益平衡點 |
| 無線鏈路由位元組決定 | 2012 年手機量測（ref-179 等）：Wi-Fi 283 nJ/bit、LTE 438 nJ/bit，換算每個密文 0.22／0.34 J | 這是邊際值，不含基底功率與 LTE 尾端能耗，只當量級參考 |

## 5. 成本模型

對每個配置 c（PL；同板軟體各階）與工作負載速率 R（ct/s），只上傳、client 全程：

- **核心限制：** Σ_s t_core,s(c) · R ≤ 4 核；任一串行段（網卡軟中斷所在的那顆核心、單一 TLS 串流、單一解密執行緒、驅動互斥鎖）另有 t_s · R ≤ 1。t_core 一律是所有執行緒的 CPU 時間加上軟中斷，不用牆鐘延遲。s 涵蓋正規化與編碼、加密（軟體配置）、驅動、TLS 與網卡軟中斷；round-trip 模式另加每份結果的回程成本 t_down · R ÷ d。
- **其他資源限制：** R ≤ R_PL(c)、R ≤ R_DMA、R ≤ B_link ÷ (8 · bytes_ct)，B_link 用 E3 以端到端工具的同一條 TLS 傳輸實測的有效吞吐（另以 iperf3 對照）。
- **軟體容量：** C_sw = min(4 ÷ Σ_s t_core,s(sw), 串行段與鏈路的上限)，即軟體 client 全程的飽和速率。地圖、E4 的速率點與結論分支都用這個 C_sw。
- **整板功率：** P(R, c) = P_idle(c) + R · e_c，e_c = Σ_s e_s(c, n_s) + Σ_{s,s'} κ_{s,s'} 是配置 c 每密文的總增量能耗。
  - P_idle(c)：該配置在登記過的可部署狀態下的待機功耗，一律接網路線、鏈路 1 Gb/s。所有配置使用同一份可調項清單 {PL 映像（含風扇控制）、online 核心數、governor、桌面工作階段與 kiosk、螢幕與 USB 周邊}，各項的值在量測前登記。軟體配置在板子預設狀態量（載入 `k26-starter-kits`，不載入加速器映像），PL 配置在 V8b 已載入狀態量。
  - e_s(c, n)：段落 s 在 n 顆核心上每密文的增量能耗，n 取該速率實際用到的核心數，以綁核 worker 在 n = 1–4 實測；端到端工具同樣把 worker 集中在最少的核心上。網卡與 TLS 的成本只在這裡（e_TLS）。不假設 e_pl 隨批次大小 k 下降（STATUS 2.9）。
  - κ_{s,s'}：每密文的交互能耗，由兩段鎖在同一速率的成對共同執行擬合（編碼∥PL、編碼∥TLS、PL∥TLS）。
- **能耗損益平衡速率：** R*_E = ΔP_idle ÷ (e_sw − e_pl)，ΔP_idle = P_idle(PL) − P_idle(sw)，即兩條功率線的交點。第 4 節與 E2 只計加密的值稱為「初值」，結論只用 E4 驗證後的 R*_E 與 C_sw。R*_E 的區間同時計入 ΔP_idle 與 e 的跨場次變異和第 5 節的驗收容許誤差；E4 已在共同速率點判定出相反的符號時，改以最近的兩個相反符號點界定。R*_E 高於 C_sw 時，交點在軟體容量之外，只以多板替代線解讀。
- **核心容量門檻：** R_n = 0.8 · n ÷ Σ_s t_core,s(sw)。PL 每密文的 ARM 時間只有軟體的約 1.6%，所以「PL 釋放核心」只報實測的 ms·core，不列為假設。
- **多板替代線（算術，用單板常數）：** R 高於 C_sw 時，軟體需要 ⌈R ÷ C_sw⌉ 塊板子，每塊多付一份 P_idle；地圖上畫成另一條線。這和第 8 節延後的「多板擴展實測」不同。
- **驗收：**
  - 只用飽和的單段實驗與同速率的成對實驗擬合，模型在驗證前凍結；端到端的各速率點（含飽和點）一律不參與擬合。
  - SD_session 取自 E2，各配置至少 3 個場次的增量功率。只驗收預測增量 ≥ 5 · SD_session 的速率點，誤差 ≤ max(10%, 1 · SD_session)；持續吞吐的誤差 ≤ 5%。
  - 功率差的符號以兩種配置絕對功率差的跨場次標準差 SD_Δ 判定（含待機漂移）。SD_Δ 取自 E2（同場次交錯的兩種配置），E4 中有 3 個場次的點量完後更新；只在預測 |ΔP| ≥ 3 · SD_Δ 的點判定。
  - P_idle(c) 跨至少 3 個場次報告；E4 場次的待機也要落在 E1 預測範圍內。

## 6. 實驗、預測與推翻條件

每個實驗只改一個變數，量測、隔離與工具規則見 MEASUREMENT（第 1、3、8 節）。所有場次接網路線、1 Gb/s，每次板子狀態轉換後都斷言目標狀態。「綁住」的定義：飽和時使用率 ≥ 90% 的資源。CPU 看 `/proc/stat` 的總使用率、最忙的單一 CPU（含軟中斷）與最忙的單一執行緒；鏈路看位元組 ÷ B_link；PL 看 `dma_hls` 忙碌率。E3 的 iperf3 與單串流 TLS 吞吐相差超過 5% 時，鏈路側的限制稱為「TLS 串流綁住」。

| 實驗 | 唯一變數 | 量什麼 | 預測 | 推翻條件與推翻後的結論 |
|---|---|---|---|---|
| E0 公平性 | 無（驗證與協定） | lattice-estimator；各軟體使用同 3 個質數、σ = 4.5、scale 2^30（先確認 OpenFHE 能以公開 API 指定質數，否則記錄差異）；線上格式規則見 MEASUREMENT 第 8 節 | ≥ 2^128 | 低於 2^128：先換參數，所有量測重做 |
| E1 待機狀態 | 板子狀態：預設、預設＋風扇全速（hwmon；板上要有 pwm-fan，不拔風扇）、PL 清空、V8b | 各狀態待機；`--blocks` 隨機交錯；≥ 3 個場次。PL 清空的方式先寫進 repo，並確認 fabric 確實被重新設定；確認不了時改稱「overlay 已移除」，不用它推電路份額 | V8b − 預設重現 0.82–0.92 W；V8b − PL 清空 < 0.2 W；風扇全速可解釋大部分的待機差 | 所有實測的 ΔP_idle 都標在 R*_E 的函數線上。V8b − 預設落在預測外：以 E1 的值取代 STATUS 2.9 的推導。V8b − PL 清空 ≥ 0.2 W，或風扇解釋不了：電路或其他平台設定的份額不可忽略，結果 (1) 分開報告各個份額。V8b − PL 清空 ≥ (V8b − 預設) 的一半：結果 (1) 改以「釋放核心與擴大容量」為主。沒有可控的 PWM：風扇份額記為未解析，繼續查 PL 時脈與電源域 |
| E2 只計加密基準 | 實作：V8b（已載入）；OpenFHE 1.5.1 預設建置，以及加 `WITH_NATIVEOPT` 與 `-mcpu=cortex-a53`（只改建置旗標，各自的 prefix）；SEAL 4.x（固定 commit，同 3 個質數，輸出 2 limb） | `--blocks` 同場次交錯，軟體在預設狀態、V8b 在已載入狀態；飽和、只計加密；軟體以綁核 worker n = 1–4 量 t_core 與 e(n)；≥ 3 個場次；SD_session 取自本實驗 | 調校後軟體只計加密的 4 核容量低於鏈路的估計值約 1,195 ct/s（第 4 節） | 高於鏈路估計值：只計加密時軟體已跟得上 1 GbE，PL 的容量優勢只剩核心佔用；E3 以實測的 B_link 與 client 全程容量確認 |
| E3 逐段與成對 | 每次只開一段，或兩段鎖在同一速率 | 各段的核心時間一律量所有執行緒的 CPU 時間與各 CPU 的軟中斷，不量牆鐘延遲。產品 client 的編碼與回程解密 t_down（樹外建置的獨立量測程式，不經閘道）；OpenFHE 執行檔在同質數時用與產品相同的編碼，E0 若確認 OpenFHE 不能指定質數，改用並另量 OpenFHE 自己的編碼與打包；DMA／PL（k = 1 與 k = 8 連續）；端到端工具的 TLS 傳輸與 iperf3 的吞吐（B_link）、核心時間、軟中斷與 e_TLS；三種成對共同執行 | — | 擬合模型 v1 並凍結；用它選 E4 的點 |
| E4 GbE 速率點 | 到達速率 R（週期性） | 由場次包裝程式切換板子狀態，呼叫端到端工具的兩個執行檔。每個場次先量一次軟體飽和得到當場的 C_sw，再定速率點。只上傳：PL（V8b 狀態）與 OpenFHE NATIVEOPT（預設狀態）在 0.2、0.4、0.6、0.8、0.9 倍 C_sw 與 C_sw（軟體飽和）的共同速率點，再加 PL 的飽和點；0.8 倍以上的點 ≥ 3 個場次。PL 的綁定資源：以 d（≥ 1，含只上傳）或 online 核心數 n 擇一，選出預測的 ARM 容量 ÷ 鏈路容量約為 0.75、1.0、1.3 的飽和點；做不出 1.3 時，以只上傳或可行的最大 d 當鏈路側的點 | PL 各飽和點的綁定資源與模型 v1 的預測相符，吞吐在預測的 ±5% 內；兩種配置的功率線各自達到第 5 節門檻；R*_E ÷ C_sw 約 0.7 以上 | 結論依驗證後的值：R*_E 的區間整個高於 C_sw，是「單板軟體容量內 PL 不省整板能耗，省的是核心與容量」；整個低於 C_sw，是「PL 在 R*_E 以上省整板能耗」；區間含 C_sw，是「兩者在軟體容量附近無法區分，PL 省的是核心與容量」。已判定的功率差符號與預測相反：R*_E 改以實測點界定。綁定資源或吞吐不符：回報模型錯在哪一項；做不出鏈路側的點時，結果 (2) 寫明「本板在 GbE 上 ARM 與鏈路容量相當」。模型整體達不到門檻：主結果改為「線性模型在哪些項目失準、差多少」 |

- **和外部文獻的比較：** 只計加密的倍數以同板、同參數下 OpenFHE NATIVEOPT 與 SEAL 中較強者為分母；驗證過的 R*_E 與端到端只用位元組相同的 OpenFHE。SEAL 用同 3 個質數時把 q2 當 special prime、輸出 2 limb；改用 4 個質數會使 Q 約 2^119，超過 HE 標準在 N = 4096 的上限，不採用。其他加速器（Kurina、Aloha-HE、CAEA、Lee、Guerrini／ReFHE-NTT）與晶片（ESSCIRC、ISSCC、JSSC）的平台、參數或量測邊界不同，只比方法與計時邊界，不排名。

## 7. 回應指導教授的四項要求（2026-10-15）

| 要求 | 本計畫的對應 |
|---|---|
| (1) 以頂級會議的外部基準比較 | E2：同板、同參數、同場次的 OpenFHE NATIVEOPT 與 SEAL；其他加速器與晶片只比方法與量測邊界（第 6 節末） |
| (2) 重用已驗證的模組 | 軟體基準直接用 OpenFHE 與 SEAL；PL 路徑沿用已凍結並逐位元驗證過的 V8b rev5 |
| (3) 以節點圖、實測與最佳化決定切分，並說明延遲隱藏 | E3 的逐段與成對實測，加上第 5 節的資源受限模型。它取代 2026-10-18 的七步切分方法與模型 v0.1（`analysis/partition_model_v0.1/`，以 V5 數據校準）；延遲隱藏（雙緩衝）列在延後 |
| (4) 與現有研究比較並重新定位 | 第 1、3 節 |

2026-12-15 向教授提出的四個問題，回答記在 STATUS 第 5 節（STATUS 7.1 的待辦）；回答若改變實驗，再修改本文件。

## 8. 工作計畫（約 4–5 週，1 人全職當量）

每個場次是一次開機，結束時關機；展示一律依 `demo/BRINGUP.md` 從斷電開始。各步驟的規則見 MEASUREMENT 第 1 節（重複、門檻與待機時窗）與第 8 節（板子與展示隔離）。E1、E2、E4 各至少 3 個場次，加上 E3，合計至少約 11 次開機，已算進各階段。

| 階段 | 內容 | 時間 |
|---|---|---|
| P1 準備與待機 | 依序：① 清除板上 shell 歷史中的明文認證資訊並更換密碼（STATUS 7.1）；② 備份 SD 卡映像並記錄展示依賴的基準雜湊；③ 寫場次包裝程式（守門、持鎖、狀態斷言、隔離檢查、環境紀錄、關機前雜湊），把板上 `99_unload.sh` 的實際步驟抄進 repo 並改成可在隔離時停下的順序，讓 `--blocks` 的軟體配置改在 `k26-starter-kits` 下執行（目前是 PL 清空），待機時窗改依 MEASUREMENT 第 1 節（工具目前只等 10 秒）；④ E1。並行、不在關鍵路徑上：E0 的 lattice-estimator（先改估計腳本，見 STATUS 7.2；下載容器須先取得同意）；讀 Guerrini／ReFHE-NTT 本文（取得全文後限時 2 天）。兩者都要在對外寫作前完成 | 約 1 週 |
| P2 軟體基準 | E2 | 約 1 週 |
| P3 端到端工具與模型 v1 | 寫端到端工具（約 3–4 天）：一條 TLS 傳輸、兩個執行檔（PL 用產品 client 的程式；OpenFHE NATIVEOPT 用它自己的 prefix）、週期性速率產生器、可設定 d 的接收端（每收 d 個密文回傳 1 個結果密文）、以實驗專用金鑰抽樣解密；規格見 MEASUREMENT 第 8 節。再做 E3，擬合並凍結模型 | 約 1.5 週 |
| P4 驗證 | E4 | 約 1 週 |

- **P2 後的保底成果：** E1 與 E2 的結果（各配置待機、只計加密的基準與 R*_E 初值），即可畫出分析版的成本地圖，並標明「模型值」。P2 結束時若已超過 3 週，就交出保底成果。
- **延後**（主成果寫完後才做，彼此獨立）：
  - NEON 版軟體基準與 SEAL-Embedded（列為限制）；
  - 密文格式：2 limb、CPU 上的 seeded 對稱加密；
  - 批次後 suspend；一次 USB Wi-Fi 的每位元能耗檢查；
  - 以 PAIR 命令實測 P1 切分；雙緩衝與 NEON 編碼；
  - rev6 位元流（順序 A9 → A6）；多板擴展實測；「rev5＋風扇」位元流（需要重建）。
- **不做：** 在 A53 上實作 HHE client；移植 Aloha-HE；PL 中的 seeded 模式；Poisson 到達與 p95／p99 尾延遲；USB LTE 數據機量測；改變鏈路速率或在板上限速的實驗；HHE 與密文格式的模型線。

## 9. 對外敘事

- 標題建議：「邊緣同態加密的成本地圖：什麼速率下值得用 FPGA 加速」。
- 數字與措辭一律依 [STATUS.md](STATUS.md) 第 3 節；「約 9.4–9.5 倍」只當次要數字。
- 應用以「速率點」呈現：低速率的特徵遙測（校園、能源、交通）落在一顆核心就夠的區域；多通道原始波形、廠內區網的批次上傳才可能進入 PL 划算的區域。
- 不需要先找合作場域：CKKS 的成本與資料內容無關，用公開或合成資料就能建立地圖。
