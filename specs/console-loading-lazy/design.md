# 設計文件 — console-loading-lazy

requirements 已核准（7558684）。畫面照 `ui/loading.html`。

## 1. Overview

#119 做的 `GET /api/load` 現在把七類資料分成「擋住進入」六類與「不擋」一類（關係）。這一次改成四類擋、三類不擋：

| | 類 |
|---|---|
| 擋住進入 | `console`、`tasks`、`pulls`、`timeline` |
| 不擋進入 | `specs`、`traces`、`relations` |

進入之後，不擋的三類在背景讀。進到某一頁而那一頁要的還沒讀完，內容區顯示讀取畫面，導覽列照舊。

讀取畫面本身改三處：預設只畫進度、正在讀的那一項、名詞提示；名詞提示可以暫停；詳細列表收起來。

## 2. Goals / Non-Goals

**Goals**
- 打開控制台只等四類（Requirement 1）
- 不擋的三類讀完之後，把完整的任務清單補給畫面（見 6.1「為什麼要補」）
- 換頁時，要的資料沒讀完就在內容區顯示讀取畫面（Requirement 2）
- 名詞提示可暫停，節奏照 Requirement 4
- 詳細列表預設收起，展開不跑版（Requirement 5）

**Non-Goals**
- 讓每一類讀得更快：不改讀法與請求數
- 快取讀過的資料：違反 `SPEC.md`「不做的事」第 1 條
- 重試按鈕：違反不變量 3
- 動作之後重讀單筆任務的「讀取中」
- 改 `/api/console`、`/api/tasks`、`/api/relations`、`/api/specs`：它們留著，行為不變

## 3. Boundary Commitments

| 塊 | 做什麼 | 依賴 |
|---|---|---|
| P1 先讀與後讀 | server 的 `/api/load` 改分類，`ready` 之後補完整的任務清單 | 無 |
| P2 換頁再讀 | 前端依網址判斷這一頁要哪幾類，沒讀完就在內容區畫讀取畫面 | P1 |
| P3 預設簡短與展開 | 讀取畫面預設只畫三樣，詳細列表收起來，展開不跑版，失敗自動展開 | 無 |
| P4 名詞提示暫停 | 游標、聚焦、暫停鍵三種停住，節奏、視覺提示 | 無 |

P3、P4 只改 `src/web/load/` 與 `styles.css`，不碰 server，所以不依賴 P1。P2 要用到 P3 的畫面（只列那一頁要的），但 P2 可以先用現在的讀取畫面，P3 合併之後自然變簡短，所以也不依賴 P3。

每一塊合併之後 CI 照樣綠：P1 改了事件，前端同一塊要跟著改才不會壞，見 6.1 最後一段。

## 4. Architecture

```mermaid
flowchart LR
  B[瀏覽器 App] -- GET /api/load --> S[server 讀取串流]
  S --> R[讀取來源]
  S --> T[動作紀錄]
  S -- 一行一個 JSON --> B
  B --> G{這一頁要的讀完沒}
  G -- 沒有 --> L[內容區 讀取畫面]
  G -- 有 --> P[那一頁]
  L --> D[展開的詳細列表]
  L --> K[名詞提示 暫停]
```

| 圖上 | 說明 |
|---|---|
| 讀取串流 | 既有路由。事件多一種，見 6.1 |
| 這一頁要的讀完沒 | 前端依網址與每一行的狀態判斷，見 6.2 |
| 讀取畫面 | 同一個元件。打開控制台時佔整個視窗，換頁時只佔內容區 |

**架構規則照舊。** 串流裡只有工廠狀態與錯誤原文，憑證不出 server。CSP 不用改。

## 5. File Structure Plan

