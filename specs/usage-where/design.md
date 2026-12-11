# 技術設計 — usage-where

來源任務：#735。需求見 `requirements.md`（已核准）。畫面方案見 `ui/usage-where.html`。接在 `specs/usage-page/`（#733）上，加用量頁第三區。

## 1. Overview

用量頁多一區「用在哪裡」。資料全部來自動作紀錄（`.factory/traces`），不存、不打 GitHub。

| 要做的 | 現況 |
|---|---|
| 一支新讀取，把每個根 span 讀成一輪：開始時間、站、任務編號、token、金額、來回次數、重讀量、成敗 | `usage-rounds.ts` 只留 cost 與 tokens 都有的輪，沒有站與任務。`traces.ts` 的 `readTraceIndex` 只收有任務編號又屬於八站的輪。兩支都不能直接用，要另寫一支，共用的小函式從 `traces.ts` 匯出，不複製 |
| 一組純函式：範圍過濾、總量、各站占比與中位數、最重的 10 筆任務、特別重的輪 | 都沒有。`trace-stats.ts` 的「偏高」是同一筆任務內比，不動 |
| 一條新的只讀路由 `GET /api/usage/where?range=` | `/api/usage` 沒有參數，也不該有：第三區自己失敗、自己切換範圍，不拖慢第一區（Req 1.6、8.5） |
| 前端第三區：切換、總量、各站占比、兩張表、監控上一次跑 | `UsagePage` 只有第一區 |

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 一條路由回第三區要的全部，失敗只影響自己 | 時間軸與折線（#734） |
| 切換範圍立即重算，每次都是新的一次請求 | 監控報告與四個量測指標（#868） |
| 動作紀錄檔沒變動就不重新解析（Req 9.3） | 改 `/api/usage` 的回應、改第一區的四張卡 |
| 特別重的判斷與各站中位數是同一個數 | 改任務頁與各輪表的「偏高」判法與字樣 |
| 預覽造得出空的、沒有監控、讀取失敗、極端量 | 手機版的用量頁（沿用 #733） |

## 3. Boundary Commitments

| # | Boundary | 做什麼 | 可以獨立完成的理由 |
|---|---|---|---|
| 1 | 計算 | 輪的讀取與簽名快取、純函式統計、倍數門檻的讀取、`shared/model.ts` 的新型別 | 沒有路由、沒有畫面，單元測試就驗得到。現有行為不動 |
| 2 | 路由 | `GET /api/usage/where`、`main.ts` 組目錄、seed 情境開關 | 只依賴第 1 塊。沒有 seed 檔時照樣回得出空狀態 |
| 3 | 預覽初始資料 | `seed/where-traces/` 與極端量的那一份、`contract.json` 的 `preview.scenarios`、`seed-verify` 的檢查 | 只加檔案。第 2 塊讀它，缺檔時是空狀態 |
| 4 | 畫面 | 第三區的元件、`useWhere`、`api.ts`、樣式、掛進 `UsagePage` | 讀第 2 塊的回應。排最後，要錄畫面就要有第 3 塊的資料 |

順序：1 → 2 → 3 → 4。

## 4. Architecture

```mermaid
flowchart LR
  subgraph disk[本機檔案]
    T[traces 目錄]
    X[seed 專用的 where-traces]
    F[factory.json]
  end
  subgraph server[伺服器]
    R[輪的讀取與簽名快取]
    S[統計純函式]
    W["GET /api/usage/where"]
  end
  subgraph web[前端]
    H[useWhere]
    P[第三區]
    K[首頁同一條重讀]
    G[任務清單 tasks]
  end
  T --> R
  X --> R
  R --> S
  F --> S
  S --> W --> H --> P
  K --> H
  G --> P
```

