# 設計文件 — monitor-log

## 1. Overview

控制台 server 每處理完一個請求，就在本機附加一行 JSON 到日誌。日誌只有四個欄位：時間、路徑樣板、狀態碼、錯誤種類。另外做兩個命令，`errors` 與 `traffic`，各自讀日誌、算出次數、只輸出 JSON。最後把兩個命令填進 `.factory/factory.json` 的 `monitor.sources`，監控站就量得到「有沒有壞」「有沒有被用」。

預覽（`seed` 模式）不寫日誌。

廠主的四個決定（#167 留言，2026-12-08）已定，這一份照它們寫：

| # | 決定 |
|---|---|
| 1 | 加一條新的不變量，另開一筆任務改 `SPEC.md`。這一份不碰 `SPEC.md` |
| 2 | 日誌放 `local_path` 底下、不進版本控制，保留 30 天，超過的在寫入時丟掉 |
| 3 | 命令吃「從什麼時候起」的參數，預設最近 24 小時 |
| 4 | 例外只算 server 端沒接住的例外，不算 GitHub 事件送出失敗 |

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 每個請求一行，只有四個欄位 | 記請求內容、查詢參數、真實任務編號、訊息、堆疊 |
| 兩個命令輸出 JSON | 在控制台畫面顯示日誌或流量 |
| 填 `monitor.sources` 兩個 `command` | 改 `factory.json` 的其他欄位 |
| 保留 30 天，寫入時丟掉過期的 | 日誌輪替、清理工具 |
| `seed` 模式不寫 | release 下載數、外部量測 |
| | 改 `SPEC.md`、改 `fac-monitor` |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| **A. 日誌的寫入** | 日誌的格式與路徑、路徑樣板、寫入的中介層、保留 30 天、接進 `app.ts` 與 `main.ts`、`.gitignore` |
| **B. 兩個命令** | 讀日誌、算次數、輸出 JSON 的程式，加 `npm` 指令。依賴 A 定下來的格式與路徑 |
| **C. 填 `monitor.sources`** | 只改 `.factory/factory.json` 兩個 `command`。依賴 B |

拆成三塊的理由：

- A 合併之後，日誌已經在寫，B 與 C 還沒有也不影響任何現有行為。
- B 只讀檔，單獨合併不影響 A。
- C 是工廠自己的零件，廠主已確認要改。把它獨立成一塊，審查站的風險說明就只看那兩行。它排在 B 之後：命令不存在就填進去，監控站每一輪跑到一個會失敗的命令。

依賴順序：A → B → C。

## 4. Architecture

寫的一側在 server 裡，讀的一側是一個獨立的命令，兩邊只透過日誌檔溝通。

```mermaid
flowchart LR
  R[請求] --> M[日誌中介層]
  M --> H[既有路由]
  H --> M
  M -->|附加一行| L[(日誌檔)]
  L --> E[errors 命令]
  L --> T[traffic 命令]
  E --> J1[JSON]
  T --> J2[JSON]
  J1 --> S[監控站]
  J2 --> S
```

| 節點 | 對到 |
|---|---|
| 日誌中介層 | `src/server/monitor-log/middleware.ts`，掛在 `app.ts` 最外層，在 `securityHeaders` 之前，所以被 `guard` 擋掉的請求也記一行 |
| 日誌檔 | `<local_path>/.factory/monitor/console.jsonl` |
| errors 命令、traffic 命令 | 同一支程式，用第一個參數分 |
| 監控站 | 只讀 JSON，不讀日誌檔 |

**日誌是監控站的輸入，不是控制台存的狀態。** `docs/tech-spec.md` 寫「控制台不存狀態」，指工廠的狀態。日誌不影響控制台顯示什麼，刪掉它控制台照常，所以不違反 `SPEC.md` 不變量 4。

**日誌也不是動作紀錄。** `SPEC.md` 不做的事寫明控制台不產出動作紀錄。動作紀錄指工人每一輪做了什麼；日誌記的是控制台自己的請求。名詞不混：這一份一律叫「日誌」。

