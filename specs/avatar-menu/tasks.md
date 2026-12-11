# 實作任務 — avatar-menu

順序：1 → 2 → 3 → 4，5 等 2（`App.tsx` 持有版本的那一份由 2 接上，5 只往下傳）。

- [x] 1. 版本介面
- [x] 1.1 伺服器 `GET /api/version` 與 `VersionInfo`
  - `src/shared/model.ts` 新增 `VersionInfo`；新增 `src/server/routes/version.ts`，在 `src/server/app.ts` 掛 `registerVersionRoutes`，掛在 guard 之後，唯讀
  - _偏離原計畫：design 沒說 GitHub 時間從哪注入。`createApp` 新增選項 `fetchCommitTime`，由 `main.ts` 在有 octokit 時接 `GET /repos/{owner}/{repo}/commits/{ref}`；seed 的舊版與新版放同一份 `seed/version.json`（`old`、`new` 兩個鍵）。讀檔走 `readJsonCached`，因為 `check:fs-reads` 擋直接讀檔_
  - `commit` 讀 `CONSOLE_COMMIT`，沒有就取 `process.cwd()` 的 `realpath` 最後一段，要 40 位十六進位；都沒有回 `{ commit: null }`
  - `merged_at` 用 GitHub 讀那個 commit 的 committer 時間，成功才存記憶體；失敗不快取，回 `{ commit: null }`
  - seed 模式回 `seed/version.json`，`?seed-version=none` 回 `{ commit: null }`，`?seed-version=newer` 第一次回舊版、之後回新版；不打 GitHub
  - 可觀察完成狀態：路由測試涵蓋有 commit、沒有 commit、GitHub 讀不到、seed 模式三種、失敗後下一次請求會重試；`commands.test` 全過
  - _Requirements: 2.1, 2.2, 2.6, 3.1_
  - _Boundary: 版本介面_
- [x] 1.2 前端 `useVersion` 與 `versionLabel`
  - 新增 `src/web/version/api.ts`、`useVersion.ts`、`versionLabel.ts`；`useVersion(active, tick)` 回 `loaded` 與 `current`，`loaded` 只在第一次讀到時設，之後不變
  - `versionLabel(iso)` 輸出 `MM-DD HH:mm`，時區規則與 `formatClock` 相同
  - 可觀察完成狀態：單元測試涵蓋 `versionLabel` 的輸出格式、`loaded` 不隨後續讀取改變、`loaded.commit` 與 `current.commit` 不同才判新版本、任一邊 `commit` 是 `null` 不判新版本
  - _Requirements: 2.1, 3.1, 3.4_
  - _Boundary: 版本介面_
- [x] 1.3 登記預覽情境
  - 改 `.factory/contract.json` 的 `preview.scenarios`，加 `版本讀不到`（`?seed-version=none`）與 `有新版本`（`?seed-version=newer`），`from` 都是 `specs/avatar-menu/`
  - 可觀察完成狀態：`contract.json` 的 `preview.scenarios` 有那兩筆，`name`、`how`、`from` 齊全，合約檢查通過
  - _Requirements: 3.1, 2.6_
  - _Boundary: 版本介面_
  - 驗證：沒有可操作的畫面，證據指向測試

- [ ] 2. 選單外框與身分
- [ ] 2.1 `RepoChip` 改成點了才開的 360px 選單
  - 移除滑鼠移上去與聚焦的開關邏輯；點圓鈕切換，Esc 與點外面收起，`data === null` 時圓鈕停用
  - 選單固定 `width: 360px`；頂端畫縮寫圓圖、repo 名稱、外部連結 icon button（新分頁，`rel="noopener noreferrer"`，有 `aria-label`），下一行畫帳號；名稱與帳號單行截斷並給 `title` 與 Tooltip
  - 沒有憑證時頂端下方寫 `GitHub 未登入` 與 `gh auth login` 兩行；有憑證不寫
  - 不再放 `UpdatedAt`；`TopBar` 的 `poll` 參數若沒有別處引用就移除
  - 可觀察完成狀態：元件測試涵蓋點了才開、移上去不開、Esc 與點外面收起、停用、外部連結屬性、截斷提示、有憑證沒有憑證列、沒有憑證有兩行；`RepoChip.test.tsx` 與 `App.poll.test.tsx` 裡「移上去彈出」的案例已改成點了才開
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 4.9, 6.1, 6.2, 7.1_
  - _Boundary: 選單外框與身分_
- [ ] 2.2 底部版本、新版本列與圓鈕的點
  - `App.tsx` 持有 `useVersion`，傳給 `Shell`／`TopBar`／`RepoChip`
  - 底部 `版本 <MM-DD HH:mm>`：Code 樣式與等寬數字，提示給 commit 前 7 碼，點了在新分頁開 `url`；`commit` 是 `null` 時寫 `版本未知` 且不可點
  - 有新版本時，頂端與用量之間多一列 `新版本 <MM-DD HH:mm>` 與 `重新整理` 按鈕，按了只呼叫 `window.location.reload()`；沒有新版本不畫那一列
  - 圓鈕：沒有憑證亮紅點、新版本亮藍點，兩者同時只亮紅點；兩種點各有 `aria-label`（`沒有憑證`、`有新版本`）；不跳通知、不彈出選單；不自動重載分頁
  - 可觀察完成狀態：元件測試涵蓋版本字串與提示、點版本開 commit 頁、`版本未知` 不可點、新版本列的有無、`重新整理` 呼叫 `reload` 且沒有任何網路請求、藍紅點的四種組合、`aria-label`
  - 驗證站證據：預覽用 `?seed-version=newer` 錄到藍點、新版本列、按重新整理後藍點消失；用 `?seed-version=none` 錄到 `版本未知`
  - _Requirements: 2.1, 2.3, 2.4, 2.5, 2.6, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_
  - _Boundary: 選單外框與身分_

