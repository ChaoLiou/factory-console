# 設計文件 — auto-update-path

## 1. Overview

`factory-console-update.service` 加一行 `Environment=PATH`，讓 timer 叫起的更新程序找得到 `node` 與 `npm`。PATH 裡 node 那一段是一個固定的路徑，不含版本號。廠主安裝時用 `ln -sfn` 把它指向自己的 node 目錄。`deploy/README.md` 寫那一步、換版之後重做的那一步、以及一項安裝後檢查。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 範本設 `PATH`，不寫死版本號 | 改 `factory-console.service` |
| README 寫指向的指令、換版重做、安裝後檢查 | 改 `run.mjs` 的更新邏輯 |
| `/usr/bin`、`/bin` 留在 `PATH` 裡 | 自動偵測 nvm 換版 |
| | 在廠主筆電上實際安裝 |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| 範本與說明 | `deploy/factory-console-update.service` 設 `PATH`，`deploy/README.md` 寫安裝步驟與檢查。兩邊要一起改，才合併得了：README 的指令要對得上範本裡的固定路徑 |

只有一塊。改動小，拆開反而讓 README 與範本在中間狀態對不上。

## 4. Architecture

systemd user 起服務時的 `PATH` 只有系統目錄，nvm 的目錄不在裡面。範本不去猜 nvm 在哪，只宣告一個固定路徑 `%h/.local/lib/factory-console-node`，由廠主把它做成指向 node 所在 `bin` 目錄的符號連結。

這個路徑與 `AUTO_UPDATE_ROOT` 無關。根目錄被覆寫時，node 的路徑不用跟著動。

`npm` 與 `node` 在同一個 `bin` 目錄，同一段 `PATH` 就找得到。nvm 裝的 `npm` 檔頭是 `#!/usr/bin/env node`，也走同一段 `PATH`。

## 5. File Structure Plan

| 檔案 | 動作 |
|---|---|
| `deploy/factory-console-update.service` | 改：加 `Environment=PATH=…`。`ExecStart` 不動 |
| `deploy/README.md` | 改：第一次遷移第 5 步加指向 node 的指令；新增「node 換版」一節；安裝後檢查加第 3 項 |
| `scripts/auto-update/tech-spec.test.mjs` | 改：加對範本與 README 的內容檢查。它已經在讀 `deploy/` 相關內容 |

不動 `.factory/contract.json`：沒有新增預覽情境。

## 6. Components & Interfaces

### 6.1 範本與說明（Full Block：安裝的前提，寫錯就是 timer 靜默失敗）

**`factory-console-update.service`**

| 項 | 值 |
|---|---|
| `PATH` 的順序 | 固定路徑 `%h/.local/lib/factory-console-node`，然後 `/usr/local/bin`、`/usr/bin`、`/bin` |
| 固定路徑 | 符號連結，目標是廠主 node 所在的 `bin` 目錄。範本裡不出現 `.nvm` 也不出現版本號 |
| 連結不存在時 | `PATH` 裡那一段無效，systemd 照常起，`node` 找不到，`run.mjs` 起不來。journal 看得到。這就是安裝後檢查要抓的情況 |
| 用 `%h` 的原因 | systemd 的 `Environment=` 只展開 specifier，不展開 `$HOME` |

**`README.md` 三處**

| 處 | 內容 |
|---|---|
| 遷移第 5 步之前 | 指令：`ln -sfn "$(dirname "$(command -v node)")" ~/.local/lib/factory-console-node`。先 `mkdir -p ~/.local/lib` |
| 新一節「node 換版之後」 | 換版（nvm use 或 install）之後重跑同一行 `ln -sfn`。不用 `daemon-reload`，連結本身變了，下一輪就生效 |
| 安裝後檢查第 3 項 | `systemctl --user start factory-console-update` 後，`journalctl --user -u factory-console-update` 裡沒有 `node: No such file` 或 `npm: command not found`。連結壞了時，這一項要看得出來 |

README 不含任何憑證或密鑰值。

## 7. Data Models

沒有。

## 8. System Flows

| 步 | 事 |
|---|---|
| 1 | timer 每分鐘叫起 `factory-console-update` |
| 2 | systemd 帶著範本設的 `PATH` 起 `/usr/bin/env node` |
| 3 | `env` 在 `PATH` 找 `node`：先看固定路徑，指到廠主的 node |
| 4 | `run.mjs` 呼叫 `npm`，走同一段 `PATH` |

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 |
|---|---|
| 範本有 `PATH`，含固定路徑、`/usr/bin`、`/bin` | `tech-spec.test.mjs` 讀範本檢查文字 |
| 範本不含 `.nvm` 與版本號樣式 | 同上，用不吻合 `\d+\.\d+\.\d+` 且不含 `.nvm` |
| README 含 `ln -sfn`、換版一節、安裝後檢查第 3 項 | 同上 |
| README 不含憑證 | 同上，不含 `token`、`secret`、`key=` 之類 |
| timer 底下真的找得到 node | 產線碰不到廠主筆電。這一項由廠主照安裝後檢查自己確認，不寫成完成狀態 |

## 10. Integration & Migration Notes

合併上線之後，廠主要在筆電上做兩件事，順序固定：先 `ln -sfn`，再把新的 `service` 複製到 `~/.config/systemd/user/` 並 `daemon-reload`。順序反過來，timer 會失敗一輪，連結做好之後下一輪自己恢復。

## 11. Open Questions / Risks

| 風險 | 說明 |
|---|---|
| 已安裝的範本不會自己更新 | 控制台自己換版不會替換 `~/.config/systemd/user/` 裡的那一份。廠主要手動複製一次。README 寫明 |
| 換版忘了重做連結 | 舊版 node 被 nvm 移除後連結懸空，timer 再次找不到 node。這是 requirements 第 2 題已經決定的取捨 |

沒有要廠主回答的事。

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| Req 1.1 設定 `PATH`，含 node 與 npm | 6.1 範本 |
| Req 1.2 不寫死版本號 | 6.1 範本，固定路徑 |
| Req 1.3 保留 `/usr/bin`、`/bin` | 6.1 範本，`PATH` 的順序 |
| Req 1.4 timer 起的程序找到 node | 6.1 範本，8 System Flows 第 3 步 |
| Req 1.5 `npm` 在同一份 `PATH` | 6.1 範本，4 Architecture |
| Req 2.1 README 寫指向的指令 | 6.1 README 第一處 |
| Req 2.2 README 寫換版重做 | 6.1 README 第二處 |
| Req 2.3 安裝後檢查能確認 | 6.1 README 第三處 |
| Req 2.4 README 不含憑證 | 6.1 README，9 Testing Strategy |
