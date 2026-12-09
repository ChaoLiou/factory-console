# 需求文件 — deploy-confirm

## 專案描述

`docs/tech-spec.md` 的「部署」那一節只寫了怎麼觸發（timer 叫起 `factory-console-update`），沒寫怎麼確認生產「回應得了」與「上去的是哪個 commit」。#465、#460 的上線站四輪都停在這裡：它不知道該用什麼方法確認。

目前能確認的只有 `curl http://127.0.0.1:4870/api/health` 回 `ok`，它證明服務活著，但不帶 commit。

事實：更新程序把每一版建在 `~/.local/share/factory-console/releases/<commit>`，`current` 是指向其中一個的 symlink，目錄名就是跑著的 commit。只動 `specs/`、`docs/` 的合併不會更新，所以「跑著的 commit」可以合理地落後 main。

這一筆把確認的方法寫進「部署」那一節。共用層的那一半（上線站在容器裡碰不到筆電）是腳手架 #150，不在這一筆。

## 範圍界定

**本次範圍包含：**
- 在 `docs/tech-spec.md` 的「部署」那一節寫明：怎麼確認生產回應得了
- 在同一節寫明：怎麼確認上去的是哪個 commit
- 在同一節寫明：跑著的 commit 落後 main 時，怎麼判斷是正常（只動 `specs/`、`docs/`）還是沒更新成功

**本次範圍不包含（相鄰但不擁有）：**
- 讓 `/api/health` 回 commit：它要改產品的 server 程式碼，而且 `.factory/contract.json` 的 `ready_check` 與更新程序的健康檢查都依賴它。方法選這個的話範圍變大，見下面「待廠主答」
- 上線站在容器裡碰不到筆電：那是共用層的問題，在腳手架 #150
- 更新失敗時通知廠主：那是 #425 `auto-update` 規格已定不做的事
- 改 `scripts/auto-update/run.mjs`：確認方法只讀它已經留下的東西，不改更新程序

## 待廠主答

一題原話沒提，而且會改範圍。照我的建議寫，跟建議一樣就核准。

| # | 問題 | 建議 | 定錯了會怎樣 |
|---|---|---|---|
| 1 | 用什麼確認上去的是哪個 commit | 讀 `current` symlink 指向的目錄名，它就是跑著的 commit；回應得了照舊用 `/api/health`。不改產品程式碼，只改文件 | 改成 `/api/health` 回 commit，就要改 server、測試與合約的 `ready_check`，這一筆從文件變成產品改動；而 symlink 的方法則只在筆電本機上才讀得到 |

跟建議一樣就核准 requirements；不一樣就在這裡回答，照 6.1 退回。

## Requirement 1: 確認回應得了

**User Story:** 身為上線站，我希望「部署」那一節寫明怎麼確認生產回應得了，以便我不用自己猜方法。

#### Acceptance Criteria

1. The 「部署」那一節 shall 寫明確認回應得了的指令是 `curl -fsS http://127.0.0.1:4870/api/health`。
2. The 「部署」那一節 shall 寫明這個指令回 `ok` 只證明服務活著，不證明版本。

## Requirement 2: 確認上去的是哪個 commit

**User Story:** 身為上線站，我希望「部署」那一節寫明怎麼確認上去的是哪個 commit，以便我判斷這一筆的合併上線了沒有。

#### Acceptance Criteria

1. The 「部署」那一節 shall 寫明跑著的 commit 是 `~/.local/share/factory-console/current` 這個 symlink 指向的目錄名。
2. When 要確認某個 commit 上線了沒有，the 「部署」那一節 shall 寫明比對的對象是上面那個目錄名與該 commit。
3. If 目錄名與該 commit 不同，then the 「部署」那一節 shall 寫明要再看該 commit 與跑著的 commit 之間改到的檔案是否只在 `specs/`、`docs/` 底下。

## Requirement 3: 落後 main 的判斷

**User Story:** 身為上線站，我希望文件寫明跑著的 commit 落後 main 什麼時候正常，以便我不把正常的落後當成上線失敗。

#### Acceptance Criteria

1. If 改到的檔案全部在 `specs/` 或 `docs/` 底下，then the 「部署」那一節 shall 寫明落後是正常的，該 commit 算已上線。
2. If 改到的檔案有任何一個不在 `specs/` 或 `docs/` 底下，then the 「部署」那一節 shall 寫明該 commit 還沒上線，要看更新程序的紀錄。
3. The 「部署」那一節 shall 寫明更新程序的紀錄在 systemd 的 journal，單元是 `factory-console-update`。
