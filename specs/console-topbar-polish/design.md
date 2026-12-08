# 設計文件 — console-topbar-polish

來源任務：#305。需求見 `requirements.md`（已核准）。畫面見 `ui/topbar.html`。

## 1. Overview

只改前端的樣式與元件組合，資料與 server 不動。

| 要改 | 怎麼改 |
|---|---|
| 頂端 | `TopBar` 換成一條固定高度的 nav bar，樣式沿用設計稿的橘色筆數標與藍色現在頁 |
| repo 與旁邊的資訊 | repo 收成一顆有最大寬度的元件；憑證標記與更新時間搬進它的浮層 |
| 亮暗切換 | `SegmentedControl` 換成自己畫的 icon 下拉選單 |
| 現況五格 | 一列五欄的格線，五格等寬等高 |

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 現況五格同大，窄了換行仍同大 | 手機版的導覽與頁面內容（只動 `MobileShell` 的頂端） |
| 頂端每頁同一條，repo 名再長也不溢出 | 導覽的格子與連結（`MainNav` 的 `items` 不動） |
| 浮層用 hover、聚焦、點一下開 | 新增型別、欄位、server 介面 |
| 亮暗下拉全 icon、鍵盤可用 | 「跑派工」「開新任務」的行為與面板 |
| | 現況裡的資料與算法 |

## 3. Boundary Commitments

| # | Boundary | 一句話 | 碰資料／授權 |
|---|---|---|---|
| 1 | 頂端外框 | `TopBar` 的版面與 nav bar 樣式；留好 repo 與亮暗的位置，裡面先放現在的東西 | 否 |
| 2 | repo 元件與浮層 | repo 名截斷、憑證與更新時間進浮層、無憑證的紅點 | 顯示憑證有無，不碰內容 |
| 3 | 亮暗下拉 | 自己畫的 icon 下拉，取代 `SegmentedControl` | 寫 `localStorage`（既有） |
| 4 | 現況同大 | `StatusRow` 五格等寬等高 | 否 |
| 5 | 手機頂端 | `MobileShell` 的頂端放上 `RepoChip` 與 `ThemeMenu` | 同第 2、3 塊，不新增 |

**依賴：** 第 2、3 塊要用第 1 塊留的位置，各自 `--blocked-by` 第 1 塊。第 4 塊獨立。第 5 塊用第 2、3 塊的元件（都已上線），不新增依賴；`--blocked-by` 為空。

**每一塊合併後 CI 仍綠：** 第 1 塊把現在的 repo 文字、憑證、更新時間、`ColorSwitch` 原樣放進新的位置，既有測試只需跟著結構調整。第 2、3 塊各自換掉它那一格。

## 4. Architecture

```mermaid
flowchart LR
  Shell --> TopBar
  TopBar --> MainNav
  TopBar --> RepoChip
  TopBar --> DispatchTrigger
  TopBar --> NewTaskButton
  TopBar --> ThemeMenu
  RepoChip --> RepoPopover
  RepoPopover --> UpdatedAt
  Home --> StatusRow
```

| 節點 | 說明 |
|---|---|
| `TopBar`、`MainNav`、`DispatchTrigger`、`UpdatedAt`、`StatusRow` | 既有，改樣式或搬位置 |
| `RepoChip`、`RepoPopover`、`ThemeMenu` | 新元件，都在 `src/web/nav/` |

