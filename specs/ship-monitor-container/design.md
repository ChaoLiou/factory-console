# 設計文件 — ship-monitor-container

## 1. Overview

把 `fac-ship`、`fac-monitor` 加進 `.factory/factory.json` 的 `worker.container.skills`，並改寫同一區的 `note`。`run-worker.sh` 已經照這份清單決定在哪裡起工人，所以不改任何腳本。

這一筆的 diff 只有 `factory.json` 的兩格。重點不在改了什麼，在改了之後監控站在 container 裡做不做得到它的三件事。

## 2. Goals / Non-Goals

| | |
|---|---|
| Goals | 兩站的工人跑在一次性 container 裡；監控站進去之後照樣讀得到日誌與動作紀錄、推得上帳本；兩站拿到的憑證不比其他在 container 裡的站多 |
| Non-Goals | 不改 `run-worker.sh`、`.factory/worker/`、`tools.json`；不新增部署路徑或密鑰；不換成 fine-grained token；不改 `fac-*`；不改 `monitor.sources`。理由見 requirements 的「不包含」 |

## 3. Boundary Commitments

只有一塊。

| Boundary | 內容 |
|---|---|
| 宣告：兩站進 container | 改 `.factory/factory.json` 的 `worker.container.skills` 與 `worker.container.note`。監控站在 container 裡跑一輪的證據屬於這一塊的完成狀態 |

不拆成兩塊的理由：證據不是另一份 code，它是同一個 PR 在驗證站與合併後第一輪派工上看到的東西。拆成「改宣告」與「證據」兩筆子任務，後者沒有 diff，開不了 PR（`fac-spec` 5.3）。

## 4. Architecture

```mermaid
flowchart LR
  D[派工] --> R[run-worker.sh]
  R -->|skill 在 skills 清單| C[container]
  R -->|不在清單| L[本機]
  C --> M[掛入的目錄]
  C --> T[兩把權杖]
```

| 框 | 說明 |
|---|---|
| 派工 | 決定哪一站、哪一筆任務。監控站由 `run_monitor` 起，任務編號是 `MONITOR_TASK` |
| run-worker.sh | 讀 `factory.json`，`skill` 在 `worker.container.skills` 就 `docker run`。這一筆不改它 |
| container | 映像 `factory-worker:node26`。有 git、gh、python3、claude、node |
| 掛入的目錄 | 主 repo 與 worktree，各用同一個絕對路徑掛入。不掛家目錄、`~/.config/gh`、`~/.ssh`、`~/.claude` |
| 兩把權杖 | `GH_TOKEN`、`CLAUDE_CODE_OAUTH_TOKEN`，用環境變數送進去 |

監控站與上線站都在主 repo 跑，所以 `root` 等於 `main_root`，只掛一個目錄。

### 4.1 監控站要的東西，在 container 裡各從哪來

| 監控站要的 | 在 container 裡從哪來 | 結果 |
|---|---|---|
| `node dist/server/monitor-log/cli.js errors`、`traffic` | 映像的基底是 `node:26-slim`，有 `node`。`dist/` 在主 repo 目錄底下（被 `.gitignore` 忽略但在磁碟上），隨主 repo 掛入 | 做得到，前提是廠主機器上建過 `dist/` |
| `.factory/monitor/console.jsonl` | 同上，在主 repo 目錄底下 | 做得到。檔案不存在時照 `monitor-log` 輸出「沒有日誌」 |
| `.factory/traces/` | 同上 | 做得到 |
| `.factory/gh-events.py` | 映像有 `python3` 與 `gh`，`GH_TOKEN` 送進去 | 做得到 |
| `.factory/trace-stats.py` | 映像有 `python3` | 做得到 |
| `.factory/push-log.sh` | 映像有 `git` 與 `gh`。`entrypoint.sh` 先跑 `gh auth setup-git`，所以 `git push` 用 `GH_TOKEN` | 做得到。規格站已經在 container 裡用同一套推預設分支，是先例 |

每一行都是從腳本與映像讀出來的，**沒有實際跑過**。實際跑過是證據的事，見第 9 節。

### 4.2 憑證不變多

