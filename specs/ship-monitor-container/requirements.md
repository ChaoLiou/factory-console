# 需求文件 — ship-monitor-container

來源任務：#441。廠主原話：「上線跟監控為什麼不在 container 裡跑?」「開任務 確認一下開在哪 產品或腳手架 還是都要」。

## 專案描述

`.factory/factory.json` 的 `worker.container.skills` 現在列六站：入口、分辨、規格、實作、審查、驗證。上線站（`fac-ship`）與監控站（`fac-monitor`）不在清單上，所以它們的工人跑在廠主的筆電上，不在一次性 container 裡。

廠主要這兩站也進 container。價值是補上架構層那一層：工人的執行層看不到廠主的家目錄、`~/.config/gh`、`~/.ssh`、`~/.claude`。「生產密鑰不進工人的執行層」（`.factory/security.md` 3.5）在這兩站靠的是 skill 的規定，不是 container 的邊界。

廠主確認要改工廠自己的零件（#441 留言，2026-12-09，回答「#441 建議確認，要改 `factory.json`；它的價值是補上架構層那一層，不急」）：「好」。

廠主也定了證據的判準（同一則留言）：監控站在 container 裡實際跑完一輪，三件事都成功，缺任何一件就退回。上線站目前是「合併就是上線」，照常確認關卡、關任務即可。

共用層的那一半（範本預設一站都不列、沒說哪幾站該進）已另外對腳手架開 issue：chaols-factory-kit/factory-scaffold#146。

## 範圍界定

**本次範圍包含：**
- 把 `fac-ship`、`fac-monitor` 加進 `.factory/factory.json` 的 `worker.container.skills`
- 更新 `worker.container.note` 裡「哪幾站跑在 container」的說明，使它與清單一致
- 監控站在 container 裡跑完一輪的證據：讀得到本機日誌、讀得到動作紀錄與 GitHub 事件、推得上帳本

**本次範圍不包含（相鄰但不擁有）：**
- 範本預設的 `worker.container.skills` 與「哪幾站該進」的說明：共用層，不在這裡改。已另開 chaols-factory-kit/factory-scaffold#146
- `.factory/run-worker.sh`、`.factory/worker/` 的改動：這一筆只動宣告。起 container 的邏輯已經照 `skills` 清單走，不需要改。若監控站在 container 裡跑不起來是因為腳本缺什麼，**停下來回報**，那是另一筆要廠主先確認的任務
- 上線站的部署方式：廠主說上線站目前是「合併就是上線」，沒有另外的部署動作。這一筆不新增部署路徑，也不給 container 任何部署密鑰
- 把 `GH_TOKEN` 換成只開這個 repo 的 fine-grained token：`run-worker.sh` 已經對這件事印警告，是既有的事，不是這一筆造成的
- 改 `fac-ship`、`fac-monitor` 這兩份 skill：共用層，走外迴圈
- CI 上的驗證 job：與工人跑在哪無關
- `monitor.sources` 的命令與日誌格式：已在 `monitor-log` 完成，這一筆只要它們在 container 裡讀得到

## Requirement 1: 兩站列進 container 清單

**User Story:** 身為廠主，我希望上線站與監控站的工人也跑在一次性 container 裡，以便它們的執行層看不到我的家目錄與憑證檔。

#### Acceptance Criteria

1. The `.factory/factory.json` shall 在 `worker.container.skills` 列出 `fac-ship` 與 `fac-monitor`。
2. The `.factory/factory.json` shall 保留 `worker.container.skills` 原有的六站。
3. The 改動 shall 只動 `worker.container.skills` 與 `worker.container.note`，不動 `factory.json` 的其他欄位。
4. When 派工起上線站或監控站的工人, the `.factory/run-worker.sh` shall 在 container 裡起它，而不在本機起。
5. The `worker.container.note` shall 說明列在 `skills` 的站跑在 container 裡，且清單與實際相符。

## Requirement 2: 監控站在 container 裡做得到它的事

**User Story:** 身為廠主，我希望監控站進了 container 之後每一輪照樣量得到、推得上去，以便第三條回頭箭頭沒有斷。

#### Acceptance Criteria

1. When 監控站在 container 裡跑一輪, the 監控站 shall 讀到本機的 `.factory/monitor/console.jsonl`，`errors` 與 `traffic` 兩個來源都輸出 JSON。
2. When 監控站在 container 裡跑一輪, the 監控站 shall 讀得到 `.factory/traces/` 並跑得了 `.factory/gh-events.py`。
3. When 監控站在 container 裡跑完一輪, the 監控站 shall 用 `.factory/push-log.sh` 把帳本推到預設分支。
4. If 日誌檔不存在, then the 兩個來源命令 shall 照 `monitor-log` Requirement 2 第 3 條輸出零次並標明「沒有日誌」，不當成失敗。
5. If 上面第 1 到第 3 條有任何一件在 container 裡做不到, then the 監控站 shall 讓這一輪失敗並說明哪一件，不改用別的寫法繞過去。

第 5 條：`dispatch.monitor_every_rounds` 是 1，起不來會是每一輪都失敗，所以失敗要說清楚。

## Requirement 3: 憑證不因進了 container 而變多

**User Story:** 身為廠主，我希望兩站進了 container 之後拿到的憑證不比現在多，以便這一筆是收緊邊界，不是放寬。

#### Acceptance Criteria

1. The 上線站與監控站的 container shall 只拿到與其他已在 container 裡的站相同的東西：這座工廠的目錄、worktree 的目錄、兩把權杖。
2. The 上線站與監控站的 container shall 不掛入廠主的家目錄、`~/.config/gh`、`~/.ssh`、`~/.claude`。
3. The 這一筆 shall 不新增任何部署密鑰、不把任何生產密鑰交給這兩站的工人。
4. The `.factory/factory.json` shall 不因這一筆新增任何 `{{…}}` 佔位字。

## Requirement 4: 證據

**User Story:** 身為廠主，我希望證據讓我看得出監控站在 container 裡真的跑完一輪，以便我在驗證關卡上判定。

#### Acceptance Criteria

1. The 驗證站的證據 shall 包含一輪監控站在 container 裡跑完的紀錄：來源命令的 JSON 輸出、讀到的動作紀錄與 GitHub 事件、帳本推上預設分支。
2. If 證據缺 Requirement 2 第 1 到第 3 條的任何一件, then the 證據 shall 標明缺哪一件，讓廠主退回（廠主：「缺任何一件就退回」）。
3. The 上線站 shall 不需要自己的證據：它目前是「合併就是上線」，照常確認關卡、關任務。

## 要廠主回答

無。「要不要改工廠零件」廠主已答「好」。這一道沒有會改範圍的未決題：分辨站列的三個不確定的地方，第一個廠主已確認，第二個變成 Requirement 2 與 4，第三個（為什麼原本沒列）只是歷史，不影響要做什麼。