- [ ] 3. 選單用量區
- [ ] 3.1 `usageMenuModel`、`abbrev` 與用量區元件
  - 新增 `src/web/nav/usageMenuModel.ts`（`usageMenuModel(usage, stale)`、`abbrev(n)`）與 `UsageMenuSection.tsx`；先查 `UsageResponse.claude` 有沒有 token 數，沒有就在這一塊新增欄位並改 `src/server/routes/usage.ts`、`src/shared/model.ts`
  - 狀態用既有 `statusLine`，`waitingCount` 傳 `null`；若 `null` 會讓閒置判錯，改 `statusLine` 讓 `null` 等同 0 並補測試
  - 六行依序工人、REST、GraphQL、CPU、記憶體、Claude 今日；前五行已使用量加進度條，Claude 一行寫 `$金額 · N tokens` 不畫條；數字縮寫，完整數字放提示
  - REST／GraphQL 已使用 > 4500 黃，≥ 上限紅；GraphQL 過舊用警告色；提示依 R4 第 7、8 條；不顯示更新時間
  - 某塊 `ok` 是 `false` 該行寫 `讀取失敗`；整份失敗標題旁寫 `讀取失敗` 且數字保留上一次的；從沒讀到過寫 `讀取中` 或 `讀取失敗` 且不畫條；`parallel` 不是正整數時工人一行只寫數量不畫條
  - 可觀察完成狀態：單元測試涵蓋 `abbrev`（`999`、`1000`、`400`→`0.4K`、`5000`→`5K`、`374000000`→`374M`）、黃（4501）、紅（等於上限）、過舊、`ok:false`、`parallel` 非正整數、從沒讀到、`stale`；元件測試有六行與標題旁狀態
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 4.12, 4.13, 4.14, 7.1_
  - _Boundary: 選單用量區_
- [ ] 3.2 `useUsage` 改成選單開著才讀
  - `useUsage(open)`：`open` 變 `true` 立刻讀一次，之後每 10 秒；變 `false` 時 abort 並清計時器；不再接 `tick`
  - `App.tsx` 持有 `useUsage`，把狀態傳給選單；選單開關的 `open` 由 `RepoChip` 回報給 `App.tsx`
  - 可觀察完成狀態：請求預算測試：選單收起 60 秒讀 0 次 `/api/usage`，開著 60 秒不超過 7 次，收起時 abort；`/api/version` 在 60 秒內不超過 7 次；這些測試跑在 `commands.test`
  - 驗證站證據：預覽開選單錄到用量六行、冷卻、額度快用完、讀取失敗、極端量各情境，每一頁（含非用量頁）選單都有用量
  - _Requirements: 4.15, 5.1, 5.2, 5.3, 5.4, 5.5_
  - _Boundary: 選單用量區_

- [ ] 4. 用量頁移除即時區
- [ ] 4.1 `UsagePage` 只留空狀態與第三區
  - `UsagePage` 不再收 `state`，畫一行 `沒有內容。即時用量在右上角的選單` 與既有的 `WhereSection`；導覽的「用量」留著
  - `App.tsx` 移除 `usageActive` 與舊的 `useUsage` 呼叫；`StatusCard`、`WorkersCard`、`QuotaCard`、`ClaudeCard`、`MachineCard` 沒有別處引用就刪，連同測試（`usage.test.tsx`、`machine-card.test.tsx` 等）；`statusLine`、`machine-level` 保留
  - 可觀察完成狀態：測試確認用量頁開著 60 秒沒有任何 `/api/usage` 請求、空狀態那一行存在、導覽「用量」存在；`grep` 找不到被刪元件的引用；`commands.test` 全過
  - 驗證站證據：預覽的用量頁錄到空狀態一行與第三區
  - _Requirements: 8.1, 8.2, 8.3_
  - _Boundary: 用量頁移除即時區_

- [ ] 5. 手機版更多
- [ ] 5.1 `MobileMore` 加版本與新版本一列
  - `MobileShell` 從 `App.tsx` 收 `VersionInfo`，`MobileMore` 加兩列：版本（同選單的值）、有新版本才出現的 `新版本` 與 `重新整理`；每列至少 44px，沿用 `.m-more-item`；不放用量
  - 可觀察完成狀態：元件測試涵蓋有版本、`版本未知`、有新版本時有新版本列與 `重新整理` 並呼叫 `reload`、沒有新版本時沒有那一列、沒有任何用量文字
  - 驗證站證據：預覽手機寬度（`?seed-version=newer`）錄到「更多」裡的版本、新版本列與重新整理
  - _Requirements: 6.3, 6.4, 6.5, 7.1, 7.2_
  - _Boundary: 手機版更多_
