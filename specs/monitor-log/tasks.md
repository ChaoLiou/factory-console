# 實作任務 — monitor-log

三塊依序 A → B → C。三塊都沒有可操作的畫面，驗證站證據指向測試；C 另附一次實際執行兩個命令的輸出。

- [x] 1. A. 日誌的寫入
- [x] 1.1 一行的格式、路徑與檢查函式
  - 新增 `src/server/monitor-log/record.ts`：`MonitorLogLine` 型別（只有 `t`、`path`、`status`、`kind` 四個欄位）、日誌路徑常數、保留天數 30、`(其他)`、一個檢查函式
  - 檢查函式讀與寫兩邊共用
  - 新增 `record.test.ts`
  - 可觀察完成狀態：測試顯示，多出欄位、缺欄位、型別不對、`status` 不在 100–599、`t` 解析不出時間的行，檢查函式都判不合格；合格的行判合格；日誌路徑等於 `join(local_path, ".factory", "monitor", "console.jsonl")`
  - _Requirements: 1.2_
  - _Boundary: A. 日誌的寫入_
- [x] 1.2 writer 與保留 30 天
  - 新增 `writer.ts`：`createMonitorLogWriter({ file, retentionDays, now })`，同步附加一行加換行，目錄不存在就建立
  - 第一次寫入，以及距離上次清理超過 24 小時之後的下一次寫入，丟掉 `t` 早於 `now − 30 天` 的行，寫暫存檔再改名蓋回；不合格的行保留
  - 寫入或清理失敗都吞掉，標準錯誤只印一行固定的字，同一個 process 只印一次
  - 新增 `writer.test.ts`
  - 可觀察完成狀態：測試注入 `now`，31 天前的行被丟、29 天前的行留下；一天內第二次寫入不清理；目錄是檔案時 `write` 不丟出，標準錯誤只印一次；日誌檔不存在時第一次寫入後出現一行
  - _Requirements: 1.1, 1.6_
  - _Boundary: A. 日誌的寫入_
- [x] 1.3 中介層
  - 新增 `middleware.ts`：`monitorLog(writer)`，`await next()` 之後寫入，寫入包在 `try/catch`，不改變回應
  - `path` 取 `c.req.matchedRoutes` 最後一條非中介層的樣板；對到靜態檔路由或沒對到任何路由寫 `(其他)`
  - `kind`：`c.error` 有值寫 `constructor.name`，不是 `Error` 的物件寫 `NonError`，沒有就空字串
  - 新增 `middleware.test.ts`
  - _偏離原計畫：Hono 的 `matchedRoutes` 連沒執行的路由都列（最後那條靜態檔 `*` 也在），取「最後一條」會讓每個 API 都變 `(其他)`。這版 Hono 的 `RouterRoute` 也沒有 `isMiddleware`。改成取第一條路徑不含 `*` 的樣板。另外 Hono 不接非 `Error` 的丟出物，字串會穿出 `next()`，所以中介層自己 try/catch 記 `NonError` 與 status 500 再丟回去，回應行為不變。_
  - 可觀察完成狀態：測試顯示，帶真實任務編號與查詢參數的請求，寫出的行是 `/api/tasks/:number/answer`，整行沒有那個編號與查詢字串；靜態檔與 404 的 `path` 是 `(其他)`；路由丟例外時回 500、`kind` 是類別名稱、整行沒有訊息與堆疊的字；丟字串時 `kind` 是 `NonError`；路由回 `{ ok:false }`（GitHub 事件送出失敗）時 `kind` 是空字串；路由自己回 500 時 `kind` 是空字串、`status` 是 500；`guard` 擋下的請求也記一行，`status` 是 403；測試涵蓋 `next()` 返回後 `routePath` 不可用、要用 `matchedRoutes` 這一點
  - _Requirements: 1.1, 1.3, 1.4, 1.5, 1.6_
  - _Boundary: A. 日誌的寫入_
- [x] 1.4 接進 app 與 main，並加 `.gitignore`
  - `src/server/app.ts`：`AppOptions` 加選填的 `monitorLog`，有給才在最外層、`securityHeaders` 之前掛中介層
  - `src/server/main.ts`：只在 `config.source === "github"` 時建 writer 並注入
  - `.gitignore` 加 `.factory/monitor/`，並加一行說明這是這台機器上的事
  - `docs/tech-spec.md` 的目錄結構表補一列 `monitor-log/`（只補這一列）
  - _偏離原計畫：`main()` 沒有匯出，「seed 模式不建 writer」用 `wiring.test.ts` 靜態檢查 `main.ts` 的條件寫法，沒有執行 `main`。_
  - 可觀察完成狀態：測試顯示，`createApp` 沒給 `monitorLog` 時沒有任何檔案出現，給了才寫；`seed` 模式下 `main` 不建 writer；`.gitignore` 含 `.factory/monitor/`；既有的測試全部照常通過；`npm run build` 通過
  - _Requirements: 1.1, 1.7, 1.8_
  - _Boundary: A. 日誌的寫入_
  - 驗證：沒有可操作的畫面

