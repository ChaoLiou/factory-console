# 設計文件 — console

來源任務：#2。需求在 `requirements.md`，已核准，這一版沒有動它。

這是第二版。第一版被廠主退回。

## 退回的原話

廠主 2026-12-02T15:11:55Z 在 #2 的留言，照實引用：

> ## 廠主：退回 design
>
> 照 design.md 第 11 節的題目回答。
>
> | 題 | 答案 |
> |---|---|
> | 技術棧 | **定了，寫在 `docs/tech-spec.md`。** TypeScript、Node 26、Hono、Octokit、React + Vite、Vitest，不用資料庫。Node 的版本規則也在那一節：鎖 `>=26.13.1 <27`、CI 擋過期版本與 `npm audit`、只用偶數版 LTS。請把 design 寫到檔案層級 |
> | 退回之後派工不再派 | **修好了。** 派工改記簽名，規格站的簽名含 `phase` 與三道核准；任務退回到派過的標籤也會再派。見腳手架 5ed0f29 |
> | `specs/console/` 沒推上去 | **推上去了。** d723c7a |
> | review 只能送評論 | **接受。** 合併就是驗證關卡的點頭 |
> | 動作紀錄沒地方存 | **另開一筆：#3。** 這一份先照「沒有動作紀錄」設計，但留好讀 `.factory/traces/` 的位置 |
> | `SPEC.md` 四節 | **廠主寫進去了。** |
> | Host 與 Origin 檢查 | **補成 `SPEC.md` 第 11 條不變量**，不改已經核准的 requirements。design 對到那一條 |
>
> requirements 仍然是核准的，不要動它。

### 這一版照它改了什麼

| 原話那一列 | 這一版 |
|---|---|
| 技術棧 | 第 5 節寫到檔案。第 6 節的 Full Block 寫到路由與函式的職責 |
| 退回之後派工不再派 | 拿掉原本第 5 題。B2 讀 `dispatch-state.json` 時照新的簽名格式讀 |
| `specs/console/` 沒推上去 | 拿掉原本第 3 題。但本機與預設分支兩邊的 `specs/` 還是會分岔，改寫成第 11 節第 1 題 |
| review 只能送評論 | B7 送 review 只給「評論」。拿掉原本第 8 題 |
| 動作紀錄 | B2 留一個讀 `.factory/traces/` 的檔案，第一版一律回「沒有」 |
| `SPEC.md` 四節 | 拿掉原本第 2 題 |
| Host 與 Origin | B1 對到 `SPEC.md` 第 11 條不變量。第 12 節多一張不變量對照表 |

另外改了一處事實：`spec.json` 現在有 `issue` 欄位，`fac-spec` 規定一定要填。B6 用它找來源任務，不再從 `requirements.md` 的文字推。

---

## 1. Overview

這次從零做出控制台的第一版。它分兩半：一個綁 `127.0.0.1` 的 Hono server，與一個 React 前端。

前端由 Vite 建成靜態檔，由同一個 server 送出。所以前端與 API 永遠同源，server 只要認一個 Origin。

server 持有廠主的 GitHub 憑證，用 Octokit 替前端讀 GitHub，也替前端送出 GitHub 事件。前端只拿到算好的畫面資料，不拿憑證。

控制台不存工廠狀態。每一次請求，server 從 GitHub 重新讀。產品產線上的每一站、每一條路，都從任務的標籤歷史推出來。

---

## 2. Goals / Non-Goals

**Goals**

- 一筆任務一條產品產線，走過的與沒走的分得出來
- 每一站點得開，全部資訊都顯示
- 「等廠主」另外列
- 規格檔案讀得到、改得了，改完落成 commit
- 屬於廠主的按鈕，每一顆落成一個 GitHub 事件
- 「跑派工」叫醒派工，是唯一的例外
- 憑證只在 server
- 只接受 Host 與 Origin 都是本機的請求

**Non-Goals**

照 `requirements.md` 的「不包含」。這份設計另外不做：

- 即時更新。廠主重新整理才重讀。理由見 `.factory/security.md` 3.1 的代價
- 控制台自己的快取。每一次請求都打 GitHub
- 讀工人的推理文字。只讀動作紀錄
- 動作紀錄的格式。那是 #3 的事。這一份只留讀的位置
- 送「核准」或「要求修改」的 PR review。廠主在 #2 接受只送評論，合併就是驗證關卡的點頭
- 開發時另開 Vite dev server。前後端分兩個 Origin，server 就得多認一個

---

## 3. Boundary Commitments

切成八塊。每一塊可以獨立完成，一塊拆成一筆子任務。

| | Boundary | 一句話 | 深度 |
|---|---|---|---|
| B1 | server 骨架與設定 | 綁 `127.0.0.1`、讀設定、持有憑證、擋外來請求、送前端靜態檔 | Full Block |
| B2 | 讀取層 | 把任務、標籤歷史、留言、PR、檔案、派工紀錄讀進來 | Summary Only |
| B3 | 產品產線推導 | 從標籤歷史推出站、路、次數、等廠主、證據算不算數 | Full Block |
| B4 | GitHub 事件送出層 | 每一顆按鈕落成一個 GitHub 事件，失敗照實回報 | Full Block |
| B5 | 產品產線畫面 | 產品產線、一站的資訊、等廠主、關掉的任務 | Summary Only |
| B6 | 規格檔案與三道核准 | 讀改 `specs/<feature>/`，核准與退回改 `spec.json` | Full Block |
| B7 | 關卡與分辨的按鈕 | 入口、分辨、審查、驗證、退回上一個標籤 | Summary Only |
| B8 | 跑派工 | 叫一輪 `.factory/dispatch.py run`，顯示結果 | Summary Only |

依賴順序：B1 → B2 → B3 → B4 → 其他四塊。B5 到 B8 之間沒有依賴。

工廠宣告與 CI 的設定不是一塊，它跟著 B1 那一筆子任務一起做。見第 10 節。

---

## 4. Architecture

```mermaid
flowchart LR
  A1[ ] --> A2[ ]
  A2 --> A3[ ]
  A2 --> A4[ ]
  A2 --> A5[ ]
  A2 --> A6[ ]
  A6 --> A7[ ]
  A6 --> A3
  A7 --> A3
```

| 圖上 | 是什麼 | 在哪裡跑 |
|---|---|---|
| A1 | 前端。React，由 A2 送出的靜態檔。只拿畫面資料，不拿憑證 | 廠主的瀏覽器 |
| A2 | server。Hono 跑在 Node 26。B1、B2、B3、B4、B6、B8 都在這裡 | 廠主的筆電，`127.0.0.1` |
| A3 | GitHub API。讀任務、標籤歷史、PR、檔案；送 GitHub 事件 | GitHub |
| A4 | 設定的 repo 在筆電上的那一份。只讀 `.factory/dispatch.py`、`.factory/dispatch-state.json`、`.factory/traces/` | 廠主的筆電 |
| A5 | 初始資料。`source` 是 `seed` 時替代 A3 | 預覽的容器 |
| A6 | `.factory/dispatch.py run`。B8 叫它 | 廠主的筆電 |
| A7 | 工人。派工起的，不是控制台起的 | 廠主的筆電 |

