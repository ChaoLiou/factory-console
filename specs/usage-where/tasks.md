# 實作任務 — usage-where

來源任務：#735。需求見 `requirements.md`，設計見 `design.md`。順序 1 → 2 → 3 → 4，每一塊合併後 CI 都是綠的。

- [x] 1. 計算
- [x] 1.1 輪的讀取與簽名快取
  - `src/server/local/traces.ts` 匯出 `taskOf`、`resultOf`、`str`，函式本體不動
  - 新增 `src/server/local/where-rounds.ts`：`readWhereRounds(dirs, cache?)`，根 span 讀成 `WhereRound`，缺的欄位是 `null`，沒有開始時間的略過，同一 `spanId` 只算一次，用 `readableFile` 與 `MAX_FILE_BYTES`
  - 任何一個目錄讀不到回 `ok: false` 且不快取失敗；空目錄回 `ok: true`；簽名沒變回上次的清單
  - 可觀察完成狀態：單元測試涵蓋缺 token、缺金額、缺站別、缺任務編號的輪都被收；`fac-monitor` 的輪被收；無開始時間的輪被略過；重複 `spanId` 只算一次；目錄讀不到時 `ok: false` 且下一次重讀；簽名不變時第二次呼叫不再讀檔；`traces.ts` 現有測試一個字沒改仍通過
  - _Requirements: 2.5, 3.4, 7.1, 7.3, 7.4, 8.3, 9.3_
  - _Boundary: 計算_
- [x] 1.2 統計純函式與共用型別
  - `src/shared/model.ts` 新增 `WhereResponse` 與子型別
  - 新增 `src/server/local/where-stats.ts`：`computeWhere(rounds, { range, nowMs, ratio })`，規則照 `design.md` 6.2
  - 可觀察完成狀態：單元測試涵蓋三個範圍在 24 小時前一毫秒與後一毫秒的邊界；總量含無任務編號的輪；缺值只計入缺了幾輪、全缺時是 `null` 不是 0；占比分母是總量、四捨五入、`unknown_rounds`；各站中位數含無任務編號的輪、偶數輪取平均、全缺是 `null`；最重的任務同數取編號小、`null` 排最後、不到 10 筆不湊；特別重剛好 2 倍算、不到不算、中位數 0 或 `null` 整站不判斷、不要求同任務 3 輪、`ratio` 改 3 結果跟著變；來回次數與重讀占幾成的輪與任務算法、缺值是 `null`；沒有輪時各欄是空而不是 0；`trace-stats.ts` 與任務頁「偏高」的現有測試不改仍通過，這一區的字樣不含「偏高」
  - _Requirements: 1.3, 2.1, 2.2, 2.3, 2.5, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 4.1, 4.2, 4.3, 4.5, 4.8, 5.1, 5.2, 5.3, 5.4, 5.6, 5.7, 5.8, 6.3, 6.4, 6.5_
  - _Boundary: 計算_

- [x] 2. 路由
- [x] 2.1 `GET /api/usage/where`
  - 新增 `src/server/routes/usage-where.ts`，`src/server/app.ts` 註冊，`src/server/main.ts` 在 seed 模式多給 `seed/where-traces` 與 `seed/where-extreme` 目錄
  - `range` 只放行 `24h`、`7d`、`all`，其他當 7d；`Cache-Control: no-store`；只有 GET；讀取失敗回 HTTP 200 與 `ok: false`
  - `ratio` 讀 `factory.json` 的 `monitor.outliers.ratio_to_median`（走 `readJsonCached`），缺或壞用 2
  - `monitor` 取全部輪裡最後一輪 `fac-monitor`，不受範圍影響；沒有是 `none`
  - seed 模式讀 `?seed-where=`（`empty`、`no-monitor`、`fail`、`extreme`，可用逗號接多個）；github 模式不看
  - 可觀察完成狀態：路由測試涵蓋 `range` 其他值當預設；`ok: false` 時其餘欄位是空的；github 模式忽略 `seed-where`；回應不含路徑與 span 文字欄位；`ratio` 缺或壞時是 2；`monitor` 不隨 `range` 變；缺目錄時回空狀態。請求預算測試：注入假的 `FsOps`，模擬 60 秒、每 30 秒呼叫一次且目錄沒變，每個動作紀錄檔 `readFileSync` 總共 ≤ 1 次，`readdirSync` ≤ 呼叫次數，假的 octokit `request` 呼叫數 = 0；同一個測試連呼叫 `/api/usage` 與 `/api/usage/where`，檔案內容仍 ≤ 1 次。以上都在 `commands.test` 裡
  - _Requirements: 1.6, 2.5, 5.1, 7.1, 7.2, 7.3, 7.4, 7.5, 8.2, 9.3, 9.6, 10.1, 10.2, 10.3, 10.5, 10.6_
  - _Boundary: 路由_

