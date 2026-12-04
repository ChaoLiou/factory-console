# 設計文件 — console-pipeline

來源任務：#58。需求在 `requirements.md`，2026-12-04 代設核准（廠主：「#58繼續處理 後續都核准 直接跑完」）。定版畫面在 `ui/`。

這是第一版。

## requirements 開頭五題，這一份照什麼寫

廠主核准 requirements 時沒有逐題回答。照核准的那一版「這一版寫成什麼」那一欄寫：

| | 題目 | 這一份照什麼寫 |
|---|---|---|
| 1 | 第 4 輪 | 六列加 i，照 `ui/detail-round4.dc.html`。隨 requirements 定版 |
| 2 | 定義放哪 | 從 `CONTEXT.md` 與 `CLAUDE.md` 讀，兩份都讀 |
| 3 | 畫面分支怎麼認 | 帶 `ui-branch` 的任務放畫面分支那一框 |
| 4 | 「跑中」怎麼判斷 | 這一份回答，見 B1 |
| 5 | 規格頁入口 | 不另開。規格關卡的核准與退回在詳細頁 |

---

## 1. Overview

首頁從「每一筆任務一張產品產線圖」換成「一張產品產線圖、任務放在框裡」。點一筆任務，整頁換成詳細頁，所有按鈕搬到那裡。詳細頁多一塊預設收起來的「工廠底層」，每一列旁有 i 看定義。

server 加三樣東西：任務在圖上的位置與狀態、固定的「現在」時間、名詞定義。按鈕送出的 GitHub 事件與動作路由**不動**。前端換首頁、加詳細頁，按鈕元件原樣搬過去。

---

## 2. Goals / Non-Goals

**Goals**

- server 替每一筆開著的任務算好：在哪一框、跑中／等廠主／排隊、從什麼時候開始等
- 首頁是一張固定版面的產線圖，框的大小與位置寫死
- 詳細頁是整頁，`#/task/<編號>`，所有動作按鈕只在這裡
- 「工廠底層」與 i，定義從 repo 讀
- 預覽的時間固定，證據逐像素比對不用加容許區域

**Non-Goals**

照 `requirements.md` 的「不包含」。這份設計另外不做：

- 改任何一顆按鈕元件的內部（`src/web/actions/`、`src/web/specs/ApprovalBar.tsx`）。只換它們被放在哪裡
- 改 `Line` 的推導（`src/server/line/derive.ts`）。詳細頁的「走過的路」與分頁讀既有的 `Line`
- 用 React Flow 畫首頁的產線圖。框是固定的，用一般的 HTML 與一張 SVG 畫線就夠。React Flow 留給詳細頁既有的那張圖不動
- 新增 API 之外的伺服器路由。詳細頁走 hash 路由
- 刪掉 `#/specs` 規格頁。它還在，只是首頁不放入口（第 5 題）

---

## 3. Boundary Commitments

六塊。依賴順序：B1 → B2 → B3 → B4 → B5 → B6。

| | 塊 | 做什麼 | 依賴 |
|---|---|---|---|
| B1 | 位置推導 | server 算每一筆任務在哪一框、狀態、等了多久的起點；`Console` 加 `now` | — |
| B2 | 名詞定義 | server 從 `CONTEXT.md` 與 `CLAUDE.md` 讀定義，給一支 `GET /api/glossary` | — |
| B3 | 初始資料 | `seed/` 補到 Requirement 11 的涵蓋，加固定的 `now` | B1 |
| B4 | 詳細頁 | `#/task/<編號>` 整頁，按鈕搬過來 | B1 |
| B5 | 工廠底層 | 詳細頁的收合區塊與 i | B2、B4 |
| B6 | 產線圖首頁 | 首頁換成產線圖，點任務進詳細頁 | B1、B3、B4 |

**為什麼 B4 在 B6 前面。** B6 拿掉首頁上每一筆任務的那張圖，按鈕跟著消失。B4 先把按鈕放進詳細頁，B6 合併時按鈕已經有地方去。反過來的話，B6 合併到 B4 合併之間，廠主沒有按鈕可以按。

**每一塊合併後 CI 還是綠的。** B1、B2 只加欄位與路由，前端不讀也不壞。B3 只動 `seed/` 與 `scripts/seed-verify.mjs`。B4、B5 加新頁，不動首頁。B6 才換首頁，並在同一塊改掉 `Home.test.tsx`。