| 節點 | 說明 |
|---|---|
| 輪的讀取與簽名快取 | 以 `listDirCached` 的 `signature` 為鍵，簽名沒變就回上次整理好的清單。做法同 `usage-rounds.ts` |
| seed 專用的 where-traces | 只有 seed 模式讀，與 `seed/traces/` 合在一起算。放在另一個目錄，是為了讓現有各站平常與任務詳細頁的輪表不變（Req 11.5），因為那兩處讀的是 `seed/traces/` |
| 統計純函式 | 輸入輪的清單、範圍、現在、倍數門檻，輸出回應。不讀檔、不看時鐘 |
| 任務清單 | 標題在前端用 `tasks` 找，伺服器只回編號。不新增任何打 GitHub 的請求（Req 9.6） |

**資安：** 沒有憑證進前端、沒有寫入、沒有新的出站請求。回應只有數字、站名、任務編號與時間，不回路徑、不回 span 的文字欄位（Req 10.6）。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/server/local/traces.ts` | 改：匯出 `taskOf`、`resultOf`、`str` 三個現有函式，行為不動 | 1 |
| `src/server/local/where-rounds.ts` | 新增：讀根 span 成 `WhereRound`，帶簽名快取，可吃一到兩個目錄 | 1 |
| `src/server/local/where-stats.ts` | 新增：純函式 `computeWhere` | 1 |
| `src/shared/model.ts` | 改：新增 `WhereResponse` 與子型別 | 1、2、4 |
| `src/server/routes/usage-where.ts` | 新增：`GET /api/usage/where`、倍數門檻與 seed 情境 | 2 |
| `src/server/app.ts` | 改：註冊 `registerUsageWhereRoutes` | 2 |
| `src/server/main.ts` | 改：`usageDirs` 在 seed 模式多給 `whereTraceDir`（`seed/where-traces`）與 `whereExtremeDir` | 2 |
| `seed/where-traces/where-*.json` | 新增：第三區預設要的輪（有 `fac.task` 與 `fac.skill`，八站、10 筆以上任務、至少一輪達同站中位數 2 倍、一筆 `fac-monitor`） | 3 |
| `seed/where-extreme/where-*.json` | 新增：極端量情境用的輪（很大的數字、缺值、不屬於八站） | 3 |
| `.factory/contract.json` | 改：`preview.scenarios` 加幾條，見第 8 節。任務內文要寫明「改 `contract.json` 的 `preview.scenarios`」 | 3 |
| `scripts/seed-verify.mjs` | 改：加第三區初始資料的檢查 | 3 |
| `src/web/usage/where/WhereSection.tsx` | 新增：標題列（切換、監控上一次跑）與四塊的容器 | 4 |
| `src/web/usage/where/TotalCard.tsx`、`StationShareCard.tsx`、`TopTasksTable.tsx`、`HeavyRoundsTable.tsx` | 新增 | 4 |
| `src/web/usage/where/useWhere.ts`、`api.ts`、`format.ts` | 新增：讀路由、保留上一次、倍數與百分比的字樣 | 4 |
| `src/web/usage/UsagePage.tsx`、`src/web/App.tsx` | 改：把 `tick` 與 `active` 傳下去，第三區掛在四張卡下面 | 4 |
| `src/web/styles.css` | 改：第三區樣式 | 4 |

沒有檔案在 `specs/usage-where/` 以外動 `.factory/` 的共用零件。`.factory/contract.json` 是產品自己的宣告。

## 6. Components & Interfaces

### 6.1 輪的讀取（Full Block，標記為碰資料與快取）

```
WhereRound = {
  id: string                  // spanId，沒有就用「檔名:序號」
  at: number                  // 開始時間，毫秒
  task: number | null
  station: Station | null     // fac.skill 對得到八站才有
  skill: string | null        // 只在伺服器內部用，判斷 fac-monitor，不進回應
  tokens: number | null
  cost: number | null
  turns: number | null        // fac.num_turns
  prompt: number | null       // llm.token_count.prompt
  cache_read: number | null   // llm.token_count.prompt_details.cache_read
  result: "success" | "failure" | "other"
}
readWhereRounds(dirs: string[], cache?): { ok: boolean; rounds: WhereRound[] }
```

| 規則 | 說明 |
|---|---|
| 讀哪些 span | 根 span（沒有 `parentSpanId`）、有合法開始時間。**缺 token、金額、站、任務編號都照收**，缺的欄位是 `null`。沒有開始時間的輪放不進任何範圍，略過 |
| 與 `usage-rounds.ts` 的差別 | 那一支缺一個欄位整輪跳過。這一支各欄各算（Req 2.5、8.3 要寫出缺了幾輪）。兩支並存，各讀各的，不動第一區 |
| 成敗 | 用 `traces.ts` 匯出的 `resultOf`，與任務頁同一個判法 |
| 站 | `fac.skill` 對 `STATION_SKILL`。對不到是 `null`（Req 3.4） |
| `dirs` | github 模式一個（`.factory/traces`）；seed 模式依情境一到兩個。**任何一個目錄讀不到就 `ok: false`**，不快取失敗。目錄在但是空的是 `ok: true`、沒有輪 |
| 重複 | 同一個 `spanId` 只算一次，同 `readTraceIndex` |
| 單檔上限、符號連結 | 用 `readableFile` 與 `MAX_FILE_BYTES` |
| 快取 | 鍵是各目錄的簽名串起來。簽名沒變回上次的清單。**快取的是清單，不是結果**：範圍與「現在」每次重算 |

### 6.2 統計（Full Block，有多種做法）

```
computeWhere(rounds, { range: "24h"|"7d"|"all", nowMs, ratio }): WhereResponse 的內容（ok 之外）
```

每一條規則都是 Requirement 的字面做法，寫出來是為了實作時不各猜各的：

| 項目 | 規則 |
|---|---|
| 範圍 | `24h`：`at >= now - 24h`；`7d`：`at >= now - 7d`；`all` 不限。上界不限（未來的輪也算，不丟）。**監控上一次跑不看範圍**（Req 7.2） |
| 總量 | 範圍內所有輪：輪數；token 是有值的輪的加總，`tokens_missing` 是缺 token 的輪數；金額同理。全部都缺時該項是 `null`，不是 0 |
| 各站占比 | 每一站：範圍內該站有 token 的輪的 token 加總。百分比 = 該站加總 ÷ **總量的 token**，四捨五入到整數。**分母是總量，所以八站加起來可能不到 100%**：缺站別的輪也在分母裡，畫面上有「另有 N 輪不屬於八站」交代。總量 token 是 `null` 或 0 時，百分比是 `null`，畫面不畫成 0% |
| 站的輪數 | 範圍內該站所有輪（含缺 token 的），沒有輪的站不放進清單（Req 3.2） |
| 各站中位數 | 範圍內該站**有 token 的**所有輪（含沒有任務編號的）取中位數。沒有一輪有 token 是 `null`（Req 3.7）。偶數輪取中間兩個的平均，與 `trace-stats.ts` 的 `median` 同法 |
| 不屬於八站 | `station === null` 的輪數，放 `unknown_rounds`。它們進總量，不進各站 |
| 最重的任務 | 只算 `task !== null` 的輪（不分站，含站別對不到的）。依任務分組：token 加總（缺的不加）、金額加總、輪數、`has_missing`（任一輪缺 token 或金額）、來回次數加總、重讀占幾成。排序：token 由多到少，同數取編號小的在前，token 是 `null` 的排最後。取前 10（Req 4.1、4.5） |
| 重讀占幾成 | 一輪：`cache_read ÷ prompt`，兩個都有而且 `prompt > 0` 才算，否則 `null`。任務：只加總兩個都有的輪，再相除；沒有這樣的輪是 `null`。四捨五入到整數（Req 6.4） |
| 來回次數 | 一輪：`turns`。任務：有值的輪的加總；全部都缺是 `null`（Req 6.3、6.5） |
| 特別重的輪 | 對**有任務編號、有站、有 token** 的輪：`median(station) > 0` 且 `tokens > 0` 且 `tokens >= ratio × median(station)`。`median(station)` 就是各站占比那一個數（同一份算出來，不算兩次）。中位數是 0 或 `null` 的站整站不判斷（Req 5.8）。中位數**含被判斷的那一輪**，同 `trace-stats.ts` 的 `highFlags` |
| 倍數 | `tokens ÷ median`，回原值，畫面四捨五入到一位小數（「平常的 6.4 倍」）。排序：token 由多到少，取前 10 |
| `ratio` | 路由傳進來，純函式不讀檔 |

### 6.3 `GET /api/usage/where`（Full Block，碰資料）

```
GET /api/usage/where?range=24h|7d|all        （預設 7d；其他值當預設）
WhereResponse = {
  ok: boolean                                  // false：動作紀錄讀不到，其餘欄位是空的
  range: "24h" | "7d" | "all"
  ratio: number                                // 特別重的倍數門檻，畫面說明用
  total: { rounds; tokens: number|null; cost: number|null; tokens_missing; cost_missing }
  stations: { station: Station; rounds; tokens: number|null; share_pct: number|null; median_tokens: number|null }[]
  unknown_rounds: number
  tasks: { task; tokens: number|null; cost: number|null; rounds; has_missing: boolean; turns: number|null; cache_pct: number|null }[]
  heavy: { id; task; station; tokens; cost: number|null; ratio: number; turns: number|null; cache_pct: number|null }[]
  monitor: { state: "none" } | { state: "ok"; at: string; result: "success"|"failure"|"other" }
}
```

| 規則 | 說明 |
|---|---|
| 方法 | 只有 GET。github 模式只看 `range`，不看別的 query |
| 標頭 | `Cache-Control: no-store` |
| 失敗 | 讀取丟錯或目錄讀不到：HTTP 200、`ok: false`（Req 8.2）。整條連不上由前端當讀取失敗 |
| `ratio` | 讀 `factory.json` 的 `monitor.outliers.ratio_to_median`，正的有限數才算；缺、壞、讀不到用 `HIGH_FACTOR`（2，`shared/trace-rules.ts`）。每次請求走 `readJsonCached`，檔案沒變不重新解析 |
| 監控 | 全部輪裡 `skill === "fac-monitor"` 開始時間最大的一輪，不受範圍影響。沒有是 `none`；目錄讀不到時 `ok: false`，前端寫讀不到，不寫 `none`（Req 7.3、7.4） |
| 日誌 | 走既有的中介層，只記時間、路徑樣板、狀態碼、錯誤種類（Req 10.5） |
| seed 情境 | 只有 seed 模式讀 `?seed-where=`，值見第 8 節。github 模式不看 |
| 與 `/api/usage` | 不改它。兩條路由各自讀、各自失敗 |

### 6.4 畫面（Full Block：每個欄位寫出從哪裡來）

| 區 | 欄位 | 從哪來 |
|---|---|---|
| 標題列 | 目前選哪一段 | `WhereSection` 內部的 `range` 狀態；三個按鈕帶 `aria-pressed`（Req 1.5） |
| 標題列 | 監控上一次跑：時間、成敗 | `WhereResponse.monitor`（新）。時間用既有的 `hhmm()` 之外要有日期，在 `where/format.ts` 組絕對時間 |
| 總量 | 輪數、token、金額 | `WhereResponse.total`（新）。金額與 token 的字樣用 `usage/format.ts` 既有的 `formatCost`、`formatTokens` |
| 總量 | 缺了幾輪 | `total.tokens_missing`、`total.cost_missing`（新） |
| 各站占比 | 站名、橫條、百分比、一輪平常 | `WhereResponse.stations[]` 的 `station`、`share_pct`、`median_tokens`（新） |
| 各站占比 | 另有幾輪不屬於八站 | `WhereResponse.unknown_rounds`（新） |
| 最重的任務 | 編號、token、金額、輪數、有缺標示 | `WhereResponse.tasks[]`（新）。連結是 `#/task/<編號>`，與 `PipelineMap` 的卡同一個形狀 |
| 最重的任務 | 標題 | `Task.title`，用 `task` 在 `tasks` 找；找不到只寫 `#編號`（Req 4.6）。`tasks` 與 `WorkersCard` 同一個來源，`UsagePage` 已經有 |
| 最重的任務 | 細節：來回次數、重讀占幾成 | `tasks[].turns`、`tasks[].cache_pct`（新）。`null` 寫「沒有紀錄」 |
| 特別重的輪 | 編號、站、token、金額、倍數 | `WhereResponse.heavy[]`（新） |
| 特別重的輪 | 細節 | `heavy[].turns`、`heavy[].cache_pct`（新） |
| 說明字 | 「達同站中位數 N 倍」 | `WhereResponse.ratio`（新），不手寫數字 |
| 讀取失敗 | 動作紀錄讀取失敗 | `WhereResponse.ok === false` 或請求失敗 |

