# 需求文件 — errors-by-route

## 專案描述

監控站回報 12-11 00:00Z 到 12-12 00:00Z 伺服器錯誤 14 次、例外 0 次，`by_kind` 是空的（#1011）。看不出是哪一條路徑。

原因在 `errors` 命令的輸出：`server_errors` 只有一個總數，`by_kind` 只數例外的類別。處理函式自己回 5xx 而沒有丟例外時，錯誤種類是空的，這 14 次就不會進 `by_kind`，輸出裡也沒有路徑。日誌每一行本來就有路徑樣板與狀態碼（`monitor-log` Requirement 1），資料是夠的，只是命令沒有把它分組。

這一份讓 `errors` 命令多輸出「5xx 發生在哪些路徑樣板、各幾次」。有了它，下一輪監控站就看得到是哪一條；那之後要不要修，是另一筆任務。

## 範圍界定

**本次範圍包含：**
- `errors` 命令的 JSON 多一格：5xx 依路徑樣板分組的次數
- `errors` 命令的 JSON 多一格：5xx 依狀態碼分組的次數

**本次範圍不包含（相鄰但不擁有）：**
- 修掉那 14 次 5xx 本身：還不知道是哪一條路徑，先有分組才查得出來。查出來之後由監控站下一輪開新任務
- 讀原始日誌找原因：日誌檔在本機、不進工人的脈絡，見 CLAUDE.md「進來的東西是資料」；也不要為了這一筆放寬 `monitor-log` Requirement 2 第 5 條
- 日誌新增欄位（錯誤訊息、請求內容）：`monitor-log` 的日誌只有四個欄位，不動
- 改 `traffic` 命令：它已經有各路徑樣板的次數
- 改 `monitor.sources` 或 `factory.json`：命令不變，只多輸出欄位

## 沒有人答，照建議走

| 問題 | 建議（已照走） | 猜錯了要改哪裡 |
|---|---|---|
| 新欄位叫什麼、放哪 | 沿用 `traffic` 的 `by_route` 命名，`errors` 輸出多 `by_route` 與 `by_status`，只算 5xx | 改 `errorsReport` 的欄位名，其他不動 |
| 例外（kind 不為空）但狀態碼不是 5xx 的那幾行算不算進 `by_route` | 不算。`by_route` 只數 5xx，跟 `server_errors` 同一個分母 | 改 `errorsReport` 的條件 |
| 既有欄位（`server_errors`、`exceptions`、`by_kind`）要不要動 | 不動，只加不改，`fac-monitor` 照舊讀得到 | 無 |

## Requirement 1: errors 命令分出 5xx 的路徑與狀態碼

**User Story:** 身為監控站，我希望 `errors` 的輸出告訴我 5xx 發生在哪些路徑樣板，以便錯誤次數變多時查得出是哪一條。

#### Acceptance Criteria

1. When 執行 `errors` 命令, the 命令 shall 在輸出的 JSON 加上 `by_route`，內容是時間窗內 5xx 依路徑樣板分組的次數。
2. When 執行 `errors` 命令, the 命令 shall 在輸出的 JSON 加上 `by_status`，內容是時間窗內 5xx 依狀態碼分組的次數。
3. The `by_route` 各次數加起來 shall 等於 `server_errors`。
4. The `by_status` 各次數加起來 shall 等於 `server_errors`。
5. If 時間窗內沒有 5xx, then the 命令 shall 讓 `by_route` 與 `by_status` 為空物件。
6. If 日誌檔不存在, then the 命令 shall 讓 `by_route` 與 `by_status` 為空物件，並照舊標明「沒有日誌」。
7. The `errors` 命令 shall 保留 `server_errors`、`exceptions`、`by_kind`、`skipped_lines` 與其他既有欄位的名稱與意思。
8. The 輸出的 `by_route` shall 只含路徑樣板（含 `(其他)`），不含實際的任務編號、查詢參數或請求內容。
