# 實作任務 — task-move-flash

三塊，依序做：初始資料與預覽情境 → 換框比對 → 閃的畫面。第一塊先放，第三塊的畫面才錄得到換框。

- [x] 1. 初始資料與預覽情境
- [x] 1.1 新增變化檔 `seed/poll/move-three.json`
  - 格式照 `seed/poll/change.json`：`issues[].number` 加 `labels`（取代標籤）。
  - 從 `seed/issues.json` 挑三筆開著的任務，各換到另一框。三筆換進去的框，換完之後它排在框內順序的前 3 位（`CELLS` 的 `cap` 是 3）；`cap` 是 0 的框（不處理）不選。
  - 三筆裡有一筆，標題在產線圖卡片上超過兩行。
  - 可觀察完成狀態：`seed/poll/move-three.json` 存在且是合法 JSON；套用之後（labels 整個取代，沒列到的不動）有三筆任務的 `place.box` 與套用前不同，三筆都在各自那一框的前 3 位；其中一筆的標題長度超過 80 個字元。
  - _Requirements: 3.1, 3.2_
  - _Boundary: 初始資料與預覽情境_
- [x] 1.2 `seed:verify` 檢查它
  - `scripts/seed-verify.mjs` 的變化檔清單加 `move-three`，現有的存在、合法、編號都在 `issues.json` 那幾條檢查照樣套用。
  - 加兩條檢查：套用後至少三筆任務換框；其中一筆標題長度夠長。數字從 `seed/` 算，不寫死編號。
  - `scripts/seed-verify.test.mjs` 加失敗案例：缺檔、壞 JSON、換框不到三筆、沒有長標題，各一個，訊息指出檔名。
  - 可觀察完成狀態：`npm run seed:verify` 在現有 `seed/` 上成功；把 `move-three.json` 改成只換兩筆，它失敗並印出「seed/poll/move-three.json」與實際換了幾筆；`seed-verify.test.mjs` 的四個新案例都過。
  - _Requirements: 3.1, 3.2_
  - _Boundary: 初始資料與預覽情境_
- [x] 1.3 登記預覽情境
  - `.factory/contract.json` 的 `preview.scenarios` 加一條：`name` 「同時換框三筆」，`how` 「seed 模式，網址加 `?seed-poll-ms=2000&seed-poll-script=change:move-three`」，`from` 「specs/task-move-flash/」。
  - 任務內文寫明「改 `contract.json` 的 `preview.scenarios`」。
  - 可觀察完成狀態：`contract.json` 是合法 JSON，`preview.scenarios` 多一條，三個欄位都有值，`how` 裡的變化檔名與 1.1 的檔名相同。
  - 驗證：沒有可操作的畫面。這一塊只加資料與檢查，證據指向 `seed:verify` 與測試。
  - _Requirements: 3.1, 3.2_
  - _Boundary: 初始資料與預覽情境_

- [x] 2. 換框比對
- [x] 2.1 新增 `src/web/map/moves.ts`
  - 匯出 `positionsOf`、`visibleNumbers`、`diffMoves`、`takeMoves`、`resetLastSeen`，介面照 design 6.1。
  - `lastSeen` 是模組變數，不匯出，不寫進任何瀏覽器儲存。
  - 可觀察完成狀態：`moves.test.ts` 的案例全過，涵蓋：`prev` 是 `null` 時 `moved` 是空的；編號不在 `prev` 時不在 `moved`；框相同不在 `moved`；已關掉或 `place` 是 `null` 的不在 `next`；換框但排在 `cap` 之後或 `cap` 是 0 的不在 `moved`；`tasks` 是空時 `next` 是空 Map、不是 `null`；同一份 `tasks` 連續呼叫 `takeMoves` 兩次，第二次回空陣列；`resetLastSeen` 之後再呼叫一次，回到「第一次」的行為。
  - _Requirements: 1.1, 1.4, 1.5, 2.1, 2.2, 2.3, 2.6, 2.7_
  - _Boundary: 換框比對_
- [x] 2.2 `moves.ts` 沒有碰瀏覽器儲存
  - 可觀察完成狀態：`moves.ts` 的原始碼不含 `localStorage`、`sessionStorage`、`document.cookie`、`location`；測試用字串比對確認。
  - _Requirements: 2.4, 2.5_
  - _Boundary: 換框比對_
  - 驗證：沒有可操作的畫面。這一塊還沒接上畫面，證據指向測試。

- [ ] 3. 閃的畫面
- [ ] 3.1 hook 與接線
  - 新增 `src/web/map/useMoveFlash.ts`，照 design 6.2。`PipelineMap` 呼叫它，把集合傳給 `BoxView`，再傳 `flash` 給 `MapCard`；`MapCard` 為真時多 class `flash` 與 `data-flash=""`。
  - 可觀察完成狀態：`Home.test.tsx` 的案例全過：第一次掛上沒有任何卡片帶 `data-flash`；換 `tasks`（一筆換框）後那一張帶、別張不帶；同次三筆換框，三張各自帶；用 fake timers 前進 1800 毫秒後全部不帶；換框的卡落在「＋N 筆」之後時沒有任何卡片帶；卸載再掛上、期間換框的那一筆帶；`now` 變而 `tasks` 同一份時不重閃；測試過程中 `localStorage.setItem`、`sessionStorage.setItem`、`document.cookie` 的寫入次數是 0；元件過程中 `fetch` 的呼叫次數沒有增加。
  - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.7, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_
  - _Boundary: 閃的畫面_
- [ ] 3.2 樣式與減少動態
  - `styles.css` 加 `.map-card.flash`：動畫 0.6 秒、重複 3 次，只動底色與外圈。動畫時間與 hook 的 1800 毫秒來自同一個常數來源。淺色與深色主題都有值。
  - 加 `@media (prefers-reduced-motion: reduce)`：不播動畫，靜態外圈。
  - 可觀察完成狀態：樣式測試確認 `.map-card.flash` 的宣告裡不含 `transform`、`margin`、`padding`、`width`、`height`、`border-width`；`prefers-reduced-motion` 區塊存在，且 `.map-card.flash` 在裡面的 `animation` 是 `none`；動畫的次數乘每次的秒數等於 hook 用的 1800 毫秒。
  - _Requirements: 1.2, 1.3, 1.6_
  - _Boundary: 閃的畫面_
- 驗證站證據：預覽用 `?seed-poll-ms=2000&seed-poll-script=change:move-three` 錄三張卡同時閃、閃完回原樣、其他卡片沒有被擠動；錄一段減少動態下的靜態外圈；錄去別頁停留超過重讀間隔再回來時換框的卡閃。
  - _Requirements: 1.1, 1.3, 1.4, 1.6, 2.2_
  - _Boundary: 閃的畫面_
