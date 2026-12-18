# 量測與引用規則（MEASUREMENT）

最後更新：2026-12-18。本文件只放規則與連結。數字本身與證據路徑在 [STATUS.md](STATUS.md) 第 2 節；研究問題與實驗計畫在 [RESEARCH_PLAN.md](RESEARCH_PLAN.md)。

工具的操作說明留在原處：
- 探針的設計、接線、韌體與解析度：[energy_probe/README.md](../energy_probe/README.md)，完整說明見實作手冊。
- V8b 與 OpenFHE 的比較流程（含 `--blocks` 區塊交錯協定、排除條件、跨場次分析）：[energy_probe/kv260/README.md](../energy_probe/kv260/README.md)。等待與待機時窗以本文件第 1 節為準（工具目前只等 10 秒，RESEARCH_PLAN P1 要改）。
- 切分量測：[energy_probe/kv260/partition/README.md](../energy_probe/kv260/partition/README.md)。

## 1. 什麼算一次重複

- **複本單位是場次（session）**：一次開機內、同一套接線下的一整輪量測。同一場次內的各輪，或 `--blocks` 的各區塊，共用板子狀態與環境漂移，不是獨立的重複。
- 單一場次內各輪算出的信賴區間只描述該場次。2026-11-23 的「9.54 倍（95% CI 9.50–9.57）」就是這種區間，不可引用。
- 兩個場次只做一致性檢定（Welch），不給信賴區間。三個以上的場次才給平均值的信賴區間，以及下一個場次的預測區間（`analyze_compare.py --sessions`）。
- 流程不同的場次不合併，例如有沒有 `--blocks`，或 OpenFHE 的實際參數不同。
- 固定順序的量測（先 V8b × N，再 OpenFHE × N）會把漂移全部算到某一個設定上。之後的能耗比較一律用 `--blocks`，狀態順序隨機並記錄 seed。
- **門檻用跨場次的變異。** 探針單筆 0.1 秒的標準差約 49 mW，30 秒平均的不確定度只有數 mW；真正的底線是跨場次漂移，例如 10 輪場次中途約 56 mW 的階躍、V8b 待機在兩場次間差 41 mW。模型驗收用 SD_session，功率差的符號用 SD_Δ（RESEARCH_PLAN 第 5 節）。
- **待機時窗。** 在載入、卸載或負載之後至少靜置 60 秒；最後 20 秒以最小平方法擬合的斜率絕對值須 ≤ 2 mW/s（20 秒內漂移 ≤ 40 mW），否則時窗不可用（例如 STATUS 2.9 不接網路線場次的預設狀態時窗）。

## 2. 引用規則

- **倍數寫成跨場次的範圍，取一位小數，並附條件。** 例如「約 9.4–9.5 倍（2026-11-23 兩個場次，只計加密，相對於 OpenFHE 1.5.1 預設建置、4 執行緒）」。
- 每個數字標明性質：【實測】板上量測；【推導】由實測計算並附算式；【估計】模型或假設，尚未量測。估計值不可寫成實測。
- 標明版本：`v8b_rev5/` 文件內的效能數字是 rev4；2026-11-23 起的數字是 rev5。
- 自動產生的報告（`energy_probe/data/*/report.html`、`report.pdf`）屬於證據，不改寫；其中的單一場次信賴區間不可引用。
- 對外措辭以 [STATUS.md](STATUS.md) 第 3 節為準，包括「128 位元等級的參數」與「三句不說」。

## 3. 公平比較

1. **同參數、同範圍。** 兩邊使用相同的 N、模數數量與位元數、誤差分布與縮放，計算範圍也相同（只計加密、上行路徑或端到端）。目前 OpenFHE 的模數約 88.0 位元、使用其預設的 σ，V8b 是 88.6 位元、σ = 4.5；以 `--sigma 4.5 --scaling-bits 30` 對齊的場次尚未量。
2. **一次只改一個變因。** 同一塊板子、同一支探針、同一場次、同一個 30 秒區間定義。板子狀態（V8b 已載入、PL 清空或預設）、乙太網路、governor 與綁核都要記錄；不同時，在結論中說明。
3. **跟最強的基準比。** 在同一場次量 OpenFHE（開 `WITH_NATIVEOPT` 與 `-mcpu=cortex-a53`）與 SEAL 4.x，報告 V8b 除以其中較強者的倍數；「相對於 OpenFHE 預設建置」另列一行。SEAL 用同 3 個質數時輸出 2 limb，所以只進只計加密的比較；驗證過的能耗損益平衡速率與端到端只用位元組相同的 OpenFHE（RESEARCH_PLAN 第 6 節）。OpenFHE 的版本固定為 1.5.1，只改建置旗標，避免同時改兩個變數；NATIVEOPT 版裝在另一個 prefix，不覆蓋展示的執行期依賴（第 8 節）。SEAL-Embedded 與 NEON 實作延後，列為限制。我們自己的程式比對照組快時，必須主動揭露（目前快 18%，見 STATUS 3.4）。
4. **完整列出條件。** 函式庫版本與 commit、建置旗標、執行緒數、CPU 頻率與 governor、綁核、是否含 host 與 PL 之間的傳輸、量測秒數與輪數。`enc_compare_v8b_ofhe.py` 會自動記錄大部分條件。
5. **正規化。** 系統層用每秒筆數與每焦耳筆數；硬體核心之間的比較另加每個蝶形運算的週期數、DSP·µs 等指標，並附理論上界。

