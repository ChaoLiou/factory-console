# 設計文件 — action-trace-detail

## 1. Overview

只改 `.factory/worker/stream-view.py`。它讀工人的輸出串流，一行一個事件存成動作紀錄檔。這一筆讓它多存兩種數字：

- 每一次模型呼叫一行 `turn`，帶 usage 的數字欄位。
- 每一筆 `tool_result` 多一個 `size`，值是回傳內容的字元數。

沒有畫面，沒有資料庫，沒有新的檔案。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 存 `turn` 與 `size` | 改 `.factory/trace.py`（共用層，見 factory-scaffold#87） |
| 同一次模型呼叫只記一行 | 控制台顯示這兩種數字 |
| 只存數字 | 存模型文字、推理、工具輸入、工具回傳內容 |
| 原有事件與畫面輸出不變 | 估算 token |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| **紀錄欄位** | `stream-view.py` 多存 `turn` 事件與 `tool_result.size`。這一次改動只有這一塊 |

一塊就夠。兩種欄位在同一支腳本、同一段迴圈，拆開沒有各自獨立合併的價值。

## 4. Architecture

```mermaid
flowchart LR
  A[claude -p 輸出串流] --> B[stream-view.py]
  B --> C[畫面]
  B --> D[動作紀錄檔]
  D --> E[trace.py]
```

| 箭頭 | 說明 |
|---|---|
| A → B | 一行一個 JSON 事件，不變 |
| B → C | 畫面輸出不變 |
| B → D | 這一筆多寫兩種欄位 |
| D → E | `trace.py` 看不懂的行與欄位略過，不停。它那一半不在這一筆 |

## 5. File Structure Plan

| 檔案 | 動作 |
|---|---|
| `.factory/worker/stream-view.py` | 改 |

其他檔案一律不動，包含 `SPEC.md`、`.factory/trace.py`、`.factory/contract.json`。

## 6. Components & Interfaces

### 6.1 紀錄欄位 —— Full Block

碰紀錄的資料形狀，而且有去重與只存數字的邊界，所以寫到介面。

**輸入：** 串流事件。用到的欄位：

| 欄位 | 來源 | 用途 |
|---|---|---|
| `type == "assistant"` | 串流事件頂層 | 判斷是模型呼叫 |
| `message.id` | 同上事件 | 去重的鍵 |
| `message.usage` | 同上事件 | `turn` 的 usage 來源 |
| `type == "user"` 裡的 `tool_result` 區塊 `content` | 既有程式已讀 | `size` 的來源 |

**輸出一：`turn` 事件**

| 欄位 | 值 | 對到 |
|---|---|---|
| `type` | `"turn"` | R1.1 |
| `t` | 與其他事件一樣的時間戳 | R1.1 |
| `usage` | `message.usage` 裡值是數字的欄位。字串、清單、巢狀物件、布林都丟掉 | R1.2 |

`turn` 事件**只有這三個欄位**。不帶 `message.id`、模型文字、工具輸入。（R1.3）

**去重：** 同一個 `message.id` 的事件，usage 只留**最後一個**。前面事件的 `output_tokens` 可能還沒算完，取第一個會偏低。做法：先暫存目前這次呼叫的 usage，`message.id` 換了、出現 `user` 或 `result` 事件、或串流結束時，才寫出那一行 `turn`。一次呼叫只寫一行。（R1.4）

| 情況 | 行為 |
|---|---|
| `message.usage` 不存在或不是物件 | 不記 `turn`，不報錯（R1.5） |
| `message.usage` 過濾後沒有任何數字欄位 | 不記 `turn` |
| 有 usage 但沒有 `message.id` | 照事件記一行。沒有鍵就去不了重，這是少見的退而求其次，見第 11 節 |

**順序：** `turn` 在這次呼叫結束時寫出，所以排在它的 `tool_use` 之後、對應的 `tool_result` 之前。讀紀錄的人看到的是「它叫的工具，這次呼叫的用量，然後工具結果」。原有事件之間的相對順序不變。（R1.6）

**輸出二：`tool_result.size`**

| 內容的形狀 | `size` |
|---|---|
| 字串 | 字串的字元數 |
| 清單 | 每個文字區塊（字典，取 `text`，沒有就當空字串）字元數的加總 |
| 空字串、空清單、沒有 | 0 |

`size` **只存數字**，不存內容。（R2.1 到 R2.4）它是新增在原有欄位之後，原有欄位不動。（R2.5）

不用既有的 `text` 變數取長度，因為它用空白把多個區塊接起來，會多算接縫。`size` 自己加總。

**不變的部分**（R3.1、R3.2、R3.4）