**關在哪一層。** 不記內容這條放在**架構層**：寫入函式的參數型別只有四個欄位，沒有任何地方可以傳進請求內容。路徑樣板只可能是已註冊的路由樣板或固定的 `(其他)`，所以真實任務編號沒有路可以進去。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/server/monitor-log/record.ts` | 新增：一行的型別、解析與檢查、路徑與保留期限的常數 | A（B 也用） |
| `src/server/monitor-log/record.test.ts` | 新增 | A |
| `src/server/monitor-log/writer.ts` | 新增：附加一行、保留 30 天 | A |
| `src/server/monitor-log/writer.test.ts` | 新增 | A |
| `src/server/monitor-log/middleware.ts` | 新增：Hono 中介層，算出樣板、狀態碼、錯誤種類 | A |
| `src/server/monitor-log/middleware.test.ts` | 新增 | A |
| `src/server/app.ts` | 改：`AppOptions` 加選填的 `monitorLog`，有給才掛中介層 | A |
| `src/server/main.ts` | 改：`source` 是 `github` 才建 writer 並注入 | A |
| `.gitignore` | 改：加 `.factory/monitor/` | A |
| `src/server/config.ts` | 改：匯出 `findFactoryRoot`，不改行為 | B |
| `src/server/monitor-log/summarize.ts` | 新增：讀日誌、算 `errors` 與 `traffic` | B |
| `src/server/monitor-log/summarize.test.ts` | 新增 | B |
| `src/server/monitor-log/cli.ts` | 新增：命令的進入點 | B |
| `src/server/monitor-log/cli.test.ts` | 新增 | B |
| `.factory/factory.json` | 改：`monitor.sources` 兩個 `command` | C |
| `SPEC.md`、`.factory/contract.json`、`docs/tech-spec.md` | 不動 | — |

`docs/tech-spec.md` 的目錄結構表沒有 `monitor-log/` 這一列。A 合併時一起補一列算同一塊，但它不是驗收條件要的東西，所以只在 `tasks.md` 寫成 A 的一條小事，不當成改設計。

## 6. Components & Interfaces

### A1. 一行的格式與路徑（**Full Block**）

碰「什麼可以進日誌」的邊界，所以寫到型別與邊界條件。

```
MonitorLogLine = { t: string, path: string, status: number, kind: string }
```

| 欄位 | 內容 | 來源 |
|---|---|---|
| `t` | ISO 8601 時間，處理完請求的那一刻 | 中介層在 `next()` 返回後取 `new Date()` |
| `path` | 路徑樣板，例如 `/api/tasks/:number/answer` | 見 A3 |
| `status` | HTTP 狀態碼 | `c.res.status` |
| `kind` | 例外的類別名稱；沒出錯是空字串 | 見 A3 |

| 常數 | 值 |
|---|---|
| 日誌路徑 | `join(local_path, ".factory", "monitor", "console.jsonl")` |
| 保留天數 | 30 |
| 沒有對到路由的樣板 | `(其他)` |

邊界條件：

| 條件 | 決定 |
|---|---|
| 欄位多於四個 | 寫入的型別不允許。讀的時候多出來的欄位當這一行不合格，算略過 |
| `kind` 為空 | 寫成空字串 `""`，不省略欄位，這樣每一行形狀一樣 |
| `status` 不是 100–599 的整數 | 讀的時候略過 |
| `t` 解析不出時間 | 讀的時候略過 |
| 一行含換行 | 寫入前不可能發生：四個欄位都不含使用者輸入。`kind` 取 `constructor.name`，不是訊息 |

### A2. 寫入（**Full Block**）

碰檔案寫入與刪除（保留期限），所以寫到邊界條件。

介面：`createMonitorLogWriter({ file, retentionDays, now }): { write(line: MonitorLogLine): void }`。`now` 注入，測試用。

| 行為 | 決定 |
|---|---|
| 附加 | 同步附加一行加 `\n`。同步是為了不跟保留期限的重寫交錯 |
| 目錄不存在 | 第一次寫時建立 |
| 寫入失敗 | 吞掉，不丟出、不改回應。吞掉時往標準錯誤印一行固定的字（不含路徑以外的資料），而且同一個 process 只印一次，避免洗版 |
| 保留 30 天 | 第一次寫入時，以及距離上次清理超過 24 小時之後的下一次寫入，讀整份檔案、丟掉 `t` 早於 `now − 30 天` 的行、寫到暫存檔再改名蓋回去 |
| 清理時遇到不合格的行 | 保留它。清理只看時間，不替讀的一側決定什麼是壞行 |
| 清理失敗 | 吞掉，照常附加。下一個 24 小時再試 |
| 檔案很大 | 清理最多一天一次，30 天的量是每行約一百位元組，可以接受。見第 11 節 |

### A3. 中介層（**Full Block**）

碰「路徑樣板」與「例外」兩個決定，而且是 R1 第 3、4、5 條的核心。

介面：`monitorLog(writer: MonitorLogWriter): MiddlewareHandler`。

流程：`await next()` 之後取資料並寫入。寫入包在 `try/catch` 裡，永遠不改變回應。

| 欄位 | 怎麼取 |
|---|---|
| `path` | 看 `c.req.matchedRoutes`，取最後一條**不是中介層**的路由樣板。對到的是 `app.get("*")` 那條靜態檔路由，或沒有對到任何路由，一律寫 `(其他)` |
| `status` | `c.res.status` |
| `kind` | `c.error` 有值，就是 `c.error.constructor.name`；不是 `Error` 的物件（例如丟出字串）寫 `NonError`；沒有就空字串 |

說明：

- **為什麼不用 `c.req.routePath`。** `next()` 返回之後它回到中介層自己的樣板 `*`，不是匹配到的路由。要用 `matchedRoutes`。測試要涵蓋這一點。
- **樣板白名單由路由決定。** 樣板是路由註冊時寫的字串，不是請求的路徑，所以請求裡的任務編號、功能名稱、查詢參數都進不來。
- **靜態檔與 404 合併成一個 `(其他)`。** 靜態檔的路徑是檔名，不是樣板；404 的路徑是請求亂打的，兩者都不能記。見第 11 節的取捨。
- **5xx 與例外是兩件事。** 路由自己回 `c.json(…, 500)` 或 501 沒有例外，`kind` 是空字串，`status` 是 5xx，`errors` 命令數在 5xx 裡。丟出沒接住的例外，Hono 預設回 500，`c.error` 有值，`kind` 有類別名稱，兩邊都數到。
- **GitHub 事件送出失敗不算例外。** 它回 `EventResult`，是正常回應，不經過 `c.error`。見 R1 的範圍與廠主第 4 題的決定。

### A4. 接進 app 與 main（Summary Only）

`AppOptions` 加選填的 `monitorLog?: MonitorLogWriter`。有給才在最外層掛中介層。`main.ts` 只在 `config.source === "github"` 時建 writer 並注入。`seed` 模式沒有注入，所以中介層根本不存在，不是「存在但略過」。這樣預覽不寫日誌是架構層成立的，不靠一個執行時的判斷。

### A5. `.gitignore`（Summary Only）

加一行 `.factory/monitor/`，加一行說明這是這台機器上的事。

### B1. 摘要（**Full Block**）

碰「次數怎麼算」，`errors` 的數字沒有意義就整條來源沒有意義，所以寫到邊界條件。

介面：`summarize(file, { since, until }): Summary`，回 `{ log, skipped, lines }`；`errors` 與 `traffic` 各從 `lines` 算出來。

`errors` 輸出：

| 欄位 | 內容 |
|---|---|
| `source` | `"errors"` |
| `since`、`until` | ISO 8601，窗的兩端 |
| `log` | `"present"` 或 `"missing"` |
| `server_errors` | 窗內 `status` 是 500–599 的行數 |
| `exceptions` | 窗內 `kind` 不是空字串的行數 |
| `by_kind` | 物件，鍵是 `kind`，值是行數。不含空字串 |
| `skipped_lines` | 整份日誌略過的行數 |

`traffic` 輸出：

| 欄位 | 內容 |
|---|---|
| `source` | `"traffic"` |
| `since`、`until`、`log`、`skipped_lines` | 同上 |
| `by_route` | 物件，鍵是路徑樣板，值是窗內被請求的次數。每一種狀態碼都數 |

邊界條件：

| 條件 | 決定 |
|---|---|
| 日誌檔不存在 | 兩個命令各輸出零次，`log` 是 `"missing"`，`skipped_lines` 是 0，退出碼 0 |
| 日誌檔存在但是空的 | `log` 是 `"present"`，全部零次 |
| 一行不是 JSON、欄位缺或型別不對、`t` 不是時間、多出欄位 | 略過並計入 `skipped_lines`，不論在不在窗內 |
| `since` 等於一行的 `t` | 算在窗內。窗是 `since ≤ t < until` |
| 沒有任何一行在窗內 | 零次。`by_kind`、`by_route` 是空物件 |
| 5xx 且有例外 | 兩邊都數：`server_errors` 與 `exceptions` 各加一 |
| 讀檔時遇到權限等其他錯誤 | 命令以 JSON `{ "source": …, "error": "<固定字串>" }` 輸出，退出碼 1。不輸出系統錯誤的內文 |

### B2. 命令（**Full Block**）

碰「命令列參數」與「只輸出 JSON」。

介面：`node dist/server/monitor-log/cli.js <errors|traffic> [--since <ISO 8601>]`。

| 規則 | 決定 |
|---|---|
| 標準輸出 | 只有一份 JSON。不輸出日誌的原始行 |
| 標準錯誤 | 空的 |
| `--since` 沒給 | 現在往前 24 小時 |
| `--since` 不是合法的 ISO 8601，或晚於現在 | JSON `{ "error": "<固定字串>" }`，退出碼 2 |
| 第一個參數不是 `errors` 或 `traffic` | 同上，退出碼 2 |
| 日誌路徑 | 與 server 同一個規則：`console.config.json` 的 `local_path`，沒寫就從控制台根目錄往上找有 `.factory/manifest.json` 的目錄。命令不靠 cwd |
| 網路、憑證 | 只匯入 `node:fs`、`node:path` 與本專案的模組。不匯入 `octokit`、`credential.ts` |

命令用建置後的 `dist/server/monitor-log/cli.js`。生產是廠主自己 `npm run build && npm start`，所以 `dist/` 在。`npm run build` 的 `tsc -p tsconfig.server.json` 要把它建出來，見第 10 節。

### C. 填 `monitor.sources`（Summary Only）

只改兩個 `command`，其他欄位一個字不動。內容是上一塊的命令加 `errors` 或 `traffic`。`outputs` 保持 `"json"`。改完 `{{…}}` 一個都不剩。

## 7. Data Models

只有一個：A1 的 `MonitorLogLine`。它是檔案的形狀，不進 `src/shared/model.ts`，因為前端不用。`errors` 與 `traffic` 的輸出形狀見 B1，也只有命令與監控站用。

## 8. System Flows

寫：

```mermaid
sequenceDiagram
  participant B as 瀏覽器
  participant M as 日誌中介層
  participant H as 路由
  participant W as writer
  B->>M: 請求
  M->>H: next
  H-->>M: 回應，或例外
  M->>W: write 四個欄位
  W-->>M: 成功，或吞掉失敗
  M-->>B: 原本的回應
