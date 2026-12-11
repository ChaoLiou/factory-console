# 設計文件 — poll-slim

## 1. Overview

`/api/poll` 現在對每一筆任務（356 筆，347 筆已關掉）都帶完整的 `line`，回應約 12 MB，每次伺服器處理 2～3 秒 CPU。這一筆做四件事，有順序：

1. 前端先學會接「瘦的任務」：瘦的那一筆不蓋掉已經讀過的完整版。
2. 伺服器對已關掉的任務送瘦的版本（拿掉 `line.stations`、`line.edges`），並把已關掉任務的計算結果暫存起來。
3. 寫一支測試，把回應大小與暖的處理時間釘在上限。
4. 測試守得住之後，才把重讀間隔從 30 秒改成 10 秒。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 回應 ≤ 2 MB、暖的一次處理 ≤ 1 秒（356 筆夾具） | 開著的任務的 `line` 不動 |
| 首頁、任務頁、決定頁、關卡通知顯示的內容瘦身前後相同 | 不改 `WARM_POLL_BUDGET` 與任何 GitHub 預算數字 |
| 間隔 10 秒，首頁與非首頁共用同一個常數 | 不換成推送；不動 `seed-poll-ms` 的範圍 |
| 不增加打 GitHub 的次數 | 不改 `/api/load` 與其他讀任務的路由 |

## 3. Boundary Commitments

| Boundary | 內容 | 依賴 |
|---|---|---|
| B1 前端接住瘦的任務 | `Task` 加一個 `slim` 標記；`usePoll` 與 `useGateWatch` 收到瘦的任務時，用先前讀過的完整版換回去 | 無。伺服器還沒送瘦的，所以這一塊合併後行為不變 |
| B2 伺服器瘦身與暫存 | `/api/poll` 對已關掉的任務送瘦的版本；已關掉任務的整理結果暫存 | B1 |
| B3 大小與時間的測試 | 356 筆夾具上守住 2 MB、1 秒，跑在 `npm test` | B2 |
| B4 間隔改 10 秒 | 共用常數 30000 改 10000，文字與測試跟著走 | B3 |

## 4. Architecture

```mermaid
flowchart LR
  GH[GitHub 讀取] --> LR[lightRead]
  LR --> AT[assembleTasks]
  AT --> SL[slimClosed]
  SL --> JS[/api/poll 回應/]
  JS --> UP[usePoll]
  JS --> GW[useGateWatch]
  LD[/api/load 的完整任務/] --> MG[mergeSlim]
  UP --> MG
  GW --> MG
  MG --> PG[首頁、任務頁、決定頁]
```

| 圖上的塊 | 說明 |
|---|---|
| `slimClosed` | 新增。只處理 `state === "closed"` 的任務 |
| `mergeSlim` | 新增。瘦的任務換回先前讀過的完整版；沒有完整版就照瘦的 |