| 檔案 | 改或新增 | 塊 |
|---|---|---|
| `src/shared/model.ts` | `LoadEvent` 加 `{ type: "tasks"; tasks: Task[] }` | P1 |
| `src/server/routes/load.ts` | 四類擋、三類不擋；`ready` 用空的 specs 與空的動作紀錄索引組；不擋的完成後補送 `tasks` 事件 | P1 |
| `src/server/routes/load.test.ts` | 改測試 | P1 |
| `src/web/load/useLoad.ts` | 收 `tasks` 事件換掉 `ready.tasks`；`LOAD_KEYS` 加「擋不擋」；`broken` 的判斷跟著改 | P1 |
| `src/web/load/pageNeeds.ts` | 新增。`neededKeys(route)` 回這一頁要哪幾類 | P2 |
| `src/web/App.tsx` | 進入之後依 `neededKeys` 判斷，沒讀完就在 `Shell` 裡畫讀取畫面 | P2 |
| `src/web/load/LoadingScreen.tsx` | 預設三樣、詳細列表、`only` 參數只列某幾類 | P2、P3 |
| `src/web/load/Details.tsx` | 新增。詳細列表與展開收合 | P3 |
| `src/web/load/Tip.tsx` | 新增。從 `LoadingScreen.tsx` 拆出，加暫停 | P4 |
| `src/web/load/*.test.tsx` | 新增或改 | P2、P3、P4 |
| `src/web/styles.css` | 讀取畫面樣式照 `ui/loading.html` | P3、P4 |

## 6. Components & Interfaces

### 6.1 P1 先讀與後讀 — Full Block

它改的是 server 的資料順序與事件，碰資料，失敗行為有好幾種做法，所以寫到介面。

**分類：**

| key | 擋不擋 | 開始 |
|---|---|---|
| `console` | 擋 | 一開始 |
| `tasks` | 擋 | `console` 之後 |
| `pulls` | 擋 | `console` 之後 |
| `timeline` | 擋 | `tasks` 之後 |
| `specs` | **不擋** | `console` 之後 |
| `traces` | **不擋** | `console` 之後 |
| `relations` | 不擋 | `tasks` 之後 |

**為什麼要補完整的任務清單：** `Task` 裡的 `line`（動作紀錄、走過哪站）與 `place`（等廠主做什麼，由規格檔案算）要用到 `specs` 與 `traces`。先讀的時候這兩類還沒到，`ready` 帶的 `tasks` 用空的規格檔案清單與空的動作紀錄索引（`get` 回空陣列）組出來。不擋的完成後，server 用真的再組一次，送 `{ type: "tasks", tasks }`，前端換掉。

| 規則 | 為什麼 |
|---|---|
| `ready` 在 `console`、`tasks`、`pulls`、`timeline` 四類都 `done` 之後送 | Requirement 1 第 1 條 |
| `specs`、`traces` 在 `ready` 之前就可能已經完成，照樣各自送 `done` | 先讀完的不必等 |
| `tasks` 事件在 `specs` 與 `traces` 都 `done` 之後送，**一次**，在 `ready` 之後 | 組一次就夠。在 `ready` 之前就都讀完的話，`ready` 直接帶完整的，不再送 `tasks` 事件 |
| `specs` 或 `traces` 丟例外：送那一類的 `fail`，**不關串流**；`tasks` 事件不送；串流繼續讀到 `relations` 結束 | 廠主第 6 題：不打斷他，等進到需要的頁再顯示。失敗的是不擋的，不能讓它停住進入 |
| 那兩類失敗時，`ready` 帶的是用空資料組的任務清單，並一直維持 | 沒有真的資料可補。需要它的頁顯示失敗與原因（Requirement 2 第 7 條） |
| 擋住進入的四類任一丟例外：照 #119，送 `fail`、關串流 | Requirement 6 第 2 條，沿用 |
| 錯誤原文不帶憑證 | 沿用 #119 |

**`ready` 之前就失敗的不擋類：** 它的 `fail` 事件照送，前端那一行標失敗，但 `failed`（整個畫面停住）只在擋住進入的失敗時才為真。`LoadState` 要分開記，見 6.3。

**P1 合併時前端要同一塊改：** `useLoad.ts` 的 `reduceLoad` 要收 `tasks` 事件，並且 `failed` 不能因為不擋類的 `fail` 就停住畫面。這兩處在 P1 做，所以 P1 合併後前端與 server 一起對。

