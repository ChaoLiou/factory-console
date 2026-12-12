# 設計文件 — errors-by-route

## 1. Overview

`errorsReport`（`src/server/monitor-log/summarize.ts`）多回 `by_route` 與 `by_status`，只數狀態碼 500 到 599 的行。既有欄位不動。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 5xx 依路徑樣板分組 | 修那 14 次 5xx |
| 5xx 依狀態碼分組 | 讀原始日誌 |
| 兩格的總和等於 `server_errors` | 改日誌欄位、改 `traffic`、改 `monitor.sources` |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| B1: errors 分組 | `errorsReport` 加兩格，並補測試 |

只有一塊。改動在一個函式裡，拆開沒有意義。

## 4. Architecture

`summarize` 讀日誌並濾出窗內合格行。`errorsReport` 一次走過這些行。本來就判斷 5xx 來數 `server_errors`，同一個條件下多數兩格。`cli.ts` 把回傳值整份印成 JSON，不用改。

## 5. File Structure Plan

| 檔案 | 動作 |
|---|---|
| `src/server/monitor-log/summarize.ts` | 改：`errorsReport` 加 `by_route`、`by_status` |
| `src/server/monitor-log/summarize.test.ts` | 改：補測試 |

## 6. Components & Interfaces

### B1: errorsReport — Full Block

回傳型別多兩格：

| 欄位 | 型別 | 從哪來 |
|---|---|---|
| `by_route` | `Record<string, number>` | `MonitorLogLine.path`（`record.ts` 已有，已是路徑樣板或 `(其他)`），用既有的 `bump` |
| `by_status` | `Record<string, number>` | `MonitorLogLine.status`，轉成字串當 key |

邊界條件：

| 情況 | 結果 |
|---|---|
| 一行是 5xx | `server_errors`、`by_route[path]`、`by_status[String(status)]` 各加一 |
| 一行有 `kind` 但狀態碼不是 5xx | 只進 `exceptions` 與 `by_kind`，不進兩格 |
| 窗內沒有 5xx | 兩格是 `{}` |
| 日誌不存在 | `s.lines` 是空的，兩格是 `{}`，`log` 照舊是 `missing` |
| 既有欄位 | 名稱與意思不動 |

`path` 在寫入日誌時就已正規化成樣板（`monitor-log` Requirement 1），這裡不另外處理，所以不會有任務編號或查詢參數。

## 7. Data Models

沒有新的資料。日誌行的四個欄位不動。

## 8. System Flows

監控站執行 `errors` 命令，命令讀日誌，`summarize` 濾出窗內合格行，`errorsReport` 走過一次，JSON 印到 stdout。

頻率：監控站每輪一次。一次做多少事：讀一份日誌（`readTextCached`）並走一次，新增的工作是每個 5xx 多兩次 `bump`。沒有輪詢，也沒有每次請求都跑的路由，不用請求預算的測試。

## 9. Testing Strategy

在 `summarize.test.ts` 補：

- 混有 5xx、4xx、2xx 的日誌：`by_route` 與 `by_status` 只含 5xx，各自總和等於 `server_errors`。
- 5xx 沒有 `kind`：照樣進兩格，`by_kind` 仍是空的。這就是 #1011 的情況。
- 有 `kind` 但狀態碼是 4xx：不進兩格。
- 窗內沒有 5xx、日誌不存在：兩格是 `{}`。
- 既有欄位的斷言不改。

## 10. Integration & Migration Notes

只加欄位。`fac-monitor` 讀既有欄位的方式不變。沒有遷移。

## 11. Open Questions / Risks

沒有。

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1 加 `by_route` | B1 errorsReport |
| 1.2 加 `by_status` | B1 errorsReport |
| 1.3 `by_route` 總和等於 `server_errors` | B1 errorsReport，同一個 5xx 條件 |
| 1.4 `by_status` 總和等於 `server_errors` | B1 errorsReport，同一個 5xx 條件 |
| 1.5 沒有 5xx 時是空物件 | B1 邊界條件 |
| 1.6 日誌不存在時是空物件 | B1 邊界條件 |
| 1.7 既有欄位不動 | B1 邊界條件 |
| 1.8 只含路徑樣板 | B1，`path` 來自日誌，已是樣板 |
