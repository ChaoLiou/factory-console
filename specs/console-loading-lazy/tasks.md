# 實作任務 — console-loading-lazy

requirements（a7f623a）與 design（fb5b154）已核准。design 第 11 節三題，廠主都照建議。

四塊。P2 等 P1。P3、P4 不等任何一塊，彼此也不等。

| 塊 | 等誰 | 為什麼 |
|---|---|---|
| P1 先讀與後讀 | 無 | server 與前端一起改，合併後 CI 綠 |
| P2 換頁再讀 | P1 | 要用 P1 的分類與 `tasks` 事件 |
| P3 預設簡短與展開 | 無 | 只改 `src/web/load/` 與 `styles.css` |
| P4 名詞提示暫停 | 無 | 同上 |

P3、P4 都會動 `LoadingScreen.tsx`（P4 把名詞提示拆去 `Tip.tsx`）。同時開著的話，後合併的那個要先 rebase。

**不排給實作站的事：** 三塊畫面的「不跑版」「外框變黃」要真瀏覽器，寫成驗證站的證據項目，見各塊最後一條。`CONSOLE_SEED_DELAY_MS` 要不要調高是合約的事，是廠主的事，見最後「要廠主回答」。

- [x] 1. P1 先讀與後讀
- [x] 1.1 `LoadEvent` 加 `tasks`
  - `src/shared/model.ts` 的 `LoadEvent` 加 `{ type: "tasks"; tasks: Task[] }`
  - 可觀察完成狀態：`model.ts` 匯出的 `LoadEvent` 含 `type: "tasks"` 這一種；`npm run build` 過
  - _Requirements: 2.6_
  - _Boundary: P1 先讀與後讀_
  - 驗證：沒有可操作的畫面。證據指向測試
- [x] 1.2 `/api/load` 改分類
  - _偏離原計畫：讀控制台設定（`consoleInfo`）原本在串流外丟例外，現在包起來，丟了就送 `console` 的 fail 並關串流，第五件事四類都驗得到。另外用真資料再組任務清單時若丟例外，設計沒寫；照廠主退回的「標在真正壞的那一項」，送 `tasks` 的 fail（原因原文），不送 `tasks` 事件。_
  - `src/server/routes/load.ts`：`console`、`tasks`、`pulls`、`timeline` 擋住進入；`specs`、`traces`、`relations` 不擋；開始順序照 design 6.1 那張表
  - `ready` 在四類都 `done` 之後送，用空的規格檔案清單與空的動作紀錄索引（`get` 回空陣列）組任務清單
  - `specs` 與 `traces` 都 `done` 之後，用真的資料再組一次，送一次 `tasks` 事件，在 `ready` 之後；兩類在 `ready` 之前就都完成的話，`ready` 直接帶完整的，不送 `tasks` 事件
  - `specs` 或 `traces` 丟例外：送那一類的 `fail`，不關串流，不送 `tasks` 事件，串流讀到 `relations` 結束
  - 擋住進入的四類任一丟例外：送 `fail`、關串流，沿用 #119
  - 可觀察完成狀態：`load.test.ts` 用假的 `ReadSource` 驗六件事。一，讓 `listSpecFiles` 慢，`ready` 仍在 `specs` 的 `done` 之前出現。二，`tasks` 事件只出現一次、在 `ready` 之後，內容跟用同一份假資料組的 `/api/tasks` 回應一樣。三，兩類在 `ready` 之前就完成時，沒有 `tasks` 事件，`ready` 帶完整的。四，`specs` 丟例外時有該類的 `fail`、串流沒有提早結束、有 `ready`、沒有 `tasks` 事件。五，擋住進入的四類各丟一次例外，都有 `fail`、沒有 `ready`、串流關掉。六，`deriveLine` 與 `derivePlace` 餵空的規格與空的動作紀錄不丟例外（任務清單 0 筆與多筆各一個）
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.6, 2.7, 6.1, 6.2_
  - _Boundary: P1 先讀與後讀_
  - 驗證：沒有可操作的畫面。證據指向測試
