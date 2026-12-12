# 實作任務 — relations-retry-credential

- [x] 1. 預覽情境與啟動時間
- [x] 1.1 `Console` 加 `started_at`
  - `src/shared/model.ts` 的 `Console` 加 `started_at: string`；`src/server/main.ts` 啟動時記一次，經 `createApp` 的 `startedAt` 進 `consoleInfo`；seed 模式用 seed 的固定時間。所有造 `Console` 的測試資料與 seed 一起補
  - 可觀察完成狀態：`GET /api/console` 的回應有 `started_at`，是 ISO 字串；seed 模式連打兩次值相同；`npm test` 與型別檢查全綠
  - _Requirements: 5.6_
  - _Boundary: 預覽情境與啟動時間_
- [x] 1.2 讀取失敗的預覽開關
  - `SEED_FAIL_KEYS` 與 `SEED_FAIL_VALUES` 加 `relations`、`relations-once`；seed 模式下 `/api/load` 的 relations 事件走真的讀失敗那條路；`/api/relations` 在 `seed-fail=relations` 時回 502；`loadRelations` 重試時只有值是 `relations` 才帶開關。github 模式不看開關
  - `.factory/contract.json` 的 `preview.scenarios` 加「關聯讀取失敗而有憑證」「關聯讀取失敗，重試一次就好」兩筆，「整份關係沒有憑證」的 how 補一句首頁最上面的標示
  - 可觀察完成狀態：seed 模式 `?seed-fail=relations` 時頁面的 `RelationsState` 是 `failed` 而 `/api/relations` 是 502；`?seed-fail=relations-once` 時第一次失敗、第二次回 `ok`；github 模式帶同一個參數時回應與沒帶完全相同；`contract.json` 讀得進來並含那兩筆
  - _偏離原計畫：規格寫「`/api/load` 的 relations 事件走真的讀失敗那條路」，code 裡那條路原本只有 `broken`。改成 server 送 `fail` key `relations`，前端 `reduceLoad` 的 `fail` 在 relations 還是 loading 時把它設成 `failed`。_
  - _Requirements: 6.2, 6.3_
  - _Boundary: 預覽情境與啟動時間_

- [x] 2. 卡片字與名詞表
- [x] 2.1 `unknownNote` 與名詞表改字
  - `src/web/map/classify.ts` 的 `unknownNote`：pending 回「關聯讀取中」，其餘一律回「關聯讀取失敗」，不再看有沒有憑證
  - `CONTEXT.md` 卡片上的字那幾句換成同一組字；狀態五格、框標題、圖例、計數的詞不動
  - 可觀察完成狀態：`unknownNote` 的測試涵蓋 pending、unknown 有憑證、unknown 沒有憑證三種，各是預期的字；整個 `src/web` 與 `CONTEXT.md` 在卡片的描述裡找不到「關係還沒讀」「關聯未知・沒有憑證」；`waiting-on` 既有測試沒改動而且全綠
  - _Requirements: 1.1, 1.2, 2.1, 2.2, 2.3, 2.4, 2.5, 6.1_
  - _Boundary: 卡片字與名詞表_

- [x] 3. 重試按鈕
- [x] 3.1 重讀入口與提示列元件
  - `useRelationsFollowPoll` 回傳 `{ state, retry }`，`retry` 是 `RelationsRetry`（`failed`、`retrying`、`retry()`）；新增 `RelationsRetryContext.ts` 與 `RetryBar.tsx`；`App.tsx` 放 provider，並改用新的回傳
  - 可觀察完成狀態：測試：failed 且有憑證時 `RetryBar` 有一顆按鈕；`no-credential`、`ok`、沒有 context 時不畫；按下去 `/api/relations` 多一次請求，進行中按鈕停用且寫「重讀中」，連按兩次只有一次請求；成功後提示列與卡片的失敗字都消失；再失敗時提示列留著；測試裡數請求，畫面開著一段時間 `/api/relations` 次數不增加
  - _偏離原計畫：規格把 `RetryBar.tsx` 放在 `src/web/relations/`，但 `Home.test.tsx` 的「新檔案沒有 <button>」掃那個目錄的原始碼（不分大小寫，連 `<Button` 也中）。不放寬檢查，改放 `src/web/retry/RetryBar.tsx`；`RelationsRetryContext.ts` 仍在 `relations/`，測試仍在 `relations/RetryBar.test.tsx`。_
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.9_
  - _Boundary: 重試按鈕_
- [x] 3.2 放進每一頁
  - `Home`（`PipelineMap` 上方）、`History`、`MobileLine`、`MobileDone`、`MobileSpec` 放 `RetryBar`；樣式 `.retry-bar` 沿用 `.load-gap` 的外形
  - 可觀察完成狀態：測試：這五個頁面在 failed 且有憑證時各有一顆 `RetryBar`，不在任何 `a` 底下；`ok` 時一顆都沒有
  - 驗證站證據：預覽 `?seed-fail=relations-once` 開首頁，錄到提示列出現、按重試、卡片字換掉、提示列消失；`?seed-fail=relations` 錄到按了仍是失敗；手機寬度與歷史頁各截一張
  - _偏離原計畫：`MobileDone` 畫的就是 `History`，`RetryBar` 已在 `History` 裡；`MobileDone` 自己不再放一顆，不然同一頁兩顆。_
  - _Requirements: 3.1, 3.7, 3.8_
  - _Boundary: 重試按鈕_

- [ ] 4. 沒有憑證標示與複製
- [ ] 4.1 複製的話
  - 新增 `src/web/credential/credentialPrompt.ts`：輸入 `{ repo, source, version, startedAt }`，輸出一段話含 repo、資料來源、版本與 commit、啟動時間、憑證從哪裡拿、修好要重啟
  - 可觀察完成狀態：測試：輸出含這六項；版本是 null 時那一項寫「版本未知」其餘照常；輸入型別沒有任何憑證欄位，測試用一個假 token 字串確認它不出現在輸出
  - _Requirements: 5.2, 5.3, 5.4_
  - _Boundary: 沒有憑證標示與複製_
- [ ] 4.2 首頁頂端標示
  - 新增 `CredentialBanner.tsx`，`Home` 在 `QuotaBanner` 之前放它；`Home` 多收 `info` 與 `version`，`App.tsx` 傳進去；樣式 `.cred-banner`。標示寫「沒有憑證，大部分資料讀不到。先處理這個」、憑證從哪裡拿、修好後要重啟；不收起；複製按鈕寫「複製給 agent」，成功短暫寫「已複製」，剪貼簿拒絕時寫「複製失敗」並顯示那段話的文字區
  - 可觀察完成狀態：測試：github 且沒憑證時標示在 DOM 且排在 `QuotaBanner` 之前；有憑證時不在；seed 且 relations 是 `no-credential` 時在，seed 而 `ok` 時不在；全文一打開就在 DOM；剪貼簿成功與拒絕兩條各有測試；標示內容不含 token
  - 驗證站證據：預覽 `?seed-fail=relations-no-credential` 開首頁，錄到標示在最上面、卡片寫「關聯讀取失敗」且沒有重試按鈕、按複製後按鈕變「已複製」；剪貼簿內容截一張
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 5.1, 5.5_
  - _Boundary: 沒有憑證標示與複製_

## 跟別的規格重疊

| 規格 | 加的是同一個東西嗎 | 怎麼辦 |
|---|---|---|
| #1018 showcase-snapshot | 不是，只是改同一個檔案 `src/web/App.tsx` | 不用等 |
