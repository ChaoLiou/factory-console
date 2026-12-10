# 實作任務 — code-level-guards

四塊。1、2、3 互不依賴，4 要等 3。每一塊都沒有畫面，驗證站證據指向測試。

- [x] 1. 時間型別
- [x] 1.1 新增 `PollStamp`、`ClockTick` 與兩個包裝函式
  - 新增 `src/web/poll/stamps.ts`：兩個品牌字串型別（各自的 `unique symbol`）、`asPollStamp`、`asClockTick`
  - 可觀察完成狀態：`PollStamp` 與 `ClockTick` 互相不能指派，兩者都能指派給 `string`，普通 `string` 不能指派給任何一個；`tsc --noEmit` 通過
  - _Requirements: 1.1_
  - _Boundary: 時間型別_
- [x] 1.2 `usePoll`、`useClock` 各回一種，重讀的 hook 收窄
  - `usePoll` 的 `lastOk` 在 `body.now` 與 `info.now` 兩處包成 `PollStamp`；`useClock` 回 `ClockTick`（讀不出來的空字串也包）
  - `useStationRuns` 的 `pollAt` 改成 `PollStamp | null`；`App.tsx`、`Home.tsx`、`standing/StatusRow.tsx` 的 `pollAt` 型別跟著改
  - 既有測試傳字串給 `pollAt` 的，改用 `asPollStamp`，不改斷言
  - 實作時 grep 一次有沒有別的 hook 把時間放進 `useEffect` 依賴並發請求；有的話一樣收窄，並寫進 `_偏離原計畫_`
  - 可觀察完成狀態：把 `useClock` 的值傳給 `useStationRuns` 會讓 `tsc --noEmit` 失敗；`AgeBadge`、`computeCells` 的 `now: string` 沒有改動而 `tsc` 通過；既有測試全過
  - _Requirements: 1.2, 1.3, 1.4, 1.6_
  - _Boundary: 時間型別_
- [x] 1.3 型別測試
  - 新增 `src/web/poll/stamps.test.ts`：`useStationRuns` 收 `ClockTick` 的呼叫、`PollStamp` 指派給 `ClockTick` 的那一行，前面各加 `// @ts-expect-error`；呼叫包在永遠不執行的函式裡
  - 可觀察完成狀態：測試檔通過；暫時把 `useStationRuns` 的參數改回 `string | null`，`tsc --noEmit` 因「未使用的 `@ts-expect-error`」而失敗
  - _Requirements: 1.5_
  - _Boundary: 時間型別_
- 驗證：沒有可操作的畫面，證據指向測試。

- [ ] 2. 請求預算測試
- [ ] 2.1 首頁 60 秒計次與預算判斷
  - 新增 `src/web/home-request-budget.test.tsx`：jsdom，`vi.useFakeTimers`（`toFake` 含 `setTimeout`、`setInterval`、`performance`），掛 `App`（`seed` 模式），一秒一步推進 60 秒，每步包 `act`
  - 假 `fetch` 以去掉查詢字串與 hash 的路徑計次；沒預備回應的路徑回 404 並照樣計次
  - 純函式 `overBudget(counts)` 回 `{ path, count, budget }[]`，`budget = /api/poll 次數 + 1`，`/api/poll` 自己也套
  - 失敗訊息列出每個超標的路徑、次數、預算
  - 可觀察完成狀態：測試在 `npm test` 內通過且不連網路；把某支路徑的預算人為壓低一格，失敗訊息含該路徑與實際次數；首頁正常就有某支超標時，停下來回報，不放寬預算
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_
  - _Boundary: 請求預算測試_
- [ ] 2.2 故意違規的對照
  - 同一檔加一個測試元件，`useEffect` 以每秒變的時間值當依賴去 `fetch("/api/probe")`，掛同一個假環境跑同樣 60 秒
  - 可觀察完成狀態：`overBudget` 回的清單含 `/api/probe`，且測試斷言了這一點
  - _Requirements: 2.6_
  - _Boundary: 請求預算測試_
- 驗證：沒有可操作的畫面，證據指向測試。

