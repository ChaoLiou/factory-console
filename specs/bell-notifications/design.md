# 設計文件 — bell-notifications

來源任務：#875。需求見 `requirements.md`。畫面照 `docs/design/bell-notifications/`（名分「照做」），沒有 `ui/`。

## 1. Overview

鈴鐺從「瀏覽器記下被跳過的頁內提示」改成「server 從任務的標籤時間算出來的通知清單」。

三件事要改：

| 事 | 做法 |
|---|---|
| 資料從哪來 | server 用 `/api/poll` 已經讀回來的任務，算出通知，放在記憶體。新增一條只讀的 `GET /api/notifications`，分頁回傳。不新增 GitHub 讀取（只有關係與設定另外讀，見 6.2） |
| 已讀存哪 | 瀏覽器的 `localStorage`：一個「這個時間以前都已讀」加一份最多 200 筆的已讀編號。每次讀取時帶給 server，由 server 算「未讀」那一頁與總筆數 |
| 畫面 | 清單一頁 20 筆。每一列高度固定，所以每一頁多高不用量，DOM 裡只畫前一頁、當頁、下一頁，其他頁換成同高的空白 |

舊的「跳過的通知」整套拿掉：`skipped.ts`、`skipStore.ts` 的舊內容、`useGateWatch` 記跳過的部分、`GateTip` 的 `onDismiss`。頁內提示本身不動。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 一個純函式把任務算成通知，server 與測試共用 | 通知放進 `/api/poll`（Requirement 5 第 7 條） |
| 一條只讀路由：分頁、未讀、筆數 | 伺服器存已讀（Requirement 4 第 5 條） |
| 已讀的儲存與「未讀」判斷只有一份，前後端共用 | 工人連續失敗的次數（第 11 節第 2 條：沒有資料來源） |
| 用固定列高算出每頁高度，免量 DOM | 開著鈴鐺時自動插入新的通知（第 11 節第 4 條） |
| 預覽用網址參數造出空的、很多筆、讀取失敗 | 改頁內提示、桌面通知、分頁標題 |
| 拿掉舊的跳過紀錄 | 改 `SPEC.md` |

## 3. Boundary Commitments

| 塊 | 內容 | 依賴 | 驗證時有畫面嗎 |
|---|---|---|---|
| A 通知的型別與判斷 | `src/shared/notify.ts` 的型別、常數、`isUnread`；`src/server/notify/derive.ts` 的純函式，加測試 | 無 | 沒有。證據指向測試 |
| B 通知讀取路由 | 記憶體暫存、`/api/poll` 餵它、關係與設定的讀取、`GET /api/notifications`、預覽用的 `seed-notify`、初始資料補齊、請求預算測試 | A | 沒有畫面。證據指向測試與對路由的請求 |
| C 瀏覽器端資料層 | 已讀的儲存、分頁讀取的 hook、三頁視窗與位移的純函式、按日分組，加測試 | A | 沒有。證據指向測試 |
| D 清單畫面 | `Bell` 重寫、每一列、樣式（亮暗、手機）、圖示、接線、拿掉舊的跳過紀錄、合約宣告 | B、C | 有 |

B 與 C 都只要 A，兩塊可以並行。D 等 B 與 C 合併，因為畫面要錄的資料與 hook 都在它們裡面。

## 4. Architecture

```mermaid
flowchart LR
  P[/api/poll/] --> F[feed 餵暫存]
  F --> N[(NotifyCache 記憶體)]
  R[/api/notifications/] --> N
  N --> V[derive 純函式]
  RL[關係與設定] --> V
  H[useBellFeed] --> R
  H --> S[readStore localStorage]
  H --> W[pagesWindow 純函式]
  W --> B[Bell 畫面]
```

| 節點 | 說明 |
|---|---|
| P | 已有。算完任務後多呼叫一次 `feed`，不改回應 |
| F | 把這一輪的任務交給 `NotifyCache`，記下時間 |
| N | 只在行程記憶體裡，重啟就沒了。沒有檔案、沒有資料庫 |
| R | 新增，只有 GET。讀 N，必要時重算 |
| V | 純函式：任務與關係與設定進去，通知清單出來 |
| H | 瀏覽器側唯一打 R 的地方 |
| S | 瀏覽器側唯一碰 `localStorage` 的檔案 |
| W | 純函式：捲動位置進去，要畫哪幾頁、每頁上方留多高出來 |

**為什麼 server 算，不是瀏覽器算。** 瀏覽器只有 `/api/poll` 的任務，不含關閉很久的；而且 Requirement 3 第 5 條要「算全部未讀」，資料不能只在已讀進來的幾頁裡。

**為什麼已讀交給 server 判，不是 server 只回全部。** 「未讀」分頁要一頁一頁讀，每頁都是未讀（Requirement 3 第 3 條）。server 分頁就得知道哪些已讀。做法是請求帶「基準時間」與「已讀編號」，server 照同一個 `isUnread` 過濾。已讀本身不離開瀏覽器的儲存，也不寫進 server（請求只是讀取參數，server 不記）。

**資安與不變量。** 路由只有 GET，不送 GitHub 事件，不新增出站連線。請求參數全部驗證格式（6.2）。已讀紀錄只含編號與時間。不碰憑證，不動 CSP，不加依賴。

## 5. File Structure Plan

