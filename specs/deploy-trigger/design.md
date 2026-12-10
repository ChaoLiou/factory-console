# 設計文件 — deploy-trigger

## 1. Overview

生產那一邊補上兩件事：觸發檔一變動就叫起 `factory-console-update`，以及更新程序每跑完一次就寫狀態檔。觸發檔只當成「現在跑一次」，叫起之後走的是同一個 `runOnce`，換版間隔（#581）與只拉 origin/main 都照舊。

不改前端、不改 `factory.json`、不改 `tools.json`、不改 `fac-*`、不改 `decide.mjs`。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| `.path` 單元範本盯 `.factory/deploy/request` | 讀觸發檔的內容（requirements 不包含） |
| `runOnce` 在每一個結局寫 `status.json` | 讓觸發檔決定拉哪個 commit |
| `loadConfig` 多讀 `AUTO_UPDATE_FACTORY` | 改 5 分鐘間隔、改 `queued` 記號（#581） |
| service 範本、`deploy/README.md`、`docs/tech-spec.md` 照新寫法 | 在筆電上裝單元（廠主做）、上線站那一側（腳手架 #181） |

## 3. Boundary Commitments

| # | Boundary | 一句話 |
|---|---|---|
| 1 | 狀態檔 | `run.mjs` 讀 `AUTO_UPDATE_FACTORY`，在每一個結局寫 `status.json` |
| 2 | 觸發 | `.path` 單元範本、service 範本多一行環境變數、`deploy/README.md` 安裝與檢查步驟 |
| 3 | 技術規格 | `docs/tech-spec.md`「部署」那一節，以及驗它的測試 |

Boundary 2 與 1 互不依賴，但裝了 `.path` 而 `run.mjs` 還沒寫狀態檔，上線站仍會逾時，所以先排 1。Boundary 3 的內容要與 1、2 一致，排最後。

**每一塊合併後 CI 仍綠：** 第 1 塊沒設 `AUTO_UPDATE_FACTORY` 就不寫狀態檔，既有測試行為不變。第 2 塊只加範本與文件。第 3 塊只改文件與它的測試。

## 4. Architecture

```mermaid
flowchart LR
  S[上線站 deploy-wait.py] --> Q[deploy/request]
  Q --> P[.path 單元]
  P --> U[factory-console-update]
  T[timer] --> U
  U --> R[runOnce]
  R --> J[deploy/status.json]
  J --> S
```

| 元件 | 說明 |
|---|---|
| `.path` 單元 | `PathChanged=` 盯觸發檔，同名的 service 就是它啟動的對象。單元不能讀環境變數，路徑由廠主安裝時寫成自己的工廠目錄 |
| `AUTO_UPDATE_FACTORY` | 工廠目錄的絕對路徑。沒設就不寫狀態檔，其他照舊 |
| `status.json` | `{commit, result, tried, at}`，每跑完一次覆寫。工人讀得到、寫不到的檔由更新程序（廠主身分）寫 |

**為什麼觸發檔內容不讀：** 工人寫得了那個檔。內容若能影響拉哪個 commit，工人就能決定生產跑什麼。不讀，最壞只是多跑一次（R1.3、R1.4）。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `scripts/auto-update/run.mjs` | 改：`loadConfig`、`runOnce` 結局寫狀態檔、`realDeps` 加寫檔 | 1 |
| `scripts/auto-update/run.test.mjs` | 改：每個結局的狀態檔測試 | 1 |
| `deploy/factory-console-update.path` | 新增 | 2 |
| `deploy/factory-console-update.service` | 改：加 `AUTO_UPDATE_FACTORY` 一行與說明 | 2 |
| `deploy/README.md` | 改：安裝 `.path`、設工廠目錄、安裝後檢查 | 2 |
| `docs/tech-spec.md` | 改：「部署」那一節、目錄結構的 `deploy/` 列 | 3 |
| `scripts/auto-update/tech-spec.test.mjs` | 改：驗新寫法在 | 3 |

