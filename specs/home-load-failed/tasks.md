# 實作任務 — home-load-failed

三塊，依序 S1 → G1 → G2。每一塊只動 `src/web/` 或讀取路由，新參數都有預設值，合併後 CI 照樣綠。

Requirement 4 第 2 條沒有對到畫面（design 第 11 節 Q1），沒有任務掛它。它的意思由 G1 的「動作紀錄沒讀到」那一行涵蓋（Requirement 3 第 4 條）。

- [x] 1. S1 預覽造得出失敗
- [x] 1.1 server 在 `seed` 模式認 `seed-fail` 參數
  - `src/server/routes/load.ts` 讀 `seed-fail` 查詢參數，只認 `specs`、`traces`，可用逗號帶兩個，其他值丟掉
  - 只在 `source === "seed"` 時讓那一類丟例外，訊息寫死「預覽模擬的讀取失敗」，不含路徑與憑證
  - `github` 模式一律不看這個參數
  - `src/server/routes/load.test.ts` 加案例
  - 可觀察完成狀態：測試顯示 `seed` 模式帶 `seed-fail=specs` 時，串流裡 `specs` 那一類是 `fail`、原因是「預覽模擬的讀取失敗」、串流沒有中斷、仍有 `ready`；`github` 模式帶同一個參數時結果與不帶時相同；帶不認得的值時等同沒帶
  - 驗證：沒有可操作的畫面，證據指向測試
  - _Requirements: （無。預覽開關，讓 1.1、3.5、3.6、4.1 錄得到證據，見 design 6.3）_
  - _Boundary: S1 預覽造得出失敗_
- [x] 1.2 前端 `runLoad` 轉送 `seed-fail`
  - `src/web/load/useLoad.ts` 的 `runLoad` 從 `window.location.search` 取 `seed-fail`，只放行 `specs`、`traces`，其餘丟掉，轉成 `/api/load` 的查詢參數
  - 沒帶時打的網址與今天一樣
  - 可觀察完成狀態：測試（`fetch` 換成會記錄的假的）顯示沒有參數時打 `/api/load`；`?seed-fail=specs,traces` 時打 `/api/load?seed-fail=specs,traces`；`?seed-fail=relations` 時打 `/api/load`
  - 驗證：沒有可操作的畫面，證據指向測試
  - _Requirements: （無。同 1.1）_
  - _Boundary: S1 預覽造得出失敗_

- [x] 2. G1 首頁標示
- [x] 2.1 `loadGaps` 與 `GAP_EFFECT`
  - 新增 `src/web/load/gaps.ts`：`loadGaps(lines)` 只看 `specs`、`traces`，照 `LOAD_KEYS` 順序，只回 `state === "fail"` 的
  - `reason` 是 `null` 時寫「沒有原因文字」
  - `GAP_EFFECT`：`specs` →「可能少列「等你核准規格」的任務」；`traces` →「任務走過哪幾站可能不完整」
  - 類別名稱用既有 `TEXT[key].name`
  - 可觀察完成狀態：`gaps.test.ts` 顯示 `specs`、`traces` 各自 `fail` 時回哪幾項與順序；`wait`、`run`、`done` 回空陣列；`relations` `fail` 回空陣列；沒有任何一行（空的 `lines`）回空陣列
  - 驗證：沒有可操作的畫面，證據指向測試
  - _Requirements: 1.1, 1.3, 1.4, 3.3, 3.4_
  - _Boundary: G1 首頁標示_
- [x] 2.2 `LoadGapBanner` 元件與首頁位置
  - 新增 `src/web/load/LoadGapBanner.tsx`，`gaps` 空的時候回 `null`
  - 預設收起，只畫標題「⚠ 有 N 類資料沒讀到，首頁可能不完整」；整個元件只有一顆 `<button type="button" aria-expanded>`，展開狀態是元件自己的 `useState(false)`
  - 展開後每一類一行：名稱、原因原文（當文字放，不轉成 HTML）、影響
  - `Home` 新增選用參數 `gaps`，標示是回傳的 `Stack` 第一個子項；`App` 首頁那一支傳 `loadGaps(load.lines)`
  - `src/web/styles.css` 照 `ui/b-banner-detail.html`：警告色 `--warn`；列表容器 `max-height` 加 `overflow: auto`；原因那一格 `overflow-wrap: anywhere` 加自己的 `max-height`；容器 `min-width: 0`
  - 不新增請求，不新增「關掉標示」的狀態
  - 可觀察完成狀態：測試顯示沒有失敗時（讀完、還在讀兩種）首頁 DOM 沒有標示；有失敗時標示排在規格連結與「等廠主」之前；預設只有標題與類數；展開後每一類一行有名稱、原文、影響；原因帶 `<b>` 字樣時畫出來是文字；標示裡只有一顆按鈕，展開收合不呼叫會記錄的假 `fetch`；擋住進入的類 `fail` 且 `ready` 是 `null` 時 `App` 畫讀取畫面、沒有標示；標示出現後再進來的事件不讓它消失、展開狀態保留
  - 驗證站證據：預覽用 `?seed-fail=specs,traces` 開首頁，錄到標示在最上面、警告色、預設收起、展開後兩類各一行
  - 驗證站證據：長原因與很多類在框內換行與捲動，不撐破版面
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.2, 2.3, 3.1, 3.2, 3.5, 3.6_
  - _Boundary: G1 首頁標示_
  - 依賴：S1（驗證站要 `seed-fail` 才錄得到失敗）

- [x] 3. G2 數字旁標記
- [x] 3.1 「等廠主」筆數旁標「可能少算」
  - `Home` 的「等廠主」筆數旁：`gaps` 裡有 `specs` 時畫一個警告色的「可能少算」文字標記；只有 `traces` 或沒有失敗時不畫
  - 筆數、順序、其他數字與產品產線圖照舊，不隱藏
  - `src/web/styles.css` 加標記樣式
  - 可觀察完成狀態：測試顯示 `specs` `fail` 時「等廠主」旁有「可能少算」、筆數與沒失敗時相同；只有 `traces` `fail` 時沒有；沒有失敗時沒有；失敗時其他數字與產品產線圖都還在
  - 驗證站證據：預覽用 `?seed-fail=specs` 開首頁，錄到「等廠主」筆數旁的標記
  - _Requirements: 4.1, 4.3_
  - _Boundary: G2 數字旁標記_
  - 依賴：G1（共用 `Home` 的 `gaps` 參數）
