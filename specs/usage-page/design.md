# 技術設計 — usage-page

來源任務：#733。需求見 `requirements.md`（已核准）。畫面方案見 `ui/usage-now.html`。

## 1. Overview

控制台多一頁「用量」（`#/usage`），四張卡：狀態、工人、GitHub 額度、Claude。

資料分四條線，各自讀、各自失敗：

| 卡 | 資料 | 現況 |
|---|---|---|
| 狀態 | 冷卻（`dispatch-outcome.json` 的 `at` 加 `limit_cooldown_minutes`）、工人數、等你的筆數 | 冷卻的 `at` 現在被丟掉，要新讀。筆數前端已有 |
| 工人 | `dispatch-running.json`、`factory.json` 的 `dispatch.parallel` | 兩份都已經在讀（`runs.ts`、`standing.ts`），但 `max` 是 `parallel + 1`，這一頁要原值 |
| 額度 | 追蹤器記到的標頭 | 只記 REST 的剩餘量與重置時間，只在低於 500 給前端。要多記上限與 GraphQL |
| Claude | 動作紀錄根 span 的 `llm.cost.total`、`llm.token_count.total` | 現有讀法只收「有任務編號又屬於八站」的輪，會漏掉監控站。要另寫一支 |

伺服器新增一條只讀路由 `GET /api/usage`，一次回四塊，每塊自己帶 `ok`。前端新增一頁，跟著首頁同一條重讀。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 一條路由回四塊，一塊壞不影響其他塊 | 時間軸（#734）、哪一站哪一筆（#735） |
| 不增加任何打 GitHub 的請求（Req 4.8） | 讀 GraphQL 額度的新請求，見第 11 節第 1 題 |
| 動作紀錄沒有變動的檔不重新解析（Req 5.11） | 改派工、改 `fac-*`、改 `dispatch.py` |
| 預覽造得出冷卻、沒工人、額度低、用完、一塊失敗 | 手機版的用量頁 |
| 現有的 `/api/quota` 與額度橫幅行為不變（Req 4.10） | 新增任何寫入路徑 |

## 3. Boundary Commitments

| # | Boundary | 做什麼 | 可以獨立完成的理由 |
|---|---|---|---|
| 1 | 讀取來源 | 三支純讀取模組：額度追蹤器多一個 `snapshot()`、冷卻讀取、動作紀錄的用量讀取與快取 | 沒有路由、沒有畫面，單元測試就驗得到。現有行為不動 |
| 2 | 用量路由 | `GET /api/usage`，把第 1 塊組成一份回應；seed 模式的情境開關 | 只依賴第 1 塊。沒有 seed 檔時四塊照樣回得出來（空狀態） |
| 3 | 預覽初始資料 | `seed/` 新檔、`contract.json` 的 `preview.scenarios`、`seed-verify` 的檢查 | 只加檔案。第 2 塊讀它，缺檔時是空狀態 |
| 4 | 用量頁 | 路由、導覽格、四張卡、重讀、失敗與空狀態 | 讀第 2 塊的回應。排最後，因為要錄畫面就要有第 3 塊的資料 |

順序：1 → 2 → 3 → 4。

## 4. Architecture

```mermaid
flowchart LR
  subgraph disk[本機檔案]
    O[dispatch-outcome.json]
    R[dispatch-running.json]
    F[factory.json]
    T[traces 目錄]
  end
  subgraph mem[記憶體]
    Q[額度追蹤器]
  end
  subgraph server[伺服器]
    L[冷卻讀取]
    W[工人讀取]
    C[用量讀取與快取]
    U["GET /api/usage"]
  end
  subgraph web[前端]
    H[useUsage]
    P[用量頁四張卡]
    K[首頁同一條重讀]
  end
  O --> L --> U
  R --> W --> U
  F --> W
  F --> L
  T --> C --> U
  Q --> U
  U --> H --> P
  K --> H
```