兩站拿到的東西與六個已在 container 裡的站一模一樣，因為它們走同一段 `docker run`。這一筆不改那一段，所以 Requirement 3 靠的是**架構層**（掛什麼、送什麼由 `run-worker.sh` 決定），不靠這份設計額外守。

上線站的 `tools.json` 允許清單沒有任何部署指令；它拿不到部署密鑰，因為這座工廠沒有部署密鑰（`docs/tech-spec.md`：生產部署是「合併就是上線」）。

## 5. File Structure Plan

| 檔案 | 動作 |
|---|---|
| `.factory/factory.json` | 改。`worker.container.skills` 加兩項，`worker.container.note` 改寫。其他欄位不動 |

不新增、不刪除其他檔案。不動 `.factory/contract.json`：這一筆沒有讓預覽多一個造情境的方法（`fac-spec` 4.5 不適用）。

## 6. Components & Interfaces

### 6.1 `worker.container.skills`（Full Block）

碰工人的權限與可讀範圍，標 Full Block。

| | |
|---|---|
| 型別 | 字串陣列，每一項是 skill 名 |
| 改後的內容 | `fac-intake`、`fac-triage`、`fac-spec`、`fac-implement`、`fac-review`、`fac-verify`、`fac-ship`、`fac-monitor`。原有六項的順序與拼法不動，新增兩項接在後面 |
| 讀它的人 | `run-worker.sh`（比對 skill 名，決定起 container）、`dispatch.py` 第 585 行（決定裝依賴要不要在 container 裡跑，只對實作站有意義） |
| 邊界條件 | 名字拼錯就比對不到，工人**靜默地**回到本機跑，沒有任何錯誤。所以完成狀態要驗到「起的是 container」，不只驗檔案內容 |
| 邊界條件 | `image` 缺或空，`run-worker.sh` 當作不在 container。這一筆不動 `image` |

### 6.2 `worker.container.note`（Summary Only）

一段話。要說的是：列在 `skills` 的站跑在 container 裡；舊的那一句「其他照舊在本機」要改成與清單相符，不能再暗示上線站與監控站在本機。保留 `base_image`、CI 合併前檢查、瀏覽器、驗證站在 CI 驗證 job 蓋好之前跑在這個一次性 container 的那幾句。不在 note 裡再寫一份站名清單 —— 清單只該有 `skills` 那一份，note 寫兩份遲早分岔。

### 6.3 沒有畫面

這一塊沒有畫面，不適用 4.4。

## 7. Data Models

無新增。`factory.json` 的形狀不變，只多兩個字串。

## 8. System Flows

```mermaid
sequenceDiagram
  participant D as 派工
  participant R as run-worker.sh
  participant C as container
  participant G as GitHub
  D->>R: fac-monitor 與 MONITOR_TASK
  R->>C: docker run，掛主 repo，送兩把權杖
  C->>C: 跑 errors 與 traffic 兩個來源
  C->>G: gh-events.py 讀事件
  C->>C: 讀 .factory/traces，寫 docs/factory-log.md
  C->>G: push-log.sh 推帳本
  C-->>R: 結束碼
  R->>R: finish 轉成 span
```

`finish`（寫動作紀錄）在 container **外面**跑，用主 repo 的 `trace.py`。這一筆不改。

失敗的樣子：`claude-oauth-token` 檔不存在，`run-worker.sh` 在起 container 之前 `exit 1`，派工記成 `failed`。`monitor_every_rounds` 是 1，這會變成每一輪都失敗，但**一天只派一次**（`run_monitor` 看 `last.day`），所以失敗會被看到、不會洗版。

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 | 誰 |
|---|---|---|
| `skills` 有八項、原六項還在、拼法與 `tools.json` 的站名一致 | 讀 `factory.json` 比對；實作站的測試或自檢指令 | 實作站 |
| 除了 `skills` 與 `note`，`factory.json` 沒有別的變動 | diff 只在那兩格 | 審查站 |
| 沒有新增 `{{…}}` 佔位字 | 搜 `factory.json` | 實作站 |
| 派工起 `fac-monitor` 時走 container 那一支 | 起一輪，看輸出有「container：fac-fac-monitor-…」那一行，`docker ps` 或 `docker logs` 看得到 | 驗證站證據 |
| Requirement 2 第 1 到第 3 條 | 同一輪的動作紀錄：兩個來源命令的 JSON 輸出、`gh-events.py` 與 `.factory/traces/` 的讀取、`push-log.sh` 推上預設分支 | 驗證站證據 |