| 規則 | 說明 |
|---|---|
| `useWhere(active, tick, range)` | 做法照 `useUsage`：`active` 為真時讀一次，`tick` 變就再讀；**`range` 變也立即讀一次**，並中止還在飛的那一次。失敗不清掉上一次的結果，回 `stale: true`（Req 8.4）。沒有自己的計時器（Req 9.2） |
| 換範圍時 | 保留舊的數字直到新的回來，不閃成空白；舊的是別的範圍時，標題列寫「更新中」，不讓舊範圍的數字冒充新範圍。標題列的 `aria-pressed` 立即跟著換 |
| `api.ts` | `whereUrl(search, range)`：`range` 只放行三個值；`seed-where` 只放行第 8 節的值，其餘丟掉（做法照 `usage/api.ts`） |
| 失敗的範圍 | 這一區自己的失敗只顯示在這一區，不影響四張卡（Req 8.5）。`UsagePage` 的「用量讀取失敗」是第一區的，不蓋掉第三區 |
| 展開 | 每一列一個「細節」按鈕，`aria-expanded`，預設收起（Req 6.1、6.6）。展開的狀態用 `Set<編號 或 輪 id>`，重讀後保留 |
| 長標題 | 截斷加 Tooltip（Req 4.7）。數字用等寬數字，切換範圍版面不跳（Req 2.6） |
| 版面 | 總量、各站占比、兩張表整寬直排。中位數在窄視窗改排到橫條下一行，用 CSS 換行，不用 JS 量寬度（Req 9.1） |

