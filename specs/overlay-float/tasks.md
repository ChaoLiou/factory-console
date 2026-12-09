# 實作任務 — overlay-float

來源任務：#370。設計見 `design.md`（已核准）。三塊互相獨立，任何順序都能合併。

浮層上下順序（每一塊只設自己的那一個值）：頁內提示 50 < 頂端面板 60 < 提示氣泡 70 < repo 資訊 100 < 亮暗下拉 300。

- [ ] 1. A 頂端面板浮起來
- [ ] 1.1 `TopBar` 回傳頂端容器，面板改成浮在下緣靠右
  - `TopBar` 回傳 `<div className="top-wrap">`，裡面依序是 `<header className="top-bar">` 與 `<Panel>`
  - `.top-wrap` 是 `position: relative`，不設 `z-index`
  - `.top-panel` 改成 `position: absolute; top: 100%; right: 0; z-index: 60`，寬度 `min(420px, calc(100vw - 24px))`，`max-height: calc(100vh - 120px)`，`overflow: auto`
  - 不加任何點外面收起的處理；`open`、`toggle`、`onRun` 不動
  - 可觀察完成狀態：測試看得到 `.top-wrap` 的第一個子元素是 `header`、第二個是 `Panel`；讀 `styles.css` 斷言 `.top-panel` 是 `absolute`、`z-index` 為 60、`.top-wrap` 是 `relative`；按「開新任務」再按「跑派工」同一時間只有一個面板；面板開著、重畫之後 `NewTask` 表單裡打的字還在；點面板外面面板仍然開著
  - 驗證站證據：錄按「開新任務」「跑派工」，面板浮在頂端下緣靠右，下面的內容位置不跳
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 4.3, 4.4, 5.5, 6.2_
  - _Boundary: A 頂端面板浮起來_
- [ ] 1.2 守住已經浮著的下拉
  - 加一條測試，讀 `styles.css`，斷言 `.repo-popover` 與 `.theme-menu-list` 仍是 `absolute`，`z-index` 分別為 100 與 300，都高過 `.gate-tip` 與 `.top-panel`
  - 不改這兩個元件的樣式
  - 可觀察完成狀態：測試通過；`.repo-popover` 與 `.theme-menu-list` 在 `styles.css` 的規則與改動前逐字相同
  - _Requirements: 4.1_
  - _Boundary: A 頂端面板浮起來_

- [x] 2. B 頁內提示浮起來
- [x] 2.1 頁內提示固定在視窗右上、頂端下面
  - `Shell` 拿掉 `.shell-tip` 那一層，`GateTip` 直接放在 `main` 裡，在 DOM 的位置不變
  - `.gate-tip` 改成 `position: fixed; right: 12px; top: calc(var(--top-bar-h, 56px) + 8px); z-index: 50`，寬度 `min(420px, calc(100vw - 24px))`，`max-height: calc(100vh - var(--top-bar-h, 56px) - 24px)`，`overflow: auto`，保留 `overflow-wrap: anywhere`
  - 刪掉 `styles.css` 裡 `.shell-tip` 的規則
  - `GateTip.tsx` 不改
  - 可觀察完成狀態：`Shell` 的測試看得到 `GateTip` 的外面沒有 `.shell-tip`；沒有任何一批到的時候，`main` 裡沒有空的包裝層；讀 `styles.css` 斷言 `.gate-tip` 是 `fixed`、`z-index` 為 50、沒有 `.shell-tip` 規則；既有的 `GateTip` 測試（列數上限 3、「知道了」、「允許桌面通知」、`role="status"`、原始碼沒有動畫）照樣過
  - 驗證站證據：用既有的 `seed-poll-script` 造出新到，錄頁內提示出現、捲動、按「知道了」，內容位置不跳，提示捲動時留在原位
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 4.2, 4.3, 4.4, 5.5, 6.1_
  - _Boundary: B 頁內提示浮起來_
- [x] 2.2 `TopBar` 量頂端高度寫進 `--top-bar-h`
  - 在 `useEffect` 裡對 `<header>` 建 `ResizeObserver`，每次變動把 `offsetHeight` 以 px 寫進 `document.documentElement` 的 `--top-bar-h`，用 `style.setProperty`
  - 卸載時 `disconnect`
  - `ResizeObserver` 不存在就什麼都不做，不丟錯
  - 可觀察完成狀態：測試模擬 `ResizeObserver`，回呼帶高度 80 之後 `document.documentElement.style.getPropertyValue("--top-bar-h")` 是 `80px`，高度變 120 之後變 `120px`；元件卸載之後 `disconnect` 被呼叫；沒有 `ResizeObserver` 的環境渲染 `TopBar` 不丟錯
  - _Requirements: 1.2, 5.1, 5.2_
  - _Boundary: B 頁內提示浮起來_

- [x] 3. C 提示氣泡浮起來
- [x] 3.1 `i` 的定義浮在那一列旁邊，同時只開一個
  - `FactoryPanel` 存 `openTerm: string | null`；`Row` 改成收 `open` 與 `onToggle`，不自己存
  - 按另一顆 `i` 時換成那一個；按同一顆時設成 `null`；「收起專有名詞」時設回 `null`
  - `Row` 外層 `position: relative`；`.definition` 改成 `position: absolute; top: 100%; left: 0; z-index: 70`，寬度 `min(360px, calc(100vw - 48px))`，`max-height: 240px`，`overflow: auto`，加背景、框線、陰影
  - `.factory-panel` 底下那張卡改成 `overflow: visible`
  - `InfoButton.tsx` 與 `Definition` 的內容、來源不改
  - 可觀察完成狀態：測試看得到展開專有名詞後按第一顆 `i` 出現一個定義，按第二顆 `i` 之後畫面上只剩第二個定義；再按同一顆之後沒有定義；「收起專有名詞」再展開之後沒有定義自己開著；讀 `styles.css` 斷言 `.definition` 是 `absolute`、`z-index` 為 70、`max-height` 為 240px，且 `.factory-panel` 那張卡是 `overflow: visible`；既有的 `FactoryPanel` 測試照樣過
  - 驗證站證據：在任務詳情頁展開專有名詞、按 `i`，錄氣泡浮在那一列旁邊，下面兩列位置不動
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 4.2, 4.4, 5.5, 6.3_
  - _Boundary: C 提示氣泡浮起來_
