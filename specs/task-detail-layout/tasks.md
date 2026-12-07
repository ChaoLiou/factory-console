# 實作任務 — task-detail-layout

順序就是依賴順序：D1 → D2 → D3 → D4 → D5。每一塊合併之後 `npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 都要過。

- [x] 1. D1 初始資料
- [x] 1.1 補初始資料與檢查
  - _偏離原計畫：新增的父任務與長內文任務是開著的、沒有狀態標籤（落在入口框），這樣不會讓實作框多出筆數；`seed-verify.test.mjs`「沒有排隊的任務」那條要把這兩筆也當成跑中，已補。另外 `routes.tasks.test.ts` 寫死 24 筆，改成從 `seed/` 讀。_
  - `seed/issues.json` 新增一筆父任務，加 30 筆已關掉的子任務，父任務的 `relations.sub_issues` 列出這 30 筆
  - `seed/issues.json` 新增一筆內文 60 行的任務，其中一行是沒有空白的長字串，標題也很長
  - 新增的標題都以「範例：」開頭，內容是合成的，不含 `/home/` 與像憑證的字串
  - `scripts/seed-verify.mjs` 新增兩條檢查：有任務的 `sub_issues` 至少 30 個而且每一個編號都在 `issues` 裡；有任務的內文超過 8 行
  - 現有測試若寫死任務筆數，改成從 `seed/` 讀
  - 可觀察完成狀態：`npm run seed:verify` 通過；把新增的父任務或長內文任務從 `seed/issues.json` 拿掉，`npm run seed:verify` 失敗，並印出缺的是哪一條
  - 驗證：沒有可操作的畫面。證據指向 `seed:verify` 的輸出
  - _Requirements: 5.2, 5.3_
  - _Boundary: D1 初始資料_

- [x] 2. D2 摘要與時間線的推導
- [x] 2.1 寫 `src/web/detail/summary.ts` 與它的測試
  - 實作 `traceTotals`、`labelTimeline`、`bodyLineCount`，簽名與規則照 `design.md` 第 6 節 D2
  - 先讀 `src/server/local/trace-stats.ts`，確認 `tokens_missing`、`duration_missing` 是缺的輪數；不是就停下來回報
  - 不接進任何畫面
  - 可觀察完成狀態：`summary.test.ts` 通過，而且包含這幾種：沒有任何一站有動作紀錄時 `traceTotals` 回 `null`；一站 token 缺時合計不含它、`tokens_missing` 等於缺的輪數；每一站的 token 都缺時 `tokens` 是 `null` 不是 0；時間線由舊到新、`at` 相同時保持原順序；沒有標籤事件時 `labelTimeline` 回空陣列；`bodyLineCount` 對空字串、1 行、8 行、9 行各回 0、1、8、9
  - 驗證：沒有可操作的畫面。證據指向測試
  - _Requirements: 2.3, 2.4, 2.11, 2.12, 2.13_
  - _Boundary: D2 摘要與時間線的推導_

- [x] 3. D3 動作紀錄表
- [x] 3.1 把 `TraceCard` 的輪次清單改成一輪一列的表
  - 欄位：輪、開始時間、結果、模型、對話輪數、token、跑了多久、費用、被擋、工具呼叫數，來源照 `design.md` 第 6 節 D3
  - 「偏高」標在 token 或跑了多久那一格旁，不放進結果欄
  - 每一列保留展開看工具呼叫，內容與 `ToolRow` 不變
  - 保留現有的 `data-part`、`data-col`、`data-flag` 屬性；摘要六格、規則說明、失敗多次警示不動
  - 表限高並可捲動；樣式寫在 `src/web/styles.css`
  - 實作前 `grep TraceCard`，確認別處的用法
  - 可觀察完成狀態：`TraceCard.test.tsx` 通過，而且包含：N 輪就有 N 列；`data-flag="high"` 的元素在 token 或跑了多久的格子裡、不在 `data-result` 的格子裡；缺值的格子寫「沒有」；沒有工具呼叫的那一列工具呼叫數寫 0；點列首的按鈕之後看得到那一輪的工具呼叫
  - 驗證站證據：預覽裡有 12 輪的那一筆任務（從 `seed/traces/` 找 t112 對到的任務），錄動作紀錄表的樣子與展開一列
  - _Requirements: 1.1, 1.2, 1.3, 2.5, 2.6, 2.9_
  - _Boundary: D3 動作紀錄表_

- [x] 4. D4 版面骨架與跳轉
- [x] 4.1 `DetailPage` 分兩欄，頂端加跳轉
  - _偏離原計畫：現有區塊元件不改內容，所以 `id` 加在 `DetailPage` 裡包每個主欄區塊的外層 `div`，不是加在區塊的 `section`。`detail.test.tsx` 的 `nowPart` 與 `names` 跟著改（「現在」切到走過的路的外框；跳轉鈕不算動作按鈕）。找不到任務時現在本來就沒有「回產線」（導覽在 Shell），照現狀。_
  - 主欄由上到下：現在、走過的路、各站做過的事、PR、容器；側欄：關係、工廠底層。「這筆任務」「時間線」「內文」由 D5 加進來，這一塊不排它們
  - 新增 `src/web/detail/JumpBar.tsx`：一排 `type="button"`，點了 `scrollIntoView` 到主欄區塊的 `id`（前綴 `detail-`），**不改 hash**。沒有對到 `id` 的不畫
  - 窄的時候側欄接在主欄後面，用 CSS，寫在 `src/web/styles.css`
  - 找不到任務時照現在：回產線加「找不到 #編號」，不畫兩欄
  - 現有區塊元件（`Now`、`FactoryPanel`、`Walked`、`PullCard`、`ContainerSlot`、關係那幾個）不改內容，只換位置；各區塊的 `data-block` 保留
  - 不新增會改任務的按鈕
  - 可觀察完成狀態：`detail.test.tsx` 通過，而且包含：「現在」「走過的路」「各站做過的事」「PR」「容器」在主欄、「關係」「工廠底層」在側欄；審查、合併、核准、回答分辨站、退回上一個標籤這些按鈕只出現在「現在」裡；點跳轉之後 `window.location.hash` 沒變；找不到任務時沒有兩欄也沒有跳轉；已關掉的任務顯示「這筆任務已經關掉。」而且沒有「退回上一個標籤」
  - 驗證站證據：寬螢幕兩欄並排；窄螢幕側欄接在主欄後面；點一顆跳轉真的捲到那一區
  - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.6, 1.7, 2.1, 2.2, 2.7, 2.8, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10_
  - _Boundary: D4 版面骨架與跳轉_

- [x] 5. D5 新區塊
- [x] 5.1 「這筆任務」摘要
  - _偏離原計畫：沿用 `TraceCard` 的 `Missing` 與格式化函式，所以在 `TraceCard.tsx` 把 `formatTokens`、`formatDuration`、`Missing` 加上 `export`，內容沒改。「走過的路」下面的時間線與 PR、容器之間的內文，各包了 `detail-timeline`、`detail-body` 的外框 id，沒有加進跳轉列。`detail.test.tsx` 的區塊清單與按鈕名單（`data-body-toggle` 不算動作按鈕）跟著改。_
  - 新增 `src/web/detail/TaskSummary.tsx`，放側欄最上面，欄位與缺值寫法照 `design.md` 第 6 節 D5
  - 合計用 D2 的 `traceTotals`；回 `null` 時整塊只寫「沒有動作紀錄」
  - 缺的輪數大於 0 才寫「不含缺的 N 輪」
  - 可觀察完成狀態：測試涵蓋：沒有動作紀錄時寫「沒有動作紀錄」而且畫面上沒有「0 輪」；一站 token 缺時寫出缺了幾輪；`place` 是 null 時寫「已關掉」；類型標籤是空的時候寫「沒有」
  - 驗證站證據：預覽裡一筆有很多輪的任務、一筆沒有動作紀錄的任務，各錄側欄的「這筆任務」
  - _Requirements: 2.3, 2.11, 2.12, 1.3_
  - _Boundary: D5 新區塊_

- [x] 5.2 標籤事件時間線
  - 新增 `src/web/detail/Timeline.tsx`，放主欄「走過的路」下面；列由 D2 的 `labelTimeline` 來
  - 每一列：時間、站、誰、貼上或撕掉、標籤，「貼上」「撕掉」的字照 `StationPanel` 現有寫法
  - 列很多時限高並可捲動
  - 可觀察完成狀態：測試涵蓋：列由舊到新；每一列有五樣；沒有任何標籤事件時寫「沒有標籤事件」
  - 驗證站證據：預覽裡一筆走過很多站的任務，錄時間線
  - _Requirements: 2.4, 2.13, 2.9_
  - _Boundary: D5 新區塊_

- [x] 5.3 任務內文
  - 新增 `src/web/detail/TaskBody.tsx`，放主欄 PR 與容器之間，用現有 `Text` 元件畫純文字
  - 超過 8 行預設收合，用展開與收起的按鈕（`aria-expanded`）；8 行以內不畫按鈕
  - 收合用 CSS 限高，不截斷字串；長字串換行，標題也一樣，不撐寬
  - 內文是空字串時寫「這筆任務沒有內文」
  - 可觀察完成狀態：測試涵蓋：空內文寫「這筆任務沒有內文」；8 行沒有展開鈕；9 行預設收合、點展開後 `aria-expanded` 變 `true`；展開前後 DOM 裡的文字相同；內文裡的 `<script>` 字樣當文字顯示，沒有被執行
  - 驗證站證據：預覽裡內文 60 行的那一筆，錄收合與展開；很長的標題不撐寬
  - _Requirements: 3.1, 3.2, 3.3, 2.9, 2.10_
  - _Boundary: D5 新區塊_
