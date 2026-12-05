# 實作任務 — console-pipeline

來源任務：#58。需求與設計都已核准。一個 Boundary 一筆子任務，依序：B1 → B2 → B3 → B4 → B5 → B6。

與 design 的一處差異：design 第 5 節把 `seed/now.txt` 放在 B3。B1 合併後 seed 模式沒有它就起不來，預覽與 CI 會紅，所以移到 B1（1.1）。

截圖與錄影不是實作站的完成狀態。每一塊要的畫面證據寫在「驗證站的證據」，由驗證站在預覽裡錄。

- [x] 1. B1 位置推導
- [x] 1.1 `Place` 型別與 `Console.now`
  - `src/shared/model.ts` 加 `Box`、`TaskState`、`Place`；`Task` 加 `place: Place | null`；`Console` 加 `now: string`
  - seed 模式的 `now` 讀 `seed/now.txt`，讀不到或不是 ISO 8601 就啟動失敗。這一塊同時新增 `seed/now.txt`，B3 不再新增
  - github 模式的 `now` 是處理請求的時間
  - 可觀察完成狀態：`CONSOLE_SOURCE=seed` 下 `GET /api/console` 回的 `now` 等於 `seed/now.txt` 那一行；把那一行改成 `abc` 時 server 起不來，錯誤訊息寫出檔名。兩種情況各有一條測試
  - _Requirements: 3.5, 11.4_
  - _Boundary: B1 位置推導_
- [x] 1.2 讀派工結果與組簽名
  - 新增 `src/server/local/dispatch-outcome.ts`：讀 `.factory/dispatch-outcome.json`，seed 模式讀 `seed/dispatch-outcome.json`。檔案不在或壞掉回空的，不丟錯
  - 加一支組簽名的函式，規則照 `dispatch.py` 的 `signature()`
  - 可觀察完成狀態：測試裡同一組資料，組出來的簽名丟進 `parseSignature` 拆回原本的標籤、phase、三道記號；`dispatch-outcome.json` 不存在時讀出空物件的測試通過
  - _Requirements: 3.1_
  - _Boundary: B1 位置推導_
- [x] 1.3 `place.ts`：框、狀態、等多久的起點
  - 照 design B1 的框決定表（11 列）、狀態表（3 列）、跑中規則、`since` 表寫
  - `routes/read.ts` 的 `toTask` 在 `deriveLine` 之後填 `place`；關掉的任務填 null
  - 可觀察完成狀態：`place.test.ts` 對框決定表每一列各有一筆通過，另有四條邊界條件（兩個狀態標籤、`ui-branch` 加 `fac-needs-spec`、派工檔讀不到、`spec.json` 壞掉）各一筆；跑中規則四種情況各一筆；`GET /api/tasks` 回的每一筆開著的任務都有 `place`
  - _偏離原計畫：框決定表第 11 列對到的標籤不在派工表的站裡（表外的標籤）時，design 沒寫放哪。放「異常」，因為 `Box` 沒有別的格子可放且不能猜。沒有對應的測試列，因為 design 沒有這一種情況_
  - _偏離原計畫：`LineContext` 的 `dispatchOutcomes` 是選填，既有測試不用改；`AppOptions` 加選填的 `now`，seed 模式由 `main.ts` 讀 `seed/now.txt` 注入_
  - _Requirements: 1.6, 1.7, 3.1, 3.3, 3.4, 3.5, 3.6, 3.7_
  - _Boundary: B1 位置推導_

- [x] 2. B2 名詞定義
- [x] 2.1 解析 `CONTEXT.md` 與 `CLAUDE.md`
  - 新增 `src/server/glossary/glossary.ts`，照 design B2 的解析規則
  - 來源路徑只用設定的 `local_path`（github）或控制台自己的 repo 根目錄（seed），固定檔名，不接受請求帶來的路徑
  - 可觀察完成狀態：測試用寫在測試裡的片段，驗到 `### 站 (station)` 解析成「站」與「station」兩個詞、同一條定義；`_避免_` 那一行不在定義裡；`` `fac-review-clean` ／ `fac-review-flagged` `` 拆成兩個詞；同一個詞兩份都有時 `source` 是 `CONTEXT.md`
  - _Requirements: 9.4_
  - _Boundary: B2 名詞定義_