### 6.2 P2 換頁再讀 — Full Block

它決定畫面何時出現，而且有授權之外的邊界（失敗要停在哪），所以寫到介面。

**每一頁要哪幾類：**

| 網址 | 要的類 | 依據 |
|---|---|---|
| 首頁 | 無 | Requirement 1 第 5 條 |
| 規格列表 | `specs` | 已定的事第 9 條 |
| 規格頁 | `specs` | 同上 |
| 任務頁 | `specs`、`traces`、`relations` | 任務頁畫「等廠主做什麼」（`specs`）、每一站的動作紀錄（`traces`）、關係（`relations`） |

寫成一個純函式，不讀任何狀態：

```ts
function neededKeys(route: Route): LoadKey[];
```

**判斷：** `App` 在 `ready` 之後，對 `neededKeys(route)` 逐類看 `LoadLine.state`。

| 情況 | 畫什麼 |
|---|---|
| 全部 `done` | 那一頁 |
| 有一類不是 `done`，沒有 `fail` | 內容區畫讀取畫面，只列那些還沒 `done` 的類 |
| 有一類 `fail` | 內容區畫讀取畫面，那一類標失敗，原因原文；其他還在讀的照畫 |

導覽列（`Shell`）照舊在。讀取畫面放在 `Shell` 的 children。

**失敗時不走掉：** 讀取畫面留著，顯示「重新整理瀏覽器再試一次」，沒有按鈕（Requirement 6 第 3 條）。廠主可以用導覽列去別頁。

**Requirement 2 第 6 條：** 任務頁用的 `tasks` 是打開時讀的那一份，跟今天一樣。送出動作前 server 會重讀（`loadTask`），所以不會用過期的資料動作。規格頁的內容是它自己 `fetch` 的，每次進去重讀。見第 11 節 Q2。

### 6.3 P3 預設簡短與展開 — Full Block

它有畫面，照 4.4 列出每一個欄位從哪裡來。

**`LoadState.failed` 的意思收窄：** 只在擋住進入的一類失敗時為真，整個畫面停住看它。不擋類的失敗只看那一行的 `LoadLine.state === "fail"`。不新增欄位。

**預設畫面的每個欄位：**

| 欄位 | 從哪裡來 |
|---|---|
| repo | 既有：`LoadState.repo` |
| 整體百分比 | 既有：`percentOf(state)`，只算擋住進入的四類（原本是六類） |
| 已經讀了幾秒 | 既有：`performance.now() - state.startedAt` |
| 正在讀的那一項：名稱、說明 | 既有：`TEXT[key]` |
| 正在讀的那一項：筆數 | 既有：`LoadLine.done`、`LoadLine.total` |
| 挑哪一項 | **新增**純函式 `currentLine(lines)`：`state === "run"` 的第一項（照 `LOAD_KEYS` 順序）；沒有就取 `endAt` 最大的 `done` 那一項（Requirement 3 第 3 條） |
| 詳細那一行的「3／7」 | 既有：`lines` 裡 `done` 的數量與 `lines.length`。換頁時只算要列的那幾類 |

**詳細列表：**

| 欄位 | 從哪裡來 |
|---|---|
| 每一行的名稱、說明、狀態圖示、筆數、秒數 | 既有，跟 #119 同一套 `Row` 與 `meta()` |
| 分兩組 | **新增**：`LOAD_KEYS` 旁加一個 `BLOCKING: Set<LoadKey>`，值就是 6.1 的分類。不放進 server 事件，它是常數 |
| 「不擋進入」標記 | 寫死 |
| 失敗原因 | 既有：`LoadLine.reason`，原樣，不轉成 HTML |

**展開狀態：** 元件自己的 `useState(false)`，不進 URL、不存任何地方。