## 4. 三層報告

| 層 | 量什麼 | 來源 |
|---|---|---|
| 核心（PL 核心） | 只計 DMA 與 HLS 核心：驅動的 `dma_hls` 階段；週期由 HLS 排程模型估計 | `partition_summary.json` 的 `phases`；`energy_probe/kv260/partition/hls_model/` |
| 驅動（一次呼叫） | 含複製、檢查、快取同步與清除的 ioctl 牆鐘時間；k = 1–8 的批次曲線 | `partition_summary.json` 的 `phases`、`pl_table` |
| 整板 | 外接探針量 KV260 的 12 V 輸入。**總值** ＝ 筆數 ÷ 區間內的整板能量；**淨值** ＝ 筆數 ÷（加密時功率 − 同一狀態的待機功率）× 秒數 | `energy_probe/kv260/README.md`「定義」節 |

- 能效結論以整板總值為主，淨值只作補充：淨值受待機基準與熱尾巴影響。
- 板上 INA260 只量 SOM 的 5 V 供電軌（約整板的 47–49%），不可當整板數字。
- 計算範圍另分三級：只計加密 → 上行路徑（正規化、編碼、加密）→ 端到端（加上網路、雲端、解密）。倍數只適用於它量到的那一級。

## 5. 微基準方法

- **ARM 模組**：`energy_probe/kv260/partition/module_bench.cpp`。`bench [次數]` 輸出每個模組的中位數時間；`loop <模組> <秒數> [執行緒數]` 連續執行單一模組，供探針量能量。一次性的設定（金鑰、公鑰頻譜、NTT 表）在計時前完成。
- **PL 各階段**：用 HLS 原始碼的迴圈次數 × II，加上管線深度與資料流排程模型估計（`hls_model/hls_stage_estimates.md`）。實測的 `dma_hls` ÷ k 是任一階段每個密文平均時間的上限。在 csynth 與 cosim 取代估計之前，一律標【估計】。
- **重複與統計**：每個模組至少量 3 次、交錯執行，用前後夾擊的待機計算增量；報告中位數，必要時加 p90。
- 新的 ARM 實作（例如 NEON NTT，`energy_probe/kv260/neon_ntt/`）先以 KAT 證明與凍結版逐位元一致，再併入 `module_bench.cpp`，使用相同的編譯旗標、綁核與探針。
- 舊的 V5 切分模型 v0.1（`analysis/partition_model_v0.1/`）已由 RESEARCH_PLAN 第 5 節的模型取代，只供參考，數字已過時。

## 6. 已知量測風險

詳細狀態見 [STATUS.md](STATUS.md) 6.2。

- 兩種量測狀態的待機比板子預設狀態高約 0.83 W，原因未確認。OpenFHE 在預設狀態下的倍數目前只有推導值（約 8.7–8.8 倍）。
- 10 輪場次中途有一次約 56 mW 的整板功率階躍；OpenFHE 之後的熱尾巴大小未知。
- 每區塊載入、卸載 PL 是否穩定尚未在板上驗證；區塊比值之間的自相關，在 lag-1 > 0.2 時分析會警示。
- 接上乙太網路後，整板功率約高 1 W；不同時段、不同接線的絕對值不可直接比較。
- 探針未校正：絕對值的不確定度約 1%（依分流電阻公差估計）；同一探針、同一場次的比值不受影響。
- 切分量測的 ARM 端是 CPU 規格程式，不是展示 client 的最佳化程式。共同執行是兩個獨立程式的近似，每焦耳筆數約低估 2%。每種設定只量 1 次。

## 7. 每個數字適用到哪裡

