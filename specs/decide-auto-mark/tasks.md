# 實作任務 — decide-auto-mark

- [ ] 1. 初始資料
- [ ] 1.1 預覽讀得到代處理與要介入兩種待決定
  - `seed/` 補任務：至少一筆在自動那一格的（代處理）、一筆在停的那一格的、一筆帶 `fac-needs-info`（一定停）、一筆 `fac-sev-major`
  - 預覽讀到的設定要有一格是 `auto`、一格是 `stop`；沒有就在 seed 補
  - 至少一筆規格的 `spec.json` 帶 `hold`
  - 可觀察完成狀態：`npm run seed:verify` 通過；讀 seed 的待決定清單，兩種處理方式都至少有一筆，且「要介入」不只一種原因
  - 驗證：沒有可操作的畫面，證據指向 `seed:verify` 的輸出
  - _Requirements: 1.4, 1.5, 1.6_
  - _Boundary: 初始資料_

- [ ] 2. 判斷與排序
- [ ] 2.1 `WaitingItem` 帶 `cell` 與 `hold`
  - `src/shared/model.ts` 加兩個選填欄位
  - `src/server/line/waiting.ts` 填：`spec-gate` 填 `cell` 為它的 `gate`，`spec.json` 有非空 `hold` 時填 `hold: true`；`fac-evidence` 填 `cell: "verify"`
  - 可觀察完成狀態：測試餵帶 `hold` 的 `spec.json`，該項目 `hold` 為 `true`；沒有 `hold` 的沒有這個欄位；`fac-evidence` 的項目 `cell` 是 `verify`
  - _Requirements: 1.4, 1.5_
  - _Boundary: 判斷與排序_
- [ ] 2.2 `handlingOf`
  - `src/shared/handling.ts`，照 design 6.1 的八條判法與「多條取最嚴」
  - 可觀察完成狀態：測試涵蓋 design 6.1 表每一條各一個案例；設定為 `null` 回 `owner`；一筆兩條等待項目其中一條要介入回 `owner`；`gate_labels` 沒有欄位不丟錯
  - _Requirements: 1.1, 1.4, 1.5, 1.6, 1.7_
  - _Boundary: 判斷與排序_
- [ ] 2.3 `compareWaiting` 與四個清單
  - `src/shared/handling.ts` 加 `compareWaiting`；`queue.ts`、`waitingCards`、`WaitingList.tsx`、`cells.ts` 的待決定輪播都改用它；導覽的目標跟著新順序
  - 可觀察完成狀態：同一份任務丟進四個清單，順序完全相同；要介入的全在代處理之前；沒有 `since` 的排在同級最後；沒有任何要介入的時候清單只有代處理且順序照同一種裡面的規則；0 筆時各清單照現在的空狀態
  - 可觀察完成狀態：請求預算測試——渲染這四處並跑 3 輪輪詢，新增的 `fetch` 次數為 0，超過就紅
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 5.2_
  - _Boundary: 判斷與排序_

- [ ] 3. 標記與筆數
- [ ] 3.1 `AutoMark` 元件與四處標記
  - `src/web/state/AutoMark.tsx`：灰色、auto 圖示加文字「代處理」，`owner` 不畫；放進待決定卡的項目、待決定那一區、手機首頁的卡、決定頁頭；`flex-shrink: 0`，長標題截斷而標記完整
  - 可觀察完成狀態：元件測試——`auto` 有文字「代處理」，`owner` 什麼都沒有；四處各一個測試看得到標記；一百字的標題下標記文字仍在 DOM 且不被截斷的樣式生效
  - 驗證站證據：混合、全是代處理、128 筆三種情況各錄一段，對照 `ui/auto-mark.html`
  - _Requirements: 1.2, 1.3, 1.8, 1.9_
  - _Boundary: 標記與筆數_
- [ ] 3.2 兩種筆數
  - `countByHandling`；待決定卡上段寫「要介入 N」「代處理 M」；`pageTitle` 與 `App.tsx` 寫兩個數字；區塊說明補一句
  - 可觀察完成狀態：測試——一種是 0 時仍寫出 0；兩種合計 0 時寫「沒有」且整張變淡（與現在相同）；分頁標題兩個數字都在；輪播「k/N」的 N 是兩種合計
  - _Requirements: 2.3, 3.1, 3.2, 3.3, 3.4_
  - _Boundary: 標記與筆數_

- [ ] 4. 通知
- [ ] 4.1 通知帶 `auto` 並標明
  - `PendingGate` 加 `auto`；`useGateWatch` 用 `useGateSettingsContext()` 判；`GateTip` 的代處理那一行帶 `AutoMark`；`desktop.ts` 單筆標題加「（代處理）」、多筆內文每筆代處理後面加「（代處理）」
  - 可觀察完成狀態：測試——代處理與要介入新到都各發一次；代處理的頁內提示與桌面通知文字含「代處理」，要介入的不含；同一個 key 之後改成要介入不再發；設定讀不到時不標「代處理」；`待補充`、`待裁決` 不標
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.3, 5.4_
  - _Boundary: 通知_
