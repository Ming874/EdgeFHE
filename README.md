# EdgeFHE：邊緣端 client CKKS 加密的實測成本 / Measured cost of client-side CKKS at the edge

EdgeFHE 在一塊 AMD Kria KV260（`xck26-sfvc784-2LV-c`）上實作 CKKS 同態加密的 client 端，資料擁有者的資料在板上加密後才送出。

- **現行系統：V8b rev5，[`v8b_rev5/`](v8b_rev5/README.md)。**
  - PL 以 200 MHz 完成整段公鑰加密：ChaCha20 DRBG、取樣、NTT、與公鑰相乘、組裝密文。
  - ARM 只負責正規化、編碼（FFT）、解碼與網路。
  - 參數是 N = 4096、3 個約 30-bit 質數。
- **雲端只拿到密文。** 它以公開權重計算仿射模型，再送回加密結果；解密與判斷都在資料擁有者這一端。

這是研究原型，不是可部署的安全產品。

**研究主訴（2026-12-18 定案）**：我們以外接探針分場次量測硬體加速 client 端 CKKS 的整板成本，並與同板、同參數下調校過的最強軟體比較。

- 要回答的問題：工作負載速率多高時，PL 卸載在整板能耗與 CPU 核心上划算，以及決定這個速率的是什麼（現有資料顯示，配置之間的待機差是主因，來源待查，數字見 docs/STATUS.md）。
- 結果畫成「速率 × 鏈路」的成本地圖：PL 與調校過的軟體的整板能耗與核心佔用，每條線在容量上限處截止。
- 我們以逐段實測擬合一個線性資源模型，再用未參與擬合的速率點驗證。

詳見 [docs/RESEARCH_PLAN.md](docs/RESEARCH_PLAN.md)。

**English:** EdgeFHE runs the client side of RNS-CKKS public-key encryption on an AMD Kria KV260. The current design, V8b rev5, places the whole encryption in programmable logic and leaves encoding and networking to the ARM cores; the cloud only ever sees ciphertexts. The research goal is an externally metered, whole-board measurement of hardware-accelerated client-side CKKS encryption against the strongest tuned software on the same board: at what workload rate offloading pays off in energy and CPU cores, what sets that rate, and a rate × link cost map from a linear model validated on held-out rate points.

**使用前先記住四件事 / Ground rules**

1. **數字與用語一律依 [docs/STATUS.md](docs/STATUS.md) 第 2–3 節。**
   - 對 OpenFHE 只說「約 9.4–9.5 倍」，並註明：相對 OpenFHE 1.5.1 預設建置、4 執行緒；只計加密；飽和吞吐。
   - 安全措辭寫「128 位元等級的參數」。
   - 不宣稱零洩漏、最快或「第一個」。
2. **`v8b_rev5/` 凍結，任何檔案（含 `.md`）都不改。** 它的錯誤記在 STATUS 的勘誤；理由見 [AGENTS.md](AGENTS.md) 第 5 節。
3. **分清「板上實測」、「只在主機」與「推導」。** 主機上的「FPGA」數字來自模擬裝置，是 CPU 時間。
4. **板上動作只由板端操作人員執行**：載入 FPGA、`insmod`、開啟裝置、DMA。失敗就停，保留紀錄，不自動重試。

## 1. 現況 / Current status

完整現況、數字與證據路徑見 [docs/STATUS.md](docs/STATUS.md)；這裡不重抄數字。

| 項目 | 狀態 |
|---|---|
| V8b rev5 硬體與軟體 | 已在板上運作；凍結於 `v8b_rev5/` |
| 整板能耗量測 | ESP32-S3＋INA228 外接探針（12 V 輸入）；2026-11-23 完成 V8b 對 OpenFHE、軟硬體切分兩組量測 |
| 期末展示 | KV260 閘道、擁有者畫面、展示頁、TLS 封包證據；架設流程見 [demo/BRINGUP.md](demo/BRINGUP.md) |
| 研究主訴 | 已定案（整板實測的成本地圖與能耗損益平衡速率）；下一步是查清待機差並把比較基準換成同板最強軟體，見 RESEARCH_PLAN 的工作計畫 |

## 2. 資料夾地圖 / Folder map

標記：**現行**＝目前的系統與展示；**凍結**＝位元組被雜湊鎖定，不可修改；**舊**＝V3–V5，只供重現與比較，不再開發；**證據**＝實測紀錄，不手改。

