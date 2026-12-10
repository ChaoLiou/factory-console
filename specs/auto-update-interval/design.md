# 設計文件 — auto-update-interval

## 1. Overview

自動更新的更新程序每次被叫起，都會走同一個 `runOnce`。這一筆在那條路上加一道間隔：成功換版時記下時間，下一次要換版時，距離上一次不到 5 分鐘就先不換，留下「排隊中」記號，等間隔過了再對當時的 main 換一次。

觸發檔（#578）引起的更新也是叫起更新程序，走同一個 `runOnce`，所以間隔放在 `runOnce` 裡，觸發與 timer 一視同仁，不用另外處理。

不改前端、不改 `factory.json`、不改 `fac-*`、不改 timer 與 service 範本。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 記下換版成功的時間 | 觸發檔與狀態檔的路徑、格式、上線站怎麼讀（#578） |
| 距離上一次不到 5 分鐘就不換版 | 手動跳過間隔、間隔可設定（requirements 不包含） |
| 等待時留「排隊中」記號，開始一輪就清掉 | 改 `specs/`、`docs/` 不更新、lockfile、失敗保留舊版的既有行為 |
| `docs/tech-spec.md`「部署」寫出新規則 | 讓重啟變快（#580） |

## 3. Boundary Commitments

| # | Boundary | 一句話 |
|---|---|---|
| 1 | 更新判斷 | `decide` 多一個輸入、多一個輸出 `wait`：要更新但間隔沒過 |
| 2 | 更新程序 | `runOnce` 記換版時間、算距離、寫與清「排隊中」記號 |
| 3 | 技術規格 | `docs/tech-spec.md`「部署」那一節，以及驗它的測試 |

Boundary 2 依賴 1。Boundary 3 的內容要與 1、2 一致，排最後。

**每一塊合併後 CI 仍綠：** 第 1 塊新增的輸入是選填，沒給就當作不受間隔限制，所以 `run.mjs` 還沒改時行為不變。第 2 塊接上之後才有新行為。第 3 塊只改文件與它的測試。

## 4. Architecture

```mermaid
flowchart LR
  T[timer 或觸發檔] --> R[runOnce]
  R --> D[decide]
  R --> L[state last-swapped]
  R --> Q[state queued]
  R --> B[建置與換版]
  B --> L
```

| 元件 | 說明 |
|---|---|
| `state/last-swapped` | 新增。一行，ISO 時間，只在第 12 步成功時寫。更新程序自己的進度，控制台程式不讀不寫 |
| `state/queued` | 新增。一行：`<ISO 時間> <commit>`。只有「排隊中」時存在 |
| 間隔 | 常數 5 分鐘，寫在 `decide.mjs`。不讀環境變數 |

**為什麼只記成功：** 失敗與換回都不寫 `last-swapped`，所以壞掉的那一輪不讓下一輪多等（R4.1）。失敗的 commit 仍由 `last-failed` 擋住重複建置（R4.2），那是既有行為。

**為什麼間隔放在 `runOnce`：** 觸發檔引起的更新與 timer 都要經過它。放在這裡一份判斷管兩條路（R2）。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `scripts/auto-update/decide.mjs` | 改：加輸入與 `wait` | 1 |
| `scripts/auto-update/decide.test.mjs` | 改：加表格測試 | 1 |
| `scripts/auto-update/run.mjs` | 改：讀寫 `last-swapped`、`queued` | 2 |
| `scripts/auto-update/run.test.mjs` | 改：加假依賴的測試與請求預算測試 | 2 |
| `docs/tech-spec.md` | 改：「部署」那一節 | 3 |
| `scripts/auto-update/tech-spec.test.mjs` | 改：加內容檢查 | 3 |

不動 `deploy/`、`.factory/`、`package.json`。

## 6. Components & Interfaces

### 6.1 更新判斷：Full Block

仍是純函式，不碰時鐘。時鐘由呼叫端換算成「距離上一次換版成功過了幾毫秒」傳進來。

新增輸入：

| 欄位 | 型別 | 來源 |
|---|---|---|
| `sinceLastSwapMs` | 數字或 `null`，選填 | 呼叫端：`now - state/last-swapped`。沒有紀錄、讀不出時間、或算出負數（時鐘倒退）都傳 `null` |

新增輸出：`action` 多一個 `wait`，`reason` 多一個 `min-interval`。

規則，在原本五條之間插入一條，其餘順序不變：

1. `main === running` → `skip`，`up-to-date`。
2. `main === lastFailed` → `skip`，`already-failed`。
3. `main === lastSeen` → `skip`，`already-seen`。
4. `changed` 全在 `specs/`、`docs/` → `record`，`docs-only`。
5. **新增：** `sinceLastSwapMs` 是數字且小於 5 分鐘 → `wait`，`min-interval`（R1.2、R2.1）。
6. 其他 → `update`，`code-changed`。

