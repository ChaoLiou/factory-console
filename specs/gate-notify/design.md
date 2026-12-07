# 設計文件 — gate-notify

來源任務：#171。需求見 `requirements.md`，畫面方案見 `ui/notify.html`。

## 1. Overview

控制台開著時，任務一到要廠主決定的地方，就在三處讓他知道：分頁標題的筆數、畫面右上的頁內提示、瀏覽器桌面通知。

三者都從同一份資料算出來：前端已經在重讀的任務清單。server 不新增路由，不新增出站連線，不送任何 GitHub 事件，不改派工。

「新到」的判斷是前端記憶體裡的一份集合，頁面重載就清掉。第一次載入把已經在等的任務記成「已知」，不通知（Requirement 1 第 7 條）。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 一個判斷「待決定」的純函式，五種標籤一處定義 | 控制台沒開著時的外部通知（拆成另一筆任務） |
| 新到偵測，同一筆任務同一關卡只通知一次 | 決定之後立刻跑派工（廠主：「拿掉，靠 cron」） |
| 分頁標題、頁內提示、桌面通知三處 | 聲音與閃爍 |
| 預覽裡看得到新到一筆、新到好幾筆、0 筆 | 手機外殼上的頁內提示（`MobileShell` 不動，見第 11 節） |
| | 新的按鈕去改任務。通知只通知 |
| | 改 `SPEC.md` |

## 3. Boundary Commitments

| 塊 | 內容 | 依賴 | 驗證時有畫面嗎 |
|---|---|---|---|
| A 待決定與新到判斷 | 共用的純函式與型別，加測試 | 無 | 沒有。證據指向測試 |
| B 通知的呈現 | 分頁標題、頁內提示元件、桌面通知與權限的封裝，加測試 | A | 沒有。元件在 C 才掛上去，證據指向測試 |
| D 預覽情境與初始資料 | 一個新的變化檔、`seed-verify` 的檢查、合約宣告登記 | A（`seed-verify` 用 `pendingGates`） | 沒有。證據指向測試 |
| C 接線 | 觀察者 hook、掛進 `App` 與 `Shell`、首頁以外的讀取 | A、B、D，以及 #211（`usePoll`） | 有 |

C 依賴 #211（`specs/pipeline-standing/` 第 3 塊，前端重讀）。`usePoll` 還沒有，C 要拿它輸出的 `tasks`。見第 11 節第 1 條。

## 4. Architecture

```mermaid
flowchart LR
  P[usePoll 或 非首頁的讀取] --> W[useGateWatch]
  W --> A[pendingGates / arrivals]
  A --> T[分頁標題]
  A --> N[頁內提示]
  A --> D[桌面通知]
  N --> B[允許桌面通知的按鈕]
```

| 節點 | 說明 |
|---|---|
| P | 任務清單的來源。首頁沿用 `usePoll`；非首頁自己讀 `/api/poll`，只給 W 用，不換掉頁面的 `tasks` |
| W | 記著「已知」集合，每次任務清單換值就算一次 |
| A | 純函式，沒有副作用 |
| T、N、D | 三個出口。T 改 `document.title`，N 是 `Shell` 右上的元件，D 是 `Notification` |
| B | 只有權限是「還沒問」才出現。按下去呼叫 `Notification.requestPermission()` |

**資安與不變量。** 桌面通知與頁內提示只用 `Task.number`、`Task.title` 與關卡名。不碰憑證，不新增請求目標（非首頁的讀取打的是同一個 `/api/poll`）。不動 CSP、不寫 `localStorage`、不加依賴。

**為什麼不存已知集合。** 控制台不存狀態（`SPEC.md` 不變量 4）。重載等於第一次載入，Requirement 1 第 7 條要的就是這個。

## 5. File Structure Plan

