# 設計文件 — toast-bell-style

來源任務：#878。需求見 `requirements.md`。畫面照 `docs/design/toast-notifications/`（名分「照做」），沒有 `ui/`。一筆的畫法沿用 `docs/design/bell-notifications/` 與已經在 code 裡的 `BellRow`（#875 已合併）。

## 1. Overview

頁內提示（`GateTip`）從「黑底、純文字一行一筆」改成「白底、柔陰影、每一筆用鈴鐺那一筆的畫法」。

三件事要改：

| 事 | 做法 |
|---|---|
| 畫法 | 每一筆直接用 `BellRow`，不另寫一份。外框、標題列、「還有 N 筆」、最下面一行是 `GateTip` 自己的 |
| 資料 | `BellRow` 要 `NotificationItem`（等級、從哪裡到哪裡、多久以前），而提示現在只有 `PendingGate`（編號、標題、關卡）。新批一到，向既有的 `GET /api/notifications` 取第一頁，把這一批配成 `NotificationItem`。不新增路由 |
| 出問題 | 現在提示只認三個關卡加待補充與待裁決。`useGateWatch` 多認「任務新進異常框」，不進分頁標題的筆數，也不發桌面通知 |

「還有 N 筆」要能打開鈴鐺。`Bell` 的開關是它自己的狀態，做法見 6.3。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 提示與鈴鐺同一套畫法，只有一份 `BellRow` | 改 `BellRow` 以外鈴鐺清單的任何東西（#875） |
| 新批一到才取一次資料，沒有新批時 0 次請求 | 輪詢通知清單 |
| 出問題的任務新進異常框時也跳 | 出問題發桌面通知、算進分頁標題（Requirement 5 第 1 條，`specs/gate-notify/` 不動） |
| 亮色、深色、手機版 | 補手機版的稿（廠主定的：照 `light.png` 縮窄） |
| 叉、「允許桌面通知」、「還有 N 筆」只影響這個畫面 | 任何會改 GitHub 狀態的按鈕 |

## 3. Boundary Commitments

| 塊 | 內容 | 依賴 | 驗證時有畫面嗎 |
|---|---|---|---|
| A 提示的資料 | `useGateWatch` 多回 `toast`（含出問題）；`useBellFeed` 多一個一次性取第一頁的方法；純函式 `matchToast`，加測試 | 無 | 沒有。證據指向測試 |
| B 提示的畫面 | `GateTip` 重寫、`BellRow` 加一個選用屬性、`Bell` 接「打開」的訊號、樣式（亮暗、手機）、`Shell` 接線、合約宣告、舊測試改寫 | A | 有 |

B 等 A 合併，因為 B 畫的每一筆都來自 A。A 只加欄位與檔案，沒有東西改用它，合併後畫面不變，CI 照綠。

## 4. Architecture

```mermaid
flowchart LR
  P[/api/poll/] --> W[useGateWatch]
  W -->|toast: gates, problems| T[GateTip]
  T -->|新批一到| L[BellFeed.latest]
  L --> R[/api/notifications tab=all/]
  L --> M[matchToast]
  M --> T
  T --> BR[BellRow]
  T -->|還有 N 筆| E[(打開鈴鐺的訊號)]
  E --> BL[Bell]
```

| 節點 | 說明 |
|---|---|
| W | 已有。多記一份「出問題」的已知集合，與關卡的已知集合分開 |
| L | `useBellFeed` 的新方法。取 `tab=all` 的第一頁，不寫進分頁狀態、不動已讀、不動 `unread` |
| M | 純函式：這一批的編號與種類、第一頁的通知，配出要畫的那幾筆 |
| BR | 既有的 `BellRow`，提示用的時候不畫未讀的紫底與紫點 |
| E | `window` 上的一個事件，`Bell` 聽它。避免把開關一路往上抬過 `Shell`、`TopBar`、`MobileShell` |

**為什麼不另寫一份畫法。** 廠主定的是「跟鈴鐺一致」。兩份的話下次改鈴鐺會漏一份。