## 6. Components & Interfaces

### 6.1 狀態檔寫入（`run.mjs`）— Full Block

`loadConfig` 用既有的 `pick("AUTO_UPDATE_FACTORY", null)`。沒設時它進 `usedDefaults`，既有的 `config defaults-used` 紀錄行就是 R3.2 要的那一行。`config.factory` 是字串或 `null`。

`deps.fs` 多一個 `writeStatus(dir, json)`：只寫 `<dir>/.factory/deploy/status.json`，不建目錄、不寫別的檔。`runOnce` 裡一個內部函式 `report(result, commit, tried)`：`config.factory` 是 `null` 就什麼都不做；否則經 `attempt` 包起來寫，失敗吞掉（R2.9、R3.4）。內容是 `{commit, result, tried, at: now().toISOString()}`，四個欄位（R2.8、R2.7）。

每個結局的對照：

| 結局 | `result` | `commit` | `tried` | 對到 |
|---|---|---|---|---|
| 第 12 步成功 | `ok` | `main` | `main` | R2.1 |
| 換回成功（重啟或 health 失敗） | `rolled_back` | `running` | `main` | R2.2 |
| checkout、install、build、換 current 失敗 | `failed` | `running` | `main` | R2.3 |
| `skip`：`up-to-date`、`already-seen`；`record`（只動 `specs/`、`docs/`） | `ok` | `running` | `main` | R2.4 |
| `skip`：`already-failed` | `failed` | `running` | `main` | 見第 11 節 |
| `wait`（換版間隔） | 不寫 | | | R2.5 |
| 取 main 失敗 | 不寫 | | | R2.6 |
| 沒有 `current`（第一次還沒遷移）、換回失敗 | 不寫 | | | 見第 11 節 |

`commit` 在「不需要換版」時是 `running`，不是 `main`：狀態檔說的是生產現在跑什麼。

### 6.2 `.path` 單元與 service 範本 — Summary Only

`factory-console-update.path`：`[Path]` 的 `PathChanged` 指向觸發檔，附說明要廠主換成自己的工廠目錄；`[Install]` 掛 `default.target`。service 範本加一行 `Environment=AUTO_UPDATE_FACTORY=`，附說明。範本裡的路徑是明顯要改的佔位，不猜廠主的目錄。

### 6.3 安裝說明與技術規格 — Summary Only

`deploy/README.md` 加「觸發」一節：建 `.factory/deploy/` 目錄（`.path` 要盯的目錄必須在）、改路徑、`systemctl --user enable --now factory-console-update.path`、檢查（碰一下觸發檔，看 journal 有一輪、`status.json` 的 `at` 變了）。`docs/tech-spec.md`「部署」那一節的「怎麼觸發」「怎麼確認」兩列與「確認上線」改寫；「上線站連不到筆電，不跑確認」那句拿掉。

## 7. Data Models

| 檔 | 內容 |
|---|---|
| `<工廠目錄>/.factory/deploy/status.json` | `{"commit": "<40 字元 sha>", "result": "ok｜rolled_back｜failed", "tried": "<40 字元 sha>", "at": "<UTC ISO 8601>"}`。格式由腳手架 `docs/factory.md` 5.6.3 定，這一側照寫 |

## 8. System Flows

1. 上線站寫 `request`，`.path` 單元啟動 `factory-console-update`。
2. `runOnce` 取 main、判斷、（換版）、在結局寫 `status.json`。
3. 上線站讀 `status.json`：`ok` 且 `commit` 是合併的那一版或後代（或只差 `specs/`、`docs/`），就算上去了。

