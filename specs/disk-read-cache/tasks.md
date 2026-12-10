# 實作任務 — disk-read-cache

四塊依序：A → B，C 不依賴 A、B，D 依賴 C。每一塊合併之後 `npm test`、`npm run build`、`npm run check:fs-reads` 都要過。

- [x] 1. A 磁碟存放
- [x] 1.1 寫磁碟存放模組
  - 新增 `src/server/source/disk-store.ts` 與 `disk-store.test.ts`。`createDiskStore({ file, repo })` 回 `load`、`save`
  - 檔案內容、原子寫入（暫存檔加 `rename`）、目錄 `0700`、檔案 `0600`，照 design 第 6 節 A
  - 只用非同步的 `readFile`、`writeFile`、`rename`，不用 `readFileSync`、`readdirSync`（`check:fs-reads` 會擋）
  - 再加一支組路徑的函式：給 home、owner、repo，回 `<home>/.local/share/factory-console/cache/<owner>__<repo>.json`
  - 可觀察完成狀態：測試證明 `load` 在檔案不存在、不是 JSON、`version` 不是 1、`repo` 不符、欄位型別不對、`at` 是未來時都回 `undefined` 而不丟例外，且那個壞檔沒有被刪
  - 可觀察完成狀態：測試證明 `save` 之後 `load` 回同樣的內容；寫完的檔案內容不含 `Authorization`、`etag`、假權杖字串；兩個 repo 的路徑不同
  - 可觀察完成狀態：空的 `tasks`、`pulls`、`blobs` 存了讀回來還是空的，不是 `undefined`
  - 這一塊沒有畫面。驗證：沒有可操作的畫面，證據指向測試
  - _偏離原計畫：design 寫 `DiskSnapshot` 放 `types.ts`（B 塊），這一塊的任務只列新增兩個檔案，所以型別先 export 在 `disk-store.ts`，B 塊再決定要不要搬。design 寫 `at` 是未來「當成讀不到那一筆」，這裡照本任務的完成狀態：整份 `load` 回 `undefined`。`createDiskStore` 多一個選填的 `now`（預設 `Date.now`），只為了測試能固定時間_
  - _Requirements: 1.2, 1.6, 1.7, 1.8, 2.1, 2.4, 3.2_
  - _Boundary: A 磁碟存放_

- [x] 2. B 接進分類快取層
- [x] 2.1 分類快取層啟動讀回、成功後排寫
  - `src/server/source/types.ts` 加 `DiskStore` 與 `DiskSnapshot`
  - `createCachedSource` 加選填的第三個參數 `store`。啟動 `load`，填進四張表；每個公開方法先等 `ready`
  - 每一次成功寫進表就標 dirty 並排一次 2 秒的延遲寫；讀失敗不標；寫失敗吞掉、不寫日誌、下一次成功讀取再試
  - 丟掉（變開著、`refreshTask`、PR `updated_at` 變了）也標 dirty
  - 不給 `store` 時行為與現在一樣
  - 可觀察完成狀態：測試用同一個暫存目錄建兩次，第二次對假 `inner` 的 `getTimeline`、`getRelations`、PR 細節、規格檔內容的呼叫次數總和是 0（300 筆關掉的任務與 280 個關掉的 PR）
  - 可觀察完成狀態：測試第一輪讀到一半 `inner` 丟錯、重試一輪，兩輪加起來每一筆任務的 `getTimeline` 最多被呼叫 1 次
  - 可觀察完成狀態：測試證明 `inner` 丟錯的那一筆不在寫出的檔案裡；某筆在 `listTasks` 變開著之後，檔案裡那一筆被拿掉
  - 可觀察完成狀態：測試證明目錄唯讀時，載入照樣成功；快取檔損壞時，行為與沒有檔案時相同
  - 可觀察完成狀態：磁碟讀回的那一筆，`cachedAt` 回當初存的時間（一小時前），不是現在
  - 可觀察完成狀態：同一份假資料，有快取檔與沒有快取檔，組出來的結果相同
  - 這一塊沒有畫面。驗證：沒有可操作的畫面，證據指向測試
  - _偏離原計畫：`DiskStore` 多一個唯讀的 `repo` 欄位（快取層組快照要寫 `repo`，`createCachedSource` 的參數沒有它）。`DiskSnapshot`、`DiskStore` 從 `disk-store.ts` 搬到 `types.ts`，`disk-store.ts` 轉出同名型別。一筆任務要時間線與關係兩樣都讀成功才寫進檔案（檔案格式一筆任務一個 `at`）。磁碟存放的測試用記憶體假存放，不經真的檔案；目錄唯讀以「`save` 丟錯」代替_
  - _Requirements: 1.1, 1.3, 1.4, 1.5, 1.7, 2.1, 2.2, 2.3, 2.4, 3.1_
  - _Boundary: B 接進分類快取層_

- [x] 2.2 `main.ts` 接線
  - `buildReader` 加選填的 `store`；`main` 在 github 模式用 A 的路徑函式與 `homedir()` 建 `createDiskStore` 後傳進去
  - seed 模式不建存放
  - 可觀察完成狀態：`main.test.ts` 證明 seed 模式的 `buildReader` 不建存放、檔案系統沒有任何新檔案；github 模式的路徑落在 `~/.local/share/factory-console/cache/` 底下，不在 release 目錄
  - 這一塊沒有畫面。驗證：沒有可操作的畫面，證據指向測試
  - _Requirements: 1.2, 2.5_
  - _Boundary: B 接進分類快取層_

