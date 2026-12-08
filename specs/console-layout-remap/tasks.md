# 實作任務 — console-layout-remap

來源任務：#280。依據 `requirements.md` 與 `design.md`（兩份都已核准）。

拆法：每一個 Boundary 一筆子任務。依賴順序 1 → 2 → 3 → 4、5、6。塊 4、5、6 互相獨立。設計的塊 7（驗證站證據）不是 code，沒有核取方塊，寫成塊 3 至 6 各自的「驗證站證據」。

**初始資料：** 不需要新的一塊。`seed/standing.json` 的 `waiting_min` 已保證開著且等廠主的任務至少三筆（design 第 9 節），塊 3 只加測試，不改 `seed/`。

每一塊合併之後，`npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 都要過。

- [x] 1. 路由與清單模型
- [x] 1.1 路由加 `decide`
  - `src/web/route.ts` 加 `decide` 路由，網址 `#/decide/<編號>`；`src/web/load/pageNeeds.ts` 的 `decide` 要 `specs`、`traces`、`relations`
  - `App` 在決定頁畫塊 3 之前，先把 `decide` 畫成同一筆的現有任務詳細頁
  - 可觀察完成狀態：測試顯示 `#/decide/12` 解析成 `{ page: "decide", number: 12, raw: "12" }`；`#/decide/abc`、`#/decide/0`、`#/decide/` 與壞的百分比編碼都解析成 `number: null` 並保留 `raw`；`#/decide/12` 在 `App` 裡畫出 #12 的詳細頁，沒有拋錯
  - _Requirements: 3.1_
  - _Boundary: 路由與清單模型_
- [x] 1.2 決定清單與前後筆
  - 新增 `src/web/decide/queue.ts`：`decisionQueue`、`neighbours`、`oldestWaiting`、`navCount`
  - 可觀察完成狀態：測試顯示 `decisionQueue` 的順序與右欄清單用的 `waitingTasks` 加 `sortInBox` 完全相同；`neighbours` 在第一筆時 `prev` 是 `null`、最後一筆時 `next` 是 `null`、只有一筆時兩個都是 `null` 而 `total` 是 1、編號不在清單時 `index`、`prev`、`next` 都是 `null`；`oldestWaiting` 在沒有任務等廠主時回 `null`；`navCount` 對 0 回 `null`、1 回 `"1"`、99 回 `"99"`、100 回 `"99+"`
  - _Requirements: 2.2, 2.3, 2.4, 2.9, 2.10, 3.8, 3.9, 3.10_
  - _Boundary: 路由與清單模型_
- [x] 1.3 導覽模型改四格與新麵包屑
  - `src/web/nav/navModel.ts` 的 `current` 改成四格（產線、等你決定、已完成、規格），麵包屑改成「產線 / 框 / #編號」
  - 可觀察完成狀態：測試對每個路由顯示 `current`：`home` 是產線、`decide` 是等你決定、`task` 是無、`done` 是已完成、`specs` 與 `spec` 是規格；`decide` 的麵包屑最後一段是「#編號 · 看任務詳細」；任務已關掉或找不到時麵包屑只有「產線 / #編號」；沒有 `place` 時省略框那一段
  - _Requirements: 2.1, 2.5, 2.6, 2.7, 2.11, 2.12, 3.11, 4.5_
  - _Boundary: 路由與清單模型_
- 驗證：沒有可操作的畫面。證據指向測試。