---

## 4. Architecture

```mermaid
flowchart LR
  GH[GitHub] --> SRC[讀取來源]
  SEED[seed/] --> SRC
  DS[派工紀錄與結果] --> PL[B1 位置推導]
  SRC --> PL
  SRC --> RD[既有的讀路由]
  PL --> RD
  REPO[CONTEXT.md 與 CLAUDE.md] --> GL[B2 名詞定義]
  RD --> MAP[B6 產線圖]
  RD --> DT[B4 詳細頁]
  GL --> FB[B5 工廠底層]
  DT --> FB
  DT --> ACT[既有的按鈕元件]
  ACT --> AR[既有的動作路由]
  AR --> GH
```

| 方塊 | 說明 |
|---|---|
| 讀取來源 | 既有的 `src/server/source/`。不動 |
| 派工紀錄與結果 | `.factory/dispatch-state.json` 與 `.factory/dispatch-outcome.json`。seed 模式讀 `seed/` 底下同名的檔 |
| 既有的讀路由 | `GET /api/tasks`。每一筆 `Task` 多一個 `place` 欄位 |
| 既有的按鈕元件 | `src/web/actions/` 與 `ApprovalBar`。原樣搬到詳細頁 |
| 既有的動作路由 | 不動。送出前照舊用 `loadTask` 重算，不信畫面 |

控制台照舊不存狀態。新加的三樣都是每一次請求重算的。

---

## 5. File Structure Plan

| 檔案 | 新增或改 | 塊 |
|---|---|---|
| `src/shared/model.ts` | 改：加 `Place`、`Box`、`TaskState`、`GlossaryEntry`；`Task` 加 `place`；`Console` 加 `now` | B1、B2 |
| `src/server/line/place.ts`、`place.test.ts` | 新增 | B1 |
| `src/server/local/dispatch-outcome.ts`、`.test.ts` | 新增：讀派工結果 | B1 |
| `src/server/routes/read.ts` | 改：`toTask` 填 `place`；`/api/console` 填 `now` | B1 |
| `src/server/glossary/glossary.ts`、`.test.ts` | 新增 | B2 |
| `src/server/routes/read.ts` | 改：加 `GET /api/glossary` | B2 |
| `seed/issues.json`、`seed/pulls.json`、`seed/dispatch-state.json`、`seed/dispatch-outcome.json`、`seed/specs/` | 改或新增 | B3 |
| `seed/now.txt` | 新增：一行 ISO 8601 時間 | B3 |
| `scripts/seed-verify.mjs`、`.test.mjs` | 改：加 Requirement 11 的檢查 | B3 |
| `src/web/route.ts` | 改：加 `{ page: "task"; number }` | B4 |
| `src/web/detail/DetailPage.tsx` 與同目錄的 `Now.tsx`、`Walked.tsx`、`StationTabs.tsx`、`PullCard.tsx`、`ContainerSlot.tsx` | 新增 | B4 |
| `src/web/heading/Heading.tsx` | 新增：主標題加副標題 | B4 |
| `src/web/state/StateIcon.tsx`、`AgeBadge.tsx` | 新增：圓形狀態圖示與等待標籤 | B4 |
| `src/web/main.tsx` | 改：接 `task` 路由 | B4 |
| `src/web/detail/FactoryPanel.tsx`、`InfoButton.tsx`、`useGlossary.ts` | 新增 | B5 |
| `src/web/map/PipelineMap.tsx`、`layout.ts`、`StationList.tsx` | 新增 | B6 |
| `src/web/Home.tsx`、`Home.test.tsx` | 改：換成產線圖 | B6 |
| `src/web/styles.css` | 改：每一塊各自加 | B4、B5、B6 |

`src/web/line/LineView.tsx` 留著。詳細頁的「走過的路」不用它（見 B4），但「各站做過的事」的分頁內容用 `StationPanel`。B6 之後首頁不再用 `LineView`；它要不要刪，留給之後一筆任務。見第 11 節。

---

## 6. Components & Interfaces

### B1 位置推導 — Full Block

它決定廠主一眼看到什麼，而「等廠主」漏一筆就是一道關卡沒人看。

**輸入：** 一筆任務的標籤、timeline、`computeWaiting` 的結果、這筆任務的 `spec.json`（有的話）、派工紀錄、派工結果。

**輸出：**

