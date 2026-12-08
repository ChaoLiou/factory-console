# 實作任務 — console-topbar-polish

來源任務：#305。設計見 `design.md`，畫面見 `ui/topbar.html`。

排序：第 1 塊（頂端外框）先。第 2、3 塊 `--blocked-by` 第 1 塊。第 4 塊獨立。第 5 塊（手機頂端）用第 2、3 塊已上線的元件，不等任何一塊；第 1 至 4 塊已關閉，只開第 5 塊。

每一塊合併後 CI 仍綠。這一筆沒有新的初始資料，也沒有要改 `.factory/` 的零件。

- [x] 1. 頂端外框
- [x] 1.1 TopBar 重排成一條 nav bar
  - 在 `src/web/nav/TopBar.tsx` 把頂端排成：標題、主導覽、repo、（靠右）跑派工、開新任務、亮暗。repo 與亮暗各留一個位置，裡面先放現在的東西（repo 文字與憑證、更新時間、`ColorSwitch`），不在這一塊換掉它們
  - 在 `src/web/styles.css` 改 `.top-bar`、`.main-nav*`、`.nav-count`：固定一列高度、窄了換行不橫向捲動、現在這一頁用字重加底線、筆數標用橘色圓角底、亮暗兩色對比足夠
  - `src/web/nav/NavBar.tsx` 只動 class，不動 `items` 的格子與連結
  - 可觀察完成狀態：`TopBar` 渲染出的順序是標題、`主導覽`、repo、跑派工、開新任務、亮暗；現在這一頁的連結帶 `aria-current="page"` 且其他連結沒有；`navCount` 為 0 時不畫筆數標，100 以上寫「99+」；`MainNav` 的四個連結文字與 `href` 與改之前相同；「跑派工」與「開新任務」按下去的測試與改之前一樣通過；`npm test`、`npm run build` 通過
  - 驗證站證據：產線頁 1440 寬亮與暗兩種色彩各一張截圖，看得到 nav bar、現在這一頁、筆數標；窄視窗（800）一張，換行且沒有橫向捲動
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 5.5_
  - _Boundary: 頂端外框_

- [x] 2. repo 元件與浮層
- [x] 2.1 RepoChip 與浮層
  - _偏離原計畫：設計寫浮層用 Mantine `Popover`、`HAS_CREDENTIAL` 從 `Home.tsx` 匯出。實際 `Home.tsx` 只匯出 `NO_CREDENTIAL`，且 Popover 的開啟延遲會留計時器，所以浮層自己畫（`div`，hover、聚焦、點一下三個狀態），`HAS_CREDENTIAL` 放在 `RepoChip.tsx`。元件本體用 Mantine `UnstyledButton`，因為 `noDefaultControls` 禁止直接寫 `<button>`。沒有開啟延遲。_
  - _偏離原計畫：沒憑證的紅點帶 `role="img"` 與 `aria-label="沒有憑證"`，不只靠顏色。_
  - 新增 `src/web/nav/RepoChip.tsx`，按設計 6.2：最大寬 220px 刪節號、浮層裡有 repo 全名、憑證狀態、更新時間
  - 在 `TopBar.tsx` 用它換掉第 1 塊留的 repo 位置，並移除平常畫的憑證標記與更新時間
  - 首頁浮層用既有的 `UpdatedAt`（吃 `poll`）；其他頁用 `info.now` 的「HH:MM 更新」
  - 沒憑證時元件上有紅色圓點；`info === null` 或 `Console.repo` 為空字串時寫「還沒有資料」
  - 可觀察完成狀態：`RepoChip.test.tsx` 看得到：平常的畫面（浮層沒開）查不到「有憑證，按鈕會送出」與「HH:MM 更新」；hover、聚焦、點一下各自讓浮層出現；Escape 與點外面讓它消失；`has_credential` 為 false 時元件上有紅點，為 true 時沒有；`info === null` 時元件文字是「還沒有資料」；首頁浮層含 `UpdatedAt` 的文字，`stale` 有值時含警告文字；浮層裡查不到任何 `button` 會送出事件；元件的 class 有 `max-width` 與 `text-overflow: ellipsis` 的規則在 `styles.css` 裡；`npm test`、`npm run build`、`npm run check:secrets` 通過
  - 驗證站證據：預覽（seed 模式，沒有憑證）的頂端截圖，看得到紅點；hover 開浮層的截圖，看得到全名、「沒有憑證，按鈕不會送出」與更新時間。seed 的 repo 名不夠長而錄不到截斷時，在證據裡寫明，截斷由測試與 CSS 規則守
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 5.1, 5.2, 5.3_
  - _Boundary: repo 元件與浮層_