| 路徑 | 動作 | 塊 |
|---|---|---|
| `src/shared/notify.ts` | 新增。型別、`NOTIFY_PAGE_SIZE`、`NOTIFY_WINDOW_DAYS`、`READ_IDS_MAX`、`isUnread`、`idPattern`、`parseCursor` | A |
| `src/shared/notify.test.ts` | 新增 | A |
| `src/server/notify/derive.ts` | 新增。`deriveNotifications` | A |
| `src/server/notify/derive.test.ts` | 新增 | A |
| `src/server/notify/cache.ts` | 新增。`NotifyCache`：`feed`、`events`、新鮮度 | B |
| `src/server/notify/cache.test.ts` | 新增 | B |
| `src/server/notify/context.ts` | 新增。讀關係與設定、記憶體暫存（6.2） | B |
| `src/server/notify/seed-scenario.ts` | 新增。`seed-notify` 的四種情況，只有 seed 模式才讀 | B |
| `src/server/routes/notifications.ts` | 新增。`registerNotificationRoutes` | B |
| `src/server/routes/notifications.test.ts` | 新增。含請求預算 | B |
| `src/server/routes/poll.ts` | 改。成功時呼叫 `feed`；多收一個 `cache` | B |
| `src/server/app.ts` | 改。建 `NotifyCache`，傳給 poll 與新路由 | B |
| `seed/` | 改，只在默認初始資料算不出四類各至少一筆時。實作先跑 `deriveNotifications` 對 `seed/` 看，缺的類別補任務與標籤時間，時間落在 `seed/now.txt` 往前 30 天內 | B |
| `scripts/seed-verify.mjs` 或它現在的位置 | 改。多檢查四類通知各至少一筆 | B |
| `src/web/notify/readStore.ts` | 新增。`ReadState`、讀、寫、標一筆、全部標成已讀、清舊 key | C |
| `src/web/notify/readStore.test.ts` | 新增 | C |
| `src/web/notify/useBellFeed.ts` | 新增。兩個分頁各自的分頁讀取，加計數輪詢 | C |
| `src/web/notify/useBellFeed.test.tsx` | 新增。含請求預算 | C |
| `src/web/notify/pagesWindow.ts` | 新增。`pageOffsets`、`windowFor`、`anchorDelta` | C |
| `src/web/notify/pagesWindow.test.ts` | 新增 | C |
| `src/web/notify/groupByDay.ts` | 新增。今天、昨天、日期 | C |
| `src/web/notify/groupByDay.test.ts` | 新增 | C |
| `src/web/notify/Bell.tsx` | 改寫 | D |
| `src/web/notify/BellRow.tsx` | 新增。一列 | D |
| `src/web/notify/Bell.test.tsx` | 改寫 | D |
| `src/web/icons/index.ts` | 改。加「做完了」用的圖示；新增的 `Where` 對圖示的函式 | D |
| `src/web/styles.css` | 改。`.bell-*` 重寫，亮暗 | D |
| `src/web/mobile/mobile.css` | 改。`.m-header .bell-list` 改成占滿寬 | D |
| `src/web/mobile/MobileShell.tsx` | 改。鈴鐺不再收 `skipped`，掛紅點 | D |
| `src/web/nav/TopBar.tsx` | 改。同上 | D |
| `src/web/Shell.tsx`、`src/web/App.tsx` | 改。拿掉 `skipped`、`onDismiss` 的傳遞 | D |
| `src/web/notify/useGateWatch.ts` | 改。拿掉 `skipped`、`dismiss`、`record` 與時鐘 | D |
| `src/web/notify/GateTip.tsx` | 改。拿掉 `onDismiss` | D |
| `src/shared/skipped.ts`、`.test.ts` | 刪 | D |
| `src/web/notify/skipStore.ts`、`.test.ts` | 刪（新的儲存在 `readStore.ts`） | D |
| `.factory/contract.json` | 改。`preview.scenarios` 換掉舊的「鈴鐺：紀錄有幾筆」那一列，加三列；`allowance` 加一項 | D |

`useGateWatch.test.tsx`、`GateTip.test.tsx`、`Shell.test.tsx`、`TopBar.test.tsx`、`mobile.test.tsx`、`subtask.test.tsx`、`contract.test.ts`、`scenarios.test.ts` 裡寫到跳過紀錄與舊鈴鐺的案例，由 D 一起改成新行為或刪掉；不寫成「測試改不動所以留著」。

任務內文要寫明：D 改 `.factory/contract.json` 的 `preview.scenarios` 與 `allowance`（4.5）。

## 6. Components & Interfaces

### 6.1 A 通知的型別與判斷 — Full Block

```ts
export type NotifyKind = "decision" | "info" | "problem" | "done";

// 從哪裡、到哪裡。box 是產線圖框；closed 是「做完了」。
export type Where = { type: "box"; box: Box } | { type: "closed" };

export interface NotificationItem {
  id: string;                  // `${number}.${key}.${epochSec}`
  number: number;
  title: string;
  kind: NotifyKind;
  level: SeverityLevel | null; // Task.severity.level
  from: Where;
  to: Where;
  reason: string | null;       // problem 才有：Line.anomaly_reasons 的第一條
  at: string;                  // ISO 8601
  handled: { to: Where; at: string } | null;
}

export const NOTIFY_PAGE_SIZE = 20;
export const NOTIFY_WINDOW_DAYS = 30;
export const READ_IDS_MAX = 200;

export interface ReadState { base: string; ids: readonly string[] }

export function isUnread(item: Pick<NotificationItem, "id" | "at" | "handled">, read: ReadState): boolean;
```

`isUnread` 規則：`handled !== null` 不是未讀；`at <= base` 不是未讀（字典序比 ISO，同為 UTC）；`id` 在 `ids` 裡不是未讀；其餘是未讀。前後端用同一份。

`id` 的 `key` 是 `spec`、`review`、`verify`、`decide`、`info`、`problem`、`done` 之一。同一筆任務同一秒兩個關卡也不撞。

`deriveNotifications(input): NotificationItem[]` 在 `src/server/notify/derive.ts`：

```ts
interface DeriveInput {
  tasks: readonly Task[];
  now: string;
  table: DispatchTable;                       // LineContext.table，既有
  parentOf: (n: number) => number | null | "unknown";
  handling: HandlingCtx;                      // 既有型別，shared/handling.ts
}
```

