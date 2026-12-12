# 設計文件 — showcase-snapshot

## 1. Overview

本機定時讀生產控制台的唯讀 API，過濾、掃機密，存成快照 JSON，force-push 到公開 repo `factory-console-showcase` 的單一 commit 分支，由 GitHub Pages 供應。展示版是同一份前端，加建置旗標 `VITE_SHOWCASE=1`：資料改讀快照、動作全部不渲染、頂端列標快照時間。生產建置不帶旗標，行為不變。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 快照產生器、過濾、機密掃描、發布 | tunnel、任何讓外網連進來的方式 |
| 展示版前端旗標 | 展示版的任何寫入、即時更新 |
| 只限一個 repo 的權杖 | 證據檔、登入、改 `SPEC.md`（#1020） |

## 3. Boundary Commitments

| # | Boundary | 做什麼 | 依賴 |
|---|---|---|---|
| 1 | 快照核心 | 白名單、讀取、過濾、機密掃描、寫出分段 JSON | 無 |
| 2 | 發布與排程 | 單一 commit force-push、頻率上限、systemd timer、權杖放置 | 1、3（推出去的 commit 要放 3 建出的 `dist/showcase`） |
| 3 | 展示版前端 | 建置旗標、fetch 換成讀快照、拿掉動作控制項、快照時間、「展示版不提供」 | 1（快照格式） |

第 3 塊只依賴第 1 塊的快照格式（第 7 節），不依賴第 2 塊。

## 4. Architecture

```mermaid
flowchart LR
  A[systemd timer 每15分] --> B[快照產生器]
  B -->|GET 127.0.0.1| C[生產控制台]
  B --> D[過濾]
  D --> E[機密掃描]
  E -->|乾淨且有變| F[發布]
  F -->|force-push| G[showcase repo]
  G --> H[GitHub Pages]
  I[外人瀏覽器] --> H
```

| 元件 | 說明 |
|---|---|
| 快照產生器 | Node 腳本，獨立程序，不在 server 內，不開任何埠 |
| 生產控制台 | 不改。仍只綁 `127.0.0.1` |
| 展示版 | 純靜態檔，沒有 server、沒有憑證 |

## 5. File Structure Plan

| 檔案 | 動作 | 塊 |
|---|---|---|
| `scripts/showcase/allowlist.mjs` | 新增：白名單與過濾規則表（第 6.1 節） | 1 |
| `scripts/showcase/snapshot.mjs` | 新增：讀、過濾、寫出 | 1 |
| `scripts/showcase/filter.mjs` | 新增：改寫與欄位移除 | 1 |
| `scripts/showcase/scan.mjs` | 新增：呼叫 `scanDir` 對快照目錄 | 1 |
| `scripts/check-secrets.mjs` | 不改。被 `scan.mjs` import | 1 |
| `scripts/showcase/publish.mjs` | 新增：單一 commit、force-push、頻率上限 | 2 |
| `scripts/showcase/run.mjs` | 新增：一輪的入口，串起 1、2，寫本機日誌 | 2 |
| `deploy/factory-console-showcase.service` | 新增 | 2 |
| `deploy/factory-console-showcase.timer` | 新增 | 2 |
| `deploy/README.md` | 改：加權杖放置與安裝說明 | 2 |
| `vite.config.ts` | 改：`VITE_SHOWCASE` 時輸出到 `dist/showcase`，`base` 設為 repo 子路徑 | 3 |
| `src/web/showcase/shim.ts` | 新增：取代 `fetch`，只回快照 | 3 |
| `src/web/showcase/flag.ts` | 新增：`SHOWCASE` 常數 | 3 |
| `src/web/showcase/SnapshotTime.tsx` | 新增：頂端列的快照時間 | 3 |
| `src/web/showcase/Removed.tsx` | 新增：「展示版不提供」 | 3 |
| `src/web/main.tsx` | 改：旗標時先裝 shim | 3 |
| `src/web/App.tsx` | 改：頂端列放 `SnapshotTime`，旗標時不起輪詢計時器 | 3 |
| `src/web/actions/*.tsx`、`src/web/decide/Reviewed.tsx`、`src/web/dispatch/DispatchButton.tsx`、`src/web/detail/CacheNote.tsx`、`src/web/specs/ApprovalBar.tsx`、`src/web/specs/SpecEditor.tsx`、`src/web/settings/GateCard.tsx`、`src/web/mobile/MobileAnswer.tsx` | 改：旗標時不渲染 | 3 |
| `package.json` | 改：加 `build:showcase`、`showcase:run` | 2、3 |

