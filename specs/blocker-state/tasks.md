# 實作任務 — blocker-state

來源任務：#741。requirements 與 design 已核准（預先核准）。

四個 Boundary，各自一筆子任務。順序：1 先，2 在 1 之後，3、4 在 1、2 之後（互不依賴）。

**每一塊共通的完成狀態**（Requirement 6，不另開一塊）：合併前 `npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 都通過；不新增 API 路由與按鈕；不新增請求、不讀檔；不寫 GitHub 的關係與標籤。_Requirements: 6.1 至 6.6_

沒有二進位檔、沒有改 `.factory/` 與 `fac-*`、沒有改工廠自己的零件、沒有改 `contract.json`。有畫面的兩塊（3、4）的真瀏覽器完成狀態寫成驗證站證據。

- [x] 1. 擋住者的狀態
- [x] 1.1 `blockerState` 與 `Blocker` 的新欄位
  - `src/shared/waiting-on.ts`：把現有判斷搬成不遞迴的 `classify`；`Blocker` 加 `state`、`waitingFor`；匯出 `blockerState` 與 `BlockerState`
  - `src/web/state/StateIcon.tsx`：匯出 `stateText`
  - `src/web/map/cardState.ts`：改用共用對照，行為不變
  - `src/shared/waiting-on.test.ts` 與既有測試補新欄位
  - 可觀察完成狀態：`waiting-on.test.ts` 對 design 6.1 判斷表的七列各有一個測試；A 擋 B、B 擋 A 的成環不無限遞迴；擋住者的關係還沒讀到、讀取失敗、沒有憑證時 `state` 是 `unlinked` 且 `waitingFor` 是空陣列；`waitingFor` 由小到大；既有 `waitingOn` 的測試與 `waiting-on.dispatch.test.ts` 不改仍通過；`cardState` 的既有測試不改仍通過；`npm test` 與 `npm run build` 通過
  - 驗證：沒有可操作的畫面，證據指向測試
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 5.1, 5.2, 5.3_
  - _Boundary: 擋住者的狀態_

- [x] 2. 預覽初始資料
- [x] 2.1 補上各種擋住者的情況
  - 先讀 `seed/issues.json` 現有涵蓋哪幾種；已涵蓋的不重複新增
  - 補齊：擋住者是進行中、待決定、待派工、自己也在等的任務各一筆；擋住者不在清單；擋住者的關係讀不到；一筆任務有多個擋住者多到卡片出現「＋N」；標題很長含沒有空格的長字串
  - 全部合成，不從真實任務複製
  - 可觀察完成狀態：`CONSOLE_SOURCE=seed` 時，對 seed 算出的 `waitingOn` 在測試裡看得到五種 `Blocker.state` 各至少一筆，且有一張卡的擋住者多於 3 個；`npm run seed:verify` 通過；既有依賴 seed 的測試不因新增的資料而紅（有紅的就在同一塊調整測試的期望並說明）
  - 驗證：沒有可操作的畫面，證據指向測試
  - _偏離原計畫：「擋住者的關係讀不到」沒有新增 `relations_fail`。`seed/` 已有一筆（#167，在審查關卡），而既有的 `seed.test.ts` 與 `seed-verify` 規定它恰好一筆、只能在關卡上，新增要放寬這兩條。這一種的 `unlinked` 由 #305（擋住者 #9101 不在清單）涵蓋。已涵蓋的也沒重複新增：待派工（#321 起）、待決定（#109 擋 #214、#215）、很多個擋住者（#304）、很長標題（#312）。新增 #331（擋住者進行中，#121）與 #332（擋住者自己也在等，#301），測試在 `src/server/seed-blocker-state.test.ts`。_
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_
  - _Boundary: 預覽初始資料_

- [x] 3. 產線圖卡片
- [x] 3.1 `Waiting` 每個 #N 前放狀態圖示
  - `src/web/map/MapCard.tsx`：每個擋住者在連結前放 `StateIcon compact`；「＋N」的 title 列出每一筆 `#N 狀態字`
  - `src/web/styles.css`：圖示與編號同一行，換行或收成「＋N」，不撐開框
  - `src/web/map/MapCard.test.tsx` 補測試
  - 可觀察完成狀態：測試渲染一張有三個擋住者的卡，每個 #N 前面有一個 `role="img"` 的圖示，`aria-label` 與 `title` 是該狀態字；渲染四個以上擋住者時，「＋N」的 title 逐筆列出編號與狀態字；#N 的連結仍指向 `#/task/<編號>`；渲染這張卡時 `fetch` 呼叫 0 次；卡片的行數（`mc-head`、標題、`mc-block`）與修改前相同；擋住者是 `unlinked` 時圖示的 `aria-label` 是「關聯未知」
  - 驗證站證據：預覽裡錄到產線圖卡片上五種狀態的圖示、停上去出現字、很多擋住者的「＋N」、很長標題不撐開框；最窄的框與亮暗兩種色彩模式各一張
  - _Requirements: 1.7, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 6.7, 6.8_
  - _Boundary: 產線圖卡片_

- [x] 4. 詳細頁
- [x] 4.1 「目前」每個擋住者圖示加字，與「也在等」
  - `src/web/detail/BlockedNow.tsx`：每個擋住者一行 `StateIcon`（圖示加字）、編號連結、所在的框、「主任務掛的」；`holding` 的底下多一行「也在等」加編號連結
  - 可觀察完成狀態：測試渲染下列情況並檢查輸出：待派工的擋住者有「待派工」字；`holding` 的擋住者有「也在等」且每個編號是連結；`unlinked` 的擋住者寫「關聯未知」仍列編號；「主任務掛的」仍在；輸出裡沒有 `<button`；擋住者的擋住者只出現編號，沒有再往下一層
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_
  - _Boundary: 詳細頁_
- [x] 4.2 「相關」的「在等」寫狀態，`LineView` 共用
  - `src/web/relations/Blocked.tsx`：多收 `relations?: RelationsState`，每個 #N 用 `blockerState` 畫 `StateIcon` 與「也在等」
  - `src/web/detail/DetailPage.tsx`、`src/web/line/LineView.tsx`：把 `relations` 傳進去
  - 可觀察完成狀態：`Blocked.test.tsx` 沒給 `relations` 時每個 #N 寫「關聯未知」；給了時狀態字與 `BlockedNow` 對同一筆 #N 相同；`holding` 的 #N 旁寫「也在等」；擋住者全部已關掉或不在清單時輸出是空字串（既有測試不改仍通過）；`DetailPage` 與 `LineView` 的渲染測試各有一個斷言看得到狀態字
  - 驗證站證據：預覽詳細頁錄到「目前」與「相關」兩處，同一筆 #N 的狀態一致；有「也在等」、有「關聯未知」、擋住者很多、標題很長各一張；亮暗兩種色彩模式
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 6.4, 6.7, 6.8_
  - _Boundary: 詳細頁_
