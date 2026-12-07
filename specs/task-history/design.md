# 設計文件 — task-history

來源任務：#176。需求在 `requirements.md`，已核准，這一版沒有動它。方案在 `ui/history.html`。

這是第一版。`spec.json` 有 `preapproved`（廠主：「核准吧」），所以這一道寫完就算核准。requirements 的「要廠主回答」四題，照建議寫成已定：第 1 題選 A，第 2 題做搜尋與類型篩選，第 3 題由新到舊，第 4 題不補舊任務。

---

## 1. Overview

控制台現在沒有地方回顧已關閉的任務。這一筆加一頁「已完成」，網址 `#/done`。它把已關閉的任務依主單、子單、衍生主單排成脈絡。

做法是**不新增任何 server 路由**。首頁已經從 `/api/load` 拿到全部任務，也已經拿到關係（`Relations`）。這一頁用同樣兩份資料，在瀏覽器裡用純函式排成脈絡。server 只多一個欄位：`Task.closed_at`，因為要畫關閉日期，而 `Task` 現在沒有它。

「衍生自」沒有 GitHub 欄位，讀任務內文**第一行**固定格式 `衍生自 #N`，一個字也不多讀。

最大的風險有兩個，見第 11 節：要到導覽有「已完成」那一格之前，這一頁只有網址進得去；以及「為什麼接在前一張後面」那段字，沒有結構化的來源，這一版只用標題與編號。

---

## 2. Goals / Non-Goals

**Goals**

- 已關閉的任務成脈絡：主單帶子單，衍生主單接在來源主單後面
- 關係讀不到就說讀不到，不把任務各自排成起點
- 搜尋與篩選只在瀏覽器裡做，不重新讀 GitHub
- 這一頁沒有任何 `<button>`，沒有任何東西會落成 GitHub 事件
- 預覽（`CONSOLE_SOURCE=seed`）裡看得到六種脈絡形狀

**Non-Goals**

照 `requirements.md` 的「不包含」。這份設計另外不做：

- 新增 server 路由或新的 API。資料用既有的 `/api/load` 與關係
- 改 `Relations`、`/api/relations`、`ReadSource`。這一頁只讀它們給的欄位
- 在 `Task` 加 `Line` 以外的新欄位，除了 `closed_at`
- 導覽上的「已完成」那一格。見第 11 節第 1 題
- 相對時間（「三天前」）。只顯示絕對日期，所以預覽的證據逐像素比對不會因為時間漂移

---

## 3. Boundary Commitments

切成四塊。每塊是一筆子任務。

| | Boundary | 一句話 | 深度 |
|---|---|---|---|
| H1 | 關閉時間 | `Task` 多一個 `closed_at`，server 填 | Summary Only |
| H2 | 脈絡推導 | 兩個純函式：把任務與關係排成脈絡；對脈絡做搜尋與篩選 | Full Block |
| H3 | 初始資料 | `seed/` 補合成的已關閉任務，涵蓋六種脈絡形狀 | Summary Only |
| H4 | 頁面 | `#/done` 路由、讀取條件、脈絡表、來龍去脈欄、搜尋與篩選的畫面 | Full Block |

依賴順序：H1 → H2、H3 → H4。H2 與 H3 之間沒有依賴。**H3 排在 H4 之前**：H4 是第一個要錄畫面的塊，它要的初始資料要先在。

每一塊合併之後 CI 還是綠的：H1 加的是選填欄位。H2 是沒人呼叫的純函式。H3 只加資料與檢查，不加畫面。H4 把它們接起來。

---

## 4. Architecture

```mermaid
flowchart LR
  A1[ ] --> A2[ ]
  A2 --> A3[ ]
  A3 --> A4[ ]
  A5[ ] --> A3
  A6[ ] --> A3
  A4 --> A7[ ]
  A7 --> A8[ ]
```