不新增依賴。浮層與選單用 `@mantine/core` 已有的 `Popover` 與 `Menu`。icon 用內嵌 SVG，因為專案沒有 icon 套件。樣式寫進 `src/web/styles.css`，建置時產出靜態 CSS。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/web/nav/TopBar.tsx` | 改。重排為 nav bar；移除 `ColorSwitch`、`SCHEMES`；憑證與更新時間不再平常畫 | 1、2、3 |
| `src/web/nav/RepoChip.tsx` | 新增 | 2 |
| `src/web/nav/ThemeMenu.tsx` | 新增，含三個 icon 的 SVG | 3 |
| `src/web/nav/NavBar.tsx` | 改。只動 class 與筆數標的樣式 | 1 |
| `src/web/styles.css` | 改。`.top-bar`、`.main-nav*`、`.nav-count`、新元件的 class、`.map-stats-row`、`.stat-cell*` | 1、2、3、4 |
| `src/web/standing/StatusRow.tsx` | 改。每格加同一個 class；內容不動 | 4 |
| `src/web/nav/TopBar.test.tsx`、`NavBar.test.tsx`、`src/web/Shell.test.tsx`、`src/web/standing/standing.test.tsx` | 改，並新增 `RepoChip.test.tsx`、`ThemeMenu.test.tsx` | 各塊 |
| `src/web/mobile/MobileShell.tsx` | 改。頂端放 `RepoChip` 與 `ThemeMenu`；新增選填 props `info`、`route` | 5 |
| `src/web/App.tsx` | 改。三處 `MobileShell` 傳 `info`、`route` | 5 |
| `src/web/mobile/mobile.css` | 改。`.m-header` 的排列、repo 最大寬 150px、浮層貼齊視窗 | 5 |
| `src/web/mobile/mobile.test.tsx` | 改 | 5 |
| `src/web/nav/navModel.ts`、`src/web/colorScheme.ts`、`src/web/Providers.tsx` | **不動** | — |

`src/shared/`、`src/server/`、`seed/`、`.factory/contract.json` 都不動。

## 6. Components & Interfaces

### 6.1 TopBar — Summary Only（第 1 塊）

左到右：標題、`MainNav`、`RepoChip`，右邊靠 `margin-left: auto` 推開：跑派工、開新任務、`ThemeMenu`。一列、固定高度；窄了換行、不橫向捲動。現在這一頁用字重加底線，筆數標用橘色圓角底。面板（派工、開新任務）照舊在它下面展開，同一時間只開一個。

`TopBar` 的 props 不變：`info`、`route`、`tasks`、`poll`。

| 畫面上的東西 | 從哪來 |
|---|---|
| 標題 | 寫死的字，現況不變 |
| 導覽四格與現在這一頁 | `navModel(route, tasks).current`，`MainNav` |
| 「等你決定」筆數 | `navCount(waitingTasks(tasks).length)`；0 回 `null` 不畫，100 以上寫「99+」（`navCount` 已是這樣，不動） |
| 跑派工狀態 | `useDispatch()` 的 `run?.running` |
| 開新任務展開 | `TopBar` 內的 `open` 狀態 |

### 6.2 RepoChip — Full Block（第 2 塊）

碰憑證狀態與兩種更新時間的來源，有多種觸發方式，所以寫到介面。

```
RepoChip props
  info:   Console | null
  route:  Route
  poll?:  PollView          // 只有首頁給
```

| 畫面上的欄位 | 從哪來 |
|---|---|
| 元件上的 repo 名 | `info.repo`；`info === null` 寫「還沒有資料」 |
| 紅色圓點（沒憑證） | `info !== null && !info.has_credential`；`info === null` 時不畫圓點 |
| 浮層：repo 全名 | `info.repo` |
| 浮層：憑證狀態 | `info.has_credential` → `HAS_CREDENTIAL` 或 `NO_CREDENTIAL`（`Home.tsx` 已匯出）；`info === null` 寫「還沒有資料」 |
| 浮層：更新時間（首頁） | `poll` 給了而且 `route.page === "home"`：既有的 `UpdatedAt`，吃 `poll.lastOk`、`poll.intervalMs`、`poll.stale`，含讀不到時的 `staleText` |
| 浮層：更新時間（其他頁） | `info.now` 經 `formatClock`，寫「HH:MM 更新」；`info === null` 寫「還沒有資料」 |

行為：

| 項目 | 規則 |
|---|---|
| 最大寬度 | 220px，`text-overflow: ellipsis`，單行 |
| 開 | hover、鍵盤聚焦、點一下。三種都開同一個浮層 |
| 收 | Escape、點浮層外面、滑鼠移開且沒有聚焦也沒有被點開 |
| 點開之後 | 滑鼠移開不收，只有 Escape 或點外面才收（否則觸控與 hover 互相打架） |
| 元件本身 | 是一顆 `button`，`aria-expanded`、`aria-controls`；不是連結，不送任何事件 |
| 浮層 | 只顯示文字，不顯示憑證內容；不放任何會改 GitHub 狀態的按鈕 |
| 讀不到時 | `UpdatedAt` 的警告文字照樣在浮層裡出現；元件上的警示只有紅色圓點，不為了「讀不到」另加記號 |

邊界條件：`Console.repo` 是空字串時，視同沒資料，走 `info === null` 同一條路（見第 11 節）。

### 6.3 ThemeMenu — Full Block（第 3 塊）

碰 `localStorage`（偏好）與無障礙語意，所以寫到介面。

```
ThemeMenu
  無 props。用 useMantineColorScheme() 讀 colorScheme、呼叫 setColorScheme
  選項順序：light、dark、auto
  icon：light 太陽、dark 月亮、auto 螢幕