- [x] 2. 外殼
- [x] 2.1 頂端一條與主導覽
  - 新增 `src/web/nav/TopBar.tsx`，改 `Shell.tsx`、`nav/NavBar.tsx`、`App.tsx`：拿掉 `aside.shell-side`，每一頁（包括讀取中）畫同一條
  - 頂端七樣依序：標題、主導覽、repo、憑證標記、更新時間、跑派工、開新任務
  - 「等你決定」的筆數用 `waitingTasks(tasks).length`，不用 `useGateWatch.pendingCount`
  - 憑證標記沒有憑證時寫「沒有憑證，按鈕不會送出」
  - 更新時間：首頁用 `UpdatedAt`；其他頁寫「HH:MM 更新」，不寫「每 N 秒重讀」
  - 窄視窗換行，不橫向捲動
  - 可觀察完成狀態：測試顯示任何路由下 DOM 裡都沒有 `aside.shell-side`；頂端那一條有上述七樣；主導覽的現在那一格帶 `aria-current="page"`，任務詳細頁沒有任何一格帶；沒有任務等廠主時「等你決定」沒有筆數標，有 100 筆時標寫「99+」；點主導覽的連結只換 hash，不重新載入；沒有憑證時頂端有那一句字
  - _Requirements: 1.1, 1.2, 1.3, 1.6, 2.1, 2.2, 2.3, 2.4, 2.5, 2.8_
  - _Boundary: 外殼_
  - _偏離原計畫：`NavBar` 這個元件拿掉，拆成 `MainNav`（放頂端）與 `Breadcrumb`（放內容區頂端），因為主導覽搬進頂端一條之後兩者不在同一處。`Shell` 多一個 `tasks` 參數給筆數與「等你決定」的連結用；`info` 可以是 `null`（讀取中）。_
- [x] 2.2 亮暗切換
  - 在頂端最右邊放橫排的 `SegmentedControl`（亮、暗、跟著系統），用 `useMantineColorScheme`
  - 可觀察完成狀態：測試顯示切換是頂端那一條的最後一個控制項；操作後 `localStorage` 的色彩鍵改了，而且測試攔到的 `fetch` 一次都沒被呼叫
  - _Requirements: 1.4, 1.5_
  - _Boundary: 外殼_
- [x] 2.3 面板：開新任務與派工結果
  - 新增 `src/web/nav/Panel.tsx`；`dispatch/DispatchButton.tsx` 把按鈕與結果拆成兩個出口共用同一份狀態；`Home.tsx` 拿掉 `NewTask`、`DispatchButton`（`NO_CREDENTIAL` 留著）
  - 面板同一時間只開一個，`aria-expanded` 帶在觸發它的按鈕上
  - 可觀察完成狀態：測試顯示「跑派工」與「開新任務」在整個畫面各只出現一次，而且都在頂端那一條；按「開新任務」後頂端下面出現表單、按鈕 `aria-expanded` 是 `true`，再按「跑派工」時表單收起；送出表單與派工的請求內容與改版前相同
  - _Requirements: 1.7_
  - _Boundary: 外殼_
- [x] 2.4 拿掉錨點與跟著改的測試
  - 刪 `src/web/useAnchorScroll.ts` 與它的測試，`App.tsx` 不再呼叫它；`styles.css` 拿掉 `.shell-side`；`App.test.tsx`、`Shell.test.tsx` 等引用 `aside.shell-side` 的斷言跟著外殼改
  - 可觀察完成狀態：repo 裡搜不到 `shell-side` 與 `useAnchorScroll`；`npm test` 全過
  - _Requirements: 1.1_
  - _Boundary: 外殼_
  - _偏離原計畫：「repo 裡搜不到 `shell-side`」只對 `src/web/` 的非測試檔成立。`TopBar.test.tsx` 要斷言「DOM 裡沒有 `aside.shell-side`」（2.1 寫明），所以那個測試檔裡有這個字。_
- [x] 2.5 瀏覽器上一頁
  - 可觀察完成狀態：測試顯示從產線點到任務詳細頁再按上一頁（hash 換回去），主導覽標回「產線」
  - _Requirements: 8.6_
  - _Boundary: 外殼_
- 驗證：沒有可操作的畫面之外的改動；頂端一條在每一頁都看得到，證據併入塊 3 至 6 的並排截圖。

- [x] 3. 決定頁
- [x] 3.1 決定頁骨架與頂端一塊
  - 新增 `decide/DecidePage.tsx`、`decide/Header.tsx`；`App` 的 `decide` 分支換成它；用現有 `DecisionLayout`（三欄，DOM 順序右、左、中）
  - 頂端一塊每個欄位的來源照 design 6.4 表
  - 可觀察完成狀態：測試顯示 `#/decide/<編號>` 畫三欄；頂端一塊有狀態圖示、標題、框名與狀態、等了多久、標籤、走過的站、連到 `#/task/<編號>` 的「完整歷史 →」；沒有 `place` 的欄位寫「還沒有資料」
  - _Requirements: 3.1, 3.2, 6.1, 6.2_
  - _Boundary: 決定頁_
