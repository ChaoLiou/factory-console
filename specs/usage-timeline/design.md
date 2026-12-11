# 技術設計 — usage-timeline

來源任務：#734。需求見 `requirements.md`（已核准，額度改成已使用量是 2026-12-11 廠主同意的修正）。畫面方案見 `ui/usage-timeline.html`。接在 `specs/usage-page/`（#733）與 `specs/usage-where/`（#735，已完成）上，加用量頁第二區「怎麼變化」。

## 1. Overview

用量頁多一區「怎麼變化」。資料全部來自三份本機的東西：動作紀錄（`.factory/traces`）、派工紀錄（`.factory/dispatch-rounds.jsonl`）、`.factory/factory.json` 的 git 歷史。不存、不打 GitHub。

| 要做的 | 現況 |
|---|---|
| 一支讀派工紀錄整份的讀取：每一行的時間、工人數、停派原因、GraphQL 已使用量、CPU、記憶體 | `dispatch-rounds-tail.ts` 只讀檔尾最後一行，取 GraphQL 額度。不能直接用，要另寫一支，只讀、增量讀 |
| 一支讀 `factory.json` 改動歷史的讀取 | 沒有。伺服器只在 `config.ts` 用 `execFileSync("git", …)` 取 remote。要新增一支，同樣不經 shell、不連網 |
| 輪的時間長度 | `where-rounds.ts` 的 `WhereRound` 沒有長度，`traces.ts` 的 `durationOf` 沒匯出。加一個欄位、匯出一個函式，行為不動 |
| 一組純函式：範圍、長條分桶、階梯與折線降點、停派時段、5 小時上限次數、前後比較 | 都沒有 |
| 一條新的只讀路由 `GET /api/usage/timeline?range=&compare=` | `/api/usage`、`/api/usage/where` 不動。第二區自己失敗、自己切換範圍 |
| 前端第二區：切換、六張卡、前後比較表 | `UsagePage` 只有第一區與第三區 |

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 一條路由回第二區要的全部，失敗只影響自己、只影響用到那種紀錄的塊（Req 8.2） | 保留比 30 天更久的派工紀錄（範圍不包含） |
| 派工紀錄約 4 萬行，傳給前端前降到固定點數（Req 9.4） | 新增任何儲存、寫檔、打 GitHub 的請求 |
| 切換範圍與換比較的改動，都是新的一次請求，立即重算 | 判斷設定改得好不好（只寫變多、變短、變長） |
| 預覽造得出每一種情境，且現有的各頁不變 | 改 `/api/usage`、第三區、任務頁、各輪表 |
| 完成幾筆任務用前端已有的 `tasks`，不新增打 GitHub（Req 9.7） | 手機版專屬版面（沿用 #733） |

## 3. Boundary Commitments

| # | Boundary | 做什麼 | 可以獨立完成的理由 |
|---|---|---|---|
| 1 | 計算 | 派工紀錄讀取（增量）、設定改動歷史讀取、`WhereRound` 加長度、純函式統計、`shared/model.ts` 的新型別 | 沒有路由、沒有畫面，單元測試就驗得到。現有行為不動 |
| 2 | 路由 | `GET /api/usage/timeline`、`app.ts` 與 `main.ts` 接線、seed 情境開關 | 只依賴第 1 塊。沒有 seed 檔時照樣回得出空狀態 |
| 3 | 預覽初始資料 | `seed/timeline/` 底下的派工紀錄、動作紀錄、設定改動，`contract.json` 的 `preview.scenarios`，`seed-verify` 的檢查 | 只加檔案。第 2 塊讀它，缺檔時是空狀態 |
| 4 | 畫面 | 第二區的元件、圖、`useTimeline`、`api.ts`、樣式、掛進 `UsagePage` | 讀第 2 塊的回應。排最後，要錄畫面就要有第 3 塊的資料 |

順序：1 → 2 → 3 → 4。第 3 塊不依賴第 2 塊的 code，但放在第 2 塊之後，才驗得到 `seed-verify` 與路由讀得到它。

## 4. Architecture

```mermaid
flowchart LR
  subgraph disk[本機]
    T[traces 目錄]
    R[dispatch-rounds.jsonl]
    G[git log 的 factory.json]
    F[factory.json]
    X[seed 專用的 timeline 目錄]
  end
  subgraph server[伺服器]
    A[輪的讀取與簽名快取]
    B[派工紀錄的增量讀取]
    C[設定改動歷史，60 秒快取]
    S[統計純函式]
    W["GET /api/usage/timeline"]
  end
  subgraph web[前端]
    H[useTimeline]
    P[第二區]
    K[首頁同一條重讀]
    Q[任務清單 tasks]
  end
  T --> A
  R --> B
  G --> C
  X --> A
  X --> B
  X --> C
  F --> S
  A --> S
  B --> S
  C --> S
  S --> W --> H --> P
  K --> H
  Q --> P
```

| 節點 | 說明 |
|---|---|
| 輪的讀取與簽名快取 | 就是 `where-rounds.ts` 的 `readWhereRounds`，多讀一個長度欄位。第三區與第二區共用同一份快取，同一個目錄簽名只解析一次 |
| 派工紀錄的增量讀取 | 記住上次讀到的位元組位置。檔案變長就只讀新增的那一段；檔案變短（派工在丟過期的行）或開頭換了就整份重讀。見 6.2 |
| 設定改動歷史 | 一次 `git log -p` 只看 `.factory/factory.json`，結果存在記憶體 60 秒。見 6.3 |
| seed 專用的 timeline 目錄 | 只有 seed 模式讀。與 `seed/dispatch-rounds.jsonl`、`seed/traces/` 分開，現有的第一區額度、第三區、任務頁與各輪表不變（Req 11.5） |
| 任務清單 | 「完成幾筆」在前端用 `tasks` 的 `closed_at` 數，伺服器只回兩邊的起訖時間（Req 6.4、9.7） |

