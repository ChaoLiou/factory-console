# 技術設計 — usage-monitor-report

來源任務：#868。需求見 `requirements.md`（已核准）。畫面方案見 `ui/usage-monitor-report.html`。接在 `specs/usage-where/`（#735，已上線）後面，加用量頁最後一區「監控報告」。

## 1. Overview

用量頁多一區「監控報告」。資料全部來自本機檢出的 `docs/reports/<日期>.md` 與 `factory.json`，只讀，不存，不打 GitHub。

| 要做的 | 現況 |
|---|---|
| 一支新讀取：列 `docs/reports/` 的報告、讀報告全文、從全文取「四個量測指標」那張表、算下一份是哪一天 | 沒有任何一支讀 `docs/reports/`。`fs-cache.ts` 的 `listDirCached`、`readTextCached` 可以直接用 |
| 兩條新的只讀路由：`GET /api/usage/reports`（日期清單、最新一份、指標、下一份）與 `GET /api/usage/reports/:date`（指定一份的全文） | `/api/usage`、`/api/usage/where` 不動 |
| 前端最後一區：下一份報告、四個指標、報告內容與日期切換鈕 | `UsagePage` 目前最後是 `WhereSection`（`UsagePage.tsx` 第 54 行） |
| 預覽的初始資料與情境 | `seed/` 沒有報告。`seed/factory.json` 沒有 `monitor.report_every_days` |

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 一區自己讀、自己失敗，不拖慢也不連累前面各區 | 監控上一次什麼時候跑（#735 已做） |
| 報告檔沒變動就不重讀（Req 6.2） | 指標趨勢折線（要先改帳本欄位，共用零件） |
| 報告內容只當純文字，路由不接受檔案路徑 | 重新產出或修改報告、任何按鈕 |
| 預覽造得出逾期、只有一份、沒有報告、讀取失敗、極端量 | 補「人的時間」「判準落差」的來源 |
| | 改 `/api/usage`、`/api/usage/where` 的回應與第一、第三區的位置與大小 |

## 3. Boundary Commitments

| # | Boundary | 做什麼 | 可以獨立完成的理由 |
|---|---|---|---|
| 1 | 計算 | `src/server/local/reports.ts`：列報告、讀全文、取指標表、算下一份；`shared/model.ts` 的新型別 | 沒有路由、沒有畫面，單元測試驗得到。現有行為不動 |
| 2 | 路由 | 兩條 GET、`app.ts` 註冊、`main.ts` 組目錄、seed 情境開關 | 只依賴第 1 塊。目錄不存在時照樣回得出「還沒有報告」 |
| 3 | 預覽初始資料 | `seed/reports/`、`seed/reports-extreme/`、`seed/factory.json` 加一格、`contract.json` 的 `preview.scenarios`、`seed-verify` 的檢查 | 只加檔案。第 2 塊讀它，缺檔時是空狀態 |
| 4 | 畫面 | 這一區的元件、`useReports`、`api.ts`、樣式、掛進 `UsagePage` | 讀第 2 塊的回應。排最後，要錄畫面就要有第 3 塊的資料 |

順序：1 → 2 → 3 → 4。

## 4. Architecture

```mermaid
flowchart LR
  subgraph disk[本機檔案]
    R[docs/reports 或 seed/reports]
    F[factory.json]
  end
  subgraph server[伺服器]
    L[報告的讀取與解析]
    A["GET /api/usage/reports"]
    B["GET /api/usage/reports/:date"]
  end
  subgraph web[前端]
    H[useReports]
    P[監控報告區]
    K[首頁同一條重讀]
  end
  R --> L
  F --> L
  L --> A --> H
  L --> B --> H
  H --> P
  K --> H
```

| 節點 | 說明 |
|---|---|
| 報告的讀取與解析 | 列目錄用 `listDirCached`（簽名沒變就是上次的清單），讀全文用 `readTextCached`（檔案沒變不重讀）。只收檔名是 `<日期>.md` 形狀的檔，其他略過 |
| 兩條路由 | 第一條回清單與最新一份的一切；第二條只回指定日期的全文，給切換用。日期必須在清單裡，不拿來組路徑 |
| 首頁同一條重讀 | 同 `useWhere`：`tick` 變了才讀，沒有自己的計時器 |

