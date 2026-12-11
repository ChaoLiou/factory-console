# 設計文件 — topbar-button-order

## 1. Overview

兩件事：把桌面頂端右側四個元件的順序改成鈴鐺、動作、設定按鈕、avatar；avatar（`RepoChip`）在沒有資料時改成一顆全灰、沒有字、不能點的圓。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 改 `TopBar.tsx` 的 `.top-right` 內的順序 | 改設定按鈕的外觀與內容（Requirement 1 第 2 條） |
| 沒資料時 `RepoChip` 變停用的灰圓 | 改有資料時的縮寫規則、浮層內容 |
| 更新現有測試對舊行為的斷言 | 動手機版頂端（`MobileShell.tsx` 只用 `NO_DATA` 常數，不變） |
| | 動 `specs/console-navbar/` 與 #746 的置中、加高 |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| 順序 | `TopBar.tsx` 右側四個元件重排，連同註解與順序的測試 |
| 灰圓 | `RepoChip.tsx` 沒資料時的樣子與互動，連同樣式與測試 |

兩塊互不依賴，各自合併後 CI 都是綠的：順序塊不碰 `RepoChip`，灰圓塊不碰 `TopBar.tsx` 的順序。

## 4. Architecture

不新增檔案、不新增資料來源。順序由 `TopBar.tsx` 的 JSX 順序決定。`.top-right` 是 flex 排列，不靠 CSS `order`。灰圓是 `RepoChip` 內部依 `data === null` 分支，不經過 `TopBar` 傳新 prop。

```mermaid
flowchart LR
  A[TopBar .top-right] --> B[Bell]
  A --> C[ActionMenu]
  A --> D[SettingsMenu]
  A --> E[RepoChip]
  E -->|data 為 null| F[灰圓 停用]
  E -->|有資料| G[縮寫 可點 浮層]
```

| 節點 | 意思 |
|---|---|
| TopBar .top-right | 右側容器，由左到右就是 JSX 順序 |
| RepoChip 兩個出口 | 沒資料走灰圓，有資料照舊 |

## 5. File Structure Plan

| 檔案 | 改什麼 |
|---|---|
| `src/web/nav/TopBar.tsx` | `.top-right` 內順序改成 Bell、ActionMenu、SettingsMenu、RepoChip；更新頂端說明註解 |
| `src/web/nav/TopBar.test.tsx` | 順序的斷言改成新順序 |
| `src/web/nav/RepoChip.tsx` | `data === null` 時畫停用灰圓，不掛開關事件、不畫浮層 |
| `src/web/nav/RepoChip.test.tsx` | 沒資料的斷言改成新行為 |
| `src/web/Shell.test.tsx` | 只有它斷言到沒資料的 avatar 時才改 |
| 樣式檔（`.repo-chip-button` 所在處） | 加停用灰圓的樣式 |

`NO_DATA` 仍由 `RepoChip.tsx` 匯出，`MobileShell.tsx` 在用。`contract.json` 不改，沒有新增預覽情境：預覽本來就有「資料還沒到」與「讀不到」的狀態可造。

## 6. Components & Interfaces

### 6.1 順序（Summary Only）

`TopBar` 的 `.top-right` 照 JSX 順序放 `data-top="bell"`、`"action"`、`"settings"`、`"repo-slot"`。其他 `data-top` 標記不變，現有測試靠它們找元件。換行行為不動（Requirement 1 第 4 條）。

### 6.2 灰圓（Full Block）

介面不變：`RepoChip({ info, route, poll })`。`data` 沿用現在的判斷：`info === null` 或 `info.repo === ""`，兩種都走灰圓，所以「載入中」與「讀不到」是同一條路。

沒資料時：

| 項目 | 規格 | 對到 |
|---|---|---|
| 外觀 | 同一個 `round-btn` 大小，灰色底，不渲染 `repo-chip-name` 的字，不渲染紅點 | Req 2 第 1、2、4 條 |
| 互動 | 按鈕 `disabled`。不綁 `onClick`、`onMouseEnter`、`onFocus`；因為 disabled 不進 tab 順序，鍵盤聚焦也不會開 | Req 2 第 3 條 |
| 浮層 | 不渲染 `repo-popover`，`open` 恆為 false | Req 2 第 3 條 |
| 無障礙 | 用 `disabled` 屬性讓螢幕閱讀器讀成停用。不再用「還沒有資料」當 `aria-label`，也不設 `aria-expanded`、`aria-controls`（沒有浮層可指） | Req 2 第 6 條 |
| 資料讀到 | 走現有路徑：縮寫、紅點、浮層、`aria-label` 都照舊 | Req 2 第 5 條 |