- [x] 3. 預覽初始資料
- [x] 3.1 第三區的初始資料與情境
  - 新增 `seed/where-traces/where-*.json`：時間相對 `seed/now.txt`，一部分在 24 小時內、一部分在 24 小時到 7 天之間、一部分更早；至少 8 站、10 筆以上任務、至少一輪達同站中位數 2 倍、一筆 `fac-monitor`；任務編號多數取自 `seed/issues.json`，另放幾筆沒有的；一個「特別重」的輪屬於只有 1 到 2 輪的任務，另用現有 `t102` 當「偏高」的例子
  - 新增 `seed/where-extreme/where-*.json`：很大的 token、缺 token 與缺金額的輪、不帶站別的輪
  - 改 `.factory/contract.json` 的 `preview.scenarios` 加四條：這段時間沒有紀錄（`empty`）、還沒有監控紀錄（`no-monitor`）、動作紀錄讀取失敗（`fail`）、極端量（`extreme`），`from` 都寫 `specs/usage-where/`
  - 改 `scripts/seed-verify.mjs` 加第三區初始資料的檢查
  - 可觀察完成狀態：`npm run seed:verify` 通過，且它檢查了：兩個新目錄的檔案合法、三個範圍都有輪、至少 8 站有輪、10 筆以上任務、至少一輪達同站中位數 2 倍、有一輪 `fac-monitor`；`seed/traces/` 的檔一個字不變；`contract.json` 的 `preview.scenarios` 多出四條且 `name`、`how`、`from` 都有；現有各站平常與任務詳細頁輪表的測試不改仍通過
  - 驗證：沒有可操作的畫面（第 4 塊才有）
  - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6_
  - _Boundary: 預覽初始資料_

- [ ] 4. 畫面
- [ ] 4.1 第三區的元件與接上用量頁
  - 新增 `src/web/usage/where/`：`WhereSection.tsx`（標題列：切換、監控上一次跑）、`TotalCard.tsx`、`StationShareCard.tsx`、`TopTasksTable.tsx`、`HeavyRoundsTable.tsx`、`useWhere.ts`、`api.ts`、`format.ts`
  - `src/web/usage/UsagePage.tsx`、`src/web/App.tsx` 把 `tick` 與 `active` 傳下去，第三區掛在四張卡下面；`src/web/styles.css` 加樣式
  - `useWhere(active, tick, range)`：`range` 變立即讀並中止還在飛的那一次；失敗保留上一次並標 `stale`；沒有自己的計時器；`api.ts` 只放行三個 `range` 與四個 `seed-where` 值
  - 標題用 `tasks` 找，找不到只寫 `#編號`；連結 `#/task/<編號>`；「細節」按鈕 `aria-expanded`，展開狀態重讀後保留；長標題截斷加 Tooltip；中位數窄視窗用 CSS 換行
  - 不新增任何打 GitHub 的請求、不新增按鈕或寫入路徑
  - 可觀察完成狀態：元件測試涵蓋每一塊的空狀態與失敗；缺值寫「沒有紀錄」不寫 0；切換鈕 `aria-pressed` 跟著目前範圍；切換立即重讀並中止上一次；重讀失敗保留舊數字並寫出失敗；換範圍期間標題列寫「更新中」；任務編號連結到 `#/task/<編號>`；「細節」鍵盤可開且 `aria-expanded` 正確；第三區失敗時第一區四張卡照常；這一區的字樣不含「偏高」；每張卡與表有可讀的標題；任務頁與各輪表的現有測試不改仍通過
  - 驗證站證據：預設畫面（7 天）；24 小時與全部各一張；第 8 節四個情境各一張；展開細節一張；亮色與暗色各一張；特別重與「偏高」並存各有一個例子的畫面；窄視窗不橫向捲動
  - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.6, 2.4, 2.6, 3.1, 3.2, 3.3, 3.5, 3.6, 3.7, 4.2, 4.4, 4.5, 4.6, 4.7, 5.4, 5.5, 5.6, 6.1, 6.2, 6.5, 6.6, 7.1, 7.3, 7.4, 8.1, 8.2, 8.4, 8.5, 9.1, 9.2, 9.4, 9.5, 10.1, 10.4_
  - _Boundary: 畫面_