| 路徑 | 動作 | 塊 |
|---|---|---|
| `src/shared/gate-notify.ts` | 新增。`pendingGates`、`arrivals`、型別 | A |
| `src/shared/gate-notify.test.ts` | 新增 | A |
| `src/web/notify/title.ts` | 新增。分頁標題字串 | B |
| `src/web/notify/GateTip.tsx` | 新增。頁內提示與允許按鈕 | B |
| `src/web/notify/desktop.ts` | 新增。`Notification` 的封裝 | B |
| `src/web/notify/*.test.ts(x)` | 新增 | B |
| `src/web/styles.css` | 改。提示的樣式，換行規則 | B |
| `seed/poll/arrivals.json` | 新增。一次新到好幾筆的變化檔 | D |
| `scripts/seed-verify.ts` | 改。檢查 `change` 與 `clear` 兩個變化檔套用後的待決定筆數 | D |
| `.factory/contract.json` | 改。`preview.scenarios` 登記一列 | D |
| `src/web/notify/useGateWatch.ts` | 新增。觀察者 hook | C |
| `src/web/App.tsx` | 改。在 `isMobile` 提早回傳之前呼叫 hook | C |
| `src/web/Shell.tsx` | 改。右上放 `GateTip` | C |
| `src/web/load/usePoll.ts` | 只讀，不改。它由 #211 新增 | C |

## 6. Components & Interfaces

### 6.1 A 待決定與新到判斷 — Full Block

```ts
export type GateName = "規格關卡" | "審查關卡" | "驗證關卡" | "補資訊" | "待決定";

export interface PendingGate {
  number: number;
  title: string;
  gate: GateName;
  key: string; // `${number}:${gate}`
}

export function pendingGates(tasks: readonly Task[]): PendingGate[];
export function arrivals(pending: readonly PendingGate[], known: ReadonlySet<string>): PendingGate[];
```

`pendingGates` 的規則，照 Requirement 1 第 1 條，只讀 `Task.state` 與 `Task.status_labels`：

| 條件（任務必須 `state === "open"`） | `gate` |
|---|---|
| 帶 `fac-needs-spec` | 規格關卡 |
| 帶 `fac-in-pr`，且帶 `fac-review-clean` 或 `fac-review-flagged` | 審查關卡 |
| 帶 `fac-evidence` | 驗證關卡 |
| 帶 `fac-needs-info` | 補資訊 |
| 帶 `fac-needs-decision` | 待決定 |

`Task.status_labels` 同時只有一個狀態標籤，審查關卡是 `fac-in-pr` 加審查產出的兩個標籤之一，所以一筆任務最多落在一格。仍照陣列處理：同時落在兩格就回兩筆，`key` 不同。

| 邊界 | 行為 |
|---|---|
| 空陣列 | 回 `[]` |
| 關著的任務 | 不算 |
| 標題是空字串 | 照回，標題空字串。畫面寫「（沒有標題）」，見 6.2 |
| 輸出順序 | 任務編號由小到大，同編號照上表由上到下，讓測試與畫面穩定 |

`arrivals` 回 `pending` 裡 `key` 不在 `known` 的那些，順序不變。它不改 `known`；加進集合是 C 的事，因為「通知過了」要等三個出口都送完。

### 6.2 B 通知的呈現 — Full Block

**分頁標題。** `pageTitle(pendingCount: number): string`。大於 0 回 `(N) 控制台`，否則回 `控制台`（Requirement 2 第 1、2 條）。N 是整數十進位，128 就是 `(128) 控制台`，不縮寫。

**頁內提示。** `GateTip` 的輸入與畫面每個欄位的來源：

| 欄位 | 從哪裡拿到 |
|---|---|
| 一批新到的任務清單 | `arrivals(...)` 的回傳，型別 `PendingGate[]`（已有，見 6.1） |
| 任務編號 | `PendingGate.number`，由 `Task.number` 來 |
| 任務標題 | `PendingGate.title`，由 `Task.title` 來。空字串寫「（沒有標題）」 |
| 到了哪一關 | `PendingGate.gate` |
| 「另外 N 筆」 | 清單長度減 3，只在大於 0 時顯示 |
| 桌面通知有沒有送 | `desktopState(): "granted" \| "default" \| "denied" \| "unsupported"`，讀 `Notification.permission`；沒有 `Notification` 這個全域就是 `unsupported` |
| 關掉提示 | 元件內的狀態，不進任務模型 |