### 跟別的規格重疊

實作前由 `push-spec.sh` 比對；有重疊的編號寫在這裡。

## 6. Components & Interfaces

### 6.1 快照核心（Full Block）

**讀取。** 只用 `GET`，只連 `http://127.0.0.1:4870`。啟動時檢查目標主機是 `127.0.0.1`，不是就中止（Req 1.1）。帶 `If-None-Match`，收到 304 沿用上次的檔（Req 1.6）。快照產生器不呼叫任何 GitHub API，它讀的是本機控制台已有的快取，所以 GitHub 額度用量為零（Req 1.7）。

**白名單與過濾規則表**（Req 2.1、2.8）。預設放行；只列被拿掉或改寫的。

| API | 處理 | 理由 |
|---|---|---|
| `/api/console`、`/api/load`、`/api/poll`、`/api/tasks`、`/api/tasks/:n` | 放。內文欄位掃機密樣式 | 展示版的主體 |
| `/api/relations`、`/api/glossary`、`/api/block-help` | 放 | 公開資訊 |
| `/api/specs`、`/api/specs/:feature` | 放。規格全文掃機密樣式 | 規格是公開規則的產物 |
| `/api/dispatch`（GET） | 放。派工狀態 | 廠主要放（Req 2.7） |
| `/api/tasks/:n/containers` | 放。log 逐行掃；容器 id 本來就不在回應裡 | container 狀態要放；log 可能帶路徑 |
| `/api/usage`、`/api/usage/*`、`/api/quota`、`/api/standing/runs`、`/api/version`、`/api/notifications`、`/api/load` | 放 | token 用量要放（Req 2.7） |
| `/api/settings` | **不收** | 帶工廠設定與 `factory.json` sha，廠主明講不收（Req 2.2） |
| `/api/pulls/:n/evidence/*`、`/api/pulls/:n/diff` | **不收** | 證據檔大且可能帶使用者畫面；diff 可能帶未合併的內容（Req 2.3） |
| `/api/health` | 不收 | 沒有展示價值 |
| 全部 `POST` | **不呼叫** | Req 1.3 |

| 欄位或內容 | 處理 | 理由 |
|---|---|---|
| 本機絕對路徑（家目錄、工廠目錄、worktree 路徑） | 改寫成 `<home>`、`<factory>`、`<worktree>` | 路徑對看的人有意義，帳號名不必出去（Req 2.4） |
| 本機帳號名稱 | 改寫成 `<user>` | 同上 |
| 工人 log、動作紀錄的指令與輸出 | 逐欄位掃機密樣式；命中就只移除那個欄位，值換成 `{"removed":"展示版不提供"}` | Req 2.5、2.6 |
| 內網位址、`127.0.0.1:<port>` | 改寫成 `<local>` | 展示版不含本機位址（Req 5.4） |

機密樣式：與 `check-secrets.mjs` 的 `PATTERN` 同一組，再加 `Authorization:` 標頭、`Bearer ` 後接長字串、`-----BEGIN .* PRIVATE KEY-----`。第二組只用在欄位級掃描；整份掃描（第 6.2 塊的第 3 項）只用 `check-secrets.mjs` 那一組，兩者不混（Req 3.1 要求同一套）。

**輸出格式**（第 3 塊讀它，見第 7 節）：

| 檔 | 內容 |
|---|---|
| `manifest.json` | `generated_at`（快照時間，ISO 8601）、`files`（路徑對應檔名與 sha256）、`removed`（被移除的欄位路徑清單）、`version` |
| `api/<編碼後的路徑>.json` | 一支 API 一個檔。`/api/tasks/:n` 與 `/api/specs/:feature` 各自分檔 |