| 節點 | 說明 |
|---|---|
| 冷卻讀取、工人讀取 | 每次請求重讀，走 `fs-cache` 的 `readJsonCached`，檔案沒變就不重新解析 |
| 用量讀取與快取 | 以目錄簽名（`listDirCached` 的 `signature`）為鍵，簽名沒變就回上次整理好的清單。做法同 `typical-cache.ts` |
| 額度追蹤器 | 只在記憶體。沒有新請求，只多記回應標頭裡本來就有的欄位 |
| 首頁同一條重讀 | `usePoll` 的 tick。用量頁開著時 `polling` 也要為真，`useUsage` 每一輪結束讀一次，不另起計時器 |

**資安：** 這一頁沒有憑證進前端、沒有寫入、沒有新的出站請求。`/api/usage` 只回數字與時間，不回路徑、不回標頭原文。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/server/source/quota.ts` | 改：`observe` 多記 `x-ratelimit-limit` 與 `x-ratelimit-resource`；新增 `snapshot()`。`current()` 與 `createQuotaOctokit` 不動 | 1 |
| `src/shared/model.ts` | 改：新增 `UsageResponse` 與它的子型別 | 1、2 |
| `src/server/local/limit-hits.ts` | 新增：讀 `dispatch-outcome.json` 最近一次 `result: "limit"` 的 `at` | 1 |
| `src/server/local/usage-rounds.ts` | 新增：讀動作紀錄根 span 的開始時間、金額、token；帶簽名快取 | 1 |
| `src/server/routes/usage.ts` | 新增：`GET /api/usage`、seed 情境開關 | 2 |
| `src/server/app.ts` | 改：註冊 `registerUsageRoutes`，傳入追蹤器與目錄 | 2 |
| `src/server/main.ts` | 改：組出用量用的目錄（github 模式讀 `.factory/`，seed 模式讀 `seed/`）傳給 `startServer` | 2 |
| `seed/factory.json` | 新增：`{"dispatch":{"parallel":4,"limit_cooldown_minutes":15}}` | 3 |
| `seed/usage.json` | 新增：額度初始值、冷卻情境的「幾分鐘前撞到」、極端量的工人清單 | 3 |
| `seed/traces/usage-*.json` | 新增：今天與前 7 天的根 span，**不帶 `fac.task`**，所以現有的站內時間與各輪表看不到它們 | 3 |
| `.factory/contract.json` | 改：`preview.scenarios` 加幾條，任務內文要寫明「改 `contract.json` 的 `preview.scenarios`」 | 3 |
| `scripts/seed-verify.mjs` | 改：加用量初始資料的檢查 | 3 |
| `src/web/route.ts` | 改：`Route` 加 `{ page: "usage" }`，`parseRoute` 認 `#/usage` | 4 |
| `src/web/nav/navModel.ts` | 改：`NavKey` 加 `usage`，`navModel` 回它 | 4 |
| `src/web/nav/NavBar.tsx` | 改：`MainNav` 加第六格 | 4 |
| `src/web/load/pageNeeds.ts` | 改：`usage` 回 `[]`（這一頁自己管失敗） | 4 |
| `src/web/App.tsx` | 改：`usage` 頁畫 `UsagePage`；`polling` 含 `usage` | 4 |
| `src/web/usage/UsagePage.tsx` | 新增：版面與四張卡的容器 | 4 |
| `src/web/usage/StatusCard.tsx`、`WorkersCard.tsx`、`QuotaCard.tsx`、`ClaudeCard.tsx` | 新增 | 4 |
| `src/web/usage/statusLine.ts` | 新增：純函式，由冷卻、工人、等你的筆數組出一句話與狀態 | 4 |
| `src/web/usage/format.ts` | 新增：金額、token、百分比、`HH:mm` | 4 |
| `src/web/usage/useUsage.ts`、`api.ts` | 新增：讀 `/api/usage`、保留上一次的結果 | 4 |
| `src/web/styles.css` | 改：這一頁的樣式 | 4 |