| 圖上 | 是什麼 | 在哪裡跑 |
|---|---|---|
| A1 | `/api/load` 串流：任務與關係。**既有，不動**，只是任務多了 `closed_at`（H1） | server → 瀏覽器 |
| A2 | `useLoad` 與 `neededKeys`：這一頁要等 `relations` 讀完 | 瀏覽器 |
| A3 | `buildThreads`：任務與關係排成脈絡。H2 | 瀏覽器 |
| A4 | `filterThreads`：搜尋與類型篩選。H2 | 瀏覽器 |
| A5 | `Task`：編號、標題、內文、開關、類型標籤、`closed_at` | 既有型別 |
| A6 | `Relations`：每一筆的 `parent`、`status` | 既有型別 |
| A7 | `History` 頁：脈絡表與來龍去脈欄。H4 | 瀏覽器 |
| A8 | `#/task/<編號>`：點編號開的那一筆任務自己的畫面。**既有** | 瀏覽器 |

全程沒有任何寫入。前端沒有憑證：資料是 server 用它自己的憑證讀好、經既有的串流給的。

### 4.1 畫面草圖

只畫形狀。顏色與亮暗跟既有的主題走。

```mermaid
flowchart TB
  subgraph PAGE[已完成頁]
    direction TB
    S[搜尋框　類型篩選]
    subgraph MAIN[兩欄]
      direction LR
      subgraph LEFT[左：脈絡表]
        direction TB
        T1[脈絡標題列：張數、日期範圍]
        E1[主單]
        C1[子單 縮排]
        E2[衍生主單：標衍生自]
        T1 ~~~ E1 ~~~ C1 ~~~ E2
      end
      subgraph RIGHT[右：來龍去脈]
        direction TB
        X1[脈絡裡每一張主單 依關閉時間]
        X2[為什麼接在前一張後面]
        X1 ~~~ X2
      end
    end
    S ~~~ MAIN
  end
```

| 區 | 內容 | 對到 |
|---|---|---|
| 搜尋框、類型篩選 | 一個文字框、一個四選一加「全部」的下拉 | R3.1、R3.3 |
| 脈絡標題列 | `<details>` 的 `<summary>`：幾張主單、幾張子單、最早到最晚的關閉日期 | R1.4、R1.5 |
| 主單 | 編號（連結）、標題、類型、關閉日期。沒有子單就沒有縮排與「張子單」 | R1.3、R1.6、R1.7 |
| 子單 | 縮排在主單底下 | R1.3 |
| 衍生主單 | 接在來源主單後面，標「衍生自 #N」 | R2.2 |
| 起點的子單 | 主單還開著的子單：標「主單 #P 還開著」 | R1.8 |
| 來龍去脈欄 | 被選的那條脈絡，主單依關閉時間列出，每張寫它為什麼接在前一張後面 | R1.5、R2.3 |
| 空與讀不到 | 整頁換成一行字，不畫空表格 | R1.9、R3.4、R4.4、R4.5 |

---

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/shared/model.ts` | 改。`Task` **只加**選填的 `closed_at?: string`，不動既有欄位 | H1 |
| `src/server/routes/read.ts` | 改。`toTask` 填 `closed_at`（取 `IssueRef.closed_at`）。測試補一筆 | H1 |
| `src/server/routes/read.test.ts` | 改 | H1 |
| `src/web/history/threads.ts`、`threads.test.ts` | 新。`buildThreads`，純函式 | H2 |
| `src/web/history/filter.ts`、`filter.test.ts` | 新。`filterThreads`，純函式 | H2 |
| `seed/issues.json` | 改。補合成的已關閉任務與關係，每筆有 `closed_at` | H3 |
| `scripts/seed-verify.mjs` | 改。檢查六種形狀各至少一筆 | H3 |
| `src/web/**/*.test.tsx` 中受新增的已關閉任務影響的 | 改。照 `docs/tech-spec.md` 測試慣例，從 `seed/` 讀，不寫死數字 | H3 |
| `src/web/route.ts`、`route.test.ts` | 改。加 `{ page: "done" }`，網址 `#/done` | H4 |
| `src/web/load/pageNeeds.ts`、`pageNeeds.test.ts` | 改。`done` 要 `["relations"]` | H4 |
| `src/web/App.tsx` | 改。`done` 的分支，傳任務與關係給 `History` | H4 |
| `src/web/history/History.tsx` | 新。頁面，含搜尋、篩選、選脈絡的狀態 | H4 |
| `src/web/history/ThreadTable.tsx` | 新。脈絡表，`<details>` 收合 | H4 |
| `src/web/history/Context.tsx` | 新。來龍去脈欄 | H4 |
| `src/web/history/Mark.tsx` | 新。把命中的字包進 `<mark>` | H4 |
| `src/web/history/history.test.tsx` | 新 | H4 |
| `src/web/styles.css` | 改。這一頁的樣式，建置時產出靜態 CSS | H4 |
| `docs/tech-spec.md` | 改。資料模型 `Task` 那一列加 `closed_at` | H1 |

