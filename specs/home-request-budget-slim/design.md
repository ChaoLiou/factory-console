# 技術設計 — home-request-budget-slim

## 1. Overview

只改測試與舊規格的字。`src/web/home-request-budget.test.tsx` 掛首頁的測試從四條減為三條，走的秒數縮短。同時把 `specs/code-level-guards/` 寫 60 秒的地方改成一致。不改產品 code，不改逾時設定。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 本體 60 秒改 30 秒，並吸收「首頁有打 `/api/standing/runs`」的檢查 | 改預算規則 |
| 驗訊息的測試改成純函式，不掛首頁 | 動 `overBudget` 的三條測試 |
| 分頁看不見 60 秒改 30 秒；對照 60 秒改 12 秒 | 放寬 5 秒逾時、改全域逾時 |
| 舊規格同步 | 處理 `detail.test.tsx`（#994） |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| 1. 預算測試瘦身 | 只改 `src/web/home-request-budget.test.tsx` 與 `specs/code-level-guards/` 裡的字 |

只有一塊。測試檔與舊規格的字是同一個改動的兩面，拆開會有一塊的 CI 與文件不一致。

## 4. Architecture

不變。測試仍是 jsdom、假計時器、取代 `fetch` 計次。差別只在走幾秒、哪一條測試要掛首頁。

## 5. File Structure Plan

| 檔案 | 改什麼 |
|---|---|
| `src/web/home-request-budget.test.tsx` | 見第 6 節 |
| `specs/code-level-guards/design.md` | 第 8、16、25、105、111、114、214 行的 60 秒，改成各自的新秒數 |
| `specs/code-level-guards/requirements.md` | 第 10、20、27、52 行的 60 秒，改成 30 秒 |
| `specs/code-level-guards/tasks.md` | 第 27、28、36 行的 60 秒，改成各自的新秒數 |

## 6. Components & Interfaces

### 6.1 預算測試瘦身（Full Block）

| 項目 | 做法 |
|---|---|
| 常數 | `RUN_SECONDS` 改成可傳入的參數。本體與分頁看不見傳 30，對照傳 12。`runSixtySeconds` 改名 `runHome(seconds, extra?)` |
| 本體測試 | 走 30 秒。`/api/poll` 上限改成 `(30 * 1000) / POLL_INTERVAL_MS + 1`。加一條斷言：`/api/standing/runs` 至少打過一次，失敗訊息含全部次數。這條就是舊「訊息」測試裡「首頁沒有打」那一檢查 |
| 訊息測試 | 刪掉掛首頁的那一條，改成純函式測試：手寫 `counts`，`overBudget({ ...counts, [POLL_PATH]: 0 })`，斷言結果含該路徑，且 `describeOver` 含 `<路徑>：打了 <次數> 次，預算 1 次`。不掛 `App`、不用假計時器。`describeOver` 現在沒有匯出，同檔內直接呼叫 |
| 分頁看不見 | 迴圈改 30 秒，describe 與 detail 的字同步。其餘不動 |
| 對照 | 走 12 秒，其餘不動 |
| 逾時 | 不加 `it(..., timeout)`，不改 vitest 設定 |

邊界條件：

- 30 秒內 `/api/poll` 預期 3 次（間隔 `POLL_INTERVAL_MS` 為 10 秒），預算 4 次。不寫死 3，上限用公式。
- 12 秒內對照的 `/api/probe` 約 12 次，預算是 `/api/poll` 次數加 1（約 2）。計次抓得到。
- 30 秒還沒實測。實作時先實測；若抓不到違規或仍貼近逾時，回報，不放寬逾時。

## 7. Data Models

無。

## 8. System Flows

測試流程不變：掛 `App`、走完讀取畫面、一秒一步推進、回傳每支路徑的次數。這是測試，不是產品路徑，沒有被反覆叫的東西要估。

## 9. Testing Strategy

| 要驗 | 怎麼驗 |
|---|---|
| 掛首頁的測試減為三條 | 測試檔裡掛 `App` 的 `it` 數，讀檔數 |
| 每條單獨跑的時間離 5 秒遠 | 實作時單獨跑三條各一次，把時間貼在 PR |
| 對照仍抓得到違規 | 對照那條測試本身 |
| `npm test` 全綠 | CI |

請求預算的測試就是這一筆要改的那一支，不再另排一條。

## 10. Integration & Migration Notes

一個 PR：測試檔與舊規格的字一起改。沒有上線順序。

## 11. Open Questions / Risks

- 30 秒的本體還沒實測。風險是仍然偏慢。處理：實測後若超過逾時一半，回報，不放寬。
- 舊規格 `code-level-guards` 的 `/api/poll` 次數寫「30 秒一次、60 秒 2 次」，實際輪詢間隔是 10 秒。改的時候一併改成與 `POLL_INTERVAL_MS` 一致，不寫死次數。

## 跟別的規格重疊

`specs/code-level-guards/` 是已完成的規格，只改字；沒有未完成規格也改這幾個檔案。不用等。

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1 至 1.4 | 6.1 本體測試 |
| 2.1 至 2.3 | 6.1 訊息測試 |
| 3.1、3.2 | 6.1 分頁看不見 |
| 4.1 | 6.1 對照 |
| 5.1 | 6.1 逾時 |
| 5.2 | 第 5 節 `specs/code-level-guards/` 三個檔案 |
| 5.3 | 第 9 節 |
