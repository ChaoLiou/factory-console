# 設計文件 — pipeline-standing

需求見 `requirements.md`（已核准）。畫面方案見 `ui/standing.html`。

## 1. Overview

首頁放著不動時，要自己跟上工廠現況。這一筆做四件事：

1. server 加一條輕量的重讀路由 `/api/poll`，讀得比打開控制台那一次便宜。
2. 前端每 30 秒打它一次，換掉圖、現況列、清單的資料，不整頁重載。
3. 前端自己算「現在」，讓等了多久放著也往前走。讀不到時留著舊畫面並標明。
4. 圖的右邊加「等你決定」清單，現況列放大，整頁縮放到 1920×1080 一屏放得下。

產品產線圖的框位置、大小、圖示不動。縮放只在圖外面包一層。

## 2. Goals / Non-Goals

| 做 | 不做 | 為什麼不做 |
|---|---|---|
| 首頁每 30 秒重讀，只讀 | 詳細頁、規格頁重讀 | 上面有輸入框，重讀會洗掉字（Requirement 1 第 8 條） |
| 讀不到時留舊畫面並標明 | 清空畫面 | 要廠主回答第 3 題的建議 |
| 重讀走記憶體裡的暫存，用 GitHub 給的時間戳驗證 | 把重讀結果存檔、存資料庫 | 控制台不存狀態 |
| 右欄清單、現況列、縮放 | 通知、重大、容器異常、關聯任務、主導覽、手機 | 見 `requirements.md` 範圍界定，各有任務 |
| 預覽造得出「變了」「讀不到」「很快往前走」 | 改合約宣告的 `up_command` 與 `address` | 預覽的起法不變 |

## 3. Boundary Commitments

五塊，依序 A → B → C → D → E，每一塊合併之後 CI 照樣綠。

| 塊 | 做什麼 | 前面要有 | 有畫面嗎 |
|---|---|---|---|
| A 輪詢讀取 | `/api/poll`、輕量讀取、暫存、預覽模擬參數 | 無 | 沒有。證據指向測試 |
| B 預覽情境與初始資料 | `seed/` 補長清單、跨 4 小時、很長的標題、兩個變化檔；`seed-verify` 加檢查 | A | 沒有。證據指向測試 |
| C 前端重讀與時鐘 | 重讀的狀態機、自己算的現在、頂端時間、舊畫面標示、合約的預覽情境與容許清單 | A、B | 有（頂端與橫幅） |
| D 右欄與現況列 | 「等你決定」清單、現況列、首頁順序、並排與堆疊 | C | 有 |
| E 版面適合螢幕 | 圖縮放、右欄高度與捲動 | D | 有 |

排序理由：

| 理由 | 說明 |
|---|---|
| B 在 C 之前 | C 的畫面要有「讀得到變化」「很多筆」「跨 4 小時」的初始資料才錄得到，不然驗證站只錄到空狀態（腳手架 #77） |
| A 在 B 之前 | B 的兩個變化檔由 A 的模擬參數讀 |
| D 在 E 之前 | E 縮放的是 D 排好的版面，兩者都改 `Home.tsx` 與 `styles.css`，不並行 |

## 4. Architecture

```mermaid
flowchart LR
  W[瀏覽器首頁] -->|每 30 秒 GET| P[/api/poll/]
  P --> R[輕量讀取]
  R --> M[(記憶體暫存)]
  R --> G[GitHub 或 seed]
  R --> L[動作紀錄目錄]
  W --> K[自己算的現在]
  K --> V[畫面]
  W --> V
```

| 圖上的字 | 意思 |
|---|---|
| W | 首頁的重讀狀態機。只在首頁開著時有 |
| P | 新路由。只讀，回 `PollResponse` |
| R | 讀任務清單、PR、規格檔案、每筆任務的時間線，再用既有的 `assembleTasks` 組成 `Task[]`。**不讀關係**，首頁不用 |
| M | 只在 server 行程的記憶體裡，重啟就沒了。鍵是 GitHub 給的時間戳或 sha，見 6.1 |
| G | GitHub 模式打 GitHub，`seed` 模式讀 `seed/` |
| L | 動作紀錄索引，本機檔案，每次重掃 |
| K | 前端的時鐘：最近一次 server 給的現在，加上收到之後經過的時間。不讀瀏覽器的日期時鐘 |
| V | 圖、現況列、清單。三者用同一份 `tasks` |

**暫存是這一筆唯一碰到既有規則的地方。** `read.ts` 與 `github.ts` 寫明「每一次請求重讀，不快取」。這一筆讓 `/api/poll` 用暫存，`/api/load`、`/api/tasks` 與其他路由不變。理由見 11 節第 1 題。

