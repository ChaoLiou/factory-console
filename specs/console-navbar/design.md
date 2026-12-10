# 設計文件 — console-navbar

來源任務：#665。需求見 `requirements.md`（已核准）。畫面照廠主原稿 `docs/design/console-navbar/navbar.png`，原稿沒畫的幾塊見 `ui/navbar-extras.html`。

## 1. Overview

只改桌面前端，資料與 server 不動。

| 要改 | 怎麼改 |
|---|---|
| 頂端排列 | `TopBar` 重排：Console 字樣、膠囊導覽，右邊一組：動作按鈕、鈴鐺、設定、縮寫圓鈕 |
| 動作 | 「跑派工」「新任務」收進一顆動作按鈕的選單；兩個都改開置中視窗，取代頂端下面展開的 `Panel` |
| 設定 | 新增設定浮層，這一筆只放亮暗的三選項 switch |
| 縮寫 | `RepoChip` 的按鈕換成圓形縮寫，浮層內容沿用 |
| 鈴鐺 | `Bell` 加未讀紅點 |
| 手機 | 不動。`MobileShell`、`MobileMore` 與它們用的 `Bell`、`ThemeMenu` 維持現在的行為 |

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 頂端是原稿的樣子，亮色與暗色都看得清楚 | 手機版頂端與導覽 |
| 兩個動作用置中視窗，進行中與回應都在視窗裡 | 設定裡的最大工人數量、autopilot、其他模式（#666） |
| 設定浮層留得下 #666 的項目 | 主導覽的項目與文字 |
| 鈴鐺有未讀紅點 | 通知清單的內容與算法 |
| | 新增型別、欄位、server 介面 |
| | 「跑派工」與「開任務」的行為 |

## 3. Boundary Commitments

| # | Boundary | 一句話 | 碰資料／授權 |
|---|---|---|---|
| 1 | 頂端外框 | `TopBar` 的排列、膠囊導覽、Console 字樣與字體；右邊一組先放現在的元件 | 否 |
| 2 | 縮寫圓鈕 | `RepoChip` 改成圓形縮寫；縮寫規則；沒憑證的紅點 | 顯示憑證有無，不碰內容 |
| 3 | 設定浮層 | 新的設定按鈕與浮層，裡面一列色彩的三選項 switch；留給 #666 的位置 | 寫 `localStorage`（既有的亮暗設定） |
| 4 | 鈴鐺紅點 | `Bell` 的未讀判斷與紅點；已讀時間記 `localStorage` | 寫 `localStorage`，只影響畫面 |
| 5 | 動作選單與兩個視窗 | 動作按鈕、選單、跑派工視窗、新任務視窗；移除 `Panel` | 呼叫既有的派工與開任務 |

**依賴：** 第 2、3、4、5 塊用第 1 塊留好的位置，各自 `--blocked-by` 第 1 塊。2 至 5 之間互不依賴。#666 的畫面塊依賴第 3 塊。

**每一塊合併後 CI 仍綠：** 第 1 塊把現在的 repo 元件、跑派工、新任務、亮暗下拉、鈴鐺原樣放進新排列的右邊一組，行為與 `Panel` 都不動，既有測試只跟著結構調整。2 至 5 各自換掉自己那一格。

## 4. Architecture

```mermaid
flowchart LR
  Shell --> TopBar
  TopBar --> Wordmark
  TopBar --> MainNav
  TopBar --> ActionMenu
  TopBar --> Bell
  TopBar --> SettingsMenu
  TopBar --> RepoChip
  ActionMenu --> DispatchDialog
  ActionMenu --> NewTaskDialog
  DispatchDialog --> DispatchResult
  NewTaskDialog --> NewTask
  SettingsMenu --> ThemeSwitch
  RepoChip --> RepoPopover
  RepoPopover --> UpdatedAt
  Bell --> SkipStore
```

| 節點 | 說明 |
|---|---|
| `TopBar`、`MainNav`、`Bell`、`RepoChip`、`DispatchResult`、`NewTask`、`UpdatedAt`、`useDispatch` | 既有，改樣式、加選填的 props 或搬位置 |
| `ActionMenu`、`DispatchDialog`、`NewTaskDialog`、`SettingsMenu`、`ThemeSwitch` | 新元件，放 `src/web/nav/` |
| `Wordmark` | 頂端左邊的字，`TopBar` 內的一個元素，不另開檔 |
| `SkipStore` | 既有 `skipStore.ts`，加已讀時間的讀寫 |

