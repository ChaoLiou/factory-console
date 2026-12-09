# 實作任務 — bell-skipped

來源任務：#371。設計見 `design.md`。

三塊，依序做：A → B → C。每一塊合併之後 CI 照綠：A 與 B 只加新檔案與還沒掛上的元件，畫面不變。

- [x] 1. A 紀錄的邏輯與儲存
- [x] 1.1 紀錄的型別與純函式
  - 新增 `src/shared/skipped.ts`：`SkipReason`、`SkippedEntry`、`SKIP_LIMIT`、`addSkipped`、`parseSkipped`
  - `gate` 型別取自 `gate-notify.ts` 既有的 `GateName`，不重寫
  - 新增 `src/shared/skipped.test.ts`
  - 可觀察完成狀態：測試看得到：`addSkipped` 結果新的在前、批內順序照 `batch`；同編號同關卡只留新的、同編號不同關卡兩筆都留；超過 50 筆從尾端切掉；空批次回內容相同的新陣列；輸入陣列沒被改。`parseSkipped` 對非陣列、缺欄位、`gate` 或 `reason` 不合法都回 `[]`；超過 50 筆只留前 50；多出來的欄位不在回傳裡
  - _Requirements: 1.2, 1.8, 2.4, 3.3, 3.4_
  - _Boundary: A 紀錄的邏輯與儲存_
- [x] 1.2 `localStorage` 的讀與寫
  - 新增 `src/web/notify/skipStore.ts`：`SKIPPED_KEY`（`console-skipped-gates`）、`readSkipped`、`writeSkipped`
  - 新增 `src/web/notify/skipStore.test.ts`
  - 可觀察完成狀態：測試看得到：沒有值、壞 JSON、`getItem` 丟錯，`readSkipped` 都回 `[]` 且不丟錯；`setItem` 丟錯時 `writeSkipped` 不丟錯；寫了之後讀得回同一份；整個 `localStorage` 只多一個 key；寫進去的值只有五個欄位，字串裡沒有 `token`。`localStorage` 在 `src/` 底下只出現在 `skipStore.ts`（`GateTip.test.tsx` 既有的邊界測試照過）
  - _Requirements: 3.1, 3.3, 3.4, 4.1, 4.4_
  - _Boundary: A 紀錄的邏輯與儲存_
  - 驗證：沒有可操作的畫面。證據指向測試

- [x] 2. B 鈴鐺元件
- [x] 2.1 鈴鐺 icon 與 `Bell` 元件
  - `src/web/icons/index.ts` 加一個鈴鐺 icon，照該檔既有的匯出方式
  - 新增 `src/web/notify/Bell.tsx`：`Bell({ skipped })`，自己的狀態只有展開沒；按鈕 `aria-label="跳過的通知"`、`aria-haspopup="true"`、`aria-expanded`
  - 收起：再按一次、按元件以外（`mousedown` 與 `touchstart`）、Esc（焦點回按鈕）
  - 每一筆兩行：編號連結（`#/task/<編號>`）、標題（空字串寫「（沒有標題）」）、關卡；原因與時間。時間畫成 `MM/DD HH:mm`，取 ISO 字串的 UTC 欄位，那一格加 `className="bell-time"`
  - 空的寫「沒有跳過的通知」
  - 新增 `src/web/notify/Bell.test.tsx`
  - 可觀察完成狀態：測試看得到：空陣列時下拉寫「沒有跳過的通知」；一筆時五個欄位都在、編號連結是 `#/task/<編號>`；空標題寫「（沒有標題）」；時間是 `MM/DD HH:mm` 且有 `bell-time`；按鈴鐺開、再按收、按外面收、Esc 收且焦點回按鈕；`aria-expanded` 隨之變；照 `skipped` 給的順序畫；元件裡沒有數字、沒有紅點、沒有 `fetch`、沒有 `localStorage`
  - _Requirements: 1.2, 1.3, 1.5, 1.6, 3.5, 4.2, 4.3_
  - _Boundary: B 鈴鐺元件_
- [x] 2.2 下拉的樣式
  - `src/web/styles.css` 加 `.bell-*`：`position: absolute`、靠右、`z-index` 不低於 `.theme-menu-list` 的 300；寬度 `min(380px, calc(100vw - 32px))`；`overflow-wrap: anywhere`；有最大高度與 `overflow-y: auto`
  - `.bell-*` 不加 `animation`、`transition`
  - 可觀察完成狀態：測試讀 `styles.css`，看得到 `.bell-*` 規則含 `position: absolute`、`overflow-wrap: anywhere`、`max-height` 與 `overflow-y: auto`、寬度那一行含 `100vw`、`z-index` 不低於 300，而且沒有 `animation`、`transition`。50 筆的 `Bell` 渲染測試通過
  - _Requirements: 1.4, 1.7, 1.9, 1.10_
  - _Boundary: B 鈴鐺元件_
  - 驗證：沒有可操作的畫面。元件在 C 才掛上去，證據指向測試

