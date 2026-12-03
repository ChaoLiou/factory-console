# 實作任務 — task-relations

來源任務：#22。需求與設計都已核准。每個 Boundary 拆成一筆子任務派工，順序照 design 第 10 節：T1 → T2 → T3 → T4、T5、T6 → T7。

**前提：#20 全部合併。** 它裝好 Mantine 與 React Flow。#20 的 U1（CSP 試跑）不過，這一筆也停下來。

**T1 對 GitHub 的端點已有實測結果。** 廠主任務 #22 的留言「design 第 11 節的 API 已在真的 repo 上打過」列了路徑與回應形狀：沒有關係是空陣列，404 只在任務不存在時出現；`issues/<編號>` 本身帶 `parent_issue_url`。T1 照那則留言做，測試的假資料用同樣的形狀。對不上就停下來回報，不猜。

- [x] 1. T1 讀取關係
- [x] 1.1 型別與 seed 的讀取
  - `src/server/source/types.ts` 加 `RawRelations` 與 `ReadSource.getRelations`，只回編號
  - `src/server/source/seed.ts` 從 `issues.json` 每一筆的 `relations` 欄位讀，每一次呼叫重讀，不丟「讀不到」的例外
  - `seed.test.ts` 補測試
  - 可觀察完成狀態：`ReadSource` 型別有 `getRelations`，回傳型別只含 `parent`、`sub_issues`、`blocked_by`、`mentioned_by` 四個欄位且全是編號；`seed.test.ts` 有測試，沒有 `relations` 欄位的任務回「沒有」而不是丟例外；`tsc` 通過
  - _Requirements: 4.3, 4.4_
  - _Boundary: T1 讀取關係_
- [x] 1.2 GitHub 的實作：拆分與先後
  - `src/server/source/github.ts` 實作 `getRelations` 的父任務、子任務、擋住它的三項，用 `createGithubSource` 已拿到的 Octokit，不碰 `credential.ts`
  - 子任務與擋住它的要分頁，照 `getPaged`
  - 沒有關係是空陣列；其中任何一次讀取失敗，整筆丟例外，不回一半
  - 假 Octokit 的資料用 #22 留言實測的形狀
  - 可觀察完成狀態：`github.test.ts` 有測試：假 Octokit 回的任務內文寫了「blocked by #99」「sub-issue of #98」，結果裡沒有 99、98；假 Octokit 記下每一次呼叫，斷言沒有非 GET；第三次呼叫丟錯時 `getRelations` 丟例外而不是回一半；空陣列回「沒有」
  - _Requirements: 1.1, 2.1, 4.2, 4.3_
  - _Boundary: T1 讀取關係_
- [x] 1.3 GitHub 的實作：提到它的
  - 自己再讀一次 timeline，取 `cross-referenced` 事件，不改 `getTimeline` 與 `TimelineEvent`
  - 只留來源是任務、同一個 repo 的；來源是 PR、別的 repo、自己提自己的丟掉；同一個來源提到多次只算一次
  - 可觀察完成狀態：`github.test.ts` 有四個測試，各自斷言：來源是 PR 不算、別的 repo 不算、自己提自己不算、重複只算一次；`getTimeline` 的既有測試不改照樣通過；`git diff` 顯示 `getTimeline` 沒有變動
  - _Requirements: 3.1, 4.2_
  - _Boundary: T1 讀取關係_

- [x] 2. T2 關係推導與 API
- [x] 2.1 `Relations` 型別與 `relate`
  - `src/shared/model.ts` 只加 `Relations`，不動既有型別
  - 新增 `src/server/relations/relate.ts`：純函式，只在清單的任務之間算
  - 規則：清單外的編號丟掉；`blocks` 由 `blocked_by` 反推，只用讀成功的任務；兩筆之間已有拆分或先後就從 `mentioned_by` 拿掉；一筆失敗就是那一筆 `unreadable`，不由別筆補；清單照編號由小到大
  - `status` 不是 `ok` 時其他欄位全空
  - 可觀察完成狀態：`relate.test.ts` 的測試涵蓋：清單外的編號被丟掉、`blocks` 反推、拆分與先後存在時提到被拿掉（兩個方向）、某筆 `unreadable` 時別筆的 `blocks` 不替它補、輸出順序固定；`git diff` 顯示 `model.ts` 只有新增行
  - _Requirements: 2.3, 3.4, 4.5_
  - _Boundary: T2 關係推導與 API_
