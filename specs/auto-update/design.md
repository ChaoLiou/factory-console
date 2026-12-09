# 設計文件 — auto-update

## 1. Overview

main 前進之後，本機的控制台（生產）自己換成新版。做法是一個獨立的 systemd user 排程，每分鐘叫起一支更新程序。程序比對 main 與正在跑的版本，決定不動、只記下、或更新。更新時先把新版建在旁邊的目錄，成功了才用換符號連結的方式換上去，重啟，確認起來了。失敗就留下舊版，寫一筆只含時間、步驟、錯誤種類的紀錄。

這一筆不改前端、不改 `factory.json`、不改 `fac-*`。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 每分鐘檢查 main，前進了才可能更新 | 掛進派工 cron 或上線站（requirements 不包含） |
| 只動 `specs/`、`docs/` 不更新 | 通知廠主、提示分頁重新整理（requirements 不包含） |
| lockfile 沒變跳過 `npm ci` | 回滾到更早的版本。只保留上一份，用在換上去之後沒起來的那一次 |
| 先建在旁邊、成功才換、沒起來就換回 | 預覽的更新 |
| `docs/tech-spec.md`「部署」改成實際的樣子 | 改 `SPEC.md` 的不變量 |

## 3. Boundary Commitments

| # | Boundary | 一句話 |
|---|---|---|
| 1 | 更新判斷 | 純函式：給 main、正在跑的版本、改到的檔案，回答「不動、只記下、更新」以及要不要 `npm ci` |
| 2 | 更新程序 | 取 main、建在旁邊、換上去、重啟、確認、換回、寫紀錄 |
| 3 | 排程與安裝 | systemd user 的 service 與 timer 範本，以及安裝說明。安裝本身由廠主做 |
| 4 | 技術規格 | `docs/tech-spec.md`「部署」那一節 |

Boundary 2 依賴 1。Boundary 3 依賴 2（它要叫起 2 的進入點）。Boundary 4 不依賴別的，但寫的內容要跟 2、3 一致，所以排最後。

## 4. Architecture

```mermaid
flowchart LR
  T[timer 每分鐘] --> S[service oneshot]
  S --> R[更新程序]
  R --> D[更新判斷]
  R --> G[git 取 main]
  R --> B[建置目錄 releases]
  R --> C[current 符號連結]
  C --> P[服務 factory-console]
  R --> J[journal 紀錄]
```

| 元件 | 說明 |
|---|---|
| timer | 每分鐘叫起 service。`OnUnitActiveSec=1min`，加 `OnBootSec`，所以開機後也會跑 |
| service | `Type=oneshot`。systemd 保證同一個 oneshot 在跑的時候不會再起一個，所以「同時只有一輪」放在架構層 |
| 更新程序 | Node 腳本，跟專案同一種語言。放在 repo 的 `scripts/auto-update/` |
| 目錄 | 一個專用的根目錄，底下 `releases/<commit>/`、`current` 符號連結、`state/`。執行中的服務一律從 `current` 起 |
| 紀錄 | 寫到標準輸出，由 systemd 收進 journal |

**為什麼換符號連結：** `rename` 在同一個檔案系統上是原子的。更新被打斷時，`current` 不是指舊的就是指新的，不會是半份（R5.2）。

**為什麼不在目前的目錄裡 `git pull` 再建：** 建到一半失敗，執行中的那一份已經被改壞了，不符合 R4.1、R4.3。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `scripts/auto-update/decide.mjs` | 新增 | 1 |
| `scripts/auto-update/decide.test.mjs` | 新增 | 1 |
| `scripts/auto-update/run.mjs` | 新增 | 2 |
| `scripts/auto-update/run.test.mjs` | 新增 | 2 |
| `deploy/factory-console-update.service` | 新增 | 3 |
| `deploy/factory-console-update.timer` | 新增 | 3 |
| `deploy/README.md` | 新增。安裝與第一次遷移的步驟 | 3 |
| `docs/tech-spec.md` | 改「部署」與「目錄結構」兩節 | 4 |

不動 `package.json` 的 `scripts`。更新程序由 service 直接用 `node` 叫起，不經過 npm。不動 `.factory/`。

## 6. Components & Interfaces

### 6.1 更新判斷：Full Block

純函式，不碰檔案系統、不碰 git、不碰時鐘，所以每一條驗收條件都能用測試直接驗。

輸入：

| 欄位 | 型別 | 來源 |
|---|---|---|
| `main` | 字串，commit | `git rev-parse origin/main`，取完之後 |
| `running` | 字串，commit | `current` 指向的目錄名 |
| `lastSeen` | 字串或空 | `state/last-seen` |
| `lastFailed` | 字串或空 | `state/last-failed` |
| `changed` | 字串陣列 | `git diff --name-only <running> <main>` |