沒有檔案在 `specs/usage-page/` 以外動 `.factory/` 的共用零件。`.factory/contract.json` 是產品自己的宣告，不在 `manifest.json` 的雜湊裡。

## 6. Components & Interfaces

### 6.1 額度追蹤器（Full Block）

碰 GitHub 回應標頭，而且新增一條資料路徑，所以寫到介面。

```
QuotaLine =
  | { state: "none" }
  | { state: "ok"; remaining: number; limit: number; reset_at: string }
  | { state: "failed" }

QuotaTracker.snapshot(): { rest: QuotaLine; graphql: QuotaLine }
```

| 規則 | 說明 |
|---|---|
| 記哪一條 | `x-ratelimit-resource` 是 `core` 或沒有 → REST；是 `graphql` → GraphQL；其他（`search` 等）不記進 `snapshot` |
| 欄位缺了 | `remaining`、`reset`、`limit` 缺一個或不是數字，那一次回應不記 |
| 重置時間過了 | `reset_at` 早於現在，回 `{ state: "none" }`，不顯示過期的數字（額度已經恢復，下一次請求才知道新的） |
| 現有行為 | `observe` 照舊更新 `last`；`current()` 的輸出一個字都不變（Req 4.10） |
| 沒有新請求 | `snapshot()` 只讀記憶體，沒有任何路徑呼叫 octokit（Req 4.8） |
| `failed` | 追蹤器自己不會產生；seed 情境與路由包住 `snapshot()` 丟錯時用 |

### 6.2 冷卻讀取（Full Block）

照 `dispatch.py` 的 `limit_cooldown()` 的算法，因為「冷卻中」就是派工自己的判斷。

```
readLimitCooldown(outcomePath, cooldownMinutes, nowMs): { ok: boolean; minutes_left: number }
```

| 規則 | 說明 |
|---|---|
| 掃哪些 | `dispatch-outcome.json` 裡**所有**物件值，不只數字鍵（監控站與外迴圈的鍵也會記 `limit`，派工一樣算進去） |
| 取哪一筆 | `result === "limit"` 的 `at` 最大的那一筆，格式 `YYYY-MM-DDTHH:MM:SSZ`，格式不對當沒有 |
| 分鐘數 | `limit_cooldown_minutes`（`factory.json`，沒寫是 15，同 `dispatch.py`）減去已過的分鐘，進位到整分鐘，最小 0 |
| 檔案不在 | `ok: true`、0。這是「沒撞過」 |
| 檔案壞掉 | `ok: false`。狀態卡寫出這一塊讀不到（Req 2.9），不當成沒冷卻 |
| 現有 `readDispatchOutcome` | 不動。它只留數字鍵與兩個欄位，不能拿來算冷卻 |

### 6.3 動作紀錄的用量讀取（Full Block）

碰資料，而且有快取，所以寫到介面。

```
readUsageRounds(dir): { ok: boolean; rounds: { at: number; cost: number; tokens: number }[] }
usageOf(rounds, nowMs): { today: { cost: number; tokens: number }; avg7: { cost: number; tokens: number } | null }
```