**重讀為什麼不能照打開控制台那一次的做法。** 一次完整讀取，每筆任務讀時間線，每筆任務讀關係（四次呼叫），每個 PR 讀三到四次，每個規格檔案讀一次內容。這個 repo 現在約 120 筆任務、39 筆開著，一次要數百次 GitHub 呼叫。每 30 秒一次，一小時 120 次，遠超 GitHub 每小時 5000 次的額度。

| 一次重讀 | 呼叫數 | 怎麼做到 |
|---|---|---|
| 任務清單 | 2 | 一頁 100 筆，約 120 筆兩頁。每次都重打 |
| 每筆任務的時間線 | 0 到 2 | 暫存，鍵是（任務編號，任務的 `updated_at`）。沒變就不打 |
| PR 清單 | 1 到 2 | 每次都重打 |
| 開著的 PR 的細節（review、留言、CI） | 每個 4 | 每次都重打。CI 狀態不會動 `updated_at`，不能暫存 |
| 已合併或已關的 PR 的細節 | 0 | 暫存，鍵是（PR 編號，PR 的 `updated_at`） |
| 規格檔案 | 2 加改動的檔案數 | 預設分支一次、`git/trees` 遞迴一次，拿到每個檔案的 sha；內容用 sha 暫存 |
| 關係 | 0 | 首頁不用，不讀 |

穩定狀態每次約 20 次（開著的 PR 三個時）。一小時約 2400 次，在 5000 之內。每多一個開著的 PR，一小時多 480 次，約到 8 個開著的 PR 用光額度。**要量一次**（9 節），超過就回頭問廠主。

