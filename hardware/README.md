# hardware/：V1 FPGA 設計（V3 時期，舊版）

本資料夾是 V3 時期的 V1 FPGA：HLS 的 RNS3 N4096 NTT 核心（`hls/rns3_n4096/`）、匯出的 IP（`ip/`）與 Vivado 腳本（`vivado/`）。這一代的 PL 只做 NTT。

**現行的 V8b 硬體不在這裡**：PL 執行整段 CKKS 公鑰加密的 HLS 設計、系統與實作報告在 [v8b_rev5/hardware/](../v8b_rev5/README.md)，現況見 [docs/STATUS.md](../docs/STATUS.md)。

本資料夾的原始碼與 IP 由 `release/PROVENANCE.json` 鎖定，不可修改（[AGENTS.md](../AGENTS.md) 第 5 節）；建置方法見 [docs/DEVELOPMENT.md](../docs/DEVELOPMENT.md) 第 3 節。