| 規則 | 說明 |
|---|---|
| 讀哪些 span | 根 span（沒有 `parentSpanId`），有合法的 `startTimeUnixNano`。**不要求 `fac.task` 與 `fac.skill`**，所以監控站的輪也算（Req 5.3 的「所有動作紀錄」） |
| 缺值 | `llm.cost.total` 或 `llm.token_count.total` 缺、不是數字，**整輪跳過**（Req 5.10 的字面）。其他輪照算 |
| 讀法 | 沿用 `traces.ts` 的 `readAttrs`、`isoOf` 等小函式。把它們從 `traces.ts` 匯出，不複製一份 |
| 單檔上限、符號連結 | 照 `traces.ts` 的 `readableFile` 與 `MAX_FILE_BYTES` |
| 快取 | 以 `listDirCached(...).signature` 為鍵，簽名沒變回上次整理好的 `rounds`。**快取的是清單，不是結果**：今天與近 7 天每次重算，因為「現在」會動 |
| 目錄讀不到 | `ok: false`，不快取失敗。目錄在但是空的是 `ok: true`、沒有輪 |
| 今天 | `now` 所在的本機日 00:00 起。用 `Date` 的本機時區方法算每一天的邊界，不用「減 86400 秒」（夏令時間） |
| 近 7 天 | 今天之前連續 7 個本機日。`avg7` 的金額與 token 是 7 日合計除以 7，**沒有紀錄的日子算 0**。這 7 天一輪都沒有，`avg7` 是 `null` |
| 百分比 | 前端算：`(今天 − 平均) / 平均`，四捨五入到整數。平均金額是 0 當作沒有可比的 |

### 6.4 `GET /api/usage`（Full Block）

```
UsageResponse = {
  cooldown: { ok: boolean; minutes_left: number }
  workers:  { ok: boolean; runs: { task: number; station: Station; started_at: string }[]; limit: number | null }
  quota:    { rest: QuotaLine; graphql: QuotaLine }
  claude:   { ok: boolean; today: { cost: number; tokens: number }; avg7: { cost: number; tokens: number } | null }
}
```

| 規則 | 說明 |
|---|---|
| 方法 | 只有 GET，沒有參數。github 模式連 query 都不看（同 `/api/quota`） |
| 標頭 | `Cache-Control: no-store` |
| 每塊獨立 | 每一塊自己 try／catch。一塊丟錯只讓那一塊 `ok: false`，其他照回，HTTP 狀態仍是 200 |
| 整條路由壞掉 | 前端把四塊都當讀取失敗（Req 7.6 只要求塊間獨立；整條斷是另一種失敗，見 7.5） |
| `workers.runs` | 照 `readRuns()` 的輸出，已經排好序 |
| `workers.limit` | `factory.json` 的 `dispatch.parallel` 原值，正整數才算，否則 `null`。**不加 1**：`standing.ts` 的 `max` 含主 checkout，那是另一個意思，不動 |
| 工人數 n | 伺服器不算。前端數 `runs` 裡 `station` 是 `實作`、`審查`、`驗證`、`規格` 的。這四站共用 `dispatch.parallel` 的位子，見 `dispatch.py` 的 `PARALLEL_OK` |
| 日誌 | 新路由走既有的中介層，只記時間、路徑樣板、狀態碼、錯誤種類（Req 6.5）。不新增日誌欄位 |
| seed 情境 | 只有 seed 模式讀 `?seed-usage=`，github 模式不看。值見第 8 節 |

### 6.5 用量頁（Full Block：畫面的每個欄位寫出從哪裡來）

| 卡 | 欄位 | 從哪來 |
|---|---|---|
| 狀態 | 一句話 | `statusLine({ cooldown, workers, waitingCount })`，純函式 |
| 狀態 | 冷卻剩幾分鐘 | `UsageResponse.cooldown.minutes_left`（新） |
| 狀態 | 在跑的工人數 | `UsageResponse.workers.runs.length`（`runs` 是既有 `StandingRuns.runs` 的形狀） |
| 狀態 | 在等你幾筆 | `waitingTasks(tasks).length`，與 `MainNav` 同一個函式（既有，`map/PipelineMap.tsx`）。`tasks` 是 `poll.tasks ?? ready.tasks` |
| 工人 | `n / 上限` 的 n | 前端數 `workers.runs` 中 `station` 是 `實作`、`審查`、`驗證`、`規格` 的 |
| 工人 | 上限 | `UsageResponse.workers.limit`（新） |
| 工人 | 每一列的編號、站 | `workers.runs[].task`、`.station` |
| 工人 | 每一列的標題 | `Task.title`，用 `task` 在 `tasks` 找；找不到只寫 `#編號` |
| 額度 | 剩餘量、上限、進度、重置時間 | `UsageResponse.quota.rest` 與 `.graphql` 的 `remaining`、`limit`、`reset_at`（新）。重置時間用既有的 `hhmm()`（`quota/api.ts`） |
| Claude | 今天金額、token | `UsageResponse.claude.today`（新） |
| Claude | 與平均差幾 %、平均金額 | `UsageResponse.claude.avg7`（新），百分比在 `format.ts` 算 |