四條架構規則：

1. **憑證只進 A2。** A1 收到的每一個回應都不含憑證。憑證也不放進 A2 的環境變數，所以 A6 與 A7 繼承不到。
2. **A2 不寫自己的儲存。** 它的記憶體只放「這一輪派工跑完了沒」與上一輪的輸出。那不是工廠狀態，server 重開就沒了，見 B8。
3. **A2 不寫 A4。** 它在 A4 只讀，並在 A4 底下起 A6。改規格檔案走 A3，不碰筆電上的工作目錄。
4. **A2 不直接起工人。** 它只叫 A6，A6 照派工表起 A7。

---

## 5. File Structure Plan

技術棧照 `docs/tech-spec.md`：TypeScript、Node 26、Hono、Octokit、React + Vite、Vitest，不用資料庫。

測試檔放在被測檔旁邊，檔名加 `.test`。下表不另外列測試檔。

### 5.1 根目錄

| 路徑 | 屬於 | 新增或改 | 做什麼 |
|---|---|---|---|
| `package.json` | B1 | 新增 | `engines` 寫 `>=26.13.1 <27`。scripts 見第 9 節 |
| `package-lock.json` | B1 | 新增 | 鎖依賴 |
| `.nvmrc` | B1 | 新增 | `26.13.1` |
| `tsconfig.json` | B1 | 新增 | strict。server 與前端共用 |
| `vite.config.ts` | B5 | 新增 | 根目錄 `src/web`，輸出到 `dist/web` |
| `vitest.config.ts` | B1 | 新增 | |
| `console.config.example.json` | B1 | 新增 | 設定檔範本。欄位見 B1 |
| `.gitignore` | B1 | 改 | 加 `dist/`、`node_modules/`、`console.config.json` |

依賴只加這幾個：`hono`、`@hono/node-server`、`octokit`、`react`、`react-dom`、`react-markdown`；開發依賴 `typescript`、`vite`、`@vitejs/plugin-react`、`vitest`、`@types/*`。

`react-markdown` 是技術棧表上沒有的。選它的理由：它預設不轉原始 HTML，也不執行任何程式，Requirement 6 第 11 條在依賴上就成立。

### 5.2 server

| 路徑 | 屬於 | 做什麼 |
|---|---|---|
| `src/server/main.ts` | B1 | 起點。讀設定、拿憑證、綁 `127.0.0.1` |
| `src/server/config.ts` | B1 | 讀 `console.config.json`，補預設值 |
| `src/server/credential.ts` | B1 | 跑 `gh auth token`，把憑證留在記憶體 |
| `src/server/guard.ts` | B1 | Host、Origin、內容型別三道檢查與安全標頭 |
| `src/server/app.ts` | B1 | 組 Hono 路由，送 `dist/web` 的靜態檔 |
| `src/server/routes/read.ts` | B2、B3 | 全部 GET 的 API |
| `src/server/routes/actions.ts` | B4、B6、B7 | 全部送 GitHub 事件的 POST |
| `src/server/routes/dispatch.ts` | B8 | 跑派工的 GET 與 POST |
| `src/server/source/types.ts` | B2 | 讀取來源的介面 |
| `src/server/source/github.ts` | B2 | 用 Octokit 實作 |
| `src/server/source/seed.ts` | B2 | 讀 `seed/` 實作 |
| `src/server/local/dispatch-state.ts` | B2 | 讀 `.factory/dispatch-state.json` |
| `src/server/local/traces.ts` | B2 | 讀 `.factory/traces/` 的位置。第一版一律回「沒有」 |
| `src/server/line/table.ts` | B3 | 讀派工表 |
| `src/server/line/derive.ts` | B3 | 狀態串、走過的站、現在的站、異常 |
| `src/server/line/paths.ts` | B3 | 一定畫的路與計次 |
| `src/server/line/comments.ts` | B3 | 留言歸到哪一站 |
| `src/server/line/pull.ts` | B3 | 任務對 PR、證據算不算數 |
| `src/server/line/waiting.ts` | B3 | 等廠主 |
| `src/server/events/writer.ts` | B4 | 七種 GitHub 事件。表外的不送 |
| `src/server/events/labels.ts` | B4 | 換標籤：先貼後撕 |
| `src/server/specs/specs.ts` | B6 | 讀規格、改檔案、核准、退回 |
| `src/server/dispatch/run.ts` | B8 | 起子程序、旗標、解析輸出 |

### 5.3 共用與前端

| 路徑 | 屬於 | 做什麼 |
|---|---|---|
| `src/shared/model.ts` | B3 | 第 7 節資料模型的型別。server 與前端共用 |
| `src/web/index.html` | B5 | |
| `src/web/main.tsx` | B5 | |
| `src/web/api.ts` | B4 | 送請求。一律同源、一律 JSON。失敗原樣交給畫面 |
| `src/web/Home.tsx` | B5 | 首頁三區與頂端的 repo、沒有憑證標記 |
| `src/web/line/LineView.tsx` | B5 | 一條產品產線。SVG |
| `src/web/line/StationPanel.tsx` | B5 | 一站的資訊 |
| `src/web/Waiting.tsx` | B5 | 等廠主 |
| `src/web/Text.tsx` | B5 | 把任務內文、留言、風險說明、證據當成文字畫 |
| `src/web/specs/SpecPage.tsx` | B6 | 一個功能的三份文件與 `spec.json` |
| `src/web/specs/SpecEditor.tsx` | B6 | 改一個檔案。sha 對不上時顯示兩邊差異 |
| `src/web/specs/ApprovalBar.tsx` | B6 | 核准與退回 |
| `src/web/actions/NewTask.tsx` | B7 | 入口 |
| `src/web/actions/Triage.tsx` | B7 | 分辨 |
| `src/web/actions/Review.tsx` | B7 | 審查 |
| `src/web/actions/Merge.tsx` | B7 | 驗證 |
| `src/web/actions/StepBack.tsx` | B7 | 退回上一個標籤 |
| `src/web/dispatch/DispatchButton.tsx` | B8 | 跑派工 |

### 5.4 初始資料、腳本、工廠宣告