邊界條件：

| 情境 | 結果 |
|---|---|
| 浮層已點開時，資料變成 null（輪詢失敗後回到沒資料） | 灰圓不渲染浮層，`open` 被忽略；內部 `Opening` 狀態重設為 `CLOSED`，之後資料回來不會自己彈開 |
| 資料從 null 變成有值 | 灰圓換成一般按鈕，初始是收起的 |
| 灰圓上的 `outside` 與 Esc 監聽 | `open` 恆為 false，不掛 |

畫面上每個欄位從哪來（4.4）：

| 欄位 | 來源 |
|---|---|
| 縮寫文字 | `repoInitials(info.repo)`（既有，`repoInitials.ts`） |
| 紅點 | `Console.has_credential`（既有，`shared/model.ts`） |
| 灰圓 | 不讀任何資料，只看 `info` 是不是 null 或空 repo |

樣式：停用灰圓用 `:disabled` 或 `.repo-chip-button[disabled]` 選擇器，色用設計規範（`.factory/contract.json` 的 `design.system`）的既有灰階 token，不另設尺寸，`cursor: default`。現有測試 `RepoChip.test.tsx` 的「樣式規則」那組要求 `.repo-chip-button` 不寫 `width`/`height`，新規則同樣遵守。

## 7. Data Models

沒有改動。

## 8. System Flows

`info` 由輪詢給。灰圓只是渲染分支，不新增輪詢、計時器或請求，沒有新的反覆成本。

## 9. Testing Strategy

| 測試 | 驗什麼 |
|---|---|
| `TopBar.test.tsx` | `.top-right` 內 `data-top` 的順序是 bell、action、settings、repo-slot；讀取中（`info === null`）同一個順序 |
| `RepoChip.test.tsx` | `info === null` 與 `repo === ""`：按鈕 `disabled`、沒有文字、沒有紅點；mouseenter、focus、click 後 DOM 沒有 `repo-popover`；有資料時舊測試全過 |
| `RepoChip.test.tsx` | 浮層點開後 `info` 變 null，浮層消失，之後資料回來不自動彈開 |
| `Shell.test.tsx` | 完整載入後仍是 `SE`、紅點、點開的流程 |

沒有請求預算測試：這次沒有新增輪詢、計時器或路由。

## 10. Integration & Migration Notes

兩塊互不依賴，可任意順序合併。#746 也改 `TopBar.tsx` 與 `.top-bar`，這一筆的改動只在 `.top-right` 內的 JSX 順序，衝突面小，後合併的那一筆解。`specs/console-navbar/` 的 Requirement 1 第 2 條文字與這一筆不同，不在這裡改。

## 11. Open Questions / Risks

| 項 | 說明 |
|---|---|
| `console-navbar` 規格與實作順序分歧 | 已在 requirements 寫明，要不要另開一筆對齊由廠主決定 |
| 灰圓的灰階 token 名 | 實作站讀設計規範選既有的那一個；沒有合適的就在工廠回饋寫 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| Req 1 第 1 條 | 6.1 順序 |
| Req 1 第 2 條 | 6.1 順序（不改 `SettingsMenu`） |
| Req 1 第 3 條 | 6.1 順序（`TopBar` 每頁共用，讀取中同順序） |
| Req 1 第 4 條 | 6.1 順序（不動換行） |
| Req 2 第 1 條 | 6.2 灰圓 外觀 |
| Req 2 第 2 條 | 6.2 灰圓（`data === null` 同一條路） |
| Req 2 第 3 條 | 6.2 灰圓 互動、浮層 |
| Req 2 第 4 條 | 6.2 灰圓 外觀 |
| Req 2 第 5 條 | 6.2 灰圓 資料讀到 |
| Req 2 第 6 條 | 6.2 灰圓 無障礙 |
