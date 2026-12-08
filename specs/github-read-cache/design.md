# 設計文件 — github-read-cache

## 1. Overview

控制台讀 GitHub 的那一層（`src/server/source/github.ts`）目前每一次呼叫都重打 GitHub，沒有任何快取。這一筆在它外面加兩層，並在畫面上加一個標示與一個入口：

1. 請求層：每個 GET 帶 ETag，GitHub 回 304 就沿用；同一時間同一個請求只發一次。
2. 分類快取層：把 `ReadSource` 的每一個方法歸進三類之一。前兩類用快取，第三類每次都讀線上。
3. 單筆 refresh 與「這是快取」的標示。

全部只在伺服器行程的記憶體裡。`SPEC.md` 與不變量的文字不動。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 不會再異動與可能異動的資料只讀一次 | 把快取寫進硬碟（requirements 範圍不包含） |
| 通常會異動的資料每次讀線上，但沒變不算額度 | 改 `.factory/dispatch.py` |
| 多個分頁同時重讀只打一次 GitHub | 改每 30 秒的間隔、背景分頁停止重讀 |
| 畫面不把快取假裝成剛讀到的 | 預覽（seed 模式）走快取 |
| 單筆任務 refresh | 一次作用在多筆的「全部刷新」（撞不變量 5） |

廠主在預先核准時說「全部照建議」，所以 requirements「要廠主回答」七題都照工人的建議答：記憶體、不自動過期、照內文分法、只做單筆 refresh、不做背景停讀、只證明行為不證明數字、不排優先序。

## 3. Boundary Commitments

| Boundary | 做什麼 | 可以獨立完成的理由 |
|---|---|---|
| A 請求層 | `OctokitLike` 外面包一層：ETag 條件式請求與同一時間同一個請求合併 | 只動 `OctokitLike` 這一個介面，不認識任務 |
| B 分類快取層 | 包住 `ReadSource`：三類、快取、reopen 改歸、失敗不存、refresh 方法、`cached_at` 的來源 | 只認識 `ReadSource`，用假 `ReadSource` 就能測 |
| C 接線與 refresh 路由 | `main.ts` 接上 A、B；`POST /api/tasks/:number/refresh`；`Task.cached_at` 進 `/api/tasks` 與 `/api/tasks/:number`；預覽情境 | 依賴 A、B 的介面 |
| D 前端標示與入口 | 任務詳細頁的快取標示與「重新讀取」按鈕 | 依賴 C 的欄位與路由 |

## 4. Architecture

```mermaid
flowchart LR
  R[routes] --> B[分類快取層]
  B --> G[github.ts]
  G --> A[請求層]
  A --> O[Octokit]
  O --> GH[(GitHub)]
```

| 方塊 | 說明 |
|---|---|
| routes | `/api/load`、`/api/poll`、`/api/tasks`、`/api/tasks/:number`、`/api/relations`，維持原樣，只換掉它們拿到的 `ReadSource` |
| 分類快取層 | 新增，包住 `ReadSource` |
| github.ts | 不改邏輯。它拿到的 `octokit` 換成請求層包過的那一個 |
| 請求層 | 新增，包住 `OctokitLike` |

seed 模式：`main.ts` 不包任何一層，照舊讀 `seed/`（Requirement 7 第 4 條）。