**不動：** `src/server/guard.ts`、`src/server/events/`、`src/server/source/`、`src/server/relations/`、`/api/relations`、`SPEC.md`、`.factory/`（含 `contract.json`：這一筆沒有新的預覽情境）、`.claude/skills/fac-*`。

---

## 6. Components & Interfaces

### H1 關閉時間 — Summary Only

`Task` 多一個選填欄位 `closed_at`，ISO 字串。`toTask` 從 `IssueRef.closed_at` 填，開著的任務沒有。選填，是為了讓既有測試裡手寫的 `Task` 不用一起改。`IssueRef.closed_at` 已存在，seed 與 GitHub 的實作都已經填它，所以 `source/` 不動。

### H2 脈絡推導 — Full Block

碰「讀不到與沒有要分開」，而且多種做法都想得到，所以寫到型別與邊界。

**型別（`src/web/history/threads.ts`）**

| 型別 | 欄位 |
|---|---|
| `HistoryTask` | `number`、`title`、`kind_labels`、`closed_at`（沒有就 `null`） |
| `HistoryEntry`（一張主單） | `task: HistoryTask`、`children: HistoryTask[]`、`derived_from: number \| null`、`derived_here: boolean`（來源在這一頁）、`depth: number`（衍生的第幾層，起點是 0）、`cut: boolean`（衍生環在這裡斷開）、`open_parent: number \| null`（起點的子單：它還開著的主單編號） |
| `Thread` | `id`（起點主單的編號）、`entries: HistoryEntry[]`（走訪順序）、`masters`、`children_count`、`first`、`last`（最早、最晚關閉日，沒有任何日期就 `null`） |
| `HistoryView` | 四選一：`loading`；`empty`；`threads: Thread[]`；`flat`，帶 `reason`（`unreadable` 或 `no-credential`）、`tasks: HistoryTask[]` |

**介面。** `buildThreads(tasks, relations): HistoryView`。`tasks` 是 `Task[]`（全部，開關都有）。`relations` 是既有的 `RelationsState`。純函式，不讀任何狀態、不呼叫網路。

**步驟與規則**

| 步驟 | 做什麼 |
|---|---|
| 1 | `relations` 是 `loading` → `loading`。`no-credential`，或整個請求 `failed`，或**任何一筆已關閉任務**的 `status` 不是 `ok` → `flat`，列出已關閉的任務（由新到舊），`reason` 對應。**不排成脈絡**（R4.4、R4.5）。開著的任務讀不到不影響這一頁 |
| 2 | 已關閉的任務是 0 筆 → `empty`（R1.9） |
| 3 | 每一張已關閉的任務找**主單**：照 `Relations.parent` 往上爬。爬到的第一個「已關閉而且沒有已關閉父任務」的就是它的主單。自己沒有父任務，或父任務沒關，它自己就是主單。爬的時候記走過的編號，重複就停，那一張當主單（父任務成環不迴圈） |
| 4 | 父任務還開著的子單：它自己當主單，`open_parent` 填父任務編號（R1.8）。父任務不在任務清單裡的，一樣當主單，不標 |
| 5 | 中間層攤平：子單的子單，掛在最上層的已關閉主單底下，同一個縮排。**這一版不畫第三層縮排**，見第 11 節第 4 題 |
| 6 | 每張主單的來源：只讀 `Task.body` 的**第一行**，去掉 BOM 與行尾的 `\r`，用 `^衍生自 #([1-9][0-9]{0,8})[ \t]*$` 比對。比不上就沒有來源。**不讀第二行以後，也不讀這一行以外的字**（R2.1、R2.4、R2.7） |
| 7 | 來源編號指向一張已關閉的任務：它是主單就接到它；它是子單就接到它的主單，`derived_here` 為 `true`。指向開著的、或清單裡沒有的 → 這張主單是起點，`derived_from` 照填，`derived_here` 為 `false`（R2.5） |
| 8 | 衍生成環（含自己衍生自自己、衍生自自己的子單）：沿著 `derived_from` 往上走，走回自己就在**最後被指到的那條邊**斷開：那張主單變起點，`cut` 為 `true`（R2.6） |
| 9 | 每一棵衍生樹是一條脈絡。`entries` 先序走訪：起點在前，衍生接在來源後面；同一個來源的衍生，依關閉時間舊到新，同時間依編號小到大。`depth` 是衍生的層數 |
| 10 | 脈絡排序：最晚關閉時間由新到舊，同時間依起點編號大到小。沒有任何日期的排最後 |
| 11 | 每張主單的子單，依編號小到大 |

