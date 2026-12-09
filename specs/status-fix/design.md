# 設計文件 — status-fix

## 1. Overview

控制台判一筆任務「進行中、待派工、待決定」的地方只有一處：`src/server/line/place.ts` 的 `derivePlace`。要改的是它的兩個判斷，再加一句「在等什麼」，讓異常框的任務在清單裡說得出原因。

| 要改 | 怎麼改 |
|---|---|
| 進行中 | 加一個條件：這筆任務的標籤在派工表裡有 skill。沒有 skill 的標籤（`fac-needs-info`、`fac-needs-decision`、`fac-wont-do`、`fac-evidence`）不判進行中 |
| 異常框 | 異常框的任務一律判待決定，排在進行中之前判 |
| 在等什麼 | 異常框的任務沒有要廠主做的標籤時，補一句異常原因，進 `line.waiting` 與 `line.waiting_items` |

畫面不加元件。狀態列、待決定區、決定頁、手機首頁本來就讀 `place.state` 與 `line.waiting`，判法改了它們跟著變。

## 2. Goals / Non-Goals

**Goals**
- 停在不派工標籤的任務不顯示進行中
- 異常框的任務算待決定，三種原因一視同仁
- 筆數與各處清單同一批

**Non-Goals**
- 不改 `.factory/dispatch.py` 的 `finish()`（工廠零件）
- 不改誰算異常
- 不加修復按鈕
- 不動 `SPEC.md` 的不變量

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| 初始資料 | 預覽的初始資料裡，要有一筆停在不派工標籤、而派工紀錄對得上的任務，與一筆沒有要廠主做標籤的異常任務 |
| 判狀態 | `derivePlace` 的進行中與待決定判法，加上 `scripts/seed-verify.mjs` 裡照抄的那一份 |
| 異常的在等什麼 | 異常框任務的「在等什麼」文字，與手機首頁、決定頁、待決定區如何讀到它 |
| 名詞表 | `CONTEXT.md`「這個產品」那一節與新判法不符的句子 |

## 4. Architecture

```mermaid
flowchart LR
  A[derive.ts 的 deriveLine] --> B[place.ts 的 derivePlace]
  B --> C[read.ts 的 toTask]
  A --> D[waiting.ts]
  C --> E[Task 的 place 與 line]
  E --> F[狀態列 待決定區 決定頁 手機首頁]
```