| 路徑 | 屬於 | 新增或改 | 做什麼 |
|---|---|---|---|
| `seed/issues.json` | B2 | 新增 | 合成的任務與 timeline |
| `seed/pulls.json` | B2 | 新增 | 合成的 PR、review、CI 狀態、diff |
| `seed/specs/` | B2 | 新增 | 合成的規格功能 |
| `seed/evidence/` | B2 | 新增 | 合成的證據截圖 |
| `seed/dispatch-state.json` | B2 | 新增 | 合成的派工紀錄 |
| `scripts/seed-verify.mjs` | B2 | 新增 | 檢查 `seed/` 涵蓋第 9 節列的每一種情況 |
| `scripts/check-secrets.mjs` | B1 | 新增 | 掃 `dist/` 有沒有像 GitHub 憑證的字串 |
| `scripts/check-node.mjs` | B1 | 新增 | Node 版本低於 `engines` 的最低版本就失敗 |
| `scripts/check-lockfile.mjs` | B1 | 新增 | `package-lock.json` 變了而 `package.json` 沒變就失敗 |
| `docs/tech-spec.md` | 全部 | 改 | 填「部署」「資料」「資料模型」「目錄結構」，「技術棧」底下加指令 |
| `.factory/contract.json` | B1 | 改 | 填 `preview`、`seed`、`allowance` |
| `.factory/checks.json` | B1 | 改 | 填 `commands` 與 `ci` |

`SPEC.md` 不在這張表上。

---

## 6. Components & Interfaces

### B1 server 骨架與設定 — Full Block

碰授權與憑證，所以寫到介面。對到 `SPEC.md` 第 1、2、11 條不變量。

**綁定**

| 項目 | 值 |
|---|---|
| 綁的位址 | 只有 `127.0.0.1`。`@hono/node-server` 的 `hostname` 寫死，不從設定讀 |
| 埠號 | 設定的 `port`。沒給用 `4870` |
| 綁不上 | 啟動失敗，印原因，結束程序。不退回別的位址或別的埠 |

**擋外來請求**

綁 `127.0.0.1` 擋得住別台機器，擋不住廠主筆電上開著的別的網頁。`guard.ts` 是一個套在全部路由前面的 middleware：

| 檢查 | 套在哪 | 不符合時 |
|---|---|---|
| `Host` 必須是 `127.0.0.1:<埠>` 或 `localhost:<埠>` | 每一個請求，包括靜態檔 | 403。擋 DNS rebinding |
| `Origin` 必須是 `http://127.0.0.1:<埠>` 或 `http://localhost:<埠>`。沒有 `Origin` 也拒絕 | 每一個 POST | 403。擋跨站請求 |
| `Content-Type` 必須是 `application/json` | 每一個 POST | 415。逼瀏覽器先送 preflight，而 server 不回 CORS 標頭，preflight 一定失敗 |

server 不回任何 `Access-Control-Allow-*` 標頭。

**安全標頭**

每一個回應都帶：

| 標頭 | 值 | 為什麼 |
|---|---|---|
| `Content-Security-Policy` | `default-src 'self'; img-src 'self'; media-src 'self'; connect-src 'self'; frame-ancestors 'none'` | 任務內文裡就算混進外部圖片或腳本，瀏覽器也不載入 |
| `X-Content-Type-Options` | `nosniff` | 證據檔案照宣告的型別處理 |
| `Referrer-Policy` | `no-referrer` | |

**設定**

`console.config.json`，放在控制台的根目錄。不進版本控制，範本是 `console.config.example.json`。

| 欄位 | 意思 | 沒給時 |
|---|---|---|
| `repo` | `<owner>/<name>`。控制台看哪一個 repo | 從 `local_path` 的 git remote `origin` 推出來 |
| `local_path` | 那個 repo 在筆電上的位置 | 從控制台的根目錄往上找，第一個有 `.factory/manifest.json` 的目錄 |
| `port` | 埠號 | `4870` |
| `source` | `github` 或 `seed` | `github` |

`local_path` 往上找的理由：控制台裝在一座工廠的 `.factory/console/` 底下時，往上兩層就是那座工廠。在這個 repo 自己開發時，找到的就是這個 repo。

設定讀不出 `repo`，啟動失敗。不猜。

**憑證**

| 項目 | 規則 |
|---|---|
| 從哪拿 | 啟動時跑一次 `gh auth token`。照 `docs/tech-spec.md` |
| 放哪 | `credential.ts` 模組內的一個變數。不寫檔、不寫日誌、不放進 `process.env` |
| 誰用 | 只有 `source/github.ts` 與 `events/writer.ts` 建 Octokit 時拿 |
| 誰的身分 | 廠主自己的。所以每一個 GitHub 事件都是廠主送的 |
| 給前端什麼 | `GET /api/console` 回一個布林值 `has_credential` |
| `source` 是 `seed` | 不跑 `gh auth token`。一律當沒有憑證 |

**沒有憑證時**

| 讀 | 寫 |
|---|---|
| `seed` 從初始資料讀。`github` 照樣不帶憑證嘗試讀，讀不到就把 GitHub 回的原因顯示出來 | 每一個 POST 都直接回 `EventResult` 失敗：「沒有憑證，按鈕不會送出」。不打 GitHub |

前端拿到 `has_credential` 為 false 時，在每一頁頂端標明「沒有憑證，按鈕不會送出」。按鈕照樣畫出來，讓預覽錄得到。

**路由**

全部列在這裡。表外的路徑回 404。

| 方法 | 路徑 | 屬於 | 做什麼 |
|---|---|---|---|
| GET | `/` 與靜態檔 | B1 | `dist/web` |
| GET | `/api/health` | B1 | 回 `ok`。給 `seed.ready_check` 用 |
| GET | `/api/console` | B1 | `Console` |
| GET | `/api/tasks` | B3 | 全部 `Task` 與等廠主 |
| GET | `/api/tasks/:number` | B3 | 一筆 `Task`，含每一站的 `StationView` |
| GET | `/api/pulls/:number/diff` | B2 | PR 的 diff，純文字 |
| GET | `/api/pulls/:number/evidence/*` | B2 | PR head commit 上 `.factory/evidence/pr-<編號>/` 底下的檔案 |
| GET | `/api/specs` | B6 | 全部 `SpecFeature` 的名稱與狀態 |
| GET | `/api/specs/:feature` | B6 | 一個 `SpecFeature` 的全文與 sha |
| GET | `/api/dispatch` | B8 | `DispatchRun` |
| POST | `/api/tasks` | B7 | 開任務 |
| POST | `/api/tasks/:number/answer` | B7 | 回答分辨站的提問 |
| POST | `/api/tasks/:number/status` | B7 | 改判狀態，或對 `fac-needs-decision` 做決定 |
| POST | `/api/tasks/:number/kind` | B7 | 改判類型 |
| POST | `/api/tasks/:number/step-back` | B7 | 退回上一個標籤 |
| POST | `/api/specs/:feature/files/:file` | B6 | 改一個規格檔案 |
| POST | `/api/specs/:feature/approve` | B6 | 核准一道 |
| POST | `/api/specs/:feature/return` | B6 | 退回一道 |
| POST | `/api/pulls/:number/review` | B7 | 送一個評論型的 PR review |
| POST | `/api/pulls/:number/merge` | B7 | 合併一個 PR |
| POST | `/api/dispatch/run` | B8 | 跑一輪派工 |