```

| 畫面上的欄位 | 從哪來 |
|---|---|
| 按鈕上的 icon | `useMantineColorScheme().colorScheme` 對應到三個 icon 之一 |
| 選項的 `aria-checked` | 同上，等於目前值的那一個為 `true` |
| 選項與按鈕的 `aria-label` | 寫死「亮」「暗」「跟著系統」；按鈕的 `aria-label` 用「色彩」，不隨目前值變，避免讀成兩個意思 |
| 寫入 | `setColorScheme(v)`，經 `Providers.tsx` 的 `colorSchemeManager()` 寫 `localStorage` 的 `console-color-scheme`。不動 `colorScheme.ts` |

行為：

| 項目 | 規則 |
|---|---|
| 開 | 點按鈕、或鍵盤 Enter／Space／ArrowDown |
| 選項間移動 | ArrowUp／ArrowDown，Home／End；焦點進選單時落在目前選的那一個 |
| 選 | 點、Enter、Space。選了就改色彩、收起、焦點回按鈕 |
| 收 | Escape、點外面。焦點回按鈕 |
| 語意 | 按鈕 `aria-haspopup="menu"`、`aria-expanded`；選項 `role="menuitemradio"` 加 `aria-checked` |
| 可見文字 | 按鈕與選項都不畫字；SVG 加 `aria-hidden` |
| 不用 `<select>` | 選單是一般元素 |
| `localStorage` 不能用 | 照 `colorSchemeManager` 現在的行為：這一次照選擇套用，不記住，不報錯 |

用 Mantine `Menu` 實作。選項要的 `role="menuitemradio"` 與 `aria-checked`，如果 `Menu.Item` 不讓傳，改自己畫（見第 11 節）。

### 6.4 StatusRow — Summary Only（第 4 塊）

`map-stats-row` 改成格線：`repeat(auto-fit, minmax(<下限>, 1fr))`，每一格拉滿格寬，同一列的高度由最高的那格決定（格線預設行為）。窄了換行時，每一列的格子仍同寬。每格保留原本的外框：等你決定 2px 橘框、重大 3px 紫框、異常 3px 紅虛線框。`is-main` 的字級現在最大，其他格的字級不為了同大而放大；同大靠格子，不靠把字撐大。

資料與算法不動：`waitingTasks`、`tasksInBox`、`severity.level`。

| 畫面上的欄位 | 從哪來 |
|---|---|
| 五格的筆數、等最久的年齡、「可能少算」 | 既有，`StatusRow` 現在就在算，不動 |

### 6.5 手機頂端 — Summary Only（第 5 塊）

`MobileShell` 的 `m-header` 由「標題」改成「標題、靠右 `RepoChip`、`ThemeMenu`」，一列。畫面見 `ui/topbar-mobile.html`。`RepoChip` 與 `ThemeMenu` 沿用，不複製：手機用 CSS 把 repo 最大寬縮到 150px、浮層貼齊視窗左右各 12px、兩個元件的按鈕與選項高度 44px。`mobile.css` 的 `.m-shell button { min-height: 44px }` 已涵蓋按鈕，所以 `ThemeMenu` 選項在手機的高度要檢查是否被它與 `max-width: 100%` 弄壞。

| 畫面上的東西 | 從哪來 |
|---|---|
| repo 名、紅點、浮層 | `RepoChip`，吃 `info: Console \| null`、`route`。`App.tsx` 手機分支已有 `ready?.info ?? null`，新增把它當 `info` prop 傳給 `MobileShell` |
| `route` | `App.tsx` 手機分支已有的 `route`，傳給 `MobileShell`；不給 `poll`（手機沒有重讀間隔），浮層走「HH:MM 更新」那一條 |
| 亮暗按鈕與選項 | `ThemeMenu`，無 props |

要改的檔案列在第 5 節（第 5 塊）。`MobileShell` 新增兩個 props：`info`、`route`，都是既有型別。`mobile.test.tsx` 既有的 `MobileShell` 測試沒有給這兩個 props，所以兩者都是選填，沒給就不畫 repo 元件，只畫亮暗下拉。

## 7. Data Models

不新增、不修改。用到的既有型別：`Console`（`repo`、`has_credential`、`now`）、`Task`、`PollView`、`Route`。

## 8. System Flows

```mermaid
flowchart TD
  A[廠主移到 repo 元件] --> B[浮層展開]
  C[廠主聚焦或點 repo 元件] --> B
  B --> D[Escape 或點外面]
  D --> E[浮層收起]
  F[廠主點亮暗按鈕] --> G[選單展開]
  G --> H[選一個選項]
  H --> I[setColorScheme]
  I --> J[寫 localStorage]
  I --> K[畫面換色彩]
  H --> L[選單收起 焦點回按鈕]
