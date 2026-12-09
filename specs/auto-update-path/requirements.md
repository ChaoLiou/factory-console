# 需求文件 — auto-update-path

## 專案描述

`factory-console-update` 被 timer 叫起來的時候，找不到 `node` 與 `npm`。

原因：`deploy/factory-console-update.service` 用 `/usr/bin/env node` 起 `run.mjs`，沒有設 `PATH`。廠主筆電的 node 在 `~/.nvm/versions/node/<版本>/bin`，systemd user 的 `PATH` 沒有它，`/usr/bin`、`/usr/local/bin` 也沒有 node。`run.mjs` 呼叫的 `npm` 碰到同一個問題。`factory-console.service` 自己設了 `Environment=PATH`，所以服務本身起得來。

這一筆要讓更新程序在 timer 底下找得到 `node` 與 `npm`。它屬於 auto-update 功能，範本由 auto-update 的第 3 塊加進來。

## 範圍界定

**本次範圍包含：**
- `deploy/factory-console-update.service` 設 `PATH`，讓 `node` 與 `npm` 找得到
- `PATH` 裡 node 那一段用一個固定的路徑，由廠主安裝時指向他的 node
- `deploy/README.md` 寫出安裝時指過去的步驟，與 node 換版之後要重做的那一步
- 安裝後檢查多一項：確認 timer 起的更新程序找得到 node

**本次範圍不包含（相鄰但不擁有）：**
- `factory-console.service`：它已經自己設了 `Environment=PATH`，服務起得來，沒有壞
- `scripts/auto-update/run.mjs` 的更新邏輯：壞的是 timer 起它的環境，不是它的邏輯，改它會動到已核准的 auto-update 設計
- 自動偵測 nvm 換版並更新路徑：見下面「待廠主答」第 2 題，建議不做，因為偵測要新增程式碼，換版的頻率低
- 在廠主筆電上實際安裝：安裝是廠主在自己的筆電上做的事，產線碰不到

## 待廠主答

兩題原話沒答，而且會改範圍。照我的建議寫，跟建議一樣就核准。

| # | 問題 | 建議 | 定錯了會怎樣 |
|---|---|---|---|
| 1 | 修在範本，還是只改 README 讓廠主安裝時自己寫入 | 兩邊都改：範本設好 `PATH` 指向一個固定的路徑，README 寫廠主要做的那一步。範本不寫死任何版本號 | 只改範本，廠主的 node 路徑寫死進 repo，換筆電或換版就壞；只改 README，範本照抄安裝還是壞，下一次安裝重踩 |
| 2 | node 換版（nvm）之後路徑要不要自動跟上 | 不自動。範本指向固定路徑，廠主換版後照 README 重做一行指令。README 與安裝後檢查寫明它 | 要自動就得在更新程序或範本多一段偵測，範圍變大；不自動則換版之後 timer 會再次找不到 node，直到廠主重做那一步 |

跟建議一樣就核准 requirements；不一樣就在任務上回答，照退回走。

## Requirement 1: timer 起的更新程序找得到 node 與 npm

**User Story:** 身為廠主，我希望 timer 叫起的更新程序找得到 `node` 與 `npm`，以便 main 前進之後控制台真的會換版。

#### Acceptance Criteria

1. The `factory-console-update.service` shall 設定 `PATH`，讓 `node` 與 `npm` 都在其中。
2. The `factory-console-update.service` shall 不寫死任何 node 版本號。
3. The `factory-console-update.service` shall 保留 `/usr/bin` 與 `/bin` 在 `PATH` 裡，讓 `git` 與 `systemctl` 仍然找得到。
4. When timer 叫起 `factory-console-update`，the 更新程序 shall 能用 `PATH` 找到 `node` 起 `run.mjs`。
5. When `run.mjs` 呼叫 `npm`，the `npm` shall 在同一份 `PATH` 裡被找到。

## Requirement 2: 安裝步驟讓廠主把路徑指向自己的 node

**User Story:** 身為廠主，我希望安裝步驟寫明怎麼把固定路徑指向我的 node，以便我照著做就好。

#### Acceptance Criteria

1. The `deploy/README.md` shall 在安裝步驟寫出把固定路徑指向廠主 node 所在目錄的指令。
2. The `deploy/README.md` shall 寫出 node 換版之後要重做那一步。
3. When 廠主做完安裝後檢查，the `deploy/README.md` shall 讓他能確認 timer 起的更新程序找得到 node。
4. The `deploy/README.md` shall 不含任何憑證或密鑰值。