| 規則 | 怎麼做 |
|---|---|
| 擋住進入的一類失敗，自動展開 | 初始值看 `blockingFailed`；失敗之後那一刻不論現在是收是展，設為展開，之後廠主可以再收（Requirement 5 第 7 條） |
| 展開控制 | 一個 `<button type="button" aria-expanded>`。不呼叫 `fetch`，不送任何事件（Requirement 5 第 8 條） |
| 最大高度、框內捲動 | CSS：列表容器 `max-height` 與 `overflow: auto` |
| 長名稱與原因換行 | CSS：`overflow-wrap: anywhere`，原因那一格另有 `max-height` 與 `overflow: auto` |
| 版面容器 | `min-width: 0`，flex 子項才縮得下去。這是跑版最常見的原因，要寫在樣式裡 |

### 6.4 P4 名詞提示暫停 — Full Block

節奏有好幾個狀態，寫到介面。

**三個「停住」的來源：** `hover`（游標在卡片上）、`focus`（鍵盤聚焦在卡片或暫停鍵上）、`pinned`（暫停鍵按下去）。任一為真就是停住。

```ts
type TipPhase =
  | { kind: "run"; startedAt: number }       // 倒數中，一則 6000 毫秒
  | { kind: "hold" }                         // 停住
  | { kind: "grace"; until: number };        // 三個來源都放開，等 1000 毫秒
```

| 轉換 | 條件 |
|---|---|
| `run` → `hold` | 任一來源變真。倒數條停在現在的位置 |
| `hold` → `grace` | 三個來源**都**變假 |
| `grace` → `run`（換下一則） | 1000 毫秒到。換下一則，`startedAt` 設為現在，倒數條從滿的開始 |
| `grace` → `hold` | 等的那一秒內又有來源變真 |
| `run` → `run`（換下一則） | 6000 毫秒到 |

**欄位：**

| 欄位 | 從哪裡來 |
|---|---|
| 名詞與定義 | 既有：`useGlossary()`，只取 `source === "CONTEXT.md"`，`mergePairs` 合併成對 |
| 一則六秒 | 常數 `TIP_MS = 6000`。`#119` 是 4000 |
| 暫停等一秒 | 常數 `TIP_GRACE_MS = 1000` |
| 第幾則的小圓點 | 目前的索引與總數，元件自己算 |
| 外框變黃、暫停圖示 ▮▮ ↔ ▶、倒數條停住 | 由 `TipPhase.kind` 是不是 `hold` 決定，CSS class；倒數條用 CSS `animation-play-state` |
| 暫停鍵 | `<button type="button" aria-pressed aria-label="暫停名詞提示">`，內容只有圖示。不呼叫 `fetch` |
| 讀不到 | `glossary.phase !== "ok"` 或沒有條目：整張卡不畫，其他部分照舊（Requirement 4 第 9 條） |

**測試用的時間：** 計時全部走一個可注入的時鐘，測試不用真的等六秒。

**減少動態：** `prefers-reduced-motion` 時，倒數條不動畫，改成靜態；換則照常。這不是 requirements 的條目，只是不讓有動態敏感的人被倒數條困擾；如果廠主不要，拿掉就好，見第 11 節 Q3。

## 7. Data Models

只加一個事件：

```ts
| { type: "tasks"; tasks: Task[] }
```

放在 `src/shared/model.ts` 的 `LoadEvent`。不改其他模型。

## 8. System Flows

```mermaid
sequenceDiagram
  participant B as 瀏覽器
  participant S as /api/load
  B->>S: GET
  S-->>B: console、tasks、pulls、timeline 的事件
  S-->>B: ready（用空的規格與動作紀錄組）
  Note over B: 進首頁
  S-->>B: specs、traces、relations 的事件
  S-->>B: tasks（完整）
  Note over B: 換掉任務清單
  B->>B: 廠主點到任務頁
  Note over B: 要的三類都 done 就直接畫，否則內容區畫讀取畫面
```

失敗的路有兩條：

