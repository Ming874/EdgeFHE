# EdgeFHE 展示：從斷電到展示頁完全架起來

本文件說明展示當天的開機順序。雲端電腦上的一支腳本 [pc/demo_up.ps1](pc/demo_up.ps1) 依序完成 KV260 與雲端電腦的所有啟動步驟，最後開啟展示頁。各步驟的依據是 [README.md](README.md) 第 7.6 至 7.10 節與第 8.1 節；本文件不取代該手冊，只把每次展示都要重做的部分串成一次執行。

## 1. 前提：只需做一次的準備

以下項目在第一次展示之前完成；之後每次展示都不必重做。

| 項目 | 依據 | 確認方式 |
|---|---|---|
| 雲端映像 `edgefhe-demo-cloud:vc1` 已建置 | README 6.3.2 | `docker image ls edgefhe-demo-cloud` |
| PKI 與 `C:\EdgeFHE_demo\console.json` 已設定（`iface`、`board_ip`、`image`、`pki_dir`、`probe_port`） | README 6.3、8.1 | 檔案存在 |
| KV260 已安裝閘道、建置與板端金鑰 | README 7.1–7.5 | `/opt/edgefhe-demo`、`/etc/edgefhe-demo/gateway.json` 存在 |
| 路由器的 DHCP 保留位址：KV260 `<BOARD_IP>`、雲端電腦 `<PC_IP>`（實際位址只寫在本機的 `console.json` 與板上的 `gateway.json`，不進 repository） | README 7.6 | 路由器管理頁 |
| KV260 已建立 `edgefhe-demo` 網路連線、雲端電腦防火牆已允許 18443 | README 7.6 | `nmcli con show`、`Get-NetFirewallRule -DisplayName 'EdgeFHE demo cloud 18443'` |
| KV260 開機自動登入桌面（`ubuntu`），螢幕不待機 | 2026-12-01 設定 | 開機後螢幕直接出現桌面 |
| 雲端電腦已安裝 Python 3.10 以上與 pyserial、Docker Desktop、Wireshark | README 6 | `python -c "import serial"` |

自動登入的設定改動了 `/etc/gdm3/custom.conf`；原本的內容備份在 `/etc/gdm3/custom.conf.edgefhe-bak`。要恢復原狀時，在板上執行 `sudo ln -sf custom.conf.oem-limerick-kria-meta /etc/gdm3/custom.conf`。

## 2. 接線（斷電狀態下完成）

1. **KV260 電源**：12 V 變壓器經能耗探針接到 KV260 的電源孔。先不要通電。
2. **KV260 主控台**：KV260 的 micro-USB 埠接到雲端電腦（Windows 上顯示為 **COM6**）。
3. **能耗探針**：ESP32 探針的 USB 接到雲端電腦（**COM5**）。
4. **KV260 網路**：網路線接 KV260 的乙太網路埠與展示路由器的 **LAN** 埠。
5. **KV260 螢幕**：接 KV260 的 **DisplayPort** 埠（接頭只有一角切斜的那個），不要接 HDMI 埠。螢幕只有 HDMI 輸入時，必須使用**主動式（Active）DP 轉 HDMI 轉接器**；被動式轉接線會讓板子偵測到螢幕卻送不出畫面（板上紀錄為 `failed to train the DP link`）。
6. **鍵盤滑鼠**：USB 鍵盤與滑鼠接 KV260（觀眾在擁有者畫面上操作表單）。
7. **雲端電腦網路**：雲端電腦的 Wi-Fi 連到展示路由器（`console.json` 的 `iface` 是這張網卡），並取得 `<PC_IP>`。

## 3. 開機順序

1. 打開展示路由器，等它完全開機（約 1 分鐘）。
2. 雲端電腦連上展示路由器的 Wi-Fi，確認取得 `<PC_IP>`（`ipconfig`）。
3. 雲端電腦開啟 Docker Desktop（腳本也會自動開啟，但先開可以節省時間）。
4. KV260 通電。約 1 至 2 分鐘後，螢幕出現 Ubuntu 桌面。KV260 不必等開機完成：下一步的腳本會等待主控台出現登入提示。

## 4. 執行腳本

在雲端電腦開一個 PowerShell 視窗：

```powershell
# 在雲端電腦的 repository 根目錄執行
powershell -ExecutionPolicy Bypass -File demo\pc\demo_up.ps1
```

