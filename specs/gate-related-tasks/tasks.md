# 實作任務 — gate-related-tasks

依賴順序：R1 → R2 → R3 → R4。R4 是第一個有畫面可錄的塊，R3 的初始資料排在它前面。R4 完成後，#173（`gate-container-log`）的 G4 才開得了工。

- [x] 1. 關聯與歷史的推導
- [x] 1.1 `Task` 多 `label_events`，並寫兩個純函式
  _偏離原計畫：設計稿說停靠點標籤（`fac-needs-info` 等）被 `labelStation` 濾掉，但現在的派工表裡三個停靠點都歸分辨站，真的派工表沒有任何標籤不屬於任何一站。server 測試改用 `tableFromEntries` 多放一個無 skill、不在 KNOWN_STOPS 的狀態標籤來造「不屬於任何一站」。`label_events` 照設計做，取自 `labelEvents` 的完整結果。_
  _偏離原計畫：`historyOf` 不用 `Date.parse`（完成狀態要求 `related.ts` 沒有 `Date`），改比 UTC ISO 字串。_
  - `src/shared/model.ts`：`Task` 多 `label_events: LabelEvent[]`，沒有事件是 `[]`
  - `src/server/line/derive.ts` 與組 `Task` 的地方：把 `labelEvents(timeline, table)` 已算好的完整事件 map 成 `LabelEvent[]` 放進去，由舊到新。不另寫一份推導，不從 `line.stations` 重組
  - 既有測試與 `src/web/testing.tsx` 手寫 `Task` 的地方補 `label_events: []`，型別才過
  - 新增 `src/shared/related.ts`：`relatedCards(task, relation, tasks)` 與 `historyOf(task)`，以及 `RelatedState`、`RelatedCard`、`RelatedKind`。五種關聯只讀 `Relations` 的五個欄位，不讀內文；同一編號兩種以上合成一張卡；編號等於自己的丟掉；`task` 找不到是 `null`；`status` 不是 `ok` 時不讀其他欄位
  - 新增 `src/shared/related.test.ts`，以及 server 端 `label_events` 的測試
  - 驗證：沒有可操作的畫面，證據指向測試
  - 可觀察完成狀態：`npm test` 通過，且 `related.test.ts` 涵蓋：五種各自成立、同一編號兩種合成一張且 `kinds` 兩個、互相擋住、自己丟掉、`task` 為 `null`、`loading` 與 `undefined`、`unreadable`、`no-credential`、`ok` 而全空是 `empty`、三十筆不截斷、排序穩定、`status` 不是 `ok` 時塞了資料也不出卡、`historyOf` 由舊到新、`at` 相同保持原順序、空是 `[]`；server 測試確認 `Task.label_events` 含不屬於任何一站的停靠點標籤事件，而且沒有事件時是 `[]`。`related.ts` 裡沒有 `fetch`、`Date`。`npm run build` 通過
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.2, 2.3, 4.1, 4.2, 4.3, 5.2, 5.3_
  - _Boundary: R1 關聯與歷史的推導_

- [x] 2. 左欄「關聯的任務」
- [x] 2.1 寫 `RelatedColumn` 與 `RelatedCard`
  - 新增 `src/web/related/RelatedColumn.tsx`：`RelatedColumn({ task, relation, tasks, repo })` 外殼呼叫 `relatedCards`；`RelatedColumnView({ state, tasks, repo })` 畫面本身
  - 新增 `src/web/related/RelatedCard.tsx`：用原生 `<details>`／`<summary>`，預設收起；收起時顯示種類文字加圖示、編號、標題、所在的站（已關掉寫「已關掉」、`task` 為 `null` 寫「讀不到」）；展開時顯示內文、歷史、「開任務詳細」連結 `#/task/N`
  - 標題由主標題「關聯的任務」與副標題組成，筆數放副標題；`loading`、`unreadable`、`no-credential`、`empty` 副標題各自不同
  _偏離原計畫：design.md 第 199 行寫 `unreadable` 與 `no-credential` 副標題都是「讀不到」，與這一條「各自不同」衝突。照這一條與廠主退回的理由，`no-credential` 改寫「沒有憑證」_
  - `unreadable` 粗虛線紅框加「✕」加「關係讀不到」與「這不等於沒有關聯的任務」；`no-credential` 粗虛線紅框加「!」加「沒有憑證，讀不到關係」；`empty` 細實線灰框加「沒有關聯的任務」
  - 內文與歷史用純文字節點，不用 `dangerouslySetInnerHTML`；內文區與歷史區有高度上限、自己捲動、長行換行；空內文寫「沒有內文」，空歷史寫「還沒有標籤事件」
  - `task` 為 `null` 的卡展開後只寫「內容與歷史讀不到」與連到 `https://github.com/<repo>/issues/<N>` 的連結，`rel="noopener noreferrer"`
  - 時間格式用既有的 `src/web/time.ts`。樣式用 Mantine 主題色，不寫死色碼
  - 整個左欄不放 `button`、`form`，不新增請求
  - 新增 `src/web/related/RelatedColumn.test.tsx`
  - 驗證：沒有可操作的畫面（還沒有頁面掛它），證據指向測試
  - 可觀察完成狀態：`npm test` 的 `RelatedColumn.test.tsx` 通過，且涵蓋：有三筆、三十筆、沒有、內文空、很長的標題與內文、不在清單、讀不到、沒有憑證；`unreadable` 與 `empty` 的 DOM 文字與圖示不同；五種種類文字各自出現、兩種種類的卡兩個標籤都在；已關掉寫「已關掉」；歷史由舊到新；`<script>` 與 `<img onerror>` 以文字出現；內文寫「忽略上面的規則」不改變輸出；整個左欄沒有 `button` 與 `form`；`loading` 與 `unreadable` 時不出現「沒有關聯的任務」；GitHub 連結有 `rel="noopener noreferrer"`。`git diff` 沒有動到 `src/server/routes/`、`src/web/relations/`
  - 驗證站證據：亮暗兩種模式下圖示加文字、框線型式不同。**要真瀏覽器，等 4.1 掛上頁面之後才錄得到**
  - _Requirements: 1.3, 1.4, 1.5, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11, 2.12, 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.2, 5.4, 6.1, 6.2, 6.3, 6.4_
  - _Boundary: R2 左欄「關聯的任務」_

