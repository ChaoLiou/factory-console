# 實作任務 — errors-by-route

- [ ] 1. B1: errors 分組
- [ ] 1.1 `errorsReport` 加 `by_route` 與 `by_status`
  - 在 `src/server/monitor-log/summarize.ts` 的 `errorsReport`，狀態碼 500 到 599 的行，`by_route[path]` 與 `by_status[String(status)]` 各加一
  - 非 5xx 的行不進這兩格，不論有沒有 `kind`
  - 既有欄位名稱與意思不動
  - 可觀察完成狀態：`errors` 命令的 JSON 多 `by_route` 與 `by_status`；兩格各次數加起來等於 `server_errors`；沒有 5xx 或日誌不存在時兩格是 `{}`，`log` 仍標 `missing`
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8_
  - _Boundary: B1: errors 分組_
- [ ] 1.2 補測試
  - 在 `src/server/monitor-log/summarize.test.ts` 補 design 第 9 節列的五種情況
  - 既有斷言不改
  - 可觀察完成狀態：測試涵蓋「5xx 沒有 `kind` 仍進兩格而 `by_kind` 是空的」「有 `kind` 但 4xx 不進兩格」「兩格總和等於 `server_errors`」「沒有 5xx 與日誌不存在時是 `{}`」，且 `commands.test` 全綠
  - _Requirements: 1.3, 1.4, 1.5, 1.6, 1.7_
  - _Boundary: B1: errors 分組_