```ts
type Box =
  | "畫面分支" | "規格關卡" | "審查關卡" | "驗證關卡"
  | "入口" | "分辨" | "規格" | "實作" | "審查" | "驗證" | "上線" | "監控"
  | "補資訊" | "待決定" | "不做"
  | "異常";

type TaskState = "running" | "waiting" | "queued";

interface Place {
  box: Box;
  state: TaskState;
  since: string | null;   // 開始在這個狀態的時間。找不到就是 null
}
```

**框怎麼決定。** 由上往下，第一條成立的就是答案：

| | 條件 | 框 |
|---|---|---|
| 1 | 任務關了 | 不放（`place` 是 null） |
| 2 | `line.anomaly` 是 true | 異常 |
| 3 | 帶 `ui-branch` | 畫面分支 |
| 4 | 沒有狀態標籤 | 入口 |
| 5 | `fac-needs-spec`，且 `spec.json` 有一道 generated 而沒 approved | 規格關卡 |
| 6 | `fac-review-flagged` | 審查關卡 |
| 7 | `fac-evidence` | 驗證關卡 |
| 8 | `fac-needs-info` | 補資訊 |
| 9 | `fac-needs-decision` | 待決定 |
| 10 | `fac-wont-do` | 不做 |
| 11 | 其他狀態標籤 | 派工表那個 skill 對到的站（`table.nodeOf`） |

上線與監控兩框在 v1 一定是空的：沒有任何標籤指向它們，上線完任務就關了。框照畫，副標題寫「0 筆」。

`fac-review-flagged` 放審查關卡，因為風險說明標了點，就是要廠主看的那一刻。派工照樣對它叫驗證站；那一輪如果正在跑，狀態是 running，框不變。

**狀態怎麼決定。** 依序：

| | 條件 | 狀態 |
|---|---|---|
| 1 | 跑中規則成立 | running |
| 2 | `line.waiting` 不是空的，或框是規格、審查、驗證三個關卡之一，或框是畫面分支 | waiting |
| 3 | 其他 | queued |

**跑中規則（第 4 題的回答）。** 派工起工人之前，先把 `<編號>` 的簽名寫進 `dispatch-state.json`；工人結束後，把同一個簽名與結果寫進 `dispatch-outcome.json`。所以：

> `dispatch-state[<編號>]` 等於這筆任務現在的簽名，而 `dispatch-outcome[<編號>].signature` 不等於它 —— 就是跑中。

簽名照 `dispatch.py` 的 `signature()` 組：沒有 `spec.json` 是標籤本身，有就是 `標籤|phase|三道記號`。既有的 `parseSignature` 拆得開，B1 加一支反過來組的函式，兩邊用同一組測試資料對照。

已知的破口：派工在工人跑到一半被殺掉，outcome 不會寫，這一筆會一直顯示跑中。第 11 節第 2 題。

**等多久的起點。**

| 狀態 | `since` 取什麼 |
|---|---|
| waiting，框是規格關卡 | `spec.json` 的 `updated_at` 與現在這個狀態標籤最後一次貼上的時間，取晚的 |
| waiting，其他 | 現在這個狀態標籤最後一次貼上的時間。沒有狀態標籤（畫面分支）就取 `ui-branch` 最後一次貼上的時間 |
| running、queued | 同上，只當排序用，畫面不顯示 |
| 找不到那一筆標籤事件 | null。畫面寫「不知道等多久」，排在等廠主的最後面 |

**`Console.now`。** github 模式是 server 處理這次請求的時間。seed 模式是 `seed/now.txt` 的那一行，讀不到或不是 ISO 8601 就啟動失敗。前端算「等了多久」只用 `now - since`，不讀瀏覽器的時鐘。

**邊界條件。**

- 兩個狀態標籤：`line.anomaly` 已經是 true，走第 2 條，不猜放哪一框
- `ui-branch` 與 `fac-needs-spec` 同時在：第 3 條先，放畫面分支
- `dispatch-state.json` 或 `dispatch-outcome.json` 讀不到：當成沒有紀錄，不跑中。不讓整個讀路由失敗
- `spec.json` 解析失敗：當成沒有 spec，第 5 條不成立，落到第 11 條規格站

### B2 名詞定義 — Full Block

它讀 repo 的檔案，路徑寫錯就讀到別的東西。

**來源。** github 模式讀設定檔 `local_path` 底下的 `CONTEXT.md` 與 `CLAUDE.md`。seed 模式讀控制台自己那一份 repo 根目錄底下的兩份檔案。兩份都是固定檔名，不接受任何從請求來的路徑。