分段：任務詳情、規格各自一檔，首頁只讀 `load`、`poll`、`tasks`，其餘按需讀（Req 5.8）。

**錯誤處理。** 任何一支讀取失敗（網路、非 2xx 且非 304、不是 JSON）：中止這一輪，不寫輸出目錄、不呼叫發布（Req 1.5）。

**內容沒變。** 比對新 `manifest.files` 的 sha256 與上次推出去的那份（存在本機狀態檔 `~/.local/state/factory-console-showcase/last.json`）；`generated_at` 不參與比對（Req 1.4）。

### 6.2 發布與排程（Full Block）

**推送。** 在暫存目錄 `git init`，只放快照與靜態前端，單一 commit，`git push --force` 到 `factory-console-showcase` 的 `gh-pages` 分支（Req 4.1、4.2）。不留歷史。

**機密掃描（Req 3）。** 過濾完成、寫進輸出目錄後，對整個輸出目錄呼叫 `scanDir`。命中：不發布；本機日誌只寫「機密掃描命中，前綴 <前 4 字>，檔 <路徑>」，不寫命中的內容；上次的狀態檔不動（Req 3.2、3.3、3.4）。

**權杖（Req 4.3、4.4）。** fine-grained 權杖，只授權 `factory-console-showcase`，只有 Contents 寫入。放在 `~/.config/factory-console-showcase/token`，權限 `600`，由 systemd 的 `LoadCredential=` 交給服務。不進 `factory-console` repo，不進 `.factory/`，不在工人的執行層可讀的路徑。推送用 `GIT_ASKPASS` 腳本讀憑證檔，不把權杖放進命令列或 remote URL。

**推送頻率（Req 4.6、4.7）。** 每 15 分鐘一輪，最多每小時 4 次。另加本機上限：狀態檔記最近一小時的推送時間，已達 8 次就跳過這一輪。「每小時 10 次」這個數字來自 requirements，**這一輪沒有對照到 GitHub 官方文件**，見第 11 節。

**推送失敗（Req 4.5）。** 本機日誌寫錯誤種類（`auth`、`network`、`rejected`、`other`），不更新狀態檔，下一輪自然重試。

**排程。** `deploy/factory-console-showcase.timer` 的 `OnCalendar=*:0/15`，`Persistent=false`；`.service` 是 `Type=oneshot`，跑 `node scripts/showcase/run.mjs`。跟 `factory-console-update` 同一個 systemd user 體系（requirements 的建議 1）。

### 6.3 展示版前端（Full Block）

**旗標。** `VITE_SHOWCASE=1` 建置時 `SHOWCASE` 為 `true`，且由 Vite 在建置時內聯，Rollup 把 `if (SHOWCASE)` 之外的動作程式碼樹搖掉。不帶旗標時 `SHOWCASE` 為 `false`，行為與現在一致（Req 5.7）。

**資料。** `shim.ts` 取代 `window.fetch`，在 `main.tsx` 渲染前安裝：

| 請求 | 回什麼 |
|---|---|
| `GET /api/...` | 依 `manifest.files` 找對應檔，回 200 與內容 |
| `GET` 找不到對應檔 | 回 404 與 `{"removed":"展示版不提供"}` |
| 任何非 `GET` | 丟錯，不發出任何網路請求 |
| 非 `/api/` 的請求 | 原樣放行（載入靜態資產） |

這樣散在 `src/web/` 各處的 `fetch("/api/...")` 不用逐一改（Req 5.1）。

**動作。** 第 5 節列的元件在 `SHOWCASE` 為真時回傳 `null`。控制項包含核准、退回、貼標籤、派工、重新整理、開任務、合併、審查按鈕（Req 5.2）。

**每個畫面欄位從哪來**（4.4）：

| 畫面欄位 | 來源 |
|---|---|
| 快照時間 | 新增：`manifest.json` 的 `generated_at`，由 `shim.ts` 暴露 `getSnapshotTime()` |
| 產線地圖、站的抽屜、任務頁 | 既有型別 `Task`、`Line`、`StationView`，來自 `/api/load`、`/api/tasks/:n` 的快照 |
| 動作紀錄頁 | 既有 `StationView.動作紀錄`，來自 `/api/tasks/:n` 的快照 |
| 被移除的欄位 | 新增：`{"removed": ...}` 形狀，`Removed.tsx` 顯示「展示版不提供」 |