- [x] 2.2 `GET /api/glossary`
  - 每一次請求重讀，不快取
  - 可觀察完成狀態：路由測試三條 —— 兩份都在回 `status: ok` 且 `missing` 是空的；拿掉 `CLAUDE.md` 回 `ok` 且 `missing` 是 `["CLAUDE.md"]`；兩份都拿掉回 `status: unreadable` 加原因。CSP 標頭在這支路由上照樣是 `default-src 'self'`
  - _Requirements: 9.4, 9.6, 10.4_
  - _Boundary: B2 名詞定義_

- [x] 3. B3 初始資料
- [x] 3.1 補 `seed/` 到 Requirement 11 的涵蓋
  - 照 design B3 加合成的任務、PR、規格、派工紀錄、派工結果。不從真實任務複製
  - 實作框的任務數要多過 design B6 寫死的那一框的筆數上限（照 `ui/pipeline.dc.html`：6）
  - 可觀察完成狀態：`npm run seed:verify` 通過；`CONSOLE_SOURCE=seed` 下 `GET /api/tasks` 裡，三排各至少一筆、`place.box` 是「實作」的至少 7 筆、`running` 與 `queued` 各至少一筆、`now - since` 超過一天與介於 4 小時到一天的 waiting 各至少一筆、規格關卡、審查關卡、驗證關卡、補資訊、畫面分支各至少一筆 waiting —— 這些由 3.2 的檢查涵蓋
  - _偏離原計畫：現有 seed 已有 9 筆實作框的任務、跑中與排隊，缺的只有畫面分支與等 4 小時到一天的 waiting，所以只新增 #124（`ui-branch`，`now` 之前 9 小時）與 `dispatch-outcome.json` 兩筆（讓 #103、#114 的那一輪結束，不被當成跑中）。其餘照舊_
  - _偏離原計畫：`seed-verify.mjs` 是純 JS，不能引 `place.ts`，所以那裡放簡化版的推導；另在 `routes.place.test.ts` 加一條用真的路由對同一組條件，兩邊不一致時會有一邊紅_
  - _Requirements: 11.1, 11.2, 11.3_
  - _Boundary: B3 初始資料_
- [x] 3.2 `seed-verify` 加 Requirement 11 的檢查
  - 上一條列的每一項，`scripts/seed-verify.mjs` 各一條檢查
  - 可觀察完成狀態：`seed-verify.test.mjs` 對每一項各有一個「拿掉那一筆就失敗、訊息寫出缺哪一項」的測試
  - _Requirements: 11.2, 11.3_
  - _Boundary: B3 初始資料_

- [x] 4. B4 詳細頁
- [x] 4.1 共用小元件：`Heading`、`StateIcon`、`AgeBadge`
  - `Heading` 的 `title` 與 `sub` 都必填
  - `StateIcon` 三種狀態各一個圓形圖示加文字；`AgeBadge` 三種顏色加文字，`since` 是 null 寫「不知道等多久」
  - 可觀察完成狀態：測試驗到每一種狀態都同時有圖示與文字；`AgeBadge` 在 25 小時、5 小時、1 小時、null 四種輸入下的文字與 class；三種顏色在亮與暗兩種模式下的對比測試通過
  - _偏離原計畫：AgeBadge 的淺橘底在亮色模式下一開始用 `#ffe8cc`，與灰底的亮度比只有 1.002，對比測試紅了，改成 `#ffc078`。不是設計問題，是色值要調_
  - _Requirements: 3.1, 3.2, 3.5, 3.6, 3.7, 7.1, 7.2, 7.3, 7.5, 7.6, 7.7_
  - _Boundary: B4 詳細頁_
