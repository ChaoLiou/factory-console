# 實作任務 — major-card-important

- [ ] 1. 重大與重要卡
- [ ] 1.1 改 computeCards 第二張卡的算法、排序與標籤
  - 篩選改成開著、等級是重大或重要
  - 排序：重大在重要前，再待決定在前，再等最久的在前，再編號小的在前
  - `label` 改成「重大與重要」
  - 可觀察完成狀態：給重大 2、重要 1、一般 1、沒等級 1、已關掉的重大 1，`computeCards` 第二張卡的 `count` 是 3，`items` 的順序是重大在重要前；兩筆同級時，待決定的在前；沒有任何一筆時 `count` 是 0、`items` 是空陣列
  - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.2, 2.3, 2.4, 3.1_
  - _Boundary: 重大與重要卡_
- [ ] 1.2 改 CONTEXT.md 重大卡的說明
  - 「名詞與筆數」兩條改成重大與重要、重大在前
  - 可觀察完成狀態：`CONTEXT.md` 重大卡那一節寫出「重大或重要」與「重大在前」，`blockHelp` 讀「重大卡」的內容含「重要」；`blockHelp.test.ts` 與 `standing.test.tsx` 的區塊名清單仍通過
  - _Requirements: 3.2_
  - _Boundary: 重大與重要卡_
- [ ] 1.3 更新測試
  - `severity.test.tsx` 的重大卡測試改成新算法，並補排序與空的情況
  - 可觀察完成狀態：`commands.test` 全過，測試涵蓋筆數 3、排序、膠囊「決定」、空的寫「沒有」
  - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.2, 2.3, 2.4, 3.1, 3.2_
  - _Boundary: 重大與重要卡_