**為什麼前端要換回去：** 任務頁與決定頁的 `pageTasks` 直接用 `poll.tasks`（`src/web/App.tsx:145`），而任務頁讀 `line.stations`（`StationTabs.tsx`、`Timeline.tsx`、`TaskSummary.tsx`）。已關掉的任務打開任務頁，若直接用瘦的就會是空的。完整版從哪來：`/api/load` 打開時那一次、以及先前的重讀。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/shared/model.ts` | `Task` 加 `slim?: true` | B1 |
| `src/web/poll/mergeSlim.ts` | 新增 | B1 |
| `src/web/poll/usePoll.ts` | 收到的任務過 `mergeSlim`，保留完整版的對照表 | B1 |
| `src/web/notify/useGateWatch.ts` | 同上 | B1 |
| `src/web/poll/mergeSlim.test.tsx` | 新增 | B1 |
| `src/server/poll/slim.ts` | 新增。`slimClosed` | B2 |
| `src/server/poll/light-read.ts` | `assembleTasks` 之後呼叫 `slimClosed`；已關掉任務的整理結果進 memo | B2 |
| `src/server/poll/memo.ts` | 多一格已關掉任務的整理結果 | B2 |
| `src/server/poll/slim.test.ts` | 新增 | B2 |
| `src/server/poll/poll-size.test.ts` | 新增。356 筆夾具、大小與時間上限 | B3 |
| `src/shared/poll.ts` | `POLL_INTERVAL_MS` 30000 → 10000 | B4 |
| `src/server/routes/poll.ts`、`src/shared/model.ts`、`src/web/notify/useGateWatch.ts`、`src/web/quota/useQuota.ts`、`src/web/poll/usePoll.ts` | 註解裡的「30 秒」跟著改 | B4 |
| 現有測試裡寫死 30000 或「每 30 秒」的 | 改成引用常數 | B4 |

不改 `.factory/checks.json`：`commands.test` 是 `npm test`，新測試放進去就被 CI 擋得到。

## 6. Components & Interfaces

### 6.1 B1 `mergeSlim`（Full Block）

型別：

```
mergeSlim(incoming: Task[], known: Map<number, Task>): Task[]
```

| 輸入 | 行為 |
|---|---|
| `incoming` 的某筆沒有 `slim` | 原樣用，並記進 `known`（取代舊的） |
| `incoming` 的某筆 `slim: true`，`known` 有同編號 | 用 `known` 的 `line`、`body`、`label_events`；其餘欄位（`state`、`status_labels`、`severity`、`place`、`pulls`、`closed_at`）用 `incoming` 的 |
| `incoming` 的某筆 `slim: true`，`known` 沒有 | 照瘦的用。畫面讀到空的 `stations` 的地方，不當壞掉 |
| `incoming` 沒有的編號 | 從 `known` 移掉 |

`known` 的起點是 `ready.tasks`（`/api/load` 的完整版）。`usePoll` 與 `useGateWatch` 各自一份，生命期同 hook。

邊界：`known` 的那一筆若與 `incoming` 的 `state` 不同（開著 → 關掉），以 `incoming` 的為準；`line` 用 `known` 的就是關掉之前的樣子，下一次整頁重讀時被完整版取代。這是已知的小落差，寫在第 11 節。

畫面欄位來源（4.4）：本塊沒有新欄位，畫面讀的都是 `Task`。

| 畫面讀的 | 來源 | 瘦身後 |
|---|---|---|
| `t.line.waiting`、`waiting_items`（首頁、手機首頁、待決定列表） | `Task.line` | 開著的任務完整，不變；關掉的任務 `waiting` 是 `[]`，不變 |
| `t.line.anomaly`、`current`、`unknown_labels`、`previous_state` | `Task.line` | 保留，只拿掉 `stations`、`edges` |
| `t.line.stations`、`edges`（任務頁、決定頁、`Walked`） | `Task.line` | 由 `mergeSlim` 換回完整版 |
| `t.place`、`t.pulls`、`t.closed_at`、`t.severity` | `Task` | 保留 |

### 6.2 B2 `slimClosed`（Full Block）

型別：

```
slimClosed(tasks: Task[]): Task[]
```

| 輸入 | 輸出 |
|---|---|
| `state === "open"` | 原樣，同一個物件 |
| `state === "closed"` | `{ ...task, slim: true, line: { ...task.line, stations: [], edges: [] } }` |

保留 Requirement 1.1 列的欄位。`body` 與 `label_events`：Requirement 1.1 沒列、1.3 也沒說要拿，先不動；**先量**。B2 的第一步是量出 12 MB 裡各欄位各占多少。只拿 `stations`、`edges` 就 ≤ 2 MB，就停在這裡。不到的話，已關掉的任務再多拿 `body` 與 `label_events`（`mergeSlim` 同樣換回），拿到達標為止，量測數字寫進 PR 內文。

**8～16 秒花在哪：** 本機 CPU 2～3 秒，其餘是 GitHub 讀取與傳輸。已知的大頭是 `toTask`（`src/server/routes/read.ts:42`）每次對 356 筆都跑 `deriveLine` 與 `derivePlace`。已關掉的任務不會再變，整理結果暫存：

| 暫存 | 值 |
|---|---|
| key | 任務編號 |
| 失效條件 | `updated_at` 變、`state` 變、動作紀錄（`line.traces()`）有新的、派工紀錄（`line.dispatchRecords()`）變、PR 清單裡該任務的 PR 變 |
| 存在哪 | `createMemo()` 同一個物件，只在行程記憶體；seed 模式不暫存（與現有 timeline 同） |

Summary：暫存的失效條件取交集會漏的話，寧可不暫存。若量出來 CPU 大頭不在 `toTask`，就不加暫存，只靠瘦身；那時 Requirement 2 第 2 條由測試判。

### 6.3 B3 大小與時間測試（Full Block）

| 項目 | 規定 |
|---|---|
| 夾具 | 356 筆任務，其中 347 筆已關掉，用記憶體裡的假 `ReadSource`。沿用 `poll.route.test.ts` 與 `poll-budget.test.ts` 的做法 |
| 大小 | 回應 JSON 的位元組數 ≤ `2 * 1024 * 1024` |
| 時間 | 先跑一次把暫存暖起來，再量第二次（`/api/poll` 進來到回應完成）。取三次裡最快的一次，≤ 1000 ms |
| 失敗訊息 | 印實際數字與上限 |
| 打 GitHub 的次數 | 同一個測試數，不得超過 `WARM_POLL_BUDGET`（`src/server/poll/budget.ts`）。Requirement 2 第 5 條 |

兩個上限是常數，寫在測試檔開頭，不從別處算。

### 6.4 B4 間隔（Summary Only）

`POLL_INTERVAL_MS` 改成 10000。`usePoll`、`useGateWatch`、`UpdatedAt` 都已經讀這個常數或 `intervalMs`，沒有寫死 30；改常數就跟著走。`seed-poll-ms` 的解析不動，只有預設值跟著常數。

## 7. Data Models

| 型別 | 改動 |
|---|---|
| `Task` | 加 `slim?: true`。只有 `/api/poll` 回應裡已關掉的任務有 |
| `Line` | 不改型別。瘦的任務 `stations: []`、`edges: []` |
| `PollResponse` | 不改 |

## 8. System Flows

一次重讀：

```mermaid
sequenceDiagram
  participant W as 前端
  participant S as /api/poll
  participant G as GitHub
  W->>S: GET（讀完上一次起 10 秒後）
  S->>G: 暖的一次最多 6 次讀取
  S->>S: 開著的任務現算，關掉的任務取暫存
  S->>S: slimClosed
  S-->>W: 回應 ≤ 2 MB
  W->>W: mergeSlim，換成 tasks
