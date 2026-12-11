# 實作任務 — usage-monitor-report

順序：1 → 2 → 3 → 4。第 2 塊等第 1 塊，第 3 塊等第 2 塊，第 4 塊等第 2、3 塊。

- [x] 1. 計算
- [x] 1.1 型別與報告的讀取
  - `src/shared/model.ts` 新增 `ReportsResponse`、`ReportBody`、`ReportNext`、`ReportMetric`（設計 6.2）
  - 新增 `src/server/local/reports.ts` 的 `listReports`、`readReport`：只收 `<日期>.md` 且日期是真的；新到舊；目錄不存在是 `ok: true` 空清單，其他錯是 `ok: false`；單檔符號連結出界、非一般檔、超過 `MAX_FILE_BYTES` 是 `null`，不快取失敗；用 `listDirCached`、`readTextCached`
  - 可觀察完成狀態：單元測試證明 `2026-02-30.md`、`.txt`、子目錄略過；清單由新到舊；目錄不存在回 `{ ok: true, dates: [] }`、目錄是檔案回 `{ ok: false }`；一份讀不到時別份照讀；同一份在簽名沒變時 `readFileSync` 只呼叫一次。`npm test` 與 `npm run build` 綠
  - _Requirements: 4.7, 5.1, 5.2, 5.3, 6.2, 7.2_
  - _Boundary: 計算_
- [x] 1.2 指標表與下一份
  - `parseMetrics(text)`：依設計 6.1 的規則回固定四筆；`computeNext(latest, everyDays, nowMs)`：回 `none`、`no-interval`、`ok`（含 `overdue_days`，0 是準時）
  - 可觀察完成狀態：單元測試證明：用測試內嵌的合成報告文字（不讀真實檔），四筆順序固定；缺一列、某列只有兩欄、標題沒有表、沒有標題，各自 `readable: false` 而其他列照常；「沒有來源」「沒有」與含 `<script>` 的值原樣回；剛好第 7 天是準時、第 8 天逾期 1 天；跨月、跨年、閏日；`everyDays` 為 0、負數、小數、字串、缺都是 `no-interval`；`latest` 為 `null` 是 `none`
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 3.2, 3.4, 3.6_
  - _Boundary: 計算_

- [x] 2. 路由
- [x] 2.1 兩條 GET 路由
  - 新增 `src/server/routes/usage-reports.ts`：`GET /api/usage/reports`、`GET /api/usage/reports/:date`；`Cache-Control: no-store`；只有 GET
  - `src/server/app.ts` 註冊；`src/server/main.ts` 新增 `reportsDirs()`：github 模式 `<local_path>/docs/reports`，seed 模式 `seed/reports` 與 `seed/reports-extreme`；`factory.json` 沿用 `usageDirs` 的 `configFile`
  - `:date` 先過 `^\d{4}-\d{2}-\d{2}$` 再在清單裡找；找不到與讀不到同樣回 `content: null`；路徑由清單的檔名組
  - `every_days` 讀 `monitor.report_every_days`（`readJsonCached`），缺、壞、讀不到是 `no-interval`，不用預設值
  - 可觀察完成狀態：路由測試證明 `ok: false` 時只有 `ok`；`:date` 為 `../x`、`%2f`、不在清單的日期都回 `content: null`，而且用假的 `FsOps` 看，沒有讀到 `docs/reports/` 以外的路徑；回應裡沒有檔案路徑；`factory.json` 缺或壞時 `next.state` 是 `no-interval`；github 模式忽略 `seed-reports`；seed 專用的目錄不存在時當沒有檔，不當失敗
  - _Requirements: 2.5, 3.3, 3.6, 3.7, 4.1, 4.2, 4.3, 4.7, 5.2, 7.1, 7.2, 7.3_
  - _Boundary: 路由_
- [x] 2.2 seed 情境開關與請求預算
  - 只有 seed 模式讀 `?seed-reports=`（逗號可接多個），值：`overdue`（「今天」往後撥 10 天）、`one`（只留最新一份）、`empty`、`fail`、`fail-file`（最舊一份讀不到）、`extreme`（讀 `seed/reports-extreme/`）；兩條路由都讀同一個值
  - 請求預算測試：注入假的 `FsOps` 呼叫 `GET /api/usage/reports` N 次（模擬 60 秒、每 30 秒一次、目錄沒變），每個報告檔 `readFileSync` ≤ 1 次、`readdirSync` ≤ N 次，假的 octokit `request` 呼叫數 = 0；另一條：同一個測試連呼叫 `/api/usage`、`/api/usage/where`、這一條，報告與動作紀錄檔的內容各 ≤ 1 次
  - 可觀察完成狀態：六個情境值各有一條路由測試，結果符合設計第 8 節那張表；請求預算測試在 `npm test` 裡，超過上限就紅
  - _Requirements: 6.2, 6.3, 8.2_
  - _Boundary: 路由_

