# 實作任務 — weekly-conclusion

順序：1 → 2 → 3 → 4。每一塊合併後 CI 都是綠的（見 design 第 10 節）。第 1、2 塊沒有畫面。初始資料在第 3 塊，排在第 4 塊（畫面）之前。

- [x] 1. 規則與型別
- [x] 1.1 門檻常數與白話原因表
  - 新增 `src/shared/weekly-rules.ts`，內容照 design 6.1：`WINDOW_DAYS`、`COVER_MIN_DAYS`、`DONE_MIN_TASKS`、`ROUNDS_MIN`、`STOP_SHARE_PCT`、`CPU_WAIT_SHARE_PCT`、`CHANGE_PCT`、`ROW_GAP_MAX_MS`、`SEGMENT_GAP_MAX_MS`、`WINDOW_BUCKET_MS`、`REDO_STATIONS`、`REASON_TEXT`
  - 可觀察完成狀態：5、10、20、3 天、5 筆、20 輪這幾個數字在 `src/` 底下只出現在 `weekly-rules.ts` 一個檔案；有一個單元測試 import 它並檢查每個常數的值與 `REASON_TEXT` 三個鍵
  - _Requirements: 3.7, 7.6, 1.11_
  - _Boundary: 規則與型別_
- [x] 1.2 回應型別
  - 在 `src/shared/model.ts` 新增 `Verdict`、`Seg`、`WeeklyTrace`、`WeeklyStep`、`WeeklyQuestion`、`WeeklyResponse`，形狀照 design 6.1
  - 可觀察完成狀態：`npm run typecheck`（或 `checks.json` 裡對應的型別檢查）通過；型別裡沒有任務標題、內文、路徑、動作紀錄指令與輸出、commit 訊息的欄位
  - _Requirements: 10.2, 10.3, 5.1_
  - _Boundary: 規則與型別_

- [x] 2. 計算
- [x] 2.1 讀取器與既有函式的匯出
  - `where-rounds.ts`：`WhereRound` 多 `ms: number | null`（根 span 結束減開始），其他欄位不動；`traces.ts` 匯出 `durationOf`；`where-stats.ts` 匯出 `medianOf` 與 `isHeavy(tokens, median, ratio)`，`computeWhere` 改呼叫它
  - 新增 `dispatch-rounds-full.ts`（`readDispatchRows`，壞行略過，簽名沒變回上次的清單；`running` 數字與編號陣列都收；`halt` 空字串當 `null`）、`factory-log.ts`（`readLogRows`，解析「## 帳」底下的表）、`factory-commits.ts`（`readFactoryCommits`，唯讀 `git log`、路徑只有 `.factory/factory.json`、只取 sha 與時間，失敗回 `null`）
  - 可觀察完成狀態：`/api/usage/where` 既有測試全部照舊通過、回應不變；讀取器單元測試涵蓋壞行、簽名沒變不重讀、帳本沒有那一節或日期壞、`git log` 失敗回 `null` 不丟錯
  - _Requirements: 3.6, 4.3, 10.5, 10.6_
  - _Boundary: 計算_
- [x] 2.2 `computeUpgrade`
  - 新增 `weekly-upgrade.ts`，照 design 6.2 第一題：窗口、列的時間、四步、結論、`spans` 追查
  - 可觀察完成狀態：單元測試涵蓋 剛好 5%、剛好 20%、剛好 3 天的邊界；不夠時停在第一步且 `steps` 沒有後面的步驟、`stopped_at` 與 `skipped_why` 有值；沒有機器資料的列不進 CPU 的分母；Claude 與 GitHub 兩項都達標時結論兩項都寫；三項都沒達標寫「這週沒有明顯被擋」；追查名單全部帶，由新到舊
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 5.2, 7.1, 7.3, 7.4_
  - _Boundary: 計算_
  - _偏離原計畫：三個函式共用的窗口與格式化多了 `weekly-common.ts`（File Structure Plan 沒列），避免三份重複。_
- [x] 2.3 `computeBetter`
  - 新增 `weekly-better.ts`，照 design 6.2 第二題：做完的任務算在最早上線那一週、中位數、重做率只算實作審查驗證、變化與指標判斷、綜合、第 6 步 `changes`
  - 可觀察完成狀態：單元測試涵蓋 剛好 10%、上週 0、兩週都 0、一個指標沒有資料不用它判斷、兩好一壞是「看不出來」、兩個以上同向且沒有反向才下結論、任何一週不足 5 筆停在第一步、commit 為 `null` 時第 6 步仍有帳本列且整題不失敗
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.8, 5.3, 7.2_
  - _Boundary: 計算_
- [x] 2.4 `computeFocus`
  - 新增 `weekly-focus.ts`，照 design 6.2 第三題：用 `isHeavy`、`ratio` 與 `min_runs` 讀 `monitor.outliers`（缺或壞用預設）、多花、占比、每一站一步並由多到少排、平手三層、上週對照只並排
  - 可觀察完成狀態：單元測試涵蓋 `ratio` 讀設定、少於 `min_runs` 整站不比、多花加總、平手規則三層並在步驟寫明用了哪一條、沒有任何特別重的輪時結論「這週沒有特別重的輪」且不指一站、全部缺 token、本週少於 20 輪停在第一步
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.10, 5.4, 5.6, 7.3_
  - _Boundary: 計算_