**資安：** 沒有憑證進前端、沒有寫入、沒有新的出站請求。`git log` 用 `execFile`、參數寫死、不經 shell、只讀；路徑來自 `config.local_path`，不來自請求。回應只有數字、站名、任務編號、時間、設定項名稱與值，不回路徑、不回 span 的文字欄位（Req 10.6）。commit 標題只在解析不出設定項時放進回應（Req 7.3），取前 80 字。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/server/local/traces.ts` | 改：匯出 `durationOf`，行為不動 | 1 |
| `src/server/local/where-stats.ts` | 改：匯出 `medianOf`，行為不動 | 1 |
| `src/server/local/where-rounds.ts` | 改：`WhereRound` 加 `duration_ms: number \| null`，`roundOf` 填它。其他不動 | 1 |
| `src/server/local/timeline-rounds.ts` | 新增：讀派工紀錄成 `DispatchRow[]`，增量讀、壞行略過 | 1 |
| `src/server/local/factory-changes.ts` | 新增：讀 `factory.json` 的改動歷史成 `ConfigChange[]`，注入 `runGit`，60 秒快取 | 1 |
| `src/server/local/timeline-stats.ts` | 新增：純函式 `computeTimeline` | 1 |
| `src/shared/model.ts` | 改：新增 `TimelineResponse` 與子型別 | 1、2、4 |
| `src/shared/timeline.ts` | 新增：停派原因文字表、最少完成幾筆（3）、「差不多」的比例（5%）、`GAP_MS` 等常數，前後端共用 | 1、4 |
| `src/server/routes/usage-timeline.ts` | 新增：`GET /api/usage/timeline`、seed 情境 | 2 |
| `src/server/app.ts` | 改：註冊 `registerUsageTimelineRoutes`，把 `usage.timelineDir`、`usage.roundsFile` 傳進去 | 2 |
| `src/server/main.ts` | 改：`usageDirs` 在 seed 模式多給 `timelineDir`（`seed/timeline`） | 2 |
| `seed/timeline/rounds.jsonl` | 新增：派工紀錄，至少 2 天、含 3 段以上停派（`usage-limit`、`github-quota` 各至少一段）、有一段斷開 | 3 |
| `seed/timeline/rounds-extreme.jsonl` | 新增：極端量（很大的數字、缺欄位、不認得的 `halt`、很多段） | 3 |
| `seed/timeline/traces/*.json` | 新增：補到至少 7 天的輪，含各站、至少 6 筆完成的任務橫跨兩次設定改動 | 3 |
| `seed/timeline/changes.json`、`changes-extreme.json` | 新增：設定改動（至少 2 次、極端量的很長說明與很多次） | 3 |
| `.factory/contract.json` | 改：`preview.scenarios` 加幾條，見第 8 節。任務內文要寫明「改 `contract.json` 的 `preview.scenarios`」 | 3 |
| `scripts/seed-verify.mjs` | 改：加第二區初始資料的檢查 | 3 |
| `src/web/usage/timeline/TimelineSection.tsx` | 新增：標題列（切換）與六塊的容器 | 4 |
| `src/web/usage/timeline/UsageBars.tsx`、`WorkersStep.tsx`、`QuotaLine.tsx`、`MachineLine.tsx`、`LimitHits.tsx`、`CompareTable.tsx` | 新增 | 4 |
| `src/web/usage/timeline/chart.ts` | 新增：座標換算、標線與底色的共用小函式（手寫 SVG，不加圖表套件） | 4 |
| `src/web/usage/timeline/useTimeline.ts`、`api.ts`、`format.ts` | 新增：讀路由、保留上一次、字樣 | 4 |
| `src/web/usage/UsagePage.tsx`、`src/web/App.tsx` | 改：第二區掛在第三區（`WhereSection`）之前，傳 `active`、`tick`、`tasks` | 4 |
| `src/web/styles.css` | 改：第二區樣式 | 4 |

沒有檔案在 `specs/usage-timeline/` 以外動 `.factory/` 的共用零件。`.factory/contract.json` 是產品自己的宣告。

## 6. Components & Interfaces

### 6.1 輪的長度與用量（Summary Only）

`where-rounds.ts` 現有的 `WhereRound` 加 `duration_ms`（根 span 結束減開始，缺就是 `null`）。用量長條的桶、每站每輪的中位時間、每筆任務的 token 都從這一份算。缺 token 的輪照收、缺的欄位是 `null`，與第三區一致，Req 2.6 的「缺了幾輪」直接數 `null`。

### 6.2 派工紀錄的讀取（Full Block，碰資料與快取）

```
DispatchRow = {
  at: number                      // 毫秒
  running: number | null          // 同時有幾個工人
  halt: string | null             // 空字串與 null 都是沒停
  used: number | null             // graphql.limit - graphql.remaining
  limit: number | null
  cpu: number | null              // machine.cpu.busy，0 到 1，轉成 0 到 100
  mem: number | null              // machine.memory.used / total，0 到 100
}
readDispatchRows(file, cache?): { state: "ok"; rows: DispatchRow[] } | { state: "none" } | { state: "failed" }
```

| 規則 | 說明 |
|---|---|
| 檔案不存在 | `none`（Req 4.5）。其他讀不了（不是檔案、權限、一整份都不是 JSON）是 `failed`（Req 4.6），不快取失敗 |
| `running` | 數字就用它；陣列就取長度（現有 `seed/dispatch-rounds.jsonl` 與 `dispatch.py` 記的是任務編號清單，兩種都收）。其他是 `null` |
| 缺值 | 每個欄位各自判，缺一個只那個欄位是 `null`，那一行其他欄位照用（Req 8.3、4.4）。`at` 缺或不合法整行略過 |
| `halt` | 原值留著。認得與否由統計判，這裡不丟（Req 3.4） |
| 增量讀 | 記上次的 `size`、`mtimeMs` 與已解析到的位元組位置。`stat` 後：`size` 變大、而且上次最後一個位元組位置之前的第一行沒變 → 只讀新增的那一段，在最後一個換行處切開，半行留到下次。`size` 變小或第一行變了 → 整份重讀。`size` 與 `mtimeMs` 都沒變 → 回快取，不開檔（Req 9.3） |
| 上限 | 單檔超過 64 MB 當 `failed`。30 天約 20 MB，留 3 倍餘裕 |
| 符號連結 | 不跟，同 `readableFile` |
| 日誌與錯誤 | 不記檔案內容、不記路徑 |

### 6.3 設定改動歷史（Full Block，碰外部程序）

```
ConfigChange = {
  at: number                      // commit 的時間，毫秒
  items: { key: string; from: string | null; to: string | null }[]   // 空陣列 = 解析不出
  title: string                   // commit 標題，取前 80 字，只在 items 空時用
}
readConfigChanges(localPath, runGit, nowMs): { state: "ok"; changes: ConfigChange[] } | { state: "failed" }
```

| 規則 | 說明 |
|---|---|
| 指令 | `git -C <local_path> log -n 100 --format=%x1e%ct%x1f%s -p -U0 --no-color --no-ext-diff -- .factory/factory.json`。`runGit` 是注入的 `execFile` 包裝，有逾時（5 秒）與輸出上限（4 MB）。不經 shell |
| 解析 | 以 `%x1e` 切 commit。每個 commit 的 diff 裡，`-` 開頭與 `+` 開頭、形如 `"key": value,` 的行，同一個 `key` 一減一加配成一項，`from → to`。只有 `+` 是新增（`from` 是 `null`），只有 `-` 是移除。值是字串且超過 40 字、或是物件或陣列開頭，不放值（只放 `key`，`from`、`to` 是 `null`）。同一個 `key` 在檔案裡出現在不同層（例如兩個 `enabled`）時照出現順序配，配不上的歸入「解析不出」 |
| 排除 | `note` 之類說明用的 key 不放。名單寫死：`note`、`notes`、`description`。其他長字串照上一條處理 |
| 解析不出 | `items` 是空陣列，畫面用 `title`（Req 7.3）。commit 標題不進任何別的欄位（Req 10.6） |
| 範圍外 | 保留全部取回的（最多 100 次），由統計依範圍與比較的需要挑 |
| 快取 | 結果存在記憶體，**60 秒內不再跑 `git`**。失敗不快取。判斷「有沒有變」也要花一次 `git`，所以用時間，不用簽名（見第 11 節第 2 點） |
| 失敗 | `git` 不存在、不是 repo、逾時、輸出超過上限 → `failed`（Req 7.6）。不丟錯到路由外 |
| seed 模式 | 不跑 `git`，讀 `seed/timeline/changes.json`（同樣的 `ConfigChange[]`，`at` 是 ISO）。預覽不讀真的 git 歷史（Req 11.6） |

### 6.4 統計（Full Block，有多種做法）

```
computeTimeline(input, { range, compare, nowMs, minRemaining }): TimelineResponse 的內容（ok 之外）
input = { rounds: WhereRound[] | null, rows: DispatchRows結果, changes: 結果 }
```

每一條規則是 Requirement 的字面做法，寫出來是為了實作時不各猜各的：

| 項目 | 規則 |
|---|---|
| 範圍 | `24h`：`at >= now - 24h`；`7d`：`at >= now - 7d`；`all` 從各來源最早的一筆起。上界是現在。各來源各算一個 `from`（動作紀錄最早的輪、派工紀錄最早的行），回應帶出（Req 1.4、2.8、3.5） |
| 長條的桶 | `24h` 每小時、`7d` 與 `all` 每天，邊界用伺服器本機時區的整點與零點（同 `usageOf`，用 `Date` 的本機方法，不加減固定毫秒）。桶的起點落在範圍開始之前的，從範圍開始算 |
| 長條的值 | 桶內輪的 `cost` 與 `tokens` 加總；缺值的輪不加，各自數 `cost_missing`、`tokens_missing`。**沒有任何輪的桶是 `null`，不是 0**；整個範圍沒有輪是 `empty`（Req 2.7）。桶數上限：`all` 超過 180 天時每週一桶，防止極端資料 |
| 階梯 | 派工紀錄範圍內的行，`running` 有值的才進階梯。降點：行數超過 240 時，把範圍切成 240 等分，每份取 `running` 的最大值，加上該份第一行的時間。**相鄰兩行相隔超過 10 分鐘（`GAP_MS`）算斷開**：斷開處在回應裡是一個 `null` 點（Req 3.6）。一分鐘一行，所以 10 分鐘代表派工至少停了 9 次沒記 |
| 停派時段 | 範圍內連續 `halt` 同值的行合成一段，`from` 是第一行、`to` 是下一個不同值的行的時間；斷開處（相隔超過 `GAP_MS`）把那一段在最後一行加一個輪詢間隔（60 秒）結束，不拉到下一行。最後一段還沒結束的 `to` 是現在。原因文字查一張寫死的表（與 `dispatch.py` 的 `HALT_REASONS` 同五個 key 與同一組字，見第 11 節第 3 點）；查不到的 `reason` 是 `"other"`、`raw` 保留原值（Req 3.3、3.4）。段數超過 300 時，保留最長的 300 段，並回 `halt_truncated: true`（極端量用） |
| 已使用量 | 每行 `used = limit - remaining`，`limit` 或 `remaining` 缺就是 `null`。降點同階梯，每份取最大值。門檻 = `limit - minRemaining`（`limit` 取範圍內最後一個有值的）；`minRemaining` 由路由讀 `factory.json` 的 `dispatch.github_min_remaining`，缺、壞、讀不到用 500。圖下的「最高已使用量」是範圍內 `used` 的最大值；「超過門檻幾次」是連續超過算一次（同 5 小時上限的算法，一次進入、一次離開），沒有 `limit` 時不算，寫「不知道上限」 |
| 機器 | 每行 `cpu`、`mem`。降點同階梯，每份取最大值（廠主要看有沒有擠，平均會抹掉尖峰）。缺一邊只缺那一條線 |
| 5 小時上限 | 範圍內 `halt === "usage-limit"` 的連續行是一次。停了多久 = 停派時段的 `to - from`。範圍開始之前就已經在停的：從範圍開始算，`before_range: true`（Req 5.5）。回傳 `{ count, total_ms, hits: [{ from, ms, before_range, ongoing }] }`，`hits` 取最近 50 次 |
| 設定改動標線 | 範圍內的 `ConfigChange` 全部回（最多 100），每項 `at`、`label`（前 3 項串成「`parallel` 4 → 6」，超過加「等 N 項」）、`full`（全部項目，Tooltip 用）、`fallback_title`（只在解析不出時）。同一個 commit 一條線。標線疊在用量、工人數、機器三張圖，前端畫；超過 12 條時只畫標線不畫標籤，標籤全進 Tooltip（Req 7.5） |
| 比較：選哪一次 | `compare` 是改動的時間戳（毫秒）。沒給或不在範圍內的清單裡，用範圍內最近一次。**範圍內沒有改動，回 `compare: { state: "no-change" }`**（Req 6.9）。範圍用的是 `range` 的下限；「全部」會有比 7 天更早的改動，所以可以選到 |
| 比較：兩邊 | 設選到的改動時間是 `c`，下一次改動（沒有就現在）是 `n`。改之後 `[c, min(n, c + 7d)]`，長度 `L`。改之前 `[max(c - L, p), c]`，`p` 是再前一次改動的時間（沒有就不限）。兩邊長度可能因為「不跨過」而不同，這時**兩邊都縮成較短的那一個**：改之前是 `[c - L', c]`、改之後是 `[c, c + L']`，`L' = min(L, c - p)`，並回 `shortened: true`（Req 6.2、6.10）。再與資料有的範圍取交集：動作紀錄最早的時間、派工紀錄最早的時間，兩邊都縮成同一個長度，同樣回 `shortened: true`。縮到比 1 小時短就整張寫「兩邊都有紀錄的部分太短，不比」 |
| 比較：每筆任務 token | 兩邊各自：區間內的輪依 `task` 分組（沒有 `task` 的不進），token 加總（缺的不加），取各任務加總的中位數。沒有任務是 `null` |
| 比較：每站每輪時間 | 區間內有 `station` 與 `duration_ms` 的輪，依站取 `duration_ms` 的中位數。其中一邊沒有輪是 `null`（Req 6.6），不是 0 |
| 比較：停派 | 區間內所有停派時段（任何 `halt` 原因）的長度總和，與 5 小時上限那一項分開寫 |
| 比較：完成幾筆 | **伺服器不算。** 前端用 `tasks` 的 `closed_at` 落在各區間內的數量（`state === "closed"`）。伺服器回兩邊的 `from`、`to`（毫秒） |
| 樣本太少 | 前端判：任一邊完成的任務少於 3 筆，整張比較寫「樣本太少，不比」，不顯示中位數（Req 6.5）。伺服器照常算中位數、不判。數字 3 寫成 `shared` 的常數，前後端同一個 |
| 變化欄 | 前端算：兩邊都有值才算。差別小於 5% 寫「差不多」，其他用箭頭加「變多／變少／變長／變短」。**不上好壞的色**（Req 6.7）。5% 寫成常數，列進第 11 節 |
| 判斷中位數 | 偶數個取中間兩個的平均，與 `where-stats.ts` 的 `medianOf` 同法。**共用同一個 `medianOf`，不複製**：從 `where-stats.ts` 匯出，行為不動 |

### 6.5 `GET /api/usage/timeline`（Full Block，碰資料）

```
GET /api/usage/timeline?range=24h|7d|all&compare=<毫秒>      （range 預設 7d；其他值當預設；compare 不是正整數就丟掉）
TimelineResponse = {
  range: "24h" | "7d" | "all"
  now: string                                  // ISO，前端畫「現在」與估「還沒結束」
  sources: {                                   // 各來源自己的狀態與起點，失敗只影響自己
    traces:   { state: "ok" | "failed"; since: string | null }
    dispatch: { state: "ok" | "none" | "failed"; since: string | null; keep_days: number }
    changes:  { state: "ok" | "failed" }
  }
  usage:   { state: "ok" | "empty" | "failed"; bucket: "hour" | "day" | "week";
             points: { at: string; cost: number | null; tokens: number | null }[];
             cost_missing: number; tokens_missing: number }
  workers: { state; points: ({ at: string; running: number } | null)[]; halts: HaltSpan[]; halt_truncated: boolean }
  quota:   { state; points: ({ at: string; used: number } | null)[]; limit: number | null; threshold: number | null;
             max_used: number | null; over_count: number | null }
  machine: { state; points: ({ at: string; cpu: number | null; mem: number | null } | null)[] }
  limit_hits: { state; count: number; total_ms: number; hits: { from: string; ms: number; before_range: boolean; ongoing: boolean }[] }
  changes: { state; marks: { at: string; label: string; full: string; fallback_title: string | null }[] }
  compare: { state: "ok"; at: string; label: string; full: string;
             before: Side; after: Side; shortened: boolean;
             options: { at: string; label: string }[] }
         | { state: "no-change" } | { state: "too-short" } | { state: "failed" }
}
Side = { from: string; to: string; task_tokens_median: number | null; stations: { station: Station; median_ms: number | null }[]; halt_ms: number | null }
HaltSpan = { from: string; to: string; reason: "github-quota" | "usage-limit" | "code-changed" | "max-starts" | "docker-down" | "other"; raw: string | null }
```

| 規則 | 說明 |
|---|---|
| 方法 | 只有 GET。github 模式只看 `range`、`compare`，不看別的 query |
| 標頭 | `Cache-Control: no-store` |
| 失敗 | 每一塊自己 try／catch：動作紀錄壞了，`usage` 與比較的 token、站時間是 `failed`，工人數、額度、機器照回；派工紀錄壞了，反過來（Req 8.2）。整條路由仍回 HTTP 200。整條連不上由前端當讀取失敗 |
| 比較的來源 | 動作紀錄壞時比較整張 `failed`；派工紀錄壞時比較只缺「停派」一格（`halt_ms: null`），其他照算。設定歷史壞了比較整張 `failed`（沒有改動點） |
| `minRemaining` | 讀 `factory.json` 的 `dispatch.github_min_remaining`，正的有限數才算；缺、壞用 500。走 `readJsonCached`，檔案沒變不重新解析 |
| 日誌 | 走既有的中介層，只記時間、路徑樣板、狀態碼、錯誤種類（Req 10.5） |
| seed 情境 | 只有 seed 模式讀 `?seed-timeline=`，值見第 8 節。github 模式不看 |
| 與其他路由 | 不改 `/api/usage`、`/api/usage/where`。三條各自讀、各自失敗 |

### 6.6 畫面（Full Block：每個欄位寫出從哪裡來）

| 區 | 欄位 | 從哪來 |
|---|---|---|
| 標題列 | 目前選哪一段 | `TimelineSection` 內部的 `range` 狀態；三個按鈕帶 `aria-pressed`（Req 1.6） |
| 標題列 | 各來源從哪天起有、派工紀錄最多 30 天 | `TimelineResponse.sources`（新），`dispatch.keep_days` 來自伺服器讀 `factory.json` 的 `dispatch.round_log_days`，缺用 30 |
| 用量 | 長條的時間、金額、token | `TimelineResponse.usage.points[]`（新）。數字字樣用 `usage/format.ts` 既有的 `formatCost`、`formatTokens` |
| 用量 | 缺了幾輪、動作紀錄從哪天起 | `usage.cost_missing`、`usage.tokens_missing`、`sources.traces.since`（新） |
| 用量 | 換算金額或 token | 元件內部狀態，預設金額，帶 `aria-pressed`（Req 2.2） |
| 工人數 | 階梯點 | `workers.points[]`（新） |
| 工人數 | 停派底色、原因文字 | `workers.halts[]`（新）。文字表在 `format.ts`，與伺服器端同一組 key，key 不認得走 `other` 並顯示 `raw` |
| 額度 | 已使用量折線、門檻線、最高、超過幾次 | `quota.points[]`、`threshold`、`max_used`、`over_count`（新） |
| 機器 | CPU 與記憶體兩條線 | `machine.points[]`（新）。兩條用線型（實線、虛線）加圖例區分（Req 4.3） |
| 5 小時上限 | 次數、總時間、每次的時間 | `limit_hits`（新）。絕對時間用 `usage/where/format.ts` 的 `absTime` |
| 設定改動標線 | 位置、標籤、Tooltip 全文 | `changes.marks[]`（新）。疊在用量、工人數、機器三張圖（Req 7.1），額度圖不疊 |
| 前後比較 | 下拉的選項 | `compare.options[]`（新）。選了之後用 `compare` 參數再讀一次 |
| 前後比較 | 兩邊起訖 | `compare.before.from/to`、`compare.after.from/to`（新），絕對時間 |
| 前後比較 | 完成幾筆 | **前端算**：`Task.closed_at`（既有，`shared/model.ts`）落在兩邊區間內且 `state === "closed"`。`tasks` 與 `WorkersCard` 同一個來源，`UsagePage` 已經有 |
| 前後比較 | 每筆任務 token 中位數 | `compare.*.task_tokens_median`（新） |
| 前後比較 | 每站每輪中位時間 | `compare.*.stations[].median_ms`（新） |
| 前後比較 | 停派一共多久 | `compare.*.halt_ms`（新） |
| 前後比較 | 變化欄 | 前端用兩邊的值算，見 6.4 |
| 前後比較 | 縮短了 | `compare.shortened`（新），寫明縮到多長（由兩邊的起訖算） |
| 讀取失敗 | 哪一種紀錄 | `sources.*.state`（新）或請求失敗 |

| 規則 | 說明 |
|---|---|
| `useTimeline(active, tick, range, compare, fetcher)` | 做法照 `useWhere`：`active` 為真時讀一次，`tick` 變就再讀；**`range` 或 `compare` 變也立即讀一次**，並中止還在飛的那一次。失敗不清掉上一次的結果，回 `stale: true`（Req 8.5）。沒有自己的計時器（Req 9.2） |
| 換範圍時 | 保留舊的圖直到新的回來，不閃成空白；舊的是別的範圍時，標題列寫「更新中」，不讓舊範圍的圖冒充新範圍。`aria-pressed` 立即跟著換（Req 1.5） |
| 失敗的範圍 | 這一區的失敗只顯示在這一區，不影響第一區與第三區（Req 8.6）。`UsagePage` 的「用量讀取失敗」是第一區的，不蓋掉第二區 |
| 圖 | 手寫 SVG，高度固定；`role="img"` 加 `aria-label`（Req 3.7、9.6）。每個點與每條標線的 Tooltip 用 `<title>` 加可聚焦的透明區塊，鍵盤可到。顏色加線型、文字，不只靠顏色（Req 4.3、3.2） |
| 長文字 | 標線標籤截斷加 Tooltip。數字用等寬數字，圖高固定，切換不跳（Req 7.4、9.8） |
| 版面 | 整寬直排，額度與機器兩張在寬視窗並排、窄視窗上下排，用 CSS 的 `grid` 與 `@media`，不用 JS 量寬度（Req 9.1） |
| 比較表 | 一列一個量，欄是「改之前、改之後、變化」。變化欄用箭頭字元加文字，不用綠紅（Req 6.7） |
| 唯讀 | 沒有任何會送出動作的按鈕與控制項（Req 10.1、10.4） |

### 6.7 其他塊（Summary Only）

| 塊 | 一段話 |
|---|---|
| seed 專用的初始資料 | `seed/timeline/` 時間全部相對 `seed/now.txt`。派工紀錄約 3 天、每 10 分鐘一行（夠看出形狀，檔案小），含三段以上停派、一段斷開、`running` 在 0 到 4 之間、已使用量有鋸齒、CPU 與記憶體有起伏。動作紀錄補到 7 天以上，放在 `seed/timeline/traces/`，與 `seed/traces/` 合在一起給第二區讀，不進第三區與任務頁。任務編號取自 `seed/issues.json` 的已關閉任務，讓「完成幾筆」數得到：兩次設定改動，每次前後各至少 3 筆已關閉 |
| 極端量 | `rounds-extreme.jsonl` 有很大的數字、缺欄位的行、不認得的 `halt`、超過 300 段的停派；`changes-extreme.json` 有一個很長的說明、一次改很多項、超過 12 次改動 |
| `seed-verify` | 加：`seed/timeline/` 的檔案合法、派工紀錄跨至少 2 天、停派至少 3 段含 `usage-limit` 與 `github-quota`、設定改動至少 2 次、每次前後各至少 3 筆已關閉的任務；且 `seed/dispatch-rounds*.jsonl` 與 `seed/traces/` 本身沒有改（Req 11.1、11.4、11.5） |

## 7. Data Models

| 模型 | 位置 | 說明 |
|---|---|---|
| `TimelineResponse` 與子型別 | `src/shared/model.ts` | 第 6.5 節。前後端共用 |
| `DispatchRow`、`ConfigChange` | 各自的 `local/*.ts` | 第 6.2、6.3 節，不出伺服器 |
| 增量讀取的位置與解析結果 | 記憶體 | 不寫檔 |
| 設定歷史的 60 秒快取 | 記憶體 | 不寫檔 |

沒有新的持久化資料，沒有新的寫入路徑（Req 10.3）。

## 8. System Flows

**一次讀取（重讀或換範圍或換比較）：**

```mermaid
sequenceDiagram
  participant P as 第二區
  participant H as useTimeline
  participant S as GET /api/usage/timeline
  participant D as 本機檔案
  participant G as git
  P->>H: tick 變了，或廠主換了範圍或改動
  H->>S: 讀一次，帶 range 與 compare
  S->>D: 動作紀錄目錄簽名、派工紀錄的 stat、factory.json
  D-->>S: 沒變就是上次的，派工紀錄只讀新增的那一段
  S->>G: 設定歷史（60 秒內不再問）
  G-->>S: 改動清單
  S->>S: computeTimeline，降點
  S-->>H: TimelineResponse
  H-->>P: 畫六塊；前端用 tasks 算完成幾筆
```

**會被反覆叫的東西：**

| 路徑 | 多久被叫一次 | 一次做多少事 |
|---|---|---|
| `GET /api/usage/timeline` | 用量頁開著時，每一輪首頁重讀結束一次（約 30 秒）；廠主每按一次切換多一次。頁面沒開不叫 | 一次 `readdir` 加每個動作紀錄檔一次 `lstat`（現有約 1700 個檔），簽名沒變不開檔不解析；一次 `stat` 派工紀錄，沒變回快取，變大只讀新增的約 1 到 2 行；一次 `stat` 的 `factory.json`；然後對約幾千輪與約 4 萬個派工行做一次線性掃描與降點（毫秒級，點數固定 240 以內） |
| 派工紀錄整份重讀 | 派工丟過期的行（每天一次左右）或檔案被換掉 | 約 20 MB、4 萬行 `JSON.parse`，約 100 毫秒，之後又是增量 |
| `git log` | **60 秒內最多一次**，也就是頁面開著時約每兩次重讀一次 | 一次只看一個檔案的 `-n 100` 個 commit，輸出約幾十 KB |
| 前端 `useTimeline` | 同上，**沒有自己的計時器** | 一個 `fetch`，回應最多約 6 張圖 × 240 點 |

兩個數字乘起來：頁面開著時每 30 秒約 1700 次 `lstat`、約 1 次 `git log`（每分鐘），加上約 4 萬行的線性掃描。與 `/api/usage/where` 同一個量級。三條路由各自 `lstat` 一輪動作紀錄目錄，所以頁面開著時是三倍，約 170 次每秒，沒有解析；列進第 11 節。

時鐘與資料分開：「現在」由伺服器的 `now()` 在請求時算（seed 模式是固定的 `seed/now.txt`）；輪與派工行只在檔案變時才更新。前端的「更新中」判斷不用時鐘。

**seed 情境（只有 seed 模式讀 `?seed-timeline=`，可用逗號接多個）：**

| 值 | 效果 |
|---|---|
| `empty` | 輪與派工行都當作空的：每個範圍都沒有紀錄，但檔案讀得到（`usage: empty`、派工是 `ok` 但沒有行）。設定歷史照常 |
| `single` | 輪與派工行各只留最近一筆 |
| `no-rounds-file` | 派工紀錄當作不存在（`dispatch: none`），其他照常 |
| `fail-traces` | 動作紀錄 `failed` |
| `fail-dispatch` | 派工紀錄 `failed` |
| `fail-changes` | 設定歷史 `failed` |
| `few-samples` | 讀 `changes-few.json`：改動前或改動後只有 2 筆已關閉任務。**這一個靠前端用 `tasks` 數，所以改動的時間點落在已關閉任務少的那一天**；seed 資料要有這種天 |
| `extreme` | 讀 `rounds-extreme.jsonl` 與 `changes-extreme.json` |

前端 `api.ts` 只放行這些值。登記進 `contract.json` 的 `preview.scenarios`，`from` 都寫 `specs/usage-timeline/`：這段時間沒有紀錄、只有一筆、沒有派工紀錄檔、動作紀錄讀取失敗、派工紀錄讀取失敗、設定歷史讀取失敗、樣本太少、極端量。

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| 派工紀錄讀取 | `running` 數字與陣列兩種；缺欄位只缺那一格；壞行略過；`at` 缺整行略過；檔案不存在是 `none`；不是檔案或讀不了是 `failed` 且不快取；增量：變大只讀新增段、半行留到下次、變小或第一行變了整份重讀、沒變不開檔；超過上限是 `failed` |
| 設定歷史 | 假的 `runGit` 餵幾種 diff：一項改動、多項、`-` 與 `+` 配對、只有 `+`、長字串值不放值、`note` 不放、解析不出走 `title`；`git` 失敗、逾時、輸出超限是 `failed` 且不快取；60 秒內不再呼叫、過了才再呼叫；參數是寫死的陣列，沒有 shell |
| 統計 | 範圍邊界（剛好 24 小時前一毫秒與後一毫秒）；長條的桶（每小時、每天、本機時區零點、夏令時間那一天）；缺值不當 0、沒有輪的桶是 `null`；階梯降點取最大值、點數 ≤ 240；相隔超過 10 分鐘斷開；停派段合併、不認得的 `halt` 是 `other` 並保留原值、斷開處的結束、超過 300 段；已使用量與門檻（`limit` 變、缺值、超過次數連續算一次）；5 小時上限的次數與時間（連續算一次、範圍之前就在停、還沒結束算到現在、沒有）；比較：預設最近一次、換一次、範圍內沒有改動、不跨過再前一次、兩邊縮成同長、縮到太短、中位數偶數個、站沒有輪是 `null`、停派不跟 5 小時上限混 |
| 與其他區並存 | 同一份動作紀錄：第三區與第一區的回應一個字不變（現有測試不改）；第二區的總量與第三區同範圍的總量一致 |
| **請求預算（效能）** | 注入假的 `FsOps` 與假的 `runGit`。呼叫路由 N 次（模擬 120 秒、每 30 秒一次，檔案沒變）：每個動作紀錄檔的 `readFileSync` 總共 ≤ 1 次、`readdirSync` ≤ N 次；派工紀錄在沒變的那幾次讀的位元組 = 0，變大時只讀新增的位元組；`runGit` 呼叫數 ≤ 2（120 秒 ÷ 60 秒）；假的 octokit 的 `request` 呼叫數 = 0。超過就紅。跑在 `commands.test` 裡。再加一條：同一個測試裡連呼叫 `/api/usage`、`/api/usage/where` 與 `/api/usage/timeline`，動作紀錄檔內容仍 ≤ 1 次 |
| 回應大小 | 餵 4 萬行派工紀錄：回應每張圖的點數 ≤ 240、停派段 ≤ 300、整份回應小於 200 KB（Req 9.4） |
| 路由 | `range` 其他值當預設；`compare` 不合法丟掉；一塊丟錯其他塊照回、HTTP 200；github 模式忽略 `seed-timeline`；回應裡沒有路徑、沒有 span 文字欄位、`title` 只在解析不出時出現；`minRemaining` 讀 `factory.json`，缺或壞用 500；日誌不含內容 |
| 畫面 | 每一塊的空狀態、一筆、缺值、讀取失敗、沒有紀錄檔；切換鈕與金額／token 切換 `aria-pressed`；切換立即重讀並中止上一次；重讀失敗保留舊圖並寫出失敗；標線標籤截斷加 Tooltip、超過 12 條不畫標籤；不認得的 `halt` 顯示「其他原因」加原值；額度圖畫已使用量與門檻；比較表：完成幾筆用 `tasks` 算、少於 3 筆整張寫樣本太少、變化欄只用箭頭與文字且沒有好壞的色、範圍內沒有改動的文字、縮短的文字；沒有任何會送出動作的元素；第一區與第三區在第二區失敗時不受影響 |
| 初始資料 | `npm run seed:verify` 通過，並檢查 6.7 那幾條；`seed/dispatch-rounds*.jsonl`、`seed/traces/`、`seed/where-*` 的檔一個字不變；第一區、第三區、任務頁與各輪表的現有測試不改仍然過 |
| 驗證站證據 | 預設畫面（7 天）；24 小時與全部各一張；第 8 節每個情境各一張；換比較哪一次改動一張；亮色與暗色各一張；窄視窗一張。**要真瀏覽器的完成狀態寫成驗證站證據** |

## 10. Integration & Migration Notes

| 項目 | 說明 |
|---|---|
| 上線順序 | 1 → 2 → 3 → 4。每一塊合併後 CI 都是綠的：第 1、2 塊沒有畫面，第 3 塊只加檔案，第 4 塊才有畫面 |
| 現有行為 | `/api/usage`、`/api/usage/where`、`dispatch-rounds-tail.ts`、第一區、第三區、`trace-stats.ts` 的判法都不動 |
| 小改動 | `traces.ts` 只加 `export`；`where-rounds.ts` 只多一個欄位；`where-stats.ts` 只加 `export`（`medianOf`）。沒有改任何函式本體的行為 |
| 掛在哪 | `UsagePage` 把第二區放在第三區（`WhereSection`）之前、第一區（若還在）之後。**#925 把第一區搬走之後，不用再改這一份**：第二區自己不引用第一區 |
| seed 的時間 | 全部相對 `seed/now.txt`（2026-12-04T12:00:00Z）。24 小時與 7 天邊界附近的資料放離邊界遠一點，免得本機時區讓畫面抖 |
| `contract.json` | 加八條，見第 8 節。`from` 都寫 `specs/usage-timeline/` |
| 回滾 | 全是新增（三處只多 `export` 或欄位）。要退就移掉路由與第二區，現有畫面不受影響 |

## 11. Open Questions / Risks

1. **「完成幾筆」靠前端的 `tasks`。** 控制台讀回來的已關閉任務有保留期限（現有輪詢只取近期關閉的），「全部」範圍裡很早的改動，兩邊的完成筆數可能被截。畫面在比較表下寫「完成筆數取自控制台讀回的任務」，並在改之前那邊超過 `tasks` 最早的 `closed_at` 時標「可能不完整」。猜錯了要改：Requirement 6.4、9.7（要伺服器讀的話要新增打 GitHub 的請求，那是另一個決定）。
2. **設定歷史用 60 秒的時間快取，不是「沒變才不重讀」。** Requirement 9.3 的字面是沒變動不重讀。判斷有沒有變動也要跑一次 `git`，所以用時間近似。猜錯了要改：9.3 的寫法，或改成 `stat` `.git` 底下的檔案（在 worktree 與 packed-refs 下容易漏，現在不做）。
3. **停派原因的文字抄了一份。** `dispatch.py` 的 `HALT_REASONS` 在 Python 裡，控制台讀不到它（不 `import`、不跑它）。表只有一張，放在 `src/shared/timeline.ts`（第 1 塊新增，連同樣本數 3、「差不多」5%、`GAP_MS` 等常數），前後端同一份。`seed-verify` 加一條檢查：`dispatch.py` 的五個 key 與表一致，不一致就紅。派工新增一種原因時，在那之前畫面走「其他原因」加原值，不會壞。猜錯了要改：Requirement 3.3。
4. **設定項的名稱不含路徑。** 解析 diff 只靠行內的 `"key":`，不知道它在哪一層。同名的 key 在不同層時可能標錯名字。畫面顯示 `parallel` 而不是 `dispatch.parallel`，這與 Requirement 7.2 的例子一致。同名衝突時退回 commit 標題。猜錯了要改：Requirement 7.2。
5. **「差不多」的門檻 5%。** 寫在常數裡，Requirement 6.7 沒有給數字。猜錯了只改常數與一條測試。
6. **「超過門檻幾次」與「5 小時上限幾次」都是連續算一次。** 額度每小時重設，同一段超過可能跨很多行，所以連續算一次。猜錯了要改：Requirement 4.2。
7. **三條路由各 `lstat` 一輪動作紀錄目錄。** 約 170 次每秒，沒有解析。再大一個數量級時要把三條共用一份目錄簽名，現在不做。
8. **「全部」超過 180 天時每週一桶。** 動作紀錄目前只有一個月出頭，用不到；寫出來是為了桶數有上限。
9. **預覽的 `few-samples` 要靠 `tasks` 的資料。** 初始資料必須有一次改動點，一邊少於 3 筆已關閉任務，另一組改動點兩邊都夠。`seed-verify` 檢查這兩種都存在。
10. **時間範圍用開始時間。** 跨過範圍邊界的長輪算在開始的那一邊，與第三區一致。
11. **全部範圍的兩種長度。** 用量取動作紀錄有的全部，工人數、額度、機器取派工紀錄最多 30 天，同一張畫面兩種長度，靠每張卡寫出「從哪天起」交代（Requirement 1.3、1.4）。

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊（第 6 節） |
|---|---|
| 1.1、1.7 | 6.6（掛在 `UsagePage`、獨立的路由與狀態）、第 10 節 |
| 1.2、1.5、1.6 | 6.6（`useTimeline` 的 `range`、`aria-pressed`、立即重讀） |
| 1.3、1.4 | 6.4（範圍、各來源的 `since`）、6.5（`sources`）、6.6（標題列） |
| 2.1、2.2、2.3 | 6.4（長條的桶、值）、6.6（用量） |
| 2.4、2.5 | 6.6（用量：座標軸與 Tooltip、換算金額的說明字） |
| 2.6、2.7、2.8 | 6.1、6.4（缺值、`empty`、`since`）、6.6 |
| 3.1、3.6 | 6.2（`running`）、6.4（階梯、斷開） |
| 3.2、3.3、3.4 | 6.4（停派時段、原因表、`other`）、第 11 節第 3 點 |
| 3.5 | 6.4（`since`）、6.6（工人數） |
| 3.7 | 6.6（圖的 `aria-label` 與 Tooltip） |
| 4.1、4.2 | 6.2（`used`）、6.4（已使用量、門檻、最高、超過次數）、6.6（額度） |
| 4.3、4.4 | 6.2（缺值斷開）、6.4（機器）、6.6（機器） |
| 4.5、4.6 | 6.2（`none`、`failed`）、6.5（`state`）、6.6 |
| 5.1、5.2、5.3、5.5 | 6.4（5 小時上限） |
| 5.4、5.6 | 6.5（`state`、`count: 0`）、6.6（5 小時上限卡） |
| 6.1、6.9 | 6.4（比較：選哪一次、沒有改動）、6.6（下拉） |
| 6.2、6.10 | 6.4（比較：兩邊、縮短） |
| 6.3 | 6.4（每筆任務 token、每站每輪時間、共用 `medianOf`） |
| 6.4 | 6.4（完成幾筆在前端算、停派）、6.6 |
| 6.5 | 6.4（樣本太少，前端判）、6.6 |
| 6.6 | 6.4（站沒有輪是 `null`）、6.6 |
| 6.7 | 6.4（變化欄）、6.6（比較表） |
| 6.8 | 6.5（`Side.from`、`to`、`label`）、6.6 |
| 7.1、7.2、7.5 | 6.3、6.4（設定改動標線）、6.6 |
| 7.3 | 6.3（解析不出走 `title`）、6.5 |
| 7.4 | 6.6（長文字） |
| 7.6 | 6.3（`failed`）、6.5（`changes.state`）、6.6 |
| 7.7 | 第 4 節（只跑本機 `git`）、第 9 節請求預算 |
| 8.1、8.2、8.3 | 6.2、6.5（每一塊自己 try／catch、`sources`）、6.6 |
| 8.4 | 6.4（一筆也畫）、6.6 |
| 8.5 | 6.6（`useTimeline` 保留上一次） |
| 8.6 | 6.5（另一條路由）、6.6 |
| 9.1、9.5、9.6、9.8 | 6.6（版面、圖、等寬數字、圖高固定） |
| 9.2 | 6.6（`useTimeline` 沒有計時器）、第 5 節 `App.tsx` |
| 9.3 | 6.2（增量讀）、6.3（60 秒）、第 8 節、第 9 節請求預算、第 11 節第 2 點 |
| 9.4 | 6.4（降點、段數上限）、第 9 節回應大小 |
| 9.7 | 第 4 節（完成幾筆在前端算）、第 9 節請求預算 |
| 10.1、10.2、10.3、10.4 | 第 4 節資安、6.5（只有 GET）、6.6（沒有按鈕） |
| 10.5 | 6.5（日誌） |
| 10.6 | 6.3（標題只在解析不出時）、6.5（回應欄位）、第 4 節 |
| 11.1、11.4、11.5、11.6 | 6.7（seed 專用的初始資料、`seed-verify`）、6.3（seed 不跑 `git`） |
| 11.2、11.3 | 第 8 節 seed 情境、第 10 節（`contract.json`） |

| 塊 | 對到的驗收條件 |
|---|---|
| 6.1 輪的長度 | 2.6、6.3 |
| 6.2 派工紀錄 | 3.1、3.4、3.6、4.1、4.4 至 4.6、8.3、9.3 |
| 6.3 設定歷史 | 7.1 至 7.3、7.6、7.7、10.6 |
| 6.4 統計 | 1.3、2.1 至 2.3、2.6 至 2.8、3.1 至 3.6、4.1 至 4.4、5.1 至 5.6、6.1 至 6.10、9.4 |
| 6.5 路由 | 1.7、8.1、8.2、8.6、9.7、10.1 至 10.6 |
| 6.6 畫面 | 1.1 至 1.7、2.2、2.4、2.5、3.5、3.7、4.3、4.5、4.6、5.4、5.6、6.4、6.5、6.7、6.8、7.4、8.4、8.5、9.1、9.2、9.5、9.6、9.8 |
| 6.7 初始資料 | 11.1 至 11.6 |

每一條驗收條件都對得到塊，每一塊都對得到驗收條件。
