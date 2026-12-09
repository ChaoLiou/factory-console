# deploy

控制台（生產）在廠主筆電上跑成 systemd user 服務 `factory-console`。timer 每分鐘叫起 `factory-console-update`，由 `scripts/auto-update/run.mjs` 取 main、建置、換版。

這裡只有範本與說明。安裝由廠主在自己的筆電上做。這些檔案不含憑證，也不含任何密鑰值；生產的密鑰由 `factory-console` 服務那一邊注入。

根目錄預設 `~/.local/share/factory-console/`，下面簡稱 `<根目錄>`。要換位置，設環境變數 `AUTO_UPDATE_ROOT`。

## 第一次遷移

遷移之前，舊的 `console-update` 照常用。

1. 建根目錄：`mkdir -p <根目錄>/releases <根目錄>/state`。`run.mjs` 預設在 `<根目錄>/repo` 取 main，所以也在那裡放一份 clone。
2. 把現在跑的目錄放成第一個 `releases/<commit>`：`<commit>` 是它目前的 commit。
3. `current` 指過去：`ln -sfn <根目錄>/releases/<commit> <根目錄>/current`。
4. 把 `factory-console` 服務的 `WorkingDirectory` 改成 `<根目錄>/current`，再 `systemctl --user daemon-reload`、`systemctl --user restart factory-console`。
5. 安裝並啟用 timer：把 `factory-console-update.service` 與 `factory-console-update.timer` 複製到 `~/.config/systemd/user/`，然後 `systemctl --user daemon-reload`、`systemctl --user enable --now factory-console-update.timer`。
6. 停用 `console-update`：不要再手動跑 `~/.local/bin/console-update`，也停掉任何叫起它的排程。

## 安裝後檢查

1. `systemctl --user list-timers`：看得到 `factory-console-update.timer`，有下一次觸發時間。
2. 手動跑一次：`systemctl --user start factory-console-update`，再 `journalctl --user -u factory-console-update` 看紀錄。每行是 `<ISO 時間> <步驟> <錯誤種類>`。
