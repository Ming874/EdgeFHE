# 功能profile、安全與資料邊界

> **適用範圍**：本頁正文只適用 V3–V4 的功能 profile（稀疏取樣、沒有安全位元數）。V8b rev5 與期末展示的安全邊界見文末「[V8b 與期末展示](#v8b-與期末展示--v8b-and-the-final-demo)」，現況與勘誤見 [docs/STATUS.md](docs/STATUS.md)。

這是II1 N4096/V3功能研究snapshot；沒有完成具體安全估算、side-channel或惡意evaluator驗收。N/Q上限sanity check不能當security proof。

`software/ckks/profile.py`使用s/u fixed weight64、error fixed weight16。正常board caller使用OS `secrets.SystemRandom`；`local_reference.py`的deterministic seed只供host QA，不能拿去部署。輸入scale2^24，affine輸出2^48；目前沒有general rescale/key-switch/rotation/relinearization/bootstrapping。

六例public fixture的features也在PC端，ready會回傳CASES。線上packet只載密文，不等於服務端不知道公開輸入。任意私密資料的版本必須分離input/oracle與public model、避免ID映射features，並重驗schema、metadata、logs與祕密權限。原始實驗報告中的解密輸出是公開QA資料，不應照搬到私密部署。

TLS server certificate pin＋Bearer token不是mTLS。此倉庫不含現用token、join_config、server private key或專屬certificate。要重現network transport，操作者需在受控local目錄產生新憑證／config並完成新身份驗收；本包沒有替既有私密部署做更新。FHE保護計算內容，不能單獨保證evaluator結果正確或隱藏長度／時間／case metadata。

driver目前接受的是nominal、指定reject、長測與同process正常排隊。reset/timeout/quiescence/late callback/remove尚待；已有host lifecycle模型顯示在DMA未真正停止的假設下wipe/free可能不安全。遇故障停止新交易，保存證據，不自動重試／reload／reboot。勿把模型或SHA一致當作物理停止證明。

沒有在此新增公開通報email。請使用團隊既有受信任的聯絡方式處理credential或安全議題，勿把key/token貼進public issue。

## V4 候選的新增邊界 / Native candidate boundary

上方敘述限凍結 V3。V4 在 `software/native_ckks/` 提供真正 client-certificate mTLS、可設定 port、任意 client-side stdin／CSV、無 fixtures 的 public model server、新 scale29 profile。本機測試通過，仍未接受 ARM／PL／實體兩機，也沒有安全 bits、CCA、constant-time 或完整結果完整性證明。完整威脅模型見 [V4 文件的威脅模型一節](docs/NATIVE_V4.md)。Replay ledger只在記憶體，service restart會清空；不是跨重啟防重放。故障 driver draft 不可部署；provider false-success與正在卸載時的owner lifetime仍未解決。

## V8b 與期末展示 / V8b and the final demo

上方各節不適用 V8b。V8b 使用稠密取樣（三元私鑰、σ = 4.5 的高斯雜訊），整段公鑰加密在 PL 執行。

- 安全政策與已知範圍：[v8b_rev5/SECURITY.md](v8b_rev5/SECURITY.md)；安全評估：`v8b_rev5/docs/security/`。該資料夾凍結，其中的錯誤只記在 [docs/STATUS.md](docs/STATUS.md) 第 4.2 節（例如 PL 的高斯誤差界是 |e| ≤ 42，不是 ±55）。
- 參數措辭一律寫「128 位元等級的參數」，不寫精確的安全位元數：`v8b_rev5/` 文件中的 128.77 無法重現，可重現的 lattice-estimator 腳本（`analysis/v8b_rev6_candidates/security_estimate/`）尚未執行。
- 期末展示的信任邊界與操作規則見 [demo/README.md](demo/README.md) 第 1、3 節；私鑰與 TLS 金鑰紀錄的銷毀見同檔第 12 節。