| 失敗的是 | 結果 |
|---|---|
| 擋住進入的四類之一 | 整個畫面停住，串流關掉 |
| 不擋的三類之一 | 不打斷。進到需要它的頁，那一頁的內容區顯示失敗與原因 |

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 | 塊 |
|---|---|---|
| `ready` 在四類 `done` 之後送，不等 `specs`、`traces` | Vitest，假的 `ReadSource`，讓 `listSpecFiles` 慢 | P1 |
| 完整的 `tasks` 事件在兩類都 `done` 之後送一次；內容跟 `/api/tasks` 同一份假資料比對一樣 | 同上 | P1 |
| 兩類在 `ready` 之前就完成：不送 `tasks` 事件，`ready` 帶完整的 | 同上 | P1 |
| 不擋類丟例外：有 `fail`、串流不停、仍有 `ready` | 同上 | P1 |
| 擋住進入的任一類丟例外：沿用 #119 的測試 | 同上 | P1 |
| `neededKeys` 四種網址各回哪幾類 | 純函式測試 | P2 |
| 要的類沒讀完：內容區是讀取畫面、導覽列還在、只列要的類 | Testing Library，餵 `LoadState` | P2 |
| 要的類 `fail`：顯示原因原文、沒有按鈕 | 同上 | P2 |
| 預設只有進度、一行正在讀、名詞提示；列表沒有在 DOM 的可見區 | 同上 | P3 |
| `currentLine`：多項在讀時取第一項、沒有任何一項在讀時取最後完成的那一項 | 純函式測試 | P3 |
| 展開、收合；擋住進入的失敗自動展開；展開的按鈕不呼叫 `fetch` | 同上，`fetch` 換成會記錄的假的 | P3 |
| 展開後長名稱、長失敗原因不撐破容器；很多筆有捲動 | **驗證站的證據**：預覽畫面；jsdom 量不到版面 | P3 |
| 三種停住、放開等一秒、換下一則回到六秒、等的那一秒內又停住 | Vitest 假時鐘 | P4 |
| 暫停鍵只有圖示、有名稱、不呼叫 `fetch` | Testing Library | P4 |
| 名詞定義讀不到不畫提示 | 同上 | P4 |
| 真的看起來什麼樣 | **驗證站的證據**：預覽打開首頁、進規格頁、游標停在提示上 | P2、P3、P4 |

jsdom 不做版面，所以「不跑版」與「停住外框變黃」要靠驗證站錄影，不是單元測試。

## 10. Integration & Migration Notes

1. P1 先合併。server 與前端一起改，打開控制台之後規格頁、任務頁馬上受影響，但那兩頁的判斷在 P2；P1 與 P2 之間，任務頁可能先看到沒有動作紀錄與規格的任務，直到 `tasks` 事件到。**P1 合併後前端要在 `tasks` 事件到之前不畫任務頁，不然會看到不完整的資料。** 所以 P1 的前端那一半暫時對所有非首頁的頁，等七類都 `done` 才進；P2 才放寬成「只等那一頁要的」。這樣 P1 合併後不會出現過渡期的錯誤畫面。
2. P3、P4 各自獨立，順序不拘。
3. 沒有資料要搬。預覽的 `CONSOLE_SEED_DELAY_MS` 照舊。

## 11. Open Questions / Risks

| # | 事 | 工人的建議 | 廠主回 |
|---|---|---|---|
| 1 | **首頁用的任務清單，先讀的時候少了規格與動作紀錄。** 首頁的「等廠主做什麼」有一部分由規格檔案算（規格那一道在等核准）。`ready` 到 `tasks` 事件到之間，首頁可能少列「等你核准規格」那幾筆，幾秒後補上。廠主第 1 題把規格檔案列為後讀，這是它的直接後果 | 接受。`tasks` 事件到時首頁自動換成完整的。不接受的話，只能把規格檔案移回擋住進入 | **已回：** 接受 |
| 2 | Requirement 2 第 6 條「顯示的資料跟 GitHub 與 repo 上現在的一樣」：任務頁用的是打開時讀的那一份，之後 GitHub 上變了不會自動更新。跟今天一樣，送出動作前 server 會重讀 | 接受，當成跟現在同一種新鮮度。要更新就重新整理 | **已回：** 接受 |
| 3 | `prefers-reduced-motion` 時倒數條不動畫 | 做。不在 requirements，加上不影響別的條目 | **已回：** 同意 |