### 6.5 其他塊（Summary Only）

| 塊 | 一段話 |
|---|---|
| seed 專用的初始資料 | `seed/where-traces/` 放第三區預設要的輪，時間相對 `seed/now.txt`：一部分在 24 小時內、一部分在 24 小時到 7 天之間、一部分更早（讓三個範圍的數字不同）。任務編號取自 `seed/issues.json` 有的，標題才找得到；放幾筆沒有的，讓「只寫編號」也看得到。一個「特別重」的輪屬於只有 1 到 2 輪的任務，所以任務頁不會標「偏高」；另一個「偏高」的例子用現有的 `t102`，驗證站才看得出兩者並存（Req 11.6） |
| 極端量 | `seed/where-extreme/` 放很大的 token、缺 token 與缺金額的輪、不帶站別的輪。長標題用 seed 裡現有最長的任務標題，沒有的話只靠單元測試驗截斷，並寫進第 11 節 |
| `seed-verify` | 加：兩個新目錄的檔案合法、三個範圍都有輪、至少 8 站有輪、10 筆以上任務、至少一輪達同站中位數 2 倍、有一輪 `fac-monitor`；且 `seed/traces/` 本身沒有改（Req 11.1、11.4、11.5） |

## 7. Data Models

| 模型 | 位置 | 說明 |
|---|---|---|
| `WhereResponse` 與子型別 | `src/shared/model.ts` | 第 6.3 節。前後端共用 |
| `WhereRound` | `where-rounds.ts` 內部 | 第 6.1 節，不出伺服器 |
| 簽名快取 | 記憶體 | 清單，不寫檔 |