| 規則 | 做法 |
|---|---|
| 最多三筆 | 清單超過三筆，列前三筆（照 6.1 的順序），其餘寫「另外 N 筆」（Requirement 1 第 4 條） |
| 沒有桌面通知 | `desktopState` 不是 `granted` 時，提示末行寫「只在頁內提示，沒有桌面通知」（第 5 條） |
| 還沒問 | 多一個按鈕「允許桌面通知」，按下去才呼叫 `Notification.requestPermission()`。瀏覽器只准使用者動作觸發，所以不能自動問 |
| 被拒絕 | 寫「瀏覽器已拒絕桌面通知。分頁標題與頁內提示仍然有效」，不放按鈕 |
| 很長的標題 | 換行，`overflow-wrap: anywhere`，寬度有上限，不撐寬版面（Requirement 2 第 5 條） |
| 提示留多久 | 留到廠主按「知道了」，或下一批新到取代它。讀不到新到不會把它收起來 |
| 聲音與閃爍 | 沒有動畫、沒有 `audio`、標題不輪流切換（第 4 條） |
| 無障礙 | 容器 `role="status"`，不搶焦點 |

「知道了」與「允許桌面通知」是這個畫面自己的控制項，不改任何任務，不落成 GitHub 事件。Requirement 3 第 3 條要的是「不新增改任務的按鈕」，這兩顆不屬於那一類。

**桌面通知。** `sendDesktop(batch: PendingGate[]): void`。只在 `desktopState() === "granted"` 時送，送的時候包在 `try`，建構失敗不丟出去（頁內提示照樣有）。

| 項目 | 內容 |
|---|---|
| 一批一則 | 一次新到好幾筆只送一則，不逐筆跳出來（對應提示，見畫面依據） |
| 標題 | 一筆：`#<編號> 到了<關卡>`；多筆：`<N> 筆任務在等你` |
| 內文 | 一筆：任務標題；多筆：前三筆的編號與關卡，每筆一行，最多三行 |
| `tag` | 一筆：`gate-<key>`；多筆：`gate-batch` |
| 不帶 | 圖示、聲音（`silent: true`）、`requireInteraction`、任何網址資源 |
| 點擊 | `window.focus()`，一筆時導到那一筆任務的頁面，寫法照 `route.ts` 既有的任務連結 |

### 6.3 D 預覽情境與初始資料 — Summary Only

`seed/poll/arrivals.json` 照 `seed/poll/change.json` 的形狀，把五筆目前不是待決定的任務換成待決定的標籤（涵蓋至少三種不同的標籤），並讓其中一筆是很長的標題。五筆是為了讓「另外 N 筆」那一行錄得到。

現有的兩個變化檔已經涵蓋另外兩種情況，所以不重做：

| 情況 | 現有的怎麼做到 |
|---|---|
| 新到一筆 | `change.json` 讓 #109 從審查關卡變成帶 `fac-evidence`，是新的 `key`（驗證關卡） |
| 0 筆 | `clear.json` 把所有等廠主的任務換成 `fac-ready` |

`clear.json` 是為 `Task.line.waiting` 寫的，待決定的定義不同（見 6.1）。D 的 `seed-verify` 檢查要確認：兩個變化檔套用後，`pendingGates` 在 `change` 之後比之前多一筆，在 `clear` 之後是 0 筆。不是的話補變化檔，不改判斷的規則。檢查的數字從 `seed/` 與變化檔讀，不寫死。

**合約宣告。** 這一塊沒有新增造情境的方法，三個變化檔都走 `pipeline-standing` 已登記的 `seed-poll-ms` 與 `seed-poll-script`。但 `arrivals` 是新的變化名稱，驗證站讀 `preview.scenarios` 才知道它存在，所以登記一列：

| `name` | `how` | `from` |
|---|---|---|
| 通知：新到好幾筆 | `seed` 模式，網址加 `?seed-poll-ms=2000&seed-poll-script=change:arrivals` | `specs/gate-notify/` |

`allowance` 不加。提示上沒有時間、沒有「等了多久」，也沒有會變的文字（見第 11 節第 3 條）。

### 6.4 C 接線 — Summary Only

`useGateWatch(input)` 回傳 `{ pendingCount, batch }`。`App` 呼叫它，`pendingCount` 交給標題，`batch` 交給 `Shell` 裡的 `GateTip`。hook 要在 `App` 的 `isMobile` 提早回傳之前呼叫，hook 的順序才不會變。

