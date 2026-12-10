# 實作任務 — queued-card-blocked

- [ ] 1. 待派工卡的在等筆數
- [ ] 1.1 `Card` 帶在等筆數
  - `cells.ts` 的 `Card` 加 `blocked`、`blockedPending`；待派工那張從 `countsOf` 填，其他四張給 0 與 false
  - 可觀察完成狀態：`computeCards` 的測試顯示待派工卡的 `blocked` 等於產線圖的 `counts.waiting`；`count` 不含在等與關聯未知；relations 還沒讀時 `blockedPending` 是 true；沒有排隊的任務時 `blocked` 是 0
  - _Requirements: 1.2, 1.4, 2.1, 2.2_
  - _Boundary: 待派工卡的在等筆數_
- [ ] 1.2 待派工卡上段畫「・在等 M」
  - `StatusCard.tsx` 在待派工筆數之後畫 M 或「・關係還沒讀」，換行不截斷；`is-zero` 改判斷
  - 可觀察完成狀態：元件測試顯示 M 大於 0 時有「・在等 M」、0 時沒有、還沒讀時是「・關係還沒讀」且沒有數字；`count` 0 而 `blocked` 大於 0 時卡上沒有 `is-zero`；下段 `items` 沒有在等的任務；卡上沒有新的按鈕或請求
  - 驗證站證據：預覽首頁待派工卡錄到有在等、沒有在等、窄寬度三種
  - _Requirements: 1.1, 1.3, 1.5, 1.6, 2.1, 3.1, 3.2_
  - _Boundary: 待派工卡的在等筆數_
- [ ] 1.3 名詞表對齊
  - 改 `CONTEXT.md` 的「待派工卡」那一節：上段寫待派工與在等兩個數字，筆數是 0 時變淡的條件加上「而且沒有在等」
  - 可觀察完成狀態：該節提到「・在等 M」、「關係還沒讀」，且不再說上段只有待派工筆數；`blockHelp` 的測試仍綠
  - _Requirements: 1.1, 1.3, 1.5_
  - _Boundary: 待派工卡的在等筆數_