三題廠主：「核准」（2026-12-06），照工人的建議。

**風險：**
- 先讀少了規格與動作紀錄，`ready` 的任務清單是「不完整的真的」。不完整的部分只有 `place` 與 `line` 裡跟規格、動作紀錄有關的欄位。實作站要確認 `deriveLine` 與 `derivePlace` 對空的 `specs` 與空的 `traces` 不丟例外。
- 預覽 seed 的延遲是每筆 40 毫秒；先讀變短之後，讀取畫面在證據裡停的時間更短。**驗證站可能錄不到完整的讀取畫面**，要看 P1 之後實際有多久，不夠的話把 `CONSOLE_SEED_DELAY_MS` 往上調（合約，廠主的事）。

## 12. Requirements Traceability

| 驗收條件 | 塊 |
|---|---|
| 1.1 只讀擋住進入的 | P1 分類與 `ready` 時機 |
| 1.2 進入後背景讀其餘 | P1 串流不關 |
| 1.3 控制台設定、任務清單、PR 與 CI、每筆任務走過的路列為擋住 | P1 分類表 |
| 1.4 規格檔案、動作紀錄、關係列為不擋 | P1 分類表 |
| 1.5 不需要不擋的頁不等 | P2 `neededKeys` 首頁回空 |
| 2.1 要的沒讀完顯示讀取畫面 | P2 判斷 |
| 2.2 只列那一頁要的、沒讀完的 | P2 `only`、`neededKeys` |
| 2.3 讀完直接顯示 | P2 判斷 |
| 2.4 讀完的不顯示讀取畫面 | P2 判斷 |
| 2.5 導覽列照樣顯示 | P2 放在 `Shell` 的 children |
| 2.6 資料跟現在的一樣 | P1 `tasks` 事件；P2 6.2 最後一段；Q2 |
| 2.7 失敗標失敗、原文 | P1 不擋類的 `fail`；P2 失敗那一格 |
| 3.1 預設只三樣 | P3 預設畫面 |
| 3.2 正在讀的那一項一行 | P3 `currentLine`、欄位表 |
| 3.3 沒有在讀取最後完成的 | P3 `currentLine` |
| 3.4 百分比與秒數 | P3 欄位表 |
| 4.1 游標停住 | P4 `hover` |
| 4.2 聚焦停住 | P4 `focus` |
| 4.3 三個視覺變化、不寫說明文字 | P4 欄位表 |
| 4.4 放開等一秒再換、六秒起算 | P4 轉換表 |
| 4.5 倒數條、六秒 | P4 `TIP_MS` |
| 4.6 暫停鍵按一下停、再按放開 | P4 `pinned` |
| 4.7 只用圖示、有名稱 | P4 暫停鍵 |
| 4.8 不送出動作 | P4 暫停鍵 |
| 4.9 讀不到不畫提示 | P4 讀不到 |
| 5.1 預設收起 | P3 展開狀態 |
| 5.2 展開一項一行 | P3 詳細列表欄位 |
| 5.3 兩組 | P3 `BLOCKING` |
| 5.4 收起時顯示幾項、共幾項 | P3 欄位表 |
| 5.5 最大高度、捲動 | P3 CSS |
| 5.6 換行不撐破 | P3 CSS |
| 5.7 擋住的失敗自動展開 | P3 展開狀態 |
| 5.8 展開不送動作 | P3 展開控制 |
| 6.1 真的讀回來才標完成 | P1 沿用 `done` 規則 |
| 6.2 擋住的失敗留在讀取畫面 | P1 失敗規則；P3 失敗說明沿用 |
| 6.3 沒有會送出動作的按鈕 | P2、P3、P4：只有兩顆不送出動作的 |
