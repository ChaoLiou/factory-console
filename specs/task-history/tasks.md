# 實作任務 — task-history

來源任務：#176。需求與設計都已核准。依賴順序：H1 → H2、H3 → H4。H3 排在 H4 之前，H4 是第一個要錄畫面的塊。

每一塊合併之後 CI 還是綠的：H1 加選填欄位；H2 是沒人呼叫的純函式；H3 只加資料與檢查；H4 把它們接起來。

整件事沒有實作站做不到的項目：沒有二進位檔、沒有 `.factory/` 的改動、沒有 `fac-*` 的改動。要真瀏覽器才看得到的部分寫成驗證站證據，不用核取方塊。

- [x] 1. H1 關閉時間
- [x] 1.1 `Task` 多一個 `closed_at`
  - `src/shared/model.ts` 的 `Task` 只加選填的 `closed_at?: string`，不動既有欄位
  - `src/server/routes/read.ts` 的 `toTask` 從 `IssueRef.closed_at` 填它
  - `docs/tech-spec.md` 資料模型 `Task` 那一列加 `closed_at`
  - 可觀察完成狀態：`read.test.ts` 有兩筆斷言：關閉的任務，`/api/tasks` 回的那一筆有 `closed_at` 且等於來源給的；開著的任務沒有 `closed_at` 這個欄位。`npm test`、`npm run build` 照樣過，既有測試裡手寫的 `Task` 一個都沒改
  - _Requirements: 1.4, 4.6_
  - _Boundary: H1 關閉時間_

- [x] 2. H2 脈絡推導
- [x] 2.1 `buildThreads`
  - 新增 `src/web/history/threads.ts`：型別 `HistoryTask`、`HistoryEntry`、`Thread`、`HistoryView`，與 `buildThreads(tasks, relations)`，規則照 design 第 6 節 H2 的十一個步驟
  - 內文只取第一行、去 BOM 與 `\r`、用 `^衍生自 #([1-9][0-9]{0,8})[ \t]*$` 比對，只取那一個數字
  - 新增 `threads.test.ts`
  - 可觀察完成狀態：測試涵蓋並通過下列每一種輸入，各有一條斷言：只有開著的任務 → `empty`；關係 `loading` → `loading`；`no-credential`、整個請求 `failed`、任一筆已關閉任務 `unreadable` → `flat` 且任務照列、沒有 `threads`；開著的任務 `unreadable` 時不影響；主單帶三張子單；沒有子單的主單；子單的主單還開著 → 它是起點且 `open_parent` 有值；子單的子單 → 掛在最上層主單底下；父任務成環不迴圈；衍生鏈三層 → 同一條脈絡且 `depth` 為 0、1、2；來源是子單 → 接到它的主單；來源開著或不在清單 → 起點、`derived_here` 為 `false`；互相衍生、自己衍生自自己、衍生自自己的子單 → 不迴圈、`cut` 為 `true`；內文第二行、行中間、「衍生自 #5 並且 #6」、空內文 → 都沒有來源；第一行帶 `\r` → 有來源；脈絡排序與日期範圍；沒有 `closed_at` 時日期是 `null` 且排最後
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.8, 1.9, 2.1, 2.2, 2.4, 2.5, 2.6, 2.7, 4.3, 4.4, 4.5_
  - _Boundary: H2 脈絡推導_
- [x] 2.2 `filterThreads`
  - 新增 `src/web/history/filter.ts`：`filterThreads(threads, query, kind)`，規則照 design 第 6 節 H2 的表
  - 新增 `filter.test.ts`
  - 可觀察完成狀態：測試涵蓋並通過：標題命中、編號命中（含開頭的 `#`）、不分大小寫；命中的子單 → 它的主單與衍生祖先在結果裡且 `matched` 為 `false`；類型四種各一筆，加保留規則；沒有命中 → 空陣列；`query` 空且 `kind` 為 `null` → 回傳的就是傳進來的同一個 `threads`（`===`）；函式在測試裡把 `fetch` 換成會丟例外的情況下照樣跑完
  - _Requirements: 3.1, 3.2, 3.3, 3.5, 3.6_
  - _Boundary: H2 脈絡推導_