每一個 POST 的路徑上只有一個目標。請求內容不接受 `repo`，也不接受第二個目標。

`/api/pulls/:number/evidence/*` 只送 `.factory/evidence/pr-<編號>/` 底下的檔案。路徑裡有 `..` 或解析後跑出那個目錄，回 400。型別只認 png、jpeg、webm、mp4、md、txt，其他一律當純文字送。

### B2 讀取層 — Summary Only

`source/types.ts` 定一個讀取來源的介面，`github.ts` 與 `seed.ts` 各實作一份，回一樣的形狀，B3 分不出來。讀的東西有：開著與關掉的任務、每一筆任務的 timeline（標籤貼撕、留言、交叉引用）、PR 與它的 review、CI 狀態、diff、PR 留言、預設分支上 `specs/` 底下的檔案與 sha、PR head commit 上 `.factory/evidence/pr-<編號>/` 底下的檔案。另外兩個只讀筆電的檔案在 `local/`：`dispatch-state.ts` 讀 `.factory/dispatch-state.json`，它的值是派工的簽名，格式是 `<標籤>` 或 `<標籤>|<phase>|<三道的 g/a 記號>`，照 `dispatch.py` 的 `signature()` 拆開顯示，拆不開就原樣顯示；`traces.ts` 是動作紀錄的位置，第一版對每一筆任務、每一站都回「沒有動作紀錄」，#3 定了格式之後只改這一個檔案。`seed` 模式下這兩個改讀 `seed/` 底下的對應檔案。它不快取，每一次請求重讀。

### B3 產品產線推導 — Full Block

有多種做法，所以寫到介面。全部是純函式，輸入是 B2 的原始資料，輸出是第 7 節的模型。

**站與狀態標籤的對應**

照 `.factory/dispatch.py` 的 `DISPATCH`。不另外抄一份。

`table.ts` 在 server 啟動時讀一次：用 `python3 -I` 把 `local_path` 底下的 `.factory/dispatch.py` 當模組載入，把 `DISPATCH` 印成 JSON。不改 `dispatch.py`，也不解析 `dispatch.py table` 給人看的輸出。讀不到就啟動失敗。

讀到的是「標籤 → skill」。skill 再對到站：

| skill | 站 | 對應的狀態標籤 |
|---|---|---|
| `fac-intake` | 入口 | 沒有 `fac-` 狀態標籤 |
| `fac-triage` | 分辨 | `fac-triage` |
| `fac-spec` | 規格 | `fac-needs-spec` |
| `fac-implement` | 實作 | `fac-ready` |
| `fac-review` | 審查 | `fac-in-pr` |
| `fac-verify` | 驗證 | `fac-review-clean`、`fac-review-flagged` |
| 不派工 | 驗證 | `fac-evidence`。它是驗證站的產出 |
| — | 上線 | 對應的 PR 合併了 |
| — | 監控 | 見第 11 節第 3 題 |

`fac-needs-info`、`fac-needs-decision`、`fac-wont-do` 不是站。它們是分辨站後面的三個停靠點，畫成三條路的終點。

`DISPATCH` 裡出現上表沒有的標籤，照樣當停靠點畫，標「表外的標籤」。

**推導的輸入與輸出**

| | 內容 |
|---|---|
| 輸入 | 一筆任務的 timeline，依時間排序：每一次狀態標籤的貼與撕、時間、誰貼的；每一則留言；任務開與關的時間；對應的 PR |
| 輸出 | 第 7 節的 `Line` |

**怎麼推**

1. 把 timeline 上狀態標籤的貼與撕壓成一串「狀態」。60 秒內撕舊貼新算一次轉換。B4 先貼後撕，兩步之間會有短暫的兩個標籤，不算異常。
2. 每一次轉換是一條路。路的兩端是兩個狀態對應的站或停靠點。
3. 同一條路走過兩次以上，計次。
4. 走過的站：狀態串裡出現過的站，加上入口。PR 合併了，加上上線。
5. 現在所在的站：最後一個狀態對應的站。任務關了就是上線，PR 沒合併而關掉的就沒有現在的站。
6. 任務現在同時帶兩個以上狀態標籤：標成異常，現在所在的站留空。
7. 上一個狀態：狀態串的倒數第二個。沒有倒數第二個，就是沒有。給 Requirement 14 用。

**畫面上一定畫的路**

不管走沒走過都畫，沒走就是灰的。

| 路 | 從 | 到 |
|---|---|---|
| 主線 | 入口 → 分辨 → 規格 → 實作 → 審查 → 驗證 → 上線 → 監控 | |
| 跳過規格 | 分辨 | 實作 |
| 停靠 | 分辨 | `fac-needs-info`、`fac-needs-decision`、`fac-wont-do` |
| 回頭一 | `fac-needs-info` | 分辨 |
| 回頭二 | 審查、驗證 | 實作 |
| 回頭三 | 監控 | 入口。開一筆新任務 |
| 退回 | 任何一站 | 它的上一個狀態。Requirement 14 的按鈕 |

狀態串裡出現了表上沒有的轉換，照樣畫出來，標成「表外的路」。全部顯示是這一版的原則。

**留言歸到哪一站**

工人與廠主用同一個 GitHub 身分，所以留言的作者分不出是哪一站。

| 留言 | 歸到 |
|---|---|
| PR 上第一行是 `## 風險說明 — ` 的 | 審查 |
| PR 上第一行是 `## 證據 — ` 的 | 驗證 |
| 其他 | 留言時間落在哪一個狀態的期間，就歸那一個狀態對應的站 |

第三列是推定。畫面上標「推定」並寫出留言時間。同一則留言在任務的全文裡也看得到，所以歸錯不會藏掉任何東西。

**任務對應到哪一個 PR**

| 先查 | 再查 |
|---|---|
| 分支名稱是 `task/<任務編號>` 的 PR。派工替實作站開的就是這個名字 | PR 用 GitHub 的關閉語法連到這筆任務 |

兩個都對不到，就是「沒有 PR」。對到兩個以上，全部列出來，標成異常。

**等廠主**

| 條件 | 等廠主做什麼 |
|---|---|
| 狀態是 `fac-needs-info` | 回答分辨站的提問 |
| 狀態是 `fac-needs-decision` | 決定送回分辨或判定不做 |
| 狀態是 `fac-evidence` | 看證據，然後合併或退回 |
| 狀態是 `fac-wont-do` | 關掉任務 |
| 規格有一道 `generated` 為 true、`approved` 為 false | 核准或退回那一道 |

第五列用 `spec.json` 的 `issue` 找到任務。

**證據算不算數**

PR 上有一則留言第一行是 `## 證據 — <commit 前七碼>`，而且那七碼等於 PR 現在 head commit 的前七碼，才算有證據。

