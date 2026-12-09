# 實作任務 — block-help

來源任務：#416。需求見 `requirements.md`，設計見 `design.md`。

四塊依序：1 → 2 → 3 → 4。每一塊合併後 `npm test` 與 `npm run build` 都要是綠的（設計第 10 節）。

- [x] 1. 來源與 API
- [x] 1.1 型別與解析
  - 在 `src/shared/model.ts` 加 `BlockHelp`、`Lesson`、`BlockHelpResponse`
  - 新增 `src/server/glossary/blockHelp.ts`：解析 `CONTEXT.md`「這個產品」的 `### 區塊說明` 與 `### 學習順序`，格式見設計 6.1
  - 可觀察完成狀態：單元測試餵含三節的片段，得到 `what`、`terms`、`todo`、`learn`；餵沒有 `你該怎麼做` 的片段，`todo` 是 `undefined`；餵缺 `這一區是什麼` 的片段，該區塊不出現在 `blocks`；學習順序寫了找不到的名詞，該課的 `body` 是 `null` 且不丟例外；`### 區塊說明` 底下的條目不會被 `parseContext` 當成名詞
  - _Requirements: 3.3, 3.4, 4.1, 4.5, 5.2, 5.6, 5.7_
  - _Boundary: 來源與 API_
- [x] 1.2 唯讀路由
  - 在 `src/server/routes/read.ts` 加 `GET /api/block-help`，每次請求重讀 `CONTEXT.md`，路徑固定不收請求的東西
  - 可觀察完成狀態：路由測試在 `CONTEXT.md` 存在時回 `status: "ok"` 與 `blocks`、`lessons`；檔案不存在時回 `status: "unreadable"` 與原因；測試改了檔案內容後再請求一次，回的是新內容；沒有任何 POST／PUT 版本的同路徑
  - _Requirements: 4.3, 4.4, 4.6, 7.1_
  - _Boundary: 來源與 API_
- 驗證：沒有可操作的畫面。證據指向測試。

- [x] 2. 說明內容
- [x] 2.1 寫區塊說明
  - 在 `CONTEXT.md`「這個產品」加 `### 區塊說明`，依設計 6.6 的清單一個區塊一條 `####`，三個固定的 `#####`
  - 每一條只講那一區：畫面上出現的名詞的定義，與每個數字怎麼算；需要廠主介入的區塊才寫 `你該怎麼做`，寫動作與先後
  - 內容對照 `_避免_`，不用被避免的詞
  - 不改「工廠運作」那一節，不改既有的名詞條目
  - 可觀察完成狀態：用第 1 塊的解析讀 `CONTEXT.md`，設計 6.6 表裡每一個區塊名稱都在 `blocks` 裡，而且 `what` 與 `terms` 都非空；待決定、待核准、待補充、待裁決、關卡相關的區塊有 `todo`；沒有廠主介入的區塊沒有 `todo`
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 4.1_
  - _Boundary: 說明內容_
- [x] 2.2 寫學習順序
  - 在 `### 學習順序` 用有序清單由淺入深排名詞：先講工廠與產品、再講產品產線與關卡、最後講等級與待決定這一族
  - 在區塊條目裡寫 `想了解更多：<課名>`，課名在學習順序內
  - 可觀察完成狀態：解析後每一課的 `body` 都不是 `null`；每一個區塊的 `learn`（有寫的）都在 `lessons` 的 `name` 裡；課的順序是先「工廠」，後「等級」
  - _Requirements: 3.6, 5.2, 5.6, 5.7_
  - _Boundary: 說明內容_
- 驗證：沒有可操作的畫面。證據指向第 1 塊的解析測試讀真正的 `CONTEXT.md`。

- [x] 3. 前情知識頁
- [x] 3.1 路由與導覽
  - `src/web/route.ts` 加 `learn` 與 `m-learn`（`#/learn`、`#/learn/<課名>`、`#/m/learn`、`#/m/learn/<課名>`）；壞的百分比編碼回 `lesson: null`
  - `navModel` 的 `NavKey` 加 `learn`；桌面導覽加「前情知識」；`MobileHome` 加入口
  - 可觀察完成狀態：`route.test.ts` 與 `navModel.test.ts` 涵蓋四條網址與壞編碼；桌面導覽與手機首頁都找得到「前情知識」連結，連到對的 hash
  - _Requirements: 5.1_
  - _Boundary: 前情知識頁_
