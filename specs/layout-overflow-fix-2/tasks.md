# 實作任務 — layout-overflow-fix-2

- [x] 1. 決定頁先後圖
- [x] 1.1 先後圖有明確畫布，外框捲動
  _偏離原計畫：沒有在 seed 模式用瀏覽器量 `.react-flow` 實際高度（這個執行環境沒有可用的瀏覽器量測），成因照 design 6.1 的推測做；由驗證站的量測確認。_
  - 先在 seed 模式量 `#/decide/110` 的 `.react-flow` 實際高度，確認成因；不一樣就寫 `_偏離原計畫_`
  - `BlockedGraph.tsx`：`ReactFlow` 外包一層 `div`，行內寬 `g.width`、高 `max(FLOW_HEIGHT, g.height)`
  - `.blocked-flow` 保持 `overflow: auto`、`max-width: 100%`
  - 更新 `BlockedGraph.test.tsx`
  - 可觀察完成狀態：9 個框時，畫布容器的行內寬高等於 `g.width` 與 `max(FLOW_HEIGHT, g.height)`；畫面上沒有「放不下」字樣；每一個框的編號都在畫布內；0 個框時整區不出現；`npm test` 全過
  - 驗證站證據：`#/decide/110` 在 1440、1280、1024 寬的先後圖截圖，含捲動到底的一張，附每個框是否在畫布內的量測
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_
  - _Boundary: 決定頁先後圖_

- [x] 2. 決定頁右欄按鈕
- [x] 2.1 按鈕字完整、高度跟著行數
  - 先在 seed 模式量兩顆按鈕的 `scrollHeight` 與 `clientHeight`，確認是哪一層裁掉；不一樣就寫 `_偏離原計畫_`
  - _偏離原計畫：工人的環境沒有瀏覽器（沒有 Playwright），量不了 `scrollHeight`。照設計 6.2 的推測同時蓋 button、`.mantine-Button-inner`、`.mantine-Button-label` 三層。實際是哪一層裁掉，由驗證站的量測確認。_
  - `styles.css`：`.decision-right` 底下按鈕設 `--button-height: auto` 與 `min-height`，`.mantine-Button-inner`、`.mantine-Button-label` 設 `height: auto`、`overflow: visible`、`white-space: normal`
  - 更新樣式規則測試
  - 可觀察完成狀態：`.decision-right` 底下按鈕與 label 的規則含 `height: auto` 與 `overflow: visible`；`npm test` 全過
  - 驗證站證據：`#/decide/110` 在 1440、1280、1024 寬的右欄截圖，附每顆按鈕 `scrollHeight` 不大於 `clientHeight`、右欄沒有水平捲動的量測
  - _Requirements: 2.1, 2.2, 2.3, 2.4_
  - _Boundary: 決定頁右欄按鈕_

- 不做 3. 產線頁關卡卡片
  - 廠主決定先不做（#332 換成 `fac-wont-do`，廠主在 Claude Code 對話裡回答，2026-12-08，原話：「好 好」）。產線圖要改版，另開成 #334，已上線。以下內容保留當紀錄，沒有實作。
- 不做 3.1 標題兩行、標籤不超出
  - `styles.css`：`.map-box .task-title` 設 `flex: 1 1 100%`、`white-space: normal`、兩行截斷；圖示 `order` 改 2；`.map-box .age-badge` 設 `flex: 0 1 auto`、`min-width: 0`、`max-width: 100%`、`white-space: normal`、`overflow-wrap: anywhere`
  - 不改 `.map-grid` 的欄數與卡片寬度
  - 更新樣式規則測試
  - 可觀察完成狀態：`.map-box .task-title` 的規則含兩行截斷；`.map-box .age-badge` 的規則允許換行；`npm test` 全過
  - 驗證站證據：`#/` 在 1440、1280、1024 寬的產線圖截圖，附規格關卡、審查關卡、驗證關卡每個子元素右邊不超過所在框的量測，含等了 300 天以上那一格
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 4.1, 4.2_
  - _Boundary: 產線頁關卡卡片_
