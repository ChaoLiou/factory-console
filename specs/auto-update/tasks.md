# 實作任務 — auto-update

依賴順序：1 → 2 → 3，4 排最後。每一塊合併之後 `npm test`、`npm run build` 都還是綠的：1、2 只新增腳本與測試，沒有東西會叫起它們；3 只新增範本與說明；4 只改文件與一支讀文件的測試。

四塊都沒有可操作的畫面。驗證：沒有可操作的畫面，證據指向測試。

- [x] 1. 更新判斷
- [x] 1.1 實作 `decide.mjs` 的純函式
  - 新增 `scripts/auto-update/decide.mjs`，輸入 `main`、`running`、`lastSeen`、`lastFailed`、`changed`，輸出 `action`、`installDeps`、`reason`
  - 規則依序判：`up-to-date`、`already-failed`、`already-seen`、`docs-only`、`code-changed`
  - 路徑比對含結尾斜線：`specs-old/x`、`docs.md` 不算在 `specs/`、`docs/` 底下
  - `changed` 是空的判 `record`，`docs-only`
  - 不碰檔案系統、git、時鐘
  - 可觀察完成狀態：`decide.test.mjs` 的表格測試覆蓋五條規則各一組與設計 6.1 的四個邊界（`specs-old/x`、`docs.md`、docs 加 lockfile 同改、只改 `package.json`），全部通過；`changed` 為空時結果是 `record`
  - _Requirements: 1.2, 1.3, 1.4, 2.1, 2.2, 2.3, 3.1, 3.2, 4.5_
  - _Boundary: 更新判斷_

- [x] 2. 更新程序
- [x] 2.1 實作 `run.mjs` 的一輪步驟，依賴可注入
  - 新增 `scripts/auto-update/run.mjs`，git、`npm`、`systemctl`、檔案系統、健康檢查都包成可注入的依賴
  - 照設計 6.2 的第 0 到 12 步；`skip`、`record` 在第 3 步結束
  - 在 `releases/<main>.tmp` 建置，只取 `origin/main` 的內容；成功才改名並用 `current.new` 加 `rename` 換 `current`
  - `fetch-failed` 不寫 `last-failed`；其他建置失敗寫 `last-failed`
  - 設定從環境變數讀，沒設定用預設並在紀錄說明
  - 可觀察完成狀態：`run.test.mjs` 用假依賴驗證 `fetch`、`checkout`、`install`、`build` 各自失敗時 `current` 沒被動、沒呼叫重啟、`last-failed` 的寫入符合設計（`fetch-failed` 不寫）；`last-failed` 等於 `main` 時不建置；成功時 `current` 指向新目錄、`last-seen` 是 `main`、只留 `current` 與 `previous` 兩份 releases
  - _偏離原計畫：「沒設定用預設並在紀錄說明」改成只在進入點（CLI）多印一行 `<ISO 時間> config defaults-used`，`runOnce` 的紀錄仍只有 Step 與 ErrorKind 兩種值。設計沒給這一行的格式，猜的。_
  - _偏離原計畫：第 1 步的 `git diff --name-only` 失敗也歸 `fetch-failed`（不寫 `last-failed`）。設計沒說這一步失敗算哪一種。_
  - _Requirements: 1.1, 1.2, 1.3, 2.3, 3.1, 3.2, 4.1, 4.2, 4.3, 4.5, 6.2_
  - _Boundary: 更新程序_

- [x] 2.2 換回、打斷與紀錄格式
  - 重啟或健康檢查沒過就把 `current` 指回 `state/previous`、重啟、寫 `last-failed`、紀錄 `rolled-back`；換回自己失敗紀錄 `rollback-failed` 並停下來
  - 第一次跑、`current` 不存在：不更新，紀錄 `swap-failed`
  - 紀錄一行：`<ISO 時間> <步驟> <錯誤種類>`，子程序的輸出一律丟掉
  - 第 0 步清掉殘留的 `releases/*.tmp`
  - 可觀察完成狀態：`run.test.mjs` 驗證健康檢查逾時時 `current` 指回舊目錄且有 `rolled-back` 一行；在每一步之間丟例外，`current` 永遠指向存在的目錄；每一行紀錄解析出來恰好三個欄位 `at`、`step`、`kind`；假的子程序輸出含特定字串，紀錄裡找不到它；有殘留 `.tmp` 的下一輪被清掉
  - _Requirements: 4.4, 4.6, 5.2, 6.1_
  - _Boundary: 更新程序_

- [x] 3. 排程與安裝
- [x] 3.1 service、timer 範本與安裝說明
  - 新增 `deploy/factory-console-update.service`：`Type=oneshot`，`ExecStart` 是 `node <根目錄>/current/scripts/auto-update/run.mjs`，根目錄用環境變數，預設 `~/.local/share/factory-console/`
  - 新增 `deploy/factory-console-update.timer`：`OnBootSec` 加 `OnUnitActiveSec=1min`
  - 新增 `deploy/README.md`：第一次遷移步驟（建根目錄、現在的目錄放成第一個 `releases/<commit>`、`current` 指過去、`factory-console` 服務的 `WorkingDirectory` 改成 `current`、啟用 timer、停用 `console-update`），以及安裝後檢查（`systemctl --user list-timers`、手動 `start` 一次看 journal）
  - 不寫憑證、不寫任何密鑰值
  - 可觀察完成狀態：三個檔案存在；service 含 `Type=oneshot`；timer 含 `OnUnitActiveSec=1min`；README 含遷移六步與兩條安裝後檢查；`npm run build && npm run check:secrets` 仍通過。安裝本身由廠主做，不在這一塊的完成狀態裡
  - _Requirements: 1.1, 5.1_
  - _Boundary: 排程與安裝_

- [ ] 4. 技術規格
- [ ] 4.1 改 `docs/tech-spec.md` 的「部署」與「目錄結構」
  - 「部署」：生產是廠主筆電上的 systemd user 服務 `factory-console`；更新由 timer 每分鐘叫起 `factory-console-update`，由 `scripts/auto-update/run.mjs` 負責；保留「生產的密鑰由生產部署那一邊注入，工人讀不到」
  - 拿掉「廠主自己 `npm run build && npm start`」
  - 「目錄結構」表加 `scripts/auto-update/` 與 `deploy/` 兩列
  - 新增 `scripts/auto-update/tech-spec.test.mjs`：讀 `docs/tech-spec.md`，驗「部署」那一節。設計第 5 節沒列這支測試，是設計第 9 節要求的那一條驗證的落腳處
  - 可觀察完成狀態：測試驗證「部署」那一節不含 `npm run build && npm start`、含 `factory-console` 與 `auto-update`；「目錄結構」表含 `scripts/auto-update/` 與 `deploy/`；測試通過
  - _Requirements: 7.1, 7.2_
  - _Boundary: 技術規格_