- [x] 3. H3 初始資料
- [x] 3.1 補合成的已關閉任務
  - `seed/issues.json` 補合成的已關閉任務，標題以「範例：」開頭，每筆有 `closed_at`，關係用既有的 `relations` 欄位，衍生自寫在內文第一行
  - 涵蓋六種：主單帶三張以上子單（其中一張標題很長）；沒有子單的主單；三張主單依序衍生；衍生自一張開著的任務；只有一筆的脈絡；已關的子單而主單開著。另加一條三張子單的脈絡
  - 內文不從真實任務複製
  - 可觀察完成狀態：`seed/issues.json` 讀得出上面六種各至少一筆，每一筆新增的已關閉任務有 `closed_at`，標題都以「範例：」開頭，而且全是合成的
  - _Requirements: 5.2, 5.3_
  - _Boundary: H3 初始資料_
- [x] 3.2 `seed-verify` 檢查六種形狀，修受影響的測試
  - `scripts/seed-verify.mjs` 檢查六種形狀各至少一筆
  - 補完初始資料之後，因新增的已關閉任務而變紅的既有測試一併改，改法是從 `seed/` 讀，不寫死數字（`docs/tech-spec.md` 測試慣例）
  - 可觀察完成狀態：`npm run seed:verify` 過；把其中一種形狀從初始資料拿掉時它會失敗並說缺哪一種（測試有一條這樣的斷言）；`npm test`、`npm run build`、`npm run check:secrets` 照樣過；首頁與規格頁的既有測試沒有寫死已關閉任務的筆數
  - _Requirements: 4.6, 5.2, 5.3_
  - _Boundary: H3 初始資料_
  - 驗證：沒有可操作的畫面。證據指向 `seed:verify` 與測試

- [x] 4. H4 頁面
- [x] 4.1 路由與讀取條件
  - `src/web/route.ts` 認 `#/done`（可帶結尾斜線），回 `{ page: "done" }`；其他網址的解析不變
  - `src/web/load/pageNeeds.ts` 的 `neededKeys` 對 `done` 回 `["relations"]`
  - `src/web/App.tsx` 加 `done` 的分支：關係沒讀完，內容區畫既有的讀取畫面，導覽與外框照舊；讀完畫 `History`
  - 可觀察完成狀態：`route.test.ts` 斷言 `#/done`、`#/done/` 解析成 `{ page: "done" }`，`#/doneX` 不是；`pageNeeds.test.ts` 斷言 `done` 回 `["relations"]` 而既有三種頁不變；畫面測試斷言關係還在讀時 `#/done` 畫讀取畫面、不畫表格
  - _偏離原計畫：`src/web/nav/navModel.ts` 的 `switch` 要窮盡，加了 `done` 一格（不亮任何導覽項，麵包屑「首頁 / 已完成」）。不是導覽上的「已完成」入口，首頁沒有加連結_
  - _Requirements: 1.1, 4.2_
  - _Boundary: H4 頁面_