```text
Grad/                         repository 根目錄
├── README.md  AGENTS.md      入口（給人）／協作與代理規則（先讀 AGENTS.md 的「不能動的東西」）
├── docs/                     [現行] STATUS.md（現況、可引用數字、不可說、勘誤）、RESEARCH_PLAN.md、
│                                    MEASUREMENT.md、REFERENCES.md；其餘技術文件多為 V3–V5（檔頭有標）
├── analysis/                 [現行] 研究用腳本與模型：切分模型 v0.1、rev6 候選與參數安全估算
│
│  ── 現行系統：V8b rev5（2026-11 起）──
├── v8b_rev5/                 [現行・凍結] V8b 硬體（整段 CKKS 公鑰加密在 PL）、驅動、client、模型庫
├── demo/                     [現行] 期末展示：KV260 閘道、擁有者畫面、8790 展示頁、封包證據、講稿（script/）
├── energy_probe/             [現行] 整板能耗探針；V8b vs OpenFHE 與軟硬體切分的量測工具；實測資料在 data/
├── data/                     [現行・通用] CDC 糖尿病資料的 manifest；原始檔不進 git，用 tools/prepare_datasets.py 重建
├── training/                 [現行・通用] 4 特徵邏輯斯迴歸；outputs/ 是展示模型 model_id 的來源
│
│  ── 舊版：V3–V5（2026-10）。CI、CMake 或雜湊收據仍依賴，不可刪、不可搬 ──
├── hardware/  firmware/      [舊・凍結] V1 FPGA（PL 只做 NTT）的 HLS、bitstream、V3 驅動 .ko
├── software/                 [舊] V3 流程與驅動（凍結）、V4 原生 CKKS（雜湊釘住）、V5 後端與 A/B 對照
├── validation/               [舊・凍結] OpenFHE 公開向量（V3）與 x86 OpenFHE 對照程式（V4）
├── evidence/  release/       [舊・凍結] V3–V5 驗收紀錄與收據。例外：release/SHA256SUMS 是全 repo 清單，由工具產生
├── results/                  [舊・證據] 2026-10-14 V5 首次上板紀錄
├── dashboard/                [舊] V5 時期的 Next.js 本機頁（CI 仍建置；展示不用它）
├── tools/                    [通用＋舊] 完整性工具（update_manifest、verify_repository 等，現行）＋ V3–V5 建置與上板工具
└── CMakeLists.txt            [舊] V3–V5 的 9 個 CPU-only CTest（CI 執行）
```

- **看起來重複，但不能刪：**
  - `software/` 下 `reference`、`ckks`、`board_tests` 各有一份相同的 `paired_public_vectors.cpp`，各被同目錄的凍結程式 `#include`。
  - 兩個驅動目錄的 `Makefile` 相同，這是核心模組建置的要求。
- **不進 git：**
  - CDC 原始檔與切分（`data/*/raw/`、`data/*/splits/`）；
  - `build/`、`local/`、`.claude/`、`node_modules/`；
  - 私鑰、token、封包擷取檔，以及第三方論文全文。

  Ubuntu image、kernel headers、AMD 工具與 OpenFHE 本體都不在 repository 內。

## 3. 版本 / Versions

| 版本 | 內容 | 驗證到哪裡 | 能否修改 |
|---|---|---|---|
| **V8b rev5（現行）** | 整段 CKKS 公鑰加密在 PL（200 MHz）、公鑰快取、一次呼叫最多 8 個密文；ABI 8 驅動、原生 C++ mTLS 雲端 | 板上：能耗量測、軟硬體切分、展示 | **不可**：`v8b_rev5/SHA256SUMS` 由 `v8b_rev5/tools/verify_repo.py` 逐檔核對 |
| V5 後端與對照平台 | 組 A（CPU）／組 B（FPGA）後端、雙緩衝 DMA、量測工具、C ABI | 主機全套檢查；板上：一致性與 A/B 量測（2026-10-14） | 可改，但已不再開發；改完重跑 `tools/run_v5_checks.py` 更新收據 |
| V4 原生候選 | C++17 CKKS client（scale 2^29）、mTLS 協定、OpenFHE 對照 | 只在主機 | **不可直接改**：雜湊被 [NATIVE_CANDIDATE](release/NATIVE_CANDIDATE.json) 與 `release/native_v4/` 釘住 |
| V3 凍結基線 | HLS NTT 核心、DMA 驅動、韌體、Python 流程 | 板上：實板＋兩機、6 小時 soak | **不可**：101 個檔案由 [PROVENANCE](release/PROVENANCE.json) 鎖定 |