```

讀：

```mermaid
sequenceDiagram
  participant S as 監控站
  participant C as 命令
  participant F as 日誌檔
  S->>C: errors 或 traffic
  C->>F: 讀
  F-->>C: 行，或不存在
  C-->>S: JSON
```

| 節點 | 對到 |
|---|---|
| write 吞掉失敗 | A2。回應不變 |
| 日誌檔不存在 | B1。零次，`log: "missing"` |

## 9. Testing Strategy

測試放在被測檔旁邊。

| 情境 | 預期 |
|---|---|
| 一個正常請求 | 附加一行，四個欄位，`kind` 是 `""` |
| 帶真實任務編號與查詢參數的請求 | 行裡是 `/api/tasks/:number/answer`，整行沒有那個編號、沒有查詢字串 |
| 靜態檔、404 | `path` 是 `(其他)` |
| 路由丟出例外 | 回 500，`kind` 是例外的類別名稱，整行沒有訊息與堆疊的字 |
| 路由丟出字串 | `kind` 是 `NonError` |
| 路由回 `{ ok:false }`（GitHub 事件送出失敗） | `kind` 是 `""` |
| `guard` 擋下的請求 | 也記一行，`status` 是 403 |
| writer 寫入失敗（目錄是檔案） | 回應與沒有 writer 時一樣；標準錯誤只印一次 |
| 保留期限 | 注入的 `now` 往後推，31 天前的行被丟，29 天前的留；一天內第二次寫不清理 |
| `seed` 模式 | 沒有 writer，`main` 的建構不建；用 `createApp` 沒給 `monitorLog` 時沒有任何檔案出現 |
| `.gitignore` | 含 `.factory/monitor/` |
| `summarize` | 用暫存檔：5xx、例外、窗的兩端、不合格行、檔案不在、空檔案 |
| 命令 | 標準輸出能被 `JSON.parse`，標準錯誤是空的；錯的參數退出碼 2；檔案不在退出碼 0 |
| 命令不連網 | 靜態檢查：`cli.ts` 與它匯入的檔案不匯入 `octokit`、`credential`、`node:http(s)`、`node:net` |
| 欄位多的行 | 略過、計數 |
| `factory.json` | 兩個 `command` 不含 `{{`，`outputs` 是 `"json"`，其他欄位與改動前相同（比對改動前後的 JSON，去掉那兩個 `command`） |

寫入與讀的兩邊用同一個 `record.ts` 的檢查函式，測試用同一份假資料，避免兩邊對「合格」有兩個答案。

驗證站：A 與 B 沒有可操作的畫面，證據指向測試。C 是設定檔，證據是 diff 與一次實際執行兩個命令的輸出。

## 10. Integration & Migration Notes

- 順序 A → B → C，用 `--blocked-by` 掛。
- 不需要資料遷移。日誌從 A 合併之後、廠主重新啟動控制台那一刻才開始有。之前沒有。
- **A 合併之後到 C 合併之前**，監控站還是「沒有來源」，跟現在一樣。
- **C 合併之前，B 的命令要先能跑。** `npm run build` 要在 `dist/server/monitor-log/` 底下建出 `cli.js`。B 的完成狀態包含這一點。要看 `tsconfig.server.json` 的 `include`，若沒涵蓋 `monitor-log/` 就加進去，列進 B 的檔案。
- **日誌在廠主下次 `npm start` 才開始寫。** 在那之前命令輸出 `log: "missing"`，監控站要能分辨「沒有日誌」跟「零次」。這是 R2 第 3 條的用處。
- 改 `factory.json` 是工廠的零件。C 的任務內文要照實引用「廠主確認改工廠零件：確定要改（2026-12-07 對話，回應分辨站寫的嚴重性）」。

## 11. Open Questions / Risks

| | |
|---|---|
| **要廠主回答 1：「各頁被開幾次」server 看不到。** 控制台是單頁應用，server 只看到 API 請求與靜態檔。`traffic` 會是「各 API 路由被請求幾次」，靜態檔與 404 合成一個 `(其他)`。要分到「開了哪個畫面」只有兩條路：前端回報（要新增一個 POST，動到不變量 3 的邊界）或另算。建議先照現在的做，量得到的是「有沒有被用」，那是 #167 的目的。 | 廠主的原話是「各頁」，這裡要老實說做不到那麼細 |
| **要廠主回答 2：保留 30 天與預設 24 小時窗沒有對應的驗收條件。** requirements 的 AC 沒有寫它們，只在「要廠主回答」裡。這一份照廠主的答案設計，並在 `tasks.md` 寫成可檢查的完成狀態。要不要補進 requirements 的驗收條件？ | 對不到驗收條件的塊，審查站看不到它是不是做對了。補一條是退回 requirements，所以我不自己補 |
| 風險：方法不在四個欄位裡 | 同一個樣板的 GET 與 POST 會合成同一個次數。四個欄位是 R1 第 2 條定的，要分方法就要改 R1 |
| 風險：路由還有骨架 | `app.ts` 的 `POST_ROUTES` 去掉已實作的之後，還沒做的回 501，會被算進 5xx。它們被打到就是壞了，不排除 |
| 風險：同一個行程裡 `matchedRoutes` 的行為 | A3 的測試要涵蓋：已註冊路由、靜態檔、404、`guard` 擋下。Hono 升版可能改行為 |
| 風險：保留期限清理每天重寫整份檔案一次 | 30 天內每個請求一行，量很小。若日後變大，改成按日分檔，那是另一筆任務 |
| 風險：`dist/` 沒建就跑命令 | 命令失敗，監控站記「沒有來源」，跟今天一樣。不繞路 |
| 已知選擇 | 日誌放 `.factory/monitor/`，跟 `.factory/traces/` 同類，不進版本控制 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1 處理完請求附加一行 JSON | A2、A3 |
| R1.2 每行只有四個欄位 | A1（型別只有四個） |
| R1.3 記路徑樣板，不記編號、查詢、內容 | A3 |
| R1.4 例外記類別名稱，不記訊息與堆疊 | A3 |
| R1.5 沒出錯錯誤種類為空 | A1、A3 |
| R1.6 寫日誌失敗照常回應 | A2、A3 |
| R1.7 日誌檔不進版本控制 | A5 |
| R1.8 `seed` 模式不寫 | A4 |
| R2.1 `errors` 輸出 5xx、例外、各種類次數 | B1、B2 |
| R2.2 `traffic` 輸出各樣板次數 | B1、B2 |
| R2.3 日誌不存在輸出零次並標明 | B1 |
| R2.4 不合格的行略過並計數 | B1 |
| R2.5 只輸出 JSON，不輸出原始行 | B2 |
| R2.6 不連網路、不需要憑證 | B2 |
| R3.1 兩條各填上命令 | C |
| R3.2 不留 `{{…}}` | C |
| R3.3 `outputs` 保持 `"json"` | C |
| R3.4 只動兩個 `command` | C |
| 廠主答案 2：保留 30 天，寫入時丟掉 | A2（沒有驗收條件，見第 11 節要廠主回答 2） |
| 廠主答案 3：`--since`，預設 24 小時 | B2（同上） |
| 廠主答案 4：例外只算沒接住的 | A3 |

塊對得到驗收條件：A1–A5 對到 R1，B1、B2 對到 R2，C 對到 R3。多出來的只有保留期限與 `--since`，來源是廠主的回答，已列在第 11 節。