- [x] 3. C 額度追蹤與路由
- [x] 3.1 額度記錄
  - 新增 `src/server/source/quota.ts` 與測試：`createQuotaTracker`、`createQuotaOctokit`。包在 Octokit 外面、請求層裡面
  - `src/shared/model.ts` 加 `Quota`、`QuotaResponse`
  - 成功回應讀 `res.headers`，丟出來的錯誤讀 `error.response.headers`；只認 `x-ratelimit-remaining` 與 `x-ratelimit-reset`
  - 可觀察完成狀態：測試 `remaining` 為 499 回 `state: "low"`、為 0 回 `"out"`、為 500 回 `null`
  - 可觀察完成狀態：測試 `reset_at` 是標頭的秒數轉成的 ISO 字串，改變控制台的時鐘它不變
  - 可觀察完成狀態：測試缺 `remaining` 或缺 `reset` 或沒有標頭時，不更新（先前是 `null` 就還是 `null`）
  - 可觀察完成狀態：測試沒有 `remaining: 0` 的 403 不記成 `out`
  - 可觀察完成狀態：測試 `out` 之後，時鐘走過 `reset_at`，`current()` 回 `null`；下一次成功回應 `remaining` 夠，回 `null`
  - 可觀察完成狀態：測試 304 的錯誤也被記下標頭，而且錯誤原樣丟出
  - 這一塊沒有畫面。驗證：沒有可操作的畫面，證據指向測試
  - _Requirements: 4.1, 4.2, 4.4, 4.5, 4.6, 4.7, 4.8_
  - _Boundary: C 額度追蹤與路由_

- [x] 3.2 `/api/quota` 路由、接線與預覽情境
  - 新增 `src/server/routes/quota.ts` 與測試；`app.ts` 註冊；`main.ts` 把額度記錄包進 octokit（在請求層裡面）並把記錄交給路由
  - seed 模式讀 `?seed-quota=low` 或 `?seed-quota=out`，回固定的假額度，`reset_at` 是現在加 38 分鐘；github 模式不讀這個參數
  - 改 `.factory/contract.json` 的 `preview.scenarios`，登記 `?seed-quota=low`、`?seed-quota=out`，`from` 寫 `specs/disk-read-cache/`
  - 可觀察完成狀態：測試對路由打 100 次，假 octokit 的請求次數是 0
  - 可觀察完成狀態：測試 github 模式帶 `?seed-quota=out` 仍回記錄的真實值；seed 模式帶它回假額度；seed 模式不帶回 `{ quota: null }`
  - 可觀察完成狀態：`contract.json` 的 `preview.scenarios` 含兩條新情境，內容與測試認的值一致
  - 這一塊沒有畫面。驗證：沒有可操作的畫面，證據指向測試
  - _Requirements: 4.1, 4.2, 4.5, 4.6, 4.7_
  - _Boundary: C 額度追蹤與路由_

- [x] 4. D 前端額度提示
- [x] 4.1 載入畫面額度用完的標題
  - 載入失敗時向 `/api/quota` 問一次。`out`：標題換成「GitHub 額度用完」，寫恢復的絕對時間；其他：照舊顯示「讀取失敗」與原文
  - 網址的 `seed-quota` 傳給 `/api/quota`，做法照 `useLoad.ts` 傳 `seed-fail` 的那一套
  - 可觀察完成狀態：元件測試證明 `out` 時標題是「GitHub 額度用完」且有 `HH:MM` 的恢復時間、不出現「正在讀取工廠」；`null` 時標題是「讀取失敗」且原文照舊
  - 驗證站證據：預覽網址加 `?seed-quota=out`，錄到載入畫面失敗時的「GitHub 額度用完」標題與恢復時間
  - _Requirements: 4.2, 4.8_
  - _Boundary: D 前端額度提示_

- [x] 4.2 首頁頂端橫幅
  - 新增 `src/web/quota/` 的 hook 與橫幅元件，跟著首頁既有的 30 秒重讀一起讀 `/api/quota`；放在首頁頂端，不蓋看板
  - `low`：橘色「額度不多」，寫剩幾次與重置時間。`out`：紅色「額度用完」，寫恢復時間與資料讀到的時間，畫面上既有的資料保留。`null`：什麼都不渲染，不佔位
  - 可觀察完成狀態：元件測試三種狀態各一條：`low` 有剩幾次與重置時間、`out` 有恢復時間且任務資料仍在、`null` 渲染結果為空
  - 可觀察完成狀態：測試證明從 `out` 變 `null` 的下一次重讀，橫幅消失
  - 可觀察完成狀態：測試證明恢復時間是絕對時間（`HH:MM`），沒有「還剩 N 分鐘」
  - 驗證站證據：預覽網址分別加 `?seed-quota=low`、`?seed-quota=out`，錄到首頁頂端的橫幅；不加時沒有橫幅
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
  - _Boundary: D 前端額度提示_