舊 commit 的證據不算。PR 在證據貼上之後又推了新 commit，證據看的就不是要合併的東西。這守 CLAUDE.md 的「合併要晚於證據貼上」。

風險說明也照同樣的方法認，但它不擋任何按鈕，只在 commit 對不上時標「這份風險說明看的是舊 commit」。

### B4 GitHub 事件送出層 — Full Block

碰資料與授權，所以寫到介面。對到 `SPEC.md` 第 3、5、9 條不變量。

**送得出去的 GitHub 事件，全部列在這裡**

`events/writer.ts` 只匯出這七個函式。沒有一個收陣列。

| 事件 | 誰叫它 | 一次作用在 | Octokit 呼叫 |
|---|---|---|---|
| 開任務 | B7 入口 | 一筆任務 | 建 issue，不帶標籤 |
| 換狀態標籤 | B7 分辨、退回 | 一筆任務 | 貼一個、撕一個 |
| 換類型標籤 | B7 分辨 | 一筆任務 | 貼一個、撕一個 |
| 留言 | B7 分辨、B6 退回 | 一筆任務 | 建 issue comment |
| commit 一個檔案 | B6 | 一個檔案 | contents API，帶 sha |
| 送 PR review | B7 審查 | 一個 PR | 建 review，event 固定是 `COMMENT` |
| 合併 PR | B7 驗證 | 一個 PR | merge，帶 head sha |

表外的，B4 不送。沒有「一次多筆」的介面，所以 Requirement 15 第 3、4 條在介面上就做不到違反。

**每一個事件的輸入與輸出**

| | 內容 |
|---|---|
| 輸入 | 一個目標（任務編號、PR 編號、或檔案路徑）、事件要的內容、送出前畫面看到的狀態 |
| 送往 | 設定的 `repo`。函式簽名裡沒有 repo 參數 |
| 送出前 | 重讀一次目標現在的狀態，跟畫面看到的比。不一樣就不送，回「畫面上的狀態已經舊了，請重新整理」 |
| 成功 | `EventResult`：成功，與 GitHub 給的那一筆的連結 |
| 失敗 | `EventResult`：失敗，與 GitHub 的狀態碼與原文訊息。不改寫、不吞掉 |

「送出前畫面看到的狀態」各事件不同：換標籤帶現在的狀態標籤、commit 帶 sha、合併帶 head sha。

**換標籤是兩步**

撕舊與貼新在 GitHub 是兩次呼叫。順序是先貼新、再撕舊。

| 第一步失敗 | 第二步失敗 |
|---|---|
| 什麼都沒變。回失敗 | 任務同時帶兩個狀態標籤。回失敗，並寫明「任務現在帶兩個狀態標籤，派工會停下來」 |

先貼後撕，失敗時留下的是兩個標籤。派工看到兩個標籤會停下來，不會猜。反過來先撕後貼，失敗時留下的是沒有標籤，派工會把它當新任務交給入口站。

**合併**

| 步驟 | 做什麼 |
|---|---|
| 1 | 重讀 PR 的 head commit 與留言 |
| 2 | 用 B3 的規則重算證據算不算數。不算數就不送，回「這個 PR 現在沒有算數的證據」 |
| 3 | 帶著 head sha 呼叫 merge。這中間 PR 又推了新 commit，GitHub 會拒絕 |

前端藏起合併按鈕只是畫面。第 2 步讓 `SPEC.md` 第 6 條不變量在 server 上也成立。

**前端怎麼對待失敗**

`web/api.ts` 送出之後畫面先顯示「送出中」。回成功才重讀畫面。回失敗就顯示原因，畫面維持送出前的樣子。HTTP 錯誤、網路斷掉、回應讀不出來，一律當失敗。

### B5 產品產線畫面 — Summary Only

把 B3 的輸出畫出來。首頁三區：等廠主、開著的任務、關掉的任務；每一頁頂端顯示現在看的 repo，與「沒有憑證」的標記。每一筆任務一條產品產線，八站橫排畫成 SVG，走過的、現在的、沒走的、異常的四種樣子；沒走的站與路一律灰色；路上寫走過幾次。點任何一站打開那一站的資訊：標籤的貼撕、留言全文、skill 名稱、派工紀錄、動作紀錄、PR 資訊；沒走過的站說明它做什麼、這筆任務為什麼沒走到。任務內文、留言、風險說明、證據都經 `Text.tsx` 畫：`react-markdown` 只轉排版，不開原始 HTML；圖片與錄影的位址一律改寫成 `/api/pulls/:number/evidence/*`，其他外部圖片不載入，CSP 也擋。時間一律顯示絕對時間，不顯示「幾分鐘前」，讓兩次錄影畫面一致。證據區預設展開。

### B6 規格檔案與三道核准 — Full Block

碰關卡，而且有並行修改的問題，所以寫到介面。對到 `SPEC.md` 第 5、8 條不變量。

**從哪讀**

從設定的 `repo` 的預設分支讀，經 B2。不讀筆電上的工作目錄。

理由：控制台以後看別的 repo，那時筆電上不一定有工作目錄。代價見第 11 節第 1 題。

**來源任務**

`spec.json` 的 `issue` 欄位。`fac-spec` 規定一定要填，派工也是靠它對。

沒有 `issue`，規格照樣顯示，標「找不到來源任務」。退回按鈕不顯示，因為退回要在來源任務下留言。核准按鈕照樣顯示。

**`specs/specs.ts` 的四個動作**

| 動作 | 輸入 | 做什麼 |
|---|---|---|
| 讀 | 功能名稱 | 讀 `spec.json` 與三份文件的內容與 blob sha |
| 改檔案 | 功能名稱、檔名、新內容、打開時的 sha | 檔名只能是 `requirements.md`、`design.md`、`tasks.md`。帶 sha commit 到預設分支 |
| 核准 | 功能名稱、哪一道、打開時 `spec.json` 的 sha | 見下表 |
| 退回 | 功能名稱、哪一道、退回原因、打開時 `spec.json` 的 sha | 見下表 |

`spec.json` 不在改檔案的檔名清單裡。編輯畫面上它唯讀。

**改檔案時 sha 對不上**

GitHub 拒絕 commit。`specs.ts` 重讀最新內容，回給前端。`SpecEditor.tsx` 顯示兩邊的逐行差異，廠主的修改留在編輯框裡，不送出。

commit 訊息：`#<來源任務> 控制台改 specs/<feature>/<檔名>`。沒有來源任務就不寫編號。

**核准與退回**

| 什麼時候顯示按鈕 | 那一道 `generated` 為 true、`approved` 為 false，而且前一道 `approved` 為 true |
|---|---|
| 按鈕旁 | 那一道文件的全文。全文載入失敗就不顯示按鈕 |

