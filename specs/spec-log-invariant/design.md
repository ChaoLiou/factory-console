# 設計文件 — spec-log-invariant

## 1. Overview

`SPEC.md` 的不變量表在第 11 條之後加一列第 12 條。內容是 #167 規格站建議、廠主照建議選定的那一句。除此之外不改任何字。

## 2. Goals / Non-Goals

| | |
|---|---|
| Goals | 讓「本機日誌只含結構化欄位」成為驗證站的判準來源 |
| Goals | 第 12 條的四個欄位與 `specs/monitor-log/requirements.md` Requirement 1 第 2 條一致 |
| Non-Goals | 寫日誌的程式碼。那是 #167 的範圍 |
| Non-Goals | 改第 1 到 11 條，或不變量表下面那一段註解。理由見 requirements 的「不包含」 |
| Non-Goals | 改 `specs/monitor-log/` 的任何檔案。它歸 #167 的流程 |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| 日誌不變量 | 在 `SPEC.md` 不變量表新增第 12 列。只有這一塊 |

只有一塊，因為只動一個檔案的一個位置。

## 4. Architecture

沒有架構改動。這是一份文件的一列文字。它是判準，不是機制：驗證站讀它，沒有程式碼讀它。

## 5. File Structure Plan

| 檔案 | 動作 |
|---|---|
| `SPEC.md` | 在不變量表第 11 列之後、空行之前，新增第 12 列 |

不動其他檔案。

## 6. Components & Interfaces

### 日誌不變量（Full Block）

標 Full Block，因為它是產品決定、字句要逐字照廠主選定的版本。

| | |
|---|---|
| 位置 | 第 11 列之後，表格最後一列 |
| 列格式 | `\| 12 \| <句子> \|`。與第 1 到 11 列相同的兩欄格式 |
| 句子 | 控制台寫的本機日誌只含時間、路徑樣板、狀態碼、錯誤種類。 |
| 邊界條件 | 句子以全形句號結尾，與第 1 到 11 列一致 |
| 邊界條件 | 第 1 到 11 列的字句與編號逐字不變 |
| 邊界條件 | 不使用「盡量」「應該」之類的願望詞 |
| 與 #167 的對應 | 四個欄位：時間、路徑（樣板）、狀態碼、錯誤種類。與 monitor-log Requirement 1 第 2、3 條一致 |

沒有畫面欄位，4.4 不適用。

## 7. Data Models

無。

## 8. System Flows

無請求流程。驗證站日後讀 `SPEC.md` 的不變量表，第 12 列就在那裡。

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 |
|---|---|
| 第 12 列存在且句子逐字一致 | 讀 `SPEC.md`，對照上面的句子 |
| 第 1 到 11 列不變 | 看 diff：只有新增的一列，沒有刪除或修改的行 |
| 四個欄位與 #167 一致 | 對照 `specs/monitor-log/requirements.md` Requirement 1 第 2 條 |
| `specs/monitor-log/requirements.md` 沒被動 | diff 裡沒有那個路徑 |

沒有可操作的畫面，驗證站不錄影，證據指向 diff。

## 10. Integration & Migration Notes

只有一塊，一個 PR。合併之後 #167 的 Requirement 1 第 2、3 條仍是它的驗收條件。

## 11. Open Questions / Risks

| | |
|---|---|
| 無待決事項 | 句子與做法都是廠主在 #167 選定的 |
| 風險 | 這一條不變量比 #167 的程式碼早進 `SPEC.md`。在 #167 合併之前，驗證站會拿它去驗還沒有日誌的產品，預覽不寫日誌，所以驗得過。風險低 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| Requirement 1 第 1 條 | 日誌不變量：句子 |
| Requirement 1 第 2 條 | 日誌不變量：列格式 |
| Requirement 1 第 3 條 | 日誌不變量：邊界條件（第 1 到 11 列不變） |
| Requirement 1 第 4 條 | 日誌不變量：邊界條件（無願望詞） |
| Requirement 2 第 1 條 | 日誌不變量：與 #167 的對應 |
| Requirement 2 第 2 條 | 日誌不變量：不動 `specs/monitor-log/`（第 2 節 Non-Goals、第 9 節 diff 檢查） |

每一條驗收條件都對到那一塊，那一塊也都對得到驗收條件。