**解析規則。**

| 來源 | 認什麼 | 拿什麼當詞 | 拿什麼當定義 |
|---|---|---|---|
| `CONTEXT.md` | `### 中文 (english)` 的標題 | 中文與 english 各一個詞，同一條定義 | 標題下到下一個標題之間，第一段文字。去掉 `_避免_` 那一行 |
| `CLAUDE.md` | 表格的列，第一格是一個用反引號包起來的 `fac-` 開頭詞 | 那個詞。`a` ／ `b` 寫在同一格的拆成兩個 | 同一列的第二格 |

一個詞在兩份都有，用 `CONTEXT.md` 的。

**介面。**

```ts
interface GlossaryEntry { term: string; definition: string; source: "CONTEXT.md" | "CLAUDE.md" }

// GET /api/glossary
type GlossaryResponse =
  | { status: "ok"; entries: GlossaryEntry[]; missing: string[] }   // missing：讀不到的那一份檔名
  | { status: "unreadable"; reason: string };                       // 兩份都讀不到
```

每一次請求重讀，不快取。兩份檔案加起來不到 100 KB。

**「工廠底層」要查的詞。** 狀態標籤與類型標籤的名字、八站的中文名、skill 名稱、「站」「關卡」「工人」「廠主」「派工」。skill 名稱在 `CLAUDE.md` 的八站表裡，第一格不是反引號包的詞，所以照上表**查不到**。查不到就照 Requirement 9 第 5 條寫「這個詞還沒有定義」，不另外補。第 11 節第 3 題。

### B3 初始資料 — Summary Only

照 Requirement 11 第 2、3 條補 `seed/`：每一排都有任務、實作框多到出現「＋N 筆」、等超過一天與超過 4 小時的各一筆、跑中與排隊各一筆、規格關卡、審查關卡、驗證關卡、補資訊各一筆等廠主、一筆 `ui-branch`。全部是合成的，不從真實任務複製。`seed-verify` 加對應的檢查，缺一項就失敗。`seed/now.txt` 固定一個時間，讓等待標籤每一次都長一樣。

### B4 詳細頁 — Full Block

按鈕全搬到這裡，不變量 5 到 10 由它守。

**路由。** `#/task/<編號>`。編號不是正整數、或 `/api/tasks` 裡沒有這一筆：整頁寫「找不到 #N」，加「回產線」。

**由上到下：**

| | 區塊 | 讀什麼 | 按鈕 |
|---|---|---|---|
| 1 | 回產線 | — | 一個連結，`href="#/"`。鍵盤用 Tab 與 Enter |
| 2 | 頂端 | `Task`、`place`、`now` | 無 |
| 3 | 現在 | `place.box` 決定內容，見下表 | 見下表 |
| 4 | 工廠底層 | B5 | 無 |
| 5 | 走過的路 | `line.edges` 與 `line.stations` | 無 |
| 6 | 各站做過的事 | `line.stations`，一站一個分頁，內容是 `StationPanel` | `StationPanel` 原本帶的那些 |
| 7 | PR | `pulls` | 無。合併在「現在」 |
| 8 | 關係 | 既有的 `relations/` 元件 | 無 |
| 9 | 容器 | 無 | 無。只寫「容器狀態與 log 在 #59」 |

**「現在」放什麼。**

| 框 | 內容 | 按鈕 |
|---|---|---|
| 規格關卡 | 等核准的那一道文件全文 | 那一道的 `ApprovalBar` |
| 審查關卡 | 每一個開著的 PR 的風險說明 | `ReviewPanel` |
| 驗證關卡 | 每一個開著的 PR 的證據，展開 | `Merge`，它自己在沒有證據時不畫 |
| 補資訊 | 分辨站的提問 | `Triage` |
| 待決定 | 分辨站的判斷 | `Triage` |
| 實作、上線、監控 | 一句話：工人在做或排隊 | 無 |
| 其他 | 一句話：在哪一站、跑中或排隊 | 無 |

「退回上一個標籤」（`StepBack`）放在「現在」最下面，每一框都有。

**不會一個按鈕出現兩次。** `StationPanel` 原本在審查、驗證、分辨分頁裡也畫 `ReviewPanel`、`Merge`、`Triage`、`StepBack`。詳細頁傳一個新參數 `actions={false}` 給它，分頁裡只顯示紀錄。`StationPanel` 的預設值維持 `true`，B6 之前的首頁行為不變。這是 `StationPanel` 唯一的改動。

