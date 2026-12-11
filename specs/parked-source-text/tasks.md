# 實作任務 — parked-source-text

順序：1 → 2。每一塊合併之後 `npm test` 與型別檢查都是綠的。#882 已合併，`isParked` 已在 `src/shared/handling.ts`。

- [x] 1. 來源的字
- [x] 1.1 三處來源那一行問 `sourceWord`
  - `src/shared/waiting-on.ts`：新增 `sourceWord(task)`，先判 `isParked`，成立回「待開工」，否則回 `place.stopped_from`；`sourceText` 改成吃 `Task` 並用它
  - `src/web/stoppedFrom.ts`、`src/web/detail/sourceText.ts`、`MapCard.tsx`、`MobileHome.tsx`、`Now.tsx`、`BlockedNow.tsx` 改傳 task，待開工時只寫「待開工」，其餘寫法照舊
  - 補測試：design 第 9 節每一條案例
  - 可觀察完成狀態：測試涵蓋待開工在 `stopped_from` 是站名、「來源不明」、null、「上線」、`place` 缺時都回「待開工」；派工提醒與 `body` 缺欄位仍回「來源不明」或照舊站名；`MapCard`、詳細頁、`MobileHome` 對同一筆待開工任務渲染出「待開工」；`npm test` 與型別檢查全綠
  - 驗證站證據：預覽裡 `seed/` 的待開工任務在產線圖、詳細頁、手機首頁的來源那一行寫「待開工」
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 2.1, 2.2, 4.1, 4.2, 4.3_
  - _Boundary: 來源的字_

- [x] 2. 名詞表
- [x] 2.1 `CONTEXT.md` 補待開工
  - 「來源」列出「待開工」為第三種字，寫明判法是內文第一行；寫明待開工等廠主說開始、待派工等派工來派
  - 「來源不從內文的字推」改成只有待開工看內文第一行，其餘照舊
  - 待裁決卡片說明補待開工
  - 若 `src/server/glossary/blockHelp.test.ts` 釘著舊的字，一起改
  - 可觀察完成狀態：`CONTEXT.md` 的「來源」那一節含「待開工」與「待派工」兩個詞與它們的差別，不再有「來源不從內文的字推」的舊句；`npm test` 全綠
  - 驗證：沒有可操作的畫面，證據指向測試
  - _Requirements: 3.1, 3.2, 3.3, 3.4_
  - _Boundary: 名詞表_