- [x] 3. 路由與初始資料
- [x] 3.1 路由與重算的快取
  - 新增 `routes/usage-weekly.ts`：`GET /api/usage/weekly`、`Cache-Control: no-store`、只有 GET；三題各自 try／catch；結果以 design 6.3 的鍵快取；`app.ts` 註冊並傳入與 `usage-where` 同一份目錄、派工紀錄、帳本、設定、本機路徑；`main.ts` 給 github 模式三個檔案路徑與 `local_path`
  - 可觀察完成狀態：路由測試：一題丟錯另外兩題照回；目錄不存在三題都是 `{ ok: false }`；回應序列化後找不到固定的標題、內文、路徑、commit 訊息字串；github 模式沒有任何 octokit 呼叫；請求預算測試（design 第 9 節：60 秒每 30 秒呼叫，檔案沒變時派工紀錄、帳本、`factory.json`、每個動作紀錄檔的 `readFileSync` 各 ≤ 1 次、`git log` ≤ 1 次、octokit 呼叫 0；連呼叫 where 與 weekly，動作紀錄檔內容仍 ≤ 1 次）在 `commands.test` 裡執行，超過就紅
  - _Requirements: 4.9, 5.7, 8.1, 8.3, 8.4, 9.4, 9.5, 9.6, 10.1, 10.2, 10.3, 10.4, 10.6_
  - _Boundary: 路由與初始資料_
- [x] 3.2 seed 情境與預覽登記
  - 新增 `seed/weekly/weekly.json`：預設、`thin`、`quiet`、`unclear`、`worse`、`fail-upgrade`、`fail-better`、`fail-focus`，追查名單有一份 ≥ 100 筆、有一個很長的標題；seed 模式讀 `?seed-weekly=` 指到的情境，其餘值丟掉，github 模式不看這個參數；`main.ts` seed 模式給該檔；`scripts/seed-verify.mjs` 檢查涵蓋；改 `.factory/contract.json` 的 `preview.scenarios` 加五條（design 第 10 節，`from` 是 `specs/weekly-conclusion/`）
  - 可觀察完成狀態：`npm run seed:verify` 通過且在 `weekly.json` 缺任何一種情境時變紅；`contract.json` 的 `preview.scenarios` 多出五條且格式通過合約檢查；路由測試：seed 模式回指定情境、不認得的值回預設、github 模式忽略該參數
  - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6_
  - _Boundary: 路由與初始資料_
  - 驗證：沒有可操作的畫面（前端還不呼叫這條路由），證據指向測試

- [x] 4. 畫面
- [x] 4.1 資料層與顏色對照
  - 新增 `web/usage/weekly/api.ts`（`fetchWeekly`，只放行 `seed-weekly` 的幾個值）、`useWeekly.ts`（`active` 時讀、跟 `tick`、不起計時器、失敗留上一次並標示重讀失敗）、`format.ts`（`verdict` 對到顏色與字樣；時間與時數寫法）
  - 可觀察完成狀態：前端測試：只有 `better` 用藍；`pass` 與連結是一般文字色；沒有超過標準的數字沒有色 class；重讀失敗保留上一次；`src/web/usage/weekly/` 沒有 `5`、`10`、`20` 的比較式（grep 式測試）
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 7.6, 9.4, 9.7_
  - _Boundary: 畫面_
- [x] 4.2 區塊、步驟列、追查面板、圖例
  - 新增 `WeeklySection`、`QuestionColumn`、`StepRow`、`TracePanel`、`Legend`；掛在 `UsagePage` 最上面並多收 `repo`；`App.tsx` 傳 `repo={state.info.repo}`；`WhereSection.tsx` 外框多一個 `id` 當錨點；樣式寫進 `styles.css`；展開狀態由 `WeeklySection` 持有
  - 可觀察完成狀態：前端測試：每一步兩行；`stopped_at` 之後不畫；一題 `ok: false` 只那一欄寫失敗；整條讀不到且沒有上一次時三欄各寫失敗；追查清單全部列出、沒有「另 N 筆」、在框內捲動；展開的追查重讀後沒收起；任務連到 `#/task/<編號>`、commit 連到 GitHub 的 commit 頁；沒有任何 `<button>` 改狀態；有「只給建議，不改任何東西」；標題與展開狀態有 `aria`
  - _偏離原計畫：守門測試不准直接寫 `<button>`、`<ol>`、`<li>`，也不准 `→` 字元，所以展開鈕用 `UnstyledButton`，步驟清單用 `role="list"`／`role="listitem"` 的 `div`，「所以」前綴寫成「所以 」。_
  - 驗證站證據：預覽 `#/usage` 1280 × 720 一眼看到三句結論；預設、`thin`、`quiet`、`worse`、`fail-upgrade` 各錄一段，追查清單點得開並可捲動；窄螢幕三欄直排
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 5.1, 5.5, 5.6, 5.8, 5.9, 5.10, 7.4, 7.5, 8.2, 9.1, 9.2, 9.3, 9.6, 9.8, 9.9_
  - _Boundary: 畫面_
