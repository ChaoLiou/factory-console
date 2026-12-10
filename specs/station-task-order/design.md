# 技術設計 — station-task-order

來源任務：#723。需求見 `requirements.md`。

## 1. Overview

產線圖每一框的任務順序，現在是 `tasksInBox`（`sortInBox`：等級優先，同級才分狀態）加 `orderQueued`（把在等的排到排隊那幾個位置的後面）。要改成：先分四組（進行中、等廠主決定、待派工、在等），組內等級高的在前，同級照現有次序。

做法：新增一個框內排序函式 `orderInBox`，一次排完四組，取代產線圖與換框比對裡的 `orderQueued`。`sortInBox` 與 `compareSince` 不動，其他用到它們的地方因此不變。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 框內四組順序，組內等級優先 | 改 `sortInBox`、`compareSince`、`waitingTasks` |
| 畫在框內與收進「＋N 筆」的順序一致 | 動待決定清單、決定頁、手機首頁的順序 |
| 換框閃動的「看得到的卡」與畫面同一份順序 | 動「在等」的判法（`classifyQueued`） |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| 框內排序 | 新增 `orderInBox`，產線圖與換框比對改用它，舊的 `orderQueued` 移除，測試跟著改 |

只有一塊。改動小，拆開沒有可以獨立合併的單位。

## 4. Architecture

```mermaid
flowchart LR
  T[tasks] --> F[tasksInBox 過濾加 sortInBox]
  K[classifyQueued 的 kinds] --> O[orderInBox]
  F --> O
  O --> P[PipelineMap 畫框]
  O --> M[moves.visibleNumbers]
```

| 節點 | 說明 |
|---|---|
| tasksInBox | 照舊：開著、在這一框的任務 |
| orderInBox | 新。四組加組內次序 |
| PipelineMap／moves | 兩處都呼叫 orderInBox，順序因此同一份 |

## 5. File Structure Plan

| 檔案 | 改什麼 |
|---|---|
| `src/web/map/PipelineMap.tsx` | 新增 `orderInBox`、移除 `orderQueued`，`PipelineMap` 改呼叫它 |
| `src/web/map/moves.ts` | `visibleNumbers` 改呼叫 `orderInBox` |
| `src/web/severity/severity.test.tsx` 與測 `orderQueued` 的測試 | 改成測 `orderInBox` |
| `src/web/map/moves.test.ts`（若有） | 跟著新順序 |

## 6. Components & Interfaces

### orderInBox — Full Block

```
orderInBox(list: Task[], kinds: ReadonlyMap<number, BlockView>): Task[]
```

| 項目 | 規則 |
|---|---|
| 輸入 | 一框裡開著的任務（`tasksInBox` 的結果）與 `classifyQueued` 的分類 |
| 回傳 | 新陣列，不改輸入 |
| 組別 | 0：`place.state` 是 running。1：waiting（等廠主決定）。2：queued 且 kind 是 free、unknown、pending，或 `kinds` 沒有它。3：queued 且 kind 是 waiting |
| 組內 | 先 `compareSeverity`，同級再 `compareSince` |
| `place` 是 null | 開著的任務進得了框都有 `place`；防呆時歸組 2，照 `compareSince` 退回編號 |
| 空的組 | 不留位置，自然略過 |

欄位來源（畫面不新增欄位）：

| 用到的值 | 從哪來 |
|---|---|
| 狀態 | `Task.place.state`（既有） |
| 在等 | `kinds.get(number)?.kind === "waiting"`（既有，`BlockView`） |
| 等級 | `Task.severity`（既有）與 `compareSeverity` |
| 等最久 | `compareSince` 讀 `place.since`（既有） |

「＋N 筆」：`BoxCards` 取 `tasks.slice(0, perRow * rows)`，傳進去的陣列已經排好，收起來的那幾張自然照同一個順序。不用改 `BoxCards`。

### 其他塊 — Summary Only

`moves.visibleNumbers`：只換呼叫的函式。`sortInBox`、`waitingTasks`、`MobileHome`、`WaitingList`、`queue.ts`：不碰。

## 7. Data Models

沒有新資料、沒有新欄位、沒有新型別。

## 8. System Flows

畫面每次重畫時，每一框做一次過濾加排序。

| | |
|---|---|
| 多久被叫一次 | 跟著 `tasks` 或 `kinds` 變、或元件重畫時，每框一次。沒有新增輪詢與計時器 |
| 一次做多少事 | 記憶體裡排一個框的任務，沒有讀檔、沒有請求 |

乘起來沒有新增任何 I/O。

## 9. Testing Strategy

| 測什麼 | 對到 |
|---|---|
| 等級高的待派工排在等級低的進行中後面 | Requirement 1 第 1、5 條 |
| 四組依序：進行中、等廠主、待派工、在等 | Requirement 1 第 1 條 |
| 關聯未知、關係還沒讀與待派工混排，照等級與編號 | Requirement 1 第 2 條 |
| 組內等級高在前；同級等廠主的等最久在前，其餘照編號 | Requirement 1 第 3 條 |
| `shown` 與「＋N 筆」那幾張合起來等於 `orderInBox` 的順序 | Requirement 1 第 4 條 |
| 缺某一組時順序不留空位 | Requirement 1 第 6 條 |
| `sortInBox` 的既有測試、`queue.test.ts`、`MobileHome.test.tsx` 不改也要過 | Requirement 2 第 1、2、3 條 |
| 這次沒有新增動作與請求（沒有新的 fetch／POST） | Requirement 2 第 4 條 |
| 換框閃動：順序變了之後，看得到的卡與畫面一致 | Requirement 1 第 4 條 |

不需要請求預算測試：沒有新增輪詢、計時器或路由。

## 10. Integration & Migration Notes

單一塊，單一 PR。沒有資料搬移，沒有上線順序問題。

## 11. Open Questions / Risks

| | |
|---|---|
| 「等待中」理解成「在等」 | 已在 requirements 照建議走，猜錯改 Requirement 1 第 1 條與 `GROUP` 的組別 |
| 驗證 | 預覽要有同框同時含進行中、待派工、在等的初始資料才錄得到順序。沒有的話驗證站證據指向測試 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1 四組順序 | orderInBox 組別 |
| R1.2 待派工含未知與還沒讀 | orderInBox 組 2 |
| R1.3 組內等級優先 | orderInBox 組內次序 |
| R1.4 ＋N 筆同順序 | orderInBox 的輸出餵給 BoxCards，visibleNumbers 同一個函式 |
| R1.5 進行中在前 | orderInBox 組別 |
| R1.6 缺組不留位 | orderInBox（略過空組） |
| R2.1–2.3 其他排序不變 | 不碰 sortInBox 與其呼叫處，既有測試守著 |
| R2.4 無新動作 | 全塊只改記憶體排序 |
