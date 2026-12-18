# AGENTS.md：給接手的人與 AI 代理

本檔是協作規則。專題現況與可引用的數字在 [docs/STATUS.md](docs/STATUS.md)，研究方向在 [docs/RESEARCH_PLAN.md](docs/RESEARCH_PLAN.md)，資料夾地圖在 [README.md](README.md) 第 2 節。三者衝突時，數字以 STATUS 為準，方向以 RESEARCH_PLAN 為準。

## 1. 先讀什麼

1. [docs/STATUS.md](docs/STATUS.md)：現況、實測數字、「可以說／不可以說」、勘誤、決定紀錄、待辦。
2. [docs/RESEARCH_PLAN.md](docs/RESEARCH_PLAN.md)：核心主訴、範圍與威脅模型、成本模型、實驗 E0–E4 與推翻條件、工作計畫 P1–P4。
3. [README.md](README.md) 第 2 節：哪些目錄是現行（V8b）、哪些是舊版（V3–V5）。舊版目錄只供重現，不再開發。
4. 量測或引用數字前，先讀 [docs/MEASUREMENT.md](docs/MEASUREMENT.md)；引用文獻時查 [docs/REFERENCES.md](docs/REFERENCES.md)。

## 2. 方向不可自行改

核心主訴（2026-12-18 定案）：在商用邊緣 SoC（KV260）上，以外接探針分場次實測硬體加速 client 端 CKKS 的整板成本，與同板最強軟體比較，回答工作負載速率多高時 PL 卸載划算、決定這個速率的是什麼，並畫成「速率 × 鏈路」的成本地圖。主要貢獻是量測本身；應用只是地圖上的點。

- 不要把方向改回「最快的加密器」、「影像加速」或單一應用情境。文獻已有人做，理由見 RESEARCH_PLAN。
- 每個比較只改一個變數。只計加密的倍數，分母用同板、同參數下調校過的最強軟體（OpenFHE `WITH_NATIVEOPT` 與 SEAL 中較強者），不用 OpenFHE 預設建置；驗證過的能耗損益平衡速率與端到端只用 OpenFHE `WITH_NATIVEOPT`（STATUS 3.4、RESEARCH_PLAN 第 6 節）。
- 要改方向，先改 RESEARCH_PLAN，並在 STATUS 的決定紀錄寫一行（日期、決定、理由）。

## 3. 文件規則：只有一份方向、一份現況

- 不新增日期筆記（`docs/notes/2026-xx-xx_*.md`），也不把每一版簡報放進 repository。新的發現依性質寫進既有文件：
  - 數字、勘誤、決定、待辦寫進 STATUS；
  - 方向、實驗、推翻條件寫進 RESEARCH_PLAN；
  - 文獻寫進 REFERENCES；
  - 量測規則寫進 MEASUREMENT。
- 2026-12-18 以前的會議筆記與簡報已併入上述文件，原檔留在 git 歷史中。
- 簡報與海報的原始檔不進 repository；正式交付物例外，例如 `docs/reports/Proposal_01.pdf` 與 `docs/poster/`。
- 數字一律從 STATUS 第 2 節引用，並附條件。不要在其他文件重抄一份可能過時的數字表。

## 4. 數字與用語（完整規則見 STATUS 第 3 節）

- 對 OpenFHE 只說「約 9.4–9.5 倍」，並註明三件事：相對 OpenFHE 1.5.1 預設建置、4 執行緒；只計加密；飽和吞吐。不要引用 9.54 或它的信賴區間，也不要和 V8b rev4 的 9–11 倍混用。
- 安全措辭一律寫「128 位元等級的參數」。lattice-estimator 執行之前，不寫「128-bit security」。
- 不說「一個密文裝 512 筆表單」、「雲端完全看不到」、「最快」、「第一個在 Zynq 上」、「沒有人量過能耗」。
- 整板 mJ 不得和晶片核心 µJ 排名比較，必須寫明量測邊界。
- 團隊文件用「我們」，不寫個人姓名、帳號、密碼、IP、本機路徑或私人連結。

## 5. 不能動的東西

