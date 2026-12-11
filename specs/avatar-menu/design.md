# 設計文件 — avatar-menu

## 1. Overview

把 `RepoChip` 的浮層改成點了才開的 360px 選單，內容由上到下是身分、新版本、即時用量、版本。即時用量的讀取從用量頁搬到選單，只在選單開著時讀。伺服器新增一個唯讀介面回答「現在跑的是哪一版」，前端拿它顯示版本，並與分頁載入時那一版比對來判斷有沒有新版本。用量頁移除即時區。手機版「更多」加版本與新版本一列。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 選單開關、版面、用量、版本、新版本提示 | 設定、登出併進選單 |
| 版本介面（唯讀） | 自動更新流程（`specs/auto-update/`） |
| 用量讀取改成只在選單開著時 | 自動重整分頁 |
| 用量頁移除即時區並留空狀態 | 第二區、第三區的內容（#734、#735、#868、#874） |
| 手機版「更多」加版本與重新整理 | 手機版用量 |

## 3. Boundary Commitments

| # | Boundary | 做完的單位 |
|---|---|---|
| 1 | 版本介面 | 伺服器 `GET /api/version`，前端 `useVersion`，純函式 `versionLabel` |
| 2 | 選單外框與身分 | `RepoChip` 改成點了才開、360px、頂端身分、外部連結、憑證列、底部版本、新版本列與藍點 |
| 3 | 選單用量區 | 用量六行、狀態、變色、提示；`useUsage` 改成選單開著才讀，每 10 秒 |
| 4 | 用量頁移除即時區 | `UsagePage` 只留空狀態與第三區；移除 `App.tsx` 的用量讀取 |
| 5 | 手機版更多 | `MobileMore` 加版本與新版本一列 |

依賴：2 等 1；3 等 2；4 等 3（用量搬進選單之後才移除）；5 等 1。

## 4. Architecture

```mermaid
flowchart LR
  S[伺服器 /api/version] --> V[useVersion]
  U[伺服器 /api/usage] --> H[useUsage]
  V --> M[RepoChip 選單]
  H --> M
  V --> MM[MobileMore]
  M --> P[UsagePage 只剩空狀態]
```

| 箭頭 | 說明 |
|---|---|
| `useVersion` 與 `useUsage` 都由選單與手機版「更多」的外層（`App.tsx`）持有，往下傳 | 兩個外殼共用一份讀取，不各打一次 |
| 用量頁不再讀 `/api/usage` | 對到 R8 第 3 條 |

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/shared/model.ts` | 新增 `VersionInfo` | 1 |
| `src/server/routes/version.ts` | 新增 | 1 |
| `src/server/app.ts` | 掛 `registerVersionRoutes` | 1 |
| `src/web/version/api.ts`、`useVersion.ts`、`versionLabel.ts` | 新增 | 1 |
| `src/web/nav/RepoChip.tsx`、`TopBar.tsx` | 改 | 2 |
| `src/web/nav/repo-menu.css`（或既有樣式檔） | 改 | 2 |
| `src/web/nav/UsageMenuSection.tsx`、`usageMenuModel.ts` | 新增 | 3 |
| `src/web/usage/useUsage.ts` | 改：節奏改成選單開著每 10 秒 | 3 |
| `src/web/App.tsx` | 改：持有 `useVersion`、`useUsage`，傳給 `Shell`／`MobileShell` | 2、3、4、5 |
| `src/web/usage/UsagePage.tsx` | 改：移除即時區 | 4 |
| `src/web/usage/StatusCard.tsx`、`WorkersCard.tsx`、`QuotaCard.tsx`、`ClaudeCard.tsx`、`MachineCard.tsx` | 搬到選單用的模型之後，若沒有別處引用就刪 | 4 |
| `src/web/mobile/MobileMore.tsx`、`MobileShell.tsx` | 改 | 5 |
| `.factory/contract.json` | 改 `preview.scenarios`，見 4.5 | 1 |

## 6. Components & Interfaces

### 6.1 版本介面 — Full Block

**伺服器 `GET /api/version`**，掛在 guard 之後，唯讀。

```
VersionInfo = { commit: string; merged_at: string; url: string } | { commit: null }
```

| 欄位 | 從哪來 |
|---|---|
| `commit` | 服務啟動時讀一次：環境變數 `CONSOLE_COMMIT`，沒有就取 `process.cwd()` 實際路徑（`realpath`，經過 `current` 符號連結）的最後一段，符合 40 位十六進位才算；都沒有是 `null`。這是 `specs/auto-update/` 的 `releases/<commit>/` 目錄名 |
| `merged_at` | 用 GitHub API 讀那個 commit 的 committer 時間，讀一次後存記憶體（commit 不變，值不變）。這不是狀態，只是快取 |
| `url` | `https://github.com/<repo>/commit/<commit>`，由 `opts.repo` 組 |