| | 核准 | 退回 |
|---|---|---|
| 要廠主填 | 什麼都不用 | 退回原因。空的送不出去 |
| server 重查 | 這一道現在還是 `generated` true、`approved` false，前一道 `approved` true | 同左 |
| `spec.json` | 那一道 `approved` 改 true，`updated_at` 改現在 | 那一道 `generated` 改 false，`phase` 退回那一道之前的值，`updated_at` 改現在 |
| 其他欄位 | 不動 | 不動 |
| commit | 一個，只含 `spec.json`，帶 sha | 同左 |
| commit 訊息 | `#<來源任務> 控制台核准 <feature> 的 <道>` | `#<來源任務> 控制台退回 <feature> 的 <道>` |
| 留言 | 不留 | 在來源任務下留一則，內容是退回原因，開頭寫 `## 廠主：退回 <道>` |

`phase` 退回的值：

| 退回哪一道 | `phase` 變成 |
|---|---|
| requirements | `initialized` |
| design | `requirements-generated` |
| tasks | `design-generated` |

退回的 commit 與留言是兩個 GitHub 事件。先 commit，後留言。commit 失敗就不留言；留言失敗就回失敗，寫明「`spec.json` 已經退回，原因沒留成」。

先 commit 的理由：規格站被叫起來時先讀留言。留言先到而 `spec.json` 沒改，派工不會叫它；`spec.json` 先改而留言沒到，至少畫面上看得出來，廠主可以補留言。

**退回之後規格站會再跑**

派工的簽名含 `phase` 與三道的 `generated`、`approved`。退回改了 `spec.json`，簽名就不一樣，派工會再派一次。前提見第 11 節第 1 題。

### B7 關卡與分辨的按鈕 — Summary Only

把 Requirement 9、10、12、13、14 的按鈕接到 B4。入口：一個標題與內文的表單，開任務時不貼任何 `fac-` 標籤。分辨：在 `fac-needs-info` 的任務旁顯示分辨站問的問題，回答落成一則留言加一次換標籤（`fac-needs-info` 換 `fac-triage`）；`fac-needs-decision` 只給 `fac-triage` 與 `fac-wont-do` 兩個選項；改判的狀態選項是 `fac-ready`、`fac-needs-spec`、`fac-needs-info`、`fac-needs-decision`、`fac-wont-do` 五個，類型選項是四個類型標籤，server 端也照這兩張表擋。審查：風險說明的「落在哪一格」那一行置頂，下面是 diff，再下面是送 review 的表單，只送評論。驗證：證據預設展開，B3 判定有證據才顯示合併按鈕，B4 送出前再判一次。退回上一個標籤：上一個狀態從 B3 取，按鈕上寫「從 X 退回 Y」，server 送出前重算一次，跟按鈕上的不一樣就不送；沒有上一個、或任務異常，就不顯示。實作、上線、監控三站只有退回這一顆。

### B8 跑派工 — Summary Only

`dispatch/run.ts` 在 `local_path` 底下用 `python3 .factory/dispatch.py run` 起一個子程序，不帶任何任務編號，因為派工沒有只跑一筆的模式。它只叫派工，不叫工人。子程序的環境變數照 server 自己的，不加憑證。跑的期間記一個「正在跑」的旗標在記憶體裡，`/api/dispatch/run` 看到旗標就回失敗，前端看到旗標就把按鈕關掉；server 重開旗標就沒了，派工的子程序也跟著結束。跑完之後把派工印出的每一行 `#<編號> <標籤> → <skill>` 解析成「派了哪些任務給哪一站」，其他行（不派工、已經派過、排程）原樣列在下面，錯誤輸出原樣顯示。`source` 是 `seed` 時不起子程序，回失敗「預覽不跑派工」。

---

## 7. Data Models

控制台不存資料。這些是 server 算好交給前端的形狀，每一次請求重算。型別寫在 `src/shared/model.ts`。

| 模型 | 欄位 |
|---|---|
| `Console` | 看的 `repo`、`has_credential`、`source` |
| `Task` | 編號、標題、內文、開或關、狀態標籤（可能多個）、類型標籤、`Line`、對應的 `PullRequest`（可能沒有、可能多個） |
| `Line` | 八個 `StationView`、全部 `PathEdge`、現在所在的站、上一個狀態、是否異常、等廠主做什麼（可能沒有） |
| `StationView` | 站名、走過沒、是不是現在、skill 名稱、標籤事件清單、留言清單、派工紀錄、動作紀錄（可能沒有）、沒走過時的說明 |
| `LabelEvent` | 標籤、貼或撕、時間、誰 |
| `Comment` | 全文、時間、歸到哪一站、是不是推定 |
| `PathEdge` | 從、到、走過幾次、在不在一定畫的路上 |
| `DispatchRecord` | 原始簽名、拆出來的標籤、`phase`、三道記號（後兩者可能沒有） |
| `PullRequest` | 編號、分支、狀態、CI 狀態、head commit、風險說明（可能沒有）、風險說明看的 commit、證據（可能沒有）、證據算不算數 |
| `SpecFeature` | 功能名稱、來源任務（可能沒有）、`spec.json` 內容與 sha、三份文件各自的內容與 sha |
| `EventResult` | 成功與連結，或失敗與 GitHub 的狀態碼與原文 |
| `DispatchRun` | 正在跑沒、上一輪的派工清單、上一輪的原始輸出與錯誤輸出 |

`StationView` 的動作紀錄從 `local/traces.ts` 拿。第一版一律是「沒有」。

---

## 8. System Flows

### 8.1 打開首頁

```mermaid
sequenceDiagram
  participant P1
  participant P2
  participant P3
  P1->>P2: 1
  P2->>P3: 2
  P3-->>P2: 3
  P2->>P2: 4
  P2-->>P1: 5
```

| 步 | 誰 | 做什麼 |
|---|---|---|
| P1 | 前端 | |
| P2 | server | |
| P3 | GitHub，或預覽裡的初始資料 | |
| 1 | P1 → P2 | `GET /api/tasks`。B1 先查 `Host` |
| 2 | P2 → P3 | B2 讀任務、timeline、PR、規格檔案 |
| 3 | P3 → P2 | 原始資料 |
| 4 | P2 | B3 推出每一筆的 `Line` 與等廠主 |
| 5 | P2 → P1 | 畫面資料。不含憑證 |

### 8.2 核准一道規格

```mermaid
sequenceDiagram
  participant P1
  participant P2
  participant P3
  P1->>P2: 1
  P2->>P3: 2
  P3-->>P2: 3
  P2->>P3: 4
  P3-->>P2: 5
  P2-->>P1: 6
```