現有的 `poll/memo.ts` 是 `/api/poll` 專用的暫存，鍵是 `updated_at`。分類快取層做完之後，`/api/load` 與 `/api/poll` 兩條路都經過它，`memo.ts` 的三張表就是重複的。**這一筆不拆 `memo.ts`**：它有自己的測試與 `SETTLE_MS` 的規則，拆它是另一件事。兩層疊著不會錯，只是 `/api/poll` 的 PR 細節多一道快取。見第 11 節。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/server/source/conditional.ts` | 新增。請求層 | A |
| `src/server/source/conditional.test.ts` | 新增 | A |
| `src/server/source/cached.ts` | 新增。分類快取層 | B |
| `src/server/source/cached.test.ts` | 新增 | B |
| `src/server/source/types.ts` | 改。`ReadSource` 加選填的 `refresh`、`cachedAt`（見第 6 節） | B |
| `src/server/main.ts` | 改。接上 A、B | C |
| `src/server/routes/refresh.ts` | 新增。`POST /api/tasks/:number/refresh` | C |
| `src/server/routes/refresh.test.ts` | 新增 | C |
| `src/server/routes/read.ts` | 改。`toTask` 帶 `cached_at` | C |
| `src/server/app.ts` | 改。註冊 refresh 路由 | C |
| `src/shared/model.ts` | 改。`Task` 加 `cached_at?: string` | C |
| `seed/` 與 `src/server/source/seed.ts` | 改。預覽情境讓指定任務帶 `cached_at` | C |
| `.factory/contract.json` | 改。`preview.scenarios` 登記一條 | C |
| `src/web/` 任務詳細頁的元件與其測試 | 改。標示與按鈕 | D |

`.factory/contract.json` 在這裡列出，C 塊的子任務內文要寫明「改 `contract.json` 的 `preview.scenarios`」（見 4.5）。

## 6. Components & Interfaces

### A 請求層 — Full Block

碰 GitHub 的讀取，且有多種做法（ETag 在 Octokit 的 304 要自己接），所以寫到介面。

```
createConditionalOctokit(inner: OctokitLike): OctokitLike
```

| 規則 | 內容 |
|---|---|
| 只處理 `GET` | 其他方法原樣轉給 `inner`。`events/` 的寫入不經過這一層（它們用自己的 octokit），所以寫入永遠不被合併或帶條件 |
| 鍵 | `route` 加上排序後的全部參數（含 `page`、`per_page`、`headers`） |
| 帶 ETag | 同一個鍵之前回應過 `etag`，就在請求加 `headers["if-none-match"]` |
| 304 | Octokit 會把 304 當錯誤丟出（`status === 304`）。這一層接住，回上一次存的 `data`。其他錯誤原樣丟出，不存 |
| 200 | 存這一次的 `data` 與回應的 `etag`。回應沒有 `etag` 就不存 |
| 沒有上一次的 ETag | 不帶條件，發一般請求（Requirement 4 第 5 條） |
| 合併 | 同一個鍵已有一個還沒完成的請求，就回同一個 Promise。完成之後（成功或失敗）立刻從表裡拿掉，之後的請求重發（Requirement 5 第 2 條）。失敗時所有等它的請求拿到同一個錯誤（第 3 條） |
| 存放 | 兩張 `Map`，只在記憶體 |

邊界條件：

- `getDiff` 的 `headers: { accept: ... }` 是鍵的一部分，diff 與一般 PR 不會互相蓋掉。
- 回應 `data` 是 `Uint8Array` 或字串時照存；這一層不複製、不改內容，呼叫端不改它拿到的東西（目前的 `github.ts` 都是讀）。
- 這一層不看憑證，也不把 `data` 或 ETag 寫進日誌（Requirement 7 第 3 條）。

### B 分類快取層 — Full Block

決定什麼會被省掉，是這一筆的核心。

```
createCachedSource(inner: ReadSource, now: () => number): ReadSource & CacheControl