- [x] 1.3 前端收 `tasks` 事件、分開兩種失敗
  - `src/web/load/useLoad.ts`：收 `tasks` 事件，換掉 `ready` 帶的任務清單；`LOAD_KEYS` 旁加 `BLOCKING: Set<LoadKey>`，值是四類擋住進入的 key；`LoadState.failed` 只在擋住進入的一類失敗時為真，不擋類的失敗只標那一行 `state === "fail"`；`percentOf` 只算擋住進入的四類
  - 首頁在 `ready` 之後就進。其他頁（規格列表、規格頁、任務頁）在這一塊先等三類不擋的都 `done` 才進；其中任一類 `fail` 就留在讀取畫面，那一行標失敗並照原文顯示原因，不進入。P2 才放寬成只等那一頁要的
  - 可觀察完成狀態：`useLoad` 測試餵假的串流，驗五件事。一，`ready` 之後收到 `tasks` 事件，狀態裡的任務清單換成事件帶的。二，不擋類 `fail` 時 `failed` 為假、那一行 `state` 是 `fail`、原因是原文。三，擋住進入的類 `fail` 時 `failed` 為真。四，`percentOf` 在四類都 `done`、不擋類還在讀時是 100。五，`App` 測試：`ready` 之後網址是 `#/task/<n>`、三類不擋還沒 `done` 時畫的是讀取畫面，三類 `done` 之後畫任務頁；網址是首頁時 `ready` 之後就畫首頁
  - _Requirements: 1.5, 2.6, 2.7, 6.1, 6.2_
  - _Boundary: P1 先讀與後讀_
  - 驗證站的證據：預覽打開首頁，錄下讀取畫面到進入首頁；再直接打開任務頁網址，錄下讀取畫面一直等到三類不擋的都讀完才進任務頁。預覽的讀取時間長短見最後「要廠主回答」

- [x] 2. P2 換頁再讀
- [x] 2.1 `neededKeys`
  - 新增 `src/web/load/pageNeeds.ts`，匯出純函式 `neededKeys(route)`：首頁回空；規格列表與規格頁回 `specs`；任務頁回 `specs`、`traces`、`relations`
  - 可觀察完成狀態：`pageNeeds.test.ts` 四種網址各一個測試，回的類跟上面一樣；函式不讀任何狀態，同一個輸入回同一個輸出
  - _Requirements: 1.5, 2.2_
  - _Boundary: P2 換頁再讀_
  - 驗證：沒有可操作的畫面。證據指向測試
- [x] 2.2 內容區依那一頁要的畫讀取畫面
  - _偏離原計畫：`only` 傳進去的是「那一頁要的、還沒 `done` 的類」（照 design 6.2 表與測試三），所以進度只算這幾類。換頁時讀取畫面放在 `.shell-main` 底下，`styles.css` 加一條 `.shell-main .loading-screen` 去掉整個視窗的高度。_
  - _偏離原計畫：`App` 測試用不關閉的串流餵事件，因為串流關掉時前端會把沒讀完的類標成斷線失敗。_
  - `src/web/App.tsx`：`ready` 之後，對 `neededKeys(route)` 逐類看 `LoadLine.state`。全部 `done` 畫那一頁；有一類沒 `done` 就在 `Shell` 的 children 畫讀取畫面；導覽列照舊
  - `src/web/load/LoadingScreen.tsx` 加 `only` 參數，只列那幾類，整體進度與已完成幾項也只算那幾類；拿掉 1.3 暫時的「等三類都 `done`」
  - 那一頁要的某一類 `fail`：那一類標失敗並照原文顯示原因，其他還在讀的照畫，寫「重新整理瀏覽器再試一次」，沒有任何會送出動作的按鈕，導覽列可以點
  - 可觀察完成狀態：`App` 測試餵 `LoadState`，驗七件事。一，網址是規格頁、`specs` 還在讀：內容區是讀取畫面、導覽列在、只列 `specs` 那一行。二，`specs` 變 `done`：畫規格頁，找不到讀取畫面。三，網址是任務頁、只有 `traces` 還在讀：只列 `traces`。四，網址是首頁、不擋的三類都還在讀：直接畫首頁。五，網址是規格頁、`traces` 還在讀但 `specs` 已 `done`：直接畫規格頁。六，要的那類 `fail`：畫面有原因原文（含 `<b>` 時照字面）、有「重新整理瀏覽器再試一次」、找不到 `button`。七，不擋類 `fail` 而網址是首頁：首頁照畫，沒有讀取畫面
  - _Requirements: 1.5, 2.1, 2.2, 2.3, 2.4, 2.5, 2.7, 6.3_
  - _Boundary: P2 換頁再讀_
  - 驗證站的證據：預覽打開首頁，進規格頁時內容區出現讀取畫面、導覽列還在，然後換成規格頁。若預覽讀得太快錄不到，在證據裡照實寫「沒錄到」，不要補假的

