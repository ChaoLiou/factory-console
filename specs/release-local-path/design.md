# 設計文件 — release-local-path

## 1. Overview

控制台啟動時決定兩件事：讀哪一份 `console.config.json`，與工廠的 `local_path` 是哪裡。這一筆把兩件事從「靠根目錄的位置猜」改成「有明確的找法，找不到就失敗」。

改動集中在 `src/server/config.ts`，由 `src/server/main.ts` 與 `src/server/monitor-log/cli.ts` 兩個進入點共用。再加 `deploy/README.md` 兩處文字。

## 2. Goals / Non-Goals

| | |
|---|---|
| Goals | 換 release 之後讀到同一份設定；找不到可信的 `local_path` 時啟動失敗並說明；遷移步驟與安裝後檢查寫明 |
| Non-Goals | 換版邏輯（`scripts/auto-update/run.mjs`）、seed 模式的路徑、把設定檔放進 git、在廠主筆電上實際遷移。理由見 requirements 的「不包含」 |

## 3. Boundary Commitments

| # | Boundary | 內容 |
|---|---|---|
| 1 | 設定與路徑解析 | `config.ts` 找設定檔、判斷 release 目錄、失敗訊息；兩個進入點改用它 |
| 2 | 遷移文件 | `deploy/README.md` 的遷移步驟與安裝後檢查 |

兩塊互不依賴，合併順序隨意。第 2 塊寫的指令要與第 1 塊的找法一致，所以排在第 1 塊之後。

## 4. Architecture

找設定檔與找 `local_path` 是兩個先後的步驟，都在 `config.ts`。進入點不各自拼，只呼叫它。

```mermaid
flowchart TD
  A[啟動] --> B[找設定檔]
  B --> C[讀 local_path]
  C -->|有設| F[用它]
  C -->|沒設| D[往上找 manifest]
  D --> E{找到的是 release 目錄}
  E -->|否| F
  E -->|是| G[啟動失敗]
```

圖後的表：

| 步驟 | 說明 |
|---|---|
| 找設定檔 | 依第 6 節的順序，用第一個存在的 |
| 往上找 manifest | 沿用現有的 `findFactoryRoot` |
| seed 模式 | 跳過「是不是 release 目錄」的判斷（2.5） |

## 5. File Structure Plan

| 檔案 | 動作 |
|---|---|
| `src/server/config.ts` | 改。新增設定檔路徑解析、release 目錄判斷；`loadConfig` 在沒有 `local_path` 時套用判斷 |
| `src/server/main.ts` | 改。`readConfigFile(root)` 改成帶環境變數的新版 |
| `src/server/monitor-log/cli.ts` | 改。同樣的 `local_path` 解析改呼叫 `config.ts` 同一個函式 |
| `src/server/config.test.ts` | 改。新增案例 |
| `deploy/README.md` | 改。第一次遷移與安裝後檢查 |

## 6. Components & Interfaces

### 6.1 設定檔路徑解析 — Full Block

碰設定與啟動失敗，而且有多種做法，所以寫到介面。

**輸入：** 控制台根目錄 `root`、環境變數。**輸出：** 要讀的設定檔路徑，或沒有設定檔。

找的順序：

| 順序 | 候選 | 對到 |
|---|---|---|
| 1 | 環境變數 `CONSOLE_CONFIG` 指的檔案 | 1.1 |
| 2 | `<root>/console.config.json` | 1.2 |
| 3 | `<root>` 上一層的 `console.config.json` | 1.2 |
| 4 | 當 `<root>` 上一層的目錄名是 `releases`，再上一層，也就是 `<根目錄>`，的 `console.config.json` | 1.2、3.1，見第 11 節 |

邊界條件：

| 情況 | 行為 |
|---|---|
| `CONSOLE_CONFIG` 有設、檔案不存在 | 丟錯，訊息寫出那個路徑，不往下找（1.3） |
| `CONSOLE_CONFIG` 設成空字串 | 當沒設 |
| 順序 2 到 4 都沒有 | 回傳沒有設定檔，等於現在的 `{}` |
| 設定檔不是合法 JSON | 照現在：丟錯 |

`readConfigFile` 的簽名要多收環境變數；`root` 是 `import.meta.url` 往上兩層（`monitor-log/cli.ts` 是三層）。

### 6.2 release 目錄判斷 — Full Block

只在「設定沒有 `local_path`」而且 `source` 是 github 時用。

| 輸入 | 輸出 |
|---|---|
| 往上找到的目錄 `found`、控制台根目錄 `root` | 是不是 release 目錄 |

判法（與 requirements 待答題 2 一致）：

| 條件 | 結果 |
|---|---|
| `found` 的路徑含 `releases` 這一段 | 是 |
| `found` 等於 `current` 連結的目標 | 是 |
| 其他，包含 repo 工作目錄 | 否 |

找不到 manifest（`findFactoryRoot` 回 undefined）而 `root` 本身符合上面任一條，一樣算是。`root` 不符合就維持現在的退回 `root`，開發時不被擋（2.4）。