**為什麼向 server 取，不在瀏覽器算。** 「從哪裡到哪裡」要重播標籤事件，那份邏輯在 `src/server/notify/derive.ts`，已經與「自動通過不放」「問題只在異常時存在」綁在一起。瀏覽器重寫一份會分叉。

**資安與不變量。** 只用既有的 GET。不新增路由、出站連線、依賴，不碰憑證，不動 CSP。事件只帶一個沒有資料的訊號。

## 5. File Structure Plan

| 路徑 | 動作 | 塊 |
|---|---|---|
| `src/web/notify/matchToast.ts` | 新增。`matchToast` | A |
| `src/web/notify/matchToast.test.ts` | 新增 | A |
| `src/web/notify/useGateWatch.ts` | 改。多回 `toast`；出問題的已知集合 | A |
| `src/web/notify/useGateWatch.test.tsx` | 改。加出問題的案例，既有案例不改 | A |
| `src/web/notify/useBellFeed.ts` | 改。加 `latest()`，加進 `BellFeed` 型別 | A |
| `src/web/notify/useBellFeed.test.tsx` | 改。加 `latest` 的案例 | A |
| `src/web/notify/Bell.tsx` | 改。`IDLE_FEED` 補 `latest`；聽打開的訊號 | A、B |
| `src/web/notify/openBell.ts` | 新增。事件名與 `requestOpenBell()` | B |
| `src/web/notify/GateTip.tsx` | 改寫 | B |
| `src/web/notify/GateTip.test.tsx` | 改寫 | B |
| `src/web/notify/BellRow.tsx` | 改。加選用屬性 `fresh` | B |
| `src/web/Shell.tsx` | 改。把 `toast` 與 `feed` 傳給 `GateTip` | B |
| `src/web/App.tsx` | 改。把 `watch.toast` 傳給 `Shell` | B |
| `src/web/styles.css` | 改。`.gate-tip*` 重寫，亮暗；手機 | B |
| `src/web/mobile/mobile.css` | 只在窄螢幕需要另外的規則時改 | B |
| `.factory/contract.json` | 改。`preview.scenarios` 加列（4.5）；`allowance` 視需要加 | B |
| `src/web/Shell.test.tsx`、`src/web/nav/TopBar.test.tsx`、`src/web/notify/App.gate.test.tsx`、`src/web/notify/subtask.test.tsx` | 改。寫到舊的 `.gate-tip-row`、`.gate-tip` 規則、「知道了」的案例，改成新行為或刪掉 | B |

任務內文要寫明：B 改 `.factory/contract.json` 的 `preview.scenarios`（4.5）。

## 6. Components & Interfaces

### 6.1 A 提示的資料 — Full Block

碰請求與「何時出現」，所以寫到邊界條件。

`useGateWatch` 回傳多一格，其餘欄位一個字不動：

```ts
export interface ToastBatch {
  gates: PendingGate[];   // 這一批新到的關卡項目，同現在的 batch
  problems: number[];     // 這一批新進異常框的任務編號
}

export interface GateWatch {
  pendingCount: number;
  pendingByHandling: { owner: number; parked: number; auto: number };
  batch: PendingGate[];   // 不變
  toast: ToastBatch | null; // 每一批一個新物件；沒有新批是 null
}
```

| 規則 | 行為 |
|---|---|
| 出問題的已知集合 | 與 `known`（關卡）分開，另一個 ref。第一次讀到任務時，把當下就在異常框的全部記進去，不通知（Requirement 5 第 1 條，第一次載入不通知） |
| 出問題的新到 | 任務 `state === "open"` 而且 `place?.box === "異常"`，key 是 `${number}:異常`，不在已知集合裡 |
| 離開異常再進 | 任務離開異常框時從已知集合拿掉，再進來算新到 |
| 同一輪關卡與出問題都有 | 同一個 `ToastBatch`，`gates` 與 `problems` 各填各的 |
| 取代 | 新的 `ToastBatch` 取代舊的，與現在 `batch` 同一個規則 |
| 不動的 | `pendingCount`、`pendingByHandling`、`sendDesktop`、分頁標題都只吃關卡，不吃 `problems` |

`useBellFeed` 加一個方法：

