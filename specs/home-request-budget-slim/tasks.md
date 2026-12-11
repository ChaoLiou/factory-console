# 實作任務 — home-request-budget-slim

- [x] 1. 預算測試瘦身
- [x] 1.1 縮短走的秒數，訊息測試改純函式
  - `src/web/home-request-budget.test.tsx`：`runSixtySeconds` 改成 `runHome(seconds, extra?)`，本體與分頁看不見走 30 秒，對照走 12 秒
  - 本體的 `/api/poll` 上限用 `(30 * 1000) / POLL_INTERVAL_MS + 1`，加一條斷言：`/api/standing/runs` 至少打過一次
  - 刪掉掛首頁的「預算被人為壓低」那一條，改成只呼叫 `overBudget` 與 `describeOver` 的純函式測試
  - 不加逾時設定，不改 vitest 設定
  - 實作前先實測 30 秒；單獨跑三條測試，把各自時間寫進 PR 內文
  - 可觀察完成狀態：測試檔裡掛 `App` 的 `it` 有三條；檔內不再出現 `60 秒` 與 `RUN_SECONDS = 60`；訊息測試沒有 `render`、沒有 `useFakeTimers`；檔內沒有任何逾時參數；`npm test` 全綠
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 2.3, 3.1, 3.2, 4.1, 5.1, 5.3_
  - _Boundary: 預算測試瘦身_
- [x] 1.2 舊規格同步
  - `specs/code-level-guards/` 的 `design.md`、`requirements.md`、`tasks.md` 寫 60 秒的地方，改成本體、分頁看不見、對照各自的新秒數
  - `/api/poll` 次數的說法改成與 `POLL_INTERVAL_MS`（10 秒）一致，不寫死次數
  - 只改字，不改結構與勾選
  - 可觀察完成狀態：`specs/code-level-guards/` 底下沒有指首頁預算測試的「60 秒」；每處改成 30 秒或 12 秒，並與測試檔一致
  - _Requirements: 5.2_
  - _Boundary: 預算測試瘦身_

## 跟別的規格重疊

沒有未完成的規格改同樣的檔案。不用等。