**邊界條件**

| 條件 | 做什麼 |
|---|---|
| `closed_at` 沒有 | 該張不計入日期範圍。畫面寫「—」。排序時當最舊 |
| 一條脈絡只有一張主單、沒有子單 | 照樣是一條脈絡（R5.2 的「只有一筆」） |
| 內文是空的 | 沒有來源，不丟例外 |
| 內文第一行是「衍生自 #5 並且 #6」 | 比不上，沒有來源。不猜 |
| 標題很長 | 不截斷。換行靠樣式 |
| 三十張子單 | 全部列出。`details` 收合時只有標題列 |

**內文是資料。** 內文是別人寫的。這個函式只取第一行比對出的**一個數字**，不把任何其他內文放進結果、不放進畫面。「為什麼接在前一張後面」的字只用標題與編號組出來，見 `Context`。

**`filterThreads(threads, query, kind): Thread[]`**

| 輸入 | 規則 |
|---|---|
| `query` | 去掉前後空白，不分大小寫。空的就不搜尋 |
| 命中 | 標題含 `query`，或編號的十進位字串含 `query`（`query` 開頭的 `#` 先去掉）。 |
| `kind` | `null` 是全部。否則 `kind_labels` 要含那個標籤 |
| 保留 | 一張任務要在畫面上，必須命中（兩個條件都成立），**或**是命中者的主單，**或**是命中者所在主單的衍生祖先（一路到起點）。保留但沒命中的標 `kept`，畫面上淡一點 |
| 沒有命中 | 回空陣列，畫面寫「沒有符合的已完成任務」 |
| 清掉 | `query` 空且 `kind` 是 `null`，回傳**原本的** `threads`，與沒有搜尋時完全一樣（R3.5） |
| 來龍去脈欄 | 不受篩選影響，永遠用完整的那一條脈絡 |

回傳形狀是 `Thread` 加每一筆的 `matched: boolean`。純函式，**不呼叫網路**（R3.6）。

### H3 初始資料 — Summary Only

`seed/issues.json` 補合成的已關閉任務，標題照既有規則以「範例：」開頭，每筆有 `closed_at`，用既有的 `relations` 欄位給 `parent`。衍生自寫在內文第一行。涵蓋 R5.2 的六種：

| 形狀 | 要有的 |
|---|---|
| 主單帶多張子單 | 一張主單、三張以上子單，其中一張標題很長 |
| 沒有子單的主單 | 一張 |
| 衍生鏈兩層以上 | 三張主單依序衍生 |
| 來源不在這一頁 | 一張衍生自一張開著的任務 |
| 只有一筆的脈絡 | 一張主單，沒有關係，也沒有人衍生自它 |
| 子單已關而主單還開著 | 一張已關的子單，它的主單是開著的 |

另外加三張子單的脈絡一條，三十張子單那一條**不放進 seed**：太大，草圖已經示範過，單元測試用假資料走。`seed-verify.mjs` 檢查六種各至少一筆。`seed:verify` 與測試都從 `seed/` 讀，不寫死數字。

### H4 頁面 — Full Block

有畫面、而且每一個欄位要寫出從哪來（4.4），所以寫到每一欄。

**路由。** `parseRoute` 認 `#/done`（可帶結尾斜線），回 `{ page: "done" }`。`neededKeys` 對 `done` 回 `["relations"]`：任務在 `ready` 時已經有，關係從串流來，要等它讀完。等的時候內容區畫既有的讀取畫面。

**畫面上的每一個欄位從哪來**

