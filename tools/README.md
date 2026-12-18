# tools/：完整性工具與 V3–V5 工具

| 分組 | 檔案 | 用途 |
|---|---|---|
| 完整性工具（現行） | `inventory.py`、`update_manifest.py`、`verify_repository.py`、`offline_check.py`、`check_environment.py`、`require_pass.py`；資料：`prepare_datasets.py` | 全 repository 的清單 `release/SHA256SUMS` 與檢查（CI 執行），改任何檔案後都要跑，順序見 [AGENTS.md](../AGENTS.md) 第 6 節；`prepare_datasets.py` 重建 `data/` 的 CDC 資料 |
| V3–V5 工具 | `build_hls.py`、`build_vivado.py`、`unpack_ip.py`、`build_driver.py`、`inspect_prebuilt.py`、`run_native_cpu_acceptance.py`、`run_comparison.py`、`compare_results.py`、`trace_dma_call.py`、`pack_for_board.py`、`run_v5_checks.py`、`v5_sources.py`、`kv260/` | V1 FPGA 與 V3 驅動建置、V4 驗收、V5 的 A/B 量測與上板；只供重現。`run_v5_checks.py`、`v5_sources.py` 由 V5 收據鎖住 |

V8b 的工具不在這裡：凍結樹的檢查是 `v8b_rev5/tools/verify_repo.py`，量測工具在 `energy_probe/kv260/`，展示的上板工具在 `demo/pc/`。逐支說明見 [docs/DEVELOPMENT.md](../docs/DEVELOPMENT.md) 第 5 節，現況見 [docs/STATUS.md](../docs/STATUS.md)。