| 規則 | 行為 |
|---|---|
| 範圍 | `at` 在 `now` 往前 30 天內才留（Requirement 1 第 5 條）。邊界那一刻算在內 |
| 等廠主決定 | 這筆任務的 `label_events` 裡，狀態標籤被貼上而且落在三個關卡之一：`fac-needs-spec`（規格關卡）、`fac-in-pr` 與 `fac-review-clean`／`fac-review-flagged` 同時在（審查關卡）、`fac-evidence`（驗證關卡）；或 `fac-needs-decision`（待裁決）。`kind` 是 `decision`。判「同時在」要重播標籤，見下一列 |
| 待補充 | `fac-needs-info` 被貼上。`kind` 是 `info` |
| 重播標籤 | 把 `label_events` 由舊到新重播出每一刻的狀態標籤集合。`from` 是這個事件**之前**那一刻的狀態標籤對到的 `Box`（多個取最後貼上的那個；沒有就是「入口」）；`to` 是這個事件的關卡或停靠框 |
| 自動通過的關卡 | 三個關卡，而且 `taskHandling(task, handling) === "auto"`，不放（第 1 條第 3 款）。待裁決與待補充一律放（`handling.ts` 的 `ALWAYS_OWNER`） |
| 出問題 | 任務開著而且 `place.box === "異常"`：一筆，`at` 是這筆任務最後一個 `label_events` 的時間（沒有就用 `now`），`from` 是異常前最後一個狀態標籤的框，`to` 是 `{ box: "異常" }`，`reason` 是 `Line.anomaly_reasons[0] ?? null`。離開異常之後這一筆就不存在（第 11 節第 3 條） |
| 做完了 | `state === "closed"` 而且有 `closed_at`。`parentOf(number)` 是數字（子任務）就不放；`"unknown"`（關係讀不到）也不放；`null` 才放。`from` 是關掉前最後一個狀態標籤的框，`to` 是 `{ type: "closed" }` |
| 已處理 | 只有 `decision` 與 `info`。同一個關卡標籤之後被撕掉：`handled.at` 是撕掉的時間，`handled.to` 是撕掉之後貼上的下一個狀態標籤的框；那一筆任務關掉了就是 `{ type: "closed" }`；撕掉而沒有下一個，用「入口」 |
| 換站、子任務做完 | 不產生（Requirement 1 第 2、4 條） |
| 排序 | `at` 新的在前；同時間 `id` 字典序大的在前。結果是完整清單，分頁由路由切 |
| 純度 | 不讀時鐘、不碰網路、不改輸入 |

`Where` 的 `box` 型別就是 `src/shared/model.ts` 的 `Box`，沒有新值。狀態標籤對 `Box`：站由 `labelStation(table, label)` 與 `table.nodeOf`（`src/server/line/table.ts`）決定，關卡與停靠框由上面的規則決定。這一份對照寫在 `derive.ts`，不另外抄一份派工表。

`parseCursor(raw)`：格式 `<ISO>|<id>`，不合格回 `null`。`idPattern` 是 `/^\d+\.(spec|review|verify|decide|info|problem|done)\.\d+$/`。

### 6.2 B 通知讀取路由 — Full Block

碰請求參數，也決定機器成本，所以寫到邊界條件。

`GET /api/notifications`

| 參數 | 規則 |
|---|---|
| `tab` | 必填。`unread`、`all` 或 `count`。其他回 400 |
| `after` | 選填。游標。`parseCursor` 不合格回 400。給了就只回排在這個游標後面的 |
| `base` | 選填。ISO 8601，`Date.parse` 讀不懂回 400。沒給就當 `"1970-01-01T00:00:00.000Z"`（全部都比它新，等於沒有基準） |
| `read` | 選填。逗號分開的編號。每一個要過 `idPattern`；超過 `READ_IDS_MAX` 筆回 400；整條查詢字串超過 8 KB 回 414 |
| 其他參數 | 忽略。`seed-notify` 只有 seed 模式才讀 |

回應：

```ts
interface NotificationPage {
  now: string;                 // 這一次算的時間
  items: NotificationItem[];   // count 時是 []
  next: string | null;         // 下一頁的游標；沒有就 null
  unread: number;              // 全部未讀的筆數（含還沒讀進來的），每種 tab 都帶
  total: number;               // 30 天內全部的筆數
}
```

| 規則 | 行為 |
|---|---|
| 一頁 | `NOTIFY_PAGE_SIZE` 筆，由 server 定，請求不能改 |
| `unread` 分頁 | 先用 `isUnread(item, {base, ids})` 過濾，再切頁。每頁都是未讀 |
| `all` 分頁 | 不過濾 |
| `count` | 不切頁，`items` 是空陣列，不序列化清單 |
| 游標穩定 | 游標是上一頁最後一筆的 `at|id`，不是第幾頁。上面有新通知進來，下一頁照樣接得上 |
| 失敗 | 讀不到資料回 502，文字是 `讀取失敗：` 加原因，不含路徑與憑證；同 `/api/poll` |
| 沒有 `reader` 或 `line` | 404，同 `/api/poll` |
| 標頭 | `Cache-Control: no-store` |
| 方法 | 只有 GET。不接 POST |

`NotifyCache`（`cache.ts`）：

```ts
interface NotifyCache {
  feed(input: { now: string; tasks: readonly Task[] }): void;
  fresh(now: string): { now: string; tasks: readonly Task[] } | null; // 超過 30 秒回 null
}
```

| 情況 | 行為 |
|---|---|
| `/api/poll` 成功 | 呼叫 `feed`。**失敗不餵**，舊的留著 |
| 路由被叫 | `fresh` 有就用；沒有（還沒輪詢過、超過 30 秒）就自己跑一次 `lightRead`（同 poll 用的那一個，同一個 `memo`）再 `feed` |
| 同時兩個路由請求都發現過期 | 共用同一個進行中的 Promise，只讀一次 |
| 算清單 | 每次請求用 `deriveNotifications` 重算，不存算出來的清單。成本見第 8 節 |

關係與設定（`context.ts`）：

| 項目 | 做法 |
|---|---|
| 設定 | `readSettings(reader)`（既有，`src/server/settings/read.ts`）。暫存 5 分鐘。讀失敗當 `null`，`handlingOf` 在 `null` 時回 `owner`，就是全部放 |
| 主任務 | 只對**需要的任務**問：關掉的、30 天內關的任務（判子任務），以及帶三個關卡標籤的開著的任務（`effective` 要主任務的 `gate_labels`）。用 `readRelations`（既有，`src/server/routes/read.ts`）。關掉的任務結果存到重啟；開著的存 5 分鐘 |
| 關係讀失敗 | 那一筆的 `parentOf` 回 `"unknown"`，6.1 的規則處理 |
| 出站連線 | 只用 `reader` 既有的方法，不新增（Requirement 7 第 2 條） |

`seed-notify`（只有 `source === "seed"` 才讀，github 模式連看都不看，同 `seed-fail`）：