超過額度時 GitHub 回 403 或 429，`/api/poll` 回 502，前端走 Requirement 1 第 5 條的舊畫面標示，30 秒後再試。畫面不會假裝是最新的。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/shared/poll.ts` | 新增。`POLL_INTERVAL_MS = 30000`、模擬參數的解析與範圍 | A、C |
| `src/shared/model.ts` | 改。加 `PollResponse` | A |
| `src/server/routes/poll.ts` | 新增。`/api/poll` | A |
| `src/server/poll/memo.ts` | 新增。暫存，三種鍵 | A |
| `src/server/poll/light-read.ts` | 新增。輕量讀取，回 `Task[]` 與缺口 | A |
| `src/server/poll/overlay.ts` | 新增。`seed` 模式的變化檔，包在 `ReadSource` 外面 | A |
| `src/server/source/types.ts` | 改。`IssueRef` 加選用的 `updated_at`；`PullInfo` 加選用的 `updated_at`；`ReadSource` 加選用的 `listSpecFilesLight(known)` | A |
| `src/server/source/github.ts` | 改。填 `updated_at`；實作 `listSpecFilesLight` | A |
| `src/server/source/seed.ts` | 改。填 `updated_at`（`seed/issues.json` 沒有時用 `created_at`）；實作 `listSpecFilesLight`（讀檔，不暫存） | A |
| `src/server/app.ts` | 改。註冊 `/api/poll` | A |
| `seed/issues.json`、`seed/pulls.json`、`seed/specs/` | 改。補資料 | B |
| `seed/poll/change.json`、`seed/poll/clear.json` | 新增。變化檔 | B |
| `scripts/seed-verify.mjs`、`scripts/seed-verify.test.mjs` | 改。加檢查 | B |
| `src/web/poll/usePoll.ts` | 新增。狀態機 | C |
| `src/web/poll/clock.ts` | 新增。自己算的現在 | C |
| `src/web/poll/StaleBanner.tsx` | 新增。舊畫面的橫幅 | C |
| `src/web/poll/UpdatedAt.tsx` | 新增。頂端的最後更新時間與間隔 | C |
| `src/web/time.ts` | 改。加 `formatClock`（只有時與分，UTC） | C |
| `src/web/App.tsx` | 改。首頁那一支用 `usePoll` 的結果；其他頁不用 | C |
| `src/web/Shell.tsx` | 改。內容區頂端多放 `UpdatedAt`（只有首頁） | C |
| `.factory/contract.json` | 改。`preview.scenarios` 加三條、`allowance` 加一條 | C |
| `src/web/Home.tsx` | 改。順序、現況列、並排 | D |
| `src/web/standing/WaitingList.tsx` | 新增。右欄清單 | D |
| `src/web/standing/StatusRow.tsx` | 新增。現況列 | D |
| `src/web/map/PipelineMap.tsx` | 改。匯出 `waitingTasks`；圖外面包縮放層（E） | D、E |
| `src/web/standing/ScaledMap.tsx` | 新增。縮放層 | E |
| `src/web/styles.css` | 改。右欄、現況列、縮放 | D、E |

`src/web/map/layout.ts` 不動。框的位置與大小是 `console-pipeline` 定版的。

## 6. Components & Interfaces

### 6.1 A 輪詢讀取 — Full Block

**路由。** `GET /api/poll`。只讀，不送任何 GitHub 事件，不寫檔。經過既有的 `securityHeaders`、`guard`（Host 與 Origin 檢查），`Content-Security-Policy` 不動。

| 項目 | 規格 |
|---|---|
| 查詢參數 | 無必要參數。`seed` 模式才認 `step`、`seed-script`，見下 |
| 成功 | 200，`PollResponse`，`Cache-Control: no-store` |
| 讀不到 | 502，純文字「讀取失敗：原因」。原因不含憑證 |
| 沒有讀取來源 | 404「找不到」，同 `/api/tasks` |

**`PollResponse`**（加進 `src/shared/model.ts`）：

| 欄位 | 型別 | 說明 |
|---|---|---|
| `now` | `string`（ISO 8601） | GitHub 模式是處理這次請求的時間；`seed` 模式是 `seed/now.txt` |
| `tasks` | `Task[]` | 與 `/api/load` 的 `ready` 同一種型別，用同一個 `assembleTasks` 組 |
| `gaps` | `{ key: "specs" \| "traces"; reason: string }[]` | 這一次沒讀到的兩類。空的就是都讀到 |

**什麼失敗是整次失敗，什麼是缺口。** 沿用 `console-loading` 的分法：

| 讀什麼 | 失敗時 |
|---|---|
| 任務清單、PR、時間線 | 整次 502 |
| 規格檔案 | 進 `gaps`，用空的規格組 `tasks` |
| 動作紀錄 | 進 `gaps`，用空的索引組 `tasks` |

**暫存**（`memo.ts`）。三種鍵，值都是 GitHub 回的原樣：

| 暫存什麼 | 鍵 | 只在什麼時候存 |
|---|---|---|
| 一筆任務的時間線 | 任務編號與 `updated_at` | `updated_at` 距這次讀取的 `now` 超過 10 秒 |
| 一個已合併或已關的 PR 的細節 | PR 編號與 `updated_at` | 同上，而且 PR 不是開著的 |
| 一個規格檔案的內容 | 檔案的 sha | 永遠（sha 就是內容） |

超過 10 秒的規則是因為 `updated_at` 只到秒：同一秒內改了兩次，中間讀過，暫存會停在前一次。10 秒內改過的一律重讀。

邊界條件：

| 情況 | 做法 |
|---|---|
| 暫存沒有、鍵對不上 | 重讀，存起來 |
| 暫存被重啟清掉 | 第一次重讀等於完整讀取，扣掉關係。只有那一次貴 |
| `git/trees` 回 `truncated: true` | 退回既有的 `listSpecFiles`，那一次貴 |
| 任務消失（被轉移或刪除） | 下一次不在清單裡，前端整份換掉就不見了 |
| 同時兩個請求 | 各自讀，暫存只增不改，不會互蓋 |

**`seed` 模式的模擬參數。** 只有 `source === "seed"` 才讀，GitHub 模式連看都不看（同 `home-load-failed` 的 `seed-fail`）。

| 參數 | 值 | 意思 |
|---|---|---|
| `step` | 正整數 | 前端數的：這是第幾次重讀。從 1 起 |
| `seed-script` | 逗號隔開的項目，每項是 `ok`、`fail` 或 `change:<名稱>`，名稱只准小寫英數與連字號 | 第 `step` 項決定這一次怎麼回；`step` 超過項數就用最後一項 |

| 項目 | 這一次回什麼 |
|---|---|
| `ok` | 照 `seed/` 讀 |
| `fail` | 502「預覽模擬的讀取失敗」 |
| `change:<名稱>` | 照 `seed/` 讀，再套 `seed/poll/<名稱>.json` |

**變化是累積的。** 第 `step` 次要不要套變化檔，看第 1 到第 `step` 項裡最後一個 `change:` 項：有就套它，沒有就不套。所以 `change:clear,ok,ok` 的第 2、3 次仍然是變過的樣子，不會彈回去。`fail` 不影響這個判斷。

不認得的項目、不存在的名稱、格式壞的變化檔：整個 `seed-script` 當沒帶。

**變化檔的形狀**：`{ "issues": [ { "number": 整數, "labels": 字串陣列, "timeline_add": TimelineEvent 陣列 } ] }`。`labels` 取代那筆任務的標籤；`timeline_add` 接在它時間線的最後。沒列到的任務不動。

### 6.2 B 預覽情境與初始資料 — Summary Only

補 `seed/`，讓 Requirement 8 第 2 到 7 條成立，並在 `seed-verify` 加檢查。已有的涵蓋（關卡四類、補資訊、一天以上、4 到 24 小時、`＋N 筆`、跑中、排隊）不重做，`seed-verify` 現況已檢查。要補的：

| 補什麼 | 為什麼 |
|---|---|
| 等你決定的任務多到右欄超過一屏（現況約 5 筆，補到至少 30 筆） | Requirement 8 第 4 條 |
| 一筆等了 3 小時 59 分 50 秒的任務 | 配合預覽的加速，錄得到「跨過 4 小時」那一刻（Requirement 2 第 2 條）。需要 6.3 的 `seed-speed` |
| 一筆很長的標題，含沒有空格的長字串 | Requirement 8 第 7 條 |
| `seed/poll/change.json`：把一筆任務從審查關卡移到驗證關卡、並讓另一筆從排隊變跑中 | Requirement 8 第 8 條，錄「重讀成功之後畫面變了」 |
| `seed/poll/clear.json`：讓所有等廠主的任務都換成不等廠主的狀態 | Requirement 8 第 6 條，錄「沒有任務在等你」 |

全部合成，標題用「範例：」開頭，不從真實任務複製（Requirement 8 第 9 條）。測試慣例：`seed-verify` 與測試從 `seed/` 讀數字，不寫死筆數。

### 6.3 C 前端重讀與時鐘 — Full Block

**重讀狀態機**（`usePoll`）。輸入：目前路由是不是首頁、`ready` 裡的 `info` 與 `tasks`、`source`。輸出：`tasks`、`gaps`、`clock`、`stale`。

| 狀態 | 意思 | 轉到 |
|---|---|---|
| `fresh` | 最後一次重讀成功（或剛打開） | 30 秒後發一次請求 |
| `reading` | 請求在路上 | 成功 → `fresh`；失敗 → `stale` |
| `stale` | 最近一次失敗，顯示的是舊資料 | 30 秒後再發；成功 → `fresh` |
| `off` | 不在首頁 | 回首頁時立刻發一次 |

| 規則 | 做法 |
|---|---|
| 排程 | 請求結束之後才排下一次的 30 秒（`setTimeout` 接力，不用 `setInterval`），慢的請求不會疊起來 |
| 同時只有一個請求 | 有就不發 |
| 離開首頁 | 中止在路上的請求，取消排程 |
| 回到首頁 | 立刻發一次，再照 30 秒 |
| 成功 | 用 `PollResponse.tasks` 整份換掉 `tasks`；`gaps` 換成這次的；`stale` 清掉；時鐘對齊 `now` |
| 失敗 | `tasks` 不動；`stale` 記下失敗原因與「最後一次成功的 `now`」；持續失敗時每 30 秒再試，不停 |
| 回應壞掉（不是 JSON、缺欄位） | 當失敗 |
| 模擬 | 只在 `info.source === "seed"` 時讀網址的 `seed-poll-ms`（500 到 60000，其他丟掉，預設 30000）、`seed-poll-script`，把後者與 `step` 帶進請求 |

重讀不整頁重載（Requirement 1 第 4 條）：`App` 的 `ready.tasks` 換值，`Home` 與它裡面的元件不重新掛載。所以圖下面展開的那一站清單（`Home` 的 `shown`）、「開新任務」的輸入框、頁面捲動位置都留著。每一張卡與每一個框的 `key` 用任務編號與框名，不用陣列位置。

**時鐘**（`clock.ts`）。

| 項目 | 規格 |
|---|---|
| 輸入 | 最近一次 server 給的 `now`，與收到那一刻的 `performance.now()` |
| 輸出 | 一個 ISO 時間字串，每秒更新一次，交給既有的 `AgeBadge` 與 `ageOf` 當 `now` |
| 算法 | `now` 加上（`performance.now()` 現在與收到那刻的差）。**不讀 `Date.now()` 或 `new Date()`**，沿用 `model.ts` 寫明的規則 |
| 不倒退 | 新的 server `now` 比目前算出來的小，就保留算出來的。`seed` 模式的 `now` 是固定的，不保留的話每次重讀都會把等了多久彈回去 |
| 加速 | `seed` 模式才讀網址的 `seed-speed`（1 到 3600，其他丟掉，預設 1），把經過的時間乘上它 |
| 算不出 | server 給的 `now` 讀不懂：不更新，`ageOf` 已經會寫「不知道等多久」 |

等了多久的顏色與文字照 `ageOf`：跨 4 小時換淺橘、跨一天換深色，因為時鐘每秒更新，不用等下一次重讀（Requirement 2 第 2、3 條）。重讀失敗時時鐘照樣走（第 4 條）。

**頂端與舊畫面標示。**

| 欄位 | 從哪來 |
|---|---|
| 最後一次成功讀到的時間 | `PollResponse.now`（打開控制台那一次是 `Console.now`），用新增的 `formatClock` 寫成「03:20 UTC」 |
| 重讀間隔 | `POLL_INTERVAL_MS`，或 `seed-poll-ms` |
| 讀不到的原因 | 502 的回應文字，當文字放，不轉成 HTML。沒有回應就寫錯誤訊息 |
| 讀不到時顯示的時間 | `stale` 記的最後一次成功的 `now` |

| 狀態 | 頂端寫什麼 | 另外 |
|---|---|---|
| `fresh`、`reading` | 「03:20 UTC 更新 · 每 30 秒重讀」 | 無 |
| `stale` | 「⚠ 讀不到，顯示的是 03:20 UTC 的資料」，警告色 | 頁面上方多一條橫幅，同樣的字加原因 |

文字、圖示、框線三樣一起，不只靠顏色（Requirement 6 第 2、3 條）。橫幅與頂端用同一份狀態，不各算一份。

**合約宣告。** 這一塊讓預覽多了三個造情境的方法，同一塊登記進 `.factory/contract.json`：

| `name` | `how` | `from` |
|---|---|---|
| 重讀的間隔縮短 | `seed` 模式，網址加 `?seed-poll-ms=2000` | `specs/pipeline-standing/` |
| 重讀變了、讀不到、變回來 | `seed` 模式，網址加 `?seed-poll-ms=2000&seed-poll-script=change:change,fail,ok`；沒有任務在等你用 `change:clear` | `specs/pipeline-standing/` |
| 等了多久加速往前走 | `seed` 模式，網址加 `?seed-speed=60` | `specs/pipeline-standing/` |

`allowance` 加一條選擇器 `.age-badge`：等了多久每秒會變，是本來就會變的區域（Requirement 8 第 10 條）。頂端的更新時間在 `seed` 模式是固定的 `seed/now.txt`，不用列。

### 6.4 D 右欄與現況列 — Full Block

**資料只有一份。** 新匯出 `waitingTasks(tasks)`（在 `PipelineMap.tsx`）：開著、`place.state === "waiting"`，照 `sortInBox` 排。現況列的筆數、右欄清單、圖上框頭的「N 筆等你」都用它或與它同一個條件。清單筆數與圖上等廠主的筆數因此一定相同（Requirement 3 第 4 條）。

**右欄每一張卡的欄位：**

| 欄位 | 從哪來 | 已有 |
|---|---|---|
| 關卡或站 | `Task.place.box`（型別 `Box`） | 是 |
| 編號 | `Task.number` | 是 |
| 標題 | `Task.title`，當文字放 | 是 |
| 要廠主做什麼 | `Task.line.waiting`（`string[]`），用「；」接起來。空的時候寫「在<`place.box`>等你」，不留空 | 是 |
| 等了多久 | `Task.place.since` 與 `clock` 給的 `now`，用既有 `AgeBadge` | 是 |
| 「處理」連結 | `href="#/task/<編號>"`，同 `TaskLink` | 是 |

`WaitingList` 只收 `tasks` 與 `now`。**不收任何函式 prop，不呼叫任何寫入的介面**。「處理」是 `<a>`，不是 `<button>`（Requirement 3 第 6、7 條與 Requirement 7 第 3 條）。

| 情況 | 做法 |
|---|---|
| 沒有任務在等 | 欄裡寫「沒有任務在等你」 |
| 標題或說明很長 | 卡內 `overflow-wrap: anywhere`，欄 `min-width: 0` |
| 標題寫了 `<b>` 或看起來像指令的字 | 是文字節點，畫出來就是那些字；不進任何執行路徑 |
| 欄標題 | 主標題「等你決定」，副標題「N 筆 · 等最久的在最上面」，用既有 `Heading` |

**現況列**（`StatusRow`）。四格，每格圖示加文字，數字放大。

| 欄位 | 從哪來 | 已有 |
|---|---|---|
| 等你決定的筆數 | `waitingTasks(tasks).length` | 是（`Home` 的 `count("waiting")`） |
| 最久等多久 | `waitingTasks(tasks)[0].place.since`，`AgeBadge` | 是 |
| 工人跑中 | `count("running")` | 是 |
| 排隊 | `count("queued")` | 是 |
| 異常 | `tasksInBox(tasks, "異常").length`，等於圖上異常那一框 | 是 |
| 可能少算 | `gaps` 含 `specs` | 是（`home-partial-load`） |

| 規則 | 做法 |
|---|---|
| 等你決定那一格最醒目 | 字比其他格大，有框線 |
| 沒有任務在等 | 那一格寫「0 筆」，不隱藏 |
| 圖示 | 沿用既有 `StateIcon` |
| 標題 | 主標題「現況」，副標題「工人跑中、等廠主、排隊各幾筆」，與現在一樣 |

**首頁順序。** 為了讓整張圖在第一屏，順序改成：缺口標示、現況列、圖與右欄並排，**之後**才是規格連結、「開新任務」、「跑一輪派工」、關掉的任務。這幾樣本身不改，只是移到圖的下面。

**並排與堆疊。** 寬視窗兩欄，圖在左、右欄固定寬度在右。視窗不夠寬（內容區小於一個門檻）時單欄，右欄排在圖的**前面**，不是最底下（Requirement 5 第 3 條）。門檻與右欄寬度寫在 `styles.css`，用媒體查詢，不用執行時插入的樣式。

### 6.5 E 版面適合螢幕 — Full Block

縮放層 `ScaledMap` 包住 `PipelineMap` 的 `.map-canvas`。**`.map-canvas` 的寬高與每一框的 `left`、`top`、`width`、`height` 不動**，縮放只在外面。

| 項目 | 規格 |
|---|---|
| 比例 | `k = min(可用寬 / 1400, 可用高 / 970)`，夾在 0.6 到 1 之間 |
| 可用寬 | 左欄的寬度（`ResizeObserver` 量） |
| 可用高 | 視窗高度減去縮放層頂端的位置、再減 16 像素 |
| 套用 | 外層設成 `1400 × k` 乘 `970 × k`；裡層用 `transform: scale(k)`，`transform-origin: top left`。以 React 的 `style` 屬性設（寫在 CSSOM，與 `PipelineMap` 現在放框的做法相同），不插 `<style>`，`Content-Security-Policy` 不動 |
| 比例低於 0.6 | 不再縮，外層用既有的 `.map-scroll` 橫向捲動，框與字不疊在一起（Requirement 5 第 5 條） |
| 縮放不改順序 | 只乘同一個比例，框的相對位置與大小不變（Requirement 5 第 4 條） |

**右欄高度。** 右欄的高度等於縮放後的圖的高度，自己捲動。做法：右欄的容器 `position: relative`、不貢獻高度，裡面一層 `position: absolute; inset: 0; overflow-y: auto`。圖與現況列留在原位（Requirement 3 第 8 條）。

**1920×1080 的估算**（要廠主回答第 4 題的猜測）：側欄 14rem（224 像素）、內容區左右 16 像素、右欄約 380 像素、中間 16 像素。可用寬約 1270，可用高約 830。`k ≈ 0.85`，圖約 1190 × 825。框內字約 11 到 12 像素。**這是估算，要看驗證站的錄影確認字讀得出來。** 字太小要回頭問廠主（11 節第 3 題）。

## 7. Data Models

| 型別 | 變動 |
|---|---|
| `PollResponse` | 新增，見 6.1 |
| `IssueRef` | 加選用的 `updated_at: string` |
| `PullInfo` | 加選用的 `updated_at: string` |
| `ReadSource` | 加選用的 `listSpecFilesLight(known)`，`known` 是 sha 到內容的對照；回 `SpecFile[]` |
| `Console`、`Task`、`Place`、`Line`、`LoadEvent` | 不動 |

新欄位都是選用的，既有的讀取來源、測試與 `seed/` 不用改就照常。

## 8. System Flows

```mermaid
sequenceDiagram
  participant W as 首頁
  participant S as server
  participant G as GitHub
  W->>S: 1 GET poll
  S->>G: 2 清單與開著的 PR
  G-->>S: 3 資料
  S-->>W: 4 PollResponse
  W->>W: 5 換資料與時鐘
  W->>S: 6 GET poll
  S--xW: 7 502
  W->>W: 8 留舊畫面並標明