- [x] 3.2 頁面
  - 新增 `src/web/learn/LearnPage.tsx`：載入時請求 `/api/block-help`，畫目錄與一課一課的內文，每課底下「下一課」，最後一課不畫；`lesson` 有值就捲到那一課
  - 內文以 `inline-text.tsx` 顯示粗體與行內程式碼，文字節點，不當 HTML
  - 可觀察完成狀態：RTL 測試確認目錄項數等於 `lessons` 筆數、每課有編號與名稱、點目錄呼叫 `scrollIntoView`、最後一課沒有「下一課」、`body` 為 `null` 的課寫「`CONTEXT.md` 找不到這個名詞」、`unreadable` 時畫原因；`lessons` 為空時畫「沒有課」而不是空白
  - _Requirements: 5.2, 5.3, 5.4, 5.5, 5.6, 4.4, 7.3_
  - _Boundary: 前情知識頁_
- 驗證站證據：桌面與手機寬度各錄一段，開前情知識頁、點目錄、點下一課。

- [x] 4. 問號與視窗
- [x] 4.1 視窗與按鈕
  - 新增 `HelpButton`、`HelpDialog`、`HelpProvider`，Providers 掛上；視窗用 Mantine `Modal`，手機寬度 `fullScreen`
  - 視窗每次開啟請求 `/api/block-help`，取 `name` 等於區塊名稱的那條，畫三節與最底下「想了解更多：<課名>」連結；沒有 `todo` 就不畫那一節
  - 讀取中、`unreadable`、找不到區塊三種狀態各有文字
  - 可觀察完成狀態：RTL 測試確認按鈕的無障礙名稱是「說明：<區塊名稱>」；Enter 與空白鍵開啟；Esc、點外面、關閉鈕都關閉且焦點回到按鈕；同時開第二個時只剩一個；視窗內沒有 `button` 以外會改狀態的元素，也沒有送出請求的表單；說明文字含 `<b>` 時顯示為字面文字；`unreadable` 時畫出原因；找不到區塊時寫「這一區還沒有說明」
  - _Requirements: 1.3, 1.4, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 3.1, 3.3, 3.4, 3.5, 3.6, 4.2, 4.4, 4.5, 7.1, 7.2, 7.3_
  - _Boundary: 問號與視窗_
  - _偏離原計畫：問號按鈕用 Mantine `ActionIcon` 包 `IconHelpCircle`，不是直接寫 `<button>`（`noDefaultControls.test.ts` 禁止）。它渲染出來仍是原生 `button`，帶 `help-button` class。廠主在 #420 留言確認。_
  - _偏離原計畫：`HelpDialog` 只在開啟時才掛，否則伺服端渲染的測試會因為 `window` 不存在而失敗。_
- [x] 4.2 接到每一個區塊
  - `Heading` 加必填 `help`，依設計 6.6 把每一個畫標題的檔案接上；不是 `Heading` 畫的標題直接放 `HelpButton`；手機版三個檔案同樣接上
  - 加 `coverage.test.ts`，規則見設計 6.7
  - 可觀察完成狀態：`npm run build` 型別檢查通過（`Heading` 少 `help` 會失敗）；`coverage.test.ts` 在用真正的 `CONTEXT.md` 時通過，把某一條區塊說明從片段拿掉時失敗並指出區塊名稱；既有 `FactoryPanel.test.tsx` 與 `Tip.test.tsx` 不改且通過；產線、任務、決定、規格、已完成與手機三頁的每個標題旁各有一顆問號
  - _Requirements: 1.1, 1.2, 1.5, 4.2, 6.1, 6.2, 6.3_
  - _Boundary: 問號與視窗_
  - _偏離原計畫：廠主在 #420 授權改既有「沒有按鈕」的斷言，把問號排除（`button:not(.help-button)`），含 `FactoryPanel.test.tsx`。共改 14 個測試檔；`MobileHome.test.tsx` 另加 `MantineProvider` 與 `matchMedia`。_
  - _偏離原計畫：任務頁最上面的標題沒有對應條目，借用「摘要」；手機首頁沒有標題，只放一顆問號；「時間線」的問號放在已完成頁的 `h1` 旁，因為說明講的是整頁。_
- 驗證站證據：桌面與手機寬度各錄一段，在產線頁與任務頁點問號開視窗、點「想了解更多」到前情知識頁；一個需要廠主介入的區塊（待決定）與一個不需要的區塊並排，看得出前者多一節「你該怎麼做」。