**走過的路。** 不用 React Flow。把 `line.stations` 中 `visited` 的站，照 `line.edges` 走過的順序排成一列方塊。一個節點第二次出現就畫成深色虛框，標「退回後」。副標題「N 站 · 退回 M 次」，M 是重複出現的次數。

**頂端。** 大的 `StateIcon`、`#編號 標題`、框名、狀態文字、狀態標籤、`AgeBadge`。

**`Heading`。** 兩個必填的 prop：`title`、`sub`。這一筆新加的每一個標題都用它。不給 `sub` 型別檢查就不過，第 7 條靠這個守。

**`StateIcon` 與 `AgeBadge`。** 都同時輸出圖示與文字。`AgeBadge` 依 `now - since`：一天以上深色、4 小時以上淺橘、其他灰色；`since` 是 null 寫「不知道等多久」。顏色的對比照既有的 `contrast.test.ts` 那一套，亮暗兩種模式都測。

### B5 工廠底層 — Summary Only

一個 `<details>` 式的收合區塊，預設收起來，收起來時只佔一行。展開後六列：狀態標籤、類型標籤、站、現在的 skill、下一個 skill、誰在動。

- 現在的 skill：派工表對現在標籤的那一格。那一格是 `None`，寫備註（例如「等廠主決定」）
- 下一個 skill：從現在的站沿 `REQUIRED_EDGES` 往前一步（不算回頭的路），對到的站的 skill。有兩條就寫「A 或 B」
- 誰在動：running 寫「工人」，waiting 寫「廠主」，queued 寫「派工」

每一列右邊一個 `InfoButton`：是一顆 `<button aria-expanded>`，點了在那一列下面展開定義，再點收起來。定義從 `GET /api/glossary` 查；查不到、讀不到各照 Requirement 9 第 5、6 條寫。展開、收起、點 i 都只改元件自己的 state，不打任何 API 以外的請求，也不打動作路由。

### B6 產線圖首頁 — Summary Only

`layout.ts` 寫死每一個框的 x、y、寬、高、最多放幾筆，數字照 `ui/pipeline.dc.html`。`layout.test.ts` 檢查 Requirement 2 第 2 到第 4 條的大小順序，與每一個 `Box`（除了異常）都有一格。

框裡的任務照 running、waiting、queued 排；waiting 照 `since` 由早到晚。放不下的收成「＋N 筆」按鈕。點框名或「＋N 筆」，在圖下面列出那一框全部任務。框裡有 waiting 的任務，整個框是橘色底，副標題寫「N 筆等你」。

線用一張 SVG，畫 `REQUIRED_EDGES` 對應的框與框之間的線；關卡框與它的站之間畫一條短線。線是裝飾，`aria-hidden`。

圖上的每一筆任務是一個 `<a href="#/task/<編號>">`，沒有別的按鈕。首頁頂端照舊放「開新任務」與「跑一輪派工」。異常框不在三排裡，放在圖的上面，有才畫。

關掉的任務不在圖上。圖下面放一個「關掉的 N 筆」按鈕，點了用同一個清單元件列出來。這是改版前首頁有、改版後不能丟的入口（Requirement 10 第 2 條：關掉的任務照樣看得到）。

---

## 7. Data Models

`src/shared/model.ts` 的改動：

| 模型 | 改動 |
|---|---|
| `Console` | 加 `now: string` |
| `Task` | 加 `place: Place \| null`。關掉的任務是 null |
| `Place` | 新增，B1 |
| `GlossaryEntry`、`GlossaryResponse` | 新增，B2 |

seed 的檔案：

| 檔案 | 改動 |
|---|---|
| `seed/now.txt` | 新增，一行 |
| `seed/dispatch-outcome.json` | 新增，形狀照 `.factory/dispatch-outcome.json` |
| 其他 | 只加資料，不改格式 |

不新增任何會寫入的東西。

---

## 8. System Flows

### 打開首頁

```mermaid
sequenceDiagram
  participant B as 瀏覽器
  participant S as server
  participant R as 讀取來源
  B->>S: GET /api/console 與 /api/tasks
  S->>R: 任務、PR、規格、timeline
  S->>S: 派工紀錄與結果
  S->>S: 每一筆算 line 與 place
  S-->>B: now、tasks
  B->>B: 照 place.box 放進框
```