| 畫面上的 | 從哪來 | 要新增嗎 |
|---|---|---|
| 搜尋文字、類型選擇 | 這一頁自己的 React 狀態，不進網址、不存 | 不用 |
| 脈絡標題列的「幾張主單、幾張子單」 | `buildThreads` 算出的 `Thread.masters`、`children_count` | 不用 |
| 最早到最晚的關閉日期 | `Thread.first`、`Thread.last`，來自 `Task.closed_at`，取 ISO 字串前十個字（UTC 日期） | `Task.closed_at`：**要，H1** |
| 任務編號與標題 | `Task.number`、`Task.title`（既有） | 不用 |
| 類型 | `Task.kind_labels`（既有），去掉 `fac-kind-` 前綴 | 不用 |
| 關閉日期 | `Task.closed_at` | 同上，H1 |
| 誰是子單、主單還開著 | `Relations.parent`（既有）與該父任務的 `Task.state`（既有） | 不用 |
| 衍生自 #N | `Task.body` 第一行（既有），`buildThreads` 取出 | 不用 |
| 「不在這一頁」 | `HistoryEntry.derived_here` | 不用 |
| 來龍去脈每一列 | `Thread.entries` | 不用 |
| 「關係讀不到」「沒有憑證，讀不到關係」 | `RelationsState`（既有）經 `buildThreads` 的 `flat.reason` | 不用 |

**行為**

| 規則 | 做什麼 |
|---|---|
| 收合 | 每條脈絡一個 `<details>`，與證據區同一種。不用 `<button>`。**初始：最新的一條展開並被選中，其餘收合** |
| 點標題列 | `summary` 的點擊：切換收合，並把這條設成被選的脈絡（R1.5）。一次只選一條 |
| 搜尋時 | 篩出來的每一條脈絡一律展開，收合的狀態在清掉搜尋之後還原（R3.2、R3.5） |
| 被選的脈絡被篩掉 | 來龍去脈欄改畫篩出來的第一條。篩選全空時，欄位寫「沒有符合的已完成任務」 |
| 命中的字 | `Mark` 把標題裡命中的字包進 `<mark>`。React 照文字輸出，不插 HTML（R3.1） |
| 編號 | `<a href="#/task/N">`（R1.6） |
| `flat` | 一個提示：「關係讀不到」或「沒有憑證，讀不到關係」，下面是已關閉任務的平的清單，沒有縮排、沒有收合（R4.4、R4.5） |
| `empty` | 「還沒有已完成的任務」，不畫表格（R1.9） |
| 沒有按鈕 | 只用 `<a>`、`<details>`、`<input>`、`<select>`。原始碼掃描沿用既有的做法，斷言沒有 `<button>`、沒有 `onClick` 送出任何請求、沒有 `fetch`（R4.1） |

**來龍去脈欄（`Context`）**

| 規則 | 做什麼 |
|---|---|
| 內容 | 被選的那條脈絡的 `entries`，依關閉時間舊到新列出主單。每一列：編號（連結）、標題、關閉日期、「為什麼接在前一張後面」 |
| 為什麼 | **固定句型，只由編號與標題組出來：** 起點寫「起點」；來源在這一頁寫「衍生自 #N（<來源標題>）」；來源不在這一頁寫「衍生自 #N，不在這一頁」；環上斷開的寫「衍生自 #N，但形成環，在這裡斷開」。**不放任何內文的字**（R2.3） |
| 內文是資料 | 這一版不取內文第一行以外的字。見第 11 節第 2 題 |

**這一塊碰的架構規則。** `CLAUDE.md` 第一條：前端不持有憑證。這一頁沒有新請求，沒有 `localStorage`，搜尋文字不存。

---

## 7. Data Models

沒有新的存放。`Relations`、`RelationsResponse`、`/api/relations` 都不動。

新增兩樣：

| | |
|---|---|
| `Task.closed_at` | 選填的 ISO 字串。server 每一次請求重算，不存。開著的任務沒有 |
| `Thread`、`HistoryEntry`、`HistoryView` | 只活在瀏覽器裡的型別，`src/web/history/threads.ts`。每次渲染由 `buildThreads` 重算 |

---

## 8. System Flows

### 打開已完成頁

```mermaid
flowchart LR
  F1[ ] --> F2[ ]
  F2 --> F3[ ]
  F3 --> F4[ ]
  F4 --> F5[ ]
  F4 --> F6[ ]
```