輸出：

| 欄位 | 值 |
|---|---|
| `action` | `skip`、`record`、`update` |
| `installDeps` | 布林。只在 `update` 才有意義 |
| `reason` | `up-to-date`、`already-seen`、`already-failed`、`docs-only`、`code-changed` |

規則，依序判：

1. `main === running` → `skip`，`up-to-date`。
2. `main === lastFailed` → `skip`，`already-failed`（R4.5）。
3. `main === lastSeen` → `skip`，`already-seen`（R2.3）。
4. `changed` 每一個都以 `specs/` 或 `docs/` 開頭 → `record`，`docs-only`（R2.1）。`changed` 是空的也算（沒有檔案改動，不需要重啟）。
5. 其他 → `update`，`code-changed`（R2.2）。`installDeps` 是 `changed` 含 `package-lock.json`（R3.1、R3.2）。

邊界：

| 情況 | 結果 |
|---|---|
| 路徑是 `specs-old/x` 或 `docs.md` | 不算在 `specs/`、`docs/` 底下。比對要含結尾的斜線 |
| 路徑含 `..` 或絕對路徑 | 不會出現，`git diff --name-only` 只給相對路徑。不特別處理 |
| 同時改了 `docs/` 與 `package-lock.json` | `update`，`installDeps: true` |
| `package.json` 改了、lockfile 沒改 | `update`，`installDeps: false`。依賴的真相是 lockfile，`npm ci` 要求兩者一致，所以這種變更在 CI 上就過不了 |

R1.4（連續合併只更新一次）不需要額外邏輯：每一輪只對取到的那一個 `main` 判一次，兩次檢查之間的合併自然合在一起。

### 6.2 更新程序：Full Block

進入點 `scripts/auto-update/run.mjs`。設定從環境變數讀：根目錄、repo 路徑、服務名稱、健康檢查的位址。沒有設定就用預設值並在 journal 說明用了預設。

一輪的步驟：

| 步 | 做什麼 | 失敗的錯誤種類 | 失敗時 |
|---|---|---|---|
| 0 | 清掉殘留的 `releases/*.tmp` | 不算失敗 | 略過 |
| 1 | `git fetch origin main`，`main` 取 `origin/main` | `fetch-failed` | 不寫 `last-failed`，下一輪再試。網路斷不是這個 commit 的錯 |
| 2 | 呼叫更新判斷 | — | — |
| 3 | `skip`：結束。`record`：寫 `state/last-seen`，結束 | — | — |
| 4 | `git worktree add --detach releases/<main>.tmp <main>`，**只取 `origin/main` 的內容** | `checkout-failed` | 寫 `last-failed` |
| 5 | `installDeps` 為真：在 `.tmp` 跑 `npm ci`。為假：把 `current/node_modules` 複製進 `.tmp` | `install-failed` | 寫 `last-failed`，刪 `.tmp` |
| 6 | 在 `.tmp` 跑 `npm run build` | `build-failed` | 同上 |
| 7 | `.tmp` 改名成 `releases/<main>` | — | — |
| 8 | 記下舊的 `current` 目標到 `state/previous`。建 `current.new` 符號連結指向新目錄，`rename` 蓋過 `current` | `swap-failed` | 寫 `last-failed` |
| 9 | `systemctl --user restart <服務>` | `restart-failed` | 走第 11 步 |
| 10 | 輪詢健康檢查，最多 30 秒，每秒一次 | `health-failed` | 走第 11 步 |
| 11 | 換回：`current` 指回 `state/previous`，重啟，寫 `last-failed`，紀錄多一筆 `rolled-back` | — | 換回自己也失敗：紀錄 `rollback-failed`，停下來不再試 |
| 12 | 成功：寫 `state/last-seen`。清掉舊的 `releases`，只留 `current` 與 `previous` 兩份 | — | 清不掉不算失敗 |

紀錄格式，一行：`<ISO 時間> <步驟> <錯誤種類>`。**只有這三樣**（R6.1、不變量 12）。子程序的標準輸出與標準錯誤不轉進紀錄：它們可能含路徑、套件名稱或環境變數，直接丟掉。

型別：

| 名稱 | 形狀 |
|---|---|
| `Step` | `"fetch"｜"checkout"｜"install"｜"build"｜"swap"｜"restart"｜"health"｜"rollback"` |
| `ErrorKind` | `"fetch-failed"｜"checkout-failed"｜"install-failed"｜"build-failed"｜"swap-failed"｜"restart-failed"｜"health-failed"｜"rolled-back"｜"rollback-failed"` |
| `LogLine` | `{ at: string, step: Step, kind: ErrorKind }` |