邊界：

| 情況 | 結果 |
|---|---|
| `sinceLastSwapMs` 剛好 5 分鐘 | 不小於，走 `update`（R1.3） |
| `null` 或沒給 | 不受間隔限制（R1.5） |
| 間隔內但 `changed` 只有 `specs/`、`docs/` | `record`，不是 `wait`，所以不留記號（R3.3） |
| 間隔內 main 又前進 | 每一輪只對取到的那個 `main` 判一次，`wait` 不寫 `last-seen`，間隔過了那一輪自然只對當時的 main 更新（R1.4） |

### 6.2 更新程序：Full Block

只列變動的步驟，編號沿用 `specs/auto-update/design.md` 6.2。

| 步 | 變動 |
|---|---|
| 2 | 讀 `state/last-swapped`，用 `now()` 算 `sinceLastSwapMs`，傳給 `decide`（R1.1） |
| 3 | 依 `action` 處理記號，見下表 |
| 12 | 成功時多寫 `state/last-swapped`，內容是 `now()` 的 ISO 時間（R1.1）。換回與失敗的路徑不寫（R4.1） |

記號的處理：

| `action` | 對 `state/queued` |
|---|---|
| `wait` | 不存在，或內容的 commit 不等於 `main`：寫 `<ISO 時間> <main>`（R3.1）。已存在且 commit 相同：不動，保留最早排隊的時間 |
| `update` | 清掉（R3.2），然後照原本流程建置 |
| `skip`、`record` | 清掉（R3.3）。例如排隊中 main 被強推回已上線的版本，記號不能留著 |
| 取 main 失敗（第 1 步） | 不動。網路斷不改變「在排隊」這件事 |

`queued` 內容只有時間與 commit，沒有別的欄位（R3.4）。清掉用 `fs.remove`，檔案不存在不算錯。

`wait` 不寫紀錄行：它是正常等待，不是錯誤，journal 的紀錄只放步驟與錯誤種類。

**多久被叫一次 × 一次多貴：** 每分鐘一次（timer 不變，觸發檔可能多叫幾次）。等待的那些輪，一次做的事：1 次 `git fetch`（既有）、讀 3 個小檔（既有 2 個加 `last-swapped`）、至多 1 次小檔寫入或刪除。不建置、不重啟。間隔 5 分鐘內最多 5 輪等待，沒有 `npm`、`systemctl`、`worktree add` 呼叫。

型別：

| 名稱 | 形狀 |
|---|---|
| `Decision.action` | `"skip"｜"record"｜"wait"｜"update"` |
| `Decision.reason` | 原有五個加 `"min-interval"` |
| `queued` 檔 | `<ISO 時間> <40 字元 commit>` |

### 6.3 技術規格「部署」：Summary Only

「怎麼觸發」那一列後加一列「換版間隔」：兩次換版之間最短 5 分鐘，觸發檔引起的更新也受限；等待時狀態目錄的 `queued` 記號是「排隊中」，一行，只含時間與 commit；換版成功時間記在 `last-swapped`。「確認上線」那一節加一句：跑著的 commit 與 main 不同、而 `queued` 存在，是排隊中，不是失敗。

## 7. Data Models

不新增進前端的型別，`src/shared/model.ts` 不動。

| 路徑 | 內容 |
|---|---|
| `<根目錄>/state/last-swapped` | 一行 ISO 時間 |
| `<根目錄>/state/queued` | 一行，ISO 時間與 commit，以空格隔開 |

## 8. System Flows

```mermaid
flowchart TD
  A[叫起] --> B{取 main 成功}
  B -- 否 --> Z1[結束 不動記號]
  B -- 是 --> C{decide}
  C -- skip 或 record --> Z2[清記號 結束]
  C -- wait --> W[寫或保留記號 結束]
  C -- update --> U[清記號 建置換版]
  U -- 成功 --> S[寫 last-swapped]
  U -- 失敗或換回 --> F[不寫 last-swapped]
```

| 節點 | 對到 |
|---|---|
| decide 的 wait | Requirement 1 第 2、4 條，Requirement 2 第 1 條 |
| 寫或保留記號 | Requirement 3 第 1、4 條 |
| 清記號 | Requirement 3 第 2、3 條 |
| 寫 last-swapped | Requirement 1 第 1 條 |
| 失敗或換回 | Requirement 4 |

