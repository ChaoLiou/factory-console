# 設計文件 — task-move-flash

## 1. Overview

產線圖（`src/web/map/PipelineMap.tsx`）每次拿到新的任務清單，就拿每一筆開著的任務現在的框，跟這個分頁上次畫出來時記下的框比。不同的那幾筆，卡片閃一輪（3 次、共 1.8 秒）。

「上次記下的框」放在前端模組的記憶體裡，不放在元件的 state。產線頁離開時元件會被拆掉，放在 state 就會丟，「離開期間換框的回來要閃」就做不到。

不動 server、不動 `src/shared/model.ts`、不動 API。換框是前端拿兩份 `Task` 清單比出來的。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 換框的卡片閃 | 新出現、關掉的任務提示（requirements 範圍不包含） |
| 離開期間換框的，回來也閃 | 手機版、清單、右欄 |
| 減少動態時改靜態標示 | 把位置存進瀏覽器、記換框歷史 |
| 預覽造得出換框的情境 | 改 `/api/poll` 或任何 server 程式 |

## 3. Boundary Commitments

| # | Boundary | 一句話 |
|---|---|---|
| 1 | 換框比對 | 純函式：兩份位置比出誰換了框、誰看得到；加上模組記憶體裡的「上次位置」 |
| 2 | 閃的畫面 | 把比對結果接到產線圖：hook、卡片的 class、樣式、減少動態 |
| 3 | 初始資料與預覽情境 | 新的變化檔、`seed:verify` 的檢查、`contract.json` 登記情境 |

依賴順序：1 → 2。3 與 1、2 無程式依賴，但 2 的畫面要錄得到，要 3 先在。**3 排第一。** 見 tasks 第 5.3 第三關。

## 4. Architecture

```mermaid
flowchart LR
  A[App usePoll] --> B[Home]
  B --> C[PipelineMap]
  C --> D[useMoveFlash]
  D --> E[moves.ts 比對]
  E --> F[(lastSeen 模組記憶體)]
  D --> G[BoxView]
  G --> H[MapCard 閃的 class]
```

| 圖上的 | 意思 |
|---|---|
| App usePoll | 既有。首頁每 30 秒重讀，離開首頁停，回來立刻讀一次 |
| useMoveFlash | 新。每次 `tasks` 變，比對、記下、回傳正在閃的編號集合 |
| lastSeen | 新。`Map<編號, Box> \| null`，模組層級。`null` 是這個分頁還沒畫過 |
| MapCard 閃的 class | 新。只有 class，不改版面 |

為什麼 `lastSeen` 不放 `App`：`App` 活著沒錯，但把它一路傳進 `Home` 要多改兩層的介面。模組層級的變數跟分頁同壽命，重新整理就是新的模組，剛好是需求 2.4 要的。

## 5. File Structure Plan

| 檔案 | 動作 | Boundary |
|---|---|---|
| `src/web/map/moves.ts` | 新增 | 1 |
| `src/web/map/moves.test.ts` | 新增 | 1 |
| `src/web/map/useMoveFlash.ts` | 新增 | 2 |
| `src/web/map/PipelineMap.tsx` | 改：呼叫 hook，把 `flashing` 傳給 `BoxView` | 2 |
| `src/web/map/MapCard.tsx` | 改：多一個選填的 `flash` | 2 |
| `src/web/styles.css` | 改：`.map-card.flash` 與減少動態 | 2 |
| `src/web/Home.test.tsx` | 改：加閃的測試 | 2 |
| `seed/poll/move-three.json` | 新增 | 3 |
| `scripts/seed-verify.mjs` | 改：變化檔清單加一個，加兩條檢查 | 3 |
| `scripts/seed-verify.test.mjs` | 改：對應的測試 | 3 |
| `.factory/contract.json` | 改：`preview.scenarios` 加一條 | 3 |

## 6. Components & Interfaces

### 6.1 換框比對（Boundary 1）— Full Block

**moves.ts** 匯出：