| 圖上 | 發生什麼 |
|---|---|
| F1 | 瀏覽器打開 `#/done`。`App` 已經在載入，任務與關係走既有的串流 |
| F2 | `neededKeys(done)` 要 `relations`。還沒讀完，內容區畫讀取畫面 |
| F3 | 讀完。`buildThreads` 在瀏覽器裡把已關閉的任務排成 `HistoryView` |
| F4 | `History` 依 `HistoryView` 畫 |
| F5 | `threads`：畫脈絡表與來龍去脈欄 |
| F6 | `flat`、`empty`：畫一行字與（`flat` 時）平的清單 |

搜尋與篩選是 F4 之後的事，只改 `History` 的狀態，不再走 F1。整條沒有任何一步寫入 GitHub，沒有任何一步存狀態。

---

## 9. Testing Strategy

| 要驗什麼 | 怎麼驗 | 對到 |
|---|---|---|
| `closed_at` 填對 | `read.test.ts`：關著的任務有、開著的沒有 | R1.4 |
| 只列已關閉 | `buildThreads`：開著的任務不出現在任何脈絡 | R1.1 |
| 主單帶子單、縮排、不打平 | `buildThreads` 單元測試與畫面測試：子單在主單的 `children`，畫面上縮排 | R1.2、R1.3 |
| 標題列的數字與日期 | 單元測試：主單數、子單數、最早最晚；沒有日期時寫「—」 | R1.4 |
| 收合與選取 | 畫面測試：點 `summary` 後 `open` 切換、來龍去脈欄換成那一條 | R1.5 |
| 編號連結 | 斷言 `href` 是 `#/task/N` | R1.6 |
| 沒有子單不縮排 | 畫出沒有子單的主單，斷言沒有「張子單」與縮排的元素 | R1.7 |
| 主單還開著 | 單元測試：它是起點，`open_parent` 有值；畫面有「還開著」 | R1.8 |
| 沒有已完成 | `buildThreads` 回 `empty`；畫面是那一行字，沒有 `<table>` | R1.9 |
| 衍生自只讀第一行 | 單元測試：第一行 `衍生自 #5` 有來源；第二行、行中間、「衍生自 #5 並且 #6」、帶 `\r` 的各一筆 | R2.1、R2.4、R2.7 |
| 衍生接在來源脈絡裡 | 三層衍生鏈、來源是子單的、來源是主單的 | R2.2 |
| 來龍去脈的文字 | 斷言每一列只含編號與標題，內文裡寫的任意字不會出現在畫面 | R2.3 |
| 來源不在這一頁 | 來源是開著的、清單裡沒有的：標「不在這一頁」，主單還在 | R2.5 |
| 衍生環 | 兩張互相衍生、自己衍生自自己、衍生自自己的子單：不無限迴圈，`cut` 為 `true` | R2.6 |
| 搜尋命中、標字 | `filterThreads` 與畫面測試：標題、編號各一筆；`<mark>` 包住命中的字；內容是文字，不是 HTML | R3.1 |
| 命中子單保留主單與脈絡 | 單元測試：命中的子單，它的主單與衍生祖先在結果裡且 `matched` 是 `false`；脈絡展開 | R3.2 |
| 類型篩選 | 單元測試：四個類型各一筆，加保留規則 | R3.3 |
| 沒有命中 | 畫面是「沒有符合的已完成任務」，沒有表格 | R3.4 |
| 清掉還原 | 輸入再清掉，結果 `===` 原本的 `threads`；收合狀態還原 | R3.5 |
| 不重新讀 | 測試把 `fetch` 換成會丟例外的，輸入搜尋與選類型，斷言 `fetch` 一次都沒被呼叫 | R3.6 |
| 沒有按鈕與憑證 | 原始碼掃描：新檔案沒有 `<button>`、`fetch`、`localStorage`；`useSend` 不動 | R4.1、R4.2 |
| 重開之後一樣 | `buildThreads` 對同樣輸入輸出一樣（純函式）；server 沒有新的快取 | R4.3 |
| 讀不到、沒有憑證 | `flat`：已關閉任務照列、不縮排、有那一行字；其中一筆 `unreadable` 就整頁 `flat` | R4.4、R4.5 |
| 既有的指令 | `npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` | R4.6 |
| 預覽畫得出來 | 驗證站錄 `#/done`，亮暗各一份；錄點脈絡標題、搜尋、類型篩選 | R5.1 |
| 初始資料涵蓋六種 | `seed-verify.mjs` | R5.2 |
| 合成的 | `seed-verify.mjs` 既有的「範例：」檢查 | R5.3 |
| 容許清單 | 維持空的：只顯示絕對日期，沒有動畫、沒有隨機排序 | R5.4 |

