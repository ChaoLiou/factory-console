# 技術設計 — load-slim-closed

## 1. Overview

`/api/load` 的 `ready` 與 `tasks` 事件對已關的任務改送精簡版，沿用 `/api/poll` 已有的 `slimClosed`（#711）。精簡版拿掉 `line.stations` 與 `line.edges`。

兩個前端的洞要補，不然精簡之後畫面會悄悄變空：

- 歷史頁要的「走過幾站」「退回幾次」原本從 `stations`／`edges` 算。精簡版多帶兩個數字：`line.summary`。
- 任務頁與決定頁打開已關的任務時，向 `/api/tasks/:n` 讀完整版。

`mergeSlim` 現在假設「手上的舊版一定是完整版」。`/api/load` 也精簡之後這個假設不成立，要改。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| `/api/load` 在 496 筆（10 筆開著）的夾具上不超過 2 MB | 開著的任務的 `line` |
| 歷史頁、已完成頁、手機產線頁在已關的任務上讀到的內容不變 | `/api/load` 的處理時間（量了寫進 PR 內文） |
| 任務頁、決定頁打開已關的任務，動作紀錄照樣看得到 | `body` 與 `label_events` 的精簡 |
| 大小上限寫成測試，CI 擋得到 | `/api/tasks/:n` 回應內容 |

## 3. Boundary Commitments

| # | Boundary | 完成之後 |
|---|---|---|
| 1 | 前端能吃精簡版 | 型別多一格 `line.summary`；`slimClosed` 填它；`mergeSlim` 遇到精簡的舊版不當完整版；歷史頁讀它；任務頁與決定頁遇到精簡版會讀單筆。**這時 `/api/load` 還是送完整版，使用者看不到任何改變** |
| 2 | `/api/load` 送精簡版 | `ready` 與 `tasks` 事件的已關任務套 `slimClosed`；大小上限測試 |

順序：1 先、2 後。2 `--blocked-by` 1。倒過來的話，2 合併的那一刻任務頁讀不到動作紀錄、歷史頁的數字變 0。

## 4. Architecture

```mermaid
flowchart LR
  A[GitHub 讀取] --> B[assembleTasks]
  B --> C[slimClosed]
  C --> D["/api/load ready／tasks"]
  C --> E["/api/poll"]
  B --> F["/api/tasks/:n 完整版"]
  D --> G[useLoad]
  E --> H[usePoll／mergeSlim]
  G --> H
  H --> I[產線頁／歷史頁／已完成頁／手機]
  H --> J[useFullTask]
  F --> J
  J --> K[任務頁／決定頁]
```

| 節點 | 說明 |
|---|---|
| C | 已有的 `src/server/poll/slim.ts`。`/api/load` 與 `/api/poll` 共用，規則只有一份 |
| F | 不動。它現在就回完整版 |
| J | 新的。任務是精簡版才讀 F，並記住讀過的 |

## 5. File Structure Plan

| 檔案 | 動作 | 哪一塊 |
|---|---|---|
| `src/shared/model.ts` | `Line` 加選填的 `summary` | 1 |
| `src/server/poll/slim.ts` | `slimClosed` 填 `line.summary` | 1 |
| `src/web/poll/mergeSlim.ts` | 舊版是精簡的就照新版用，不當完整版 | 1 |
| `src/web/history/threads.ts` | 有 `summary` 就讀它，沒有照舊算 | 1 |
| `src/web/detail/useFullTask.ts` | 新增。精簡版換完整版的 hook | 1 |
| `src/web/detail/DetailPage.tsx` | 用 `useFullTask`，讀取中與失敗畫面 | 1 |
| `src/web/App.tsx` | `DecideRoute` 用 `useFullTask` | 1 |
| `src/web/decide/DecidePage.tsx` | 讀取中與失敗畫面 | 1 |
| `src/web/poll/mergeSlim.test.tsx` | 讀取點清單加 `useFullTask` 與 `summary` 的說明 | 1 |
| `src/server/poll/slim.test.ts` | 補 `summary` | 1 |
| `src/server/routes/load.ts` | `ready` 與 `tasks` 事件套 `slimClosed` | 2 |
| `src/server/routes/load-size.test.ts` | 新增。496 筆夾具的大小上限 | 2 |