腳本只會問兩件事：

1. `KV260 password for ubuntu`：輸入 KV260 的密碼（輸入時不顯示）。密碼只放在這個視窗與它開出的兩個視窗的環境變數裡，不寫入任何檔案。
2. `Type YES to allow`：KV260 的 FPGA 尚未載入時，是否由腳本載入加密電路。輸入大寫 `YES` 才會載入；其他任何回答都會讓腳本在載入之前停下。這一步依 README 第 3 節規則 5，由擁有者操作人員親自授權。

腳本依序執行下列步驟。任何一步失敗時，腳本輸出 `DEMO_UP_FAILED code=...` 並停止，後面的步驟都不會啟動。

| 步驟 | 內容 | 成功時的輸出 | 大約時間 |
|---|---|---|---|
| 0 | 檢查 Python、`console.json`、dumpcap、COM5／COM6、8765／8790 埠是否空著、雲端電腦是否在板子的網段 | 每項 `OK` | 數秒 |
| 1 | Docker 引擎（未執行時自動開啟）、雲端映像、沒有殘留的 `efhe-cloud` 容器 | `Docker engine running` | 0–4 分鐘 |
| 2 | 輸入 KV260 密碼 | `password set for this session` | — |
| 3 | KV260：等待開機 → 登入 → 校正時鐘 → 啟用展示網路 → 載入 FPGA（`V8B_R5_PL_LOADED_AFI_PROVIDER_APPLIED`、`V8B_PROXY_READY`、`V8B_BOARD_SUSTAIN_PASS`、`APPLICATION_PL_NATIVE_SELFTEST_PASS`）→ 預檢 `GATEWAY_PREFLIGHT_PASS` → 更新擁有者畫面檔案 → 啟動閘道 `GATEWAY_SERVING` → 在 KV260 螢幕全螢幕開啟表單 | `BOARD_READY` | 3–5 分鐘 |
| 4 | 開新視窗啟動證據主控台（8765，即時擷取，新的證據資料夾 `C:\EdgeFHE_evidence\<日期時間>`），等雲端伺服器就緒 | `cloud server ready` | 約 1 分鐘 |
| 5 | 開新視窗啟動展示頁（8790），經 COM6 讀取板子的公開事件 | `verification page up` | 數秒 |
| 6 | 在預設瀏覽器開啟 `http://127.0.0.1:8790/` | `DEMO_UP_READY` | — |

## 5. 完成後的狀態

| 位置 | 內容 |
|---|---|
| KV260 螢幕 | 擁有者表單（英文，四個步驟：Input、Encryption、Result、Evidence），全螢幕 |
| 雲端電腦瀏覽器 | `http://127.0.0.1:8790/`：六個分頁的驗證頁 |
| 視窗「EdgeFHE evidence console 8765」 | 證據主控台：封包擷取、雲端伺服器、能耗探針。展示期間不要關閉 |
| 視窗「EdgeFHE verification page 8790」 | 展示頁伺服器，占用 COM6。展示期間不要關閉 |

雲端伺服器就緒（步驟 4 完成）之後才可以送出第一筆表單；在那之前送出的表單會讓證據資料夾無法通過驗證（README 8.1）。

## 6. 展示中

1. 需要時開啟 Wireshark 做現場說明（README 8.2）。
2. 在 KV260 螢幕依 README 8.3 的順序送出表單：E、E、K、J、M、F。
3. 每筆表單結束後，比對 KV260 螢幕第 4 步 Evidence 的指紋，與 8790 第 6 分頁 Proof 的指紋。

## 7. 結束

1. **封存證據**：在 8790 第 6 分頁按「Seal」，再按「Verify」（README 第 9 節）。封存會停止封包擷取、雲端伺服器與探針。
2. **關閉兩個視窗**：在「EdgeFHE verification page 8790」與「EdgeFHE evidence console 8765」視窗按 Ctrl+C，再關閉視窗。
3. **KV260**：需要板端公開紀錄或揭露檔時，先依 README 第 9 節取回。之後依 README 第 12 節停止閘道、卸載 FPGA，最後 `sudo poweroff` 再斷電。

8790 停止後，KV260 主控台的前景仍是 `journalctl -f`。下次執行腳本時加上 `-BreakJournal`，腳本會送一次 Ctrl+C 結束它（只影響這個日誌程式；加密程式由閘道在背景執行，不在主控台前景）：