**資安：** 沒有憑證進前端、沒有寫入、沒有新的出站請求。路由的 `:date` 只當清單的鍵：先過 `^\d{4}-\d{2}-\d{2}$`，再在目錄清單裡找，找不到就是「沒有這一份」。路徑由伺服器用清單裡的檔名組，不吃輸入。報告全文是本機檔案的內容，不是終端使用者產生的內容；前端當純文字畫，不用 `dangerouslySetInnerHTML`，也不轉成連結。日誌走既有中介層，只記時間、路徑樣板、狀態碼、錯誤種類。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/shared/model.ts` | 改：新增 `ReportsResponse`、`ReportBody`、`ReportNext`、`ReportMetric` | 1、2、4 |
| `src/server/local/reports.ts` | 新增：`listReports`、`readReport`、`parseMetrics`、`computeNext` | 1 |
| `src/server/routes/usage-reports.ts` | 新增：兩條 GET、seed 情境 | 2 |
| `src/server/app.ts` | 改：註冊 `registerUsageReportsRoutes`（接在 `registerUsageWhereRoutes` 旁） | 2 |
| `src/server/main.ts` | 改：新增 `reportsDirs()`，github 模式指到 `<local_path>/docs/reports`，seed 模式指到 `seed/reports` 與 `seed/reports-extreme`；`factory.json` 路徑沿用 `usageDirs` 的 `configFile` | 2 |
| `seed/reports/2026-11-20.md`、`2026-11-27.md`、`2026-12-03.md` | 新增：預設要的三份。最新一份有四個指標、交付量與 token 時間的上一段有數字、人的時間與判準落差寫「沒有來源」 | 3 |
| `seed/reports-extreme/*.md` | 新增：很多份（40 份以上）、一份很長、最新一份的指標值很長而且缺一列 | 3 |
| `seed/factory.json` | 改：加 `"monitor": { "report_every_days": 7 }`，其餘不動 | 3 |
| `.factory/contract.json` | 改：`preview.scenarios` 加條目，見第 8 節。**任務內文要寫明「改 `contract.json` 的 `preview.scenarios`」** | 3 |
| `scripts/seed-verify.mjs` | 改：加這一區初始資料的檢查 | 3 |
| `src/web/usage/reports/ReportsSection.tsx` | 新增：標題與三張卡的容器 | 4 |
| `src/web/usage/reports/NextReportCard.tsx`、`MetricsCard.tsx`、`ReportContentCard.tsx` | 新增 | 4 |
| `src/web/usage/reports/useReports.ts`、`api.ts` | 新增：讀路由、保留上一次、切換 | 4 |
| `src/web/usage/UsagePage.tsx` | 改：`WhereSection` 後面掛 `ReportsSection`，`usage === null` 那一支也掛 | 4 |
| `src/web/styles.css` | 改：這一區樣式 | 4 |

不動 `.factory/` 的共用零件。`.factory/contract.json` 與 `docs/tech-spec.md` 是產品自己的宣告；`docs/tech-spec.md` 的「資料模型」與目錄表不需要為這一筆改。

## 6. Components & Interfaces

### 6.1 報告的讀取與解析（Full Block，碰檔案）

```
listReports(dir, cache?): { ok: boolean; dates: string[] }       // 新到舊
readReport(dir, date, cache?): string | null                     // null：讀不到
parseMetrics(text): ReportMetric[]                               // 固定四筆，順序固定
computeNext(latest: string | null, everyDays: unknown, nowMs: number): ReportNext
```

| 規則 | 說明 |
|---|---|
| 收哪些檔 | 檔名符合 `^\d{4}-\d{2}-\d{2}\.md$`、而且日期是真的存在的日子（`2026-02-30` 不收）。其他略過，不讓整區失敗（Req 5.3）。排序：日期由新到舊 |
| 目錄不存在 | `ok: true`、`dates: []`（Req 5.1）。判法是 `ENOENT`；別的錯（權限、不是目錄）是 `ok: false`（Req 5.2） |
| 單檔 | 符號連結、非一般檔、大於 `MAX_FILE_BYTES` 都當讀不到（`readableFile` 已有），不快取失敗。這一份是 `null`，不影響其他份 |
| 全文 | 照原樣回，不改換行、不去 HTML。換行 `\r\n` 不轉 |
| `parseMetrics` | 在全文找標題行，內容去掉前後空白後等於「## 四個量測指標」的那一行。標題後第一個連續的表（每行以 `\|` 開頭）。跳過表頭與分隔線。每一列依 `\|` 切欄、去前後空白：第 1 欄是指標名，第 2 欄「這段期間」，第 3 欄「上一段」。**只認四個指標名**（交付量、人的時間、token 時間、判準落差），完全相等才算。表在，但某一指標沒有那一列、或那一列少於 3 欄：該指標是 `readable: false`。找不到標題或表：四個都是 `readable: false`。值照原文，不 trim 掉中間的字，不換算 |
| `computeNext` | `latest` 是 `null`：`{ state: "none" }`。`everyDays` 不是正整數：`{ state: "no-interval", latest }`。否則下一份 = `latest` 的 UTC 午夜加 `everyDays` 天，今天 = `nowMs` 的 UTC 日期；今天晚於下一份是逾期，天數 = 兩個日期差整天數（Req 2.1 至 2.6）。「今天等於下一份」是準時 |
| 時鐘 | `computeNext` 與路由不看自己的時鐘，由路由傳 `now()`（seed 模式是固定的 `seed/now.txt`） |

### 6.2 `GET /api/usage/reports`（Full Block，碰資料）

```
ReportsResponse =
  | { ok: false }
  | {
      ok: true
      dates: string[]                              // 新到舊，YYYY-MM-DD
      next: ReportNext
      latest: null | { date: string; content: string | null }   // content null：這一份讀不到
      metrics: null | ReportMetric[]               // latest 為 null 時是 null；content 為 null 時四筆都是 unreadable
    }
ReportNext =
  | { state: "none" }
  | { state: "no-interval"; latest: string }
  | { state: "ok"; latest: string; every_days: number; next: string; overdue_days: number }  // overdue_days 0 是準時
ReportMetric =
  | { name: "交付量" | "人的時間" | "token 時間" | "判準落差"; readable: true; current: string; previous: string }
  | { name: ...; readable: false }
GET /api/usage/reports/:date  →  { ok: boolean; date: string; content: string | null }
```

| 規則 | 說明 |
|---|---|
| 方法 | 只有 GET。github 模式不看 query |
| 標頭 | `Cache-Control: no-store` |
| 失敗 | 讀目錄丟錯：HTTP 200、`ok: false`（Req 5.2）。整條連不上由前端當讀取失敗 |
| `every_days` | 讀 `factory.json` 的 `monitor.report_every_days`，每次請求走 `readJsonCached`，沒變不重新解析。讀不到檔等同缺，是 `no-interval` |
| 第二條 | `:date` 不合形狀、或不在清單：`{ ok: true, date, content: null }` 與讀不到同樣處理，**不區分**，免得變成探測檔案是否存在的口。目錄讀不到：`ok: false` |
| 日誌 | 既有中介層，只記時間、路徑樣板（`/api/usage/reports/:date`）、狀態碼、錯誤種類 |
| seed 情境 | 只有 seed 模式讀 `?seed-reports=`，兩條路由都讀同一個值。見第 8 節 |
| 與其他路由 | 不改 `/api/usage`、`/api/usage/where`。各自讀、各自失敗 |

### 6.3 畫面（Full Block：每個欄位寫出從哪裡來）

| 區 | 欄位 | 從哪來 |
|---|---|---|
| 區標題 | 「監控報告」，`section` 的 `aria-label` | 前端固定字 |
| 下一份 | 下一份的日期 | `ReportsResponse.next.next`（新） |
| 下一份 | 最新一份的日期、間隔天數 | `next.latest`、`next.every_days`（新） |
| 下一份 | 準時／逾期 N 天 | `next.overdue_days`（新）。`0` 寫「準時」，大於 0 寫「逾期 N 天」，加圓點 |
| 下一份 | 還沒有報告、間隔天數讀不到 | `next.state === "none"`、`"no-interval"`（新） |
| 四個指標 | 指標名、這段期間、上一段 | `ReportsResponse.metrics[]`（新）。`readable: false` 寫「讀不出來」 |
| 四個指標 | 取自哪一份 | `latest.date`（新） |
| 報告內容 | 日期切換鈕 | `ReportsResponse.dates`（新）；`aria-pressed` 由 `ReportsSection` 內部的「選哪一份」狀態決定 |
| 報告內容 | 全文 | 選最新一份：`latest.content`（新）；選別份：`GET /api/usage/reports/:date` 的 `content`（新） |
| 讀取失敗 | 「監控報告讀取失敗」 | `ok === false` 或請求失敗 |
| 讀取失敗 | 「這一份報告讀取失敗」 | `content === null` |
| 重讀失敗 | 「重讀失敗，顯示的是上一次的結果」 | `useReports` 的 `stale` |

| 規則 | 說明 |
|---|---|
| `useReports(active, tick, selected, fetcher)` | 照 `useWhere`：`active` 為真時讀一次，`tick` 變就再讀，沒有自己的計時器。選別份時，同一次重讀多讀第二條；選最新一份不讀第二條。失敗不清掉上一次的結果，回 `stale: true`（Req 5.4） |
| 選哪一份 | 預設是最新一份。使用者選了某一天，之後重讀清單、那一天還在，就留在那一天；不在了（檔案被移走）回到最新一份。不寫進網址、不存 |
| 純文字 | 全文放進 `<pre>` 的文字節點，保留換行與空白，`white-space: pre-wrap`、`overflow-wrap: anywhere`，限高、`overflow: auto`。**不用 `dangerouslySetInnerHTML`，不用 markdown 轉換元件**（Req 4.5）。限高的容器要能用鍵盤捲：`tabIndex={0}` 與 `aria-label` |
| 很多份 | 切換鈕容器限高、可捲，不橫向捲動（Req 6.4） |
| 長值 | 指標的值 `overflow-wrap: anywhere`，四格窄視窗自動換行 |
| 失敗只影響自己 | 這一區自己的失敗只顯示在這一區（Req 1.4）。`UsagePage` 的「用量讀取失敗」是第一區的，不蓋掉這一區；同 `WhereSection` |
| 位置 | 掛在 `WhereSection` 後面，不論 `WhereSection` 在頁面的哪裡，這一區永遠在它後面（Req 1.1）。第 11 節第 1 條 |

### 6.4 其他塊（Summary Only）

| 塊 | 一段話 |
|---|---|
| 預覽初始資料 | `seed/reports/` 三份報告，日期相對 `seed/now.txt`（2026-12-04）：11-20、11-27、12-03。最新一份照真的報告格式寫，有「四個量測指標」表，交付量與 token 時間有上一段的數字，人的時間與判準落差寫「沒有來源」。最舊一份的上一段寫「沒有（這是第一份）」。`seed/reports-extreme/` 放 40 份以上的日期、一份很長的報告（超過一個畫面很多倍）、最新一份的指標值很長而且少一列。報告內容全部是合成的，不從真實報告複製 |
| `seed-verify` | 加：`seed/reports/` 至少 3 份、檔名合法、最新一份有四個指標表、至少一個指標寫「沒有來源」、至少一個指標的上一段是數字；`seed/reports-extreme/` 至少 40 份；`seed/factory.json` 有正整數的 `monitor.report_every_days`；`seed/traces/` 與 `seed/where-traces/` 沒有改（Req 8.4、8.5） |

## 7. Data Models

| 模型 | 位置 | 說明 |
|---|---|---|
| `ReportsResponse`、`ReportNext`、`ReportMetric` | `src/shared/model.ts` | 第 6.2 節。前後端共用 |
| 檔案內容快取 | 記憶體，`fs-cache` | 沿用，不寫檔 |

沒有新的持久化資料，沒有新的寫入路徑。

## 8. System Flows

**一次讀取（重讀）：**

```mermaid
sequenceDiagram
  participant P as 監控報告區
  participant H as useReports
  participant S as GET /api/usage/reports
  participant D as 本機檔案
  P->>H: tick 變了
  H->>S: 讀清單與最新一份
  S->>D: 目錄簽名、factory.json
  D-->>S: 簽名沒變就是上次的清單
  S->>D: 最新一份全文（沒變不重讀）
  S-->>H: ReportsResponse
  H-->>P: 畫三張卡
  P->>H: 廠主點另一個日期
  H->>S: GET /api/usage/reports/:date
  S-->>H: 那一份全文
```

**會被反覆叫的東西：**

| 路徑 | 多久被叫一次 | 一次做多少事 |
|---|---|---|
| `GET /api/usage/reports` | 用量頁開著時，每一輪首頁重讀結束一次（約 30 秒）。頁面沒開不叫 | 一次 `readdir` 加每個報告檔一次 `lstat`（現在 1 份，每 7 天多一份，一年約 52 份）；簽名沒變不開檔；最新一份全文與 `factory.json` 各一次 `stat`，沒變回快取；`parseMetrics` 對一份全文做一次線性掃描 |
| `GET /api/usage/reports/:date` | 只有廠主選了別份才有，之後每一輪重讀多一次 | 一次 `lstat` 加一次快取讀，沒變不開檔 |
| 前端 `useReports` | 同上，**沒有自己的計時器** | 一到兩個 `fetch` |

兩個數字乘起來：約每 30 秒幾十次 `lstat` 加一份全文的快取命中，遠小於 `/api/usage/where` 的 1700 次。

時鐘與資料分開：「今天」由路由在請求時傳進 `computeNext`；報告的清單與全文只在簽名變時才更新。逾期天數每次請求重算，不快取結果。

**seed 情境（只有 seed 模式讀 `?seed-reports=`，可用逗號接多個）：**

| 值 | 效果 |
|---|---|
| `overdue` | 「今天」往後撥 10 天（2026-12-14）：最新一份 12-03、間隔 7 天，下一份 12-10，逾期 4 天 |
| `one` | 只留最新一份。清單只有一個日期 |
| `empty` | 清單當作空的（目錄讀得到）：還沒有報告 |
| `fail` | 讀目錄丟錯：`ok: false` |
| `fail-file` | 最舊一份讀不到（其他份照常）：選它看到「這一份報告讀取失敗」 |
| `extreme` | 讀 `seed/reports-extreme/`，不讀預設那一份 |

前端 `api.ts` 只放行這些值。登記進 `contract.json` 的 `preview.scenarios`，`from` 都寫 `specs/usage-monitor-report/`：逾期、只有一份、沒有任何報告、報告目錄讀取失敗、有一份報告讀取失敗、極端量。

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| 讀取 | 只收 `<日期>.md`；假日期（2026-02-30）、`.txt`、子目錄、暗藏符號連結略過；新到舊；目錄不存在是 `ok: true` 空清單；目錄是檔案或權限錯是 `ok: false`；單檔太大或符號連結出界是 `null`、不影響別份且不快取失敗 |
| `parseMetrics` | 真的報告格式（照 `docs/reports/2026-12-11.md` 的那張表，測試內嵌一份合成文字，不讀真實檔）；順序是四個固定；標題前後多空白、表前有別的表；缺一列、某列只有兩欄、標題沒有表、表在別的標題底下，各自 `readable: false`；值含「沒有來源」「沒有」原樣回；值含 `<script>` 與 `\|` 之外的 markdown 原樣回，不轉換；超長值原樣回 |
| `computeNext` | 剛好第 7 天算準時、第 8 天逾期 1 天；跨月、跨年、閏日；`everyDays` 是 0、負數、小數、字串、缺：`no-interval`；`latest` 是 `null`：`none`；時間在 UTC 午夜前後一毫秒 |
| 路由 | `:date` 不合形狀、不在清單、`../` 開頭、含 `%2f`：都回 `content: null`，沒有任何一次讀到目錄外的檔（用假的 `FsOps` 看讀了哪些路徑）；`ok: false` 時只有 `ok`；github 模式忽略 `seed-reports`；回應沒有路徑；`factory.json` 缺或壞是 `no-interval`，不用預設值 |
| **請求預算（效能）** | 注入假的 `FsOps`。呼叫 `GET /api/usage/reports` N 次（模擬 60 秒、每 30 秒一次，目錄沒變）：每個報告檔的 `readFileSync` 總共 ≤ 1 次，`readdirSync` ≤ N 次；假的 octokit 的 `request` 呼叫數 = 0。超過就紅。跑在 `commands.test` 裡。再加一條：同一個測試裡連呼叫 `/api/usage`、`/api/usage/where`、這一條，報告與動作紀錄檔的內容各 ≤ 1 次 |
| 畫面 | 每張卡的空狀態與失敗；逾期的字樣與圓點；準時；`no-interval`；指標 `readable: false` 寫「讀不出來」不畫成 0；「沒有來源」原樣；切換鈕 `aria-pressed`；點另一個日期才讀第二條；重讀清單後選的日期還在就留著、不在回最新；重讀失敗保留舊內容並寫出失敗；全文含 `<b>` 與連結樣式的字，DOM 裡沒有 `<b>`、沒有 `<a>`；限高容器可聚焦；很多份切換鈕限高；第一區與第三區在這一區失敗時不受影響；整頁沒有新的 `<button>` 會送出事件 |
| 初始資料 | `npm run seed:verify` 通過，並檢查第 6.4 節那幾條；現有各頁的畫面不變（`seed/factory.json` 多一格不影響現有測試，現有測試若寫死了它的內容，從 `seed/` 讀） |
| 驗證站證據 | 預設畫面；第 8 節每個情境各一張；點到另一份、點到讀不到那一份各一張；亮色與暗色各一張；窄視窗一張。**要真瀏覽器的完成狀態寫成驗證站證據** |

## 10. Integration & Migration Notes

| 項目 | 說明 |
|---|---|
| 上線順序 | 1 → 2 → 3 → 4。每一塊合併後 CI 都是綠的：第 1、2 塊沒有畫面，第 3 塊只加檔案，第 4 塊才有畫面 |
| 現有行為 | `/api/usage`、`/api/usage/where`、第一區、第三區都不動。`UsagePage` 只多掛一個元件 |
| github 模式的目錄 | `<config.local_path>/docs/reports`。控制台跑的那份檢出若落後，報告就落後；跟 #735 讀 `.factory/traces` 同一個前提，不另處理 |
| seed 的時間 | 全部相對 `seed/now.txt`。`overdue` 往後撥 10 天，避開 7 天邊界 |
| `seed/factory.json` | 只加 `monitor` 一格。它也被 `/api/usage/where` 讀，那邊只看 `monitor.outliers.ratio_to_median`，沒有那一格仍用預設 2，行為不變 |
| `contract.json` | 加六條，`from` 都寫 `specs/usage-monitor-report/` |
| 回滾 | 全是新增（`UsagePage.tsx` 只多一個元件、`seed/factory.json` 多一格）。要退就移掉路由與這一區 |

## 11. Open Questions / Risks

1. **位置會被 #925 改動。** #925 要把即時區（狀態列、工人、額度、Claude、機器）搬進右上角選單。這份 requirements 寫「接在 #735 的『用在哪裡』下面」，不寫「接在第一區下面」，所以第一區搬走不影響這一區。#925 若動到 `WhereSection` 的位置，這一區跟著它走。若廠主要這一區換位置，是改 Requirement 1 第 1 條。
2. **報告內容當純文字。** 報告是 markdown，直接看到 `##`、`|` 這些符號，不如轉成排版好看。這是照 Requirement 4.5 的字面：不執行 HTML、不開連結。猜錯了要改：Requirement 4.5，並要先決定用哪個轉換元件與它的過濾規則（那是資安決定）。
3. **指標表格式靠文字比對。** 報告的格式由監控站寫，腳手架 #210 還要補強報告。標題或指標名改了字，這一區就寫「讀不出來」，不猜。這是設計的選擇：寧可顯示讀不出來也不顯示錯的數字。猜錯了要改：Requirement 3.6，或請外迴圈讓報告帶固定欄位。
4. **「上一段」的值照原文。** 第一份報告寫「沒有（這是第一份）」、後面的寫數字加單位，混在同一欄。畫面不分辨它是不是數字。
5. **單檔上限用 `MAX_FILE_BYTES`（5 MB）。** 這是動作紀錄的上限，報告一份幾 KB，用同一個數省得多一個常數。第一條路由每次回最新一份全文，極端時一次 5 MB。實際報告遠小於這個數；超過的當讀不到。再大時要改成截斷，現在不做。
6. **「今天」用伺服器的 UTC 日期，檔名日期也是 UTC。** 與 Requirement 2.1 一致。廠主在 UTC+8，早上 8 點前看到的「今天」是前一天，逾期可能晚一天顯示。猜錯了要改：Requirement 2.3、2.4。
7. **報告檔名的日期是「出報告那一天」，不是「事件範圍的結尾」。** 下一份從它算起。若監控站改了命名規則，這裡要跟著改，那是 `fac-monitor` 的事，不在這一筆。
8. **`overdue` 情境用撥時鐘做。** 它不改檔案，所以不會讓其他頁的「今天」跟著變：只有這兩條路由用 `overdue` 後的時間。

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊（第 6 節） |
|---|---|
| 1.1、1.2、1.3、1.5 | 6.3（掛在 `WhereSection` 後面、三張卡、標題、沒有按鈕） |
| 1.4 | 6.3（失敗只影響自己）、6.2（`ok: false`） |
| 2.1、2.2 | 6.1（`computeNext`）、6.2（`next`）、6.3（下一份欄位） |
| 2.3、2.4 | 6.1（`computeNext`）、6.3（準時、逾期與圓點） |
| 2.5 | 6.1（`no-interval`）、6.2（`every_days` 的讀法）、6.3 |
| 2.6 | 6.1（`none`）、6.3 |
| 3.1、3.2、3.3 | 6.1（`parseMetrics`）、6.2（`metrics`、`latest`）、6.3（四個指標欄位） |
| 3.4、3.5 | 6.1（值照原文）、6.3（不畫折線、不畫 0） |
| 3.6 | 6.1（`readable: false`）、6.2（`content` 為 null 時的 `metrics`）、6.3 |
| 3.7 | 6.2（`metrics` 為 null）、6.3 |
| 4.1、4.2、4.3 | 6.2（`dates`、`latest`、第二條路由）、6.3（切換鈕、全文） |
| 4.4 | 6.3（`aria-pressed`、選哪一份） |
| 4.5、4.6 | 6.3（純文字、限高） |
| 4.7 | 6.1（單檔讀不到）、6.2（`content: null`）、6.3 |
| 5.1、5.2、5.3 | 6.1（目錄不存在、錯誤、略過檔名）、6.2（`ok`）、6.3 |
| 5.4 | 6.3（`useReports` 保留上一次） |
| 6.1 | 6.3（`useReports` 沒有計時器）、第 5 節 `UsagePage.tsx` |
| 6.2 | 6.1（快取讀）、第 8 節、第 9 節請求預算 |
| 6.3 | 第 4 節（沒有出站請求）、第 9 節請求預算 |
| 6.4 | 6.3（版面、長值、很多份） |
| 7.1、7.4 | 第 4 節資安、6.2（只有 GET）、6.3（沒有控制項） |
| 7.2 | 6.1（只收 `<日期>.md`）、6.2（第二條路由的 `:date`） |
| 7.3 | 6.2（日誌） |
| 8.1、8.4、8.5 | 6.4（預覽初始資料、`seed-verify`） |
| 8.2、8.3 | 第 8 節 seed 情境、第 10 節（`contract.json`） |

| 塊 | 對到的驗收條件 |
|---|---|
| 6.1 報告的讀取與解析 | 2.1 至 2.6、3.1、3.2、3.4、3.6、4.7、5.1 至 5.3、6.2、7.2 |
| 6.2 路由 | 1.4、2.5、3.3、3.6、3.7、4.1 至 4.3、4.7、5.2、6.3、7.1 至 7.3 |
| 6.3 畫面 | 1.1 至 1.5、2.2 至 2.6、3.2 至 3.7、4.1 至 4.7、5.1、5.2、5.4、6.1、6.4、7.4 |
| 6.4 初始資料 | 8.1 至 8.5 |

每一條驗收條件都對得到塊，每一塊都對得到驗收條件。