「在等你」的筆數在 tasks 讀不到時（`load` 的 `tasks` 那一類失敗），狀態卡寫「任務清單讀不到」，不寫 0（Req 2.9）。

狀態一句話的優先順序：`cooldown.ok` 為假或 `workers.ok` 為假 → 寫哪一塊讀不到；冷卻 > 0 → 冷卻中；有工人 → 工廠在動；等你 > 0 → N 筆在等你；否則閒置（Req 2.2 至 2.5、2.9）。

### 6.6 其他塊（Summary Only）

| 塊 | 一段話 |
|---|---|
| 導覽 | `MainNav` 的陣列尾端加 `{ key: "usage", label: "用量", href: "#/usage" }`，`aria-current` 沿用現有寫法。現有導覽是五格（產線、待決定、已完成、規格書、前情知識），所以「用量」是第六格，排在「前情知識」後面。手機走 `MobileShell`，`rawRoute` 是 `usage` 時落到 `MobileHomeRoute`，不加格（Req 1.5） |
| `useUsage` | 做法照 `useQuota`：`active` 為真時讀一次，之後 `tick` 變就再讀。**失敗時不清掉上一次的結果**，另外回 `stale: true`（Req 7.5）。`AbortController` 在換頁時中止 |
| 排版 | 狀態卡整寬，下面三張並排，窄到放不下改直排（CSS 的 `auto-fit`，不用 JS 量寬度）。變動的數字用等寬數字。顏色照 `docs/design-system.md` 的 Status Card 與 Primary Metric。顏色之外一律有字（Req 2.1、4.3、4.4） |

## 7. Data Models

| 模型 | 位置 | 說明 |
|---|---|---|
| `UsageResponse`、`QuotaLine` | `src/shared/model.ts` | 第 6.4 節。前後端共用 |
| 追蹤器內部的 `{ remaining, limit, resetSec }` × 2 | 記憶體 | 一條 REST、一條 GraphQL。不寫檔 |
| `UsageRound` | `usage-rounds.ts` 內部 | `{ at: 毫秒; cost; tokens }` |
| `seed/usage.json` | seed | 見第 10 節 |

沒有新的持久化資料。

## 8. System Flows

**一次重讀：**

```mermaid
sequenceDiagram
  participant P as 首頁同一條重讀
  participant H as useUsage
  participant S as GET /api/usage
  participant D as 本機檔案與記憶體
  P->>H: tick 變了
  H->>S: 讀一次
  S->>D: 冷卻、工人、額度、動作紀錄
  D-->>S: 四塊各自的結果
  S-->>H: UsageResponse
  H-->>P: 畫四張卡
```

**會被反覆叫的東西：**

| 路徑 | 多久被叫一次 | 一次做多少事 |
|---|---|---|
| `GET /api/usage` | 用量頁開著時，每一輪首頁重讀結束一次（約 30 秒）。頁面沒開不叫 | 一次 `readdir` 加每個動作紀錄檔一次 `lstat`（現有約 1700 個檔），簽名沒變就不開檔、不解析；三個小 JSON 檔各一次 `stat`（沒變回快取）；追蹤器是記憶體。**不打 GitHub** |
| 簽名變了的那一次 | 動作紀錄多一個檔或有檔被改的時候 | 只那一次重新解析變動的檔（`readJsonCached` 以單檔簽名快取，沒變動的檔仍不重讀）；整理清單是一次線性掃描 |
| 前端 `useUsage` | 每一輪重讀一次，**沒有自己的計時器** | 一個 `fetch` |

