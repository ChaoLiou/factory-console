# 實作任務 — action-trace-detail

只有一塊。沒有畫面，驗證：沒有可操作的畫面，證據指向餵寫死串流的結果。

- [x] 1. 紀錄欄位
- [x] 1.1 `stream-view.py` 存 `turn` 事件
  - 讀 assistant 事件的 `message.id` 與 `message.usage`，暫存目前這次呼叫的 usage
  - `usage` 只留值是數字的欄位。字串、清單、巢狀物件、布林都丟掉
  - `message.id` 換了、出現 `user` 或 `result` 事件、或串流結束時，才寫出那一行 `turn`，一次呼叫只寫一行，值是最後一個事件的 usage
  - `turn` 只有 `type`、`t`、`usage` 三個欄位
  - 沒有 usage、不是物件、或過濾後沒有數字欄位：不寫 `turn`，不報錯
  - 可觀察完成狀態：餵同一個 `message.id` 的三個事件、usage 各不同，紀錄檔剛好一行 `turn`，值是第三個事件的。餵兩個不同 `message.id`，剛好兩行。餵沒有 usage 的事件，沒有 `turn`，結束碼與改動前相同。餵 usage 帶巢狀物件與字串，`turn.usage` 只剩數字欄位。整份紀錄檔搜不到模型文字與工具輸入的內容。有 `tool_use` 的那次呼叫，紀錄檔裡 `turn` 排在它的 `tool_use` 之後、對應的 `tool_result` 之前
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_
  - _Boundary: 紀錄欄位_
- [x] 1.2 `stream-view.py` 的 `tool_result` 多 `size`
  - `size` 自己加總，不用既有的 `text` 變數取長度
  - 字串：字元數。清單：各文字區塊（取 `text`，沒有就當空字串）字元數加總。空字串、空清單、沒有：0
  - `size` 加在原有欄位之後，原有欄位不動，只存長度
  - 可觀察完成狀態：餵內容是字串、兩個文字區塊、空字串的三筆 `tool_result`，`size` 依序是字串長度、兩段長度相加（不含接縫）、0。原有欄位與值與改動前相同。紀錄檔搜不到工具回傳的內容
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_
  - _Boundary: 紀錄欄位_
- [x] 1.3 既有行為不變
  - 不動 `say(...)`、`denied`、`blocked` 的判斷，不動「fac-blocked: <動作>」那幾行
  - 只改 `.factory/worker/stream-view.py`，不動 `SPEC.md`、`.factory/trace.py`
  - 可觀察完成狀態：同一段寫死串流（一般、被擋、結果錯誤三種）餵改動前與改動後的腳本，畫面輸出、結束碼、`fac-blocked:` 行逐字相同。diff 只有 `.factory/worker/stream-view.py` 一個檔案。`.factory/trace.py` 讀含 `turn` 與 `size` 的紀錄檔不中斷（它略過看不懂的部分，不要求它把兩種數字寫進 span）
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_
  - _Boundary: 紀錄欄位_
