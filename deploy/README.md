# deploy

控制台（生產）在廠主筆電上跑成 systemd user 服務 `factory-console`。timer 每分鐘叫起 `factory-console-update`，由 `scripts/auto-update/run.mjs` 取 main、建置、換版。

這裡只有範本與說明。安裝由廠主在自己的筆電上做。這些檔案不含憑證，也不含任何密鑰值；生產的密鑰由 `factory-console` 服務那一邊注入。

根目錄預設 `~/.local/share/factory-console/`，下面簡稱 `<根目錄>`。要換位置，設環境變數 `AUTO_UPDATE_ROOT`。

## 第一次遷移

遷移之前，舊的 `console-update` 照常用。

1. 建根目錄：`mkdir -p <根目錄>/releases <根目錄>/state`。`run.mjs` 預設在 `<根目錄>/repo` 取 main，所以也在那裡放一份 clone。
2. 從 `<根目錄>/repo` 開 worktree 到第一個 `releases/<commit>`：`git -C <根目錄>/repo worktree add --detach <根目錄>/releases/<commit> <commit>`，`<commit>` 是現在跑的那一版。進去 `npm ci`、`npm run build`。不要搬工廠的主 checkout，搬了工廠會壞。
3. `current` 指過去：`ln -sfn <根目錄>/releases/<commit> <根目錄>/current`。
4. 把設定檔放到根目錄：`cp <現在跑的目錄>/console.config.json <根目錄>/console.config.json`。控制台換 release 之後，從這裡讀到同一份設定，`local_path` 不會因為換目錄而丟掉。服務檔也可以明講位置，在 `[Service]` 加 `Environment=CONSOLE_CONFIG=<根目錄>/console.config.json`（可選）。不要把設定檔內容貼進文件或 commit。
5. 把 `factory-console` 服務的 `WorkingDirectory` 改成 `<根目錄>/current`，再 `systemctl --user daemon-reload`、`systemctl --user restart factory-console`。
6. 讓 timer 找得到 node：先 `mkdir -p ~/.local/lib`，再 `ln -sfn "$(dirname "$(command -v node)")" ~/.local/lib/factory-console-node`。範本的 `PATH` 從這個固定連結找 node 與 npm。
7. 安裝並啟用 timer：把 `factory-console-update.service` 與 `factory-console-update.timer` 複製到 `~/.config/systemd/user/`，然後 `systemctl --user daemon-reload`、`systemctl --user enable --now factory-console-update.timer`。
8. 停用 `console-update`：不要再手動跑 `~/.local/bin/console-update`，也停掉任何叫起它的排程。

已安裝的範本要更新：手動複製新的 `factory-console-update.service` 到 `~/.config/systemd/user/`，再 `systemctl --user daemon-reload`。順序是先 `ln -sfn`（第 6 步），再複製。

## 觸發

上線站寫觸發檔 `<工廠目錄>/.factory/deploy/request`，`.path` 單元看到它變動，就叫起 `factory-console-update` 跑一輪。更新程序不讀觸發檔的內容。每一輪跑完，把結果寫到 `<工廠目錄>/.factory/deploy/status.json`，上線站讀它。`<工廠目錄>` 是工廠主 checkout 的絕對路徑。

1. 建目錄：`mkdir -p <工廠目錄>/.factory/deploy`。`.path` 盯的目錄必須在，更新程序不會替你建。
2. 改路徑：把 `factory-console-update.path` 的 `PathChanged=` 換成 `<工廠目錄>/.factory/deploy/request`；把 `factory-console-update.service` 的 `Environment=AUTO_UPDATE_FACTORY=` 換成 `<工廠目錄>`。單元不能讀環境變數，所以兩處都要自己寫。
3. 安裝：把 `factory-console-update.path` 與更新後的 `factory-console-update.service` 複製到 `~/.config/systemd/user/`，然後 `systemctl --user daemon-reload`。
4. 啟用：`systemctl --user enable --now factory-console-update.path`。

安裝後檢查：

1. `systemctl --user list-units factory-console-update.path`：狀態是 `active (waiting)`。
2. 記下 `<工廠目錄>/.factory/deploy/status.json` 的 `at`，然後 `touch <工廠目錄>/.factory/deploy/request`。
3. `journalctl --user -u factory-console-update`：多了一輪紀錄。
4. 再看 `status.json`：`at` 變了。`at` 沒變，就是 `AUTO_UPDATE_FACTORY` 沒設或目錄不在。

## node 換版之後

node 換了版本（例如用 nvm 升級），重跑同一行：

`ln -sfn "$(dirname "$(command -v node)")" ~/.local/lib/factory-console-node`

連結重指就生效，不用 `daemon-reload`。

## 安裝後檢查

1. `systemctl --user list-timers`：看得到 `factory-console-update.timer`，有下一次觸發時間。
2. 手動跑一次：`systemctl --user start factory-console-update`，再 `journalctl --user -u factory-console-update` 看紀錄。每行是 `<ISO 時間> <步驟> <錯誤種類>`。
3. 第 2 項跑完之後，`journalctl --user -u factory-console-update` 裡沒有 `node: No such file`，也沒有 `npm: command not found`。
4. 確認控制台讀的 `local_path` 是工廠的本機路徑，不是 release 目錄：路徑裡不該有 `releases` 這一段，也不該是 `current` 連結的目標。控制台找不到可信的 `local_path` 會啟動失敗並寫出找到的目錄，照訊息在 `console.config.json` 設 `local_path`，或用 `CONSOLE_CONFIG` 指到設定檔。