## 6. Components & Interfaces

### 6.1 精簡版的形狀（Full Block）

`Line.summary?: { visited: number; back: number }`

| 欄位 | 從哪來 | 意思 |
|---|---|---|
| `visited` | `line.stations.filter((s) => s.visited).length`，在 `slimClosed` 拿掉 `stations` 之前算 | 走過幾站 |
| `back` | `line.edges.filter((e) => !e.required).reduce((n, e) => n + e.count, 0)`，同上 | 退回幾次 |

兩條公式與 `history/threads.ts` 現在的算法一字不差：算法只有一份，改成由 `slimClosed` 算、`threads.ts` 在 `stations` 是空而有 `summary` 時讀它。

邊界條件：

| 情況 | 結果 |
|---|---|
| 開著的任務 | 不帶 `summary`、不帶 `slim`，同一個物件 |
| 已關而 `stations` 為空（本來就沒有紀錄） | `summary` 是 `{ visited: 0, back: 0 }`，與現在算出來的相同 |
| `line` 是 `undefined`（`threads.ts` 現在有這一支） | 照舊回 `null`，不動 |

### 6.2 `mergeSlim`（Full Block）

| `incoming` | `known` 同編號 | 結果 |
|---|---|---|
| 完整版 | 任何 | 用 incoming，記進 `known` |
| 精簡版 | 完整版 | 換回完整的 `line`、`body`、`label_events`（照舊） |
| 精簡版 | 精簡版 | **照 incoming 用，保留 `slim: true`**。現在這一支會把精簡的 `line` 當完整版貼回、拿掉 `slim`，畫面會畫空的站 |
| 精簡版 | 沒有 | 照 incoming 用（照舊） |

### 6.3 `useFullTask`（Full Block）

`useFullTask(task: Task | undefined): { task: Task | undefined; state: "ready" | "loading" | "failed"; reason: string | null; retry: () => void }`

| 情況 | 回傳 |
|---|---|
| `task` 是 `undefined` | `{ task: undefined, state: "ready" }`，由呼叫端照舊處理「找不到」 |
| `task.slim !== true` | `{ task, state: "ready" }`，**不發請求** |
| `task.slim === true`，這一筆讀過了 | 讀過的完整版，`state: "ready"`，不發請求 |
| `task.slim === true`，沒讀過 | 發一次 `GET /api/tasks/:n`，期間 `state: "loading"` |
| 讀失敗（非 2xx、網路、JSON 壞） | `state: "failed"`，`reason` 是回應文字原文或例外訊息原文；`retry` 重發 |

- 讀過的記在 hook 的 `Map<number, Task>`，生命期是那個畫面。同一次打開期間重讀（poll）換了新的精簡版也不重讀。
- 離開那筆任務就中止進行中的請求。
- 讀回來的完整版只換 `line`、`body`、`label_events`、`cached_at`；其餘欄位用清單裡最新的（poll 比較新）。
- 有 `cached_at` 的那筆，`CacheNote` 的「更新」仍走它自己的 `setFresh`，不動。

### 6.4 畫面（Summary Only）

任務頁與決定頁：`state` 是 `loading` 就畫「讀取中」，`failed` 就畫原因原文與「重試」按鈕；兩者都不畫站與時間線。沿用 `DetailPage` 現有的「讀取中」那一段的版型，不新增畫面方案。

### 6.5 畫面欄位從哪來（4.4）

| 畫面 | 欄位 | 從哪來 |
|---|---|---|
| 歷史頁 | 走過幾站、退回幾次 | `Line.summary`（新增，6.1）；開著的任務與沒有 `summary` 的照舊從 `stations`／`edges` 算 |
| 已完成頁、手機產線頁 | `waiting`、`anomaly`、`current`、`unknown_labels`、`previous_state` | 既有的 `Line` 欄位，精簡版留著 |
| 任務頁、決定頁 | 站、時間線、動作紀錄 | `/api/tasks/:n` 回的 `Task`（既有） |

## 7. Data Models

只多一格：`Line.summary?`（6.1）。`Task.slim?: true` 已有。沒有儲存。

## 8. System Flows