**從 V5 到 V8 的原因**：V5 的 PL 只做多項式乘法（NTT），2026-10-14 在板上同場量測時，4 核 CPU 反而比 FPGA 路徑快。單批 60.5 對 93.0 ms，因為每次 FPGA 呼叫的大部分時間花在驅動與資料搬移。V8 因此把整段加密移進 PL。V3–V5 的設計與量測細節見 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) 第二部、[docs/COMPARISON.md](docs/COMPARISON.md) 與 [results/README.md](results/README.md)。

## 4. 從哪裡開始 / Where to start

| 你要做的事 | 先讀 | 接著 |
|---|---|---|
| 第一次接觸本專題（人或代理） | [docs/STATUS.md](docs/STATUS.md)、[AGENTS.md](AGENTS.md) | [v8b_rev5/README.md](v8b_rev5/README.md)（硬體；與 STATUS 勘誤衝突時以 STATUS 為準）→ [demo/README.md](demo/README.md) 第 1 節（信任邊界） |
| 了解研究方向、規劃實驗 | [docs/RESEARCH_PLAN.md](docs/RESEARCH_PLAN.md) | [docs/REFERENCES.md](docs/REFERENCES.md)、[docs/MEASUREMENT.md](docs/MEASUREMENT.md) |
| 架設或執行展示 | [demo/BRINGUP.md](demo/BRINGUP.md) | [demo/README.md](demo/README.md) 第 6–9 節；疑難排解第 14 節 |
| 量測或引用數字 | [docs/STATUS.md](docs/STATUS.md) 第 2 節 | [docs/MEASUREMENT.md](docs/MEASUREMENT.md) → [energy_probe/kv260/README.md](energy_probe/kv260/README.md)、[energy_probe/kv260/partition/README.md](energy_probe/kv260/partition/README.md) |
| 寫報告、簡報、海報 | [docs/STATUS.md](docs/STATUS.md) 第 3–4 節（可說／不可說、勘誤） | [docs/REFERENCES.md](docs/REFERENCES.md)、[docs/RESEARCH_PLAN.md](docs/RESEARCH_PLAN.md) |
| 改任何檔案之後 | [AGENTS.md](AGENTS.md) 第 6 節 | 本頁第 6 節的指令 |
| 重現 V3–V5 的結果 | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) 第二部、[docs/BOARD_GUIDE.md](docs/BOARD_GUIDE.md) | [software/native_v5/README.md](software/native_v5/README.md)、[results/README.md](results/README.md) |

## 5. 文件索引 / Document index

| 文件 | 內容 | 狀態 |
|---|---|---|
| [AGENTS.md](AGENTS.md) | 協作規則：先讀什麼、不能動的東西、改檔後的檢查、不提交的檔案 | 現行 |
| [docs/STATUS.md](docs/STATUS.md) | 現況、實測數字與證據、可說／不可說、勘誤、決策紀錄、板子狀態、待辦、詞彙表 | 現行（數字的唯一正本） |
| [docs/RESEARCH_PLAN.md](docs/RESEARCH_PLAN.md) | 核心主訴、範圍與威脅模型、成本模型、實驗 E0–E4 與推翻條件、工作計畫 | 現行（方向的唯一正本） |
| [docs/MEASUREMENT.md](docs/MEASUREMENT.md) | 量測與引用規則：場次、公平比較、三層報告、已知風險 | 現行 |
| [docs/REFERENCES.md](docs/REFERENCES.md) | 參考文獻，依與主訴的關係分組，標明是否讀過全文 | 現行 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 第一部 V8b rev5；第二部 V3–V5 的架構與介面 | 第一部現行 |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | 建置、CTest、完整性流程、工具一覽 | 現行（建置部分為 V3–V5） |
| [docs/BOARD_GUIDE.md](docs/BOARD_GUIDE.md)、[docs/COMPARISON.md](docs/COMPARISON.md)、[docs/NATIVE_V4.md](docs/NATIVE_V4.md)、[docs/VALIDATION.md](docs/VALIDATION.md) | V3–V5 的上板程序、A/B 對照、V4 驗收、證據分層 | 舊 |
| [docs/README.md](docs/README.md) | docs 資料夾索引、海報與正式交付物 | 現行 |
| [v8b_rev5/README.md](v8b_rev5/README.md) | V8b rev5 子專案（凍結；已知錯誤見 STATUS 第 4 節） | 現行・凍結 |
| [demo/README.md](demo/README.md)、[demo/BRINGUP.md](demo/BRINGUP.md) | 展示手冊與當天架設流程 | 現行 |
| [energy_probe/README.md](energy_probe/README.md) | 整板能耗探針：接線、韌體、量測流程、實測資料 | 現行 |
| [analysis/README.md](analysis/README.md) | 切分模型、rev6 候選、參數安全估算 | 現行 |
| [data/README.md](data/README.md)、[training/README.md](training/README.md) | 資料集與切分、模型訓練 | 現行 |
| [SECURITY.md](SECURITY.md)、[NOTICE.md](NOTICE.md)、[LICENSE](LICENSE) | 安全與資料邊界、來源與授權 | 現行 |
| [software/README.md](software/README.md)、[results/README.md](results/README.md)、[dashboard/README.md](dashboard/README.md)、[tools/README.md](tools/README.md) | V3–V5 的程式、上板紀錄、本機頁、工具 | 舊（tools/ 的完整性工具為現行） |

