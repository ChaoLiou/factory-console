# 實作任務 — decide-three-groups

順序：1 → 2 → 3 → 4。每一塊合併之後 `npm test` 與型別檢查都是綠的。

- [ ] 1. 初始資料
- [ ] 1.1 預覽讀得到待開工、要你介入、代處理三種待決定
  - `seed/` 補任務：至少一筆帶 `fac-needs-decision`、內文第一行是「先放著，等廠主說開始。」；一筆帶 `fac-needs-decision` 而內文不是（真的要裁決）；一筆帶 `fac-sev-major` 的待開工（驗 R1.4 優先）
  - 現有 seed 已有要你介入與代處理各幾筆（見 `specs/decide-auto-mark/tasks.md` 1.1），不重補
  - 新增待決定任務會讓寫死筆數的測試與 `seed/poll/clear.json` 要跟著改；這些一起改
  - 在 `seed:verify` 加檢查把三種各至少一筆釘住
  - 可觀察完成狀態：`npm run seed:verify` 通過；讀 seed 的待決定清單，三種各至少一筆，而且有一筆待開工同時是 `fac-sev-major`；`npm test` 全綠
  - 驗證：沒有可操作的畫面，證據指向 `seed:verify` 的輸出
  - _Requirements: 1.4, 1.5, 1.6_
  - _Boundary: 初始資料_

- [ ] 2. 判斷與排序
- [ ] 2.1 `isParked` 與三值的 `taskHandling`
  - `src/shared/handling.ts`：`Handling` 加 `parked`；新增 `PARKED_LINE` 常數與 `isParked`；`taskHandling` 先判 `isParked`，成立回 `parked`，其餘照現有
  - 現有的使用處（`cells.ts`、`StatusCard.tsx`、`title.ts`、`gate-notify.ts`、`useGateWatch.ts`、`AutoMark.tsx` 等）只做到編譯與測試維持綠：`parked` 暫時當要介入處理，畫面與通知的完整改法在第 3、4 塊
  - 可觀察完成狀態：測試涵蓋 design 第 9 節 `isParked` 與 `taskHandling` 每一條案例（含：待開工且 `fac-sev-major` 仍是 `parked`、在異常框仍是 `parked`、設定 `null` 時待開工仍是 `parked`、開頭有空行不算、`body` 缺欄位不丟錯、半形逗號不算）；#811 原有的 `handlingOf` 案例不變仍綠
  - _Requirements: 1.1, 1.4, 1.5, 1.6_
  - _Boundary: 判斷與排序_
- [ ] 2.2 `compareWaiting` 三段與 `countByHandling`
  - `compareWaiting` 順位 `owner`、`parked`、`auto`，段內沿用等級、等最久、編號
  - `countByHandling` 回 `{ owner, parked, auto }`，沒有的是 0
  - 輪播、區、手機首頁、決定頁導覽用到的比較函式都是這一個，照現有的接法
  - 可觀察完成狀態：測試——三段順序；段內等級再等待；沒有 `since` 排同級最後；某一段 0 筆時順序直接略過；只有待開工；沒有要介入；128 筆；`countByHandling` 三個欄位都在、合計等於輸入長度；同一份任務丟進輪播、區、手機、決定頁導覽，順序完全相同
  - 可觀察完成狀態：請求預算測試——渲染這四處並跑 3 輪輪詢，新增的 `fetch` 次數為 0，超過就紅
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 5.5_
  - _Boundary: 判斷與排序_

- [ ] 3. 分段與說明
- [ ] 3.1 `HandlingNote` 取代 `AutoMark`
  - `src/web/state/AutoMark.tsx`（檔名可保留）：三種都畫，文字節點；`owner` 寫要廠主做什麼（沿用現有那一句，沒有的補：待補充寫「補充資料」、待裁決寫「裁決」、關卡寫「核准<關卡>」）；`parked` 寫「說開始就會跑，不急」；`auto` 寫「卡在<關卡>，派工會自動過」
  - `flex-shrink: 0`，標題截斷加 Tooltip，說明不截斷
  - 可觀察完成狀態：元件測試——三種各一個案例，文字都在 DOM；一百字的標題下說明文字仍在 DOM 且不被截斷的樣式生效；`owner` 不再是什麼都不畫
  - 驗證站證據：混合、只有待開工、沒有要介入、128 筆四種情況各錄一段，對照 `ui/three-groups.html`
  - _Requirements: 1.7, 1.8, 1.9_
  - _Boundary: 分段與說明_
- [ ] 3.2 待決定那一區、手機首頁、決定頁頭
  - `WaitingList.tsx`、`MobileHome.tsx` 以 `compareWaiting` 排好後分三段，每段有標題與筆數，0 筆仍寫標題與「0 筆」；`Header.tsx` 顯示種類與同一句；區塊說明（`src/web/help/`）待決定那一節改成三段
  - 可觀察完成狀態：元件測試——區與手機各有三個段標題，筆數對；某一段 0 筆時標題與「0 筆」在；決定頁頭有種類與說明；一百字標題下每一筆說明完整
  - 驗證站證據：桌面首頁右欄與手機首頁各錄混合與 128 筆一段，對照 `ui/three-groups.html`
  - _Requirements: 1.2, 1.3, 1.10_
  - _Boundary: 分段與說明_

- [ ] 4. 筆數與通知
- [ ] 4.1 待決定卡與分頁標題三個數字
  - `StatusCard.tsx`、`cells.ts`：上段寫「要你介入 N」「待開工 M」「代處理 K」，順序同 R2；0 仍寫出；三種合計 0 寫「沒有」並整張變淡；輪播「k/N」的 N 是三種合計
  - `title.ts`、`App.tsx`：分頁標題三個數字，名稱與順序同待決定卡
  - 可觀察完成狀態：測試——一種是 0 時仍寫出 0；全 0 時寫「沒有」且整張變淡（與現在相同）；分頁標題三個數字都在；三種都是 0 時標題沒有數字
  - 驗證站證據：待決定卡上段混合與全 0 各錄一段
  - _Requirements: 3.1, 3.2, 3.3, 3.4_
  - _Boundary: 筆數與通知_
- [ ] 4.2 待開工不通知，轉成別種時通知一次
  - `gate-notify.ts`：`PendingGate.auto` 改成 `handling`；待開工不輸出；`useGateWatch.ts`、`GateTip.tsx`、`desktop.ts` 跟著
  - 可觀察完成狀態：測試——待開工不進 `pendingGates`、不發頁內提示、不發桌面通知；之後判成要介入或代處理，下一次讀取通知一次；同 key 之後不重發；代處理的頁內提示與桌面通知文字含「代處理」，要介入的不含；設定讀不到時不標「代處理」；`待補充`、`待裁決` 不標
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 5.1, 5.2, 5.3, 5.4_
  - _Boundary: 筆數與通知_