| 數字 | 只適用於 |
|---|---|
| 約 9.4–9.5 倍（每焦耳筆數） | 只計公鑰加密；相對於 OpenFHE 1.5.1 預設建置、4 執行緒、PL 清空狀態；rev5；2026-11-23 兩個場次 |
| 5.68 倍 | 上行路徑（正規化、編碼、加密）；CPU 規格程式；不是端到端 |
| 每個密文 512 筆 | 批次加密實驗的換算；展示的一份表單是 1 筆、4 個密文 |
| 1.19M 與 1.65M 筆／秒；1.39 倍 | 共同執行時同時量得；上行路徑；CPU 規格程式 |
| PL 忙碌約 47% | 持續加密、k = 8；分母是每個 frame 的牆鐘週期 |
| 2.9–77 倍（逐模組） | ARM 實測、PL 估計 |
| 362 ms | 一份真實表單（2026-11-29），經 Wi-Fi；單筆 |
| 9–11 倍 | `v8b_rev5/` 文件中的 rev4 時間比，OpenFHE 3 執行緒；不與上列混用 |
| 約 8.7–8.8 倍 | 推導值：假設 OpenFHE 在預設狀態執行；未實測 |
| 「128 位元等級的參數」 | 參數規模的描述，不是精確的安全位元數 |

## 8. 板子與展示隔離

實驗與展示共用同一塊 KV260。下列規則避免實驗弄壞展示的離線檢查、板上狀態或證據，也避免板子狀態出錯而量出無效的數字。RESEARCH_PLAN 只指向本節。場次包裝程式（RESEARCH_PLAN P1 ③）寫好後，本節的操作細節移到它的 README，本節只留原則。

**場次、狀態與紀錄**
- 一個實驗場次就是一次開機，結束時 `sudo poweroff`；展示一律依 `demo/BRINGUP.md` 從斷電開始（它在展示前冷開機並跑 `demo/README.md` 7.8–7.9 的板上標記）。同一次開機不同時做建置與量測（記憶體與 CPU 雜訊），開始前確認剩餘磁碟空間。
- 所有實驗場次接有線網路、1 Gb/s，對端固定（同一台交換器與連接埠），記錄 `ethtool --show-eee` 與 `carrier_changes`。實驗用的 NetworkManager 設定檔另建、`autoconnect no`，不改 `edgefhe-demo`。
- 任何 PL 行程啟動前，只結束圖形工作階段並關閉 kiosk（板子 2026-12-01 起開機自動登入桌面），不結束整個帳號的工作階段（序列主控台會一起被關掉），也不改 `/etc/gdm3/custom.conf` 或預設 target；記錄螢幕與 USB 周邊。實驗網路不連網際網路，並確認 unattended-upgrades 沒有在場次中更新 kernel（記錄 `uname -r` 與 `dpkg-query -W 'linux-image*'`）。建置用的開機同樣不連網：OpenFHE、SEAL 等原始碼在電腦端取得後複製到板上。
- **每次狀態轉換後斷言目標狀態，不符就停止。** 判準比照 `docs/BOARD_GUIDE.md` 的 loaded／empty gate（exit 0 或 `operating` 單獨都不算證明）；`software/kv260/semantic_load_gate.py` 是 V3 版且鎖定不改，新的 gate 寫在 `energy_probe/kv260/`。共同條件：`sudo -n dmesg` 沒有 V8b 隔離訊息（以正向標記確認 sudo 成功）。預設＝`k26-starter-kits` 是唯一 active 的 app（slot 0）；`/dev/edgefhe_v8b_dma` 不存在；`/sys/firmware/devicetree/base/__symbols__/edgefhe_v8b_*` 不存在；`/proc/interrupts` 沒有 `xilinx-dma-controller`；`/sys/bus/platform/devices/a0000000.dma` 不存在。PL 清空＝所有 app 的 active slot 為 −1，其餘同預設。V8b＝`edgefhe-v8b-r5` 是唯一 active 的 app（slot 0、`XRT_FLAT`）、載入輸出有 loaded 標記且 xmutil 本身的輸出無 error（只比對 xmutil 的輸出，不比對 dmesg 或 insmod 的訊息）、fpga state 為 `operating`、節點存在；每個 V8b 時窗另記 PL 時脈（驅動 CAPS 回報的 `pl_hz`，比照閘道的 199.8–200 MHz 檢查；PS 的 PL0 時脈固定約 100 MHz，不是這個值），在待機時窗之外讀。軟體配置在預設狀態執行；`enc_compare_v8b_ofhe.py --blocks` 目前讓 OpenFHE 在 PL 清空狀態執行，用於 E2、E4 之前必須先改。
- 環境紀錄：每個時窗的板子狀態斷言結果、online 核心數、governor、hwmon 的風扇 PWM 與溫度（時窗開始與結束各讀一次）；每個量測行程實際載入的 OpenFHE 函式庫（執行中以 sudo 讀 `/proc/<pid>/maps`；路徑必須以「該配置的 prefix 加 `/`」開頭，不用字串前綴比對）。
- 場次結束、關機前核對基準：`/lib/firmware/xilinx/edgefhe-v8b-r5/*` 與板上套件 `~/edgefhe-v8b-r5` 的驅動模組，對 `v8b_rev5/evidence/rev5/reentry_ce91708d_ACCEPTANCE.json` 的 `firmware_sha256` 與 `module.sha256`；`~/.local/openfhe-v1.5.1/lib` 的函式庫、`~/edgefhe-demo/pki/` 的憑證（私鑰不記雜湊，改以 `openssl pkey -pubout` 核對它的公鑰與憑證一致；私鑰內容不得印到序列主控台或紀錄）與 kernel 套件（`uname -r`、`dpkg-query -W 'linux-image*'`），對 P1 記錄在 STATUS 6.1 的值。不符就停止，並在下次展示前處理。電腦端再跑 `python -B v8b_rev5/tools/verify_repo.py`，須印出 `REPO_VERIFY_PASS 281 []`。