```powershell
powershell -ExecutionPolicy Bypass -File demo\pc\demo_up.ps1 -BreakJournal
```

## 8. 只想看畫面（不需要 KV260）

不接板子、只看驗證頁時，用上一次錄好的場次以重播模式啟動，不擷取封包、不占用 COM6：

```powershell
python -B demo\console\evidence_console.py --replay C:\EdgeFHE_evidence\20261129_201711 --config C:\EdgeFHE_demo\console.json
python -B demo\flow\flow_server.py --owner ''      # 另開一個視窗
```

接著開啟 `http://127.0.0.1:8790/`（錄好的資料），或 `http://127.0.0.1:8790/?demo=1`（資料流向動畫改用模擬資料）。

## 9. 常見停止原因

| 輸出 | 原因 | 處理 |
|---|---|---|
| `PORT_BUSY` | 8765 或 8790 已被先前的視窗占用 | 關閉舊的證據主控台或展示頁視窗 |
| `PC_NETWORK` | 雲端電腦沒有連到展示路由器 | Wi-Fi 改連展示路由器，確認取得 `<PC_IP>` |
| `IFACE` / `IFACE_DOWN` | `console.json` 指定的網卡不存在或未連線 | 開啟 Wi-Fi，或修正 `iface`（`dumpcap -D`） |
| `DOCKER` / `IMAGE` | Docker 未啟動，或雲端映像不存在 | 開啟 Docker Desktop；依 README 6.3.2 建置映像 |
| `OLD_CONTAINER` | 上一次的 `efhe-cloud` 容器還在 | `docker stop efhe-cloud; docker rm efhe-cloud` |
| `BOARD_STOP code=BOOT_TIMEOUT` | 5 分鐘內主控台沒有出現提示 | 確認 KV260 已通電、micro-USB 已接；若上次 8790 留下 `journalctl -f`，加上 `-BreakJournal` |
| `BOARD_STOP code=CLIENT_RUNNING` | 板上有加密程式正在執行 | 等它結束後再執行；腳本從不中斷加密程式 |
| `BOARD_STOP code=NETWORK` | 板子連不到雲端電腦（`no carrier` 表示網路線沒接） | 網路線接到路由器的 LAN 埠；確認雲端電腦在同一個路由器上 |
| `BOARD_STOP code=PL_NOT_LOADED` | FPGA 未載入，且步驟 3 沒有輸入 `YES` | 重新執行，在詢問時輸入 `YES` |
| `BOARD_STOP code=PREFLIGHT` | 預檢有項目未通過（輸出列出 `PREFLIGHT_FAIL` 的項目） | 依 README 7.9 修正該項目 |
| `PC_IP` | 板子設定的雲端位址與雲端電腦的位址不同 | 路由器的 DHCP 保留位址，或 `gateway.json` 的 `host`（README 7.6） |
| `KIOSK_SKIPPED reason=NO_DESKTOP_X_SESSION` | KV260 螢幕沒有畫面 | 改用主動式 DP 轉 HDMI 轉接器或 DP 線（第 2 節第 5 點），再重新執行 |
| `CONSOLE` | 雲端伺服器沒有就緒 | 看「EdgeFHE evidence console 8765」視窗的錯誤訊息 |

## 10. 只重做其中一部分

- 只重做 KV260（例如換好螢幕轉接器之後）：先關閉 8790 視窗以釋放 COM6，再於設定好 `KV_PW` 的視窗執行 `python -B demo\pc\board_bringup.py --load-pl`。
- 板子已經準備好、只啟動雲端：`powershell -ExecutionPolicy Bypass -File demo\pc\demo_up.ps1 -SkipBoard`。
- 擁有者畫面不在 KV260 上（例如改用擁有者筆電，README 7.11）：加上 `-NoBoardJournal`，8790 不讀取 COM6。

## 11. 授權紀錄

README 第 3 節規則 5 規定 FPGA 的載入由擁有者操作人員親自執行，改由自動化執行時應記錄授權範圍。本腳本的範圍是 README 第 7.8 節的四行指令（載入電路、`insmod`、持續加密檢查、自我測試）與第 7.9 節的預檢；每次執行都由操作人員在步驟 3 輸入 `YES` 授權。2026-12-01 由擁有者操作人員授權使用。
