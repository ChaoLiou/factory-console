# 實作任務 — relations-speed

- [ ] 1. 一、關係請求同時發
- [ ] 1.1 `getRelations` 的 4 個請求同時發
  - 在 `src/server/source/github.ts` 把 issue、sub_issues、blocked_by、timeline 改成 `Promise.all` 同時發
  - 任何一個失敗整個 `getRelations` 拒絕；回傳的欄位、排序、去重不變
  - 可觀察完成狀態：用每個請求固定延遲的假來源，`getRelations` 在任何一個請求回來之前，4 個請求都已發出；一個請求拒絕時整筆拒絕；同一份假資料回傳與改動之前相同的 `RawRelations`
  - _Requirements: 1.1, 1.2, 1.3, 3.1_
  - _Boundary: 一、關係請求同時發_
- [ ] 1.2 `getRelations` 的請求加同時在飛上限 50
  - 在 `createGithubSource` 的閉包加限流器與寫死的常數 50，只包 `getRelations` 裡的每一個請求
  - 失敗的請求也要釋放名額
  - 可觀察完成狀態：開著的任務多到會同時要打超過 50 個請求時，假來源記到的最高同時在飛數不超過 50，而且大於 4；其中一個請求失敗之後，後面排隊的請求仍然會做完
  - _Requirements: 4.1, 4.2, 4.3_
  - _Boundary: 一、關係請求同時發_
  - 驗證：沒有可操作的畫面，證據指向測試

- [ ] 2. 二、清單頁數同時讀
- [ ] 2.1 `listTasks` 第一頁之後的頁數同時讀
  - 在 `src/server/source/github.ts` 加一個讀回應標頭的內部輔助（同樣更新 `lastRate`，`get` 的簽名不改）
  - 第一頁讀完，從 `Link` 的 `rel="last"` 取總頁數，其餘頁同時發，依頁碼順序接起來；最多讀到 `MAX_PAGES`
  - 沒有總頁數而第一頁是滿的，照現在一頁一頁讀
  - 可觀察完成狀態：假來源第一頁給總頁數 5，第一頁回來後其餘 4 頁同時在飛，結果與一頁一頁讀同樣順序、同樣內容；沒給總頁數時一頁一頁讀、結果相同；任何一頁拒絕時 `listTasks` 拒絕
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_
  - _Boundary: 二、清單頁數同時讀_
  - 驗證：沒有可操作的畫面，證據指向測試

- [ ] 3. 三、請求預算測試
- [ ] 3.1 `/api/relations` 的請求預算與回應不變
  - 在 `src/server/routes.relations.test.ts` 與 `src/server/source/github.test.ts` 加測試，跑在 `commands.test` 裡
  - 開著 N 筆、關掉且已快取 M 筆：總請求數 = 4N + 清單頁數（各自的分頁不算），超過寫死的上限就紅
  - 可觀察完成狀態：把 `getRelations` 改回一個等一個，或把清單改回一頁等一頁，或拿掉上限，這組測試就紅；同一份假資料的 `/api/relations` 回應與固定的預期值相等；關掉且已快取的任務請求數為 0；開著的任務連續兩次呼叫都是每筆 4 個請求
  - _Requirements: 3.1, 3.2, 3.3, 5.1, 5.2, 5.3_
  - _Boundary: 三、請求預算測試_
  - 驗證：沒有可操作的畫面，證據指向測試
  - 5.4 的 3 秒由廠主在自己的機器上量，不寫成完成狀態

## 跟別的規格重疊

沒有。`push-spec.sh` 若印出重疊，再補在這裡。