### 9.1 誠實的限制

驗證站自己的 container 是**不給任何權杖**的（`dispatch.py` 約 576 行：只掛 worktree）。所以它在 PR 的 commit 上**起不了**帶 `GH_TOKEN` 的監控站，也推不了帳本。能不能在驗證關卡之前看到 Requirement 2 第 2、3 條，取決於驗證站拿不拿得到那兩把權杖 —— 而給它權杖是改工廠零件，不在這一筆的範圍。

可行的路有兩條，**設計不替廠主選**，列進第 11 節：

1. 證據取自合併後的第一輪實際派工。那樣「合併早於證據」，與上線站的時間檢查（合併要晚於證據）衝突，而且是有人要明確接受的例外。
2. 驗證站只錄得到的那一半（來源命令的 JSON 輸出、讀 `.factory/traces/`），其餘兩件標明「缺」，照 Requirement 4 第 2 條讓廠主退回。

## 10. Integration & Migration Notes

| 順序 | 事 |
|---|---|
| 1 | 確認廠主機器上有 `$FAC_TOKEN_DIR/claude-oauth-token`（預設 `~/.config/factory/`）。已有，因為其他六站已在 container 裡 |
| 2 | 確認主 repo 建過 `dist/`（`pnpm build`）。沒建的話來源命令失敗，監控站記「沒有來源」，Requirement 2 第 5 條要求這一輪失敗並說明 |
| 3 | 合併後，下一次 `dispatch.py run` 到期就用 container 起監控站 |

回滾：把兩項從 `skills` 拿掉，下一輪就回到本機。沒有資料要遷移。

## 11. Open Questions / Risks

| | 風險或未決 | 怎麼處理 |
|---|---|---|
| 1 | **證據的鴨子問題**：驗證站拿不到權杖，Requirement 2 第 3 條（推帳本）在驗證關卡之前看不到 | 見 9.1。不改 Requirement 4。tasks 把驗證站拿得到的那一半寫成證據項目，其餘寫明「缺就退回」；廠主在關卡上決定要不要走路徑 1 |
| 2 | `GH_TOKEN` 是 `gh auth token` 的借用（`run-worker.sh` 的既有警告）。`push-log.sh` 能繞過預設分支的規則，靠的是那把權杖的身分 | 規格站已在 container 裡推預設分支，是先例。換成 fine-grained token 是另一筆（requirements 不包含） |
| 3 | `dist/` 不在版本控制，在 container 外面建。工人看不到它是怎麼建的 | 既有狀態，本機跑也一樣。靠 Requirement 2 第 5 條讓缺的時候明講 |
| 4 | skill 名拼錯會靜默退回本機 | 完成狀態要驗到起的是 container（第 9 節倒數第二列） |
| 5 | 上線站在 container 裡的行為沒有證據，因為它目前沒有動作可驗 | Requirement 4 第 3 條已說上線站不需要證據 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| Requirement 1.1 | 6.1 |
| Requirement 1.2 | 6.1 |
| Requirement 1.3 | 5、6.1、6.2 |
| Requirement 1.4 | 4、6.1、8（`run-worker.sh` 既有邏輯，不改） |
| Requirement 1.5 | 6.2 |
| Requirement 2.1 | 4.1、8、9 |
| Requirement 2.2 | 4.1、8、9 |
| Requirement 2.3 | 4.1、8、9、9.1 |
| Requirement 2.4 | 4.1（`monitor-log` 既有行為） |
| Requirement 2.5 | 8（失敗的樣子）、10 |
| Requirement 3.1 | 4.2 |
| Requirement 3.2 | 4、4.2 |
| Requirement 3.3 | 2、4.2 |
| Requirement 3.4 | 6.2、9 |
| Requirement 4.1 | 9、9.1 |
| Requirement 4.2 | 9.1 |
| Requirement 4.3 | 11 第 5 列 |

每一塊都對得到驗收條件：6.1 與 6.2 對 Requirement 1，4.1 與 8 對 Requirement 2，4.2 對 Requirement 3，9 對 Requirement 4。