觸發檔引起的更新：實際最長等待是間隔加上 timer 週期，約 6 分鐘。觸發只是更早叫起一輪，到了 `decide` 一樣被 `wait` 擋下，下一輪再判。

## 9. Testing Strategy

| 層 | 怎麼驗 |
|---|---|
| 更新判斷 | Vitest 表格測試：4 分 59 秒是 `wait`、剛好 5 分鐘是 `update`、`null` 與沒給是 `update`、間隔內 `docs-only` 是 `record`、`up-to-date`／`already-failed`／`already-seen` 在間隔內仍是 `skip` |
| 更新程序 | 假依賴：成功後 `last-swapped` 有寫；間隔內 `npm`、`systemctl`、`worktreeAdd` 都沒被呼叫；`queued` 的內容只有時間與 commit；開始一輪時它被清掉；`skip`／`record` 清掉；取 main 失敗不動；失敗與換回 `last-swapped` 不變；`last-swapped` 不存在或內容壞掉時不受限 |
| 觸發 | 兩次連續叫起 `runOnce`（模擬 timer 與觸發檔各一次）：第一次換版，第二次 main 又前進，驗證第二次是 `wait` 而且沒有建置 |
| 請求預算 | 用假時鐘模擬 5 分鐘內每分鐘叫起一輪，main 在間隔內前進：驗證 `git fetch` 最多 5 次、`worktreeAdd`、`npm.ci`、`npm.build`、`systemctl.restart` 各 0 次，`fs.write` 最多 1 次。超過就紅。這個測試在 `checks.json` 的 `commands.test` 裡，CI 擋得到 |
| 技術規格 | 讀 `docs/tech-spec.md`，驗證「部署」那一節含 `5 分鐘`、`queued`、`last-swapped` |

預覽驗不到這一塊：它沒有畫面。子任務寫「驗證：沒有可操作的畫面」，證據指向測試。

## 10. Integration & Migration Notes

1. 先合併 Boundary 1：選填輸入，沒有人傳，行為不變。
2. 再合併 Boundary 2。上線之後的第一次換版，`last-swapped` 不存在，不受限（R1.5），之後才有間隔。
3. 最後合併 Boundary 3。

不需要廠主遷移，timer 與 service 不變。更新程序自己被這一筆的下一次更新換上去，第一次換上去的那次不受間隔限制。

## 11. Open Questions / Risks

**要廠主回答：** 無。間隔 5 分鐘、觸發檔受限、「排隊中」記號都已有廠主的答案。

**風險：**

| 風險 | 說明 |
|---|---|
| #578 的觸發檔若不經過 `runOnce` | 它會繞過間隔。這一筆已在 #578 留言，要求觸發只是叫起更新程序。#578 做的時候要守這一條 |
| 時鐘倒退 | `last-swapped` 晚於現在，算出負數，傳 `null`，不受限。寧可多換一次，也不讓更新被困在未來的時間 |
| 排隊中的 main 被改回已上線的版本 | 靠「`skip`、`record` 清記號」處理，已寫進 6.2 |
| 最長等待約 6 分鐘 | 間隔加 timer 週期。可接受，廠主要的是穩定 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1 記下換版成功時間 | 6.2 第 12 步、第 2 步；7 |
| R1.2 不到 5 分鐘不建置不重啟 | 6.1 規則 5；6.2 記號表 `wait` |
| R1.3 滿 5 分鐘開始一輪 | 6.1 邊界「剛好 5 分鐘」；規則 6 |
| R1.4 等待期間 main 前進只更新一次 | 6.1 邊界「間隔內 main 又前進」 |
| R1.5 沒有紀錄不受限 | 6.1 邊界 `null` |
| R2.1 觸發檔在間隔內不換版 | 1 Overview、4「為什麼間隔放在 runOnce」；6.1 規則 5；8 |
| R2.2 觸發檔在間隔外照常更新 | 6.1 規則 6；8 |
| R3.1 等待時留「排隊中」 | 6.2 記號表 `wait` |
| R3.2 一輪開始清掉 | 6.2 記號表 `update` |
| R3.3 沒有要更新的變動不留 | 6.1 邊界「間隔內但只動 docs」；6.2 記號表 `skip`、`record` |
| R3.4 記號只含時間與 commit | 6.2 `queued` 檔型別；7 |
| R4.1 失敗與換回不記成功時間 | 4「為什麼只記成功」；6.2 第 12 步 |
| R4.2 不重複建置同一個 commit | 4；沿用 `last-failed`，6.1 規則 2 在 `wait` 之前 |
| R5.1 技術規格寫出間隔 | 6.3；9 技術規格列 |

塊對不到驗收條件的檢查：6.1、6.2、6.3 每一塊都在上表出現。
