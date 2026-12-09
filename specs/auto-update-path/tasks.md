# 實作任務 — auto-update-path

- [x] 1. 範本與說明
- [x] 1.1 範本設 `PATH`
  - 改 `deploy/factory-console-update.service`，加 `Environment=PATH=…`，`ExecStart` 不動
  - `PATH` 依序是 `%h/.local/lib/factory-console-node`、`/usr/local/bin`、`/usr/bin`、`/bin`
  - 範本不出現 `.nvm`，也不出現版本號
  - 可觀察完成狀態：測試讀範本，看得到一行 `Environment=PATH=` 含 `%h/.local/lib/factory-console-node`、`/usr/bin`、`/bin`，而且整份範本不含 `.nvm`，也不吻合 `\d+\.\d+\.\d+`
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_
  - _Boundary: 範本與說明_
- [x] 1.2 README 寫安裝步驟、換版、安裝後檢查
  - 改 `deploy/README.md`：第一次遷移第 5 步之前加 `mkdir -p ~/.local/lib` 與 `ln -sfn "$(dirname "$(command -v node)")" ~/.local/lib/factory-console-node`
  - 新增一節「node 換版之後」，寫重跑同一行 `ln -sfn`，不用 `daemon-reload`
  - 安裝後檢查加第 3 項：`systemctl --user start factory-console-update` 之後，`journalctl --user -u factory-console-update` 裡沒有 `node: No such file` 或 `npm: command not found`
  - 寫明已安裝的範本要手動複製到 `~/.config/systemd/user/` 並 `daemon-reload`，順序是先 `ln -sfn`
  - 可觀察完成狀態：測試讀 README，看得到 `ln -sfn`、「node 換版之後」那一節、安裝後檢查第 3 項，而且不含 `token`、`secret`、`key=`
  - _Requirements: 2.1, 2.2, 2.3, 2.4_
  - _Boundary: 範本與說明_
- [x] 1.3 測試守住範本與 README
  - 改 `scripts/auto-update/tech-spec.test.mjs`，加 1.1 與 1.2 寫的那幾項內容檢查
  - 可觀察完成狀態：跑該測試全部通過；把範本的 `PATH` 那一行拿掉，或在範本加進 `.nvm`，測試會失敗
  - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.2, 2.3, 2.4_
  - _Boundary: 範本與說明_

驗證：沒有可操作的畫面，證據指向測試。

timer 底下真的找得到 node，由廠主在筆電上照安裝後檢查第 3 項自己確認，不寫成完成狀態。