沒有新的持久化資料，沒有新的寫入路徑。

## 8. System Flows

**一次讀取（重讀或換範圍）：**

```mermaid
sequenceDiagram
  participant P as 第三區
  participant H as useWhere
  participant S as GET /api/usage/where
  participant D as 本機檔案
  P->>H: tick 變了，或廠主換了範圍
  H->>S: 讀一次，帶 range
  S->>D: 目錄簽名、factory.json
  D-->>S: 簽名沒變就是上次的清單
  S->>S: computeWhere
  S-->>H: WhereResponse
  H-->>P: 畫四塊與監控
```

**會被反覆叫的東西：**

| 路徑 | 多久被叫一次 | 一次做多少事 |
|---|---|---|
| `GET /api/usage/where` | 用量頁開著時，每一輪首頁重讀結束一次（約 30 秒）；廠主每按一次切換多一次。頁面沒開不叫 | 一次 `readdir` 加每個動作紀錄檔一次 `lstat`（現有約 1700 個檔）；簽名沒變不開檔、不解析；一次讀 `factory.json`（`stat`，沒變回快取）；然後對輪的清單做一次線性掃描加每站一次排序 |
| 簽名變了的那一次 | 動作紀錄多一個檔或有檔被改的時候 | 只那一次整理清單；`readJsonCached` 以單檔簽名快取，沒變動的檔仍不重讀 |
| 前端 `useWhere` | 同上，**沒有自己的計時器** | 一個 `fetch` |

