# docs 索引 / Documentation index

2026-12-18 起，`docs/` 只保留一份方向文件與一份現況文件，加上量測規則、文獻與技術文件。日期筆記與每一版簡報不再放進 repository：新的發現寫進 STATUS 或 RESEARCH_PLAN（規則見 [AGENTS.md](../AGENTS.md) 第 3 節），舊筆記與舊簡報的有效內容已併入下列文件，原檔留在 git 歷史中。

## 現行文件

| 文件 | 內容 |
|---|---|
| [STATUS.md](STATUS.md) | 現況、實測數字與證據、可說／不可說、勘誤、決策紀錄、板子狀態、待辦、詞彙表（數字的唯一正本） |
| [RESEARCH_PLAN.md](RESEARCH_PLAN.md) | 核心主訴、適用範圍與威脅模型、缺口、成本模型、實驗與推翻條件、工作計畫（方向的唯一正本） |
| [MEASUREMENT.md](MEASUREMENT.md) | 量測與引用規則：場次、公平比較、三層報告、已知風險、板子與展示隔離 |
| [REFERENCES.md](REFERENCES.md) | 參考文獻，依與主訴的關係分組（R1–R7），標明是否讀過全文 |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 第一部：V8b rev5（現行）；第二部：V3–V5（歷史設計） |
| [DEVELOPMENT.md](DEVELOPMENT.md) | 建置、CTest、完整性流程、工具一覽（建置部分為 V3–V5） |

## 舊版技術文件（V3–V5，只供重現與比較）

| 文件 | 內容 |
|---|---|
| [BOARD_GUIDE.md](BOARD_GUIDE.md) | V3–V5 的 KV260 操作員程序；現行展示的架設見 [demo/BRINGUP.md](../demo/BRINGUP.md) |
| [COMPARISON.md](COMPARISON.md) | V5 組 A（CPU）vs 組 B（FPGA）對照研究 |
| [NATIVE_V4.md](NATIVE_V4.md) | V4 製作與驗收、實驗數據、威脅模型 |
| [VALIDATION.md](VALIDATION.md) | V3–V5 的證據分層與驗收狀態 |

## 正式交付物

| 檔案 | 內容 |
|---|---|
| [reports/Proposal_01.pdf](reports/Proposal_01.pdf) | 原始提案（雜湊記在 `release/PROPOSAL_ALIGNMENT_VALIDATION.json`） |
| [poster/](poster/EdgeFHE_poster_A0.html) | A0 海報（HTML 原始檔、PDF、預覽圖） |
| [V8b 與 OpenFHE 能耗比較報告](../energy_probe/data/v8b_vs_openfhe_10x_20261123_185907/report.pdf) | 2026-11-23 的加密能耗比較；由 `energy_probe/kv260/make_report.py` 產生，與資料放在一起。報告內的「9.54 倍」與單一場次的 95% 信賴區間不再引用，對外一律寫「約 9.4–9.5 倍」（[STATUS.md](STATUS.md) 4.3） |

研究用的腳本與模型（切分模型 v0.1、rev6 候選、參數安全估算）在 [analysis/](../analysis/README.md)；展示講稿的原始檔在 [demo/script/](../demo/script/EdgeFHE_demo_script.html)。
