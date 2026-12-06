# 實作任務 — console-loading

requirements（f1f1898）與 design（1a6e691）已核准。design 第 11 節兩題，廠主：「design 核准 照你的建議」—— 預覽加 40 毫秒延遲、`allowance` 加讀取畫面。

兩塊，L2 等 L1。

- [x] 1. L1 讀取串流
- [x] 1.1 共用型別
  - `src/shared/model.ts` 加 `LoadKey`、`LoadEvent`，照 design 6.1（`done` 帶選填的 `repo`）
  - `/api/relations` 的回應形狀沒有具名型別的話，補一個 `RelationsResponse`，形狀不變
  - 可觀察完成狀態：`model.ts` 匯出 `LoadKey`、`LoadEvent`、`RelationsResponse`；`npm run build` 過
  - _Requirements: 1.2, 2.2_
  - _Boundary: L1 讀取串流_
  - _偏離原計畫：`RelationsResponse` 在 `model.ts` 本來就有具名型別，沒有新增，只新增 `LoadKey`、`LoadEvent`_
- [x] 1.2 讀取來源回報筆數
  - `ReadSource.listPulls`、`listSpecFiles` 加選填的 `onProgress(done, total)`；拿到清單後先呼叫 `(0, total)`，每讀完一筆呼叫一次
  - `github.ts`、`seed.ts` 都實作
  - 可觀察完成狀態：測試裡傳一個記錄用的 `onProgress`，收到的最後一次是 `(total, total)`，0 筆時只收到 `(0, 0)`；不傳時既有測試全過
  - _Requirements: 1.4, 2.1_
  - _Boundary: L1 讀取串流_
- [x] 1.3 抽出組任務與讀關係的函式
  - `read.ts` 裡 `/api/tasks` 組 `Task[]` 與 `/api/relations` 讀關係的那兩段各抽成一個函式，收選填的「每讀完一筆」回報
  - 可觀察完成狀態：`/api/tasks`、`/api/relations` 的既有測試不改一行就全過
  - _Requirements: 2.2, 5.3_
  - _Boundary: L1 讀取串流_
  - _偏離原計畫：組任務抽成兩個函式，`readTimelines`（逐筆讀時間線並回報）與 `assembleTasks`（用讀好的資料組 `Task[]`），再加 `readRelations`，共三個。設計寫「組任務」一個函式，但 `/api/load` 的 `timeline` 要在 `pulls`、`specs` 讀完之前就開始，所以讀時間線與組任務不能綁在一起_
- [x] 1.4 `/api/load`
  - 新增 `src/server/routes/load.ts`，在 `app.ts` 掛上，經過 `guard.ts`
  - 七類的開始順序、`count`、`done`、`fail`、`ready`、`relations` 照 design 6.1 那張規則表
  - 標頭 `Content-Type: application/x-ndjson`、`Cache-Control: no-store`
  - 可觀察完成狀態：`load.test.ts` 用假的 `ReadSource` 驗 design 第 9 節 L1 的七列：事件順序、0 筆、讀到一半丟例外（有 `fail` 帶原文、沒有 `ready`）、關係一筆失敗（照樣有 `ready` 與 `relations`）、沒有 reader（`tasks` 送 `fail`「找不到讀取來源」）、`ready` 與 `relations` 跟既有三條路由回的一樣、Host 或 Origin 不是本機時擋掉
  - _Requirements: 1.1, 1.2, 1.4, 2.1, 2.2, 4.1, 4.2, 4.3, 5.1, 5.3_
  - _Boundary: L1 讀取串流_
  - _偏離原計畫：「Host 或 Origin 不是本機時擋掉」只測了 Host。`guard.ts` 的 Origin 檢查只套在 POST，`/api/load` 是 GET，跟既有 GET 路由一樣只擋 Host。沒有改 `guard.ts`_
- [x] 1.5 預覽讀慢一點
  - `config.ts` 讀 `CONSOLE_SEED_DELAY_MS`，只在 `seed` 模式生效；`seed.ts` 每讀一筆（PR、規格檔案、時間線、關係）等那麼多毫秒
  - `.factory/contract.json`：`preview.up_command` 改成 `npm ci && npm run build && CONSOLE_SOURCE=seed CONSOLE_SEED_DELAY_MS=40 npm start`；`allowance` 加一項 `{ "kind": "selector", "value": ".loading-screen", "why": "讀取畫面的秒數與百分比每次都不同" }`，`allowance_why` 改成三項
  - 可觀察完成狀態：`config.ts` 的測試驗 `github` 模式下設了這個變數也是 0；`contract.json` 是合法 JSON 且含上面兩處改動
  - _Requirements: 1.5_
  - _Boundary: L1 讀取串流_
  - 驗證：沒有可操作的畫面。證據指向測試