**快照時間**：頂端列，每一個畫面都看得到（requirements 已定的事 2）。

**不含憑證與本機位址**（Req 5.4）。建置後對 `dist/showcase` 跑 `check-secrets.mjs`，並另掃 `127.0.0.1`、`localhost`、`/home/`。

**輪詢。** 旗標時 `usePoll`、`useBellFeed`、`useGateWatch` 不起計時器。快照 15 分鐘才變，輪詢是浪費；改為頁面載入時讀一次。

### 深度表

| 塊 | 深度 |
|---|---|
| 1 快照核心 | Full Block（碰資料、過濾決定外洩範圍） |
| 2 發布與排程 | Full Block（碰憑證、碰對外推送） |
| 3 展示版前端 | Full Block（動作控制項漏拿一個就是漏洞） |
| 其餘子項 | Summary Only |

## 7. Data Models

快照格式就是第 6.1 節的輸出格式。快照內容是各支既有 API 回應的過濾版，型別沿用 `src/shared/model.ts`，不新增。唯一新增的形狀：

| 形狀 | 欄位 |
|---|---|
| `Manifest` | `version`（整數，從 1 起）、`generated_at`、`files`（路徑 → `{file, sha256}`）、`removed`（字串清單） |
| `Removed` | `{"removed": "展示版不提供"}`，取代被拿掉的欄位值 |

## 8. System Flows

一輪的順序：讀鎖 → 讀 API（帶 ETag）→ 過濾 → 寫輸出目錄 → 機密掃描 → 比對上次 → 頻率檢查 → 發布 → 更新狀態檔。任何一步失敗就停在那一步，狀態檔不動。

| 被反覆叫的東西 | 多久一次 | 一次做多少事 |
|---|---|---|
| 快照產生器 | 每 15 分鐘 | 對本機控制台打約 `N + 30` 個 GET（`N` 是任務數，每筆任務一個詳情；其餘是固定幾十支）。多半是 304，讀的是控制台的快取，不碰 GitHub |
| 展示版前端 | 頁面載入時一次，不輪詢 | 首頁讀 3 個檔；詳情頁按需讀 1 個檔 |

**單一鎖。** 一輪開始時建鎖檔，上一輪還沒結束就跳過這一輪，避免兩輪同時推。

## 9. Testing Strategy

| 測什麼 | 怎麼測 |
|---|---|
| 只對 `127.0.0.1` 發 `GET` | 假的 `fetch`，斷言每次呼叫的 host 與 method |
| 讀取失敗就不發布 | 一支回 500，斷言 `publish` 沒被呼叫 |
| 內容沒變不推 | 兩輪相同輸入，斷言只推一次 |
| 過濾規則表 | 用 `seed/` 當輸入，路徑與帳號被改寫，`/api/settings` 不在輸出裡 |
| 機密掃描 | 在某欄位塞 `ghp_` 開頭字串，欄位級掃描移除該欄位；整份掃描命中時不推，日誌不含該字串 |
| 推送頻率 | 假時鐘，一小時內第 9 次被跳過 |
| 請求預算 | 數一輪打了幾次請求，超過 `N + 40` 就紅 |
| 展示版前端 | 以 `VITE_SHOWCASE=1` 渲染各動作元件，斷言為空；`shim` 對非 `GET` 丟錯 |
| 不影響生產建置 | 不帶旗標的建置輸出不含 `shim`，既有測試全過 |
| 展示版建置不含憑證與本機位址 | 對 `dist/showcase` 跑 `check-secrets` 與位址掃描 |
| 分段與大小 | 以 `seed/` 規模建置，首頁讀的檔小於一個固定上限 |

## 10. Integration & Migration Notes

上線順序：1 快照核心 → 3 展示版前端（用第 1 塊的輸出格式）→ 2 發布與排程（要放第 3 塊的建置產物，所以等 3）。第 2 塊最後上，之前不會有任何東西被推出去。