| 步驟 | 說明 |
|---|---|
| 1 | 跟改版前同兩支 API |
| 2–3 | 派工結果是新讀的檔 |
| 4 | `place` 用到 `line`，所以在 `deriveLine` 之後算 |
| 5 | 前端不自己判斷框，只照 `place.box` 放 |

### 在詳細頁核准一道規格

```mermaid
sequenceDiagram
  participant B as 瀏覽器
  participant S as server
  participant G as GitHub
  B->>B: 點任務，進 #/task/N
  B->>S: GET /api/specs/<feature>
  S-->>B: 那一道全文與 sha
  B->>S: 核准，帶 sha
  S->>S: 重讀，sha 不同就回「文件已經改過」
  S->>G: commit spec.json
  S-->>B: 成功或失敗原文
```

| 步驟 | 說明 |
|---|---|
| 2–3 | 既有的規格路由，不動 |
| 4–7 | 既有的 `ApprovalBar` 與動作路由，不動 |

### 點 i

| 步驟 | 說明 |
|---|---|
| 1 | 詳細頁載入時打一次 `GET /api/glossary` |
| 2 | 點 i 只在前端查那一次的結果 |
| 3 | 沒有任何寫入 |

---

## 9. Testing Strategy

| 塊 | 測什麼 | 怎麼測 |
|---|---|---|
| B1 | 框決定表的每一列各一筆，加四條邊界條件 | Vitest，`place.test.ts` |
| B1 | 跑中規則：簽名相同沒結果、簽名相同有結果、簽名不同、檔案讀不到 | Vitest |
| B1 | 組出來的簽名與 `parseSignature` 拆開的一致 | Vitest，同一組資料 |
| B1 | seed 模式的 `now` 是 `seed/now.txt` | Vitest，`routes.read.test.ts` |
| B2 | 兩份檔案各解析一個真的片段、`／` 拆兩個、`_避免_` 去掉、兩份都有用 `CONTEXT.md` | Vitest，用寫在測試裡的片段 |
| B2 | 一份讀不到回 `missing`、兩份讀不到回 `unreadable` | Vitest |
| B3 | `seed-verify` 對 Requirement 11 每一項各一個缺的情況會失敗 | Vitest，`seed-verify.test.mjs` |
| B4 | 「現在」表的每一列：該出現的按鈕出現、不該出現的沒有 | Testing Library |
| B4 | 不變量 6、7、8、10：沒證據沒合併按鈕、證據展開、核准旁有全文、實作上線監控只有 StepBack | Testing Library |
| B4 | 一顆按鈕不出現兩次 | Testing Library，數 `role=button` 的名字 |
| B4 | 每一個 `Heading` 有兩行 | 型別檢查加一條測試 |
| B4 | `AgeBadge` 三種顏色在亮暗兩種模式的對比 | 既有 `contrast.test.ts` 的做法 |
| B5 | 預設收起來、展開六列、i 用鍵盤開關、查不到與讀不到的字 | Testing Library |
| B5 | 展開與點 i 不打動作路由 | 攔 `fetch`，只准 `/api/glossary` |
| B6 | 大小順序、每一框都有格子 | Vitest，`layout.test.ts` |
| B6 | 排序、「＋N 筆」、橘色底、清單、圖上沒有動作按鈕 | Testing Library |
| B6 | 首頁只剩「開新任務」與「跑一輪派工」兩顆動作按鈕 | Testing Library |
| 全部 | CSP、`check:secrets`、`build` | 既有 CI |

驗證站的證據：

| 證據 | 哪一塊開始有 |
|---|---|
| 詳細頁四種「現在」的截圖：規格、審查、驗證、補資訊 | B4 |
| 「工廠底層」收起與展開、點開一個 i | B5 |
| 產線圖全圖、點「＋N 筆」、點一筆進詳細、回產線 | B6 |
| 同上，深色模式各一張 | B6 |

`.factory/contract.json` 的 `allowance` 維持空的：時間在 seed 模式是固定的。

---

## 10. Integration & Migration Notes

| 順序 | 合併 | 合併後廠主看得到什麼 |
|---|---|---|
| 1 | B1 | 沒有變化。`/api/tasks` 多了欄位 |
| 2 | B2 | 沒有變化。多一支 API |
| 3 | B3 | 預覽的首頁多了幾筆任務 |
| 4 | B4 | 首頁照舊。手動打 `#/task/N` 看得到詳細頁 |
| 5 | B5 | 詳細頁多了「工廠底層」 |
| 6 | B6 | 首頁換成產線圖 |