- [x] 3. 亮暗下拉
- [x] 3.1 ThemeMenu
  - _偏離原計畫：Mantine `Menu.Item` 把 `role` 固定成 `menuitem`，傳不進 `menuitemradio`，所以照設計第 11 節第 1 題改自己畫（按鈕加選單），語意不變。_
  - 新增 `src/web/nav/ThemeMenu.tsx`，按設計 6.3：自己畫的 icon 下拉，三個內嵌 SVG（太陽、月亮、螢幕）
  - 在 `TopBar.tsx` 用它換掉第 1 塊留的亮暗位置，並移除 `ColorSwitch` 與 `SCHEMES`
  - 不動 `src/web/colorScheme.ts` 與 `src/web/Providers.tsx`
  - 可觀察完成狀態：`ThemeMenu.test.tsx` 看得到：渲染結果查不到 `select`；按鈕與三個選項沒有可見文字；按鈕的 `aria-label` 是「色彩」，選項的是「亮」「暗」「跟著系統」；目前選的那個選項 `aria-checked="true"`，其他為 `false`；點按鈕展開三個選項，順序是亮、暗、跟著系統；鍵盤 Enter 開、ArrowDown／ArrowUp 移動、Enter 選；選了之後選單收起、焦點回按鈕、`localStorage` 的 `console-color-scheme` 是選的值；Escape 與點外面收起；`localStorage` 已存有 `dark` 時重新渲染，按鈕顯示月亮、`aria-checked` 落在暗；`localStorage` 不能用時選了仍套用、不丟錯；`npm test`、`npm run build` 通過
  - 驗證站證據：下拉展開的截圖（亮與暗各一張），看得到三個 icon、沒有字；選了暗之後整頁換色的截圖；重新整理後仍是暗的截圖
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 5.1, 5.2, 5.3_
  - _Boundary: 亮暗下拉_

- [x] 4. 現況同大
- [x] 4.1 StatusRow 五格等寬等高
  - _偏離原計畫：五格原本就都帶共用的 `stat-cell`，所以 `StatusRow.tsx` 不用改；同大只靠 `styles.css` 的格線，測試鎖住 `stat-cell`。_
  - 在 `src/web/styles.css` 把 `.map-stats-row` 改成格線，五格同欄寬，同列同高；窄了換行不橫向捲動
  - `src/web/standing/StatusRow.tsx` 只加格子共用的 class，不動內容、筆數算法與外框 class
  - 保留等你決定的橘色 2px 粗框、重大的紫色 3px 粗框、異常的紅色 3px 虛線框
  - 可觀察完成狀態：`standing.test.tsx` 看得到：五格（`data-cell` 為 `waiting`、`major`、`running`、`queued`、`anomaly`）都帶同一個格子共用的 class；任務數為 0 時五格仍都畫出來；`is-main`、`is-major`、`is-anomaly` 三個外框 class 還在；`styles.css` 裡 `.map-stats-row` 是格線且不再是 `flex` 依內容撐大；既有的現況測試全部通過；`npm test`、`npm run build` 通過
  - 驗證站證據：產線頁 1440 寬的截圖，五格同大；筆數為 0 的情況與「等你決定」有長字的情況各一張；窄視窗一張，換行後仍同大
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_
  - _Boundary: 現況同大_

- [ ] 5. 手機頂端
- [ ] 5.1 MobileShell 頂端放 repo 元件與亮暗下拉
  - 在 `src/web/mobile/MobileShell.tsx` 的 `m-header` 放標題、`RepoChip`、`ThemeMenu`；新增選填 props `info`、`route`，沒給 `info` 與 `route` 時不畫 `RepoChip`，亮暗下拉照畫
  - 在 `src/web/App.tsx` 三處 `MobileShell` 傳 `info`（`ready?.info ?? null`）與 `route`；不給 `poll`
  - 在 `src/web/mobile/mobile.css` 改 `.m-header`：一列、repo 最大寬 150px、浮層貼齊視窗左右各 12px、按鈕與選項高度 44px、不橫向捲動
  - 不新增 `RepoChip`、`ThemeMenu` 的複本，不動 `colorScheme.ts`、`Providers.tsx`
  - 可觀察完成狀態：`mobile.test.tsx` 看得到：給 `info` 與 `route` 時頂端依序有標題、repo 元件、亮暗按鈕；沒給 `info` 時沒有 repo 元件但有亮暗按鈕；`info.has_credential` 為 false 時 repo 元件上有紅點；點 repo 元件浮層出現，含 repo 全名、憑證狀態與「HH:MM 更新」，Escape 收起；`info` 為 `null` 時元件文字是「還沒有資料」；亮暗按鈕展開三個 icon 選項，選了暗之後 `localStorage` 的 `console-color-scheme` 是 `dark`；手機底部導覽與「電腦版」連結的既有測試不變；`mobile.css` 有 repo 最大寬 150px 與浮層左右貼齊的規則；既有 `mobile.test.tsx` 其他測試通過；`npm test`、`npm run build`、`npm run check:secrets` 通過
  - 驗證站證據：手機寬（390）頂端截圖，亮與暗各一張，看得到標題、repo、亮暗按鈕一列；repo 浮層展開的截圖，看得到全名與憑證狀態、沒超出視窗；亮暗下拉展開的截圖，三個 icon、沒有字。seed 的 repo 名不夠長而錄不到截斷時，在證據裡寫明
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8_
  - _Boundary: 手機頂端_