- [x] 3. 快取讀取模組
- [x] 3.1 新增 `fs-cache`
  - 新增 `src/server/local/fs-cache.ts`：`readTextCached`、`readBytesCached`、`readJsonCached`（回 `DeepReadonly<T>`）、`listDirCached`、`clearFsCache`
  - 檔案簽名用 `statSync(path, { bigint: true })` 的大小、`mtimeNs`、`ctimeNs`、`ino`；目錄簽名是依序串起的檔名、大小、`mtimeNs`，簽名不變回同一個物件
  - 錯誤原樣丟出且不快取；`readJsonCached` 解析失敗丟 `SyntaxError`；總量上限 128 MB 寫成模組內常數，超過丟最久沒讀的；單一檔案大於上限不放進快取；模組不寫任何檔案
  - 可觀察完成狀態：`fs-cache.test.ts` 通過，涵蓋：讀兩次第二次不碰底層、改內容或大小後內容變、目錄加檔或改檔大小簽名變而沒變回同一個物件、不存在的路徑丟 `ENOENT` 且檔案之後出現下一次讀得到、讀完目錄內容與修改時間不變、調小上限後最舊的被丟且再讀會重讀
  _偏離原計畫：`listDirCached` 多收選用的 `{ suffix }`，回的 `names` 與 `signature` 只含那種檔，因為 `typical-cache` 既有測試要求非 .json 的檔不影響簽名；回的 `names` 是 `readonly string[]` 且已排序。總量上限另以 `createFsCache({ limitBytes, fs })` 工廠讓測試調小與注入底層，模組級的五個函式用預設的那一個。_
  - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_
  - _Boundary: 快取讀取模組_
- [x] 3.2 既有 13 處改走快取
  - 照 design 6.3 替換表：`config.ts`、`dispatch/run.ts`、`docker/seed.ts`、`local/dispatch-outcome.ts`、`local/dispatch-state.ts`、`local/now.ts`、`local/runs.ts`、`local/traces.ts`、`local/typical-cache.ts`、`monitor-log/summarize.ts`、`monitor-log/writer.ts`、`poll/overlay.ts`、`source/seed.ts`；`typical-cache.ts` 改用 `listDirCached` 的簽名，不重寫一份
  - 呼叫端原本會改解析結果的，先複製再改
  - 可觀察完成狀態：`src/server/` 除了 `fs-cache.ts` 與測試檔之外 grep 不到 `readdirSync`、`readFileSync`；既有路由與 seed 測試不改斷言全過；`monitor-log/writer.ts` 有「寫完再讀」得到新內容的測試
  _偏離原計畫：`config.ts` 與 `source/seed.ts` 的 JSON 讀取在 `readJsonCached` 之後再 `structuredClone`，因為呼叫端拿到的物件（例如 `labels`）是否會被改沒有逐一確認，複製才能讓回應內容與改之前保證相同；省的是讀檔與解析。其他處只讀、不改，直接用唯讀的結果。_
  - _Requirements: 3.1, 3.8_
  - _Boundary: 快取讀取模組_
- 驗證：沒有可操作的畫面，證據指向測試。

- [ ] 4. 靜態檢查（要等第 3 塊）
- [ ] 4.1 檢查腳本與測試
  - 新增 `scripts/check-fs-reads.mjs`：不帶依賴，只 `import` `node:` 內建模組；逐字元掃 `src/server/` 底下 `.ts`、`.tsx`，跳過註解與字串（內容恰好是那兩個名字的字串除外），不掃 `.test.ts`、`.test.tsx` 與 `src/server/local/fs-cache.ts`
  - 匯出 `scanSource(text)`、`scanDir(dir)`；只有被當成 CLI 執行時才跑，寫法同 `check-secrets.mjs`
  - 命中一行一個：`檔案:行號：直接呼叫 readFileSync，請走 fs-cache`，結束碼 1；沒命中印一行，結束碼 0
  - 新增 `scripts/check-fs-reads.test.mjs`，涵蓋 design 6.4 那張表八種輸入，含掃真正的 `src/server/` 沒有命中，以及斷言腳本的 `import` 只有 `node:` 內建模組
  - 可觀察完成狀態：`npm test` 內該測試檔通過；臨時目錄放違規檔時輸出含檔名與行號
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.6_
  - _Boundary: 靜態檢查_
- [ ] 4.2 進 CI 與文件
  - `package.json` 加 `check:fs-reads`（`node scripts/check-fs-reads.mjs src/server`），不加依賴；`.factory/checks.json` 的 `ci` 加一筆，`command` 為 `npm run check:fs-reads`，`red_blocks_merge: true`，`blocks` 寫「`src/server/` 直接讀檔，繞過快取」，`why` 寫「廠主：根本不需要 e2e 測試才知道」；`docs/tech-spec.md` 指令表與目錄結構各加一行
  - 可觀察完成狀態：`npm run check:fs-reads` 在乾淨的 `src/server/` 結束碼 0；測試讀 `.factory/checks.json` 斷言有一筆 command 含 `check:fs-reads` 且 `red_blocks_merge` 為 `true`；`package-lock.json` 沒有 diff
  - _Requirements: 4.5, 4.6_
  - _Boundary: 靜態檢查_
- 驗證：沒有可操作的畫面，證據指向測試。