- `say(...)` 印出的行、結束碼、最後的「fac-blocked: <動作>」那幾行，一個字不動。
- `denied`、`blocked` 的判斷一個字不動。

### 6.2 trace.py 的依賴 —— Summary Only

`trace.py` 檔頭寫明「看不懂的行略過，不停」。這一筆依賴它，所以 `turn` 事件與 `size` 欄位加了以後它照常轉 span，只是還不會把兩種數字寫進 span。（R3.3）

## 7. Data Models

動作紀錄檔，一行一個 JSON。只列變動：

```json
{"type": "turn", "t": 1765000000.0, "usage": {"input_tokens": 12, "cache_read_input_tokens": 30000, "output_tokens": 210}}
{"type": "tool_result", "t": 1765000001.0, "id": "…", "name": "Read", "is_error": false, "denied": false, "size": 48213}
```

`usage` 裡有哪些欄位由串流決定，腳本只過濾型別。

## 8. System Flows

一個 assistant 事件進來：

1. 取 `message.id` 與 `message.usage`。
2. `id` 跟暫存的不一樣 → 先把暫存的那一行 `turn` 寫出。
3. 有數字欄位 → 用這個事件的 usage 蓋掉暫存。
4. 照原本處理每個 `tool_use` 區塊。

`user`、`result` 事件進來，或串流結束時，先把暫存的 `turn` 寫出。

一個 user 事件進來：照原本處理，`tool_result` 寫出時多算一個 `size`。

## 9. Testing Strategy

腳本沒有現成的測試。這一筆**不新增測試框架**。驗法是餵一段寫死的串流給腳本，看紀錄檔：

| 案例 | 預期 |
|---|---|
| 同一個 `message.id` 三個事件，usage 不同 | 一行 `turn`，值是最後一個事件的 |
| 兩個不同 `message.id` | 兩行 `turn` |
| 事件沒有 usage | 沒有 `turn`，結束碼不變 |
| usage 帶巢狀物件與字串 | `turn.usage` 只剩數字欄位 |
| `tool_result` 內容是字串、多區塊、空的 | `size` 各是字元數、加總、0 |
| 原有案例（一般、被擋、結果錯誤） | 畫面輸出、結束碼、`fac-blocked:` 行與改動前逐字相同 |
| 紀錄檔搜尋任何工具回傳或模型文字的內容 | 找不到 |

「逐字相同」的比對基準是改動前的腳本對同一段串流的輸出。

## 10. Integration & Migration Notes

- 紀錄檔是附加寫入，舊的紀錄沒有 `turn` 與 `size`。讀的人要容許欄位不存在。
- 上線順序：本筆合併後，下一輪工人起，紀錄檔就有新欄位。`trace.py` 那一半（factory-scaffold#87）合併前，數字只在紀錄檔裡，span 還看不到。
- 工人映像是否帶這份腳本：`.factory/worker/Dockerfile` 已經複製它，不用改。

## 11. Open Questions / Risks

| # | 事 | 處理 |
|---|---|---|
| 1 | 同一個 `message.id` 的多個事件，usage 的 `output_tokens` 可能不一樣（先到的事件可能是未完成的值） | **已定：記最後一個。** 廠主核准 design 時說「核准 照你建議」（2026-12-06）。見 6.1 去重 |
| 2 | 有 usage 沒有 `message.id` 時無法去重 | 照事件記。實際串流都有 `id`，這條是防禦。若真的出現，照第 1 條一起處理 |
| 3 | `trace.py` 日後可能對 `turn` 的欄位有自己的看法 | 它在共用層，走 factory-scaffold#87。`usage` 的欄位名沿用串流原樣，不改名，降低對不上的機會 |

「待廠主決定」第 1 條（字元數）已核准：照建議。

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1 | 6.1 輸出一：`turn` 事件 |
| R1.2 | 6.1 輸出一：`usage` 只留數字 |
| R1.3 | 6.1 輸出一：只有三個欄位 |
| R1.4 | 6.1 去重 |
| R1.5 | 6.1 去重表：沒有 usage 的列 |
| R1.6 | 6.1 順序 |
| R2.1 | 6.1 輸出二 |
| R2.2 | 6.1 輸出二：只存數字 |
| R2.3 | 6.1 輸出二：空的列 |
| R2.4 | 6.1 輸出二：清單的列 |
| R2.5 | 6.1 輸出二：新增在原有欄位之後 |
| R3.1 | 6.1 不變的部分 |
| R3.2 | 6.1 不變的部分 |
| R3.3 | 6.2 |
| R3.4 | 第 5 節：只改一個檔案 |
| R3.5 | 第 5 節：不動 `SPEC.md` |

塊對不到驗收條件的：無。