| 步 | 做什麼 |
|---|---|
| 1 | 前端送 `POST /api/specs/console/approve`，內容是「design」與打開時 `spec.json` 的 sha。B1 查 `Host`、`Origin`、內容型別 |
| 2 | B6 讀最新的 `spec.json` |
| 3 | 回內容與 sha |
| 4 | 這一道還是 `generated` true、`approved` false，前一道 `approved` true，而且 sha 對得上，B4 帶 sha commit 新的 `spec.json` |
| 5 | GitHub 回成功，或回失敗與原因 |
| 6 | 成功就叫前端重讀。失敗就把原因交給前端，畫面不動 |

退回照同一條路，第 5 步之後多一次留言。

### 8.3 合併一個 PR

| 步 | 做什麼 |
|---|---|
| 1 | 前端送 `POST /api/pulls/:number/merge`，內容是畫面上的 head sha |
| 2 | B4 重讀 PR 的 head commit 與留言 |
| 3 | head 跟畫面的不一樣，或證據不算數，就不送 |
| 4 | 帶 head sha 呼叫 merge |
| 5 | 成功就叫前端重讀。失敗就顯示原因 |

### 8.4 跑派工

```mermaid
sequenceDiagram
  participant P1
  participant P2
  participant P4
  P1->>P2: 1
  P2->>P4: 2
  P4-->>P2: 3
  P2-->>P1: 4
```

| 步 | 做什麼 |
|---|---|
| P4 | `.factory/dispatch.py run` |
| 1 | 前端送 `POST /api/dispatch/run`。B1 查三道。旗標是「正在跑」就拒絕 |
| 2 | B8 設旗標，起子程序。立刻回「開始跑了」 |
| 3 | 子程序結束，B8 收齊輸出，清旗標 |
| 4 | 前端每次重新整理讀 `GET /api/dispatch`，看到跑完就顯示派工清單與原始輸出 |

第 2 步立刻回，因為一輪派工可能跑幾十分鐘，一個請求撐不了那麼久。

---

## 9. Testing Strategy

`package.json` 的 scripts：

| script | 做什麼 |
|---|---|
| `build` | `tsc` 檢查型別，`vite build` 建前端到 `dist/web`，server 建到 `dist/server` |
| `start` | `node dist/server/main.js` |
| `test` | `vitest run` |
| `seed:verify` | `node scripts/seed-verify.mjs` |
| `check:secrets` | `node scripts/check-secrets.mjs dist` |
| `check:node` | `node scripts/check-node.mjs` |
| `check:lockfile` | `node scripts/check-lockfile.mjs` |

| 層 | 驗什麼 | 怎麼驗 |
|---|---|---|
| B3 單元測試 | 狀態串、路、計次、異常、60 秒內的換標籤不算異常、留言歸屬、證據算不算數、上一個狀態 | 合成的 timeline 當輸入。每一條一定畫的路至少一筆 |
| B3 單元測試 | 派工表讀得出來 | 對這個 repo 的 `.factory/dispatch.py` 真的跑一次 |
| B4 單元測試 | 每一種事件送往設定的 repo；換標籤兩步各自失敗時的回報；失敗原文不被改寫；狀態舊了不送；證據不算數不合併 | 一個假的 Octokit，指定哪一步失敗 |
| B6 單元測試 | sha 對不上不送；`phase` 退回值；退回沒有原因送不出去；前一道沒核准不送；`spec.json` 改不了；commit 失敗不留言 | 同上 |
| B1 單元測試 | 綁的位址；`Host` 不對回 403；`Origin` 不對或沒有回 403；不是 JSON 回 415；沒有 CORS 標頭；CSP 標頭在；沒有憑證時 POST 不打 GitHub；每一個回應都不含憑證；證據路徑跑出目錄回 400 | 用 Hono 的 `app.request()` 直接打 |
| B8 單元測試 | 正在跑時拒絕；輸出解析；解析不了的行原樣保留；子程序拿不到憑證 | 一支假的派工腳本 |
| B2 單元測試 | 派工簽名的兩種格式都拆得開；拆不開的原樣保留 | 合成的 `dispatch-state.json` |
| CI | 見下面 `.factory/checks.json` | |
| 預覽 | `source` 是 `seed`、沒有憑證。畫面全部畫得出來，頂端標「沒有憑證」 | 驗證站照 `SPEC.md` 的不變量錄 |

`.factory/checks.json`：

| 欄位 | 值 |
|---|---|
| `commands.install` | `npm ci` |
| `commands.test` | `npm test` |
| `commands.build` | `npm run build` |
| 像憑證的字串 | `npm run build && npm run check:secrets`。擋 `ghp_`、`gho_`、`ghu_`、`ghs_`、`ghr_`、`github_pat_` 開頭的字串。紅了不能合併 |
| row level security | 不適用。控制台不用資料庫。見第 11 節第 4 題 |
| 依賴漏洞 | `npm audit --audit-level=high`。`docs/tech-spec.md` 寫 CI 擋，所以紅了不能合併 |
| lockfile | `npm run check:lockfile` |
| Node 版本 | 另加一條 `npm run check:node`。`docs/tech-spec.md` 寫 CI 擋過期版本，所以紅了不能合併 |

`ci_when_personal_data` 不適用。建廠第 4 題答「不會」。

`seed/` 的初始資料要涵蓋：每一個狀態標籤至少一筆、走過跳過規格那條路的一筆、走過回頭二兩次的一筆、帶兩個狀態標籤的一筆、關掉的一筆、有證據而且算數的 PR、有證據但 commit 過期的 PR、三道各在不同狀態的規格、兩種格式的派工簽名各一筆。全部合成，不從這個 repo 的真實任務複製。`seed:verify` 檢查每一種都在。

預覽驗不到「真的送出了」。`SPEC.md` 定位已經寫明，靠上面的單元測試加廠主自己用。

---

## 10. Integration & Migration Notes

沒有舊版本，所以沒有遷移。上線順序：

1. B1 那一筆子任務一起填工廠宣告：

   | 檔案 | 欄位 | 值 |
   |---|---|---|
   | `.factory/contract.json` | `preview.up_command` | `npm ci && npm run build && CONSOLE_SOURCE=seed npm start` |
   | | `preview.address` | `http://127.0.0.1:4870` |
   | | `seed.reset_command` | `npm run seed:verify`。`seed` 模式只讀不寫，所以重置就是確認初始資料完整 |
   | | `seed.ready_check` | `curl -fsS http://127.0.0.1:4870/api/health` |
   | | `allowance` | 空的。畫面只顯示絕對時間，沒有動畫與隨機排序 |
   | `.factory/checks.json` | 全部 | 見第 9 節 |
   | `docs/tech-spec.md` | 部署 | 生產是廠主的筆電，廠主自己 `npm run build && npm start`。沒有部署平台，合併就是上線 |
   | | 資料 | 不用資料庫。預覽讀 `seed/`，生產讀 GitHub |
   | | 資料模型、目錄結構 | 照這份第 5、7 節 |

   `CONSOLE_SOURCE` 是環境變數，蓋過設定檔的 `source`。只認 `seed`。