**多久被叫一次 × 一次多貴：** timer 每分鐘一次，`.path` 單元每次觸發檔變動一次。這一筆在每一輪多做一次寫一個小檔（約 150 位元組）的動作，不讀檔、不多打任何請求。`wait` 與取 main 失敗那兩輪不寫。

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| `run.test.mjs` | 第 6.1 節表格每一列：假依賴下跑 `runOnce`，檢查寫進假檔案系統的內容與四個欄位；`wait`、取 main 失敗、換回失敗、沒有 `current` 不寫；`config.factory` 是 `null` 不寫；寫狀態檔丟例外時換版與換回結果不變；只寫 `<工廠目錄>/.factory/deploy/status.json` 這一個路徑 |
| `run.test.mjs` 請求預算 | 一輪 `runOnce` 的 `writeStatus` 最多一次，`git.fetch` 仍一次。超過就紅，跑在 `commands.test` 裡 |
| `run.test.mjs` 設定 | 沒設 `AUTO_UPDATE_FACTORY` 時紀錄有 `config defaults-used`，且照舊更新 |
| `tech-spec.test.mjs` | 技術規格「部署」那一節含觸發檔路徑、狀態檔路徑、四個欄位、`.path`、`AUTO_UPDATE_FACTORY`、`deploy-wait.py` |
| 範本 | 測試讀 `deploy/factory-console-update.path`，含 `PathChanged` 與 `deploy/request`；service 範本含 `AUTO_UPDATE_FACTORY` |

觸發檔不讀內容（R1.3）這一條，測試的做法是：`deps` 沒有任何讀觸發檔的函式，`runOnce` 不碰它。真的 systemd 單元要廠主裝了才驗得到，在 README 的安裝後檢查。

## 10. Integration & Migration Notes

1. 先合併第 1 塊。這時沒人設 `AUTO_UPDATE_FACTORY`，行為不變。
2. 廠主在筆電上：更新 service 範本的環境變數、裝 `.path` 單元、建目錄、啟用。**這是工廠之外的步驟，由廠主做。**
3. 做完 2 之前，每一筆上線仍會等到逾時然後停下來（升級 #598 之後就是這樣）。

## 11. Open Questions / Risks

| | 內容 | 這份設計怎麼定 |
|---|---|---|
| 規格之外的結局 | requirements 沒寫 `already-failed`、沒有 `current`、換回失敗 | `already-failed` 寫 `failed`：上線站才不用等到逾時，而且那個 commit 確實沒換上去。沒有 `current` 與換回失敗不寫：生產跑什麼不確定，不寫比寫錯好，上線站逾時停下來回報。不改範圍，核准時看得到 |
| 讀到一半 | 上線站可能讀到寫到一半的檔 | 檔很小，單次寫入。不寫暫存檔再改名，因為 R3.4 限定只寫 `status.json`。腳手架那一側遇到壞掉的 JSON 的行為不歸這裡 |
| 目錄不在 | 工廠目錄底下沒有 `.factory/deploy/` | 更新程序不建它，寫失敗吞掉。README 的安裝步驟要廠主先建 |
| 觸發連發 | 上線站連寫觸發檔，`.path` 連叫 | systemd 對 oneshot 的同名單元在跑時不重疊啟動，間隔又擋住連續換版。沒有額外處理 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1、R1.2 | 6.2 `.path` 單元 |
| R1.3、R1.4 | 4 的「為什麼觸發檔內容不讀」、6.1（`deps` 沒有讀觸發檔的函式）、9 |
| R1.5 | 6.1 的 `wait` 列（沿用 #581 的 `runOnce`，不另外處理） |
| R2.1、R2.2、R2.3、R2.4 | 6.1 對照表 |
| R2.5、R2.6 | 6.1 對照表的不寫列 |
| R2.7、R2.8 | 6.1 `report`、7 |
| R2.9 | 6.1 `attempt` 包起來 |
| R3.1、R3.2 | 6.1 `loadConfig` |
| R3.3 | 6.2 service 範本 |
| R3.4 | 6.1 `writeStatus` 限定路徑 |
| R4.1、R4.2、R4.3 | 6.3 |