- [ ] 2. B. 兩個命令
- [ ] 2.1 摘要
  - `src/server/config.ts` 匯出 `findFactoryRoot`，不改行為
  - 新增 `summarize.ts`：`summarize(file, { since, until })` 回 `{ log, skipped, lines }`，`errors` 與 `traffic` 各從 `lines` 算；窗是 `since ≤ t < until`
  - `errors` 輸出 `source`、`since`、`until`、`log`、`server_errors`、`exceptions`、`by_kind`、`skipped_lines`；`traffic` 輸出 `source`、`since`、`until`、`log`、`skipped_lines`、`by_route`
  - 新增 `summarize.test.ts`，與 A 用同一份假資料與同一個 `record.ts` 檢查函式
  - 可觀察完成狀態：測試用暫存檔顯示，5xx 算進 `server_errors`；`kind` 非空算進 `exceptions` 與 `by_kind`；5xx 且有例外時兩邊各加一；`t` 等於 `since` 算在窗內、等於 `until` 不算；不合格的行（含多出欄位）不論在不在窗內都計入 `skipped_lines`；日誌不存在時全部零次、`log` 是 `"missing"`；日誌是空檔時 `log` 是 `"present"`、全部零次；窗內沒有任何一行時 `by_kind` 與 `by_route` 是空物件
  - _Requirements: 2.1, 2.2, 2.3, 2.4_
  - _Boundary: B. 兩個命令_
- [ ] 2.2 命令進入點與建置
  - 新增 `cli.ts`：`errors` 或 `traffic` 加選填的 `--since <ISO 8601>`，沒給就現在往前 24 小時
  - 日誌路徑與 server 同一個規則：`local_path`，沒寫就往上找有 `.factory/manifest.json` 的目錄，不靠 cwd
  - 只匯入 `node:fs`、`node:path` 與本專案模組
  - 標準輸出只有一份 JSON，標準錯誤是空的
  - `--since` 不合法、晚於現在、或第一個參數不是 `errors`／`traffic`：輸出 `{ "error": "<固定字串>" }`，退出碼 2。讀檔遇到權限等其他錯誤：輸出 `{ "source": …, "error": "<固定字串>" }`，退出碼 1，不輸出系統錯誤的內文
  - 新增 `cli.test.ts`
  - 確認 `npm run build` 在 `dist/server/monitor-log/` 建出 `cli.js`（`tsconfig.server.json` 的 `include` 已涵蓋 `src/server`，若實際沒建出來就調整它）
  - 可觀察完成狀態：測試顯示，標準輸出能被 `JSON.parse` 且標準錯誤是空的；日誌不存在時退出碼 0；錯的參數退出碼 2；`--since` 沒給時窗是 24 小時；靜態檢查 `cli.ts` 與它匯入的檔案不匯入 `octokit`、`credential`、`node:http`、`node:https`、`node:net`；`npm run build` 之後 `dist/server/monitor-log/cli.js` 存在，而且用 `node` 實際跑 `errors` 與 `traffic` 各得到一份合法 JSON
  - _Requirements: 2.1, 2.2, 2.3, 2.5, 2.6_
  - _Boundary: B. 兩個命令_
  - 驗證：沒有可操作的畫面

- [ ] 3. C. 填 `monitor.sources`
- [ ] 3.1 填兩個 `command`
  - 只改 `.factory/factory.json` 的 `monitor.sources`，`errors` 與 `traffic` 各一個 `command`，內容是 B 的命令加 `errors` 或 `traffic`；`outputs` 保持 `"json"`
  - 命令的路徑要讓監控站從工廠根目錄執行得到（`dist/server/monitor-log/cli.js` 相對於控制台根目錄）。若監控站的執行目錄不是控制台根目錄，停下來在任務上回報，不自己改別的零件
  - 廠主確認改工廠零件：確定要改（2026-12-07 對話，回應分辨站寫的嚴重性）
  - 可觀察完成狀態：`factory.json` 的兩個 `command` 不含 `{{`；兩個 `outputs` 都是 `"json"`；把兩個 `command` 去掉之後，其餘欄位與改動前的 JSON 完全相同；實際執行兩個 `command`，各輸出一份合法 JSON
  - _Requirements: 3.1, 3.2, 3.3, 3.4_
  - _Boundary: C. 填 monitor.sources_
  - 驗證：沒有可操作的畫面。證據是 diff 與兩個命令的實際輸出

## 設計第 11 節兩題的處理

廠主 2026-12-08 核准 design 時定：`traffic` 量 API 路由，靜態檔與 404 合成 `(其他)`；保留 30 天與預設 24 小時窗寫在這一份，不退回 requirements。所以它們的驗收依據是：保留 30 天 → 1.2 的完成狀態；預設 24 小時窗 → 2.2 的完成狀態。