| 步驟 | 說明 |
|---|---|
| A、D | 沿用。`line.waiting` 仍由標籤與規格關卡產出 |
| B | 改判法 |
| C | 在 `toTask` 裡，`derivePlace` 之後，所在框是異常、而且 `line.waiting` 是空的，就補異常原因 |
| F | 只讀，不改 |

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/server/line/place.ts` | 改：進行中加 skill 條件；異常先判待決定 | 判狀態 |
| `src/server/line/place.test.ts`（既有的 place 測試檔） | 改：新增案例 | 判狀態 |
| `scripts/seed-verify.mjs` | 改：`placeAll` 照新判法 | 判狀態 |
| `scripts/seed-verify.test.mjs` | 改：跟著新判法 | 判狀態 |
| 預覽初始資料（`seed-verify.mjs` 檢查的那一組，`dispatch-state.json`、`dispatch-outcome.json` 與任務清單） | 改：加兩筆 | 初始資料 |
| `src/server/line/waiting.ts` | 改：新增 `anomalyWaitingItems` | 異常的在等什麼 |
| `src/server/routes/read.ts` | 改：`toTask` 補異常原因 | 異常的在等什麼 |
| `src/server/line/waiting.test.ts` | 改：新增案例 | 異常的在等什麼 |
| `CONTEXT.md` | 改：「這個產品」的區塊說明 | 名詞表 |

網頁端（`WaitingList.tsx`、`MobileHome.tsx`、`cells.ts`、`DecidePage.tsx`、`queue.ts`）不改：它們已經讀 `place.state`、`line.waiting`、`line.waiting_items`。

## 6. Components & Interfaces

### 6.1 `derivePlace`（Full Block）

判狀態的順序：

| 順序 | 條件 | state |
|---|---|---|
| 1 | 所在框是異常 | waiting |
| 2 | 這筆任務在 `dispatch-running.json` 裡（廠主追加，#502，取代原本「派工紀錄對得上、結果簽名不同、標籤有 skill」） | running |
| 3 | `line.waiting` 不是空的，或所在框是關卡 | waiting |
| 4 | 其他 | queued |

| 輸入 | 從哪來 |
|---|---|
| 在不在跑 | `PlaceInput.running`，由 `LineContext.runningTasks()` 供應，讀 `dispatch-running.json`（`readRuns`）。進行中的筆數因此不會超過那個檔案的筆數，也就是 `dispatch.parallel` + 1 |
| 所在框 | 既有的 `boxOf` |
| 派工紀錄、結果簽名 | 既有的 `PlaceInput.dispatch`、`PlaceInput.outcome` |

邊界條件：

| 情況 | 結果 |
|---|---|
| 異常框，同時帶要廠主做的標籤 | waiting，只算一次（`Task` 只有一個 `place`） |
| 異常框，在 `dispatch-running.json` 裡 | waiting，不判 running（Requirement 2 第 5 條） |
| `fac-review-flagged`，在 `dispatch-running.json` 裡（驗證站在跑） | running，維持現狀 |
| 有 skill 的單一標籤，不在 `dispatch-running.json` 裡 | 不判 running，照等或排隊（派工紀錄對得上也一樣） |
| `fac-needs-info`、`fac-needs-decision`、`fac-wont-do` | 不在 `dispatch-running.json` 裡，所以不判 running。`line.waiting` 不是空的，所以是 waiting |
| `fac-evidence` | 同上。所在框是驗證關卡，所以是 waiting |
| 表外的標籤 | 所在框是異常，waiting |
| 異常框的 `since` | 維持 null，排在同級之後 |

### 6.2 `anomalyWaitingItems`（Full Block）

新增在 `src/server/line/waiting.ts`。

| | |
|---|---|
| 輸入 | `statusLabels: string[]`、`pullCount: number`、`unknownLabels: string[]` |
| 輸出 | `WaitingItem[]`：每一個原因一條，`kind` 是 `other`，`text` 是「異常：<原因>」 |
| 原因 | 多狀態（`statusLabels.length >= 2`）、多PR（`pullCount >= 2`）、例外（前兩者都不成立時的保底） |
| 原因不只一種 | 每一種各一條，順序是多狀態、多PR、例外 |

使用處在 `toTask`：`place.box === "異常"` 且 `derived.waiting` 是空的，才把它產出的條目放進 `line.waiting_items`，並讓 `line.waiting` 同長同序（沿用 `computeWaiting` 的約定）。`line.waiting` 本來就有字的任務（帶要廠主做的標籤）不動，所以不會有兩次。

| 畫面欄位 | 從哪拿到 |
|---|---|
| 待決定區「在等什麼」 | `Task.line.waiting`，`WaitingList.tsx` 已經讀它 |
| 手機首頁「在等什麼」 | `Task.line.waiting_items[0].text`，`MobileHome.tsx` 已經讀它 |
| 手機首頁「回電腦做」 | `kind` 是 `other` 時 `MobileHome.tsx` 已經寫 |
| 決定頁的待決定順序 | `decisionQueue` 讀 `place.state`，已存在 |
| 狀態列待決定筆數 | `waitingTasks` 讀 `place.state`，已存在 |

手機首頁的過濾是 `line.waiting.length > 0`。異常任務因為補了文字而進得去，不用改 `MobileHome.tsx`。

### 6.3 `scripts/seed-verify.mjs`（Summary Only）

它的 `placeAll` 是 `derivePlace` 的鏡像，用來檢查初始資料夠不夠錄。照 6.1 的順序改一份，並更新那一句「異常框的任務不算排隊」的註解。

### 6.4 初始資料（Summary Only）

加兩筆：一筆停在 `fac-needs-decision`、派工紀錄對得上而結果簽名不同；一筆帶 `fac-ready` 與 `fac-in-pr` 兩個狀態標籤、沒有要廠主做的標籤。前者錄得到「不再顯示進行中」，後者錄得到異常任務出現在待決定區並寫出原因。

### 6.5 `CONTEXT.md`（Summary Only）

「這個產品」的區塊說明：狀態（待決定、進行中、待派工、異常）、待決定、手機首頁。說清楚異常框的任務算待決定，不算待派工與進行中。

## 7. Data Models

沒有新欄位。`Task.place`、`Task.line.waiting`、`Task.line.waiting_items` 的型別不變。

## 8. System Flows

```mermaid
flowchart TD
  S[一筆開著的任務] --> A{所在框是異常}
  A -->|是| W[待決定]
  A -->|否| B{在 dispatch-running.json 裡}
  B -->|是| R[進行中]
  B -->|否| C{line.waiting 有字 或在關卡}
  C -->|是| W
  C -->|否| Q[待派工]