## 6. 常用指令 / Quick commands

從 repository 根目錄執行；Windows 用 `python`，Linux／WSL 用 `python3`。這些指令都不碰板子。

```bash
python3 tools/verify_repository.py   # 清單、凍結副本、收據、文件連結 → REPOSITORY_MANIFEST_AND_DOCUMENTS_PASS
python3 tools/offline_check.py       # 加 bank 稽核與 16 組 OpenFHE 向量 → OFFLINE_PYTHON_CHECKS_PASS no_DMA
python3 -B v8b_rev5/tools/verify_repo.py   # 凍結的 V8b 子專案 → REPO_VERIFY_PASS 281 []
python3 -B demo/tests/test_hygiene.py      # 展示與文件衛生（IP、本機路徑、換行、檔案大小）→ HYGIENE_PASS
# 只在 Linux／WSL：9 個 CPU-only CTest（V3 3、V4 2、V5 4；V5 用模擬裝置）
cmake -S . -B build/native -DCMAKE_BUILD_TYPE=Release
cmake --build build/native --parallel 2
ctest --test-dir build/native --output-on-failure
```

CTest 100% 只代表 V3–V5 的 CPU 測試通過，不是專題完成度；x86 編出的 `.so`／執行檔不能拿到板上用。

**改了檔案之後 / After changing files**（完整流程見 [AGENTS.md](AGENTS.md) 第 6 節）：

```bash
git status --short                   # 先處理未追蹤檔：要提交的 git add，不要的移到 local/
python3 tools/update_manifest.py     # 更新 release/SHA256SUMS（凍結副本被改會拒絕）
python3 tools/verify_repository.py   # 全部一致才算完成
```

改了 V5（`software/native_v5` 的非 `.md` 檔、`tools/v5_sources.py`、`tools/run_v5_checks.py`）時，要先在 Linux／WSL 執行 `python3 tools/run_v5_checks.py --output build/v5_checks/<新資料夾> --receipt release/native_v5/local_acceptance.json`。

`release/SHA256SUMS` 涵蓋所有會進 git 的檔案，範圍規則在 [tools/inventory.py](tools/inventory.py)。它是完整性紀錄，不是數位簽章。HLS／Vivado 與驅動建置的步驟見 [DEVELOPMENT](docs/DEVELOPMENT.md)。

## 7. 授權與聲明 / License and notice

根目錄 [LICENSE](LICENSE) 為 Apache-2.0。Linux 驅動（`software/driver/`、`software/driver_candidate_v4/`）保留 `SPDX-License-Identifier: GPL-2.0`；唯一收錄的預編譯 `.ko` 是原本接受的 V3 特定 kernel 版本，對應 GPL 原始碼在 `software/driver/`。HLS 產生的 IP 與第三方依賴保留原標示；OpenFHE 是外部依賴，沒有收錄。詳見 [NOTICE](NOTICE.md)。安全問題請用團隊既有的受信任聯絡方式，不要把金鑰或 token 貼到公開 issue（見 [SECURITY](SECURITY.md)）。