- [x] 3. P3 預設簡短與展開
- [x] 3.1 `currentLine` 與預設畫面
  - `src/web/load/LoadingScreen.tsx`：預設只畫整體進度（百分比與已讀秒數）、一行「正在讀的那一項」（名稱、一句說明、筆數）、名詞提示
  - 新增純函式 `currentLine(lines)`：`state === "run"` 的第一項，順序照 `LOAD_KEYS`；沒有任何一項在讀就取 `endAt` 最大的 `done` 那一項；`lines` 是空的時候回 `undefined`，畫面那一行不畫，其他部分照舊
  - 可觀察完成狀態：`currentLine` 純函式測試四個：多項在讀取第一項、一項在讀就取它、沒有在讀取最後完成的、空的回 `undefined`。畫面測試：預設的 DOM 裡看得到進度、一行正在讀、名詞提示；七行詳細列表的列不在可見的 DOM 裡
  - _Requirements: 3.1, 3.2, 3.3, 3.4_
  - _Boundary: P3 預設簡短與展開_
  - 驗證：見 3.3
- [x] 3.2 詳細列表與展開
  - 新增 `src/web/load/Details.tsx`：收起來的那一行寫「詳細　已完成幾項／共幾項」，是一個 `<button type="button" aria-expanded>`；展開之後一項一行，顯示名稱、說明、狀態、筆數、秒數，分成「擋住進入」與「進去之後再讀」兩組，後一組每行標「不擋進入」
  - 展開狀態是元件自己的 `useState(false)`，不進網址、不存任何地方。擋住進入的一類失敗時展開，之後廠主可以再收
  - 失敗原因原樣顯示，不轉成 HTML
  - 可觀察完成狀態：Testing Library 測試。一，預設 `aria-expanded` 是 `false`、列表不可見。二，點一下變 `true`、七行都在、分成兩組、後三行有「不擋進入」。三，收起來的那一行寫對「3／7」這種格式；0 項完成時寫「0／7」。四，擋住進入的一類 `fail`：沒點就是展開，原因原文在裡面（含 `<b>` 時照字面）；再點一下收起。五，把 `fetch` 換成會記錄的假的，點展開與收合都沒有呼叫
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.7, 5.8, 6.3_
  - _Boundary: P3 預設簡短與展開_
  - 驗證：見 3.3
- [x] 3.3 展開後不跑版
  - `src/web/styles.css`：列表容器有 `max-height` 與 `overflow: auto`；名稱與原因 `overflow-wrap: anywhere`，原因那一格另有 `max-height` 與 `overflow: auto`；flex 容器的子項有 `min-width: 0`。版面照 `ui/loading.html`
  - 可觀察完成狀態：`styles.css` 裡這幾條規則都在（用讀檔的測試比對選擇器與屬性）。jsdom 量不到版面，所以「不跑版」不是這一條的完成狀態
  - _Requirements: 5.5, 5.6_
  - _Boundary: P3 預設簡短與展開_
  - **要有人補（驗證站的證據）：** 預覽打開首頁、展開詳細列表，錄下很多筆與失敗兩種展開後，版面沒有撐破視窗、橫向沒有捲軸。預覽裡錄不到失敗的話，證據指向 3.2 的測試，並照實寫

- [x] 4. P4 名詞提示暫停
- [x] 4.1 `Tip` 與暫停的節奏
  - 新增 `src/web/load/Tip.tsx`，從 `LoadingScreen.tsx` 拆出名詞提示，常數 `TIP_MS = 6000`、`TIP_GRACE_MS = 1000`，計時走一個可注入的時鐘
  - 三個停住的來源：游標在卡片上、鍵盤聚焦在卡片或暫停鍵上、暫停鍵按下去。任一成立就停，倒數條停在現在的位置
  - 三個都放開：等一秒，換下一則，下一則從完整六秒起算。等的那一秒內又有來源成立：回到停住，不換
  - 沒有暫停也一直換：六秒換一則
  - 名詞定義讀不到（`glossary.phase !== "ok"` 或沒有條目）：整張卡不畫，其他部分照舊
  - 可觀察完成狀態：假時鐘的 Vitest 測試，每一條一個：一，不碰它，滿六秒換下一則。二，游標移到卡片上，過十秒仍是同一則。三，鍵盤聚焦，過十秒仍是同一則。四，按暫停鍵，過十秒仍是同一則；再按一次放開。五，游標移開：過 999 毫秒還是同一則，滿 1000 毫秒換下一則，再過 5999 毫秒仍是這一則，滿 6000 毫秒才換下一則。六，游標與暫停鍵同時成立，只放開游標不換；兩個都放開才開始等一秒。七，等的那一秒內游標又移上來：不換。八，只有一則名詞時不換也不報錯。九，`useGlossary` 回 `unreadable` 或沒有條目：找不到那張卡，其餘部分在
  - _Requirements: 4.1, 4.2, 4.4, 4.5, 4.9_
  - _Boundary: P4 名詞提示暫停_
  - 驗證：見 4.3