| 名稱 | 型別 | 意思 |
|---|---|---|
| `positionsOf(tasks)` | `(Task[]) => Map<number, Box>` | 開著、`place` 不是 `null` 的任務，編號對到 `place.box`。與 `tasksInBox` 同一個條件 |
| `visibleNumbers(tasks)` | `(Task[]) => Set<number>` | 每一框 `tasksInBox(tasks, box).slice(0, cellOf(box).cap)` 的編號合起來。就是真的畫在框裡的卡片 |
| `diffMoves(prev, tasks)` | `(Map<number, Box> \| null, Task[]) => { next: Map<number, Box>; moved: number[] }` | `next` 是現在的位置。`prev` 是 `null` 時 `moved` 是空的。否則 `moved` 是「`prev` 有、`next` 有、框不同、而且在 `visibleNumbers` 裡」的編號，由小到大 |
| `takeMoves(tasks)` | `(Task[]) => number[]` | 讀模組的 `lastSeen` 呼叫 `diffMoves`，把 `lastSeen` 換成 `next`，回傳 `moved` |
| `resetLastSeen()` | `() => void` | 把 `lastSeen` 設回 `null`。只給測試用 |

邊界條件：

| 情況 | 結果 | 對到 |
|---|---|---|
| `prev` 是 `null` | 不閃，只記下 | 2.3 |
| 編號不在 `prev` | 不閃 | 2.6 |
| 編號在 `prev`，但現在已關掉或 `place` 是 `null` | 不在 `next`，不閃。下一次它不在 `prev` | 2.7 |
| 框相同 | 不閃 | 1.1 |
| 換了框，但現在排在「＋N 筆」之後或那一框 `cap` 是 0 | 不在 `visibleNumbers`，不閃，也不改別人 | 1.5 |
| `tasks` 是空的 | `next` 是空的 Map（不是 `null`），之後出現的都算新的 | 2.6 |
| 同一份 `tasks` 連續呼叫兩次 | 第二次 `moved` 是空的（`lastSeen` 已經換掉）。重新渲染不會重閃 | 1.2 |

`lastSeen` 不寫進 `localStorage`、`sessionStorage`、cookie、網址。**只在模組變數裡。**

### 6.2 閃的畫面（Boundary 2）— Full Block

**useMoveFlash(tasks)** → `ReadonlySet<number>`

| 步驟 | 做什麼 |
|---|---|
| 1 | `useEffect`，依賴 `tasks`。呼叫 `takeMoves(tasks)` |
| 2 | `moved` 不是空的：把編號加進 state 的集合，並為每個編號設 1800 毫秒的計時器，到了就從集合拿掉 |
| 3 | 卸載：清掉全部計時器。集合隨 state 丟掉。`lastSeen` 不動 |

編號正在閃、又換了一次框：卡片換了父元素，React 會重新掛上，動畫從頭跑；計時器以最後一次為準（重設）。

**PipelineMap** 呼叫 `useMoveFlash(tasks)`，把結果傳給每個 `BoxView`，`BoxView` 對每張卡片傳 `flash={flashing.has(t.number)}`。

**MapCard** 多一個選填 prop `flash?: boolean`，為真時 `<a>` 多一個 class `flash`，並多 `data-flash=""`。其餘不動。

**畫面上每一個欄位從哪來**（4.4）

| 畫面上的 | 從哪來 | 狀態 |
|---|---|---|
| 哪張卡片閃 | `useMoveFlash` 回傳的編號集合，比對 `Task.number` | 新增（hook） |
| 卡片現在在哪一框 | `Task.place.box`（`src/shared/model.ts`，既有） | 既有 |
| 卡片上次在哪一框 | `moves.ts` 的 `lastSeen` | 新增 |
| 框裡畫到第幾張 | `Cell.cap`（`layout.ts`，既有） | 既有 |
| 閃幾次、多久 | 樣式裡的常數；計時器的 1800 與動畫 0.6 秒 × 3 要寫成同一個來源的常數 | 新增 |