```ts
export interface BellFeed {
  // …既有欄位不變…
  // 取 tab=all 的第一頁。不寫分頁狀態、不動 unread 與已讀。失敗就 reject。
  latest(signal?: AbortSignal): Promise<{ items: NotificationItem[]; now: string }>;
}
```

| 規則 | 行為 |
|---|---|
| 請求 | 一次 `GET /api/notifications?tab=all`，帶 `base`、`read` 與 `seed-notify`，同 `urlFor`。不帶 `after` |
| 次數 | 呼叫一次一個請求。誰呼叫、何時呼叫是 B 的事 |
| 失敗 | 非 2xx 或網路錯誤就 reject，文字同分頁讀取失敗 |
| 取消 | 傳進來的 `signal` 中斷時 reject，不寫任何狀態 |

`matchToast`，純函式，不讀時鐘：

```ts
export function matchToast(batch: ToastBatch, items: readonly NotificationItem[]): NotificationItem[];
```

| 規則 | 行為 |
|---|---|
| 候選 | 只看 `handled === null` 的 |
| 關卡項目配誰 | `gate === "待補充"` 配 `kind === "info"`；其餘關卡配 `kind === "decision"`。編號要同 |
| 出問題配誰 | `kind === "problem"`，編號要同 |
| 同一個編號有多個關卡 | 從新到舊，一個候選只配一次 |
| 配不到 | 那一項不列。例：自動通過的關卡（`derive` 不放它）、第一頁之外 |
| 順序 | 照 `items` 原本的順序（新的在前），不照 `batch` 的 |
| 純度 | 不改輸入；`batch` 空、`items` 空都回 `[]` |

### 6.2 B 提示的畫面 — Full Block

```ts
export function GateTip(props: {
  toast: ToastBatch | null;
  feed: BellFeed;
  permission?: DesktopState;   // 測試用，同現在
}): ReactNode;
```

畫面上每個欄位從哪裡來：

| 欄位 | 從哪裡拿到 |
|---|---|
| 要列的幾筆 | `matchToast(toast, latest().items)`（新，6.1） |
| 每一筆的內容：色條、圓形圖示、兩格與箭頭、`of #`、標題、編號、多久以前 | 既有的 `BellRow`，吃 `NotificationItem`。欄位來源同 `specs/bell-notifications/design.md` 6.4 |
| 多久以前的「現在」 | `latest()` 回的 `now`，加 `createClock`（既有，`src/web/poll/clock.ts`）往前走，寫法同 `Bell` |
| 標題列的筆數 | 配出來的筆數（不是 `batch` 的筆數） |
| 「還有 N 筆」的 N | 配出來的筆數減 3 |
| 最下面一行 | `desktopState()`（既有，`src/web/notify/desktop.ts`）。`default` 帶按鈕、`denied` 寫說明、`granted` 不畫 |
| 打開鈴鐺 | `requestOpenBell()`（新，`openBell.ts`） |
| 點一筆標已讀 | `BellFeed.mark`（既有） |