```

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| `derivePlace` 單元測試 | 六個標籤各一案（`fac-needs-info`、`fac-needs-decision`、`fac-wont-do`、`fac-evidence`、`fac-review-flagged`、有 skill 的單一標籤）；異常三種原因各一案；異常加紀錄對得上不是進行中；異常加要廠主做的標籤是待決定 |
| `anomalyWaitingItems` 單元測試 | 三種原因各一條；兩種原因同時兩條；有要廠主做的標籤不補 |
| `toTask` 或 `assembleTasks` 測試 | 異常任務的 `line.waiting` 有字，`place.state` 是 waiting；筆數：待決定含異常，進行中與待派工不含 |
| 網頁測試 | 手機首頁列出異常任務並寫「回電腦做」；沒有等待時間的異常任務排在同級有等待時間的之後 |
| `seed-verify` | 鏡像與 `derivePlace` 同一組案例；初始資料含上面兩筆 |

## 10. Integration & Migration Notes

上線順序：初始資料 → 判狀態 → 異常的在等什麼 → 名詞表。

判狀態合併之後、異常的在等什麼合併之前，異常任務已在待決定區，「在等什麼」落在 `WaitingList.tsx` 既有的備援句「在異常等你」。手機首頁要等第三塊才列出它們。每一塊合併之後 CI 都是綠的。

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| 異常的 `since` | 沒有單一標籤可以算等多久，維持 null。已寫在 requirements 的「已自己定的」 |
| 狀態列筆數會變 | 預期的，廠主在任務上已說明 |
| 例外原因幾乎走不到 | 目前表外的標籤不進 `statusLabels`，保底那一條只為了不漏字。不改誰算異常 |
| `.factory/dispatch.py` 的 `finish()` | 不改。它繼續寫現在的標籤，控制台在讀的這一側就判得對 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1 | 6.1 順序 2 |
| 1.2、1.3 | 6.1 邊界條件（`line.waiting` 有字） |
| 1.4 | 6.1 邊界條件（驗證關卡） |
| 1.5、1.6 | 6.1 順序 2 |
| 2.1、2.4、2.5 | 6.1 順序 1 |
| 2.2 | 6.1 順序 1（不分原因）、6.2 |
| 2.3 | 6.2（`line.waiting` 本來就有字不補）、6.1 邊界條件 |
| 2.6 | 6.2 |
| 3.1、3.2 | 6.1（`waitingTasks`、`cells.ts` 讀 `place.state`） |
| 3.3 | 6.2 畫面欄位表（`decisionQueue`） |
| 3.4、3.5 | 6.2 畫面欄位表（`MobileHome.tsx`） |
| 3.6、3.7 | 6.1 邊界條件（`since` 為 null）、既有的 `compareSince` |
| 範圍：名詞表 | 6.5 |
| 範圍：測試 | 第 9 節 |