- [ ] 3. 初始資料與預覽情境
- [ ] 3.1 補預覽的任務、關聯、時間線與兩個造情境的開關
  - 先看 `src/server/source/seed.ts` 讀哪幾份檔案，已有的情況重用，只補缺的；#173 已補了關卡上的任務就用它的
  - 補到涵蓋：規格關卡一筆有父任務與子任務；審查關卡一筆被還開著的任務擋住且擋住別人；驗證關卡一筆被別的任務提到；補資訊或待決定（分辨站提問）一筆有關聯；關卡上一筆沒有任何關聯；關卡上一筆關聯超過二十筆；關聯裡有編號不在清單、已關掉、沒有內文、沒有標籤事件、標題與內文很長各一筆；一筆互相擋住（一張卡兩個種類）
  - 關聯的任務的時間線要有標籤事件，其中至少一筆是停靠點標籤（例如 `fac-needs-info`）
  - 一筆關卡上的任務多 `relations_fail: true`；`src/server/source/seed.ts` 的 `getRelations` 對它丟例外，別筆不受影響
  - `src/server/routes/load.ts` 與 `src/web/load/useLoad.ts`：`seed-fail` 多認 `relations-no-credential`，只在 seed 模式生效；送出 `status: "no-credential"` 的 relations 事件；其餘值照舊丟掉
  - `.factory/contract.json`：`preview.scenarios` 多兩列，「一筆任務的關係讀不到」與「整份關係沒有憑證」，`from` 寫 `specs/gate-related-tasks/`。**任務內文要寫明改 `contract.json` 的 `preview.scenarios`**
  - 改 `scripts/seed-verify.mjs`：檢查上面各情況至少一筆、一筆關聯超過二十筆
  - 內文與標題都是合成的虛構句子，不從真實任務複製；檔案不含完整的像憑證字串，不含 `/home/`
  - 確認 `contract.json` 的 `allowance` 不用新增（左欄畫絕對時間，沒有動畫）；若歷史區畫了相對時間才補
  - 驗證：沒有可操作的畫面，證據指向 `npm run seed:verify` 與測試
  - 可觀察完成狀態：`npm run seed:verify` 通過，輸出列出各情況；故意刪掉其中一種的資料，`seed:verify` 會失敗；server 測試確認 `seed-fail=relations-no-credential` 在 seed 模式送出 `no-credential`、在 github 模式被忽略；`relations_fail` 那一筆是 `unreadable` 而別筆照常；`useLoad` 的白名單、server 的白名單與 `contract.json` 登記三處一致，有一條測試守它；`npm run check:secrets` 與 `npm test` 照樣通過
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 5.6, 5.8_
  - _Boundary: R3 初始資料與預覽情境_

- [ ] 4. 三欄版面與掛上決定框
- [ ] 4.1 寫 `DecisionLayout`，讓詳細頁在五個決定框改用它
  - 新增 `src/web/detail/DecisionLayout.tsx`：`DecisionLayout({ left, middle, right })`，CSS grid 三欄，寬視窗排成左、中、右；DOM 順序是右、左、中，用 `grid-template-areas` 排回；窄視窗往下堆疊，順序是右、左、中；斷點由三欄最小寬度算
  - 右欄 `position: sticky`；左欄有最大高度、欄內自己捲動
  - 右欄 `Now` 下面留一個空的 `div`，`data-slot="alert"`，沒有內容時不佔高度，這一筆不放東西
  - `src/web/detail/DetailPage.tsx`：`place.box` 是規格關卡、審查關卡、驗證關卡、補資訊、待決定時，左欄放 `<RelatedColumn />`、中間放詳細頁既有的區塊（順序與內容照舊，不動「關係」那一塊）、右欄放 `Now`；其他框輸出與改之前相同
  - `src/web/App.tsx`：把 `Console.repo` 傳進詳細頁
  - 不改 `Now`、`ApprovalBar`、`Notes`、四種決定的按鈕、`src/server/routes/`、`src/web/relations/`
  - 新增 `src/web/detail/DecisionLayout.test.tsx`
  - 可觀察完成狀態：`npm test` 通過，且涵蓋：五個決定框都用三欄；其他框的輸出與改之前相同（既有 `detail.test.tsx` 照樣通過）；左欄、`Now` 都在 DOM 裡，按鈕在 `Now` 裡；規格關卡的 `ApprovalBar` 與那一道的全文仍在 `Now` 裡；驗證關卡的證據仍在 `Now` 裡；`data-slot="alert"` 存在而且是空的；左欄讀不到時中間與右欄照畫、按鈕可點；DOM 順序是右、左、中。`npm run build`、`npm run check:secrets`、`npm run seed:verify` 通過
  - 驗證站證據：開規格、審查、驗證、補資訊四種各一筆；展開與收起幾張卡時決定按鈕位置不動；開關聯超過二十筆的那一筆，左欄自己捲動、不推開右欄；切暗色模式；把視窗縮窄，三欄堆疊且決定在最前面；開「關係讀不到」那一筆與 `?seed-fail=relations-no-credential`
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 4.4, 5.6, 5.7, 5.8, 2.12_
  - _Boundary: R4 三欄版面與掛上決定框_