| 規則 | 做法 |
|---|---|
| 何時畫 | `toast` 不是 null、沒被關掉、而且配出至少一筆。取資料中不畫（不佔位，不閃一個空框） |
| 何時取資料 | `toast` 變成新物件時取一次。同一個物件不重取。取到之前被新批取代，中斷舊的請求（`AbortController`），舊的回應不覆蓋新的 |
| 取資料失敗 | 不畫提示。分頁標題、桌面通知、鈴鐺紅點不受影響（第 11 節第 2 條） |
| 外框 | 白底（亮）、深灰底（暗）、圓角 14px、`box-shadow` 三層：亮 `0 1px 2px rgb(0 0 0/.06), 0 6px 16px rgb(0 0 0/.08), 0 18px 44px rgb(0 0 0/.14)`；暗 `0 1px 2px rgb(0 0 0/.4), 0 18px 44px rgb(0 0 0/.55)`。顏色用 `.bell-list` 已經在用的那組變數，沒有的才新增 |
| 位置 | 沿用現在的 `position: fixed`、右上、`z-index: 50`。`z-index` 要比鈴鐺的下拉低（現有 `TopBar.test.tsx` 有檢查，不放寬） |
| 標題列 | `role="status"`。「新通知」；兩筆以上接筆數；右邊是叉，`aria-label="關閉"`。按叉只 `setDismissed`，不呼叫 `mark` |
| 列 | 最多 3 筆 `BellRow`，`fresh` 為真：不畫未讀紫底與紫點。點一列 `feed.mark(id)` 後照連結導到詳細頁 |
| 還有 N 筆 | 超過 3 筆時是一顆按鈕，整行可點，點了呼叫 `requestOpenBell()`。不收起提示 |
| 最下面一行 | `default`：說明「控制台沒開在前面也想知道？」加「允許桌面通知」，按了 `Notification.requestPermission()`，結束後重讀 `desktopState()`。`denied`：寫現有那一行字，不帶按鈕。`granted`：不畫 |
| 長標題 | 沿用 `BellRow` 的單行截斷與 `title` |
| 動畫、聲音 | 沒有。不用 `transition`、`animation`、`@keyframes` |
| 深色 | 樣式用 `:root[data-mantine-color-scheme="dark"]`，同 `styles.css` 的其他深色規則 |
| 手機 | `width: min(420px, calc(100vw - 24px))`，同現在。內容與電腦版同一份元件 |

`BellRow` 只多一個選用屬性：

```ts
fresh?: boolean; // 預設 false。為真時不加 is-unread、不畫紫點（畫一個空的 <i />，列寬不變）
```

預設值不改鈴鐺的行為。

### 6.3 打開鈴鐺的訊號 — Summary Only

`openBell.ts` 匯出事件名與 `requestOpenBell()`，後者在 `window` 上送一個沒有資料的 `CustomEvent`。`Bell` 掛上時聽它、卸下時移除，收到就等於按了鈴鐺（已經開著就不動）。桌面版與手機版各只掛一個 `Bell`（`TopBar` 與 `MobileShell` 不會同時 render），所以不會開兩個。

## 7. Data Models

沒有新的資料模型。`ToastBatch` 只在瀏覽器裡，不進 `src/shared/model.ts`。`NotificationItem`、`NotificationPage` 沿用 #875 的。

`docs/tech-spec.md` 不改。

## 8. System Flows

```mermaid
sequenceDiagram
  participant W as useGateWatch
  participant T as GateTip
  participant F as BellFeed
  participant R as /api/notifications
  W->>T: toast（新物件）
  T->>F: latest(signal)
  F->>R: tab=all
  R-->>F: items、now
  F-->>T: items、now
  T->>T: matchToast
  T-->>T: 畫最多三筆
  T->>F: mark(id)（點一筆）
```

### 8.1 會被反覆叫的東西：多久一次 × 一次多貴

| 東西 | 多久被叫一次 | 一次做多少事 | 乘起來 |
|---|---|---|---|
| `latest()` | 只有 `toast` 變成新物件時，也就是有新的關卡或新進異常的那一輪。沒有新批 0 次；一輪最多 1 次 | server 用 `NotifyCache` 重算 `deriveNotifications`，切 20 筆序列化；不讀 GitHub | 與鈴鐺打開一次相同，只在有事發生時 |
| 出問題的比對 | 每一輪輪詢一次（首頁每 10 秒；seed 預覽可短到 0.5 秒） | 掃一遍任務，查 `place?.box`，與已知集合比 | 與 `pendingGates` 同階，記憶體內 |
| 提示的「多久以前」 | 提示開著時每 30 秒重算 | 只重畫最多三列 | 可忽略 |