`state/` 下的三個檔案各存一個 commit：`last-seen`、`last-failed`、`previous`。它們是更新程序自己的進度，不是工廠狀態，所以不違反「控制台不存狀態」：控制台程式不讀也不寫它們。

邊界條件：

| 情況 | 結果 |
|---|---|
| 第一次跑，`current` 不存在 | 不更新。紀錄 `swap-failed`，要廠主先照 `deploy/README.md` 遷移 |
| 被打斷在第 5、6 步 | `.tmp` 殘留，下一輪第 0 步清掉。`current` 沒動 |
| 被打斷在第 8 步 | `rename` 是原子的，`current` 是舊的或新的，兩個都是完整的目錄 |
| 被打斷在第 9、10 步 | `current` 已是新的，服務可能沒重啟。下一輪 `running` 等於 `main`，會判 `up-to-date`。**服務跑的是舊的程序、目錄是新的。** 見第 11 節 |
| `last-failed` 的 commit 之後 main 前進了 | `main` 變了，不再等於 `last-failed`，照常判 |
| 取到的 main 比 running 更舊（強推） | 照常判。更新程序不比先後，只比不同 |

### 6.3 排程與安裝：Summary Only

兩個範本檔與一份說明。service 是 `Type=oneshot`，`ExecStart` 是 `node <根目錄>/current/scripts/auto-update/run.mjs`；timer 每分鐘一次。說明寫第一次遷移的步驟：建根目錄、把現在的目錄放成第一個 `releases/<commit>`、`current` 指過去、把 `factory-console` 服務的 `WorkingDirectory` 改成 `current`、啟用 timer、停用 `console-update`。

這些檔案在 `~/.config/systemd/user/` 與家目錄，工人的執行環境碰不到。範本進 repo，**安裝由廠主做**。

### 6.4 技術規格「部署」：Summary Only

把「生產部署」那兩列換成：生產是廠主筆電上的 systemd user 服務 `factory-console`；怎麼觸發改成「timer 每分鐘叫起 `factory-console-update`，由 `scripts/auto-update/run.mjs` 負責」。保留「生產的密鑰由生產部署那一邊注入，工人讀不到」那一句。`目錄結構` 表加 `scripts/auto-update/` 與 `deploy/` 兩列。

## 7. Data Models

不新增任何會進前端的型別。`src/shared/model.ts` 不動。

本機目錄形狀：

| 路徑 | 內容 |
|---|---|
| `<根目錄>/releases/<commit>/` | 一份完整可跑的建置 |
| `<根目錄>/current` | 符號連結，指向正在跑的 `releases/<commit>` |
| `<根目錄>/state/last-seen`、`last-failed`、`previous` | 各一行，一個 commit |
| `<根目錄>/repo/` | 取 main 用的 git 目錄 |

## 8. System Flows

```mermaid
flowchart TD
  A[timer 叫起] --> B{取 main 成功}
  B -- 否 --> Z1[紀錄 fetch-failed 結束]
  B -- 是 --> C{更新判斷}
  C -- skip --> Z2[結束]
  C -- record --> Z3[寫 last-seen 結束]
  C -- update --> D[建在旁邊]
  D -- 失敗 --> F1[紀錄 寫 last-failed 結束 舊版繼續跑]
  D -- 成功 --> E[換 current 並重啟]
  E --> H{健康檢查}
  H -- 過 --> Z4[寫 last-seen 清舊版]
  H -- 沒過 --> R[換回舊版並重啟 紀錄]
```

| 節點 | 對到 |
|---|---|
| 取 main 到更新判斷 | Requirement 1、2 |
| 建在旁邊 | Requirement 3、4 第 1、3、4 條 |
| 換 current 並重啟 | Requirement 4 第 2 條 |
| 換回舊版 | Requirement 4 第 6 條 |

## 9. Testing Strategy

| 層 | 怎麼驗 |
|---|---|
| 更新判斷 | Vitest 表格測試。五條規則各一組，加第 6.1 節的每一個邊界 |
| 更新程序 | Vitest。把 git、`npm`、`systemctl`、檔案系統包成可注入的依賴，用假的跑每一步的失敗，驗證：`current` 沒被動、`last-failed` 有寫、紀錄只有三個欄位、紀錄裡沒有子程序輸出 |
| 打斷 | 用假的檔案系統在每一步之間丟例外，驗證 `current` 永遠指向存在的目錄 |
| 排程 | 驗不到。systemd 在廠主的筆電上。靠 `deploy/README.md` 的安裝後檢查：`systemctl --user list-timers` 看得到、手動 `start` 一次看 journal |
| 技術規格 | 測試讀 `docs/tech-spec.md`，驗證「部署」那一節沒有 `npm run build && npm start`，且含 `factory-console` 與 `auto-update` |