畫面沒有新的文字欄位，沒有新的 API 欄位。`/api/poll` 回的 `Task` 已經有 `place.box`，tasks 限定的介面不用多開。

**樣式**

| 項目 | 規則 |
|---|---|
| 動畫 | `.map-card.flash`：`animation: 0.6s` 重複 3 次；改 `background-color` 與 `box-shadow`（外圈）在黃橘與原色間；**不用 `transform`、`margin`、`padding`、`border-width`、`outline-offset` 以外會影響版面的屬性** |
| 顏色 | 用既有 CSS 變數；沒有合適的就在 `styles.css` 加一個，淺色與深色各一值，兩者對卡片文字都要夠對比 |
| 減少動態 | `@media (prefers-reduced-motion: reduce)`：`.map-card.flash` 不播動畫，改靜態外圈。class 仍由計時器 1800 毫秒後拿掉，所以靜態標示也停 1.8 秒 |
| 框 | 不加任何 class，框不閃 |

### 6.3 初始資料與預覽情境（Boundary 3）— Summary Only

新增 `seed/poll/move-three.json`，格式與既有 `change.json` 相同（`issues[].labels` 取代標籤）。內容：同時把三筆開著的任務換到另一框，其中一筆的標題在產線圖卡片上超過兩行；三筆換進去的框都要讓它排在 `cap` 之內，這樣閃得到。三筆從 `seed/issues.json` 挑，編號與標籤由實作站決定，用 `seed:verify` 的新檢查把關。

`seed-verify.mjs` 的變化檔清單加 `move-three`，並多兩條檢查：

| 檢查 | 失敗訊息要指出 |
|---|---|
| 套用後至少三筆任務所在的框跟套用前不同 | 哪個檔、實際換了幾筆 |
| 其中一筆的標題長度夠長（照既有 `long_word_min` 與 80 字元那一類的做法，從 `seed/` 算，不寫死編號） | 哪個檔、缺什麼 |

登記預覽情境（4.5）：`.factory/contract.json` 的 `preview.scenarios` 加一條：`name` 「同時換框三筆」，`how` 「seed 模式，網址加 `?seed-poll-ms=2000&seed-poll-script=change:move-three`」，`from` 「specs/task-move-flash/」。既有的 `change` 變化檔也會換框，不用另外登記。

離開期間換框的情境（Requirement 2）：現有的 `?seed-poll-ms` 與 `seed-poll-script` 就造得出來 —— 到別的頁面停留超過重讀間隔再回來。**首頁不在時 `usePoll` 不讀**，所以「離開期間」的變化是回來後立刻讀的那一次拿到的，這就是要驗的路徑。不另外登記。

## 7. Data Models

| 項目 | 形狀 |
|---|---|
| `lastSeen` | 模組變數 `Map<number, Box> \| null`。不匯出，只經由 `takeMoves` 與 `resetLastSeen` 動它 |
| 閃的集合 | hook 的 state：`ReadonlySet<number>` |
| 共用型別 | 不改 `src/shared/model.ts` |

## 8. System Flows

| 情況 | 走法 |
|---|---|
| 第一次打開產線頁 | `lastSeen` 是 `null` → 只記下 → 不閃 |
| 開著時重讀，#N 換框 | `tasks` 變 → `takeMoves` 回 `[N]` → 卡片加 `flash` → 1.8 秒後拿掉 |
| 去別頁，期間 #N 換框，回來 | 元件卸載，`lastSeen` 留著 → 回來先畫舊的 `poll.tasks`（跟 `lastSeen` 同，不閃）→ 立刻重讀 → 新 `tasks` → `takeMoves` 回 `[N]` → 閃 |
| 重新整理 | 模組重載，`lastSeen` 是 `null` → 第一次不閃 |
| 重讀失敗 | `tasks` 不變 → 不比對 → 不閃 |
| 每秒時鐘更新 `now` | `tasks` 同一份 → effect 不重跑 |