**廠主要先做的事（不在 code 裡）：** 建公開 repo `factory-console-showcase`、開 Pages（從 `gh-pages` 分支）、建 fine-grained 權杖放到第 6.2 節的路徑。這些是帳號操作，實作站做不到，寫成「要有人補」。

`SPEC.md` 的「不對外網路」改動在 #1020，不在這一筆。

## 11. Open Questions / Risks

| 項目 | 狀態 |
|---|---|
| **Requirement 4.7 沒有做到**：這一輪抓不到 GitHub 官方文件（WebFetch 被拒），所以「每小時 10 次」「站台大小」「頻寬」都**沒有對照過**。第 6.2 節的上限（每小時 8 次）沿用 requirements 的數字。要有人讀 Pages 的 limits 文件確認再核准 | 要廠主處理，`spec.json` 設 `hold` |
| 欄位級機密掃描是樣式比對，掃不到自訂格式的機密 | 風險。整份掃描是第二道網，但同樣只認 GitHub 憑證前綴。廠主要擴大樣式就改規則表 |
| 快照 2.6 MB gzip 對首頁夠不夠快 | 第 9 節測首頁讀的量；不夠就拆更細 |
| 公開之後推出去的東西可能被快取或抓走 | 難撤銷，這是這一筆的格（難撤銷 × 大範圍）；force-push 單一 commit 只能讓新內容換掉舊的，不能收回已被抓走的 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1 只對 `127.0.0.1` | 6.1 讀取 |
| 1.2 每 15 分鐘讀白名單 | 6.1 規則表、6.2 排程 |
| 1.3 只用 GET | 6.1 讀取 |
| 1.4 沒變不推 | 6.1 內容沒變 |
| 1.5 讀失敗不推 | 6.1 錯誤處理 |
| 1.6 ETag | 6.1 讀取 |
| 1.7 不增加 GitHub 額度 | 6.1 讀取 |
| 2.1 預設放行 | 6.1 規則表 |
| 2.2 不收 settings | 6.1 規則表 |
| 2.3 不收證據檔 | 6.1 規則表 |
| 2.4 路徑與帳號改寫 | 6.1 欄位表 |
| 2.5 log 與指令先掃 | 6.1 欄位表 |
| 2.6 掃不乾淨只拿掉欄位並標明 | 6.1 欄位表、第 7 節 `Removed` |
| 2.7 放派工、token、container | 6.1 規則表 |
| 2.8 每項寫理由 | 6.1 兩張表 |
| 3.1 同一套掃描 | 6.2 機密掃描 |
| 3.2 命中不推並留種類 | 6.2 機密掃描 |
| 3.3 不寫內容進日誌 | 6.2 機密掃描 |
| 3.4 保留上次 | 6.2 機密掃描 |
| 4.1 只往一個 repo | 6.2 推送 |
| 4.2 單一 commit force-push | 6.2 推送 |
| 4.3 限一個 repo 的權杖 | 6.2 權杖 |
| 4.4 權杖不進 repo 與工人層 | 6.2 權杖 |
| 4.5 失敗留種類、下輪重試 | 6.2 推送失敗 |
| 4.6 壓在上限內 | 6.2 推送頻率 |
| 4.7 對照官方文件 | **未完成**，見第 11 節 |
| 5.1 讀快照不連 API | 6.3 資料 |
| 5.2 拿掉動作 | 6.3 動作 |
| 5.3 標快照時間 | 6.3 快照時間 |
| 5.4 不含憑證與位址 | 6.3 不含憑證與本機位址 |
| 5.5 可瀏覽四個畫面 | 6.3 每個畫面欄位從哪來 |
| 5.6 被移除顯示「展示版不提供」 | 6.3 資料、`Removed.tsx` |
| 5.7 不影響生產 | 6.3 旗標 |
| 5.8 分段讀取 | 6.1 輸出格式、6.3 輪詢 |

塊對驗收條件：第 1 塊對 1、2、3；第 2 塊對 3、4；第 3 塊對 5。每一塊都有對到。