| 邊界 | 行為 |
|---|---|
| 讀不到 commit | 回 `{ commit: null }`，前端寫 `版本未知` |
| 讀得到 commit、GitHub 讀不到時間 | 回 `{ commit: null }`。沒有時間就沒有可顯示的版本，不顯示 commit 前幾碼當替身 |
| seed 模式 | 回寫死的一版（`seed/version.json`，由 `?seed-version=` 覆寫，見 6.7），不打 GitHub |
| 失敗後重試 | 下一次請求再試，不快取失敗 |

**前端 `useVersion(active: boolean, tick: unknown)`** 回 `{ loaded: VersionInfo | null; current: VersionInfo | null }`。

| 欄位 | 意思 |
|---|---|
| `loaded` | 這個分頁第一次讀到的那一版，之後不變 |
| `current` | 最近一次讀到的 |
| 新版本 | `loaded.commit !== null && current.commit !== null && loaded.commit !== current.commit` |

讀的節奏：跟首頁重讀同一個 `tick`（見 8 節），不另起計時器。

**`versionLabel(iso)`** 純函式，`MM-DD HH:mm`，用現有的 `formatClock` 同一套時區規則。

### 6.2 選單外框與身分 — Full Block

`RepoChip` 的開關改成單一的 `open` 狀態：

| 事件 | 結果 |
|---|---|
| 點圓鈕 | 切換 |
| Esc、點選單外 | 收起（現有的 `outside`、`esc` 保留） |
| 滑鼠移上去、聚焦 | 不開。移除 `onMouseEnter`、`onMouseLeave`、`onFocus`、`onBlur` 的開關邏輯 |
| `data === null` | 圓鈕停用，`open` 強制 `false`（現有行為） |

選單 `width: 360px`；repo 名稱與帳號單行 `text-overflow: ellipsis`，並用 `title` 與 Mantine `Tooltip` 給全文。

欄位來源：

| 畫面欄位 | 從哪來 |
|---|---|
| 縮寫圓圖 | `repoInitials(data.repo)`（既有） |
| repo 名稱 | `data.repo` 切出 `/` 後面（`Console.repo` 是 `owner/name`） |
| GitHub 帳號 | `data.repo` 切出 `/` 前面 |
| 外部連結 | `https://github.com/${data.repo}`，`target="_blank"`，`rel="noopener noreferrer"` |
| 憑證列 | `data.has_credential`（既有）；文字沿用 `NO_CREDENTIAL` 的 `gh auth login` 部分，拆成兩行 |
| 底部版本 | `VersionInfo`（6.1）；`versionLabel(merged_at)`；提示是 `commit` 前 7 碼；點了開 `url` |
| 新版本列 | `useVersion` 的 `current.merged_at` |
| 圓鈕的點 | 紅：`!data.has_credential`；藍：新版本。兩者同時只畫紅，`aria-label` 分別是 `沒有憑證`、`有新版本` |
| 重新整理 | `window.location.reload()`，沒有別的副作用 |

現有 `UpdatedAt` 與 `poll` 屬性不再用在選單（R4 第 9 條）。`TopBar` 的 `poll` 參數若沒有別處引用就移除。

選單不放會送出事件的按鈕，現有註解那一條仍成立：`重新整理` 只重載分頁，不送 GitHub 事件。