| 情況 | 行為 |
|---|---|
| 第一次拿到任務清單 | 全部記成已知。`batch` 是空的，不送桌面通知（Requirement 1 第 7 條） |
| 之後的清單 | `arrivals` 不是空的：記成已知、設 `batch`、送桌面通知（第 2、3 條） |
| 同一批的順序 | 先設 `batch`，再送桌面通知。桌面通知失敗不影響前者 |
| 在首頁 | 任務清單用 `usePoll` 的輸出 |
| 不在首頁 | `useGateWatch` 自己每 `POLL_INTERVAL_MS` 讀一次 `/api/poll`，`setTimeout` 接力、同時只有一個請求，離開就中止。結果只拿來算標題與提示，**不換掉頁面的 `tasks`**，因為詳細頁與規格頁有輸入框，換掉會洗掉字（`pipeline-standing` Requirement 1 第 8 條） |
| 讀取失敗 | 不通知，標題與提示照舊，30 秒後再試。不用另外標示：失敗與舊畫面的標示是 `usePoll` 的事 |
| 預覽 | `seed` 模式讀網址的 `seed-poll-ms` 與 `seed-poll-script`，做法與 `usePoll` 相同，兩處共用同一個解析函式 |

## 7. Data Models

沒有新的資料模型寫進 `src/shared/model.ts`。`PendingGate` 與 `GateName` 只在 `src/shared/gate-notify.ts`，不是 server 算出來的形狀。

已知集合是 `Set<string>`，只在 `useGateWatch` 的 `useRef` 裡，頁面重載就沒了。

## 8. System Flows

```mermaid
sequenceDiagram
  participant G as GitHub
  participant S as server /api/poll
  participant W as useGateWatch
  participant U as 廠主的瀏覽器
  W->>S: 每 30 秒 GET
  S->>G: 輕量讀取
  S-->>W: PollResponse.tasks
  W->>W: pendingGates，arrivals
  W->>U: document.title
  W->>U: 頁內提示
  W->>U: 桌面通知（已允許時）
```

| 步驟 | 說明 |
|---|---|
| 1 | 第一次拿到清單：全部記成已知，只更新標題 |
| 2 | 之後每次：算 `arrivals`，非空就設提示、送桌面通知、記成已知 |
| 3 | 廠主在控制台做完決定，任務離開待決定。下一次讀取後標題的筆數少一（Requirement 2 第 3 條） |
| 4 | 派工由 cron 叫起，不經過這裡 |

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| A 單元 | 五種標籤各落在哪一關；`fac-in-pr` 沒有審查標籤不算；關著的任務不算；空陣列；`arrivals` 對空的與滿的已知集合 |
| B 單元 | `pageTitle` 的 0、1、128；`GateTip` 一筆、三筆、四筆（出現「另外 1 筆」）、很長的標題；五種權限狀態各自的末行；「還沒問」才有按鈕；`sendDesktop` 在 `granted` 以外不呼叫 `Notification`、建構丟錯不外洩；沒有 `audio`、沒有 `animation` |
| C 單元 | 用假的任務序列驅動 `useGateWatch`：第一次不通知；第二次多一筆通知一次；同一筆再出現不重複；離開再回到同一關卡不重複（第 11 節第 2 條）；失敗不通知 |
| D 檢查 | `seed-verify` 讀 `seed/` 與變化檔，不寫死筆數 |
| 不變量 | `npm run check:secrets`、`npm run build`、既有 `guard` 測試照樣過；測試確認這一筆沒有新增 `fetch` 目標 |
| 驗證站 | 預覽用 `change:change`、`change:arrivals`、`change:clear` 各錄一次：提示出現、標題筆數、「另外 N 筆」、0 筆時沒有提示。桌面通知本身驗證站看不到，靠測試 |

## 10. Integration & Migration Notes

| 順序 | 說明 |
|---|---|
| 1 | A 先。B 與 D 在 A 之後，兩者互相獨立，順序任意。都不改畫面行為 |
| 2 | C 最後。它要等 #211 合併，才有 `usePoll` 可以拿 |
| 3 | 沒有資料遷移，沒有 server 改動，沒有新依賴 |
| 4 | 撤回：拿掉 `App` 與 `Shell` 的那兩處呼叫即可，其餘是沒有人用的檔案 |

## 11. Open Questions / Risks