沒有資料遷移：控制台不存資料。

生產（廠主的筆電）要讀 `.factory/dispatch-outcome.json`。檔案不在就當沒有，不會壞。

---

## 11. Open Questions / Risks

| | 題目 | 這一版怎麼做 | 風險 |
|---|---|---|---|
| 1 | `LineView` 要不要刪 | B6 之後首頁不用它，留著不刪 | 留一份沒人用的元件。刪它是另一筆任務 |
| 2 | 派工被殺掉，那一筆會一直顯示跑中 | 照 B1 的規則，不另外判斷 | 廠主看到跑中，其實沒有工人。要修就要碰 `.factory/dispatch.py`，那是共用層，走外迴圈 |
| 3 | skill 名稱查不到定義 | 照 Requirement 9 第 5 條寫「還沒有定義」 | 剛上手的廠主最想查的就是 skill。要查得到，要麼把 skill 名稱加進 `CONTEXT.md`（廠主決定），要麼 B2 多認一種表格（改這一份 design） |
| 4 | `fac-review-flagged` 放審查關卡 | 照定版畫面 | 派工對它照樣叫驗證站，所以它可能同時是「等你」又在跑。狀態顯示跑中，框還是審查關卡 |
| 5 | 異常的任務不在三排 | 放圖上面的一條 | 定版畫面沒有畫這一塊 |
| 6 | 關掉的任務入口 | 圖下面一顆「關掉的 N 筆」 | 定版畫面沒有畫，是為了 Requirement 10 第 2 條加的 |

第 5、6 題是定版畫面沒畫、這一份補上的。廠主核准 design 時一起看。

---

## 12. Requirements Traceability

| 驗收條件 | 塊 |
|---|---|
| 1.1–1.5 三排與各框 | B6 |
| 1.6 任務放進所在的框 | B1、B6 |
| 1.7 `ui-branch` | B1 |
| 1.8 分支與回頭的線 | B6 |
| 1.9 點了才有詳細 | B6 |
| 2.1–2.6 大小與位置固定 | B6 |
| 2.7–2.8 ＋N 筆與清單 | B6 |
| 3.1–3.2 狀態圖示與文字 | B1、B4（`StateIcon`）、B6 |
| 3.3–3.4 排序 | B1（`since`）、B6 |
| 3.5–3.7 等待標籤 | B1、B4（`AgeBadge`） |
| 3.8 橘色底 | B6 |
| 3.9 每一站的圖示 | B6 |
| 4.1–4.6 整頁詳細與回產線 | B4、B6 |
| 5.1、5.3 首頁只有兩顆按鈕 | B6 |
| 5.2、5.4 按鈕只在詳細頁、事件不變 | B4 |
| 5.5–5.9 不變量 6 到 10 | B4 |
| 6.1–6.15 詳細頁的內容 | B4 |
| 7.1–7.4 主標題加副標題 | B4（`Heading`）、B5、B6 |
| 7.5–7.7 不只靠顏色、亮暗 | B4、B6 |
| 8.1–8.9 工廠底層 | B5 |
| 9.1–9.3、9.5–9.7 i | B5 |
| 9.4 定義從 repo 讀 | B2 |
| 10.1–10.7 既有的保證 | 每一塊各自守；B6 的「關掉的 N 筆」守 10.2 |
| 11.1–11.3 預覽涵蓋 | B3 |
| 11.4 容許清單 | B1（`now`）、B3（`now.txt`） |

| 塊 | 對到的驗收條件 |
|---|---|
| B1 | 1.6、1.7、3.1、3.3–3.7、11.4 |
| B2 | 9.4 |
| B3 | 11.1–11.4 |
| B4 | 3.1、3.2、3.5–3.7、4.1–4.6、5.2、5.4–5.9、6.1–6.15、7.1–7.7 |
| B5 | 7.1–7.4、8.1–8.9、9.1–9.3、9.5–9.7 |
| B6 | 1.1–1.9、2.1–2.8、3.1–3.4、3.8、3.9、4.1、5.1、5.3、7.1–7.7、10.2 |

每一條驗收條件都對到一塊，每一塊都對到驗收條件。