### 6.3 選單用量區 — Full Block

`usageMenuModel(usage, stale)` 純函式，輸入 `UsageResponse`（既有，`src/shared/model.ts`），輸出六行的資料。

| 畫面欄位 | 從哪來 |
|---|---|
| 狀態 `執行中`／`閒置`／`冷卻中 N 分` | `statusLine({ cooldown, workers, waitingCount })`（既有，`usage/statusLine.ts`）。選單沒有任務清單，`waitingCount` 傳 `null`，要確認那條規則在 `null` 時不會把閒置判成別的；若會，改 `statusLine` 讓 `null` 等同 0，並列進這一塊的測試 |
| 工人 `2 / 4` | `usage.workers`（既有）：正在跑的數量與 `dispatch.parallel`；`parallel` 不是正整數時只寫數量、不畫條 |
| REST、GraphQL | `usage.quota`（既有）：已使用 = 上限 − 剩餘，`limit`、`reset_at`；GraphQL 另有「截至」時間與過舊旗標。已使用與上限用完整數字算條與色，顯示用縮寫 |
| CPU、記憶體 | `usage.machine`（既有）；各自的 `ok` |
| Claude 今日 | `usage.claude`（既有）：金額與 token 數。**要確認 token 數在 `claude` 型別裡有沒有。沒有的話這一塊新增欄位，並把 `src/server/routes/usage.ts`、`src/shared/model.ts` 列進這一塊的檔案**，見 11 節 |

數字縮寫 `abbrev(n)` 純函式：`<1000` 原數，`K` 一位小數（`0.4K`、`5K`），`M`、`G` 同理，去掉尾端 `.0`。

變色與提示：

| 條件 | 結果 |
|---|---|
| REST／GraphQL 已使用 > 4500 | 黃 |
| 已使用 ≥ 上限 | 紅 |
| GraphQL 過舊 | 警告色 |
| 該塊 `ok === false` | 那一行寫 `讀取失敗` |
| 整份失敗（`stale`） | 標題旁換 `讀取失敗`，數字保留 |
| 從沒讀到過 | `讀取中` 或 `讀取失敗`，不畫條 |

**讀取節奏**：`useUsage(open)`，`open` 為 `true` 時立刻讀一次，之後 `setInterval` 10 秒；`open` 變 `false` 時 `abort` 並清掉計時器。不再接 `tick`。每一頁一樣（R5 第 5 條），因為持有者在 `App.tsx`，與路由無關。

### 6.4 用量頁移除即時區 — Summary Only

`UsagePage` 不再收 `state`；畫 `沒有內容。即時用量在右上角的選單` 一行與 `WhereSection`（第三區，既有）。`App.tsx` 移除 `usageActive`、`useUsage` 的舊呼叫。五張卡若沒有別處引用就刪，連同它們的測試；`statusLine`、`machine-level` 留給選單用。

### 6.5 手機版更多 — Summary Only

`MobileMore` 加兩列：版本（同一個 `VersionInfo`）、有新版本才出現的 `新版本` 與 `重新整理`。每列至少 44px，沿用 `.m-more-item`。不放用量。

### 6.6 設計規範

選單內的數字、版本、時間戳用等寬數字與 Code 樣式；顏色之外一律有文字；截斷給提示。依 `.factory/contract.json` 的 `design.system`。

### 6.7 預覽情境 — 登記

預覽是 seed 模式，沒有真的新版本。登記兩個情境到 `.factory/contract.json` 的 `preview.scenarios`，由 Boundary 1 的任務負責：

| name | how | from |
|---|---|---|
| 版本讀不到 | seed 模式，網址加 `?seed-version=none` | `specs/avatar-menu/` |
| 有新版本 | seed 模式，網址加 `?seed-version=newer`：第一次回舊版，之後回新版 | `specs/avatar-menu/` |

## 7. Data Models

只新增 `VersionInfo`（6.1）。控制台不存狀態：`loaded` 只活在分頁記憶體。

## 8. System Flows