| # | 問題 | 這份設計的做法 | 影響 |
|---|---|---|---|
| 1 | #211（`usePoll`）還沒合併 | C 排在它後面，`--blocked-by` | 它拖延，這一筆的畫面就拖延。不先自己寫一份重讀，那會跟 `pipeline-standing` 打架 |
| 2 | Requirement 1 第 6 條字面是「同一個關卡只通知一次」。任務被退回、又回到同一關時，是否該再通知？ | 照字面：一次載入期間，同一個 `key` 只通知一次。再回到同一關時，只有標題筆數變，沒有提示 | 退回再回來的那一次不會有提示。要改是改需求，不是改設計 |
| 3 | Requirement 4 第 4 條要「提示上的時間列在容許清單」。草圖的提示上沒有時間 | 提示不放時間，所以沒有東西要列。若廠主要看到達時間，再加一行並列進 `allowance` | 沒有 |
| 4 | `fac-needs-spec` 的任務在三道核准都過、進入實作後，依 `fac-spec` 第 6 節仍然帶著這個標籤，直到全部子任務關掉。字面的 Requirement 1 第 1 條會把它一路算作「待決定」，標題筆數虛高 | 照字面做，判斷只在 `pendingGates` 一處。通知本身只在標籤第一次出現時響一次 | 實作期間，標題筆數會多算這幾筆。要排除，需求改成只算 `spec.json` 有一道「generated 為 true、approved 為 false」，且要多讀 `Task.line.waiting`。這是產品決定，請廠主看 |
| 5 | `MobileShell` 沒有頁內提示 | 不做。分頁標題的 hook 在 `isMobile` 之前，手機仍然會更新標題 | 手機上沒有右上的提示。手機版面是另一筆（#186 等） |
| 6 | 桌面通知在瀏覽器分頁完全不在前景時的行為，各瀏覽器不同 | 只用標準的 `Notification` 建構式，不做 Service Worker | Service Worker 是控制台沒開著的那一筆要處理的 |
| 7 | 「知道了」與「允許桌面通知」兩顆控制項，草圖只畫了後者的文字 | 兩顆都做，理由見 6.2 | 小。廠主在關卡上看畫面時再說 |

## 12. Requirements Traceability

| 驗收條件 | 塊 | 第 6 節哪裡 |
|---|---|---|
| 1.1 五種標籤算待決定 | A | 6.1 `pendingGates` |
| 1.2 新到一筆出頁內提示，寫編號、標題、關卡 | B、C | 6.2 欄位表；6.4 |
| 1.3 已允許時送桌面通知 | B、C | 6.2 `sendDesktop`；6.4 |
| 1.4 一批最多三筆，其餘「另外 N 筆」 | B | 6.2 規則表 |
| 1.5 沒有桌面通知時頁內寫明 | B | 6.2 規則表 |
| 1.6 同一筆同一關卡只通知一次 | A、C | 6.1 `arrivals`；6.4 已知集合；第 11 節第 2 條 |
| 1.7 第一次載入不通知 | C | 6.4 第一次拿到任務清單 |
| 2.1 標題 `(筆數) 控制台` | B | 6.2 `pageTitle` |
| 2.2 0 筆只寫「控制台」 | B | 6.2 `pageTitle` |
| 2.3 決定後下一次讀取更新標題 | C | 6.4；第 8 節步驟 3 |
| 2.4 沒有聲音與閃爍 | B | 6.2 規則表 |
| 2.5 長標題換行 | B | 6.2 規則表 |
| 3.1 不持有憑證，通知只帶編號、標題、關卡 | B | 6.2 桌面通知；第 4 節資安 |
| 3.2 只在 `127.0.0.1`，不新增出站連線 | C | 6.4 不在首頁；第 4 節 |
| 3.3 不自動決定、不新增改任務的按鈕 | B | 6.2 末段 |
| 3.4 不新增派工觸發 | C | 第 2 節 Non-Goals；第 8 節步驟 4 |
| 3.5 四個指令照樣通過 | A、B、C、D | 第 9 節不變量一列 |
| 4.1 預覽顯示提示與標題 | C、D | 6.3；6.4 預覽 |
| 4.2 初始資料有新到一筆與 0 筆 | D | 6.3 兩個現有變化檔與 `seed-verify` 檢查 |
| 4.3 初始資料合成 | D | 6.3 `arrivals.json`，標題「範例：」開頭 |
| 4.4 提示的時間列進容許清單 | D | 6.3；第 11 節第 3 條 |

| 塊 | 對到的驗收條件 |
|---|---|
| A | 1.1、1.6、3.5 |
| B | 1.2 至 1.5、2.1、2.2、2.4、2.5、3.1、3.3、3.5 |
| C | 1.2、1.3、1.6、1.7、2.3、3.2、3.4、3.5、4.1 |
| D | 3.5、4.1 至 4.4 |

每一塊都對得到驗收條件，每一條驗收條件都對得到一塊。
