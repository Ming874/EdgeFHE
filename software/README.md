# software/：V3–V5 的軟體（舊版）

本資料夾是 V8b 之前（2026-10）的軟體，只供重現與比較，不再開發。現行 V8b 的驅動、client 與模型庫在 [v8b_rev5/software/](../v8b_rev5/README.md)，期末展示在 [demo/](../demo/README.md)，現況見 [docs/STATUS.md](../docs/STATUS.md)。

| 子資料夾 | 世代 | 內容 | 可否修改（原因見 [AGENTS.md](../AGENTS.md) 第 5 節） |
|---|---|---|---|
| `ckks/` | V3 | Python 功能流程、`backend.cpp`、TLS 示範 | 程式由 `release/PROVENANCE.json` 鎖定 |
| `reference/` | V3 | C++ 精確 NTT 參考 | 同上 |
| `board_tests/` | V3 | 板上 soak、併發、usercopy 測試 | 同上 |
| `driver/` | V3 | 已接受的 DMA 驅動（GPL-2.0） | 同上 |
| `kv260/` | V3 | FDT 與載入紀錄檢查 | 同上 |
| `driver_candidate_v4/` | V4 草稿 | 驅動故障生命週期草稿，不可部署 | 沒有雜湊鎖，但不再開發 |
| `native_ckks/` | V4 | C++17 原生 CKKS client、C ABI、mTLS 服務 | 原始檔由 `release/NATIVE_CANDIDATE.json` 釘住 |
| `native_v5/` | V5 | 模組化後端、A/B 量測平台（組 A 純 CPU、組 B CPU＋FPGA） | 非 `.md` 檔由 V5 收據鎖住，改了要重跑 `tools/run_v5_checks.py` |