兩個數字乘起來：約每 30 秒 1700 次 `lstat`，約 57 次每秒。這是現有 `typical-cache` 的同一個量級（它在站內時間頁也這樣做），不新增另一種成本。

時鐘與資料分開：「今天」由伺服器的 `now()` 在請求時算（seed 模式是固定的 `seed/now.txt`）；動作紀錄的清單只在簽名變時才更新。

**seed 情境（只有 seed 模式讀 `?seed-usage=`，可用逗號接多個）：**

| 值 | 效果 |
|---|---|
| `cooldown` | 冷卻讀取當作 `seed/usage.json` 的 `cooldown_hit_minutes_ago` 分鐘前撞到 |
| `no-workers` | `workers.runs` 回空（再配合任務清單裡有在等的，就是「N 筆在等你」） |
| `many-workers` | `workers.runs` 換成 `seed/usage.json` 的 `many_workers`（12 筆，編號取自 `seed/issues.json` 裡有的與沒有的各幾筆） |
| `quota-low` | REST 剩 312 |
| `quota-out` | REST 剩 0 |
| `fail-workers`、`fail-cooldown`、`fail-quota`、`fail-claude` | 那一塊 `ok: false`（`quota` 是兩條都 `failed`） |

前端 `api.ts` 只放行這些值，其餘丟掉（做法照 `quotaUrl`）。

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| 追蹤器 | `snapshot()`：REST 與 GraphQL 分開記；`search` 資源不蓋掉；缺欄位不記；重置時間過了回 `none`。**`current()` 的既有測試一條都不改**（Req 4.10） |
| 冷卻 | 非數字鍵的 `limit` 也算；格式壞掉的 `at`；進位到整分鐘；`limit_cooldown_minutes` 有寫與沒寫；檔案不在與壞掉不同 |
| 動作紀錄用量 | 今天的邊界（00:00 前後各一輪）；夏令時間那一天；7 天沒有紀錄 → `avg7` 為 `null`；有紀錄的日子分散在 7 天裡，平均除以 7；缺 cost 或缺 token 的輪整輪跳過；沒有 `fac.task` 的根 span 也算；壞檔略過 |
| **請求預算（效能）** | 注入假的 `FsOps`。呼叫路由 N 次（模擬 60 秒、每 30 秒一次，目錄沒變）：每個動作紀錄檔的 `readFileSync` 總共 ≤ 1 次，`readdirSync` ≤ N 次；假的 octokit 的 `request` 呼叫數 = 0。超過就紅。這條跑在 `commands.test` 裡 |
| 路由 | 每塊獨立失敗、其他塊照回；github 模式忽略 `seed-usage`；回應裡沒有路徑、標頭原文 |
| `statusLine` | 四種狀態、優先順序、讀不到的塊（不畫成閒置）、`0 筆在等` 時的寫法 |
| 畫面 | 每張卡的空狀態與失敗；額度 499 變黃並有「低於 500」字樣、0 變紅並有「已用完」；超過 5 個工人的「另外 N 個在跑」；長標題截斷加 Tooltip；重讀失敗保留舊數字並寫出失敗；`aria-current` 在「用量」；手機不出現「用量」格 |
| 導覽 | `navModel` 對 `usage` 回 `current: "usage"`；`parseRoute("#/usage")` |
| 初始資料 | `npm run seed:verify` 通過，並檢查：有 ≥ 2 個工人在跑、REST 與 GraphQL 都有值、今天與前 7 天都有紀錄、`seed/usage.json` 與 `seed/factory.json` 合法 |
| 驗證站證據 | 預設畫面；第 8 節每一個情境各一張；亮色與暗色各一張。**要真瀏覽器的完成狀態寫成驗證站證據** |