| 值 | 行為 |
|---|---|
| `empty` | 清單回 `[]`，`unread` 與 `total` 是 0 |
| `many` | 在算出來的清單後面接 130 筆合成的：編號循環用 `seed/` 裡的任務，四類輪流，每 20 分鐘一筆往回排，全部在 30 天內，標題照 `seed/` 的任務標題。決定性的，不用隨機。其中前 12 筆（最新）是未讀，其餘是已處理的，這樣「未讀」分頁有幾頁，「全部」分頁有七頁 |
| `fail` | 任何 `tab` 回 502，`SIM_FAIL` |
| `fail-next` | 沒有 `after` 的請求照常；有 `after` 的回 502 |
| 其他 | 當沒給 |

合成的那 130 筆的 `now` 對齊 `seed/now.txt`，不讀真實時鐘。

### 6.3 C 瀏覽器端資料層 — Full Block

`readStore.ts`：

```ts
export const READ_KEY = "console-bell-read-v2";
export function readState(now: string): ReadState;               // 沒有、壞了：當第一次，base 是 now
export function writeState(s: ReadState): void;                  // 滿了、被關掉：吞掉
export function markRead(s: ReadState, id: string, now: string): ReadState;
export function markAllRead(s: ReadState, serverNow: string): ReadState;
export function dropOldKeys(): void;                             // 只呼叫 removeItem，不讀值
```

| 規則 | 行為 |
|---|---|
| 第一次（Requirement 4 第 6 條） | 沒有值、`JSON.parse` 丟錯、形狀不對、`localStorage` 丟錯：`base = now`，`ids = []`，寫一次。`now` 是 `Console.now`（server 給的），不是瀏覽器的時鐘。所以第一次打開時已有的通知都在 `base` 以前 |
| 形狀 | `{ base: string; ids: string[] }`。`base` 要能被 `Date.parse` 讀；每個 `ids` 都過 `idPattern`；任何一個不合法整份當第一次，不留一半 |
| `markRead` | 加進 `ids`。超過 `READ_IDS_MAX` 從最舊的那端切掉。同一個編號不重複。順便丟掉 `at` 超過 30 天的編號（編號最後一段是秒數，比 `now` 往前 30 天早的丟掉） |
| `markAllRead` | `base` 設成 server 回的 `now`，`ids` 清空。不用瀏覽器時鐘，也不用清單裡最新那一筆，因為還沒讀進來的那幾頁也要算（Requirement 4 第 2 條） |
| 打開、切分頁、捲動 | 不呼叫任何一個寫的函式（Requirement 4 第 3 條） |
| 舊 key | `dropOldKeys` 對 `console-skipped-gates` 與 `console-bell-seen` 呼叫 `removeItem`，**不讀值**（Requirement 4 第 7 條），在第一次寫新 key 時呼叫一次 |
| 內容 | 只有時間與編號，不含憑證（第 9 條）。大小上限是 200 個編號 |

`useBellFeed`：

```ts
export type PageState =
  | { phase: "loading" }                                // 第一頁還沒回來
  | { phase: "failed"; reason: string }                 // 第一頁失敗
  | { phase: "ready"; pages: NotificationItem[][]; next: string | null; more: "idle" | "loading" | "failed" };

export interface BellFeed {
  unread: number | null;                 // 還沒回來是 null，鈴鐺不亮
  read: ReadState;
  tabs: { unread: PageState; all: PageState };
  open(): void; close(): void;           // 開鈴鐺時重讀兩個分頁的第一頁；關掉時丟掉頁資料，只留 unread 與 read
  loadNext(tab: "unread" | "all"): void; // 當頁快到底時叫
  retry(tab: "unread" | "all", scope: "first" | "next"): void;
  mark(id: string): void;
  markAll(): void;
}
```

| 規則 | 行為 |
|---|---|
| 計數輪詢 | 鈴鐺關著：每一個輪詢間隔（`POLL_INTERVAL_MS`；seed 模式讀 `seed-poll-ms`，同 `useGateWatch`）送一次 `tab=count`。帶 `base` 與 `read`。回來更新 `unread` |
| 打開 | 不送 `count`（計數輪詢停）。只送兩個第一頁：先送當下分頁，另一個分頁切過去才送 |
| 一頁 | 每一個 `loadNext` 一次請求；`more !== "idle"` 或 `next === null` 時不送。游標用上一回的 `next` |
| 失敗 | 第一頁失敗：`phase: "failed"`。下一頁失敗：`more: "failed"`，已讀進來的頁留著 |
| 重試 | `retry` 只重送失敗的那一個，不重送已經成功的 |
| 標一筆 | `mark(id)` 寫儲存，`unread` 先減一（最少 0），畫面上那一筆立刻變已讀；下一次計數回來以 server 為準 |
| 全部標成已讀 | `markAll()` 用最近一次回應的 `now`；`unread` 設 0；已讀進來的每一筆畫成已讀 |
| 取消 | 關掉鈴鐺時中斷還在飛的請求（`AbortController`）。回來的舊回應不覆蓋新的（用請求序號比） |

`pagesWindow.ts` — 純函式，**不讀 DOM**：

```ts
export const ROW_H = 56;         // 一列高度（px），CSS 的 --bell-row-h 同一個值
export const HEAD_H = 28;        // 一個日期標題的高度，--bell-head-h
export const FOOT_H = 40;        // 清單底端「讀取中」或「失敗」那一列，--bell-foot-h

export interface PageLayout { top: number; height: number; heads: number }

// pages 是每頁的 items。標題在日期換的那一列之前出現，跨頁時看上一頁最後一筆。
export function pageOffsets(pages: readonly (readonly { at: string }[])[], dayKey: (at: string) => string): PageLayout[];

// 捲動位置與視窗高度進去，目前頁與要畫的頁出去。
export function windowFor(layout: readonly PageLayout[], scrollTop: number, viewportH: number): { current: number; render: number[] };

// 一頁被拿掉或放回前後，要補多少 scrollTop。固定列高時是 0；有量到不同時才不為 0。
export function anchorDelta(before: number, after: number, pageIsAboveViewport: boolean): number;
```