- [x] 4.2 路由與詳細頁骨架
  - `route.ts` 加 `#/task/<編號>`；不合法或找不到寫「找不到 #N」加「回產線」
  - 照 design B4 由上到下九個區塊，每一個標題用 `Heading`
  - 「各站做過的事」一站一個分頁，內容用 `StationPanel`，傳 `actions={false}`；`StationPanel` 預設維持 `true`
  - 「走過的路」照 design B4，不用 React Flow
  - 容器那一塊只寫「容器狀態與 log 在 #59」，不打任何 API
  - 可觀察完成狀態：測試驗到 `#/task/107` 畫出九個區塊、`#/task/abc` 與 `#/task/99999` 畫出「找不到」；退回過的任務「走過的路」有一個「退回後」的方塊、副標題寫「退回 1 次」；沒走過的站分頁寫沒走過；沒有 PR 的任務 PR 卡寫沒有；首頁（`#/`）的測試全部照舊通過
  - _偏離原計畫：`line.edges` 是加總過的（只有從哪到哪、幾次），沒有順序，design 寫的「照 edges 走過的順序」排不出來。改成從入口出發，把每一條走過的路用掉一次（歐拉路徑）還原順序。停靠點（`fac-needs-info` 等）不畫方塊，連續重複的站只留一個。「N 站」每一站只算一次，「退回 M 次」的 M 照 design 是重複出現的次數，所以 seed 的 #112（兩輪退回）寫「退回 4 次」_
  - _偏離原計畫：`Route` 的 task 多一個 `raw`（網址裡原本的字），不合法的編號才寫得出「找不到 #abc」。`number` 不合法時是 null_
  - _偏離原計畫：design 第 9 區塊裡「工廠底層」屬於 B5。九個區塊要畫滿，所以先放一個只有標題與副標題的空區塊，B5 換掉它_
  - _偏離原計畫：design 說 `StationPanel` 唯一的改動是 `actions`。另外把 `Notes` 加了 `export`，驗證關卡的「現在」要用它畫證據（含冒充證據的標記），不重寫一份_
  - _偏離原計畫：分頁用 Mantine 的 `Tabs`（`noDefaultControls` 擋直接寫 `<button>`）；「走過的路」用 Mantine 的 `List`，同一條規則擋 `<ol>`_
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.6, 6.1, 6.7, 6.8, 6.9, 6.10, 6.11, 6.12, 6.13, 6.14, 6.15, 7.1, 7.4_
  - _Boundary: B4 詳細頁_
- [x] 4.3 「現在」與按鈕
  - 照 design B4「現在放什麼」那張表放內容與按鈕；`StepBack` 每一框都在最下面
  - 按鈕元件原樣用，不改內部
  - 可觀察完成狀態：測試對表的每一列各一筆 seed 任務，數詳細頁上每一個動作按鈕的名字：該有的有、每一個只出現一次；實作、上線、監控只有「退回上一個標籤」；規格關卡的核准按鈕旁有那一道文件全文；驗證關卡沒有證據的 PR 沒有合併按鈕、有證據的證據是展開的；按下按鈕送出的請求路徑與 body 跟改版前首頁同一顆按鈕的測試相同；送出失敗不顯示成功
  - _偏離原計畫：seed 裡審查關卡那筆（#109）沒有 PR、驗證關卡那筆（#110）證據算數但 CI 不是綠的、上線與監控兩框是空的。測試對「有 PR」「沒證據」「CI 綠」「上線」「監控」這幾列，從 seed 的任務複製再改欄位，不動 seed（那是 B3 的範圍）_
  - _偏離原計畫：規格關卡的文件由詳細頁自己讀：先 `GET /api/specs` 找來源任務是這一筆的功能，再 `GET /api/specs/<name>`。核准與退回成功後整頁重讀，與其他按鈕一致_
  - _Requirements: 5.2, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 6.2, 6.3, 6.4, 6.5, 6.6, 10.1, 10.3_
  - _Boundary: B4 詳細頁_
  - 驗證站的證據：規格、審查、驗證、補資訊四種「現在」各一張截圖