- [x] 3.2 右欄：決定與容器
  - 右欄放現有 `Now`（規格 `ApprovalBar`、審查 `ReviewPanel`、驗證 `Merge`、補資訊與待決定 `Triage`）、`StepBack`、`GateContainerAlert`；開著的 PR 才寫「一次只作用在 PR #N」；「這一站花了」取自 `trace.summary`，沒有動作紀錄寫「還沒有資料」；exit code 那一格寫「還沒有資料」
  - 可觀察完成狀態：測試對五種框各顯示對應的按鈕，內容與改版前詳細頁的「現在」一致；實作、上線、監控三站的決定頁只有一句話與「退回上一個標籤」；送出失敗時不顯示成功；沒有 PR 的框不出現「一次只作用在 PR」那句
  - _Requirements: 3.3, 3.4, 3.14, 8.2, 8.3_
  - _Boundary: 決定頁_
  - _偏離原計畫：`Now` 裡面已經有 `StepBack`，右欄沒有另外再放一顆，不然「退回上一個標籤」會出現兩次。_
- [x] 3.3 中欄：材料與左欄：關聯
  - 新增 `decide/RiskMatrix.tsx`；中欄放風險說明、兩軸四格小圖、CI 狀態、任務內文、證據 `PullCard`、規格關卡的文件全文；變更清單與「廠主 12/06 寫的」寫「還沒有資料」，並放連到 `https://github.com/<Console.repo>/pull/<PR 編號>` 的連結；左欄放 `RelatedColumn` 與關係小圖
  - 可觀察完成狀態：測試顯示規格關卡的核准與退回按鈕旁有那一道文件的全文，文件讀不到時沒有按鈕而有原因；驗證關卡的 PR 沒有證據時沒有合併按鈕；沒有等級的任務兩軸四格都不亮並寫「還沒分級」；變更清單那一格寫「還沒有資料」
  - _Requirements: 3.5, 3.6, 6.1, 6.2, 6.3_
  - _Boundary: 決定頁_
  - _偏離原計畫：規格關卡的文件全文沒有放中欄。`ApprovalBar` 把全文與核准、退回按鈕做在同一個元件裡，它在右欄的 `Now` 裡。拆開要改 `ApprovalBar`，任務沒寫，所以全文與按鈕一起在右欄，只出現一次。_
  - _偏離原計畫：`BlockedGraph` 的框連到 `#task-<編號>`，不是 `#/task/<編號>`。那是現有元件的寫法，這一塊沒有改它。_
- [x] 3.4 上一筆、下一筆、麵包屑與邊界情況
  - 新增 `decide/Pager.tsx`，放頂端右邊；決定頁頂端下面一行畫麵包屑
  - 可觀察完成狀態：測試顯示第一筆沒有「上一筆」、最後一筆沒有「下一筆」（元素不在，不是 disabled），只有一筆時兩個都沒有而寫「1 / 1」；中間那一筆兩個都有，並寫「第幾筆 / 共幾筆」；上一筆與下一筆都是 `<a>`，不打 API；麵包屑前兩段連到產線、最後一段連到任務詳細頁；任務不在等廠主的框時寫「#N 現在不在等你決定」並連到詳細頁；找不到時寫「找不到 #<網址裡的字>」，頂端與主導覽照樣顯示；沒有任務等廠主時 `#/decide` 寫「現在沒有任務在等你決定」並連回產線
  - _Requirements: 2.10, 3.7, 3.8, 3.9, 3.10, 3.11, 3.12, 3.13, 8.1_
  - _Boundary: 決定頁_
  - _偏離原計畫：麵包屑是塊 2 的 `Shell` 已經畫在內容區頂端的，這一塊沒有再畫一份，只加測試確認它在決定頁上。_