| 規則 | 行為 |
|---|---|
| 頁高 | `n * ROW_H + heads * HEAD_H`。不量 DOM，所以拿掉一頁換成同高的空白，捲動位置不動（Requirement 5 第 6 條） |
| 目前頁 | 視窗**上緣**落在哪一頁 |
| 要畫的頁 | `current - 1`、`current`、`current + 1`，只含存在的。最多三個（第 4 條） |
| 其他頁 | 一個 `height` 等於該頁高度的空 `<div>`，沒有子節點 |
| 要讀下一頁 | 視窗下緣到最後一頁底端不到 `5 * ROW_H`，而且 `next !== null`，才叫 `loadNext`（第 2 條）。最後一頁還沒到那一步就不叫 |
| 日期標題 | 由 `dayKey(at)` 變了就多一個。同一頁內與跨頁都用同一條規則 |
| 邊界 | 零頁：`render: []`。一頁：`current: 0`。`viewportH` 為 0（還沒量到）：當成 `current: 0` |
| 錨點補償 | 列高固定，理論上補償是 0。保留 `anchorDelta` 是因為字型載入前後，列高若與 `ROW_H` 不同，D 用它補；補償只在「那一頁在視窗上方」時才做 |

`groupByDay.ts`：`dayKey(at, tz)` 回 `YYYY-MM-DD`（本地時間）；`dayLabel(key, nowKey)` 回「今天」「昨天」或 `M 月 D 日`。`now` 用 server 給的，不讀瀏覽器的時鐘。只用帶參數的 `new Date(iso)`，不用 `Date.now()` 或無參數的 `new Date()`。

### 6.4 D 清單畫面 — Full Block

`Bell({ feed }: { feed: BellFeed })`。`useBellFeed` 只在 `App` 呼叫一次，結果經 `Shell` 傳給 `TopBar` 與 `MobileShell`，手機與電腦同一份，不會各打一次請求。

畫面上每個欄位從哪裡來：

| 欄位 | 從哪裡拿到 |
|---|---|
| 紅點 | `BellFeed.unread`（新，6.3）。`> 0` 才畫；`null` 不畫；沒有數字（Requirement 3 第 4 條） |
| 「未讀」分頁上的筆數 | `BellFeed.unread` |
| 分頁 | `BellFeed.tabs`（新） |
| 日期標題 | `groupByDay.dayLabel`（新） |
| 左邊色條 | `NotificationItem.level`（新，6.1），顏色沿用產線圖卡片的等級色（`SeverityLevel` 既有）。`null` 用中性色 |
| 圓形圖示 | `NotificationItem.kind`（新）。`decision` 紫色人像、`problem` 紅色叉、`done` 綠色勾；`info` 用 `decision` 的樣式 |
| 從哪裡、到哪裡 | `NotificationItem.from`、`.to`（新）。`type: "box"` 用 `BoxIcon[box]`（既有，`src/web/icons/index.ts:111`）；`type: "closed"` 用新增的「做完了」圖示。文字是 `Box` 的名稱 |
| 失敗那一格 | `NotificationItem.reason`（新）。`null` 時寫「異常」 |
| 編號與連結 | `NotificationItem.number`；連結 `#/task/<編號>` |
| `of #主任務` | `useSubtask({ number, title })`（既有，`src/web/relations/SubtaskContext.tsx`）與 `OfParent`（既有）。寫法同 #794。關係還沒讀回來就不畫，不擋整列 |
| 標題 | `useSubtask(...).shown`；空字串寫「（沒有標題）」 |
| 多久以前 | `NotificationItem.at` 與最近一次回應的 `now`，加 `createClock`（既有，`src/web/poll/clock.ts`）往前走。每 30 秒重算一次 |
| 完整本地時間（停上去） | `NotificationItem.at`，`title` 屬性，用 `toLocaleString`。時間那一格 `className="bell-time"` |
| 未讀紫點 | `isUnread(item, BellFeed.read)`（新，共用） |
| 變灰、後面接去哪 | `NotificationItem.handled`（新） |
| 第一頁骨架、讀取中、失敗、空的 | `PageState.phase`、`.more`（新） |

| 規則 | 做法 |
|---|---|
| 按鈕 | `aria-label="通知"`、`aria-haspopup="true"`、`aria-expanded`。紅點是 `aria-hidden`，旁邊 `visually-hidden` 寫「有未讀」（沿用現在的寫法） |
| 收起 | 再按鈴鐺、按元件以外（`mousedown` 與 `touchstart`）、按 Esc（焦點回按鈕）、按關閉鈕（Requirement 3 第 7 條）。收起時呼叫 `close()` |
| 浮著 | `position: absolute`，`z-index` 不低於現在 `.bell-list` 的值。不改其他元素的寬高（第 8 條） |
| 列表 | 一個固定高度的捲動容器（桌面 `min(560px, 100vh - 96px)`）。裡面依 `pagesWindow` 畫：要畫的頁是真的列，其他頁是空白 `<div style="height">`。`data-pages` 寫目前畫著的頁數、`data-page-indexes` 寫它們的索引（Requirement 8 第 3 條）。每一頁的根節點有 `data-page="<索引>"` |
| 一列 | 固定高度 `--bell-row-h`，一整列是一個連結。第一行：從哪裡、箭頭、到哪裡（兩格各帶圖示，到哪裡上色加粗，從哪裡灰色）。第二行：`#編號`、`of #主任務`、標題（單行截斷，`title` 屬性放全文）。右邊：未讀紫點、多久以前。已處理的整列變灰，第一行後面多一格「→ 去了哪裡」 |
| 點一列 | 呼叫 `feed.mark(id)`，然後照連結導到詳細頁。不呼叫 `preventDefault` 擋導覽 |
| 「全部標成已讀」 | 標題列右邊一顆按鈕。呼叫 `feed.markAll()`。沒有未讀時 `disabled` |
| 手機 | `.m-header .bell-list` 改成 `position: fixed`，`left: 0; right: 0`，頂端接在 `.m-header` 底下。內容與電腦版同一份元件，不分兩套 |
| 動畫 | 沒有，與提示一致。不用 `transition`、`animation` |
| 順序與焦點 | 一般連結列，Tab 走得到每一個畫著的列。虛擬的空白頁沒有焦點 |

D 同時做的事：

| 事 | 內容 |
|---|---|
| 拿掉舊的 | 第 5 節那幾個檔案與 `useGateWatch` 的 `skipped`、`dismiss`、`record`、時鐘。`useGateWatch` 其餘行為（`pendingCount`、`batch`、桌面通知、分頁標題）一個字不動 |
| 合約宣告 | `preview.scenarios` 換掉「鈴鐺：紀錄有幾筆」那一列，加三列（見下）。`allowance` 加一項 |