- [x] 2.2 `GET /api/relations` 與技術規格
  _偏離原計畫：沒有 `reader` 時沒有任務可列，「每一筆 `no-credential`」沒有對象。改成回應最上層一定有 `status`：沒有 `reader` 回 `{ status: 'no-credential', relations: {} }`，有 `reader` 回 `{ status: 'ok', relations: {...} }`。T3 照最上層 `status` 畫「沒有憑證，讀不到關係」。Claude 依廠主授權決定，見 #28。_
  - `src/server/routes/read.ts` 加路由，只有 GET，經過 `guard`
  - 回應：成功 200；某一筆失敗 200 且那一筆 `unreadable` 帶原文；沒有 `reader` 時 200 且每一筆 `no-credential`，不是 404；列任務失敗 502 帶原文
  - 每一次請求重讀，不快取
  - `docs/tech-spec.md` 資料模型加一列 `Relations`，不動其他
  - 可觀察完成狀態：路由測試有四種回應：成功、某一筆失敗（200）、沒有 reader（200 且 `no-credential`）、列任務失敗（502）；同一份假資料連打兩次回應相同；回應文字掃不到權杖的樣子；`npm run check:secrets` 通過；`docs/tech-spec.md` 多一列 `Relations`；`SPEC.md` 與 `.claude/skills/fac-*` 沒有變動
  - _Requirements: 4.3, 4.4, 4.5, 4.6_
  - _Boundary: T2 關係推導與 API_

- [x] 3. T3 前端載入與失敗標記
- [x] 3.1 載入關係與失敗標記
  _偏離原計畫：`Home` 的 `relations` 做成選填，沒給就不畫關係區。這樣既有 `actions` 等測試不用改。_
  - `src/web/relations/useRelations.ts`：任務載入之後才要 `/api/relations`，不放進 `Promise.all`
  - 載入中顯示「讀取關係中」；整個請求失敗就把每一筆當 `unreadable`
  - `src/web/relations/RelationNotice.tsx`：依 `status` 畫「關係讀不到」或「沒有憑證，讀不到關係」
  - `src/web/main.tsx` 載入並傳下去；`LineView.tsx`、`Home.tsx` 只加關係區的位置，不改產品產線圖
  - 既有首頁測試補關係的假資料
  - 可觀察完成狀態：測試畫出 `unreadable` 與 `no-credential` 各一筆，斷言任務卡照畫、關係區是那一行字、不是空的；關係請求還沒回來時任務卡已畫出；新檔案的原始碼掃描沒有 `<button>`；既有 `actions` 測試不改照樣通過
  - _Requirements: 4.1, 4.5, 4.6_
  - _Boundary: T3 前端載入與失敗標記_

- [x] 4. T4 拆分呈現
- [x] 4.1 進度合計與子任務清單
  _偏離原計畫：`Home` 把任務清單傳給 `LineView`（選填的 `tasks`），`Children` 才查得到子任務的標題、狀態與所在的站。清單用 Mantine `List`，因為 `noDefaultControls.test.ts` 不准直接寫 `<ul>`。_
  - `src/web/relations/progress.ts`：純函式，用子任務的 `Task.state` 算「已關掉 ／ 總數」，不在清單裡的不計入
  - `src/web/relations/Children.tsx`：收合時只有進度合計，展開用 `<details>`，一列一筆：編號、標題、所在的站；站是 `null` 寫「不明」，異常寫「異常」
  - 沒有子任務的任務不畫這一區
  - 可觀察完成狀態：`progress.test.ts` 涵蓋 0 ／ M、N ／ M、子任務不在清單；測試畫一筆沒有子任務的任務，斷言沒有展開與合計；測試畫一筆父任務，斷言列出每一筆子任務的編號、標題與所在的站
  - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.8_
  - _Boundary: T4 拆分呈現_
- [x] 4.2 連結與父任務標記
  - 子任務的編號連到首頁上那一張任務卡（`#task-<編號>`）
  - 子任務的卡上標出父任務，一個連結
  - 可觀察完成狀態：測試模擬點子任務編號，斷言跳到 `#task-<編號>`；測試畫一筆子任務，斷言卡上有父任務的連結；新檔案沒有 `<button>`
  - _Requirements: 1.6, 1.7, 4.1_
  - _Boundary: T4 拆分呈現_

- [x] 5. T5 先後呈現
- [x] 5.1 「在等」標記
  - `src/web/relations/Blocked.tsx`：`blocked_by` 裡有在清單而且還開著的，就標「在等」並列出還開著的那幾筆編號；全部已關掉就不標
  - 編號是連結，跳到 `#task-<編號>`
  - 可觀察完成狀態：測試：有還開著的擋住者就標並只列開著的編號；擋住者全部已關掉就沒有「在等」；點編號跳到 `#task-<編號>`
  - _Requirements: 2.3, 2.4, 2.5_
  - _Boundary: T5 先後呈現_
