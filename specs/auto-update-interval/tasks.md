# 實作任務 — auto-update-interval

- [x] 1. 更新判斷
- [x] 1.1 `decide` 加間隔規則
  - `decide.mjs`：新增選填輸入 `sinceLastSwapMs`，新增輸出 `action: "wait"`、`reason: "min-interval"`。規則插在 `docs-only` 之後、`code-changed` 之前。間隔常數 5 分鐘寫在 `decide.mjs`，不讀環境變數
  - `decide.test.mjs`：加表格測試
  - 可觀察完成狀態：測試涵蓋並通過：4 分 59 秒是 `wait`、剛好 5 分鐘是 `update`、`null` 與沒給是 `update`；間隔內 `docs-only` 是 `record`；間隔內 `up-to-date`、`already-failed`、`already-seen` 仍是 `skip`；沒給 `sinceLastSwapMs` 時，原有的測試一條都不用改就過
  - 驗證：沒有可操作的畫面，證據指向測試
  - _Requirements: 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 3.3_
  - _Boundary: 更新判斷_

- [ ] 2. 更新程序
- [ ] 2.1 `runOnce` 記換版時間、寫與清「排隊中」
  - `run.mjs`：第 2 步讀 `state/last-swapped` 算出 `sinceLastSwapMs`（沒有、讀不出時間、負數都傳 `null`）傳給 `decide`
  - `run.mjs`：第 12 步成功時寫 `state/last-swapped`（ISO 時間）。失敗與換回的路徑不寫
  - `run.mjs`：`wait` 時寫 `state/queued`（`<ISO 時間> <commit>`，同一個 commit 已有記號就不動）。`update`、`skip`、`record` 時清掉。取 main 失敗不動。`wait` 不寫紀錄行
  - `run.test.mjs`：加假依賴測試與請求預算測試
  - 可觀察完成狀態：測試涵蓋並通過：成功換版後 `last-swapped` 有寫；失敗與換回後 `last-swapped` 內容不變；間隔內 `npm.ci`、`npm.build`、`worktreeAdd`、`systemctl.restart` 都沒被呼叫；`queued` 內容只有時間與 commit；一輪開始（`update`）時 `queued` 被清掉；`skip`、`record` 時被清掉；取 main 失敗時不動；`last-swapped` 不存在或內容壞掉時照常更新；連續兩次叫起 `runOnce`，第一次換版、第二次 main 又前進，第二次是 `wait` 而且沒有建置；請求預算：假時鐘 5 分鐘每分鐘一輪、main 在間隔內前進，`git.fetch` 最多 5 次，`worktreeAdd`、`npm.ci`、`npm.build`、`systemctl.restart` 各 0 次，`fs.write` 最多 1 次，超過測試就紅。`queued` 不存在時 `fs.remove` 不算錯
  - 驗證：沒有可操作的畫面，證據指向測試
  - _Requirements: 1.1, 1.2, 1.4, 2.1, 2.2, 3.1, 3.2, 3.3, 3.4, 4.1, 4.2_
  - _Boundary: 更新程序_

- [ ] 3. 技術規格
- [ ] 3.1 `docs/tech-spec.md`「部署」寫出換版間隔
  - `docs/tech-spec.md`：「怎麼觸發」之後加「換版間隔」一列，寫兩次換版之間最短 5 分鐘、觸發檔引起的更新也受限、`state/queued` 是「排隊中」記號（一行，只含時間與 commit）、`state/last-swapped` 記換版成功時間。「確認上線」那一節加一句：跑著的 commit 與 main 不同而 `queued` 存在，是排隊中，不是失敗
  - `tech-spec.test.mjs`：加內容檢查
  - 可觀察完成狀態：`tech-spec.test.mjs` 通過，且讀「部署」那一節看得到 `5 分鐘`、`queued`、`last-swapped` 三個字串；原有的檢查（沒有 `npm run build && npm start`、含 `factory-console` 與 `auto-update`）仍過
  - 驗證：沒有可操作的畫面，證據指向測試
  - _Requirements: 5.1_
  - _Boundary: 技術規格_