兩個數字乘起來：約每 30 秒 1700 次 `lstat`，加上對幾千輪的線性計算，與 `/api/usage` 同一個量級。兩條路由各自 `lstat` 一輪，所以頁面開著時是兩倍，約 113 次每秒。可以接受，但列進第 11 節。動作紀錄檔本身的解析兩條路由共用 `readJsonCached`，不會各解析一次。

時鐘與資料分開：「現在」由伺服器的 `now()` 在請求時算（seed 模式是固定的 `seed/now.txt`）；輪的清單只在簽名變時才更新。

**seed 情境（只有 seed 模式讀 `?seed-where=`，可用逗號接多個）：**

| 值 | 效果 |
|---|---|
| `empty` | 輪的清單當作空的：每個範圍都沒有輪，但目錄讀得到。監控上一次跑也是 `none` |
| `no-monitor` | 照常算，但拿掉 `fac-monitor` 的輪 |
| `fail` | `ok: false` |
| `extreme` | 讀 `seed/where-extreme/`，不讀預設那一份（兩個目錄都是 `seed/traces/` 之外的另一份） |

前端 `api.ts` 只放行這些值。四個情境的 `from` 都寫 `specs/usage-where/`，登記進 `contract.json` 的 `preview.scenarios`：沒有動作紀錄、還沒有監控紀錄、動作紀錄讀取失敗、極端量。

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| 讀取 | 缺 token、缺金額、缺站別、缺任務編號的輪都收；沒有開始時間略過；`fac-monitor` 的輪收；同一 `spanId` 只算一次；壞檔略過；目錄讀不到 `ok: false` 且不快取；空目錄 `ok: true` |
| 統計 | 三個範圍的邊界（剛好 24 小時前一毫秒與後一毫秒）；總量含無任務編號的輪；缺值只寫缺了幾輪，不當 0；占比四捨五入、分母是總量、`unknown_rounds`；每站中位數含無任務編號的輪、偶數輪、全缺是 `null`；最重的任務排序、同數取編號小、`null` 排最後、不到 10 筆不湊；特別重：剛好 2 倍算、不到不算、中位數 0 或 `null` 不判斷、不要求同任務 3 輪、`ratio` 換成 3 時結果變；重讀占幾成與來回次數（輪與任務的加總、缺值） |
| 與「偏高」並存 | 同一份資料：任務頁的「偏高」判法與字樣一個字不變（現有測試不改）；這一區的標示字樣不含「偏高」 |
| **請求預算（效能）** | 注入假的 `FsOps`。呼叫路由 N 次（模擬 60 秒、每 30 秒一次，目錄沒變）：每個動作紀錄檔的 `readFileSync` 總共 ≤ 1 次，`readdirSync` ≤ N 次；假的 octokit 的 `request` 呼叫數 = 0。超過就紅。跑在 `commands.test` 裡。再加一條：同一個測試裡連呼叫 `/api/usage` 與 `/api/usage/where`，檔案內容仍 ≤ 1 次 |
| 路由 | `range` 其他值當預設；`ok: false` 時其餘欄位是空的；github 模式忽略 `seed-where`；回應裡沒有路徑與 span 文字欄位；`ratio` 讀 `factory.json`，缺或壞用 2 |
| 畫面 | 每一塊的空狀態與失敗；缺值寫「沒有紀錄」不寫 0；切換鈕 `aria-pressed`；切換立即重讀並中止上一次；重讀失敗保留舊數字並寫出失敗；任務編號連結到 `#/task/<編號>`；細節 `aria-expanded` 且鍵盤可開；長標題截斷加 Tooltip；中位數窄視窗換行；第一區的四張卡在第三區失敗時不受影響 |
| 初始資料 | `npm run seed:verify` 通過，並檢查第 6.5 節那幾條；`seed/traces/` 的檔一個字不變 |
| 驗證站證據 | 預設畫面（7 天）；24 小時與全部各一張；第 8 節每個情境各一張；展開細節一張；亮色與暗色各一張；特別重與「偏高」並存的證據。**要真瀏覽器的完成狀態寫成驗證站證據** |

