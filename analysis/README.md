# analysis/：研究用的模型與候選設計

本資料夾放支撐 [docs/RESEARCH_PLAN.md](../docs/RESEARCH_PLAN.md) 的研究程式與模型。它們沒有併入系統，展示與量測都不依賴它們；可引用的數字一律以 [docs/STATUS.md](../docs/STATUS.md) 為準。

| 子資料夾 | 內容 | 注意 |
|---|---|---|
| [partition_model_v0.1/](partition_model_v0.1/PARTITION_MODEL.md) | V5 時期（2026-10-14 量測校準）的軟硬體切分模型：可執行的方法證據（任務圖、HEFT 式排程、Stone min-cut、break-even）。V8b 的切分實測在 `energy_probe/kv260/partition/` | 數字全部過時，只引用方法。重跑時一律明示 `--repo <repository 根目錄> --out <暫存資料夾>`：讀不到輸入時程式會改用內建數字而不報錯，預設的 `--out` 會覆寫本資料夾的 `PARTITION_MODEL.md` |
| [v8b_rev6_candidates/](v8b_rev6_candidates/README.md) | V8b rev6 的候選改動與 rev5 的位元精確比對（`rev6_bitexact_test.cpp`），以及安全估計腳本 `security_estimate/`（lattice-estimator，在 SageMath 容器內執行；研究計畫的實驗 E0） | 候選只通過 C++ 比對，尚未合成；安全估計尚未執行，執行前不寫精確的安全位元數 |