- [x] 4.2 脈絡表與來龍去脈欄
  - 新增 `src/web/history/History.tsx`、`ThreadTable.tsx`、`Context.tsx`，與 `src/web/styles.css` 裡這一頁的樣式
  - 每條脈絡一個 `<details>`，初始只有最新的一條展開並被選中；點 `summary` 切換收合並把這條設成被選的
  - 標題列：幾張主單、幾張子單、最早到最晚的關閉日期（UTC 日期，取 ISO 字串前十個字，沒有就「—」）
  - 主單與縮排的子單；編號是 `<a href="#/task/N">`；衍生主單標「衍生自 #N」；來源不在這一頁的標「不在這一頁」；起點的子單標「主單 #P 還開著」；沒有子單的主單沒有縮排與「張子單」
  - `Context` 依關閉時間舊到新列出被選那條的主單，「為什麼」用固定句型：起點、衍生自 #N（來源標題）、衍生自 #N，不在這一頁、衍生自 #N，但形成環，在這裡斷開。不放任何內文的字
  - `flat` 畫一行「關係讀不到」或「沒有憑證，讀不到關係」加平的已關閉清單，沒有縮排與收合；`empty` 畫「還沒有已完成的任務」，沒有 `<table>`
  - 只用 `<a>`、`<details>`、`<input>`、`<select>`，不用 `<button>`
  - 可觀察完成狀態：`history.test.tsx` 斷言並通過：用 `seed/` 或假資料畫出頁面，每條脈絡有一個 `<details>`，初始只有一個 `open`；點另一條的 `summary` 後它的 `open` 切換、來龍去脈欄換成那一條；編號的 `href` 是 `#/task/N`；沒有子單的主單沒有「張子單」；`flat` 與 `empty` 各有那一行字、沒有 `<table>`；每一列「為什麼」只含編號與標題，內文裡的任意字不出現在畫面；新檔案的原始碼掃描沒有 `<button>`、`fetch`、`localStorage`
  - _偏離原計畫：`src/web/noDefaultControls.test.ts` 不准直接寫 `<input>`、`<select>`、`<table>`、`<ul>`、`<ol>`。改用 Mantine 的 `TextInput`（`type="search"`）、`NativeSelect`、`Table`、`List`，畫出來的元素一樣；來龍去脈欄不用 `<ol>`，用 `<div>`_
  - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2.2, 2.3, 2.5, 4.1, 4.2, 4.4, 4.5_
  - _Boundary: H4 頁面_
- [x] 4.3 搜尋與類型篩選
  - `History.tsx` 加一個搜尋框（`<input type="search">`）與類型下拉（`<select>`：全部加四個類型）。狀態只在這一頁，不進網址、不存
  - 篩出來的每一條脈絡一律展開；自己收合的狀態另存一份，清掉搜尋後還原
  - 新增 `Mark.tsx`，把標題裡命中的字包進 `<mark>`，以文字輸出
  - 保留但沒命中的任務畫得淡一點；沒有命中時整頁換成「沒有符合的已完成任務」，沒有 `<table>`
  - 被選的脈絡被篩掉時，來龍去脈欄改畫篩出來的第一條；來龍去脈欄不受篩選影響
  - 可觀察完成狀態：`history.test.tsx` 斷言並通過：輸入標題的一段字，只剩命中的與它們的保留，命中的字在 `<mark>` 裡；輸入裡帶 `<b>` 之類，畫面上是字面文字不是元素；命中子單時它的主單在、所在脈絡 `open`；選一個類型後只剩那個類型加保留；沒有命中時是那一行字、沒有 `<table>`；清掉之後畫面與一開始的一模一樣，包括先前自己收合的那一條仍是收合；整段過程把 `fetch` 換成會丟例外的，一次都沒被呼叫
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_
  - _Boundary: H4 頁面_
- [x] 4.4 證據與收尾
  - `docs/tech-spec.md` 在目錄結構一節沒有新增路由，不改；如果 `src/web/history/` 該提，加一列
  - 在 PR 寫下目前任務數與 `#/done` 實際載入秒數（design 第 11 節第 3 題）
  - 可觀察完成狀態：`npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 全過；PR 內文有任務數與載入秒數
  - 驗證站證據：預覽打開 `#/done`，亮暗各錄一份：完整脈絡表與來龍去脈欄；點另一條脈絡的標題；搜尋框輸入標題的一段字；搜尋命中一張子單；選一個類型；搜尋沒有命中
  - 驗證站證據：`seed/` 裡的六種形狀都在畫面上看得到，包括起點是子單且標「還開著」、衍生自開著的任務標「不在這一頁」
  - 驗證站證據：容許清單維持空，逐像素比對連錄兩次一樣
  - _Requirements: 4.6, 5.1, 5.4_
  - _Boundary: H4 頁面_
