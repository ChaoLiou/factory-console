# 實作任務 — seed-tool-calls

來源任務：#230。對應 `design.md`（已核准）。只有一個 Boundary，所以只開一筆子任務。

- [x] 1. #112 的工具呼叫
- [x] 1.1 在 `seed/traces/t112-implement-many-rounds.json` 補 6 個工具呼叫的子 span
  - 第 2 輪（`b101000000000002`）加 1 筆：`Read`，輸入 `src/example.ts`，不被擋
  - 第 4 輪（`b101000000000004`）加 2 筆：`Bash` 輸入 `curl https://example.invalid/`，被擋；`Edit` 輸入 `src/example.ts`，不被擋。這一輪的 `fac.blocked` 由 0 改 1
  - 第 6 輪（`b101000000000006`）加 3 筆：`Read`、`Grep`、`Bash`。`Bash` 的輸入是 400 字元以上的合成 ASCII，結尾是 `END-OF-LONG-INPUT`
  - 新 span 的 `spanId` 用 `d112` 開頭的 16 位字串，`traceId` 與那一輪相同，時間落在那一輪的起訖之間
  - 其餘 10 輪不加工具呼叫；13 輪的 `fac.result`、`fac.exit_code`、`fac.num_turns`、`llm.model_name`、`llm.token_count.total`、`llm.cost.total`、起訖時間一個字都不改
  - 可觀察完成狀態：`/api/tasks` 回的 #112 實作站 13 輪裡，恰好 3 輪有工具呼叫（1、2、3 筆）、10 輪是空的；其中 1 筆 `denied` 為真、1 筆 `input_truncated` 為真；第 4 輪的 `blocked` 等於 1，與該輪被擋筆數相等；每個新 `spanId` 在 `seed/traces/` 全部檔案裡只出現一次；內容不含 `/home/`、`<script>`，也不含 `example`、`example.invalid` 以外的真實主機名
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.2, 2.3, 2.4, 2.5, 2.7_
  - _Boundary: #112 的工具呼叫_
- [x] 1.2 在 `src/server/seed-traces.test.ts` 新增一個 `it`，鎖住 #112 的工具呼叫形狀
  - 只加不改，走既有的 `tasks()` 取 #112 的實作站
  - 斷言至少一輪恰有 1 筆、至少一輪 2 筆以上、至少一輪是空的、至少一筆 `denied` 為真、至少一筆 `input_truncated` 為真
  - 測試裡寫死 13 輪的 `tokens` 與 `cost`，並斷言 `result`、`model`、`duration_ms` 與補之前一樣
  - 可觀察完成狀態：`npm test` 通過，新的 `it` 在列表裡；把 1.1 補的任何一筆工具呼叫拿掉，這個 `it` 會失敗；同一個檔案裡既有的 `it` 一個都沒有被改過
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.8_
  - _Boundary: #112 的工具呼叫_
- [x] 1.3 在 `.factory/contract.json` 的 `preview.scenarios` 加一條情境
  - `name`：`#112 有帶工具呼叫的輪次`
  - `how`：`seed 模式，開 #112 的詳細頁，實作站的動作紀錄表：第 2 輪 1 筆、第 4 輪 2 筆（1 筆被擋）、第 6 輪 3 筆（1 筆輸入很長），展開那幾列。第 1 輪展開是空的`
  - `from`：`specs/seed-tool-calls/`
  - 既有三條原樣保留
  - 任務內文要寫明「改 `contract.json` 的 `preview.scenarios`」，實作站才准改
  - 可觀察完成狀態：`contract.json` 是合法 JSON，`preview.scenarios` 共 4 條；新的那一條有 `name`、`how`、`from` 三個欄位，`from` 是 `specs/seed-tool-calls/`；前三條的內容與補之前逐字相同
  - _Requirements: 3.1, 3.2, 3.3, 3.4_
  - _Boundary: #112 的工具呼叫_
- [x] 1.4 四條指令照樣通過
  - 可觀察完成狀態：`npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 都以 0 結束；`git diff` 只動 `seed/traces/t112-implement-many-rounds.json`、`src/server/seed-traces.test.ts`、`.factory/contract.json` 三個檔案
  - _Requirements: 2.2, 2.3, 2.6, 2.7, 2.8_
  - _Boundary: #112 的工具呼叫_
  - _偏離原計畫：#112 第 4 輪 `blocked` 改 1 之後，`scripts/seed-verify.test.mjs` 的「被擋過的一輪」那一格在只移走 t103 時不再失敗。廠主在任務 #245 留言選方案 1，多改那一個檔案的那一格，改成同時移走 t103 與 t112。所以 `git diff` 動四個檔案，不是三個。_

- 驗證站證據：在預覽（seed 模式）開 #112，展開實作站動作紀錄表的第 2、4、6、1 輪，錄到 1 筆、2 筆含被擋、3 筆含長輸入、空。畫面的展開行為屬於 #198；#198 還沒重做完時，驗證站只錄得到現有畫面能呈現的部分，缺的寫進證據的缺口

## 拆法自檢

| 看什麼 | 結果 |
|---|---|
| 合併後 CI 是綠的 | 只加 span、一個 `it`、一條情境，既有測試與 `seed:verify` 不受影響 |
| 實作站做不到的事 | 都是文字檔。沒有二進位檔、沒有改共用零件。畫面證據寫成驗證站證據項目，不用核取方塊 |
| 預覽有東西可以錄 | 這一塊本身就是初始資料，沒有排在它前面的畫面塊。沒有新畫面，只有資料 |
| 完成狀態的對象為空時 | 第 1 輪等 10 輪就是空的，1.1 與 1.2 已寫明空的也要成立 |
| 輪數 | `requirements.md` 的專案描述寫「#112 有 12 輪」，資料檔與 `design.md` 是 13 輪。以資料檔為準，13。requirements 已核准，這一處筆誤不在這一道改，留給廠主知道 |