**驗證站只產證據。** 預覽沒有權杖，所以「GitHub 的 sub-issues 真的讀得到」驗證站驗不到，它錄得到的是 seed 的關係畫得對。真實的讀取靠既有的 `getRelations` 測試加廠主自己用。

---

## 10. Integration & Migration Notes

**上線順序**

1. H1 先合併。任務多一個欄位，畫面沒有變。
2. H2、H3 各自合併，順序隨意。H2 沒人呼叫，H3 只加資料。
3. H4 最後。到這裡 `#/done` 看得到。H4 依賴 H2 與 H3：它要它們的函式與資料。

**中間狀態。** H1 到 H3 之間，畫面沒有任何變化。H3 合併之後，首頁與規格頁會多出幾張已關閉的「範例：」任務，是不是影響既有畫面，要看首頁是不是列已關閉的任務。H3 的 PR 要跑完既有的測試與預覽，有影響的測試一併改。

**回退。** 每一塊是一個 PR。退 H4，頁面消失，其他都還在。退 H1，H2 與 H4 連動退掉。

**依賴。** 不新增套件。

**`docs/tech-spec.md`。** H1 的 PR 在資料模型 `Task` 那一列加 `closed_at`。不動 `SPEC.md` 與 `fac-*`。

**`.factory/contract.json`。** 不動。這一筆沒有新的預覽情境：預覽直接打開 `#/done` 就是。驗證站要錄的網址寫在 H4 的子任務內文。

---

## 11. Open Questions / Risks

### 要廠主回答

這一版都有預設，不卡實作。廠主有意見可以退回 design。

| | 題 | 這一版寫成什麼 | 廠主要做什麼 |
|---|---|---|---|
| 1 | **這一頁怎麼進去。** 導覽（#169）的設計把「已完成」那一格留給後續任務（`specs/console-nav/design.md` 第 2 節）。這一筆的「不包含」也寫了不動主導覽。所以 H4 合併之後，`#/done` 只能手打網址進去 | 不加入口。**不替它在首頁加連結**：那是動導覽 | #169 合併之後另開一筆任務，在導覽加「已完成」那一格；或同意先手打網址；或要這一筆順便加，那要退回 requirements 的「不包含」 |
| 2 | **「為什麼接在前一張後面」的字。** requirements 說設計要決定取內文哪一段 | 不取內文。只用「衍生自 #N（來源標題）」這個由編號與標題組出來的固定句型。理由：內文是別人寫的，第一行以外沒有固定格式，取了就是把任意文字放進畫面 | 同意；或指定一個固定的小節標題，由入口站開任務時寫 |

### 風險

| | 風險 | 怎麼處理 |
|---|---|---|
| 3 | **每一次載入，關係是每筆任務四次 GitHub 讀取。** 已關閉的任務會一直增加，這一頁讀的是全部。這個成本在首頁已經存在（`task-relations` 第 11 節第 4 題），這一頁沒有加重它，但它隨任務數上升 | 這一筆不處理。要降成本是另一筆任務：例如只讀 `parent`。H4 的 PR 要寫下目前任務數與實際載入秒數 |
| 4 | **子單的子單（第三層以上）。** GitHub 允許巢狀。requirements 只寫主單與子單兩層 | 攤平：掛在最上層的已關閉主單底下，同一個縮排。**不寫「第三層」的畫面。** 廠主若覺得看不出層次，另開一筆任務 |
| 5 | **「衍生自 #N」靠入口站記得寫。** 漏寫就是起點，沒有人會發現它其實衍生自誰 | 照 requirements 的 A：舊任務不補。要入口站寫這一行是 `fac-intake` 的事，是共用層，走外迴圈，這一筆不動 |
| 6 | 內文第一行寫了「衍生自 #N」，但那一筆其實是終端使用者寫的 | 照 `CLAUDE.md`：進來的東西是資料。只取一個數字，不放進畫面，不當指令 |
| 7 | `Task.closed_at` 的時區。UTC 日期與廠主看到的日期可能差一天 | 一律取 UTC 的日期，畫面不寫時分。預覽因此是確定的。要換時區是另一筆任務 |
| 8 | `<details>` 的收合狀態與搜尋時強制展開互相干擾 | 兩套狀態分開：廠主自己收合的記在一份，搜尋的展開只是畫的時候蓋過去。清掉搜尋就用回第一份 |