- [x] 2. L2 讀取畫面
- [x] 2.1 `useLoad`
  - 新增 `src/web/load/useLoad.ts`，照 design 6.2 的 `LoadState`、`LoadLine`
  - 回應不是 200：第一個不是 `done` 的那一行標 `fail`，原因「讀取失敗：<狀態碼> <回應原文>」
  - 串流斷掉或一行不是合法 JSON：正在讀的那幾行標 `fail`，原因「連線中斷：<錯誤訊息>」
  - `useRelations.ts` 匯出把 `/api/relations` 回應轉成 `RelationsState` 的函式，`useLoad` 用它處理 `relations` 事件
  - 可觀察完成狀態：測試餵假的串流，`lines` 依序走過 `wait → run → done`；`count` 更新 `done`／`total`；`fail` 帶原文；非 200 與中途斷掉各一個測試
  - _Requirements: 1.2, 1.4, 2.1, 3.1, 4.1, 4.2, 5.3_
  - _Boundary: L2 讀取畫面_
  - _偏離原計畫：`LoadState` 多一個 `repo` 欄位（design 6.2 的介面沒列，但「repo 名稱」那一格要在 `ready` 之前顯示，只能放在狀態裡）。`ready` 之後才斷線：不停下進入，只把 `relations` 標失敗。串流正常結束卻沒有 `ready`、沒有 `fail`，也當成連線中斷_
- [x] 2.2 `LoadingScreen`
  - 新增 `src/web/load/LoadingScreen.tsx`，外層 class 是 `loading-screen`；版面照 `ui/loading.html`，七行的名稱與說明照那份檔案的字
  - 每一個欄位從哪裡來照 design 6.2 那張表；百分比只算擋住進入的六行
  - 失敗時那一行變紅、原因原樣顯示（不轉成 HTML）、下面寫失敗說明；整個畫面沒有任何 `button`
  - 名詞提示用 `useGlossary()`，只取 `source` 是 `CONTEXT.md` 的條目，每 4 秒換；讀不到或沒有條目就不畫那一行
  - 深淺色跟著控制台的色彩設定
  - 可觀察完成狀態：測試驗七行、四種狀態的圖示、筆數「48／120」的格式、`relations` 那一行有「進去之後繼續讀」、失敗原因含 `<b>` 時照字面顯示、失敗時畫面裡找不到 `button`、名詞提示只出現 `CONTEXT.md` 的條目、`useGlossary` 回 `unreadable` 時沒有提示那一行
  - _Requirements: 1.1, 1.3, 1.5, 1.6, 2.3, 3.1, 3.2, 4.1, 4.2, 4.4, 4.5, 5.2, 6.1, 6.2_
  - _Boundary: L2 讀取畫面_
  - _偏離原計畫：`LoadingScreen` 收 `state: LoadState` 當 prop，不在裡面呼叫 `useLoad`，這樣測試可以直接餵狀態。七行照 design 6.1 的順序（`traces` 在 `timeline` 前），跟 `ui/loading.html` 的畫面順序不同。列表用 `div role="list"`，因為 `noDefaultControls.test.ts` 不准 `<ul>`_
- [x] 2.3 接進 `main.tsx`
  - `App` 用 `useLoad()` 換掉 `load()` 與 `useRelations()`；`ready` 還沒到就畫 `LoadingScreen`；失敗時停在 `LoadingScreen`
  - 原本那一行 `<p>讀取中</p>` 拿掉
  - 可觀察完成狀態：測試裡收到 `ready` 之後畫的是網址指向的那一頁（首頁與 `#/task/<n>` 各一個）；收到 `fail` 之後畫面還是 `LoadingScreen`；`src/web/main.tsx` 裡沒有「讀取中」三個字
  - _Requirements: 4.3, 5.1, 5.3_
  - _Boundary: L2 讀取畫面_
  - _偏離原計畫：`App` 搬到新檔 `src/web/App.tsx` 並匯出，`main.tsx` 只剩掛載。`main.tsx` 一載入就 `createRoot`，測試無法 import 它來驗「收到 `ready` 畫哪一頁」_
  - 驗證站的證據：預覽打開首頁，錄下讀取畫面從第一行到進入首頁。失敗的讀取畫面在預覽裡錄不到，證據指向 2.2 的測試