「畫面上的現在」（時鐘）與「資料進來的時間」分開：時鐘只用來畫「多久以前」，不會觸發 `latest()`。

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| A 單元 | `matchToast`：待補充配 `info`、其他關卡配 `decision`、出問題配 `problem`；已處理的不配；同編號兩個關卡各配一個、不重複；配不到的不列；順序照 `items`；空輸入回 `[]`；不改輸入。`useGateWatch`：第一次讀到的異常不通知；之後新進異常有 `toast.problems`；離開再進再通知；關卡與異常同一輪在同一個 `toast`；`pendingCount`、`pendingByHandling`、`batch`、桌面通知在只有異常新到的那一輪都不變；沒有新批 `toast` 是 `null` 或沿用同一個物件。`useBellFeed.latest`：請求是 `tab=all` 且沒有 `after`；不改 `tabs`、`unread`、已讀；失敗 reject；中斷時 reject 且不寫狀態。**請求預算**：假計時器走 N 個間隔而沒有新批，`latest` 打 0 次；一個新批恰好 1 次 |
| B 單元 | 一筆、超過三筆（三列加「還有 N 筆」，N 對）、還沒允許、已拒絕、已允許各一個；標題列筆數；兩筆以上才有筆數；叉關掉且不呼叫 `mark`；取代；點一列呼叫 `mark` 且不擋導覽；點「還有 N 筆」呼叫 `requestOpenBell` 且提示還在；`Bell` 收到訊號就打開；不畫未讀紫底與紫點；取資料失敗不畫、取資料中不畫；舊的回應不覆蓋新的；沒有 `animation`、`transition`、聲音；`z-index` 比鈴鐺下拉低；樣式有亮暗兩組陰影；窄螢幕寬度上限 |
| 不變量 | `npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 照樣過。`fetch` 仍只出現在 `useBellFeed.ts`；`localStorage` 仍只出現在 `readStore.ts`；新檔案沒有 `Date.now()` 與無參數 `new Date()` |
| 驗證站 | 一筆、超過三筆、還沒允許桌面通知，各錄亮色與深色；手機窄螢幕一次；點「還有 N 筆」鈴鐺展開；按叉提示收起而鈴鐺紅點還在 |

## 10. Integration & Migration Notes

| 順序 | 說明 |
|---|---|
| 1 | A 先。只加欄位與檔案，舊的 `GateTip` 還吃 `batch`，畫面不變，CI 照綠 |
| 2 | B 後。換 `GateTip`、樣式、接線，改合約宣告 |
| 3 | 沒有資料遷移，沒有新依賴 |
| 4 | 撤回 B：`git revert` 那一筆，A 留著沒有害處 |

## 11. Open Questions / Risks

| # | 問題 | 這份設計的做法 | 影響 |
|---|---|---|---|
| 1 | 現在的提示也列「代處理」（自動通過的關卡）。鈴鐺不放它（#875），提示要跟鈴鐺一致，也符合廠主定的「跳的是等廠主決定的」 | 配不到的不列。整批都是代處理時不跳提示 | 廠主改了套餐為自動後，提示少了「代處理」那幾筆；分頁標題與桌面通知照舊算它們。**請廠主看一眼：這與 Requirement 5 第 1 條「何時出現不變」有一點出入，只限代處理那一種** |
| 2 | 取資料失敗時不畫提示 | 不畫。紅點、標題、桌面通知照舊 | 那一批不會在頁內出現，只在鈴鐺裡。不留降級版，因為兩套畫法就是 #878 要消除的東西 |
| 3 | 一批超過第一頁的 20 筆時，配不到的不列 | 照做 | 極少見。大批到時「還有 N 筆」的 N 比實際少。真的發生時鈴鐺裡看得到全部 |
| 4 | 出問題沒有桌面通知與分頁標題 | 不做 | 區網沒人看頁面時，出問題不會響。要做是另一筆，會動 `specs/gate-notify/` |
| 5 | 出問題的「從哪裡」取決於 `derive` 的算法（異常前最後一個狀態標籤）。提示照鈴鐺畫，沒有失敗次數那一格 | 沿用 `BellRow` 的「到哪裡」那一格寫 `reason`，沒有就寫「異常」 | 與原稿的「失敗 3 次」不同：#875 第 11 節第 2 條已定沒有次數資料 |
| 6 | 提示的資料等 `NotifyCache` 有這一批 | 這一批來自 `/api/poll`，而 `/api/poll` 成功就餵暫存；暫存過期時路由自己讀一次 | 無 |
| 7 | `requestOpenBell` 是 `window` 事件，不是 props | 避免改三層元件 | 測試要在有 `Bell` 掛著的環境檢查 |

## 12. Requirements Traceability

| 驗收條件 | 塊 | 第 6 節哪裡 |
|---|---|---|
| 1.1 新到等廠主決定的列出 | A、B | 6.1 `matchToast`、`useGateWatch`；6.2 何時畫 |
| 1.2 新到出問題的列出 | A、B | 6.1 出問題的新到、`matchToast`；6.2 何時畫 |
| 1.3 每一筆用鈴鐺的畫法 | B | 6.2 欄位表「每一筆的內容」；`BellRow` |
| 1.4 做完了不列 | A | 6.1 `matchToast` 只配 `decision`、`info`、`problem` |
| 1.5 點一筆連到詳細頁 | B | 6.2 列 |
| 1.6 長標題截斷 | B | 6.2 長標題 |
| 2.1 亮色白底三層陰影 | B | 6.2 外框 |
| 2.2 深色深灰底 | B | 6.2 外框、深色 |
| 2.3 手機縮窄 | B | 6.2 手機 |
| 2.4 不上未讀紫底 | B | 6.2 列；`BellRow` 的 `fresh` |
| 2.5 浮在內容上面 | B | 6.2 位置 |
| 3.1 叉收起且不標已讀 | B | 6.2 標題列 |
| 3.2 點一筆照鈴鐺規則 | B | 6.2 列 |
| 3.3 標題列寫「新通知」與筆數 | B | 6.2 標題列、欄位表 |
| 3.4 最多三筆 | B | 6.2 列 |
| 3.5 還有 N 筆 | B | 6.2 還有 N 筆、欄位表 |
| 3.6 點了打開鈴鐺 | B | 6.2、6.3 |
| 3.7 叉取代「知道了」 | B | 6.2 標題列 |
| 4.1 沒決定：按鈕 | B | 6.2 最下面一行 |
| 4.2 已拒絕：說明 | B | 6.2 最下面一行 |
| 4.3 已允許：不出現 | B | 6.2 最下面一行 |
| 4.4 按鈕只向瀏覽器要權限 | B | 6.2 最下面一行 |
| 5.1 既有保證照舊 | A、B | 6.1 不動的；第 8.1 節 |
| 5.2 沒有改 GitHub 狀態的按鈕 | B | 6.2 標題列、還有 N 筆；第 4 節 |
| 5.3 不持有憑證、不新增出站連線 | A、B | 第 4 節資安 |
| 5.4 四個指令照樣過 | A、B | 第 9 節不變量一列 |
| 5.5 沒有聲音與閃爍 | B | 6.2 動畫、聲音 |
| 6.1 預覽走得到三種情況 | B | 下面「預覽情境」 |
| 6.2 時間列在容許清單 | B | 下面「預覽情境」 |

| 塊 | 對到的驗收條件 |
|---|---|
| A | 1.1、1.2、1.4、5.1、5.3、5.4 |
| B | 1.1 至 1.3、1.5、1.6、2.1 至 2.5、3.1 至 3.7、4.1 至 4.4、5.1 至 5.5、6.1、6.2 |

每一塊都對得到驗收條件，每一條驗收條件都對得到一塊。

### 預覽情境（4.5）

現有情境「通知：新到好幾筆」（`?seed-poll-ms=2000&seed-poll-script=change:arrivals`）已經造得出「超過三筆」，不重複登記。B 要先查 `seed-poll-script` 現在支援哪些值，再決定：

| 情況 | 怎麼造 |
|---|---|
| 一筆 | 現有的 script 若能只新到一筆就沿用；不能，B 在 `.factory/contract.json` 的 `preview.scenarios` 加一列，寫明網址與 `from: specs/toast-bell-style/`。要新增 script 值時，同一塊改產生它的 seed 程式 |
| 還沒允許桌面通知 | 預覽的瀏覽器預設是 `default`，不用造。驗證站用的瀏覽器若已被設成 `granted`，在那一列註明用 `permission` 重設 |
| 出問題 | 同上：現有 script 造不出就加一列 |

`allowance` 不新增 `.bell-time` 以外的項目：提示裡的時間格用同一個 class（`BellRow` 的 `.bell-time`），已在容許清單。