**不改展示的依賴與檔案**
- `~/.local/openfhe-v1.5.1` 是展示 client 的執行期依賴（`ef_app_owner` 以 RPATH 載入，閘道以 root 執行）。不得在原 build 目錄重建、不得對這個 prefix 執行 `cmake --install`。NATIVEOPT 等其他建置用全新的 `git clone`（不複製既有的 `build/`）與另一個 build 目錄，install 前核對 CMakeCache 的 `CMAKE_INSTALL_PREFIX` 是另一個 prefix（例如 `~/.local/openfhe-v1.5.1-nativeopt`）。量測程式也另建，連結時加 `--disable-new-dtags`；兩種 OpenFHE 不放在同一個執行檔。
- 實驗的程式、設定、憑證、金鑰與輸出都放在獨立的根目錄，不碰 `~/edgefhe-demo`，以及 `/opt`、`/etc`、`/var/log` 下的 `edgefhe-demo`；在 `/run` 只持有下面那把鎖。不用 `edgefhe_gateway.py` 的 `throughput` 或 `gates` 做量測：它們會寫入展示的公開日誌並使用展示 PKI。

**不與閘道搶 PL，也不讓驅動進入隔離**
- 任何行程的 LOAD 都會取消閘道的金鑰租約。量測由一支場次包裝程式在 `try:` 之前守門，下列任何一項成立就拒絕啟動：`systemctl is-active edgefhe-demo` 為 active、activating 或 deactivating；`pgrep -f 'efnet_client|edgefhe_gateway'` 有結果（不加 sudo，避免比對到 sudo 自己；包裝程式與量測工具的命令列不得含這兩個字樣）；`sudo -n sh -c 'fuser /dev/edgefhe_v8b_dma; echo FUSER_RC=$?'` 列出 PID，或沒有印出 `FUSER_RC`（sudo 認證失效）；節點不存在不算。守門通過後，包裝程式以 `sudo systemd-run --collect --unit=edgefhe-exp-lock flock -n /run/edgefhe-demo.pl.lock sleep infinity` 持鎖到場次結束。持鎖前 `systemctl is-active edgefhe-exp-lock` 必須是 inactive，`systemd-run` 必須回 0；等 1 秒後 `is-active` 為 active，且 `sudo -n flock -n /run/edgefhe-demo.pl.lock true` 回 1，才算確實持有（`systemd-run` 在 `flock -n` 失敗前就會返回）；取不到鎖就拒絕啟動；量測工具本身不再取鎖。守門失敗時不得進入會卸載 V8b 的 `finally`。發現閘道正在執行時不自行停止服務或閘道，改為受監督的關機重開，讓下一個場次從全新開機開始。
- 使用 PL 的程式只能協作式停止，不得用訊號、Ctrl+C 或 `timeout` 中斷：傳輸中收到訊號，驅動會隔離裝置，之後每次開啟都失敗，而展示的預檢看不出來。程式一律忽略 SIGPIPE（或以 `MSG_NOSIGNAL` 寫入）。
- 卸載 V8b 的程序以板上 `~/edgefhe-v8b-r5/scripts/99_unload.sh` 的實際步驟為準：載入是 program → AFI → DMA provider → proxy 四段（`v8b_rev5/README.md`），`xmutil unloadapp` 只處理第一段。P1 先以唯讀方式讀出該腳本並抄進 repo，保留腳本的其餘步驟，只調整順序並插入停止點（實際腳本與下列順序不符時先停下確認）：卸載驅動模組 → 確認 `lsmod` 已無該模組（失敗就停止；不用 unbind）→ `sudo -n dmesg` 以正向標記確認沒有隔離 → 依反序移除 proxy、DMA provider、AFI 三個 overlay → `xmutil unloadapp` → 斷言目標狀態。每次卸載前先更新 sudo 認證（`sudo date` 等指令會使它失效）。出現隔離時立即停止，不再卸載，改為受監督的重新開機。
- 下列工具目前在結束時無條件卸載 V8b 並載回 `k26-starter-kits`：`energy_probe/kv260/enc_compare.py`、`energy_probe/kv260/enc_compare_v8b_ofhe.py`、`energy_probe/kv260/partition/partition_measure.py`、`energy_probe/kv260/stage_demo.py`（上台用）。守門、狀態斷言與上述卸載程序加上之前，閘道運作期間不用。