- [x] 5.2 `graph` 純函式
  - `src/web/relations/graph.ts`：輸入任務清單與每一筆的 `Relations`，輸出框與箭頭
  - 框只含出現在至少一組先後關係的任務，標「已關掉」或「在等」；箭頭每一組一條，從擋住者指向在等的，已關掉的也畫
  - 位置照層次，同層由編號小到大由上往下；成環不無限迴圈並標「先後成環」；讀不到的任務不畫箭頭，框上標「關係讀不到」
  - 可觀察完成狀態：`graph.test.ts` 涵蓋：每一組先後一條箭頭、已關掉的也畫、位置照層次、成環時函式會結束且標「先後成環」、讀不到的框有標記而且不是沒有箭頭的普通框
  - _Requirements: 2.2, 2.4_
  - _Boundary: T5 先後呈現_
- [x] 5.3 依賴圖元件
  _偏離原計畫：框用連結 `<a href="#task-<編號>">`，點擊與 Enter 由瀏覽器處理，不新增按鈕。放不下的判斷是 `graph` 算出的高度超過外層固定的 320，回報一行字；圖本身照 #20 用 `fitView`，沒有加縮放控制。_
  - `src/web/relations/BlockedGraph.tsx`：用 React Flow 畫 `graph` 的輸出；首頁等廠主區下面、開著的上面加「先後」區，沒有任何先後關係時整區不出現
  - 設定：拖動、拉出連線、改端點、平移、縮放全關；不放小地圖與縮放按鈕；不用動畫箭頭；色彩模式跟 Mantine 目前的亮暗同步；與 #20 產品產線圖同一組設定
  - 框自己處理點擊與鍵盤，跳到 `#task-<編號>`；不新增按鈕
  - 外層固定高度，內部不捲動；放不下時回報，不加縮放
  - 可觀察完成狀態：測試畫出圖，斷言拖動、連線、縮放的設定都是關的；模擬拖動後框的位置不變；模擬點框跳到 `#task-<編號>`；沒有先後關係時畫面沒有「先後」區；新檔案沒有 `<button>`
  - _Requirements: 2.2, 2.5, 2.6, 4.1_
  - _Boundary: T5 先後呈現_

- [x] 6. T6 提到呈現
- [x] 6.1 提到它的清單
  - `src/web/relations/MentionedBy.tsx`：被提到的那一筆列出提到它的任務編號，標題寫「提到它的」，每個編號是連結
  - 與「父任務」「在等」「子任務」各自獨立，不共用標記；整個畫面不出現「衍生」兩個字
  - 可觀察完成狀態：測試畫一筆同時有父任務與被提到的任務，斷言兩區各自存在、標題不同；斷言整個畫面文字沒有「衍生」；點編號跳到 `#task-<編號>`；新檔案沒有 `<button>`
  - _Requirements: 3.2, 3.3, 3.5, 3.6, 4.1_
  - _Boundary: T6 提到呈現_

- [x] 7. T7 預覽與證據
- [x] 7.1 初始資料涵蓋五種情況
  _偏離原計畫：新增八筆任務（#116–#123）而不是改既有的，所以 `routes.tasks.test.ts` 寫死的任務數 15 改成 23。_
  - `seed/issues.json` 加合成的 `relations`：有子任務的父任務、被還開著的任務擋住的、擋住者全部已關掉的、被別的任務提到的、沒有任何關係的，各至少一筆
  - 標題以「範例：」開頭，不從真實任務複製
  - `scripts/seed-verify.mjs` 檢查五種各至少一筆
  - 可觀察完成狀態：`npm run seed:verify` 通過；把其中一種的資料拿掉再跑，它失敗並指出缺哪一種；所有新增標題都以「範例：」開頭
  - _Requirements: 5.2, 5.3, 4.7_
  - _Boundary: T7 預覽與證據_
- [x] 7.2 預覽畫出三種關係
  - `CONSOLE_SOURCE=seed` 的預覽首頁畫出拆分、先後、提到三種
  - 容許清單維持空的；有一個區域會變就列進去並寫理由
  - 驗證站錄首頁與依賴圖，亮暗各一份
  - 可觀察完成狀態：`CONSOLE_SOURCE=seed npm start` 開首頁，看得到父任務的進度合計、「在等」標記、依賴圖、「提到它的」；`npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 全部通過；容許清單檔案沒有新增條目，或每一條有理由
  - _偏離原計畫：驗證關卡照廠主決定跳過，worker 的 container 沒有瀏覽器。首頁與依賴圖亮暗各一份由 Claude 以 Playwright 在 seed 模式的 main（8a1b53b）上錄，結果見 #22 留言_
  - _Requirements: 5.1, 5.4, 4.7_
  - _Boundary: T7 預覽與證據_