視窗用 `@mantine/core` 已有的 `Modal`：它自帶 `role="dialog"`、`aria-modal`、焦點圈住、Escape 與點外面關閉。選單與浮層沿用 `Bell`、`ThemeMenu` 的自己畫寫法（點外面與 Escape 收起）。icon 只從 `src/web/icons/index.ts` 取，新增的 icon 在那個檔案登記（動作按鈕、跑派工、新任務、關閉用既有的 `Close`）。樣式寫進 `src/web/styles.css`。

字體用 npm 套件 `@fontsource/space-grotesk`，只匯入 `latin-600.css`，建置時隨 `dist/web` 一起出，不連外部網址。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/web/nav/TopBar.tsx` | 改。重排；`Panel` 的開關改成 `ActionMenu` 管 | 1、5 |
| `src/web/nav/NavBar.tsx`（`MainNav`） | 改。只動 class，筆數標 | 1 |
| `src/web/styles.css` | 改。`.top-bar`、`.main-nav*`、`.nav-count`、圓形按鈕、Console 字樣、新元件的 class、`@font-face` 退路、暗色對應 | 1 至 5 |
| `src/web/main.tsx` | 改。匯入字體 CSS | 1 |
| `package.json`、`package-lock.json` | 改。加 `@fontsource/space-grotesk` | 1 |
| `src/web/nav/repoInitials.ts` | 新增 | 2 |
| `src/web/nav/RepoChip.tsx` | 改。圓形縮寫按鈕；浮層沿用 | 2 |
| `src/web/nav/SettingsMenu.tsx`、`src/web/nav/ThemeSwitch.tsx` | 新增 | 3 |
| `src/web/icons/index.ts` | 改。登記設定、動作、新任務的 icon | 3、5 |
| `src/shared/skipped.ts` | 改。加純函式 `hasUnread` | 4 |
| `src/web/notify/skipStore.ts` | 改。加 `readSeen`、`writeSeen` | 4 |
| `src/web/notify/Bell.tsx` | 改。加選填 props，紅點 | 4 |
| `src/web/nav/ActionMenu.tsx`、`DispatchDialog.tsx`、`NewTaskDialog.tsx` | 新增 | 5 |
| `src/web/actions/NewTask.tsx` | 改。加選填 `onDirtyChange` | 5 |
| `src/web/nav/Panel.tsx` | 刪除 | 5 |
| 各自旁邊的 `*.test.tsx`、`*.test.ts` | 改或新增 | 各塊 |
| `src/web/nav/ThemeMenu.tsx`、`src/web/mobile/*`、`src/web/colorScheme.ts`、`src/web/Providers.tsx`、`src/web/dispatch/DispatchButton.tsx` 的 `useDispatch` 之外 | **不動** | — |

`src/server/`、`seed/`、`.factory/contract.json` 都不動。`src/shared/model.ts` 不動（不新增型別）。

## 6. Components & Interfaces

### 6.1 TopBar — Summary Only（第 1 塊）

左到右：`Wordmark`「Console」、`MainNav`，右邊靠 `margin-left: auto` 一組：`ActionMenu`、`Bell`、`SettingsMenu`、`RepoChip`。一列、窄了換行、不橫向捲動、不隱藏項目。現在這一頁是白色膠囊（暗色用卡片色），「待決定」筆數是黑底圓角標。`TopBar` 的 props 不變：`info`、`route`、`tasks`、`poll`、`skipped`。第 1 塊合併時，右邊一組裡先是現在的 repo 元件、跑派工、新任務、亮暗下拉、鈴鐺。

| 畫面上的東西 | 從哪來 |
|---|---|
| 「Console」字樣 | 寫死的字，不再是「工廠控制台」。字體 `Space Grotesk` 600，退路 `ui-monospace, monospace` |
| 導覽五格與現在這一頁 | `navModel(route, tasks).current`、`MainNav`，項目與連結不動 |
| 「待決定」筆數 | `navCount(waitingTasks(tasks).length)`；0 回 `null` 不畫，100 以上「99+」（既有） |
| 頂端高度 | `ResizeObserver` 寫 `--top-bar-h`（既有，不動） |

### 6.2 RepoChip（縮寫圓鈕）— Full Block（第 2 塊）

碰憑證狀態與兩種更新時間的來源，所以寫到介面。

```
RepoChip props（不變）
  info:  Console | null
  route: Route
  poll?: PollView          // 只有首頁給

repoInitials(repo: string): string
  依 /[-_.\s]+/ 切段，丟掉空段
  兩段以上 → 前兩段各取第一個字
  一段且長度 ≥ 2 → 取前兩個字
  一段且只有一個字 → 那一個字
  結果轉大寫；用 Array.from 切，不把一個字切一半
```

| 畫面上的欄位 | 從哪來 |
|---|---|
| 圓鈕上的縮寫 | `repoInitials(info.repo)`；`info === null` 或 `info.repo === ""` 畫「？」 |
| 圓鈕的 `aria-label` | `info.repo` 全名；沒資料寫「還沒有資料」 |
| 圓鈕上的紅點 | `info !== null && info.repo !== "" && !info.has_credential`，`Console.has_credential` |
| 浮層：repo 全名 | `info.repo`（`Console.repo`） |
| 浮層：憑證狀態 | `info.has_credential` → `HAS_CREDENTIAL` 或 `NO_CREDENTIAL`（既有常數）；沒資料寫「還沒有資料」 |
| 浮層：更新時間（首頁） | `poll` 給了而且 `route.page === "home"`：既有的 `UpdatedAt`，吃 `poll.lastOk`、`poll.intervalMs`、`poll.stale` |
| 浮層：更新時間（其他頁） | `info.now` 經 `formatClock`，「HH:MM 更新」；沒資料寫「還沒有資料」 |

行為：

| 項目 | 規則 |
|---|---|
| 開 | 點一下。浮層維持現在 `RepoChip` 已有的 hover、聚焦、點一下三種開法（沿用，不拿掉） |
| 收 | Escape、點浮層外面（既有） |
| 圓鈕大小 | 與鈴鐺、設定同大；縮寫字再多也不撐開（最多兩個字） |
| 浮層 | 只顯示文字，不放會送出事件的按鈕 |

邊界條件：`repoInitials("")` 不會被呼叫（空字串走「？」）。`"a-"` 切完只剩一段，取該段前兩個字（只有一個字就一個字）。

### 6.3 SettingsMenu 與 ThemeSwitch — Full Block（第 3 塊）

碰 `localStorage` 與無障礙語意，所以寫到介面。

```
SettingsMenu            無 props。圓形按鈕，aria-label「設定」，aria-haspopup="dialog"、aria-expanded
ThemeSwitch             無 props。useMantineColorScheme() 讀 colorScheme、呼叫 setColorScheme
  選項順序：light、dark、auto
  icon：light 太陽、dark 月亮、auto 螢幕（既有 ThemeLight、ThemeDark、ThemeAuto）
```

| 畫面上的欄位 | 從哪來 |
|---|---|
| 設定按鈕的 icon | 新增 `Settings` icon，登記在 `icons/index.ts` |
| 「色彩」那一列的標籤 | 寫死的字 |
| 選項的 `aria-checked` | `useMantineColorScheme().colorScheme` 等於該選項 |
| 選項的 `aria-label` | 寫死「亮」「暗」「跟著系統」 |
| 寫入 | `setColorScheme(v)`，經 `Providers.tsx` 的 `colorSchemeManager()` 寫 `localStorage` 的 `console-color-scheme`；不動 `colorScheme.ts` |

行為：

| 項目 | 規則 |
|---|---|
| 浮層內容 | 只有「色彩」一列。浮層用一個列的清單排版，之後 #666 加列不必改框 |
| switch 語意 | `role="radiogroup"` 包三個 `role="radio"` 的按鈕，各帶 `aria-checked` 與 `aria-label`；icon 加 `aria-hidden`，不畫字 |
| 鍵盤 | 設定按鈕 Enter／Space 開；開了焦點落在目前選的那個；ArrowLeft／ArrowRight（以及 Up／Down）在三個間移動並選取；Escape 收起、焦點回設定按鈕 |
| 選了 | 立刻改色彩，浮層不收起 |
| 收 | Escape、點外面 |
| `localStorage` 不能用 | 照 `colorSchemeManager` 現在的行為：這一次照選擇套用，不記住，不報錯 |
| 與手機 | 手機的 `MobileMore` 仍用 `ThemeMenu`，兩邊讀寫同一個 key |

### 6.4 Bell 未讀紅點 — Full Block（第 4 塊）

碰 `localStorage` 與判斷，所以寫到介面。

```
hasUnread(list: readonly SkippedEntry[], seenAt: string | null): boolean     // src/shared/skipped.ts，純函式
  seenAt === null → list.length > 0
  否則 → list 裡有任何一筆 at > seenAt（ISO 8601 UTC 字串，字典序比較）

readSeen(): string | null       // src/web/notify/skipStore.ts；壞了、沒有、讀不到都回 null
writeSeen(at: string): void      // 寫不進去就吞掉
SEEN_KEY = "console-bell-seen"

Bell props
  skipped: readonly SkippedEntry[]    （既有）
  badge?: boolean                      // 選填，預設 false。只有桌面頂端傳 true
```

| 畫面上的欄位 | 從哪來 |
|---|---|
| 是否有未讀 | `hasUnread(skipped, seen)`，`skipped` 是既有 props（`SkippedEntry.at`），`seen` 是元件內從 `readSeen()` 來的狀態 |
| 紅點 | 只在 `badge === true` 而且有未讀時畫；隱藏文字「有未讀」，按鈕 `aria-label` 仍是「跳過的通知」 |
| 清單內容 | 既有，不動 |

行為：

| 項目 | 規則 |
|---|---|
| 開鈴鐺 | `seen` 設為 `skipped` 裡最新的 `at`，`writeSeen` 寫入，紅點消失；`skipped` 是空的時不寫 |
| 開著的時候進來新的 | 新的 `at` 比 `seen` 新，紅點再亮；關掉再開才算已讀 |
| 第一次使用 | `seen === null`，現有通知都算未讀 |
| 沒給 `badge` | 完全等於現在的 `Bell`（手機走這條） |
| 不送事件 | 只改畫面與 `localStorage`，是 `SPEC.md` 不變量 3 的例外 |

### 6.5 動作選單與兩個視窗 — Full Block（第 5 塊）

碰派工與開任務的呼叫，有多種觸發方式，所以寫到介面。

```
ActionMenu props
  dispatch: DispatchState     // useDispatch() 的回傳，由 TopBar 持有
  // 哪個視窗開著（"dispatch" | "new-task" | null）由 ActionMenu 自己管

DispatchDialog props
  opened: boolean; onClose: () => void; dispatch: DispatchState

NewTaskDialog props
  opened: boolean; onClose: () => void; returnFocus: () => void
```

| 畫面上的欄位 | 從哪來 |
|---|---|
| 動作按鈕、選單項目的字與 icon | 寫死：「動作」「跑派工」「新任務」；icon 新增登記 |
| 進行中 | `DispatchState.run?.running`（`DispatchRun.running`） |
| 回應：這一輪派了哪些 | `run.jobs`（`issue`、`label`、`skill`），沿用 `DispatchResult` |
| 回應：其他輸出 | `run.others`、`run.stderr`，沿用 `DispatchResult` |
| 失敗的原因 | `DispatchState.error` |
| 新任務表單 | 既有 `NewTask`，欄位標題與內文；成功走它的 `onDone`，失敗走 `useSend` 的 `error`（`SendStatus`） |

行為：

| 項目 | 規則 |
|---|---|
| 動作選單 | 按鈕 `aria-haspopup="menu"`、`aria-expanded`；選項 `role="menuitem"`；Arrow 在兩項間移動、Enter／Space 選、Escape 與點外面收 |
| 選「跑派工」 | 選單收起；若 `run?.running` 為 true 只打開視窗，不呼叫 `onRun`；否則打開視窗並呼叫 `dispatch.onRun()` |
| 跑派工視窗 | `Modal` 置中，`aria-label` 寫「跑派工」。`running` 時顯示進行中；否則顯示 `DispatchResult`；`error` 有值就顯示失敗的原因。進行中也能關，關了派工繼續 |
| 「跑派工」的字 | 進行中也寫「跑派工」。`DispatchTrigger` 不再被頂端使用，仍留給 `DispatchView` |
| 新任務視窗 | `Modal` 置中，裡面是 `NewTask`。成功就關；失敗保持開著，不清欄位 |
| 點外面關閉 | 跑派工視窗：關。新任務視窗：表單有填內容時不關（`NewTask` 以 `onDirtyChange` 通知，標題或內文不是空字串就是有填），沒填就關 |
| 關閉鈕與 Escape | 兩個視窗都關（新任務有填內容時，Escape 與關閉鈕仍關，這是廠主自己按的） |
| 焦點 | 開的時候焦點移進視窗，視窗開著焦點圈在裡面（`Modal` 的 `trapFocus`）；關的時候焦點還給動作按鈕（不靠 `returnFocus`，選單項目已經卸載，由元件明確 `focus()` 動作按鈕） |
| 取代 `Panel` | 頂端下面不再展開面板；`Panel.tsx` 刪除 |

## 7. Data Models

不新增、不修改。用到的既有型別：`Console`（`repo`、`has_credential`、`now`）、`Task`、`PollView`、`Route`、`SkippedEntry`、`DispatchRun`、`DispatchState`。新增的只有純函式 `hasUnread` 與 `repoInitials`，以及一個 `localStorage` 的 key `console-bell-seen`。

## 8. System Flows

```mermaid
flowchart TD
  A[廠主點動作按鈕] --> B[選單展開]
  B --> C{選哪一項}
  C -->|跑派工| D{正在跑嗎}
  D -->|否| E[呼叫 dispatch.onRun]
  D -->|是| F[只打開視窗]
  E --> F
  F --> G[視窗顯示進行中]
  G --> H[每 3 秒重讀進度 跑完才停]
  H --> I[視窗顯示回應]
  C -->|新任務| J[打開新任務視窗]
  J --> K[送出]
  K -->|成功| L[關視窗]
  K -->|失敗| M[顯示原因 不清欄位]
  N[廠主打開鈴鐺] --> O[writeSeen 最新的 at]
  O --> P[紅點消失]
```

**會被反覆叫的東西：**

| 東西 | 多久一次 | 一次多貴 |
|---|---|---|
| 派工進度重讀（`useDispatch`，既有） | 只在 `running` 時每 3 秒一次 | 一次 `GET /api/dispatch`，讀一個小的狀態檔 |
| 紅點判斷 | 每次 `skipped` 改變算一次，不計時器 | 對最多 50 筆走一遍 |
| 其他（選單、浮層、視窗、設定） | 只在廠主操作時 | 沒有網路請求 |

這一筆不新增輪詢、計時器或路由。派工進度重讀沿用既有行為（`running` 就每 3 秒，與視窗開不開無關），涵蓋 R8.9 的「視窗開著時」。

## 9. Testing Strategy

測試用 Vitest 加 Testing Library，放在被測檔旁邊。

| 對象 | 驗什麼 |
|---|---|
| `TopBar` | 項目順序（Console、導覽、動作、鈴鐺、設定、縮寫）；不再有「工廠控制台」；`aria-current="page"` 只在現在這一頁；筆數 0 不畫、100 以上「99+」；導覽五格文字與連結不變 |
| `repoInitials` | `factory-console`→FC、`a_b.c`→AB、`factory`→FA、`x`→X、`""` 不被呼叫、中文與 emoji 不被切一半、前後多餘分隔符 |
| `RepoChip` | 圓鈕顯示縮寫與 `aria-label` 全名；沒憑證有紅點；沒資料顯示「？」；浮層含全名、憑證狀態、更新時間；首頁浮層含 `UpdatedAt` 與讀不到的警告；Escape 與點外面收 |
| `SettingsMenu`、`ThemeSwitch` | 按鈕 `aria-label`「設定」；浮層只有「色彩」一列；三個選項各有 `aria-label`、沒有可見文字；`aria-checked` 對；鍵盤可開、移動、選；選了不收；Escape 與點外面收；`localStorage` 寫 `console-color-scheme`；重新渲染還原 |
| `hasUnread`、`skipStore` | `seenAt` 為 `null`；邊界相等不算未讀；壞掉的 `localStorage` 當 `null` |
| `Bell` | `badge` 時有未讀才畫紅點、隱藏文字在；打開後紅點消失並寫入；開著時進來新的紅點再亮；沒給 `badge` 的行為與現在一致；清單內容不變 |
| `ActionMenu` | 兩項依序、各有 icon 與文字；鍵盤；選了收起並開對應視窗 |
| `DispatchDialog` | 進行中、回應、空回應「沒有派任何任務」、失敗；進行中按鈕仍寫「跑派工」；關了派工不中斷；進行中再選只開視窗、不再送出第二次 `/api/dispatch/run`；`role="dialog"`、`aria-modal`；焦點進出 |
| `NewTaskDialog` | 成功關；失敗保持開、欄位不清；有填內容點外面不關、沒填就關；請求裡沒有標籤欄位 |
| 請求預算 | 打開與關閉選單、浮層、視窗、設定，且不派工時，對 `fetch` 的呼叫數為 0；派工一次只送一次 `/api/dispatch/run`。上限寫死在測試裡，跑在 `npm test` |
| 手機 | 既有 `mobile.test.tsx`、`MobileShell.test.tsx` 不改也要過（守 R10.2） |
| 既有 | `npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 通過 |

**測試量不到版面。** jsdom 沒有版面，「不橫向捲動」「膠囊」「對比」在單元測試只能驗 class 與規則存在。長相交給驗證站的證據：桌面 1440 寬的亮色與暗色截圖、窄視窗截圖、動作選單展開、跑派工視窗進行中與回應、新任務視窗、設定浮層、縮寫浮層。

預覽用 `seed/` 起，seed 一律「沒有憑證」，所以預覽錄得到縮寫圓鈕的紅點，錄不到有憑證的浮層文字；那一半靠單元測試。鈴鐺紅點要 `skipped` 有東西才錄得到，預覽沒有 `skipped` 時只錄得到沒紅點；有紅點那一半靠單元測試。

## 10. Integration & Migration Notes

上線順序：第 1 塊先，2 至 5 在它後面，彼此隨時。每一塊合併就是上線，沒有資料遷移、沒有設定。回滾就是還原那一塊的 commit。`console-color-scheme` 的 key 與值不變，舊設定照樣還原。`console-bell-seen` 是新 key，沒有它就是第一次使用。

第 1 塊要新增套件 `@fontsource/space-grotesk`，會動 `package.json` 與 `package-lock.json`，兩個要一起改（`check:lockfile`）。

## 11. Open Questions / Risks

| # | 事 | 處理 |
|---|---|---|
| 1 | 工人的環境裝不裝得了新套件 | 裝不了就停下來回報，不用系統字體頂替，也不手寫字體檔（工人做不出二進位檔）。這條會擋第 1 塊 |
| 2 | 字體的授權與大小 | `Space Grotesk` 是 OFL，只匯入拉丁字、一個字重，檔案很小。廠主覺得不對再換 |
| 3 | `check:secrets` 掃 `dist/` 會不會被字體檔誤擋 | 第 1 塊合併前實際跑過一次 |
| 4 | Mantine `Modal` 的焦點回還 | 選單項目卸載後 `returnFocus` 會失效，所以由元件明確 `focus()` 動作按鈕（6.5） |
| 5 | 鈴鐺的已讀記在這台瀏覽器 | 範圍界定已寫明，換一台就不同 |
| 6 | 設定浮層只有一列，看起來空 | 刻意的：#666 會加最大工人數量與關卡套餐。浮層的清單排版不為一列特別寫死高度 |
| 7 | 派工進度重讀與視窗開關無關 | 沿用既有，不新增輪詢；若要「視窗關了就不重讀」是另一筆 |

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| R1.1 至 R1.7 | 6.1 TopBar（第 1 塊） |
| R2.1 至 R2.4 | 6.1 TopBar 與字體（第 1 塊） |
| R3.1、R3.7 | 6.4 Bell（第 4 塊） |
| R3.2 至 R3.6 | 6.4 Bell 未讀紅點（第 4 塊） |
| R4.1 至 R4.10 | 6.3 SettingsMenu 與 ThemeSwitch（第 3 塊） |
| R5.1 至 R5.7 | 6.2 RepoChip（第 2 塊） |
| R6.1 至 R6.3 | 6.2 `repoInitials`（第 2 塊） |
| R6.4 至 R6.7 | 6.2 RepoChip 浮層（第 2 塊） |
| R7.1 至 R7.6 | 6.5 ActionMenu（第 5 塊） |
| R8.1 至 R8.9 | 6.5 DispatchDialog（第 5 塊） |
| R9.1 至 R9.7 | 6.5 NewTaskDialog（第 5 塊） |
| R10.1 | 6.1 與各塊的暗色樣式；對比由驗證站兩種色彩的截圖看（第 1 至 5 塊） |
| R10.2 | 第 5 節「不動」那一列；第 9 節手機既有測試（每一塊） |
| R10.3、R10.4、R10.5、R10.7 | 第 7 節與第 9 節（每一塊） |
| R10.6 | 第 9 節（每一塊） |

每一塊都對得到驗收條件：6.1 對 R1、R2；6.2 對 R5、R6；6.3 對 R4；6.4 對 R3；6.5 對 R7 至 R9。每一條驗收條件都對得到塊。
