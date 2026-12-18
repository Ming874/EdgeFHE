# 來源與授權

此包整理既有EdgeFHE來源，root LICENSE逐byte沿用既有GitHub工作副本的Apache-2.0文字；不更改既有版權歸屬。

- `software/driver/edgefhe_rns3_n4096_dma_proxy.c`保留`SPDX-License-Identifier: GPL-2.0`與MODULE_LICENSE，root Apache標示不覆蓋它。
- HLS source為既有EdgeFHE算術；generated IP ZIP保留封裝內AMD/HLS生成標示，其使用依相應工具與IP條款。未複製Vivado通用IP安裝目錄或第三方node_modules。
- `validation/vectors/export_vectors.cpp`需要外部OpenFHE（固定revision見openfhe_revision.txt）；OpenFHE原庫及其依賴依各自license，沒有把其庫重新授權為Apache。
- `release/PROVENANCE.json`逐檔記錄exact-copy或path-only adapter及原始SHA；portable wrappers/doc/tools為本次新增。
- 不含私鑰／token／個人部署設定、原始286MB長測TSV、未使用的N32768/V2與歷史全功能V1工程。原始提案PDF已收錄於`docs/reports/Proposal_01.pdf`（SHA-256記在`release/PROPOSAL_ALIGNMENT_VALIDATION.json`）。

新增 `software/native_ckks/` 與測試／工具沿用本專案授權；`software/driver_candidate_v4/` 保留 GPL-2.0 標示。預編譯 V3 module 的對應 GPL source 位於 `software/driver/`；只收錄原接受的特定 kernel binary。`validation/openfhe_client/` 是使用外部 OpenFHE 的新比較程式，OpenFHE 本體與相依庫未收錄。

## V8b 與 2026-11 之後新增的部分

- `v8b_rev5/` 有自己的 [NOTICE](v8b_rev5/NOTICE) 與 [licenses/](v8b_rev5/licenses/)（OpenFHE BSD-2-Clause、OpenSSL Apache-2.0，以及資料集來源）；該資料夾凍結，不在此改寫。
- `energy_probe/firmware/` 使用 Arduino 函式庫（Adafruit INA228、GFX、ILI9341），`energy_probe/openfhe_bench/` 使用外部 OpenFHE；兩者依各自授權另行安裝，未收錄於本 repository。
- `dashboard/` 與 `v8b_rev5/software/frontend/` 的 npm 相依套件依各自授權，`node_modules/` 不進 repository。
- `demo/evidence/efhe.lua` 是本專題自寫的 Wireshark Lua 解析器；Wireshark 本體依其 GPL 授權，未收錄。