- [x] 4.2 暫停鍵與視覺提示
  - _偏離原計畫：暫停鍵用 Mantine 的 `UnstyledButton`（渲染出來還是 `<button type="button">`），因為 `noDefaultControls.test.ts` 禁止直接寫 `<button>`。_
  - _偏離原計畫：任務寫「可見文字是空的」又寫「內容只有圖示」，兩句不能同時成立；照後者，測試驗內容只有 ▮▮／▶、沒有中文字。_
  - _偏離原計畫：停住的 class 加在 `.loading-screen .tip` 底下（`held`、`grace`），倒數條在等的那一秒也停住，照 `ui/loading.html`。_
  - 暫停鍵是 `<button type="button" aria-pressed aria-label="暫停名詞提示">`，內容只有圖示（▮▮，按下去之後是 ▶），沒有說明文字，不呼叫 `fetch`
  - 停住時：卡片外框加 class、圖示換成 ▶、倒數條用 `animation-play-state: paused`。卡片裡不放說明怎麼暫停的文字
  - 第幾則的小圓點，由目前的索引與總數算
  - `prefers-reduced-motion` 時倒數條不動畫，改成靜態；換則照常
  - 可觀察完成狀態：Testing Library 測試。一，暫停鍵有 `aria-label`、可見文字是空的。二，按下去 `aria-pressed` 變 `true`、卡片有停住的 class、圖示變 ▶；再按變回來。三，把 `fetch` 換成會記錄的假的，按暫停鍵沒有呼叫。四，卡片的文字裡找不到「暫停」「停止」「移過去」這幾個字（名詞定義內文本身含這些字時除外，測試餵不含這些字的假名詞）。五，`styles.css` 裡有 `prefers-reduced-motion` 的規則並把倒數條的動畫關掉
  - _Requirements: 4.3, 4.6, 4.7, 4.8, 6.3_
  - _Boundary: P4 名詞提示暫停_
  - 驗證：見 4.3
- [x] 4.3 看得出來停住
  - 可觀察完成狀態：jsdom 看不到顏色與動畫，所以這一條不是實作站的完成狀態，也不是單元測試
  - **要有人補（驗證站的證據）：** 預覽打開首頁，錄下游標停在名詞提示上：外框變黃、圖示變 ▶、倒數條停住；移開之後倒數條停著，約一秒後換下一則並從滿的開始。錄不到讀取畫面的話（讀太快），證據照實寫「沒錄到」，不要補假的
  - 證據：PR #152 的 `2-hover-held.png`（外框變黃、▶、倒數條停住）、`4-grace-300ms.png`、`5-after-grace-next.png`（移開後停一下再換下一則）。Claude 在對話裡看過，2026-12-06
  - _Requirements: 4.3, 4.4_
  - _Boundary: P4 名詞提示暫停_

## 要廠主回答

| # | 事 | 工人的建議 | 廠主回 |
|---|---|---|---|
| 1 | 先讀變短之後，預覽裡讀取畫面停的時間更短，驗證站可能錄不完整。要不要把 `.factory/contract.json` 的 `CONSOLE_SEED_DELAY_MS` 從 40 調高。這是合約，不是實作站能改的 | P1 合併之後看證據錄到多少，不夠再調，不要現在猜一個數字 | **不調。** 「重點是在UI沒跑版 以及最終有load到100% 即可 中間只是過渡 確保最大值數字是正確的 然後都有跑到最大數字 中間他每一秒跑幾個 我根本不在乎」（2026-12-06）。讀取畫面的證據看三件事：不跑版、最後到 100%、每一項跑到正確的最大筆數 |