預覽驗不到這一塊：它沒有畫面。子任務寫「驗證：沒有可操作的畫面」，證據指向測試。

## 10. Integration & Migration Notes

1. 先合併 Boundary 1、2：兩個腳本加測試，沒有任何東西會叫起它們，合併無風險。
2. 再合併 Boundary 3：範本進 repo，還沒安裝，一樣無風險。
3. 廠主照 `deploy/README.md` 遷移一次。**遷移之前，舊的 `console-update` 照常用。**
4. 最後合併 Boundary 4。技術規格寫的是遷移之後的樣子，所以排最後。

**生產密鑰：** 更新程序只做 `git fetch` 與建置，不讀憑證。服務本身怎麼拿 `gh auth token` 不變。`git fetch` 用廠主現有的 git 認證，唯讀。

## 11. Open Questions / Risks

**要廠主回答：**

| # | 問題 | 建議 | 定錯了會怎樣 |
|---|---|---|---|
| 1 | 現有的 `~/.local/bin/console-update` 與 `factory-console` 服務的設定，我讀不到（在這個工人的允許目錄之外）。本設計的目錄配置（根目錄、`releases`、`current`）是照 requirements 重新定的，不是照現有的樣子 | 以這份設計為準，遷移步驟由廠主照 `deploy/README.md` 做；現有腳本裡有這份沒涵蓋的步驟，在這一道回覆時指出來 | 現有腳本做了這份沒寫的事（例如環境變數、`PATH`），遷移後服務起不來。會在換上去的健康檢查被擋，換回舊版 |
| 2 | 根目錄放哪 | `~/.local/share/factory-console/` | 放別處只要改 service 範本的一個環境變數，不影響設計 |

**風險：**

| 風險 | 說明 |
|---|---|
| 第 9 步之後被打斷 | `current` 是新的、服務還跑舊程序。下一輪判 `up-to-date`，不會重啟。要靠廠主手動 `systemctl --user restart`。發生機率低（只有 `systemctl` 呼叫期間被殺）。補法是把「服務啟動時間早於 `current` 目標建好的時間」也當成要重啟，但這增加一條規則，這一筆不加，列在這裡讓廠主知道 |
| 沒通知 | 卡在舊版廠主可能很久沒發現。已選擇不通知（待廠主答第 2 題，照建議）。紀錄在 journal，`journalctl --user -u factory-console-update` 看得到 |
| 複製 `node_modules` | lockfile 沒變時整份複製，占空間與時間。仍比 `npm ci` 的 21 秒快；只留兩份，空間有上限 |
| `main` 被強推 | 判斷用「不同」不用「更新」，所以強推也會更新 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1 每分鐘檢查 | 6.3 timer；4 Architecture |
| R1.2 前進就開始一輪 | 6.1 規則 5；6.2 第 2 步 |
| R1.3 沒前進不建置不重啟 | 6.1 規則 1 |
| R1.4 連續合併只更新一次 | 6.1 末段：一輪只判一個 `main` |
| R2.1 只動 specs／docs 不更新 | 6.1 規則 4 |
| R2.2 有別的檔案就更新 | 6.1 規則 5 |
| R2.3 記下看到的 main | 6.1 規則 3；6.2 第 3 步 |
| R3.1 lockfile 沒變不跑 npm ci | 6.1 規則 5 的 `installDeps`；6.2 第 5 步 |
| R3.2 lockfile 有變就在建置前跑 | 同上；第 5 步在第 6 步之前 |
| R4.1 建在旁邊 | 4 Architecture；6.2 第 4 步 |
| R4.2 成功就換並重啟 | 6.2 第 7、8、9 步 |
| R4.3 失敗不換不重啟 | 6.2 第 4 到 6 步的「失敗時」欄 |
| R4.4 失敗留紀錄 | 6.2 紀錄格式 |
| R4.5 不重複建置同一個 commit | 6.1 規則 2；6.2 `last-failed` |
| R4.6 沒起來就換回並留紀錄 | 6.2 第 10、11 步 |
| R5.1 同時只有一輪 | 4 Architecture：`Type=oneshot` |
| R5.2 打斷後仍是完整舊版 | 4 為什麼換符號連結；6.2 邊界條件 |
| R6.1 紀錄只寫時間、步驟、錯誤種類 | 6.2 紀錄格式與 `LogLine` |
| R6.2 只用 main 已合併的內容 | 6.2 第 1、4 步 |
| R7.1 部署節寫出服務與排程 | 6.4 |
| R7.2 不再寫舊的指令 | 6.4；9 Testing Strategy |

塊對不到驗收條件的檢查：6.1、6.2、6.3、6.4 每一塊都在上表出現。