失敗訊息寫出：找到的目錄、一句「請在 `console.config.json` 設 `local_path`，或用 `CONSOLE_CONFIG` 指到設定檔」（2.2）。訊息不含任何憑證，也不含設定檔內容（不變量 12）。

### 6.3 進入點 — Summary Only

`main.ts` 與 `monitor-log/cli.ts` 都改呼叫 6.1、6.2，不各自拼。`monitor-log/cli.ts` 現在有自己的一份同樣的 `local_path` 解析，遷移後會同樣讀錯，所以一起改（第 11 節）。

### 6.4 `deploy/README.md` — Summary Only

第一次遷移多一步：把設定檔放到 `<根目錄>/console.config.json`，並在 `factory-console` 服務檔可選地加 `Environment=CONSOLE_CONFIG=<根目錄>/console.config.json`。安裝後檢查多一項：確認控制台讀的 `local_path` 是工廠的本機路徑。文件不寫任何憑證或密鑰值（3.3）。

## 7. Data Models

沒有新的資料。`Config`、`RawConfig` 型別不加欄位。

## 8. System Flows

| 情境 | 結果 |
|---|---|
| 遷移後、設定檔在 `<根目錄>`、有 `local_path` | 順序 4 找到，用 `local_path`，不判斷 release（2.3） |
| 遷移後、完全沒設定檔 | 往上找到 release 目錄，啟動失敗並提示（2.1、2.2） |
| 換新 release | 設定檔在 release 目錄外，新舊 release 讀同一份（1.4） |
| repo 工作目錄直接跑 | 找到 repo 根，不失敗（2.4） |
| seed 模式 | 不判斷（2.5） |

## 9. Testing Strategy

單元測試在 `config.test.ts`，用暫存目錄造出：`<根目錄>/releases/<commit>`、`current` 連結、各種設定檔位置。

| 案例 | 對到 |
|---|---|
| `CONSOLE_CONFIG` 優先於其他位置 | 1.1 |
| 沒環境變數時的找法順序，包含順序 4 | 1.2 |
| `CONSOLE_CONFIG` 指到不存在的檔案，錯誤訊息含路徑 | 1.3 |
| 同一份設定在兩個不同 release 目錄下讀到一樣的值 | 1.4 |
| 沒 `local_path`、找到 release 目錄 → 丟錯；訊息含目錄與提示 | 2.1、2.2 |
| 有 `local_path` 指到 release 目錄 → 照用 | 2.3 |
| repo 工作目錄 → 不丟錯 | 2.4 |
| seed 模式 → 不丟錯 | 2.5 |

`deploy/README.md` 的 3.1 到 3.3 用 grep 式的測試：含該指令、含該檢查項、不含憑證樣式。專案已有讀文件做斷言的測試先例（`design-system.test.ts`）。

驗證站：沒有可操作的畫面。證據指向測試。

## 10. Integration & Migration Notes

先合併第 1 塊（行為），再合併第 2 塊（文件）。廠主在筆電上遷移要等兩塊都上線，並照新的步驟放設定檔，否則控制台會啟動失敗。**這是預期的**：失敗取代了無聲壞掉。

目前生產沒遷移（timer 沒裝），所以這一版上線不影響跑著的控制台。

## 11. Open Questions / Risks

| # | 事項 | 處理 |
|---|---|---|
| 1 | requirements 1.2 寫「根目錄的上一層」。遷移後根目錄是 `<根目錄>/releases/<commit>`，上一層是 `releases/`，不是 `<根目錄>`，而 3.1 要設定檔放 `<根目錄>`。照字面做會找不到 | 設計加了順序 4（`releases` 的上一層）。它比 1.2 字面多一個候選，不縮小。請廠主核准設計時看這一行 |
| 2 | `monitor-log/cli.ts` 有同樣的解析，requirements 沒有明講 | 一起改，共用同一個函式。它與 1.2、2.1 同一個壞法；不改的話監控站讀的日誌路徑會錯 |
| 3 | 啟動失敗是 systemd 服務起不來。遷移後設定檔放錯位置，控制台就不開 | 預期行為（待答題 2，廠主已同意）。訊息寫出怎麼修 |
| 4 | node 對主模組路徑預設解開符號連結，所以 `root` 會是 `releases/<commit>`，不是 `current`。若服務以保留連結的方式啟動，`root` 會是 `current` | 兩種都在 6.1 與 6.2 的判法裡：路徑含 `releases` 或等於 `current` 的目標 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1 | 6.1 順序 1 |
| 1.2 | 6.1 順序 2 到 4 |
| 1.3 | 6.1 邊界條件 |
| 1.4 | 6.1 順序 4、第 8 節 |
| 2.1 | 6.2 |
| 2.2 | 6.2 失敗訊息 |
| 2.3 | 6.2（只在沒 `local_path` 時用） |
| 2.4 | 6.2「其他」那一列 |
| 2.5 | 第 4 節、6.2（只在 github 時用） |
| 3.1 | 6.4 |
| 3.2 | 6.4 |
| 3.3 | 6.4 |

| 塊 | 對到 |
|---|---|
| 6.1、6.2 | Requirement 1、2 |
| 6.3 | 1.2、2.1（見第 11 節 2） |
| 6.4 | Requirement 3 |