## 9. Testing Strategy

| 層 | 測什麼 | 檔案 |
|---|---|---|
| 單元 | `diffMoves` 的每一種邊界（6.1 那張表）、`takeMoves` 重複呼叫 | `moves.test.ts` |
| 元件 | 換 `tasks` 之後那張卡有 `data-flash`、1.8 秒後沒有（fake timers）；同次三筆各自有；落在「＋N 筆」之後的沒有任何一張有；卸載再掛上、期間換框的有；第一次掛上沒有；寫入 `localStorage`、`sessionStorage`、`document.cookie` 的次數是 0 | `Home.test.tsx` |
| 樣式 | `styles.css` 的 `.map-card.flash` 不含會影響版面的屬性；有 `prefers-reduced-motion` 區塊且裡面把 `animation` 設為 `none` | `Home.test.tsx` 或新的樣式測試，照既有慣例 |
| 初始資料 | `seed:verify` 新檢查；`seed-verify.test.mjs` 的失敗案例 | `seed-verify.test.mjs` |
| 證據 | 驗證站在預覽用 `change:move-three` 錄三張一起閃；錄減少動態的靜態外圈 | — |

測試裡的初始資料編號從 `seed/` 讀，不寫死（`docs/tech-spec.md` 測試慣例）。

## 10. Integration & Migration Notes

三塊都只加不改既有行為。順序：Boundary 3 → 1 → 2。每一塊合併後 CI 都過：3 只加檔案與檢查；1 是沒人呼叫的新模組；2 接上。不需要資料遷移，不需要旗標。

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| 風險：閃得太吵 | 3 次、1.8 秒是廠主核准 requirements 時看過的。要調改常數就好 |
| 風險：兩個計時來源不一致 | 動畫 0.6 秒 × 3 與計時器 1800 毫秒分兩處寫，改一處忘了另一處，閃完了 class 還在或動畫被截斷。所以要寫成同一個常數來源，樣式測試比對 |
| 風險：首頁重新掛上時先畫舊資料 | 回到首頁的第一個畫面是上次的 `poll.tasks`，與 `lastSeen` 相同，所以不會誤閃；閃要等重讀回來。回來到閃之間有一次重讀的延遲 |
| 沒有未決的事要廠主答 | — |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1 換框閃 | 6.1 `diffMoves`、6.2 `useMoveFlash` 與 `MapCard flash` |
| 1.2 3 次、1.8 秒、回原樣 | 6.2 樣式與計時器 |
| 1.3 不改大小與位置 | 6.2 樣式的屬性限制 |
| 1.4 好幾筆各自閃 | 6.1 `moved` 是清單、6.2 集合 |
| 1.5 ＋N 筆之後不閃 | 6.1 `visibleNumbers` |
| 1.6 減少動態改靜態 | 6.2 樣式 `prefers-reduced-motion` |
| 1.7 不送事件 | 6.1 與 6.2 都只在前端算，沒有任何 fetch 或寫入 |
| 2.1 記下上次的框 | 6.1 `lastSeen`、`takeMoves` |
| 2.2 回來閃 | 6.1 `takeMoves`、第 8 節「去別頁」 |
| 2.3 第一次不閃 | 6.1 `prev` 是 `null` |
| 2.4 重新整理不保留 | 第 4 節模組變數；第 8 節 |
| 2.5 不寫瀏覽器儲存 | 6.1 末段；第 9 節元件測試 |
| 2.6 新出現不閃 | 6.1 邊界表 |
| 2.7 關掉不閃 | 6.1 邊界表 |
| 3.1 預覽讀得到換框 | 6.3 `move-three.json`（既有 `change.json` 也有換框） |
| 3.2 同時三筆、一筆長標題 | 6.3 `move-three.json` 與 `seed:verify` 檢查 |

塊對得到驗收條件：6.1 → 1、2；6.2 → 1、2；6.3 → 3。沒有塊在做沒人要的東西。