- [x] 3.5 初始資料守住三筆
  - 可觀察完成狀態：測試從 `seed/` 讀出開著且等廠主的任務數，斷言至少三筆，筆數不寫死在測試裡；不改 `seed/` 的任何檔案
  - _Requirements: 7.1, 7.2, 7.3_
  - _Boundary: 決定頁_
- 驗證站證據：決定頁一組並排截圖，左是 `docs/design/ui-remap/design/Decision.dc.html`，右是 `CONSOLE_SOURCE=seed` 的預覽 `#/decide/<等最久的編號>`；設計稿載不起來（缺 `support.js`）就停下來回報，不改設計稿。
- 驗證站證據：同一頁在窄視窗的截圖，頂端一條換行、沒有橫向捲動。

- [x] 4. 任務詳細頁
- [x] 4.1 兩欄與頂端一塊
  - 改 `detail/DetailPage.tsx`：主欄（路線、各站紀錄、PR 與證據、內文、容器）、側欄（這筆任務、關係、名詞、「↩ 退回上一個標籤」）；順序照設計稿；設計稿沒有位置的現有區塊（`TaskSummary`、`Relations`、`GateContainerAlert`）放側欄下面
  - 時間線用 `Task.label_events`，寫「貼上 / 撕掉 標籤名」
  - 可觀察完成狀態：測試顯示詳細頁是主欄與側欄兩欄，區塊順序與 `requirements.md` 的對照清單一致；改版前詳細頁有的每一區（路線、各站紀錄、PR 與證據、內文、容器、這筆任務、關係、名詞）仍然都在；「等級」旁沒有「改」；頂端下面一行有麵包屑「產線 / 框 / #編號」
  - _Requirements: 4.1, 4.5, 4.6_
  - _Boundary: 任務詳細頁_
- [x] 4.2 去做決定與搬走的按鈕
  - 頂端畫「去做決定 →」連到 `#/decide/<編號>`；詳細頁不再畫 `Now`
  - 可觀察完成狀態：測試顯示 `place.state` 是 `waiting` 的任務有「去做決定 →」且連到決定頁，其他任務沒有；詳細頁沒有核准、退回、送評論、合併按鈕；每一框的任務側欄都有「↩ 退回上一個標籤」
  - _Requirements: 4.2, 4.3, 4.4, 4.7, 8.2_
  - _Boundary: 任務詳細頁_
  - _偏離原計畫：側欄的退回按鈕沿用現有 `StepBack`，字樣仍是「從 X 退回 Y」，沒有改成「↩ 退回上一個標籤」；那一塊外框的 `aria-label` 是「退回上一個標籤」。沒有上一個標籤（異常、已關掉）的任務不畫這一塊，與現有 `stepBackOf` 一致。_
  - _偏離原計畫：`DetailPage` 拿掉 `spec`、`onSpecDone`、`repo` 三個參數（只有「現在」與左欄用），`TaskRoute` 不再為詳細頁讀規格。_
- 驗證站證據：任務詳細頁一組並排截圖，左是 `TaskDetail.dc.html`，右是預覽裡一筆在等廠主的任務的詳細頁。

- [x] 5. 產線頁
- [x] 5.1 現況五格與右欄
  - 改 `src/web/standing/*`：現況五格照 `Main`；右欄 `WaitingList` 每張卡畫「處理」連到 `#/decide/<編號>`；卡上的句子取自 `Task.line.waiting`；關聯那一行取自 `Relations`，讀不到寫「還沒有資料」；「異常」的副標寫「還沒有資料」
  - 可觀察完成狀態：測試顯示五格依序是等你決定、重大、工人跑中、排隊、異常；右欄每張卡有「處理」，是 `<a>` 且連到對應的決定頁；沒有任務等廠主時右欄寫空的狀態而不是空白
  - _Requirements: 5.1, 5.2, 6.1, 6.2, 8.1_
  - _Boundary: 產線頁_
  - _偏離原計畫：`Home` 與 `WaitingList` 多一個選填的 `relations` 參數（`App` 已有那份狀態），關聯那一行才讀得到 `Relations`。_