## 10. Integration & Migration Notes

| 項目 | 說明 |
|---|---|
| 上線順序 | 1 → 2 → 3 → 4。每一塊合併後 CI 都是綠的：第 1、2 塊沒有畫面，第 3 塊只加檔案，第 4 塊才有畫面 |
| 現有行為 | `/api/usage`、第一區四張卡、`usage-rounds.ts`、`trace-stats.ts`、`TraceCard` 的「偏高」都不動 |
| `traces.ts` | 只加 `export`，沒有改任何函式本體 |
| seed 的時間 | 全部相對 `seed/now.txt`（2026-12-04T12:00:00Z）。24 小時邊界附近的輪放離邊界遠一點，免得本機時區或秒的差異讓畫面抖 |
| `contract.json` | 加四條：這段時間沒有紀錄、還沒有監控紀錄、動作紀錄讀取失敗、極端量。`from` 都寫 `specs/usage-where/` |
| 回滾 | 全是新增（`traces.ts` 只多三個 `export`）。要退就移掉路由與第三區，現有畫面不受影響 |

## 11. Open Questions / Risks

1. **各站占比的分母是總量。** 八站加起來可能不到 100%（有輪缺站別，或缺 token 的輪不在分子也不在分母，這一種不影響）。畫面有「另有 N 輪不屬於八站」交代。照 Requirement 3.1「占範圍內 token 總量」的字面做。要改成分母只含八站，是改 Requirement 3.1。
2. **缺 token 的輪不進中位數，也不判斷特別重。** 同時它們在輪數裡。總量寫「缺了幾輪」，各站不再單獨寫。猜錯了要改：Requirement 3.6。
3. **中位數含被判斷的那一輪。** 與 `trace-stats.ts` 的 `highFlags` 一致，所以同一站只有 1 到 2 輪時，那一輪必然是中位數，只有 `ratio` 小於等於 1 才會列。猜錯了要改：Requirement 5.1。
4. **預設資料會讓各站平常維持不變，但要靠另一個目錄。** Requirement 11.5 要求現有各站平常與輪表不變，而 11.1 要求第三區有八站、10 筆任務。兩者同時成立的辦法是新資料放在 `seed/where-traces/`，只有第三區的讀取讀它。猜錯了要改：把新檔放進 `seed/traces/`，並接受各站平常跟著變，那要改 Requirement 11.5。
5. **極端量的長標題。** 標題來自 `seed/issues.json`，而加一筆長標題的任務會影響產線圖與其他頁。這份設計不加。seed 裡現有最長的標題不夠長的話，截斷與 Tooltip 只靠單元測試驗，證據只錄得到實際的最長標題。猜錯了要改：開一筆任務決定要不要在 `seed/issues.json` 加一筆。
6. **頁面開著時兩條路由各 `lstat` 一輪動作紀錄目錄。** 約 113 次每秒，沒有解析。再大一個數量級時要把兩條共用一份目錄簽名，現在不做。
7. **「全部」的量。** 輪的清單全在記憶體，約幾千輪、每輪幾個欄位，幾 MB。再大的時候要改成只留聚合，現在不做。
8. **時間範圍用開始時間。** 跨過範圍邊界的長輪算在開始的那一邊，與 Requirement 1.3 一致。
9. **名稱：** 任務內文說「最重的 10 筆任務」，這份設計的排序是 token，不是金額。兩者幾乎同序但不一定。照 Requirement 4.1 的字面（token）。

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊（第 6 節） |
|---|---|
| 1.1 | 6.4（掛在 `UsagePage` 四張卡下面、整寬直排） |
| 1.2、1.4、1.5 | 6.4（`useWhere` 的 `range`、`aria-pressed`） |
| 1.3 | 6.2（範圍） |
| 1.6、8.5 | 6.3（另一條路由）、6.4（失敗只在這一區） |
| 2.1、2.2、2.3 | 6.2（總量）、6.3、6.4（總量欄位） |
| 2.4 | 6.4（總量，固定一行字） |
| 2.5 | 6.2（缺值）、6.3（`tokens_missing`、`cost_missing`） |
| 2.6 | 6.4（等寬數字） |
| 3.1、3.2、3.3、3.4、3.5 | 6.2（各站占比、不屬於八站）、6.3、6.4（各站占比） |
| 3.6、3.7 | 6.2（各站中位數）、6.4 |
| 4.1、4.2、4.3、4.5、4.8 | 6.2（最重的任務）、6.3、6.4 |
| 4.4、5.5 | 6.4（連結 `#/task/<編號>`） |
| 4.6、4.7 | 6.4（標題與長標題） |
| 5.1、5.2、5.3、5.4、5.6、5.8 | 6.2（特別重的輪、倍數）、6.3（`ratio`）、6.4 |
| 5.7 | 第 10 節（不動 `trace-stats.ts` 與 `TraceCard`）、第 9 節並存測試 |
| 6.1、6.2、6.6 | 6.4（展開） |
| 6.3、6.4、6.5 | 6.2（重讀占幾成、來回次數）、6.4 |
| 7.1、7.2、7.3、7.4、7.5 | 6.3（`monitor`）、6.4（標題列） |
| 8.1、8.2、8.3 | 6.1（缺值照收）、6.3（`ok`）、6.4（空狀態與失敗） |
| 8.4 | 6.4（`useWhere` 保留上一次） |
| 9.1、9.4、9.5 | 6.4（版面、對比、標題） |
| 9.2 | 6.4（`useWhere` 沒有計時器）、第 5 節 `App.tsx` |
| 9.3 | 6.1（簽名快取）、第 8 節、第 9 節請求預算 |
| 9.6 | 第 4 節（標題在前端找）、第 9 節請求預算 |
| 10.1、10.2、10.3、10.4 | 第 4 節資安、6.3（只有 GET）、6.4（沒有按鈕） |
| 10.5 | 6.3（日誌） |
| 10.6 | 6.3（回應欄位）、第 4 節 |
| 11.1、11.4、11.5、11.6 | 6.5（seed 專用的初始資料、`seed-verify`） |
| 11.2、11.3 | 第 8 節 seed 情境、第 10 節（`contract.json`） |

| 塊 | 對到的驗收條件 |
|---|---|
| 6.1 輪的讀取 | 2.5、3.4、7.1 至 7.5、8.3、9.3 |
| 6.2 統計 | 1.3、2.1 至 2.3、3.1 至 3.7、4.1 至 4.3、4.5、4.8、5.1 至 5.4、5.6、5.8、6.3 至 6.5 |
| 6.3 路由 | 1.6、2.5、5.1、7.x、8.2、9.6、10.1 至 10.6 |
| 6.4 畫面 | 1.1、1.2、1.4、1.5、2.4、2.6、3.x、4.4、4.6、4.7、5.5、6.1、6.2、6.6、8.1、8.4、8.5、9.1、9.2、9.4、9.5 |
| 6.5 初始資料 | 11.1 至 11.6 |

每一條驗收條件都對得到塊，每一塊都對得到驗收條件。
