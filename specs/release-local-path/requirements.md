# 需求文件 — release-local-path

## 專案描述

控制台照 `deploy/README.md` 遷到 `~/.local/share/factory-console/current` 之後，讀不到工廠的本機資料，而且不報錯。

原因有三個，都在 release 目錄這個位置上：

- `src/server/main.ts` 的根目錄是 `dist/server` 往上兩層，遷移後就是 release 目錄。
- `src/server/config.ts` 的 `local_path` 取 `console.config.json` 的 `local_path`；沒有就從根目錄往上找 `.factory/manifest.json`。release 目錄自己帶一份 manifest，所以找到的是 release 目錄，不是 `~/orca/factory-console`。
- `console.config.json` 不進 git，新的 release 不會帶它。

結果是 runs、派工狀態、動作紀錄、日誌都讀寫在 release 目錄底下，空的，畫面看起來只是「沒有資料」。

這一筆要讓控制台在 release 目錄下仍然找得到工廠的本機路徑，找不到的時候明確失敗。修好之前不遷移，timer 沒有裝。

## 範圍界定

**本次範圍包含：**
- 設定檔 `console.config.json` 的位置，換 release 之後仍然讀得到
- 找不到可信的 `local_path` 時，啟動失敗並說明原因，不退成 release 目錄
- `deploy/README.md` 的遷移步驟多一步：把設定放到那個位置
- 安裝後檢查多一項：確認控制台讀的是工廠的本機路徑

**本次範圍不包含（相鄰但不擁有）：**
- `scripts/auto-update/run.mjs` 的換版邏輯：壞的是控制台怎麼找路徑，不是怎麼換版
- seed 模式（預覽）的路徑：預覽讀控制台自己的 `seed/`，不讀工廠的 `.factory/`，沒有壞
- 把 `console.config.json` 放進 git：它可能含 `account`、`lan` 這類每台機器不同的設定，進 git 會被換筆電時帶走
- 在廠主筆電上實際遷移與裝 timer：那是廠主在自己的筆電上做的事，產線碰不到

## 待廠主答

三題原話沒答，而且會改範圍。照我的建議寫，跟建議一樣就核准 requirements。

| # | 問題 | 建議 | 定錯了會怎樣 |
|---|---|---|---|
| 1 | `console.config.json` 放哪 | 放 `<根目錄>/console.config.json`，跟 `current` 同一層。找的順序：環境變數 `CONSOLE_CONFIG` 指的檔案、再來 release 目錄自己那份、再來 `current` 的上一層 | 放 release 目錄裡，每次換版就丟；只靠環境變數，廠主要改服務檔，漏了就回到無聲壞掉 |
| 2 | 找不到可信的 `local_path` 時怎麼辦 | 啟動失敗。判法：沒有設定檔給 `local_path`、而往上找到的目錄是 release 目錄（路徑含 `releases/` 或是 `current` 的目標） | 照舊退成 release 目錄，就是這一筆的原樣；失敗得太寬，開發時在 repo 裡直接跑的人會被擋 |
| 3 | 環境變數 `CONSOLE_CONFIG` 要不要加 | 要。它讓服務檔明確指定，不靠位置猜 | 不加，設定位置只能靠目錄結構，換位置要改 code |

跟建議一樣就核准 requirements；不一樣就在任務上回答，照退回走。

## Requirement 1: 換 release 之後設定檔仍然讀得到

**User Story:** 身為廠主，我希望控制台換了 release 目錄之後仍然讀到我的設定，以便 `local_path` 不會因為換版而變回 release 目錄。

#### Acceptance Criteria

1. When 環境變數 `CONSOLE_CONFIG` 有設，the 控制台 shall 讀它指的檔案當 `console.config.json`。
2. When 環境變數 `CONSOLE_CONFIG` 沒設，the 控制台 shall 依序找根目錄、再找根目錄的上一層的 `console.config.json`，用第一個找到的。
3. If `CONSOLE_CONFIG` 有設而那個檔案不存在，then the 控制台 shall 啟動失敗並寫出那個路徑。
4. The 控制台 shall 在換成新的 release 目錄之後，讀到與換之前同一份設定。

## Requirement 2: 找不到可信的本機路徑時明確失敗

**User Story:** 身為廠主，我希望控制台找不到工廠的本機路徑時直接說，以便我不會對著空畫面猜。

#### Acceptance Criteria

1. If 設定沒有 `local_path`，而且往上找到的目錄是 release 目錄，then the 控制台 shall 啟動失敗。
2. If 控制台因找不到可信的本機路徑而啟動失敗，then the 錯誤訊息 shall 寫出找到的目錄，與要設 `local_path` 或 `CONSOLE_CONFIG` 的提示。
3. When 設定有 `local_path`，the 控制台 shall 用它，不判斷它是不是 release 目錄。
4. When 控制台在 repo 工作目錄裡直接跑，the 控制台 shall 照舊往上找到那個 repo 的根目錄，不失敗。
5. While `source` 是 seed，the 控制台 shall 不做這項檢查。

## Requirement 3: 遷移步驟與檢查

**User Story:** 身為廠主，我希望遷移步驟寫明設定檔要放哪，以便我照著做就不會再無聲壞掉。

#### Acceptance Criteria

1. The `deploy/README.md` shall 在第一次遷移的步驟寫出把 `console.config.json` 放到 `<根目錄>/console.config.json` 的指令。
2. The `deploy/README.md` shall 在安裝後檢查多一項，讓廠主確認控制台讀的 `local_path` 是工廠的本機路徑，不是 release 目錄。
3. The `deploy/README.md` shall 不含任何憑證或密鑰值。
