# 實作任務 — status-cells-revise

順序：1 → 2 → 3。第 3 塊另外等 #430 合併（它也改 `CONTEXT.md` 的同一段）。

- [x] 1. 站內時間讀取
- [x] 1.1 run log 讀取與各站平常
  - 新增 `src/server/local/runs.ts`：只讀 `.factory/runs/` 的檔名與大小，列出每一筆任務每一站最新的一份非空 `.jsonl`
  - `TraceIndex` 加 `rounds(station)`；`trace-stats.ts` 匯出 `typicalOf`，與 `highFlags` 共用中位數
  - 可觀察完成狀態：測試顯示壞檔名、不存在的時間、空檔、`.recovered.txt`、非八站的 skill、符號連結都不出現在結果；同站多份只留開始時間最晚的；`TZ` 設成非 UTC 時本地時間轉成正確的 ISO UTC；目錄讀不到時回 `ok: false`、`runs` 與 `typical` 為空；某站輪數少於 `HIGH_MIN_ROUNDS` 或沒有任何一輪有時間時，`typical` 沒有那一站；`runs.ts` 的原始碼沒有 `readFile`、沒有寫入的呼叫
  - _Requirements: 3.2, 3.3, 3.4, 4.5, 4.6, 4.9, 7.2, 7.3_
  - _Boundary: 站內時間讀取_
  - _偏離原計畫：`rounds(station)` 放在新的 `StationTraceIndex`（繼承 `TraceIndex`），不是直接加在 `TraceIndex`。加在 `TraceIndex` 會讓三十幾處測試的假索引 `{ get: () => [] }` 全部型別不合，而它們都不需要 `rounds`。`readTraceIndex` 回的是 `StationTraceIndex`。_
- [x] 1.2 路由與型別
  - `src/shared/model.ts` 加 `StandingRuns`；新增 `src/server/routes/standing.ts` 的 `GET /api/standing/runs`，`app.ts`、`main.ts` 註冊並傳入目錄（seed 模式讀 `seed/runs/`）
  - 可觀察完成狀態：路由測試顯示回應有 `ok`、`runs`、`typical` 三欄；`Cache-Control` 是 `no-store`；POST 到同一條路徑得到 404 或 405；seed 模式不讀 `.factory/runs/`；請求後 `seed/runs/` 與 `.factory/runs/` 的檔案沒有變動
  - _Requirements: 3.4, 7.2, 7.3_
  - _Boundary: 站內時間讀取_
- [x] 1.3 seed 的 run log
  - 新增 `seed/runs/`：檔名與大小對得上 requirements 的情境，並補 `seed/traces/` 讓某一站有足夠的輪數
  - 可觀察完成狀態：`npm run seed:verify` 通過；從 seed 讀出的結果同時包含：一筆進行中任務沒有 log、一筆有 log 但開始時間早於 `place.since`、一筆有 log 且正常、一筆有 log 且站內時間超過該站 `typical` 的 `HIGH_FACTOR` 倍
  - 驗證：沒有可操作的畫面，證據指向測試
  - _Requirements: 4.2, 4.3, 4.4, 4.9_
  - _Boundary: 站內時間讀取_
  - _偏離原計畫：沒有補 `seed/traces/`，實作站原本就有 13 輪以上，有「平常」。改成在 `seed/dispatch-state.json` 多標 121、122 兩筆進行中（原本只有 102、123 兩筆，湊不出四種）。`scripts/seed-verify.test.mjs` 那一條「沒有跑中的任務」的測試跟著把這兩筆也列進派工結果。_

- [x] 2. 五格副標與畫面
- [x] 2.1 副標計算
  - `cells.ts` 的 `computeCells(tasks, now, runs)` 取代 `containers`；進行中依 design 6.2；縮寫換成「多狀態」「例外」；刪 `FROM_CONTAINER`、`FROM_LABEL`；0 筆與沒有異常原因時 `sub` 回空陣列
  - 可觀察完成狀態：`cells.test.ts` 顯示：進行中標題筆數含沒有 log 的；全都沒有 log 時 `sub` 為空且筆數照算；只在有 log 的裡取最久、同時間取編號小的；`started_at` 早於 `place.since` 的不進候選；站內時間剛好等於 `typical × HIGH_FACTOR` 時是警示、少一毫秒不是；某站沒有 `typical` 時不警示；警示只對最久那一筆；`runs` 是 `null` 或 `ok: false` 時 `sub` 為空；原始碼找不到「已執行」「多標」「表外」「跑中」
  - _Requirements: 1.1, 1.2, 1.3, 2.1, 3.1, 3.2, 3.3, 3.5, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.9, 5.3, 7.3_
  - _Boundary: 五格副標與畫面_
- [x] 2.2 讀取與畫面
  - `api.ts` 加 `fetchStandingRuns`；新增 `useStationRuns.ts`、刪 `useRunningContainers.ts` 與它的測試；`StatusRow.tsx` 接上；`styles.css` 加副標空時標題垂直置中、警示樣式
  - 可觀察完成狀態：`standing.test.tsx` 顯示：副標空的格有垂直置中的 class，五格的高度相同；警示副標以「⚠」開頭、是 `<a>`、`href` 指向那一筆的任務頁；讀不到時副標為空；整個首頁只對 `/api/standing/runs` 請求一次、不再對 `/api/tasks/:number/containers` 為了五格而請求；點副標後沒有新的非 GET 請求
  - 驗證站證據：預覽的產線頁錄到一般、全部 0 筆、進行中都沒有 log、只有一筆有 log、最久那筆比平常久，五種畫面
  - _Requirements: 2.2, 2.3, 3.4, 3.5, 4.8, 7.1, 7.3_
  - _Boundary: 五格副標與畫面_

- [ ] 3. 進行中統一與說明
- [ ] 3.1 容器卡「進行中」
  - `src/shared/container-rules.ts` 的 running 顯示「進行中」；`container.test.tsx` 跟著改
  - 可觀察完成狀態：測試顯示 running 的容器卡寫「進行中」；`src` 底下沒有非測試、非 `docs/design/` 的「跑中」；CI 狀態與派工按鈕的字沒有變
  - _Requirements: 5.1, 5.4_
  - _Boundary: 進行中統一與說明_
- [ ] 3.2 `CONTEXT.md`
  - 「跑中」全換成「進行中」；縮寫的條目與「區塊說明 › 狀態」依 R6 改；說明裡的倍數與最少輪數由 `HIGH_FACTOR`、`HIGH_MIN_ROUNDS` 組出，不手寫數字
  - 可觀察完成狀態：測試顯示 `CONTEXT.md` 找不到「跑中」「多標」「表外」；找得到「多狀態」「多PR」「例外」；「狀態」那一段寫明站內時間從這一站這一輪開始算、沒有 log 的算在筆數但不進時間、警示的條件；說明裡的數字等於兩個常數；既有的區塊說明與涵蓋測試仍通過；前端原始碼沒有縮寫的意思說明
  - _Requirements: 1.2, 1.3, 5.2, 6.1, 6.2, 6.3, 6.4_
  - _Boundary: 進行中統一與說明_