## 10. Integration & Migration Notes

| 項目 | 說明 |
|---|---|
| 上線順序 | 1 → 2 → 3 → 4。每一塊合併後 CI 都是綠的：第 1、2 塊沒有畫面，第 3 塊只加檔案，第 4 塊才有畫面 |
| 現有行為 | `/api/quota`、額度橫幅、`/api/standing/runs` 的回應與行為不變 |
| seed 的新動作紀錄 | 檔名 `usage-*.json`，根 span 不帶 `fac.task`。現有的 `readTraceIndex` 在 `taskOf` 為 `null` 時整個略過，所以各站平常（`typical`）與任務詳細頁的輪表不變。`seed-verify.mjs` 的動作紀錄檢查也只看帶任務編號的，不受影響 |
| seed 的時間 | 全部相對 `seed/now.txt`（2026-12-04T12:00:00Z）。今天的輪在本機日 00:00 之後，前 7 天各一到兩輪。本機時區不同時「今天」的邊界會動，所以今天的輪放在 `now` 前 1 小時內、前 7 天的輪放在各日 12:00 附近，離邊界遠 |
| `seed/usage.json` 形狀 | `{ "quota": { "rest": { "remaining", "limit", "reset_in_min" }, "graphql": { … } }, "cooldown_hit_minutes_ago": 3, "many_workers": [ { "task", "station", "started_at" } ] }` |
| `contract.json` | `preview.scenarios` 加：冷卻中、沒工人而有人在等、額度低（REST）、額度用完（REST）、一塊讀取失敗、很多工人。`from` 都寫 `specs/usage-page/` |
| 回滾 | 全是新增。要退就移掉路由與頁面，現有畫面不受影響 |

## 11. Open Questions / Risks