interface CacheControl {
  refreshTask(number: number, pullNumbers: number[]): void;   // 丟掉這一筆的快取，下一次讀線上
  cachedAt(number: number): string | undefined;               // 有值＝這一筆最近一次是從快取回的，值是當初讀 GitHub 的時間（ISO）
}
```

`ReadSource` 本身不改介面。`CacheControl` 是另外一份型別，只有包過的那個物件有。

三類對到方法：

| 類 | 資料 | 方法 | 快取的鍵 | 什麼時候丟 |
|---|---|---|---|---|
| 通常會異動 | 任務清單 | `listTasks` | 不快取 | —— 每次讀線上（經請求層，沒變是 304） |
| 通常會異動 | PR 清單 | `listPulls`、`listPullsLight` 的清單那一次 | 不快取 | —— |
| 通常會異動 | 開著的任務的時間線與關係 | `getTimeline`、`getRelations` | 不快取 | —— |
| 通常會異動 | 開著的 PR 的評論、review、CI | 清單裡 `state` 是 open 的那幾筆 | 不快取 | —— |
| 不會再異動 | 關掉的任務的時間線與關係 | `getTimeline`、`getRelations` | 任務編號 | 見下面「reopen」與 refresh |
| 不會再異動 | 已合併或已關閉 PR 的評論、review、CI | `listPulls` 與 `listPullsLight` 裡每一筆的細節 | PR 編號與 `updated_at` | `updated_at` 變了就是沒命中，重讀 |
| 不會再異動 | 規格檔案內容 | `listSpecFiles`、`listSpecFilesLight` 讀內容那一步 | blob `sha` | 不丟（內容由 sha 決定） |
| 不會再異動 | 證據檔案內容 | `readEvidence` 裡讀 blob 那一步 | blob `sha` | 不丟 |
| 可能異動 | 規格目錄樹、預設分支 | `listSpecFiles` 列目錄那一步、預設分支 | 固定一格 | 過了 `TREE_TTL_MS`，或 refresh，或控制台自己成功送出動作之後 |
| 不快取 | PR 差異、證據清單、PR 本身 | `getDiff`、`listEvidence`、`getPull` | —— | —— 這幾條不在 requirements 的分類裡，維持線上；請求層仍帶 ETag |

`TREE_TTL_MS` 是這一份設計定的，requirements 沒有給數字：**預設 5 分鐘**。它是 Requirement 2 第 2 條「沒有過期」的「過期」。見第 11 節。

reopen（Requirement 1 第 5 條）：

- `listTasks` 每次都讀線上。每一次回來，這一層記下每一筆的 `state`。
- 某一筆 `state` 是 open，就把它的時間線與關係的快取丟掉，之後它歸「通常會異動」。
- 某一筆在清單裡是 closed，它的時間線與關係才進快取。`getTimeline(n)` 被呼叫時，清單裡沒有 `n`（還沒讀過清單）或 `n` 是 open，一律讀線上、不存。

快取行為：

| 條件 | 做什麼 |
|---|---|
| 命中 | 回快取，不呼叫 `inner`，記下 `cachedAt` |
| 沒命中 | 呼叫 `inner`；成功才存，記 `cachedAt = undefined`；丟例外就不存、原樣丟出（Requirement 2 第 6 條） |
| `refreshTask(n, pulls)` | 丟掉 `n` 的時間線與關係，丟掉 `pulls` 裡每一個 PR 的細節，並清掉規格目錄樹那一格。**不影響別的任務。** 只丟、不讀；下一次讀才發請求 |

refresh 讀失敗時「保留 refresh 之前的快取」（Requirement 3 第 2 條）：`refreshTask` 不能先丟再讀。做法：`refreshTask` 只把那幾筆標成「下一次強制讀線上」，**讀成功才換掉**，讀失敗留著舊的。

`cachedAt(n)`：只看 `getTimeline(n)` 的最近一次。命中回當初存進去的時間，沒命中或通常會異動回 `undefined`。

邊界：

- 空的：從沒讀過的鍵就是沒命中。清單是空的就沒有任何任務被快取。
- 快取只放行程的記憶體。這一層沒有任何 `fs` 的匯入。

### C 接線與 refresh 路由 — Full Block

碰畫面上一個會改伺服器狀態的入口，所以寫清楚。

```
POST /api/tasks/:number/refresh   → 204，沒有 body
```

| 規則 | 內容 |
|---|---|
| 它是什麼 | 只丟那一筆的快取，**不送出任何 GitHub 事件**，不寫檔（Requirement 3 第 3 條）。不變量 3 的例外：只影響畫面本身 |
| 一次一筆 | 路徑只有一個編號，沒有批次的路由（Requirement 3 第 4 條） |
| 找不到那一筆 | 回 404 `找不到`，與其他路由一致 |
| seed 模式 | 路由存在，回 204，什麼都不做（沒有快取） |
| Host 與 Origin | 走現有的 `guard.ts`，與其他 POST 一樣 |
| 前端之後 | 前端收到 204 就重讀這一筆（呼叫 `GET /api/tasks/:number`）。重讀會讀線上並換掉快取 |

`Task.cached_at?: string`：

| 欄位 | 值 |
|---|---|
| `cached_at` | `cachedAt(n)` 有值才帶，ISO 字串。這一次讀線上的就不帶這個欄位（Requirement 6 第 2 條） |

預覽情境：預覽是 seed 模式，seed 模式不經過快取，所以預覽永遠沒有 `cached_at`，畫面上的標示錄不到。所以登記一條情境：seed 模式網址加 `?seed-cache=<任務編號>`，讓那一筆的 `/api/tasks` 回應帶 `cached_at`（固定一個假的過去時間）。只有 seed 模式才讀這個參數，github 模式連看都不看，與現有 `seed-fail` 一致。

### D 前端標示與入口 — Summary Only

任務詳細頁在 `cached_at` 有值時，顯示「快取．N 分鐘前讀」與一顆「重新讀取」按鈕；沒有 `cached_at` 時兩樣都不出現。按下去呼叫 refresh 路由，成功就重讀該筆任務；失敗顯示失敗與原文，畫面上留著按之前的內容。

**這一筆沒有出 `ui/` 方案。** requirements 已核准，而畫面只多一行字與一顆按鈕，放在任務詳細頁既有的標題列旁。放哪一格見第 11 節。

#### 畫面上的每一個欄位從哪裡來（4.4）

| 欄位 | 前端從哪拿到 |
|---|---|
| 是不是快取 | `Task.cached_at`。**新增**，`src/shared/model.ts` 加選填欄位（C 塊，第 5 節已列） |
| 多久以前讀的 | 同一個 `Task.cached_at` 與前端既有的現在時間（`PollResponse.now`） |
| 重新讀取的對象 | `Task.number`。既有 |

沒有別的欄位。

## 7. Data Models

| 模型 | 欄位 | 在哪 |
|---|---|---|
| `Task`（既有） | 加 `cached_at?: string` | `src/shared/model.ts` |
| 請求層的存放 | `Map<鍵, { etag: string; data: unknown }>` 與 `Map<鍵, Promise<unknown>>` | 記憶體，`conditional.ts` 內部 |
| 分類快取層的存放 | 關掉任務的時間線與關係 `Map<編號, { at: number; value }>`、PR 細節 `Map<編號, { updated_at, at, value }>`、blob `Map<sha, ...>`、目錄樹一格 `{ at, value }`、任務狀態 `Map<編號, 'open' \| 'closed'>` | 記憶體，`cached.ts` 內部 |

都不匯出、不序列化、不寫檔。

## 8. System Flows

打開控制台第一次與第二次（只重新整理分頁、伺服器沒關）：

```mermaid
sequenceDiagram
  participant W as 分頁
  participant S as 伺服器
  participant G as GitHub
  W->>S: /api/load
  S->>G: 清單
  S->>G: 關掉任務的時間線與關係、關掉 PR 的細節、規格檔
  S-->>W: 全部
  W->>S: /api/load（第二次）
  S->>G: 清單（帶 ETag，沒變是 304）
  Note over S,G: 關掉的任務、關掉的 PR、規格檔內容：不發請求
  S-->>W: 全部，其中有些標成快取
