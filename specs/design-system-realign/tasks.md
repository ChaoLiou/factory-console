# 實作任務 — design-system-realign

兩塊互相沒有依賴，順序無所謂。兩塊都只動 Markdown，沒有畫面，驗證：沒有可操作的畫面，證據指向 diff 與文字比對。`spec.json` 一律不動。

- [x] 1. status-cards-kpi 對照
- [x] 1.1 改 `specs/status-cards-kpi/` 的 `design.md`、`tasks.md` 與 `requirements.md` 的 R11.2 一句
  - 依 `design.md` 6.1 的 A1 至 A8 與 A6、A7 兩張表，逐列在原處改寫，不另開附錄
  - `design.md` 改 6.1、6.2、6.4、9、11；A7 與 A8 各寫一句「不照規範，理由」；11 第 5 條改成 6.1 最後一列的寫法
  - `requirements.md` 只改 R11.2 那一句，改成：`If 讀取任務或動作紀錄失敗, then the 進行中卡 shall 顯示原本讀得到的筆數，下段寫「讀取失敗」，不顯示猜測的時間。`
  - `tasks.md` 改 2.1（`Card` 新增 `failed`、`runs` 為 `null` 或 `ok: false` 時為 `true`、測試改驗「讀取失敗」）與 3.2（下段寫「讀取失敗」、不再驗「沒有任何字」、`styles.css` 那一條改成「卡的樣式沒有寫死色碼」）的完成狀態
  - 不動第 1 塊、已勾的 `[x]` 與 `_偏離原計畫_`、`spec.json`
  - 子任務 #484、#485、#486 還開著，內文用 `gh issue edit` 改成與 `tasks.md` 同字；沒有權限就在 PR 內文寫「子任務內文待改」並停下來
  - 改完在 #469 留一則留言，列出改了哪幾處
  - 可觀察完成狀態：在 `specs/status-cards-kpi/` 的 `requirements.md`、`design.md`、`tasks.md` 搜尋「下段沒有任何字」是 0 筆；`design.md` 含 `failed`、`Code`、`Tooltip`、`Field Label`、`Primary Metric`，並含 A7、A8 的「不照規範」句；第 12 節每條驗收條件仍對到某一塊；兩份 `tasks.md` 第 1 塊與 `spec.json` 的 diff 為空；每一條完成狀態仍帶 `_Requirements_` 與 `_Boundary_`；#484、#485、#486 內文與 `tasks.md` 對應那一條同字；#469 上有一則列出改動的留言
  - 驗證：沒有可操作的畫面，證據指向 diff 與文字比對
  - _Requirements: 2.1, 2.2, 2.3, 2.5, 4.1, 4.2, 4.3, 4.4, 4.5_
  - _Boundary: status-cards-kpi 對照_

- [x] 2. pipeline-map-card-row 對照
- [x] 2.1 改 `specs/pipeline-map-card-row/` 的 `design.md` 與 `tasks.md`
  - 依 `design.md` 6.2 的 B1 至 B5，逐列在原處改寫
  - `design.md` 改 6.1、6.2、9、11；B4 寫明偏離 Primary Title 的理由與對到 R2.4（130px 放得下 8 個中文字）
  - `tasks.md` 改 2.2、2.3 的完成狀態：`#編號` 用 `Code`、標題截斷外面包 Tooltip 內容是 `#編號 標題`、等待時間與「＋N 筆」的 N 用等寬數字 class、`.box-cards` 仍在樣式檔、其餘用 props、Flex 子項目 `miw={0}`；不再要求 `title` 屬性與 `.mc-title` 手寫 CSS
  - 不動第 1 塊、已勾的 `[x]`、`spec.json`
  - 子任務 #480、#481 還開著，內文用 `gh issue edit` 改成與 `tasks.md` 同字；沒有權限就在 PR 內文寫「子任務內文待改」並停下來
  - 改完在 #474 留一則留言，列出改了哪幾處
  - 可觀察完成狀態：`specs/pipeline-map-card-row/design.md` 含 `Code`、`Tooltip`、`miw`、`tabular-nums`，並含 B4 的偏離理由與 R2.4；第 12 節每條驗收條件仍對到某一塊；`tasks.md` 第 1 塊與 `spec.json` 的 diff 為空；每一條完成狀態仍帶 `_Requirements_` 與 `_Boundary_`；#480、#481 內文與 `tasks.md` 對應那一條同字；#474 上有一則列出改動的留言
  - 驗證：沒有可操作的畫面，證據指向 diff 與文字比對
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 4.1, 4.2, 4.3, 4.4, 4.5_
  - _Boundary: pipeline-map-card-row 對照_