| 流程 | 多久一次 | 一次做多少事 |
|---|---|---|
| `/api/load` | 打開控制台一次 | 組全部任務，已關的拿掉 `stations`／`edges`。多一次 map，不多讀 |
| `/api/poll` | 每 10 秒（不動） | 不動 |
| `useFullTask` 讀單筆 | 使用者打開一筆已關的任務一次，不輪詢 | `/api/tasks/:n` 現有的成本：列任務、列 PR、列規格檔、讀這一筆的時間線。已關任務不開著畫面就不打 |

沒有新的輪詢與計時器。`/api/tasks/:n` 的成本由使用者點進任務頁的次數決定，不隨時間增加。

## 9. Testing Strategy

| 測什麼 | 怎麼測 |
|---|---|
| `slimClosed` 的 `summary` 與 `threads.ts` 舊算法在同一份夾具上相同 | 單元測試，已有 `slim.test.ts` 補 |
| `/api/load` 的已關任務是精簡版、開著的是完整版 | route 測試，讀 `ready` 與 `tasks` 兩種事件 |
| **大小上限** | `load-size.test.ts`：夾具 496 筆、10 筆開著，每筆已關的任務帶大的 `trace.rounds[].tools`。量 `ready` 事件的位元組，超過 2 MB 就紅，訊息印實際數字與上限。跑在 `commands.test`（`npm test`）裡 |
| `mergeSlim` 精簡對精簡 | 單元測試，6.2 那張表每一列一個案例 |
| 歷史頁精簡前後數字相同 | 同一份夾具，跑 `threads.ts` 兩次比對 |
| `useFullTask` | 讀取中、失敗（原文與重試）、成功、同一筆最多讀一次（數 fetch 次數）、開著的任務 0 次 |
| 沒有畫面偷讀被拿掉的欄位 | 沿用 `mergeSlim.test.tsx` 的讀取點清單，新增或改到的檔案寫明處理方式 |

請求預算：`useFullTask` 的測試數 fetch，同一筆同一次打開最多 1 次，poll 兩輪之後仍是 1 次。

## 10. Integration & Migration Notes

先合併 1 再合併 2。1 合併後 `/api/load` 還是完整版，行為不變；2 合併之後才生效。回滾 2 就回到完整版，前端 1 在完整版上也正常（不讀單筆）。沒有資料遷移。

沒有新的預覽情境，不改 `contract.json`。

## 11. Open Questions / Risks

| 風險 | 說明 |
|---|---|
| 處理時間可能降得不多 | 19.7 秒有多少是傳輸，沒量過。2 合併後在生產實例量，寫進 PR 內文 |
| `/api/tasks/:n` 本身慢 | 它每次列全部任務。已關任務的任務頁第一次打開會等。要不要快取是另一筆，這一筆不做 |
| 手機回答畫面（`MobileAnswer`）只對開著的任務用 `stations` | 已關的任務沒有回答動作；精簡版找不到「分辨」站時 `find` 得 `undefined`，與現在已關任務沒有那一站時相同 |

## 跟別的規格重疊

| 規格 | 加的是同一個東西嗎 | 怎麼辦 |
|---|---|---|
| #1018 showcase-snapshot | 不是，只是改同一個檔案 `src/web/App.tsx`。#1018 在頂端列放 `SnapshotTime`、旗標時不起輪詢計時器；這一筆只在 `DecideRoute` 用 `useFullTask` | 不用等 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1、R1.2、R1.3、R1.4、R1.5 | 6.1（`slimClosed`）、5 的 `load.ts`（Boundary 2） |
| R1.6、R1.7、R1.8 | 9 的大小上限（Boundary 2） |
| R2.1 | 6.1 `summary`、6.5 歷史頁（Boundary 1） |
| R2.2 | 6.5 已完成頁與手機（既有欄位，精簡版留著） |
| R2.3 | 9 的讀取點清單 |
| R2.4 | 6.2 `mergeSlim`（Boundary 1） |
| R3.1、R3.5、R3.6 | 6.3 `useFullTask`（Boundary 1） |
| R3.2、R3.3 | 6.3 與 6.4 |
| R3.4 | 6.3「讀回來的完整版」 |