`preview.scenarios` 三列：

| `name` | `how` | `from` |
|---|---|---|
| 鈴鐺：沒有通知 | `seed` 模式，網址加 `?seed-notify=empty`，開鈴鐺：兩個分頁都寫空的 | `specs/bell-notifications/` |
| 鈴鐺：超過三頁 | `seed` 模式，網址加 `?seed-notify=many`，開鈴鐺，在「全部」分頁一路捲到底再捲回頂端。`data-pages` 最多是 3 | `specs/bell-notifications/` |
| 鈴鐺：讀取失敗 | `seed` 模式，網址加 `?seed-notify=fail`（第一頁失敗）或 `?seed-notify=fail-next`（捲到第二頁失敗），開鈴鐺 | `specs/bell-notifications/` |

「預設有幾筆」不用另外登記：不加參數就是 `seed/` 算出來的。

`allowance` 加一項：`selector` `.bell-foot-loading`，理由「清單底端『讀取中』那一列只在讀的那一刻出現，驗證站截圖的時間點不同，有時有、有時沒有」。既有的 `.bell-time` 留著，它現在是每一列的多久以前。

## 7. Data Models

沒有新的資料模型寫進 `src/shared/model.ts`。`NotificationItem`、`NotificationPage`、`ReadState` 在 `src/shared/notify.ts`，不是 server 算好的任務形狀，而是一條新路由的回應。

`docs/tech-spec.md` 的資料模型表不改：它列的是 `src/shared/model.ts` 的模型。

瀏覽器裡 `localStorage` 的 key：新增 `console-bell-read-v2`，值是 `{ base, ids }` 的 JSON；移除 `console-skipped-gates` 與 `console-bell-seen`。沒有版本欄位，key 名裡的 `v2` 就是版本；形狀改了就換 key。

## 8. System Flows

```mermaid
sequenceDiagram
  participant B as Bell
  participant H as useBellFeed
  participant S as readStore
  participant R as /api/notifications
  participant C as NotifyCache
  B->>H: 掛上
  H->>S: readState(Console.now)
  loop 每個輪詢間隔，鈴鐺關著
    H->>R: tab=count、base、read
    R->>C: fresh
    R-->>H: unread
  end
  B->>H: 開鈴鐺
  H->>R: tab=unread、base、read
  R-->>H: items、next、unread
  B->>H: 捲到接近底端
  H->>R: tab、after、base、read
  R-->>H: 下一頁
  B->>H: 點一列
  H->>S: markRead
```

| 步驟 | 說明 |
|---|---|
| 1 | 掛上時讀儲存。沒有值就用 `Console.now` 當 `base`：此刻以前的通知都算已讀 |
| 2 | 關著時只問筆數，不取清單 |
| 3 | 打開才取第一頁；每次捲到才取下一頁 |
| 4 | 點一列只寫瀏覽器儲存，不送請求，之後計數那一輪才讓 server 照新的已讀重算 |

### 8.1 會被反覆叫的東西：多久一次 × 一次多貴

| 東西 | 多久被叫一次 | 一次做多少事 | 乘起來 |
|---|---|---|---|
| 瀏覽器的計數請求 | 鈴鐺關著，每 10 秒一次（seed 的預覽可短到 0.5 秒） | server 用 `NotifyCache` 的任務重算 `deriveNotifications`，掃全部任務的標籤事件，再數未讀；不讀 GitHub | 一個行程每 10 秒多一次記憶體內的掃描，約幾百個任務 × 每個十幾個事件 |
| `deriveNotifications` | 每一個通知請求一次 | 同上，O(任務 × 標籤事件) | 同上 |
| 暫存過期的自讀 | 只有 30 秒內沒有 `/api/poll` 餵它時 | 一次 `lightRead`，與 poll 同一個 `memo` | 最多每 30 秒一次，多半是 0 |
| 關係讀取 | 每一筆需要的任務第一次 | `readRelations`，關掉的存到重啟，開著的存 5 分鐘 | 啟動後第一次最多幾十次呼叫，之後每 5 分鐘只重讀開著而且帶關卡標籤的那幾筆 |
| 設定讀取 | 每 5 分鐘 | 兩個預設分支檔案 | 每 5 分鐘兩次 |
| 頁請求 | 使用者捲到才發生，一頁一次 | 同計數，外加切出 20 筆序列化 | 使用者操作的速度 |