- [x] 5. B5 工廠底層
- [x] 5.1 `FactoryPanel` 與 `InfoButton`
  - 照 design B5：預設收起來、六列、現在與下一個 skill 的推法、誰在動
  - 下一個 skill 沿 `REQUIRED_EDGES` 往前一步，對到停靠點（`fac-needs-info` 等）的不算，只列站的 skill
  - `InfoButton` 是 `<button aria-expanded>`；定義從 `useGlossary` 查，查不到寫「這個詞還沒有定義」，讀不到寫原因
  - 可觀察完成狀態：測試驗到預設收起來且收起來時「現在」區塊的按鈕位置不變；展開後六列；`fac-needs-decision` 的現在的 skill 寫「等廠主決定」；`fac-triage` 的下一個 skill 寫「fac-spec 或 fac-implement」；沒有狀態標籤的那一列寫「沒有」；用鍵盤 Enter 開、再按一次關；glossary 回 `unreadable` 時其他五列照畫；展開、收起、點 i 時攔到的 `fetch` 只有 `/api/glossary`
  - _偏離原計畫：前端拿不到派工表，design 沒寫「現在的 skill」的備註從哪來。skill 名從 `line.stations[].skill` 取，派工表 skill 是 None 的四個標籤的備註抄成 `factoryRows.ts` 的 `NOTE_OF_NO_SKILL`，`factoryRows.test.ts` 對照 `.factory/dispatch.py`，兩邊不一致時會紅。沒有加 API 或改 `Task` 型別_
  - _偏離原計畫：design 的檔案計畫沒列 `factoryRows.ts`（六列的純函式）。「下一個 skill」直接 import `server/line/paths.ts` 的 `REQUIRED_EDGES`，不另存一份_
  - _偏離原計畫：`detail.test.tsx` 的 `names()` 數整頁的按鈕，「工廠底層」的開關進來後那幾條會多算一顆。改成與 tab 一樣排除它，其餘斷言不動_
  - _偏離原計畫：Testing Library 沒裝，照 `detail.interact.test.tsx` 的做法用 jsdom 加 `act`。「Enter 開關」測的是它是原生 `<button>` 並且 click 會切換，jsdom 不會把 Enter 轉成 click_
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 9.1, 9.2, 9.3, 9.5, 9.6, 9.7_
  - _Boundary: B5 工廠底層_
  - 驗證站的證據：收起、展開、點開一個 i 各一張截圖

- [x] 6. B6 產線圖首頁
- [x] 6.1 `layout.ts`
  - 寫死每一框的位置、大小、筆數上限，數字照 `ui/pipeline.dc.html`
  - 可觀察完成狀態：`layout.test.ts` 驗到除了「異常」以外每一個 `Box` 都有一格；待決定面積最大；規格關卡與實作大於審查關卡；審查關卡大於入口、分辨、審查、驗證、上線、監控；三排的 y 範圍不重疊
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_
  - _Boundary: B6 產線圖首頁_
- [x] 6.2 `PipelineMap` 與 `StationList`，換掉首頁
  - 照 design B6：框裡排序、「＋N 筆」、橘色底、每一站的圖示、SVG 的線、異常那一條、「關掉的 N 筆」
  - _偏離原計畫：首頁不再畫 `Waiting`、`BlockedGraph`、`LineView`，也不再收 `relations`；側欄三個錨點（`#waiting`、`#open`、`#closed`）改指現況列、產線圖、關掉的那一區，`Shell` 不動。「規格」連結留著，因為 `entry.test.tsx` 還在驗它。圖上與清單的按鈕用 `UnstyledButton`，因為 `noDefaultControls.test.ts` 禁止裸 `<button>`。「不做」框 cap 為 0，不畫「＋N 筆」，點框名列出。窄框的狀態文字只留給讀屏器。_
  - 每一筆任務是 `<a href="#/task/<編號>">`，圖上沒有動作按鈕；首頁只留「開新任務」與「跑一輪派工」
  - 改 `Home.test.tsx` 對應新首頁
  - 可觀察完成狀態：用 seed 資料的測試驗到：每一筆開著的任務出現在 `place.box` 那一框或那一框的清單裡；框內順序是 running、waiting（`since` 早的在上）、queued；實作框出現「＋N 筆」且 N 等於多出來的筆數；點它在圖下面列出那一框全部任務；有 waiting 的框帶橘色底的 class 且副標題寫「N 筆等你」；首頁的動作按鈕只有那兩顆；關掉的任務不在圖上、點「關掉的 N 筆」列得出來；點一筆任務 hash 變成 `#/task/<編號>`；`npm test`、`npm run build`、`npm run check:secrets` 通過
  - _Requirements: 1.6, 1.8, 1.9, 2.7, 2.8, 3.3, 3.4, 3.8, 3.9, 4.1, 4.5, 5.1, 5.3, 7.1, 7.4, 7.5, 7.6, 7.7, 10.2, 10.5, 10.6, 10.7_
  - _Boundary: B6 產線圖首頁_
  - 驗證站的證據：產線圖全圖、點「＋N 筆」、點一筆進詳細再回產線；深色模式全圖一張

## 要廠主回答

無。design 第 11 節第 2、3 題（派工被殺掉、skill 名稱沒有定義）不在這一筆的子任務裡：一個要改共用層，一個要廠主決定改不改 `CONTEXT.md`。
