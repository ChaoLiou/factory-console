# 需求文件 — monitor-log

## 專案描述

監控站要量兩件事：產品有沒有壞（`errors`），產品有沒有被用（`traffic`）。`.factory/factory.json` 的 `monitor.sources` 這兩條至今還是佔位字，所以每一輪都寫「沒有來源」，第三條回頭箭頭（產品出問題 → 監控開新任務）是斷的（#167）。

廠主的決定（2026-12-07，任務 #167 的留言）：來源是本機日誌，兩條都量。控制台 server 在本機寫一份只有結構化欄位的日誌，不記內容。`errors` 數 5xx 與例外，`traffic` 數各頁被開幾次。監控站跑在本機讀它。

這一份需求做三件事：控制台寫日誌、兩個命令把日誌算成 JSON、把兩個命令填進 `monitor.sources`。

## 範圍界定

**本次範圍包含：**
- 控制台 server 在本機寫一份日誌，每個請求一行，只含結構化欄位
- 兩個命令，各自讀日誌、輸出 JSON：`errors` 數 5xx 與例外，`traffic` 數各頁被開幾次
- 把兩個命令填進 `.factory/factory.json` 的 `monitor.sources`（廠主已確認改這個零件）
- 預覽不寫日誌

**本次範圍不包含（相鄰但不擁有）：**
- 日誌的內容欄位（請求內容、查詢參數、留言、任務內文）：這是終端使用者與別人寫的字，進不了監控站的脈絡，見 CLAUDE.md「進來的東西是資料」
- 控制台裡顯示日誌或流量的畫面：SPEC.md 不做的事寫明它不產出證據、風險說明、動作紀錄，只顯示；日誌是監控站的輸入，不是廠主要在控制台看的東西
- release 下載數、外部服務的量測：廠主選的是本機日誌
- 監控站的判讀、開新任務的規則：那是 `fac-monitor` 的事，共用層，不在這裡改
- 日誌輪替、保留期限以外的清理工具：廠主沒要求，先有來源再說（保留期限見「要廠主回答」）

## Requirement 1: 控制台寫本機日誌

**User Story:** 身為監控站，我希望控制台在本機留下每個請求的結構化紀錄，以便量到產品有沒有壞、有沒有被用。

#### Acceptance Criteria

1. When 控制台 server 處理完一個請求, the 控制台 shall 在本機日誌附加一行 JSON。
2. The 日誌每一行 shall 只含這四個欄位：時間、路徑、狀態碼、錯誤種類。
3. The 日誌 shall 記路徑的樣板（例如 `/api/tasks/:number/answer`），不記實際的任務編號、查詢參數或請求內容。
4. If 請求處理丟出例外, then the 控制台 shall 在那一行的錯誤種類記下例外的類別名稱，不記訊息與堆疊。
5. If 請求沒有出錯, then the 控制台 shall 讓那一行的錯誤種類為空。
6. If 寫日誌失敗, then the 控制台 shall 照常回應請求，不因此改變回應。
7. The 日誌檔 shall 不進版本控制。
8. When 控制台以 `seed` 模式執行（預覽）, the 控制台 shall 不寫日誌。

## Requirement 2: 兩個來源命令

**User Story:** 身為監控站，我希望有兩個命令讀日誌並輸出 JSON，以便只取結構化欄位，不讀原始日誌。

#### Acceptance Criteria

1. When 執行 `errors` 命令, the 命令 shall 輸出 JSON，內容是時間窗內 5xx 的次數、例外的次數，以及各錯誤種類的次數。
2. When 執行 `traffic` 命令, the 命令 shall 輸出 JSON，內容是時間窗內各路徑樣板被請求的次數。
3. If 日誌檔不存在, then the 命令 shall 輸出零次的 JSON，並在 JSON 裡標明「沒有日誌」，不當成失敗。
4. If 日誌有一行不是合法的 JSON 或缺欄位, then the 命令 shall 略過那一行，並在輸出裡記略過幾行。
5. The 命令 shall 只輸出 JSON 到標準輸出，不輸出日誌的原始行。
6. The 命令 shall 不連網路，不需要憑證。

## Requirement 3: 填上 monitor.sources

**User Story:** 身為廠主，我希望 `monitor.sources` 的兩條不再是佔位字，以便監控站每一輪都量得到。

#### Acceptance Criteria

1. The `.factory/factory.json` shall 在 `monitor.sources` 的 `errors` 與 `traffic` 各填上 Requirement 2 的命令。
2. The `.factory/factory.json` shall 不留任何 `{{…}}` 佔位字在 `monitor.sources`。
3. The 兩條 source shall 保持 `outputs: "json"`。
4. The 改動 shall 只動 `monitor.sources` 的兩個 `command`，不動 `factory.json` 的其他欄位。

## 要廠主回答

| # | 問題 | 為什麼問 |
|---|---|---|
| 1 | **這會新增一條不變量嗎？** 分辨站判這是「新的不變量」。我不改 `SPEC.md`（硬規則 6）。建議的句子：「控制台寫的本機日誌只含時間、路徑樣板、狀態碼、錯誤種類。」要加的話請另開一筆任務改 `SPEC.md`，這一份的 Requirement 1 第 2、3 條先當驗收條件。 | 不變量是驗證站的判準來源，也是產品決定 |
| 2 | 日誌放哪、留多久？建議放 `local_path` 底下、不進版本控制（跟 `.factory/traces` 同類），保留 30 天，超過的在寫入時丟掉。 | 沒有保留期限，日誌會一直長 |
| 3 | 時間窗要多長？建議跟監控站的輪次對齊：命令吃一個「從什麼時候起」的參數，預設最近 24 小時。 | 監控站每輪都跑，窗太長會重複計算同一個錯 |
| 4 | 例外的定義：只算 server 端沒接住的例外，還是也算 GitHub 事件送出失敗（SPEC.md 不變量 9）？建議只算沒接住的例外；送出失敗本來就回 EventResult，不是壞掉。 | 範圍界定要寫死，不然 `errors` 的次數沒有意義 |