`deriveNotifications` 的輸出不存。理由：任務變了（貼了標籤）要立刻反映，算比快取失效簡單，而且掃描是記憶體內的。若量到太慢，列進第 11 節，不在這一塊預先優化。

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| A 單元 | `isUnread`：已處理不是未讀、基準以前不是、編號在已讀裡不是、其餘是；邊界 `at === base`。`deriveNotifications`：四類各一筆；換站不產生；自動通過的關卡不放，待裁決與待補充永遠放；子任務做完不放、主任務與獨立任務放、關係 `"unknown"` 不放；30 天邊界（剛好 30 天算在內、多一秒不算）；`from` 取事件之前一刻（沒有時是入口）；已處理的 `handled.to` 是下一個框或 `closed`；問題只在還在異常時存在；同一秒兩個關卡 `id` 不撞；不改輸入；空任務回空 |
| B 單元 | 路由：`tab` 不合法 400、`after` 不合格 400、`read` 超過 200 筆 400、編號格式不合 400、查詢字串過長 414、`base` 讀不懂 400；`unread` 每頁都是未讀；`count` 的 `items` 是空；游標在上面新增一筆之後下一頁不重複不遺漏；`total` 與 `unread` 算全部；`seed-notify` 四個值與 github 模式忽略它；讀取失敗 502 且文字不含路徑；`cache`：`feed` 後 `fresh`、30 秒後回 `null`、失敗不餵、兩個請求同時只讀一次。**請求預算**：用假的 `reader` 數呼叫次數，連續打 20 次 `count` 且暫存新鮮時 `reader` 呼叫 0 次；暫存過期連打 20 次只讀 1 次。`seed:verify`：四類各至少一筆 |
| C 單元 | `readStore`：第一次（沒有值、壞 JSON、形狀不對、`getItem` 丟錯）`base` 是傳進來的 `now`；`setItem` 丟錯不丟出去；`markRead` 去重、超過 200 筆切掉最舊的、丟掉超過 30 天的；`markAllRead` 的 `base` 是 server 的 `now` 且 `ids` 清空；打開、切分頁不寫儲存；只出現兩個新 key 與兩個舊 key 的 `removeItem`，舊值沒被讀。`pagesWindow`：頁高等於列數乘列高加標題；跨頁標題；零頁、一頁、`viewportH` 為 0；任何捲動位置 `render.length <= 3` 且含 `current`；拿掉一頁換空白，後面每一頁的 `top` 不變。`groupByDay`：今天、昨天、更早；跨午夜。`useBellFeed`：關著只打 `count`；開了只打第一頁；`next === null` 不打；下一頁失敗已讀進來的留著；`retry` 只重送失敗的；舊回應不覆蓋新的；關掉時中斷。**請求預算**：假計時器走 N 個間隔，關著恰好 N 次 `count`；開著捲過 5 頁恰好 5 次頁請求，沒有 `count` |
| D 單元 | 空的兩種文字；骨架；失敗與「重試」；一列的每個欄位與連結；`of #` 只在關係讀回來時出現；長標題單行截斷且有 `title`；已處理變灰且多一格；紫點只在未讀；點一列呼叫 `mark` 且不擋導覽；打開、切分頁、捲動不呼叫 `mark`；「全部標成已讀」；沒有未讀時 `disabled`；收起的四種方式；`data-pages` 在 130 筆的資料上捲到底再捲回，每個時刻 `<= 3`；列高與 CSS 的 `--bell-row-h` 同值；樣式沒有 `animation`、`transition`；手機的 `.bell-list` 左右貼邊 |
| 不變量 | `npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 照樣過。新檔案原始碼沒有 `Date.now()` 與無參數 `new Date()`、沒有 `document.cookie`、`sessionStorage`；`localStorage` 只出現在 `readStore.ts`；`fetch` 只出現在 `useBellFeed.ts`；路由檔沒有 `app.post` |
| 驗證站 | 預設：鈴鐺有紅點，打開停在「未讀」，四類至少看到幾類。`empty`：兩個分頁各寫空的。`many`：「全部」分頁捲到底再捲回，`data-pages` 最多 3，捲動位置沒有跳。`fail`：寫失敗與「重試」。`fail-next`：捲到第二頁，已讀進來的還在，底端寫失敗。手機版（窄螢幕）：展開占滿寬。亮暗各錄一次 |

## 10. Integration & Migration Notes

| 順序 | 說明 |
|---|---|
| 1 | A 先。它只加檔案，什麼都不接，CI 照綠 |
| 2 | B 與 C 在 A 之後，可以並行。B 加路由與 `feed` 呼叫，**不改任何畫面**；C 加檔案，沒有東西 import 它們。合併後畫面都不變，CI 照綠 |
| 3 | D 最後。它把 `Bell` 換成新的、拿掉舊的跳過紀錄、改合約宣告。合併的那一刻舊紀錄就不再被讀 |
| 4 | 沒有資料遷移。舊的 `localStorage` key 在第一次寫新 key 時被 `removeItem`，不讀 |
| 5 | 沒有新依賴 |
| 6 | 撤回 D：把 `Bell` 換回舊版需要還原被刪的檔案，用 `git revert` 那一筆；B 與 C 留著沒有害處 |

## 11. Open Questions / Risks

| # | 問題 | 這份設計的做法 | 影響 |
|---|---|---|---|
| 1 | 規格關卡有三道核准，但 GitHub 上只有一個 `fac-needs-spec` 標籤事件。第二、三道不會各有一筆通知 | 只在標籤被貼上那一刻有一筆。規格站每寫完一道並不會再貼一次標籤 | 規格第二、三道等廠主時，鈴鐺不會再響。要補得讀 `spec.json` 的時間，是另一筆任務 |
| 2 | 廠主說的「工人連續失敗」沒有結構化資料來源（沒有失敗次數欄位） | 「出問題」只放任務現在在異常框的。原稿的「失敗 3 次」那一格改寫 `Line.anomaly_reasons[0]` | 沒有次數。要有次數，派工要先把它寫進動作紀錄或派工紀錄，是外迴圈的事。**請廠主看一眼** |
| 3 | 「出問題」不留歷史：任務離開異常框之後這一筆就不見了（控制台不存狀態，標籤事件也看不出以前異常過） | 照做。它不會變灰 | 異常被解決後，廠主在鈴鐺裡看不到「出過問題」。已讀的紫點也跟著消失，不影響其他 |
| 4 | 鈴鐺開著時不輪詢清單，所以開著時進來的新通知要關掉再開才看得到 | 照做：打開時停計數輪詢（6.3），開著期間不再有任何請求，除了捲到才讀的下一頁 | 開著鈴鐺看很久的人看到舊的。要改成開著也輪詢，會碰到「捲動位置不能跳」，是另一筆 |
| 5 | 自動通過的判斷用任務**現在**的設定，不是事件發生那一刻的設定 | 用現在的設定判。事件發生當時的設定從 GitHub 還原不出來 | 廠主改了套餐之後，舊的關卡通知會跟著消失或出現 |
| 6 | 已讀編號上限 200。廠主 30 天內一筆一筆點超過 200 筆時，最舊的被擠掉，會變回未讀 | 照做，擠掉最舊的 | 少見。真的發生時按一次「全部標成已讀」就好 |
| 7 | 關係讀不到時，關掉的任務判不出是不是子任務，這一筆**不放** | 寧可少一筆，不要把子任務做完的雜訊放進來 | 關係讀回來之前（最多 5 分鐘，開著的）或讀失敗時，少幾筆「做完了」 |
| 8 | 計數請求每 10 秒帶完整的已讀編號（最多 200 個，約 3.4 KB） | 查詢字串上限 8 KB | 區網模式下每 10 秒多幾 KB。要降低可改成 POST，但那會違反「這條路由只有 GET」，所以沒有做 |
| 9 | 時間顯示改成本地時間，預覽與驗證站的容器是 UTC，每一列的時間每次不同 | `.bell-time` 在容許清單 | 無 |
| 10 | 順手移除舊 key（`removeItem`）：要求第 7 條只說「不讀、不搬」，沒說要不要刪 | 刪，因為任務上廠主說「不留」 | 如果廠主想留著，拿掉 `dropOldKeys` 一行 |

## 12. Requirements Traceability

| 驗收條件 | 塊 | 第 6 節哪裡 |
|---|---|---|
| 1.1 只放四類 | A | 6.1 `deriveNotifications` 規則表 |
| 1.2 換站不放 | A | 6.1 換站、子任務做完 |
| 1.3 自動通過不放 | A | 6.1 自動通過的關卡 |
| 1.4 子任務做完不放 | A、B | 6.1 做完了；6.2 關係與設定 |
| 1.5 只放 30 天內 | A | 6.1 範圍 |
| 1.6 從標籤與關閉時間重算 | A、B | 6.1 重播標籤；6.2 `NotifyCache` |
| 1.7 沒有改狀態的按鈕，點了連到詳細頁 | D | 6.4 點一列；第 9 節不變量一列（沒有 `app.post`） |
| 2.1 兩格圖示加箭頭 | D | 6.4 欄位表「從哪裡、到哪裡」；一列 |
| 2.2 到哪裡上色加粗，從哪裡灰色 | D | 6.4 一列 |
| 2.3 不用「・」隔開 | D | 6.4 一列（用格與圖示） |
| 2.4 色條是等級，圓形圖示是類 | D | 6.4 欄位表「左邊色條」「圓形圖示」 |
| 2.5 子任務寫 `of #` | D | 6.4 欄位表 `of #主任務` |
| 2.6 已處理變灰、接去哪 | A、D | 6.1 已處理；6.4 一列 |
| 2.7 多久以前、停上去看本地時間 | D | 6.4 欄位表「多久以前」「完整本地時間」 |
| 2.8 長標題截斷 | D | 6.4 一列 |
| 2.9 點一列連到詳細頁 | D | 6.4 點一列 |
| 3.1 兩個分頁，停在未讀 | C、D | 6.3 `tabs`；6.4 分頁 |
| 3.2 按日分組 | C、D | 6.3 `groupByDay`；6.4 日期標題 |
| 3.3 未讀分頁每頁都是未讀 | A、B | 6.1 `isUnread`；6.2 `unread` 分頁 |
| 3.4 紅點，沒有數字 | D | 6.4 欄位表「紅點」 |
| 3.5 紅點與筆數算全部 | B | 6.2 回應 `unread` |
| 3.6 關著只取筆數 | B、C | 6.2 `count`；6.3 計數輪詢 |
| 3.7 收起 | D | 6.4 收起 |
| 3.8 浮在內容上面 | D | 6.4 浮著 |
| 4.1 點一列標已讀 | C、D | 6.3 `mark`；6.4 點一列 |
| 4.2 全部標成已讀 | C、D | 6.3 `markAllRead`；6.4 「全部標成已讀」 |
| 4.3 打開、切分頁、捲動不標 | C、D | 6.3 `readStore` 規則；第 9 節 |
| 4.4 已處理算已讀 | A | 6.1 `isUnread` |
| 4.5 只存在瀏覽器 | C | 6.3 `readStore`；第 4 節（請求只是參數） |
| 4.6 第一次打開全算已讀 | C | 6.3 第一次 |
| 4.7 不讀不搬舊紀錄 | C、D | 6.3 舊 key；6.4 拿掉舊的 |
| 4.8 儲存不能用就當第一次 | C | 6.3 第一次 |
| 4.9 只含編號與時間，大小有上限 | C | 6.3 內容；`READ_IDS_MAX` |
| 5.1 一頁 20 筆 | A、B | 6.1 `NOTIFY_PAGE_SIZE`；6.2 一頁 |
| 5.2 捲到接近底端才讀 | C | 6.3 `pagesWindow` 要讀下一頁 |
| 5.3 不一次送全部 | B | 6.2 分頁 |
| 5.4 DOM 最多三頁 | C、D | 6.3 要畫的頁；6.4 列表 |
| 5.5 拿掉與放回 | C、D | 6.3 其他頁；6.4 列表 |
| 5.6 捲動位置不跳 | C、D | 6.3 頁高、錨點補償 |
| 5.7 不放進 `/api/poll` | B | 6.2 `NotifyCache`（只餵不回） |
| 5.8 請求預算 | B、C | 第 8.1 節；第 9 節 B、C 的請求預算 |
| 6.1 手機版同一份、占滿寬 | D | 6.4 手機 |
| 6.2 空的 | D | 6.4 欄位表「第一頁骨架、讀取中、失敗、空的」 |
| 6.3 骨架 | C、D | 6.3 `PageState`；6.4 同上 |
| 6.4 失敗與重試 | C、D | 6.3 `retry`；6.4 同上 |
| 6.5 下一頁失敗留著 | C、D | 6.3 `more: "failed"`；6.4 同上 |
| 7.1 不持有憑證 | C | 6.3 內容；第 4 節資安 |
| 7.2 不新增出站連線 | B | 6.2 關係與設定的出站連線一列 |
| 7.3 四個指令照樣過 | A、B、C、D | 第 9 節不變量一列 |
| 7.4 全部標成已讀只影響畫面 | C | 6.3 `markAllRead` |
| 8.1 預覽走得到四種情況 | B、D | 6.2 `seed-notify`；6.4 合約宣告 |
| 8.2 時間與讀取中列在容許清單 | D | 6.4 `allowance` |
| 8.3 DOM 頁數可以被檢查 | D | 6.4 列表（`data-pages`） |

| 塊 | 對到的驗收條件 |
|---|---|
| A | 1.1 至 1.6、2.6、3.3、4.4、5.1、7.3 |
| B | 1.4、1.6、3.3、3.5、3.6、5.1、5.3、5.7、5.8、7.2、7.3、8.1 |
| C | 3.1、3.2、3.6、4.1 至 4.9、5.2、5.4 至 5.6、5.8、6.3 至 6.5、7.1、7.4 |
| D | 1.7、2.1 至 2.9、3.1、3.2、3.4、3.7、3.8、4.1 至 4.3、4.7、5.4、5.5、6.1 至 6.5、7.3、8.1 至 8.3 |

每一塊都對得到驗收條件，每一條驗收條件都對得到一塊。