```

### 8.1 多久一次 × 一次多貴（4.6）

| | 現在 | 改後 |
|---|---|---|
| 多久一次 | 讀完等 30 秒，約 40 秒一次 | 讀完等 10 秒，約 11 秒一次（處理 ≤ 1 秒） |
| 一次伺服器做多少事 | 356 筆都整理，CPU 2～3 秒，12 MB | 開著的現算，關掉的取暫存，CPU ≤ 1 秒，≤ 2 MB |
| 一次打 GitHub | 暖的 5～6 次（`WARM_BASE` 5，開著的 PR 每個加 4） | 同上，**不變** |
| 每小時打 GitHub（一組輪詢） | 約 90 次 × 5～6 = 450～540 | 約 330 次 × 5～6 = 1650～2000 |

重讀的「畫面上的現在」每秒走，不重讀；「上一次拿到資料的時間」只在資料進來時變，兩者本來就分開（`useClock` 與 `lastOk`），不動。

**同時有幾組輪詢**（第 11 節）：首頁一組。任務頁與決定頁也有 `usePoll`，同時 `useGateWatch` 在非首頁也自己讀 `/api/poll`，所以任務頁是兩組。

## 9. Testing Strategy

| 測試 | 驗什麼 | 對到 |
|---|---|---|
| `slim.test.ts` | 開著的任務同一個物件；關掉的拿掉 `stations`、`edges`、帶 `slim`；Requirement 1.1 列的欄位逐一與完整版相等 | R1.1–1.3 |
| `mergeSlim.test.tsx` | 四種輸入各一條；任務頁對已關掉的任務在重讀後仍畫得出站與時間線 | R1.4、1.5 |
| 畫面快照 | 同一份夾具，瘦身前後首頁、任務頁、決定頁渲染結果相同 | R1.5 |
| 紅燈測試 | 在已關掉的瘦任務上讀 `stations` 的地方，讀到空陣列時測試要能抓到：掃 `src/web` 裡 `.line.stations`、`.line.edges` 的讀取點，每一處都要有對應的任務頁測試或明寫「只對完整版」 | R1.4 |
| `poll-size.test.ts` | 6.3 | R2.1–2.5 |
| 請求預算（4.6） | 沿用 `poll-budget.test.ts` 與 `home-request-budget.test.tsx`，間隔改 10 秒後上限重算：一段時間內 `/api/poll` 次數不超過 `時間 / 間隔 + 1` | R3.1、3.6 |
| 間隔測試 | 預設間隔來自常數；`seed-poll-ms` 照給的值；「每 N 秒重讀」文字隨常數 | R3.1–3.3、3.5 |

R3.4（任一條不成立就維持 30 秒）靠順序：B4 排在 B3 之後，而 B3 的測試跑在 `npm test`。B4 合併時 B3 的測試必須是綠的；之後有人改壞瘦身，測試紅，不能合併。

## 10. Integration & Migration Notes

| 順序 | 說明 |
|---|---|
| B1 → B2 → B3 → B4 | 每一塊合併後 CI 是綠的。B1 單獨合併不改行為。B2 要在 B1 之後，否則任務頁會空 |
| 上線後 | 開著舊分頁的人，舊前端收到瘦的任務會把已關掉的任務頁畫空。重新整理就好；控制台是本機單人用，不另做相容 |
| 退回 | B4 一行改回 30000 即可退回間隔；B2 退回就回到 12 MB |

## 11. Open Questions / Risks

| # | 風險 | 影響 | 現在的做法 |
|---|---|---|---|
| 1 | **GitHub 額度。** 間隔變 3 倍，一組輪詢每小時約 1650～2000 次。任務頁兩組（`usePoll` 加 `useGateWatch`）是 3300～4000 次；同時開兩個分頁再翻倍。額度與派工、工人共用，GitHub 一般 token 是每小時 5000 次 | 這一筆不放寬也不收緊預算（requirements 範圍不含）。額度橫幅（`poll.rate`）已經會顯示剩餘 | **要廠主知道。** 建議另開一筆任務：任務頁只留一組輪詢，並在伺服器對同一個行程的重讀結果暫存 ≥ 5 秒，同時間多個分頁共用一次讀取。這一筆不做 |
| 2 | 暫存失效條件漏了，已關掉的任務顯示舊資料 | 已關掉的任務幾乎不變；漏了的後果是歷史頁資料晚到 | 6.2 的失效條件逐條寫進 `slim.test.ts`；拿不準就不暫存 |
| 3 | 開著任務頁的任務在這個分頁生命期內被關掉，`known` 裡是關掉之前的 `line` | 站的時間線少最後一步，重整就補上 | 接受，寫在 `mergeSlim.test.tsx` |
| 4 | 暖的 1 秒在 CI 機器上可能因機器慢而不穩 | 測試偶爾紅 | 取三次最快的一次；仍不穩就回來問，不放寬數字 |
| 5 | 8～16 秒與本機 CPU 2～3 秒的差，花在 GitHub 讀取與傳輸，瘦身不會讓它變快 | 廠主體感的「快」有可能不到 | B2 的量測數字（CPU、傳輸、GitHub 各占多少）寫進 PR 內文；Requirement 2 只保證伺服器處理時間 |
| 6 | 剛重啟後的第一次（冷的，約 58 次 GitHub 請求）不在門檻內 | 重啟後第一次還是慢 | requirements 只守暖的一次，不改 |

## 12. Requirements Traceability

| 驗收條件 | 對到的塊 |
|---|---|
| R1.1 保留欄位 | 6.2 `slimClosed`（B2） |
| R1.2 開著的任務完整 | 6.2 `slimClosed`（B2） |
| R1.3 關掉的拿掉 `stations`、`edges` | 6.2 `slimClosed`（B2） |
| R1.4 讀了被拿掉的部分測試要紅 | 6.1 `mergeSlim`（B1）與第 9 節的紅燈測試 |
| R1.5 瘦身前後畫面相同 | 6.1 `mergeSlim`（B1） |
| R2.1 ≤ 2 MB | 6.3（B3），由 6.2（B2）達成 |
| R2.2 暖的 ≤ 1 秒 | 6.3（B3），由 6.2 的暫存（B2）達成 |
| R2.3 超過就紅並印數字 | 6.3（B3） |
| R2.4 跑在 `commands.test` | 6.3（B3），放進 `npm test` |
| R2.5 不增加打 GitHub 的次數 | 6.3（B3） |
| R3.1 間隔 10 秒、讀完起算 | 6.4（B4） |
| R3.2 非首頁用同一個間隔 | 6.4（B4），`useGateWatch` 與 `usePoll` 共用常數 |
| R3.3 文字跟著間隔 | 6.4（B4），`UpdatedAt` 讀 `intervalMs` |
| R3.4 不成立就維持 30 秒 | 第 9 節末段與第 10 節：B4 排在 B3 之後 |
| R3.5 `seed-poll-ms` 照給的值 | 6.4（B4），不動解析 |
| R3.6 同時最多一個請求 | 6.4（B4），`usePoll` 的 `ctl` 守門不動 |

每一塊都對得到至少一條驗收條件；B1 對 R1.4、R1.5，其餘同表。
