# V8b 與 OpenFHE 每焦耳筆數量測

電腦同時連接探針（ESP32，預設 COM5）與 KV260 主控台（USB 序列埠，預設 COM6，115200），自動完成載入、待機量測、持續加密與還原，最後產生圖表與報告。

## 需要

- 電腦：Python 3，套件 `pyserial`、`matplotlib`、`scipy`；Arduino IDE 的序列埠監控窗必須關閉。
- 探針：已燒錄 [../firmware/probe/probe.ino](../firmware/probe/probe.ino)。
- KV260：
  - V8b 板上套件位於 `~/edgefhe-v8b-r5`（含 `scripts/02_load_pl.sh`、`04_insmod.sh`、`99_unload.sh` 與 `test/board_enc_check`）。
  - OpenFHE 1.5.1 安裝於 `~/.local/openfhe-v1.5.1`（依 [v8b_rev5/docs/DEPENDENCIES_zh-TW.md](../../v8b_rev5/docs/DEPENDENCIES_zh-TW.md)）。
  - 把 [../openfhe_bench/](../openfhe_bench/openfhe_sustain.cpp) 複製到板上 `~/openfhe_bench`，執行 `cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_COMPILER=g++-11 -DOpenFHE_DIR=$HOME/.local/openfhe-v1.5.1/lib/OpenFHE && cmake --build build`。

## 執行

PowerShell（密碼輸入時不顯示，也不會寫進 PowerShell 的歷史檔；不要用 `set KV_PW=...`，它在 PowerShell 裡不會設定環境變數，卻會把密碼明文留在歷史檔）：

```powershell
$s = Read-Host 'KV260 密碼' -AsSecureString; $env:KV_PW = [Net.NetworkCredential]::new('', $s).Password
python enc_compare_v8b_ofhe.py <輸出資料夾> 6 --blocks
python analyze_compare.py <輸出資料夾>
python make_figs.py <輸出資料夾>
python make_report.py <輸出資料夾>
# 至少 3 個獨立場次（不同開機，最好不同天）之後：
python analyze_compare.py --sessions <資料夾1> <資料夾2> <資料夾3>
```

- `enc_compare_v8b_ofhe.py`：
  - 加 `--blocks`（建議）：N 個區塊。每個區塊各跑一輪 V8b（V8b 已載入）、OpenFHE 4 執行緒與單執行緒（PL 清空）；兩種板子狀態的先後由記錄下來的 seed 隨機決定；每次載入或卸載後先等 10 秒再量 30 秒待機。最前面有一輪暖機，不計入統計。6 個區塊約 25 分鐘。
  - 不加 `--blocks`：2026-11-23 的流程。先 V8b × N，再 OpenFHE 單執行緒 × N、4 執行緒 × N，每種狀態只量一次待機。各設定成塊執行，漂移會集中在某一個設定上，所以只用來重現舊資料。
  - `--sigma 4.5 --scaling-bits 30`：OpenFHE 改用與 V8b 相同的誤差分布與縮放；預設值重現 2026-11-23 的參數。
  - 每個視窗結束都會寫一次 `runs.json` 與 `probe.csv`，中途中止時仍保留已量到的資料。開始時記錄環境：開機 ID、CPU 頻率與 governor、已載入的 app、乙太網路狀態、溫度、執行檔與函式庫的 SHA-256、OpenFHE 建置參數、repo commit。最後還原成 `k26-starter-kits`，並檢查 `loaded to slot 0`。
- `analyze_compare.py`：每一輪的總值與淨值每焦耳筆數，產生 `summary.json`。暖機輪、沒有 PASS 的輪，以及探針樣本不足 80% 的輪，都不計入統計並會列出。區塊模式另給成對區塊的 95% 信賴區間（各區塊對數比值的 t 分布）。`--sessions` 以場次為重複單位：兩個場次時做 Welch 檢定，三個以上給平均值的信賴區間與下一個場次的預測區間；流程或 OpenFHE 參數不同的場次不會合併。
- `make_figs.py`：7 張圖與 `figures/summary_table.csv`。
- `make_report.py`：含 95% 信賴區間、Welch t 檢定與「結論怎麼寫」的 `report.html`；可再用瀏覽器列印成 PDF。加上 `--partition=<資料夾>` 時，報告另含「軟硬體切分」一章（資料由 [partition/](partition/README.md) 的工具產生）。
- [partition/](partition/README.md)：把客戶端拆成最小模組，實測每個模組在 ARM 的時間與能量，以及 PL 整段加密的時間與能量（PL 各階段依 HLS 原始碼估計），並比較不同的軟硬體切分方式。

## 定義

- 只量加密：每個 frame 8 個密文，明文事先編碼，迴圈內只做加密，連續 30 秒；第一與最後一個 frame 檢查正確性。
- 筆數 = 密文數 × 2048 ÷ 4（每筆 4 個特徵）。
- 總值 = 筆數 ÷ 這 30 秒的整板能量；淨值 = 筆數 ÷［（加密時功率 − 同一狀態的待機功率）× 秒數］。
- 探針螢幕以 INA228 的能量累積器另算一次，作為交叉驗證。

## 其他工具

- `stage_demo.py`：上台用的實機展示，一行指令依序量測 V8b、OpenFHE 4 執行緒與單執行緒各一小段時間，探針螢幕顯示每焦耳筆數，電腦顯示即時功率、結果表與圖表。展示前先執行 `python stage_demo.py --check`。按 Ctrl+C 時，程式等目前這一段結束、還原開發板後才停止。
- [neon_ntt/](neon_ntt/ntt_kat.cpp)：ARM 基準用的 NEON 版 NTT（`ntt_neon.hpp`），以凍結版 `Plan::transform` 為獨立參照做 KAT（`ntt_kat.cpp`，建置方式見檔頭）。只用於基準階梯，不進展示用的 client（client 的 profile id 綁定 `edgefhe_fast.hpp` 的雜湊）。計時要放進切分工具（`partition/module_bench.cpp`），與其他模組使用相同的編譯旗標、綁核與探針能耗。
- `enc_compare.py`：較早的 V8b rev5 與 edgefhe2 每焦耳筆數比較（資料見 [../data/](../data/README.md) 的 `enc_compare_20261123_143305`）。`edgefhe2_sustain.c` 是板上 edgefhe2 應用程式的副本，只加上 `--sustain` 持續加密模式；板上放在 `~/edgefhe_power/`。

## 已知限制

- 板上需要 sudo 的步驟都在前景執行；背景工作在主控台登出後會失去 sudo 認證。
- 主控台輸出偶爾夾帶提示字元。`kv_console.py` 為每個指令加上獨有的開始與結束標記，只取兩者之間的輸出：某個指令逾時後才晚到的輸出，不會被誤認成下一個指令的輸出。逾時時不送 Ctrl+C，以免中斷前景程式。
- 腳本固定使用 COM5（探針）與 COM6（KV260）；不同電腦請修改程式中的序列埠名稱。