- [x] 3. C 接線
- [x] 3.1 `useGateWatch` 記兩種跳過，`GateTip` 回報「知道了」
  - `useGateWatch.ts`：`GateWatch` 多 `skipped` 與 `dismiss`；`skipped` 初值用 lazy initializer 呼叫 `readSkipped()`；用 `listRef`、`batchRef`、`ackedRef`；寫儲存不放在 `setState` 的更新函式裡
  - 時鐘用 `createClock(speed)`，`info.now` 對齊，不讀 `Date.now()`、不讀 `new Date()`；`seed` 模式讀網址的 `seed-speed`，做法同 `App.tsx`
  - `dismiss(b)`：`ackedRef.current === b` 或 `b.length === 0` 就不做；否則記整批，原因「按了知道了」
  - 新到的 `fresh` 非空且上一批非空、未被按掉：先記上一批，原因「被新的取代」，才 `setBatch(fresh)`
  - `GateTip.tsx` 多選填的 `onDismiss`，按「知道了」先呼叫它再 `setDismissed(batch)`
  - 改 `useGateWatch.test.tsx`、`GateTip.test.tsx`
  - 可觀察完成狀態：測試看得到：按「知道了」記一次、原因「按了知道了」；沒按、下一批新到，記上一批、原因「被新的取代」；按掉之後下一批新到不重記；一批 5 筆時 5 筆都在紀錄裡；連續兩批取代各記一次；第一次載入與第一批新到不記；重新掛上後紀錄還在；`localStorage` 壞了不丟錯；讀取失敗不記；`batch`、桌面通知、`pendingCount` 的既有測試照過。`GateTip` 給了 `onDismiss`，按一次就呼叫一次且帶那一批；沒給行為與現在一樣
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.2, 3.5, 4.2_
  - _Boundary: C 接線_
- [x] 3.2 鈴鐺掛上頂端，並傳資料
  - `TopBar.tsx`：在 `data-top="color"` 那一格後面多一格 `data-top="bell"`，放 `Bell`；多收 `skipped`，沒給當 `[]`
  - `Shell.tsx`：多兩個選填的 props `skipped`、`onDismiss`，前者給 `TopBar`，後者給 `GateTip`
  - `App.tsx`：每一個 `Shell` 都傳 hook 回傳的 `skipped` 與 `dismiss`
  - 手機外殼不放鈴鐺（design 第 11 節第 1 條）
  - 可觀察完成狀態：測試看得到：`Shell` 與 `TopBar` 沒給 `skipped` 也畫鈴鐺；讀取中的頁面有鈴鐺；鈴鐺在 `data-top="color"` 之後、是頂端最右一格；`Shell` 收到的 `onDismiss` 被 `GateTip` 按「知道了」時呼叫。`npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 通過。新檔案的原始碼沒有 `fetch`、`document.cookie`、`sessionStorage`
  - 驗證站證據：預覽不加參數，鈴鐺在最右，下拉寫「沒有跳過的通知」；展開時頁面其他東西沒有位移
  - _Requirements: 1.1, 1.4, 3.5, 4.2, 4.4, 5.1_
  - _Boundary: C 接線_
- [x] 3.3 合約宣告
  - _偏離原計畫：設計與任務寫的 `change:change,arrivals` 不是合法序列（`arrivals` 不是項目，要寫 `change:arrivals`），`resolveSeedScript` 會把整個 script 當沒帶，一批都不會出現。合約的 `how` 與測試改用 `change:change,change:arrivals`；第 2 次套 `arrivals.json`，第 1 批是 #109 的驗證關卡，第 2 批是 arrivals 那幾筆，key 不同。_
  - `.factory/contract.json` 的 `preview.scenarios` 加一列「鈴鐺：紀錄有幾筆」（`how` 與 `from` 照 design 6.3 那張表）
  - `.factory/contract.json` 的 `allowance` 加一項，`selector` 是 `.bell-time`，理由寫「鈴鐺紀錄的時間由前端時鐘算，預覽的秒數隨驗證站操作的快慢而不同」
  - 用測試確認 `seed-poll-script=change:change,arrivals` 真的產生兩批、第二批取代第一批
  - 本筆任務內文寫明「改 `contract.json` 的 `preview.scenarios`」
  - 可觀察完成狀態：`contract.json` 的 `preview.scenarios` 多一列，`name`、`how`、`from` 都有；`allowance` 有 `.bell-time`；`contract.json` 通過既有的合約檢查；測試看得到上述序列產生兩批且 `key` 不同
  - 驗證站證據：用 `change:change,arrivals`，先出提示，被取代後下拉有「被新的取代」；另一輪按「知道了」，下拉有「按了知道了」；時間那一格不計入逐像素比對
  - _Requirements: 5.1, 5.2, 5.3_
  - _Boundary: C 接線_