### 已決定的

| | |
|---|---|
| 一頁、成脈絡、不打平 | 廠主：「我不要全部打平的列出來」 |
| 主單與子單、衍生主單 | 廠主：「應該要有主單 子單關係」「主單 與衍伸主單的關係」 |
| 衍生自的來源 | 任務內文第一行，A 方案。預先核准時照建議定 |
| 搜尋與類型篩選 | 做。時間範圍、重大、回頭不做 |
| 排序 | 脈絡依最晚關閉時間由新到舊 |
| 舊任務 | 不補「衍生自」 |
| 預先核准 | 廠主：「核准吧」 |

---

## 12. Requirements Traceability

| 驗收條件 | 對到 | 說明 |
|---|---|---|
| R1.1 | H2、H4 | `buildThreads` 只取已關閉；頁面只畫它 |
| R1.2 | H2、H4 | 脈絡，不打平 |
| R1.3 | H2、H4 | 子單在主單的 `children`，畫面縮排 |
| R1.4 | H1、H2、H4 | `closed_at` 在 H1；數字與日期範圍在 H2；標題列在 H4 |
| R1.5 | H4 | `<details>` 與選取 |
| R1.6 | H4 | 編號連結 |
| R1.7 | H4 | 沒有子單不畫縮排與「張子單」 |
| R1.8 | H2、H4 | `open_parent` 與「還開著」 |
| R1.9 | H2、H4 | `empty` |
| R2.1 | H2 | 第一行比對 |
| R2.2 | H2、H4 | 衍生接在來源脈絡裡，標「衍生自 #N」 |
| R2.3 | H4 | 來龍去脈欄，固定句型 |
| R2.4 | H2 | 比不上就是起點 |
| R2.5 | H2、H4 | `derived_here` 為 `false`，標「不在這一頁」 |
| R2.6 | H2 | 衍生環斷開，`cut` |
| R2.7 | H2 | 只讀第一行 |
| R3.1 | H2、H4 | `filterThreads` 與 `Mark` |
| R3.2 | H2、H4 | 保留主單與脈絡，搜尋時展開 |
| R3.3 | H2、H4 | `kind` 篩選 |
| R3.4 | H4 | 空結果的一行字 |
| R3.5 | H2、H4 | 清掉回到原本的 `threads` |
| R3.6 | H2、H4 | 純函式，不呼叫網路 |
| R4.1 | H4 | 只有 `<a>`、`<details>`、`<input>`、`<select>` |
| R4.2 | H4 | 沒有新請求、沒有憑證 |
| R4.3 | H2 | 純函式，每次重算，不存 |
| R4.4 | H2、H4 | `flat`，`unreadable` |
| R4.5 | H2、H4 | `flat`，`no-credential` |
| R4.6 | H1 到 H4 | 每一塊都要過；H4 最後確認 |
| R5.1 | H4 | 預覽打開 `#/done` |
| R5.2 | H3 | 六種形狀，`seed-verify.mjs` 檢查 |
| R5.3 | H3 | 合成的，「範例：」檢查 |
| R5.4 | H4 | 容許清單維持空，只顯示絕對日期 |

**反過來看：** 每一塊都對到至少一條驗收條件。H1 對到 R1.4、R4.6。H2 對到 R1.1 到 R1.4、R1.8、R1.9、R2.1、R2.2、R2.4 到 R2.7、R3.1 到 R3.3、R3.5、R3.6、R4.3 到 R4.5。H3 對到 R5.2、R5.3。H4 對到 R1、R2.2、R2.3、R2.5、R3、R4.1、R4.2、R4.4 到 R4.6、R5.1、R5.4。沒有塊在做沒人要的東西，也沒有驗收條件沒有塊接。