```

| 步驟 | 說明 |
|---|---|
| 第一次 | 全部讀線上，存下該存的 |
| 第二次 | 通常會異動的照讀、帶 ETag；前兩類命中，不發請求 |
| 兩個分頁同時 | 請求層看到同一個鍵還在飛，只發一次 |
| 按「重新讀取」 | `POST refresh` 丟那一筆；前端重讀；讀成功換新，失敗留舊 |

## 9. Testing Strategy

用假的 `OctokitLike` 與假的 `ReadSource`，**數請求次數**（requirements 第 6 題：證明行為，不證明絕對數字）。

| 驗什麼 | 怎麼驗 | 對到 |
|---|---|---|
| 第二次打開，關掉的任務、關掉的 PR、規格檔內容不再發請求 | 假 octokit 記每個路由被呼叫幾次，讀兩遍，第二遍那幾類是 0 | R2.1 |
| 通常會異動的每次都發 | 同上，清單類每遍都是 1 | R2.3 |
| 目錄樹未過期不發、過期後發 | 假的時鐘 | R2.2 |
| ETag 帶上、304 沿用、200 換新、沒有 ETag 不帶 | 假 octokit 回 200 帶 etag、再回 304 錯誤 | R4 |
| 同時兩個請求只發一次、完成後重發、失敗同一個錯 | 兩個 `Promise.all` 與一個會 reject 的假 octokit | R5 |
| 失敗不存 | 第一次丟錯，第二次成功，第二次要真的發請求 | R2.6 |
| reopen 改歸 | 清單先 closed 再 open，第二次時間線讀線上 | R1.5 |
| refresh 只丟那一筆、讀失敗留舊 | 兩筆都快取，refresh 一筆；讓重讀丟錯 | R3.1、R3.2 |
| refresh 路由沒有送事件、一次一筆 | 路由測試：沒有碰 `events/` 的寫入，且沒有批次路徑 | R3.3、R3.4 |
| 快取只在記憶體 | `cached.ts` 與 `conditional.ts` 沒有 `fs` 匯入（靜態檢查或測試掃匯入） | R2.4、R2.5、R4.4 |
| `cached_at` 有快取才帶 | `toTask` 測試兩種 | R6 |
| seed 模式不經過兩層 | `main.ts` 接線的測試：seed 模式拿到的 `ReadSource` 不是包過的 | R7.4 |
| 日誌不含快取內容 | 現有的日誌測試加一條：跑一次讀取後，日誌只含允許的欄位 | R7.3 |

前端：`cached_at` 有值時顯示標示與按鈕，沒有時不顯示；失敗時顯示原文。

驗證站（有畫面的那一塊 D）：預覽用 `?seed-cache=<編號>` 錄到標示與按鈕。

## 10. Integration & Migration Notes

上線順序就是 A → B → C → D。每一塊合併後 CI 都綠：A、B 新增模組與測試，沒人呼叫，不改行為；C 才接線，此時 `Task.cached_at` 開始出現但前端還不認，欄位選填，不會壞；D 才顯示。

沒有資料遷移。快取在記憶體，沒有格式要升級。

## 11. Open Questions / Risks

| # | 項目 | 這一份的決定 | 風險 |
|---|---|---|---|
| 1 | `TREE_TTL_MS` 的數字 | 5 分鐘 | requirements 沒給。太長：廠主在 GitHub 網頁上加了規格檔，控制台晚幾分鐘才看到；太短：省得少。控制台自己送出動作之後會清掉這一格，所以控制台自己改的不會看到舊的。要改數字是一行常數 |
| 2 | 「不會再異動」的關掉任務被留言、被新任務提到 | 不自動過期，只有 reopen、refresh、重啟會清 | 關掉的任務被提到（`mentioned_by`）是「可能異動」，requirements 第 1 條第 3 款把關係整個歸「不會再異動」。結果：關掉的任務的「提到它的」會舊，直到 refresh。畫面上有標示，廠主可以 refresh |
| 3 | 不變量 4 | 伺服器開著、只關分頁再開，看到的可能是快取 | 畫面標示是它的落點（R6）。這是 requirements 第 1 題的建議，廠主預先核准時照建議 |
| 4 | 與 `poll/memo.ts` 疊著 | 不拆 | 兩層快取各有一套鍵；`/api/poll` 的關掉 PR 細節同時在兩層。不會錯，只是兩處要一起改。拆掉要另開一筆 |
| 5 | 畫面沒有 `ui/` 方案 | 標示放任務詳細頁既有的標題列旁 | 廠主第一次看到版面是在證據。畫面只一行字與一顆按鈕，錯了一筆小任務可改 |
| 6 | 估計的次數沒有實測 | 不寫進驗收條件 | 上線後看額度才知道實際省多少 |
| 7 | 請求層的存放沒有上限 | 鍵是這個 repo 的路由與頁數，數量有限 | 約幾千個鍵，每個存一份回應；`/api/load` 的規模下是幾十 MB 以內。大到有問題時再加上限 |

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| R1.1 每種資料歸進三類 | B（第 6 節那張表） |
| R1.2 通常會異動的清單 | B |
| R1.3 不會再異動的清單 | B |
| R1.4 可能異動的清單 | B |
| R1.5 關掉變開著改歸 | B（reopen） |
| R2.1 不會再異動直接用快取 | B |
| R2.2 可能異動沒過期用快取 | B（`TREE_TTL_MS`） |
| R2.3 通常會異動每次發請求 | B（不快取），A（沒變是 304） |
| R2.4 只在記憶體 | A、B（沒有 `fs`） |
| R2.5 行程結束清空 | A、B（記憶體） |
| R2.6 失敗不存 | B、A |
| R3.1 refresh 丟那一筆並重讀 | B（`refreshTask`）、C（路由）、D（按鈕） |
| R3.2 refresh 失敗顯示原文並保留舊的 | B（讀成功才換）、D |
| R3.3 refresh 不送改狀態的動作 | C |
| R3.4 入口不一次作用兩筆以上 | C（路徑只有一個編號）、D |
| R4.1 帶 ETag | A |
| R4.2 304 沿用 | A |
| R4.3 新內容換新 ETag | A |
| R4.4 ETag 只在記憶體 | A |
| R4.5 沒有 ETag 不帶條件 | A |
| R5.1 同時只發一次 | A |
| R5.2 完成後重發 | A |
| R5.3 失敗同一個失敗 | A |
| R6.1 快取標示與多久 | B（`cachedAt`）、C（`cached_at`）、D |
| R6.2 線上的不標示 | B、C、D |
| R6.3 不把快取顯示成剛讀到 | C、D |
| R7.1 不改不變量文字 | 這一份不動 `SPEC.md`（第 5 節沒有它） |
| R7.2 不多持有憑證 | A、B 都在 server；C 只加 `cached_at`，不帶憑證 |
| R7.3 不寫進日誌 | A、B（不呼叫日誌） |
| R7.4 seed 模式不經過 | C（接線） |

反過來：A、B、C、D 每一塊都至少對到一條驗收條件。