```

全程沒有網路請求。

## 9. Testing Strategy

測試用 Vitest 加 Testing Library，放在被測檔旁邊。

| 對象 | 驗什麼 |
|---|---|
| `RepoChip` | 平常不出現憑證文字與更新時間；hover、聚焦、點一下各自開；Escape 與點外面收；無憑證時有紅點；`info === null` 寫「還沒有資料」；首頁浮層含 `UpdatedAt` 的文字與讀不到的警告 |
| `ThemeMenu` | 沒有原生 `select`；按鈕與選項沒有可見文字、各有 `aria-label`；`aria-checked` 對；鍵盤可開、移動、選；選了收起且焦點回按鈕；`localStorage` 寫了 `console-color-scheme`；重新渲染還原 |
| `TopBar` | 項目順序；`aria-current="page"` 只在現在這一頁；筆數 0 不畫、100 以上「99+」；兩顆按鈕的行為與以前一致 |
| `StatusRow` | 五格都有同一個等寬等高的 class；筆數是 0 的格照樣畫；各格外框的 class 還在 |
| 既有 | `npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 通過 |

**測試量不到版面。** jsdom 沒有版面，「等寬等高」「不溢出」「不橫向捲動」在單元測試裡只能驗 class 與樣式規則存在。實際的長相交給驗證站的證據：產線頁 1440 寬的截圖、窄視窗的截圖、repo 元件 hover 開浮層的截圖、亮暗下拉展開的截圖。

預覽用 `seed/` 起，seed 模式一律「沒有憑證」。所以預覽錄得到無憑證的紅點，錄不到有憑證的浮層文字；那一半靠單元測試。

## 10. Integration & Migration Notes

上線順序：第 1 塊先，第 2、3 塊在它後面，第 4 塊隨時。每一塊合併就是上線，沒有資料遷移，沒有設定。回滾就是還原那一塊的 commit，不影響資料。`localStorage` 的 key 與值不變，所以舊設定在新下拉裡照樣還原。

## 11. Open Questions / Risks

| # | 事 | 處理 |
|---|---|---|
| 1 | `Menu.Item` 能不能帶 `role="menuitemradio"` 與 `aria-checked` | 實作站先試；不行就改自己畫，語意不變。不影響需求 |
| 2 | `navCount` 的 0 與 99+ | 已查：`src/web/decide/queue.ts` 的 `navCount` 0 回 `null`、100 以上回「99+」，不動，只在測試裡守住 |
| 3 | `Console.repo` 為空字串 | 與 `info === null` 同一條路，寫「還沒有資料」 |
| 4 | seed 的 repo 名若不夠長，證據錄不到截斷 | 資料不改（需求第 5 條第 2 點）。截斷靠 CSS 規則與測試；驗證站能錄到什麼就錄什麼，錄不到的那一格在證據裡寫明 |
| 5 | 已定的事第 6 條（浮層加聚焦與點一下）仍待廠主同意 | 已在 requirements 標出。先照做 |
| 6 | hover 浮層與滑鼠快速劃過可能閃一下 | 用短的開啟延遲；屬於實作細節，不寫進需求 |

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| R1.1 至 R1.6 | 6.4 StatusRow（第 4 塊） |
| R2.1、R2.2、R2.6 | 6.1 TopBar（第 1 塊） |
| R2.3、R2.4、R2.5 | 6.1 TopBar 與 `MainNav`（第 1 塊） |
| R2.7 | 6.1 TopBar；亮暗對比由驗證站兩種色彩的截圖看（第 1 塊） |
| R3.1、R3.2 | 6.2 RepoChip（第 2 塊） |
| R3.3 至 R3.6 | 6.2 RepoChip（第 2 塊） |
| R3.7、R3.8 | 6.2 RepoChip（第 2 塊） |
| R3.9 | 6.2 RepoChip 與 `UpdatedAt`（第 2 塊） |
| R4.1 至 R4.10 | 6.3 ThemeMenu（第 3 塊） |
| R5.1、R5.2、R5.3 | 6.2、6.3、第 7 節（第 2、3 塊） |
| R5.4 | 第 9 節（每一塊） |
| R5.5 | 6.1 TopBar（第 1 塊） |
| R6.1、R6.3、R6.7 | 6.5 手機頂端（第 5 塊） |
| R6.2、R6.4、R6.6 | 6.5 手機頂端與 6.2 RepoChip（第 5 塊） |
| R6.5 | 6.5 手機頂端（第 5 塊） |
| R6.8 | 6.5 手機頂端與 6.3 ThemeMenu（第 5 塊） |

每一塊都對得到驗收條件：6.1 對 R2、R5.5；6.2 對 R3；6.3 對 R4；6.4 對 R1；6.5 對 R6。每一條驗收條件都對得到塊。

**第 4 節圖與第 3 節表的補充：** 第 5 塊讓 `MobileShell` 也長出 `RepoChip` 與 `ThemeMenu` 兩個子節點。