- [x] 5.2 產線圖改八欄等寬網格
  - 改 `src/web/map/*`，以網格取代 `layout.ts` 的絕對座標：三條帶、每條八欄、格子等寬，有任務的格子跨欄照設計稿；任務連到 `#/task/<編號>`
  - PR 說明寫出：`pipeline-standing` 的「格寬大小有別」不再成立，`console-pipeline` 的「框的大小固定」仍成立
  - 可觀察完成狀態：測試顯示圖有三條帶、每條八欄，各欄寬度相同；每一個有任務的格子連到那一筆的詳細頁；沒有任務、一筆、很多筆、很長標題的格子都不撐破欄寬（測試用 `seed/` 加合成的極端資料）
  - _Requirements: 5.1, 6.1_
  - _Boundary: 產線頁_
  - _偏離原計畫：`ScaledMap`（按 1400×970 縮放的那一層）與它的測試刪掉，因為網格不再有固定畫布，沒有東西可縮。「異常」從圖外的清單改成底下那一條的一格（設計稿 `Main` 在那裡），所以不再另有 `.map-anomaly`。框的連線（`LINES`）是裝飾、設計稿沒有，跟著絕對座標一起拿掉。任務列一律畫標題，單行省略，不再依框寬決定。_
- [x] 5.3 圖底部與拿掉首頁底部三塊
  - 圖底部畫圖例與「已完成 N 筆 →」連到 `#/done`，N 是 `tasks.filter(state === "closed").length`；拿掉「關掉的 N 筆」展開與 `StationList` 的關掉清單
  - 可觀察完成狀態：測試顯示圖底部有圖例與「已完成 N 筆 →」，N 與關掉的任務數相等，連結是 `#/done`；首頁沒有「關掉的」展開清單；關掉 0 筆時寫「已完成 0 筆」，連結仍在
  - _Requirements: 5.3, 5.4_
  - _Boundary: 產線頁_
- 驗證站證據：產線頁一組並排截圖，左是 `Main.dc.html`，右是預覽首頁。

- [x] 6. 已完成頁
- [x] 6.1 標題列、篩選列、脈絡表與右欄
  - 改 `src/web/history/*`：標題列與搜尋、篩選列、脈絡表、右欄「來龍去脈」照 `History`；「近 30 天」「只看重大」「有回頭的」畫出來並寫「還沒有資料」，不動作；「衍生自」不畫標記但欄位位置留著；「載入更多」不畫；「回頭次數」對不到寫「還沒有資料」
  - 可觀察完成狀態：測試顯示頁面有標題列與搜尋、篩選列、脈絡表、右欄四塊；三顆沒有資料的篩選鈕在畫面上、點了不改清單也不打 API；沒有「載入更多」；搜尋照舊過濾脈絡；脈絡表每一列連到 `#/task/<編號>`；沒有任何關掉的任務時畫空的狀態
  - _Requirements: 5.5, 5.6, 6.1, 6.2, 6.3, 8.1_
  - _Boundary: 已完成頁_
  - _偏離原計畫：三顆篩選鈕用 Mantine `Button`（`noDefaultControls` 禁直接寫 `<button>`），所以原有的「畫面上沒有 button 元素」測試改成「只有這三顆」。_
  - _偏離原計畫：原本脈絡表會畫「衍生自 #N」標記，這一塊照任務寫明拿掉（留一個空的 `.history-derived` 位置）。右欄「來龍去脈」的「衍生自」句子沒動。`HistoryTask` 多了 `stations`、`back`、`prs` 三個欄位給路線與 PR 欄用，取自 `Task.line` 與 `Task.pulls`，沒有新增資料來源。_
- 驗證站證據：已完成頁一組並排截圖，左是 `History.dc.html`，右是預覽 `#/done`。

- 驗證站證據：最後一輪對每一頁（產線、決定、任務詳細、已完成）各一組「設計稿一張、實際畫面一張」並排，列在各子任務的 PR 上；畫面上本來會變的區域用 `contract.json` 現有的容許清單，這一筆不新增。
- 驗證站證據：若並排截圖發現 `requirements.md`「逐頁對照清單」漏了一列，驗證站不判定，只在證據裡標出，由廠主決定要不要加一列、再多跑一輪。