- [x] 3. 預覽初始資料
- [x] 3.1 報告與設定檔
  - 新增 `seed/reports/2026-11-20.md`、`2026-11-27.md`、`2026-12-03.md`：合成的，照真的報告格式（有「四個量測指標」表）。最新一份交付量與 token 時間的上一段是數字，人的時間與判準落差寫「沒有來源」；最舊一份的上一段寫「沒有（這是第一份）」
  - 新增 `seed/reports-extreme/`：40 份以上的日期、一份很長（超過一個畫面很多倍）的報告、最新一份指標值很長而且少一列
  - `seed/factory.json` 加 `"monitor": { "report_every_days": 7 }`，其餘不動
  - 可觀察完成狀態：用第 2 塊的路由讀預設目錄得到 3 個日期、`next` 是準時（`seed/now.txt` 下）；`seed/factory.json` 加了那一格而 `/api/usage/where` 的 `ratio` 仍是 2；現有各頁的測試不改仍全綠
  - _Requirements: 8.1, 8.2, 8.5_
  - _Boundary: 預覽初始資料_
- [x] 3.2 `seed-verify` 與 `contract.json`
  - _偏離原計畫：「seed/traces、seed/where-traces 沒有改」沒有可比對的基準，改成在 seed-verify 釘兩個目錄內容的 sha256。要改那兩個目錄，連雜湊一起改。_
  - _偏離原計畫：很長的那一份報告約 75 行，每行含 HTML 與像連結的字；長度仍是一個畫面的數倍。_
  - `scripts/seed-verify.mjs` 加設計 6.4 那幾條檢查，並檢查 `seed/traces/`、`seed/where-traces/` 沒有改
  - 改 `contract.json` 的 `preview.scenarios`：加六條，`from` 都寫 `specs/usage-monitor-report/`（逾期、只有一份、沒有任何報告、報告目錄讀取失敗、有一份報告讀取失敗、極端量），`how` 寫「seed 模式，開 #/usage，網址加 ?seed-reports=<值>」
  - 可觀察完成狀態：`npm run seed:verify` 通過；故意刪掉最新一份報告的「沒有來源」時它紅；`contract.json` 的 `preview.scenarios` 多六條、每條的 `how` 裡的值是第 2 塊開關認得的六個值之一
  - _Requirements: 8.3, 8.4_
  - _Boundary: 預覽初始資料_

- [ ] 4. 畫面
- [ ] 4.1 資料與元件
  - 新增 `src/web/usage/reports/api.ts`（`reportsUrl`、`reportUrl`、`fetchReports`、`fetchReport`；`seed-reports` 只放行六個值）、`useReports.ts`（照 `useWhere`：`tick` 變才讀、沒有計時器、失敗保留上一次並回 `stale`、選別份時多讀第二條）
  - 新增 `ReportsSection.tsx`、`NextReportCard.tsx`、`MetricsCard.tsx`、`ReportContentCard.tsx`：欄位來源照設計 6.3 那張表；全文放在 `<pre>` 的文字節點，不用 `dangerouslySetInnerHTML`；日期切換鈕 `aria-pressed`，限高可捲；全文容器可用鍵盤聚焦
  - `src/web/usage/UsagePage.tsx` 在 `WhereSection` 後面掛 `ReportsSection`（`usage === null` 那一支也掛）；`src/web/styles.css` 加樣式
  - 可觀察完成狀態：元件測試證明：三張卡各有標題；逾期顯示「逾期 N 天」加圓點、準時顯示「準時」；`no-interval`、`none` 各寫出字樣；指標 `readable: false` 寫「讀不出來」、「沒有來源」原樣、不出現「0」；全文含 `<b>` 與像連結的字時 DOM 裡沒有 `<b>`、沒有 `<a>`；點另一個日期才呼叫第二條、選的日期在重讀後還在、不在回最新；重讀失敗保留舊內容並寫出失敗；這一區失敗時第一區與第三區照常；整頁沒有新增會送出事件的按鈕。`npm test` 與 `npm run build` 綠
  - 驗證站證據：預設畫面；`seed-reports` 的六個情境各一張；點到另一份與點到讀不到那一份各一張；亮色與暗色各一張；窄視窗一張
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.2, 2.3, 2.4, 2.5, 2.6, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 5.1, 5.2, 5.4, 6.1, 6.4, 7.4_
  - _Boundary: 畫面_