```

| 步驟 | 意思 |
|---|---|
| 1 | 打開首頁 30 秒後，或回到首頁時立刻 |
| 2 | 任務清單、PR 清單、開著的 PR 的細節；暫存沒有的時間線與規格內容 |
| 3 | GitHub 回資料 |
| 4 | server 組好 `tasks` 與 `gaps`，連同 `now` 回 |
| 5 | 圖、現況列、清單一起更新；時鐘對齊；舊畫面標示拿掉 |
| 6 | 30 秒後再一次 |
| 7 | 這一次讀不到 |
| 8 | 圖與清單不動，頂端與橫幅標明「讀不到，顯示的是幾點的資料」，30 秒後再試 |

## 9. Testing Strategy

| 層 | 怎麼驗 |
|---|---|
| A 的暫存 | 假 `OctokitLike` 記下每一次呼叫。第一次重讀之後，第二次沒有任何變化時，呼叫數只含任務清單、PR 清單、開著的 PR 的細節、規格的兩次；時間線與規格內容為 0 次。改一筆任務的 `updated_at`，只多那一筆的時間線 |
| A 的 10 秒規則 | `updated_at` 距 `now` 不到 10 秒的任務，兩次重讀都讀它的時間線 |
| A 的額度 | 同一組假呼叫算出「開著的 PR 三個時的每小時呼叫數」，測試斷言小於 5000，數字寫進測試名稱。**這就是第 8 題要的那個數字** |
| A 的模擬 | `seed` 模式：`change:` 之後的 `ok` 仍是變過的；`fail` 回 502；不認得的項目等於沒帶；GitHub 模式帶同樣參數結果與不帶相同 |
| A 的只讀 | 重讀的假 `OctokitLike` 只收到 `GET`；路由沒有任何寫入的呼叫 |
| C 的狀態機 | 假計時器與假 `fetch`：每 30 秒一次；失敗後留舊資料並標明；失敗後成功拿掉標示；持續失敗每 30 秒再試；離開首頁中止；回首頁立刻發；請求在路上不再發第二個 |
| C 的不整頁重載 | 展開一站清單、在輸入框打字，重讀成功之後兩者還在 |
| C 的時鐘 | 不讀 `Date`（測試把它換成會丟例外的）；跨 4 小時與跨一天的標籤換色；`now` 倒退時不倒退；失敗中照樣走 |
| D | 清單筆數等於圖上等廠主筆數；排序；空狀態；長字串；標題含 HTML 字樣是文字；清單裡沒有任何 `<button>`；異常筆數等於異常框 |
| E | 縮放後每一框的內嵌 `left`、`top`、`width`、`height` 與縮放前相同；比例夾在 0.6 到 1 |
| 既有的 | `npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` |

**驗證站證據**（真瀏覽器才看得到的，不放進實作站的完成狀態）：

| 證據 | 怎麼錄 |
|---|---|
| 1920×1080 一屏看完現況列、整張圖、清單頂端 | 視窗設 1920×1080，截圖 |
| 放著不動，畫面自己變了 | `?seed-poll-ms=2000&seed-poll-script=change:change`，錄影看到一筆任務換框、清單筆數變 |
| 讀不到時標示出現、再成功時消失 | `?seed-poll-ms=2000&seed-poll-script=ok,fail,ok`，錄影 |
| 等了多久自己往前走並換色 | `?seed-speed=60`，錄影看到 3 小時 59 分那一筆變淺橘 |
| 沒有任務在等你 | `?seed-poll-ms=2000&seed-poll-script=change:clear`，截圖 |
| 三十筆等你，右欄自己捲動 | 預設初始資料，截圖與錄影 |
| 窄視窗右欄在圖前面 | 視窗設 1000 寬，截圖 |
| 亮與暗 | 各截一張 |

## 10. Integration & Migration Notes

| 順序 | 說明 |
|---|---|
| A | 合併後沒有任何畫面用它，CI 綠 |
| B | 新的初始資料讓 `seed-verify` 的新檢查通過；既有測試從 `seed/` 讀數字，不會因筆數變紅 |
| C | 合併後首頁開始自己重讀、頂端多一行時間。既有的 `home-load-failed`、`home-partial-load`、`console-loading` 的行為不變：打開那一次的失敗與慢，走原來的路；重讀的失敗走新的標示，兩者不互蓋（Requirement 7 第 8 條） |
| D | 首頁順序改變，「開新任務」與「跑一輪派工」移到圖的下面 |
| E | 圖縮小。1920×1080 以外的視窗也照比例 |

沒有資料遷移。沒有新的環境變數。

## 11. Open Questions / Risks

| # | 事 | 這一版怎麼定 | 風險 |
|---|---|---|---|
| 1 | 暫存與「不快取」的規則 | `/api/poll` 用記憶體暫存，鍵是 GitHub 給的時間戳或 sha，只在 server 行程裡。畫面上的每一筆仍然是這一次向 GitHub 確認過的：沒變才用暫存。不變量 4（顯示的跟 GitHub 一樣）靠鍵的正確性。**這是預先核准下我做的決定，廠主沒有看過。** | 鍵失效就會顯示舊的。10 秒規則擋同一秒內的改動；`updated_at` 沒涵蓋到的改動（例如只動 CI）已經排除在暫存之外。審查站請特別看 `memo.ts` |
| 2 | GitHub 額度 | 穩定狀態每小時約 2400 次，開著的 PR 超過約 8 個就超額 | 超額時 502、畫面標讀不到，不會假裝最新。如果廠主要更頻繁或更多 PR，就要改成 ETag 條件請求，那是另一筆任務 |
| 3 | 縮放後字太小 | 估算 `k ≈ 0.85`，字 11 到 12 像素 | 要看證據。太小就問廠主螢幕大小與離多遠（要廠主回答第 4 題） |
| 4 | 第一次重讀很貴 | 暫存是空的，約等於完整讀取扣掉關係，數百次呼叫 | 一次。與打開控制台那一次同量級。伺服器重啟才再發生 |
| 5 | 分頁在背景時瀏覽器會降低計時器頻率 | 不處理 | 放在另一個螢幕且可見時沒有這個問題。要處理就是另一筆任務 |
| 6 | 回到首頁立刻重讀 | 做 | 從詳細頁回來會多一次請求；這是為了不讓「放了很久才回來」的首頁看起來是新的 |
| 7 | `line.waiting` 為空的等廠主任務 | 卡上寫「在<框名>等你」 | 這句是這一版自己寫的，不是廠主的話 |
| 8 | 沒有憑證 | GitHub 模式沒有憑證就沒有讀取來源，首頁本來就進不去（`/api/load` 失敗）；`seed` 模式沒有憑證，照樣重讀並標「沒有憑證，按鈕不會送出」 | 沿用現狀，不新增 |

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| R1 第 1 條 每 30 秒重讀 | C（6.3 狀態機） |
| R1 第 2 條 圖、現況列、清單一起更新 | C（成功時整份換 `tasks`），A（回應） |
| R1 第 3 條 換站後畫在新的框 | A（回應的 `Task.place`），C |
| R1 第 4 條 不整頁重載 | C |
| R1 第 5 條 讀不到留舊畫面並標明 | C（`stale`、橫幅） |
| R1 第 6 條 成功後拿掉標示 | C |
| R1 第 7 條 持續失敗每 30 秒再試 | C |
| R1 第 8 條 詳細頁與規格頁不重讀 | C（`off` 狀態） |
| R1 第 9 條 只讀、不存 | A（只有 `GET`、記憶體暫存） |
| R1 第 10 條 頂端的時間與間隔 | C（`UpdatedAt`） |
| R2 第 1 條 等了多久在兩次重讀之間更新 | C（時鐘） |
| R2 第 2、3 條 跨 4 小時、一天換色 | C（時鐘每秒更新，既有 `ageOf`） |
| R2 第 4 條 失敗中照樣往前算 | C |
| R2 第 5 條 算不出寫「不知道等多久」 | C（沿用 `ageOf`） |
| R3 第 1、2、3 條 清單、欄位、排序 | D（`WaitingList`、`waitingTasks`） |
| R3 第 4 條 筆數相同 | D（同一份 `waitingTasks`） |
| R3 第 5、6 條 「處理」是連結 | D |
| R3 第 7 條 空狀態 | D |
| R3 第 8 條 欄自己捲動 | E（右欄高度） |
| R3 第 9、10、11 條 長字串、純文字 | D |
| R3 第 12 條 欄標題兩行 | D |
| R4 第 1 到 7 條 現況列 | D（`StatusRow`） |
| R5 第 1 條 1920×1080 一屏 | E（縮放），D（首頁順序） |
| R5 第 2、3 條 並排與堆疊 | D |
| R5 第 4、5 條 相對大小不變、讀得出來 | E |
| R6 第 1、2、3、4 條 兩行標題、文字加圖示、亮暗 | C（頂端與橫幅），D（清單與現況列） |
| R7 第 1、9 條 不變量與指令 | A、B、C、D、E 都要過 |
| R7 第 2、3 條 沒有動作按鈕 | D |
| R7 第 4、5、6 條 憑證在 server、CSP 不動 | A（路由經過既有的標頭與 guard），E（縮放用 CSSOM） |
| R7 第 7 條 沒有憑證照樣重讀 | A、B（`seed` 模式） |
| R7 第 8 條 既有行為不變 | C |
| R8 第 1 條 `seed` 模式不呼叫 GitHub | A（`seed` 來源） |
| R8 第 2、3、4、5、7、9 條 初始資料 | B |
| R8 第 6 條 沒有任務在等 | B（`clear.json`），A（模擬參數） |
| R8 第 8 條 重讀成功與失敗的畫面 | A（模擬參數）、B（`change.json`）、C（登記進合約宣告） |
| R8 第 10 條 容許清單 | C（`.age-badge`） |

塊對不到驗收條件的：沒有。A 的暫存與額度是 Requirement 1 第 1 條「每 30 秒」要成立的前提（要廠主回答第 8 題）。