| 不能動 | 原因 | 真的要動時 |
|---|---|---|
| `v8b_rev5/` 的任何檔案（含 `.md`） | `v8b_rev5/SHA256SUMS` 由 `v8b_rev5/tools/verify_repo.py` 逐檔核對，展示的離線檢查閘門要求 `REPO_VERIFY_PASS 281 []`；它的雜湊又是 `demo/model/EXPECTED.json` 的 base_sums 與板上 staged_tree_id 的來源 | 由統籌決定「解凍一次」：`v8b_rev5/tools/update_sums.py` → 更新 EXPECTED.json → 重建映像與板上疊加樹。錯誤只記在 STATUS 勘誤 |
| `v8b_rev5/` 內的相依套件 | 2026-12-07 的 dependabot 升版曾讓上述閘門失敗。`.github/dependabot.yml` 已忽略該資料夾 | 若仍出現該資料夾的 dependabot PR，直接關閉 |
| PROVENANCE 鎖定的舊版檔案：`hardware/`、`firmware/`、`software/{ckks,reference,board_tests,driver,kv260}`、`validation/vectors/`、`evidence/` | `tools/update_manifest.py` 會拒絕，`tools/verify_repository.py` 會失敗 | 不動 |
| `software/native_ckks/`、`validation/openfhe_client/baseline.cpp` | `release/NATIVE_CANDIDATE.json` 與 `release/native_v4/*.json` 釘住 SHA | 不動 |
| `software/native_v5/` 的非 `.md` 檔、`tools/v5_sources.py`、`tools/run_v5_checks.py` | V5 收據 | 在 Linux／WSL 重跑 `tools/run_v5_checks.py --receipt …` |
| `demo/README.md` 的節號 | 程式與測試引用節號，例如 `demo/console/tests/test_console_replay.py` 斷言輸出含 "6.3.1" | 只增不改：新內容加在節尾或新節 |
| `data/README.md`、`energy_probe/kv260/kv_console.py` 的位置 | 展示程式寫死路徑或直接 import | 不搬 |
| `training/outputs/*.json` | 展示 model_id 的來源 | 重訓＝新 model_id，必須重做 `demo/model/` 與疊加樹 |
| `results/`、`energy_probe/data/` 的證據檔 | 證據不手改 | 更正寫進 STATUS 勘誤 |
| 提交 `a83fab4` | `.gitleaksignore` 的三個指紋依賴它 | 不可 squash 或改寫歷史 |

## 6. 改檔後的檢查（依序）

```bash
git status --short                      # 先處理未追蹤檔：要提交的就 git add，不要的移到 local/
python -B tools/update_manifest.py      # 更新 release/SHA256SUMS（會雜湊所有未被略過的檔案，含未追蹤檔）
python -B tools/verify_repository.py    # → REPOSITORY_MANIFEST_AND_DOCUMENTS_PASS（含文件內連結）
python -B demo/tests/test_hygiene.py    # → HYGIENE_PASS（不得有真實 IP、本機路徑、CR 換行、> 2 MiB 檔案）
python -B v8b_rev5/tools/verify_repo.py # → REPO_VERIFY_PASS 281 []
```

- CI（`.github/workflows/ci.yml`）只跑 `verify_repository`、V3–V5 的 CTest、dashboard 建置與 gitleaks。demo 測試與 `v8b_rev5` 檢查要自己跑。
- dependabot 的 PR 必須在 PR 內執行 `update_manifest.py` 並提交 `release/SHA256SUMS`，CI 才會通過（`v8b_rev5/` 的 PR 一律關閉）。
- V8b 前端沒有 `eslint.config`，所以 `npm run lint` 一定失敗，這是已知狀況。

## 7. 不提交

- `local/`、`build/`、`.claude/`、`.pytest_cache/`。前四項已在 `.gitignore`，`tools/inventory.py` 也會略過。
- 第三方論文全文、渲染出來的暫存 PDF 或截圖、私鑰、token、封包擷取檔、TLS 金鑰紀錄。
- 文字檔只用 LF 換行，單檔不超過 2 MiB（`demo/tests/test_hygiene.py` 只檢查 `demo/`，其他資料夾要自己注意）。

## 8. 簡報與對外文字

- 不寫版本比較，例如「這一版／前兩版」；每次報告只放新內容。
- 主詞明確、用語正式：用「階段驗收」不用「關卡」，寫期間不寫週次。
- 多人同時編輯時，每次編輯前先重讀，只做針對性修改。
- 外行用語對照見 STATUS 的詞彙表。
