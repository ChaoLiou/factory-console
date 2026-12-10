# 需求文件 — deploy-trigger

## 專案描述

2026-12-10 更新 timer 有 70 分鐘每次觸發都沒做事，上線站照樣關了 #485，生產停在舊版沒人發現。原因是拉式部署下上線站連不到筆電，只能看技術規格寫了誰確認就關任務。

腳手架那一側已經做好（factory-scaffold#181，升級 PR #598）：上線站用 `.factory/deploy-wait.py` 在工廠目錄寫觸發檔 `.factory/deploy/request`，然後等狀態檔 `.factory/deploy/status.json`，等多久由 `factory.json` 的 `deploy.wait_minutes` 定（15 分鐘）。格式與判準已由腳手架定死，見腳手架 `docs/factory.md` 5.6.3。

這一筆做產品這一側：生產那一邊盯觸發檔、一變動就跑一次更新，並在每跑完一次之後寫狀態檔。**升級合併之後、這一筆做完之前，每一筆上線都會等到逾時然後停下來。**

廠主的回答：

> 那上線站可以觸發更新嗎?
> 好 開上線站觸發更新的任務
> 都照建議

## 範圍界定

**本次範圍包含：**
- 一個 systemd `.path` 單元範本，盯 `.factory/deploy/request`，一變動就啟動 `factory-console-update`
- 更新程序在每跑完一次之後寫狀態檔 `.factory/deploy/status.json`
- 更新程序需要知道工廠目錄在哪：加一個環境變數，寫進 service 範本
- `deploy/README.md` 寫出 `.path` 單元怎麼安裝、工廠目錄怎麼設
- `docs/tech-spec.md`「部署」那一節照新寫法改

**本次範圍不包含（相鄰但不擁有）：**
- 觸發檔改變更新程序拉哪個 commit：更新程序照舊只拉 origin/main，觸發檔只是「現在跑一次」。這是腳手架 #181 定的資安邊界，工人寫的檔不能決定生產跑什麼
- 讀觸發檔的內容：它只當成「現在跑一次」，內容（commit、任務編號）更新程序不讀，也就不必驗證
- 上線站怎麼寫觸發檔、怎麼讀狀態檔、等多久：共用層，腳手架 #181 已完成
- 工人的權限（`factory.json`、`tools.json`）：上線站拿到的是共用 `tools.json` 的 `Bash(.factory/deploy-wait.py:*)`，不用改工廠零件，見本任務上的留言
- 讓上線站讀「排隊中」記號：間隔 5 分鐘小於 `deploy.wait_minutes`（15），等得到；狀態檔只在一次更新跑完之後寫
- 5 分鐘換版間隔本身與 `queued` 記號：已由 #581 完成，不動
- 筆電上實際安裝 `.path` 單元：在工廠之外，由廠主做

**給其他任務：** 無。

## Requirement 1: 觸發檔一變動就跑一次更新

**User Story:** 身為廠主，我希望上線站寫了觸發檔之後生產馬上更新，以便不用等 timer 的下一輪。

#### Acceptance Criteria

1. The `deploy/` shall 含一個 `.path` 單元範本，盯工廠目錄的 `.factory/deploy/request`。
2. When 觸發檔被寫入或改動，the `.path` 單元 shall 啟動 `factory-console-update`。
3. The 更新程序 shall 不讀觸發檔的內容。
4. The 更新程序 shall 只拉 origin/main，不論觸發檔寫了什麼。
5. When 觸發檔引起的那一輪發生在換版間隔內，the 更新程序 shall 照 #581 不換版，等間隔過了再換。

## Requirement 2: 更新程序寫狀態檔

**User Story:** 身為上線站，我希望每跑完一次更新就看得到生產跑哪一版、換成了沒有，以便判斷這次合併上去了沒有。

#### Acceptance Criteria

1. When 一輪更新換版成功，the 更新程序 shall 把 `{commit, result: "ok", tried, at}` 寫進 `.factory/deploy/status.json`，`commit` 與 `tried` 都是剛換上去的 commit。
2. When 一輪更新換回舊版，the 更新程序 shall 寫 `result: "rolled_back"`，`commit` 是現在跑的舊版，`tried` 是試著換上去的那一版。
3. If 一輪更新在換版之前或換版之中失敗（checkout、install、build、換 current），then the 更新程序 shall 寫 `result: "failed"`，`commit` 是現在跑的版本，`tried` 是試著換的那一版。
4. When 一輪更新判定不需要換版（main 與跑著的相同，或只動 `specs/`、`docs/`），the 更新程序 shall 寫 `result: "ok"`，`commit` 是現在跑的版本，`tried` 是 main。
5. If 一輪更新因換版間隔而等待，then the 更新程序 shall 不寫狀態檔。
6. If 一輪更新取 main 失敗，then the 更新程序 shall 不寫狀態檔。
7. The `at` shall 是寫檔當下的 UTC ISO 8601 時間。
8. The 狀態檔 shall 只含 `commit`、`result`、`tried`、`at` 四個欄位。
9. If 寫狀態檔失敗，then the 更新程序 shall 不把那一輪記成失敗，也不影響換版與換回。

## Requirement 3: 更新程序知道工廠目錄在哪

**User Story:** 身為廠主，我希望工廠目錄的位置寫在安裝設定裡，以便更新程序寫得到狀態檔。

#### Acceptance Criteria

1. The 更新程序 shall 從環境變數 `AUTO_UPDATE_FACTORY` 讀工廠目錄。
2. If `AUTO_UPDATE_FACTORY` 沒設，then the 更新程序 shall 照舊更新，只是不寫狀態檔，並在紀錄寫一行 `config defaults-used`。
3. The `factory-console-update.service` 範本 shall 含 `AUTO_UPDATE_FACTORY` 一行，附說明要廠主改成自己的工廠目錄。
4. The 更新程序 shall 只在 `<工廠目錄>/.factory/deploy/` 底下寫檔，而且只寫 `status.json`。

## Requirement 4: 技術規格與安裝說明寫出新做法

**User Story:** 身為廠主，我希望技術規格與安裝說明寫得出觸發與狀態檔怎麼運作，以便下一筆任務與我自己安裝都不會照舊寫法。

#### Acceptance Criteria

1. The `docs/tech-spec.md`「部署」那一節 shall 寫出觸發檔路徑、狀態檔路徑與四個欄位、`.path` 單元、`AUTO_UPDATE_FACTORY`。
2. The `docs/tech-spec.md`「部署」那一節 shall 寫出「怎麼確認」改為：上線站用 `.factory/deploy-wait.py` 等狀態檔，不再是「上線站連不到筆電，不跑確認」。
3. The `deploy/README.md` shall 寫出安裝 `.path` 單元與設定 `AUTO_UPDATE_FACTORY` 的步驟，以及安裝後檢查（碰一下觸發檔，看更新跑了、狀態檔寫了）。