**建置與檔案**
- 不在凍結樹內建置。`v8b_rev5/tools/verify_repo.py` 逐檔核對 `v8b_rev5/` 下的所有檔案，沒有略過清單；樹內任何建置產物或 `__pycache__` 都會讓 A1 失敗。新程式放在 `energy_probe/kv260/`，只以唯讀方式引用 `v8b_rev5/` 的原始碼，在樹外建置；Python 一律用 `python -B`。硬體建置腳本的預設輸出路徑也在凍結樹內，重建位元流前先把 `v8b_rev5/hardware` 整份複製到樹外，以新的 xmutil app 名稱發布，不覆寫 `edgefhe-v8b-r5`。
- 新的程式或資料提交前，先清除證據檔與日誌中的 IP、主機名稱與家目錄路徑（衛生檢查只掃 `demo/`），再依 AGENTS 第 6 節的順序檢查。

**端到端工具**（RESEARCH_PLAN P3）
- 所有配置的線上格式一律每係數 4 B（每密文 98,304 B）；OpenFHE 原生序列化較大，重新打包的時間計入軟體的核心時間。
- PL 與 OpenFHE NATIVEOPT 各一個執行檔；回程解密用產品 client 的解密程式。
- TLS 用實驗專用的憑證（板子開機時鐘可能落後，notBefore 往前設），CKKS 用實驗專用的金鑰；不使用展示的閘道、`gateway.json`、PKI 或私鑰，也不寫入展示的日誌路徑。
- 接收端以實驗專用金鑰抽樣解密，確認送出的確實是正確的密文，不只核對位元組數；同時檢查 c1 不重複，以偵測種子重用。檢查失敗時只記錄，並在協定內要求停止，不主動斷線。
- 接收端是有線 GbE 上的原生 Linux（不經 WSL2 的 NAT、不經 Docker Desktop 的轉送、不走 Wi-Fi）。
- 輸出資料夾不是空的就拒絕執行；只能協作式停止（同上）。

**SD 卡備份**
- 先清除板上 shell 歷史中的明文認證資訊並更換密碼（STATUS 7.1），再備份。映像含板端的 TLS 私鑰與閘道設定，也可能含 git 憑證、Wi-Fi 密碼與 SSH 金鑰；加密後存放在 repository 與雲端硬碟以外，並在 STATUS 註記「板端金鑰有離板副本」（對外說法見 STATUS 3.2）。輪換板端 TLS 金鑰會改變展示 PKI 的釘選，只在重做展示 PKI 時一起做。
- 在 Linux 上讀卡：插卡前關閉自動掛載，先 `blockdev --setro` 把來源裝置設為唯讀，再以 `dd` 讀卡並直接以管線送進加密（不在主機上留下明文映像），讀完核對雜湊。不在 Windows 上接卡（它會對 ext4 分割區提示格式化）。

**E0 與風扇**
- lattice-estimator 事先固定 commit 與容器映像的 digest；腳本以唯讀方式掛載，輸出寫到另一個資料夾，提交前依 AGENTS 第 6 節更新 manifest。
- 不在通電時拔風扇。風扇只在自動與最大之間切換（hwmon，板上要有 pwm-fan）；寫入後在時窗結束時回讀，確認沒有被 thermal 的 cooling device 改掉。沒有可控的 PWM 時，記為未解析。