| 流程 | 說明 |
|---|---|
| 載入分頁 | `useVersion` 讀一次，存成 `loaded` |
| 發現新版本 | 與首頁重讀同一個 `tick`（約每 10 秒，`poll.intervalMs`）讀 `/api/version`；`commit` 不同就亮藍點 |
| 開選單 | 立刻讀 `/api/usage`，之後每 10 秒 |
| 收選單 | 取消還沒回來的讀取，停計時器 |

**成本（4.6）：**

| 被叫的東西 | 多久一次 | 一次做多少 |
|---|---|---|
| `/api/version` | 與重讀同節奏，約 10 秒（只在有重讀的頁；其他頁與手機版只在載入時讀一次） | 讀記憶體快取；第一次才打一次 GitHub |
| `/api/usage`（選單） | 選單開著每 10 秒，收起 0 | 與現在用量頁每一輪的那一次相同 |

比現在少：用量頁以前每輪都讀，現在只在選單開著時讀。

沒有重讀的頁（手機版、首頁以外的靜態頁）看不到新版本提示，只在載入時比對一次。這個限制寫進 11 節。

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| 單元 | `abbrev`、`versionLabel`、`usageMenuModel`（黃、紅、過舊、`ok:false`、`parallel` 非正整數、從沒讀到） |
| 路由 | `/api/version`：有 commit、沒有 commit、GitHub 讀不到、seed 模式；不快取失敗 |
| 元件 | `RepoChip`：點了才開、移上去不開、Esc 與點外面收起、停用、藍點與紅點同時只畫紅、外部連結屬性、新版本列、重新整理呼叫 `reload`、版本點了開 commit 頁 |
| 請求預算 | 選單收起 60 秒讀 0 次 `/api/usage`；開著 60 秒不超過 7 次；收起時 abort。`/api/version` 在 60 秒內不超過 7 次。跑在 `commands.test` |
| 用量頁 | 不再打 `/api/usage`；空狀態那一行在 |
| 手機版 | `MobileMore` 有版本與新版本一列，沒有用量 |
| 舊測試 | 移除或改寫 `usage.test.tsx`、`machine-card.test.tsx` 等已搬走的元件測試；`RepoChip.test.tsx`、`App.poll.test.tsx` 裡寫「移上去彈出」的案例改成點了才開 |

## 10. Integration & Migration Notes

順序：1 → 2 → 3 → 4，5 接在 1 後。第 3 塊合併之後，用量同時在用量頁與選單（兩份讀取）一小段時間，第 4 塊合併才收斂；這段時間沒有壞，只是讀兩次。

## 11. Open Questions / Risks

| # | 事 | 怎麼處理 |
|---|---|---|
| 1 | `UsageResponse.claude` 有沒有 token 數 | 實作站第 3 塊先查；沒有就新增欄位，改 `usage.ts` 與 `model.ts`，同一塊 |
| 2 | 生產目錄不是 `releases/<commit>` 時（開發機直接 `npm start`）`commit` 讀不到 | 回 `{ commit: null }`，顯示 `版本未知`。可設 `CONSOLE_COMMIT` 補 |
| 3 | `merged_at` 要打 GitHub 一次，沒有憑證時打不了 | 回 `{ commit: null }`，同上 |
| 4 | 沒有重讀的頁看不到新版本藍點 | 接受。廠主在那些頁多半剛載入 |
| 5 | 藍點的偵測靠「與載入時不同」，伺服器重啟回舊版也會亮 | 接受，重新整理即可 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1 全 | 6.2 |
| R2 1–6 | 6.1、6.2 |
| R3 1–8 | 6.1（新版本判斷）、6.2（列、藍點、重新整理） |
| R4 1–14 | 6.3 |
| R4 15 | 6.3（持有者在 `App.tsx`）、6.4 |
| R5 全 | 6.3 讀取節奏、9 請求預算 |
| R6 1–2 | 6.2 |
| R6 3–5 | 6.5 |
| R7 1–2 | 6.2、6.5（用字）；9 元件測試 |
| R8 1–3 | 6.4 |

塊對條：6.1 → R2、R3；6.6、6.7 → 支援 R3 的證據，沒有獨立驗收條件，屬預覽登記（4.5）。