1. **GraphQL 額度在 github 模式拿不到，要廠主答。** 控制台目前**沒有任何一個 GraphQL 請求**（`src/` 裡找不到），追蹤器看不到 GraphQL 的回應標頭。Req 4.8 又要求不增加任何打 GitHub 的請求。照 4.8 的字面做，GraphQL 那一條在 github 模式會一直寫「還沒有資料」，只有預覽看得到數字。要讓它有數字，只有加一個請求（例如 `GET /rate_limit`，它不消耗額度，但仍是一個請求），那就要改 4.8。這份設計**照 4.8 字面**，不替廠主放寬。猜錯了要改：`snapshot()` 加一個讀 `/rate_limit` 的來源，並改 Requirement 4.8。
2. **名稱對不上：** Requirement 1.1 寫「學習」，實際導覽那一格叫「前情知識」（`NavKey` 是 `learn`）。照意思做，放在它後面。
3. **監控站的金額算進來：** 動作紀錄的用量讀取不要求 `fac.task`，所以監控站與外迴圈的輪也算。現有的各輪表不算它們。兩邊的總和不會相等。
4. **缺一個欄位整輪跳過（Req 5.10 的字面）會低估。** 一輪有 cost 沒 token，這一輪的 cost 也不算。照字面做。要改成各欄各算，是改 5.10。
5. **`dispatch.parallel` 原值與 `standing.max` 差 1。** 同一份設定檔，兩條路由給的上限不一樣，這一頁用原值（Req 3.1）。不動 `standing.ts`。
6. **冷卻的原因可能是錯的：** 派工會把成功的一輪誤判成撞到上限（已回報腳手架）。狀態卡只寫派工記下的結果，不推斷（Req 2.7）。
7. **動作紀錄目錄很大：** 現有約 1700 個檔，每次重讀 `lstat` 一輪。簽名沒變就不開檔。再大一個數量級時要改成只看最近幾天的檔，現在不做。

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊（第 6 節） |
|---|---|
| 1.1、1.2 | 6.6 導覽 |
| 1.3 | 6.5 用量頁 |
| 1.4 | 6.6 導覽、排版（沿用桌面頂端，只換內容區） |
| 1.5 | 6.6 導覽（手機落回 `MobileHomeRoute`） |
| 2.1、2.8 | 6.5 用量頁（狀態卡）、6.6 排版 |
| 2.2 | 6.2 冷卻讀取、6.5 `statusLine` |
| 2.3、2.4、2.5 | 6.5 `statusLine` |
| 2.6 | 6.5（同一個 `waitingTasks`） |
| 2.7 | 6.2（只讀派工記的結果）、6.5 |
| 2.9 | 6.2（`ok`）、6.4（每塊 `ok`）、6.5 |
| 3.1、3.2 | 6.4（`workers.limit`）、6.5 工人卡 |
| 3.3、3.4、3.6 | 6.5 工人卡 |
| 3.5 | 6.5 工人卡 |
| 3.7 | 6.4（`workers.ok`）、6.5 |
| 3.8 | 6.4（`limit: null`）、6.5 |
| 4.1、4.2 | 6.1 追蹤器、6.5 額度卡 |
| 4.3、4.4 | 6.5 額度卡、6.6 排版 |
| 4.5 | 6.1（`none`） |
| 4.6 | 6.1（seed 的 `snapshot` 來自 `seed/usage.json`）、第 8 節 |
| 4.7 | 6.1（`failed`）、6.4 |
| 4.8 | 6.1（沒有新請求）、第 9 節請求預算測試 |
| 4.9 | 6.1（兩條各自記）、6.4 |
| 4.10 | 6.1（`current()` 不動） |
| 5.1、5.2 | 6.3 用量讀取、6.5 Claude 卡 |
| 5.3 | 6.3（讀哪些 span） |
| 5.4、5.5、5.7 | 6.3（今天、近 7 天、百分比） |
| 5.6 | 6.5 Claude 卡（固定一行字） |
| 5.8 | 6.3（今天沒有輪回 0） |
| 5.9 | 6.3（`ok: false`）、6.4 |
| 5.10 | 6.3（缺值跳過） |
| 5.11 | 6.3（簽名快取）、第 8 節、第 9 節請求預算 |
| 6.1、6.2、6.3、6.4 | 第 4 節資安、6.4（只有 GET）、6.5（沒有按鈕） |
| 6.5 | 6.4（日誌） |
| 7.1、7.2、7.3 | 6.6 排版 |
| 7.4 | 6.6 `useUsage`、第 5 節 `App.tsx` |
| 7.5 | 6.6 `useUsage`（保留上一次） |
| 7.6 | 6.4（每塊獨立）、6.5 |
| 7.7、7.8 | 6.6 排版（對比、可讀文字） |
| 8.1、8.2 | 第 8 節 seed 情境、第 10 節 |
| 8.3 | 第 5 節 `contract.json`、第 10 節 |
| 8.4 | 第 9 節初始資料、第 10 節 |

| 塊 | 對到的驗收條件 |
|---|---|
| 6.1 追蹤器 | 4.1、4.2、4.5、4.6、4.7、4.8、4.9、4.10 |
| 6.2 冷卻讀取 | 2.2、2.7、2.9 |
| 6.3 用量讀取 | 5.1 至 5.11 |
| 6.4 路由 | 3.1、3.7、3.8、5.9、6.1 至 6.5、7.6 |
| 6.5 用量頁 | 1.3、2.x、3.x、4.3、4.4、5.x、6.1 |
| 6.6 導覽、`useUsage`、排版 | 1.1、1.2、1.4、1.5、7.1 至 7.5、7.7、7.8 |
| 第 8 節 seed 情境與第 10 節 | 8.1 至 8.4 |

每一條驗收條件都對得到塊，每一塊都對得到驗收條件。