2. B1、B2 先上。到這裡控制台打得開、看得到任務清單。
3. B3、B5。到這裡看得到產品產線。
4. B4，然後 B6、B7、B8。按鈕最後上。
5. #3 定了動作紀錄的格式之後，只改 `src/server/local/traces.ts`。

---

## 11. Open Questions / Risks

| # | 題目 | 現在的做法 | 要誰決定 |
|---|---|---|---|
| 1 | **本機與預設分支兩邊的 `specs/` 會分岔。** 控制台的核准與退回 commit 到 GitHub 的預設分支。派工的 `spec_for()` 讀的是筆電工作目錄的 `specs/`。規格站也寫在工作目錄。廠主沒有 pull，派工看到的是舊的 `spec.json`；規格站沒有 push，控制台看不到新的那一道。這一次的 d723c7a 是手動同步，下一次還會發生 | B8 跑派工前先 `git fetch`，本機預設分支落後 origin 就在結果最上面寫「本機落後 N 個 commit，派工讀的是本機的 `specs/`」，照樣跑。控制台不替廠主 pull，因為它不寫工作目錄 | 廠主。要不要讓 B8 在工作目錄乾淨時先 `git pull --ff-only`；規格站產出之後誰 push |
| 2 | **改規格檔案落成 commit 還是 PR。** 需求寫「commit 或 PR」 | 直接 commit 到預設分支。規格檔案的關卡是廠主自己，開 PR 等於自己審自己。另一種做法是開 PR，代價是 `spec.json` 的核准要等 PR 合併才生效 | 廠主 |
| 3 | **監控站在單一任務的產品產線上怎麼算走過。** 監控站不處理單一任務，它開新任務 | 監控那一站一律畫成沒走過，資訊裡說明它做什麼。回頭三那條路照樣畫 | 廠主 |
| 4 | **`checks.json` 的 row level security 那一條怎麼寫不適用。** 範本把它列成必填，`contract.json` 的 `login` 有 `applicable: false` 的寫法，`checks.json` 沒有 | 照 `login` 的形狀寫 `applicable: false` 與理由。如果 CI 骨架不認這個寫法，那是腳手架的問題，走外迴圈回報 | 廠主 |
| 5 | **派工表用 `python3` 載入 `dispatch.py`。** 控制台是 Node，多依賴一個 `python3` | 派工本來就要 `python3`，筆電上一定有。預覽的容器也要有 | 不用決定。記下來 |
| 6 | **留言歸屬是推定。** 工人與廠主同一個身分 | 照 B3，標「推定」 | 不用決定。工人換身分之後就能改成照作者歸 |
| 7 | **派工跑很久。** 一輪會同步起好幾個工人，可能跑幾十分鐘 | B8 的旗標擋住重按。關掉 server 會連派工一起停 | 不用決定。記下來 |
| 8 | **每次請求都打 GitHub。** 任務多了會慢，也會碰到 GitHub 的頻率上限 | 不快取。第一版的任務數量不到上限 | 不用決定。真的慢了再開任務 |
| 9 | **`react-markdown` 不在技術棧表上。** | 第 5.1 節寫了理由。`docs/tech-spec.md` 的目錄結構那一節會列它 | 廠主。在這道關卡上點頭或換掉 |

第 1 題最要緊。不處理的話，控制台的核准與退回按鈕在 GitHub 上生效了，派工卻要等廠主 pull 才看得到。

---

## 12. Requirements Traceability

### 12.1 驗收條件對到塊

| 驗收條件 | Boundary |
|---|---|
| 1.1 | B1 |
| 1.2 | B1 |
| 2.1、2.2、2.3 | B1 |
| 2.4 | B1、B4 |
| 2.5、2.6 | B1、B2、B5 |
| 3.1、3.2 | B1 |
| 3.3 | B5 |
| 3.4 | B4 |
| 4.1、4.2、4.3 | B2 |
| 4.4 | B4 |
| 4.5 | B4、B8 |
| 4.6、4.7 | B4、B5 |
| 5.1 | B5 |
| 5.2、5.3 | B3 |
| 5.4、5.5 | B5 |
| 5.6 | B3、B5 |
| 5.7、5.8 | B5 |
| 5.9 | B3、B5 |
| 5.10、5.11、5.12 | B2、B5 |
| 5.13 | B3、B5 |
| 6.1、6.2 | B5 |
| 6.3、6.4 | B2、B3、B5 |
| 6.5 | B3 |
| 6.6 | B2、B5 |
| 6.7、6.8 | B2、B5。第一版一律走 6.8 |
| 6.9 | B2、B3、B5 |
| 6.10 | B3、B5 |
| 6.11 | B1、B5 |
| 7.1、7.2、7.3 | B3、B5 |
| 8.1、8.2、8.3 | B2、B6 |
| 8.4、8.5、8.6 | B6、B4 |
| 8.7、8.8 | B6 |
| 8.9 | B6 |
| 9.1、9.2 | B7、B4 |
| 10.1 | B7 |
| 10.2 到 10.10 | B7、B4 |
| 11.1 到 11.4 | B6 |
| 11.5 到 11.10 | B6、B4 |
| 12.1、12.2、12.3 | B2、B7 |
| 12.4 | B7、B4 |
| 13.1 | B5、B7 |
| 13.2 | B3、B4、B7 |
| 13.3 | B7、B4 |
| 14.1、14.2、14.3 | B3、B7 |
| 14.4、14.5 | B7、B4 |
| 14.6、14.7 | B3、B7 |
| 15.1、15.2 | B7 |
| 15.3、15.4 | B4 |
| 16.1、16.2、16.3、16.4 | B8 |

### 12.2 `SPEC.md` 不變量對到塊

不變量是驗證站的判準，不是這份的驗收條件。列出來是為了第 11 條：廠主要 design 對到它。

| 不變量 | Boundary |
|---|---|
| 1 只在 `127.0.0.1` | B1 |
| 2 瀏覽器讀不到憑證 | B1 |
| 3 按鈕落成 GitHub 事件 | B4、B8 |
| 4 關掉再打開狀態一樣 | B2、B3 |
| 5 一個按鈕只作用在一個目標 | B1 的路由、B4 |
| 6 沒有證據沒有合併按鈕 | B3、B4、B7 |
| 7 證據預設展開 | B5、B7 |
| 8 核准與退回旁顯示全文 | B6 |
| 9 失敗不顯示成功 | B4 |
| 10 實作、上線、監控只有退回 | B7 |
| 11 Host 與 Origin 都是本機 | B1 |

### 12.3 反過來查

B1 到 B8 每一塊都對得到至少一條驗收條件。

B1 的安全標頭與 Host、Origin、內容型別三道檢查對到不變量 11 與驗收條件 6.11，不再是只對到 User Story。

B4 合併前重算證據對到驗收條件 13.2 與不變量 6。
