# 設計文件 — poll-open-only

## 1. Overview

`/api/poll` 現在每一輪讀全部任務與全部 PR，再替已關的任務逐筆整理後送瘦的版本。這次改成：

- 只讀開著的任務清單與開著的 PR 清單。
- 用戶端在請求上帶「我手上算開著的編號」。伺服器拿它跟開著的清單比，消失的那幾筆各讀一次，放進回應的 `gone`。
- 已關任務留在用戶端。它們來自 `/api/load`，再加上 `gone` 報告的。「已完成 N 筆」、「在等誰」、主任務標題都從用戶端手上那一份算，不再靠 poll 重送。

伺服器不記「上一輪開著哪些」。哪些消失由用戶端說，所以伺服器重啟、開了兩個分頁，都不會漏。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 每一輪對 GitHub 只打兩份開著的清單，加上有變化的那幾筆 | 改輪詢間隔（10 秒） |
| 回應只帶開著的任務與這一輪消失的那幾筆 | 改 `/api/load`、改畫面 |
| 已完成頁、任務頁照舊自己讀 | webhook、改 `dispatch.py` |
| 請求數、回應大小、時間用測試寫死上限 | 改 `WARM_POLL_BUDGET` 等既有數字 |

## 3. Boundary Commitments

| # | Boundary | 一句話 |
|---|---|---|
| 1 | 伺服器只讀開著的 | 來源層多開著的清單與單筆讀取；`lightRead` 與 `/api/poll` 用它們，回應多 `gone` |
| 2 | 用戶端合併 | `usePoll` 帶 `open`，新的合併函式把開著的、已關的、`gone` 合成一份 |
| 3 | 上限測試 | 預算函式、夾具、三個上限與「歷史變長不增加」的測試 |

順序：1 → 2 → 3。2 要用 1 的回應形狀（`PollResponse.gone`），所以 2 等 1。3 要量 1 的請求數，而過渡路徑在 2 才拿掉，所以 3 等 1 與 2。

## 4. Architecture

```mermaid
flowchart LR
  load["/api/load（打開時一次）"] --> known["用戶端手上的全部任務"]
  poll["/api/poll?open=..."] --> server["lightRead"]
  server --> lists["開著的任務清單 + 開著的 PR 清單"]
  server --> gone["消失的幾筆，各讀一次"]
  lists --> poll
  gone --> poll
  poll --> merge["合併"]
  known --> merge
  merge --> page["產線頁"]
```

| 方塊 | 說明 |
|---|---|
| `/api/load` | 不動。給用戶端一份起點，已關的在裡面 |
| `lightRead` | 讀開著的清單，算出消失的，讀那幾筆 |
| 合併 | 開著的以這一輪為準；已關的留著；`gone` 加進去或拿掉 |

## 5. File Structure Plan

| 檔案 | 動作 |
|---|---|
| `src/server/source/types.ts` | `ReadSource` 加 `listOpenTasks`、`getTask`、`listOpenPullsLight` |
| `src/server/source/github.ts` | 實作：`state=open` 的清單；`GET /issues/{n}` 單筆 |
| `src/server/source/seed.ts` | 實作同上，讀種子檔 |
| `src/server/source/cached.ts` | 轉接新方法；`listOpenTasks` 同樣維護 `states` 與清掉開著任務的舊快取 |
| `src/server/poll/overlay.ts` | 預覽的變化也要蓋在新方法上 |
| `src/server/poll/light-read.ts` | 改用開著的清單；多收 `open` 編號；回 `gone` |
| `src/server/routes/poll.ts` | 讀 `open` 查詢參數，驗證後交給 `lightRead` |
| `src/shared/model.ts` | `PollResponse` 加 `gone`；`gaps` 的 key 加 `"gone"` |
| `src/server/poll/budget.ts` | 加開著的版本的預算函式 |
| `src/web/poll/usePoll.ts` | 帶 `open`；改用新的合併 |
| `src/web/poll/mergePoll.ts` | 新增。合併函式 |
| `src/web/poll/mergeSlim.ts` | 不動，`gone` 的瘦版本換回完整版時還用它 |
| `src/web/notify/useGateWatch.ts` | 跟著新的回應形狀（它自己讀 `/api/notifications`，見第 11 節） |
| `src/server/poll/poll-budget.test.ts` | 改成新的上限；加 2000 筆的案例 |
| `src/server/poll/poll-size.test.ts` | 同上，量回應大小 |
| `src/web/poll/mergePoll.test.ts` | 新增 |

## 6. Components & Interfaces

### 6.1 伺服器只讀開著的 — Full Block

**來源層**

| 介面 | 意思 |
|---|---|
| `listOpenTasks(): Promise<IssueRef[]>` | `state=open` 的任務，排掉 PR。形狀同 `listTasks` |
| `getTask(number)` | 讀單筆，回 `{ kind: "found", issue } \| { kind: "deleted" } \| { kind: "moved" }`。404 是 `deleted`；GitHub 回轉址是 `moved`；編號其實是 PR 也當 `deleted`。其他錯誤丟例外 |
| `listOpenPullsLight(memo)` | 同 `listPullsLight`，只讀 `state=open`。舊的 `listPullsLight` 不動（`/api/load` 與其他路由還用） |

**`lightRead` 多收一個參數**：`open: number[]`（用戶端說它手上算開著的編號，已去重）。通知路由不給，當成空的，`gone` 是空的。

流程：

1. 並行讀：開著的任務清單、開著的 PR 清單、規格（照舊）。
2. 任一份清單失敗 → 整輪丟例外。**不看**哪些消失。（Requirement 1.4）
3. `vanished` ＝ `open` 去掉開著清單裡有的編號，由小到大取前 `GONE_PER_ROUND`（20）個。其餘下一輪再讀。
4. 對每一個 `vanished` 並行：`getTask`。
   - `found`：用 `memo.timeline` 讀時間線，PR 取開著清單裡配得上的，再加上時間線裡 cross-referenced 的、不在開著清單裡的 PR 各 `getPull` 一次，然後 `assembleTasks` 與 `slimClosed`，放進 `gone`，`state` 照 issue（通常是 closed；若是 open 表示清單讀的那一刻之後才重新打開，照開著的放，下一輪它會在清單裡）。
   - `deleted`／`moved`：放進 `gone`，不帶任務。
   - 丟例外：不放進 `gone`，在 `gaps` 加 `{ key: "gone", reason }`。用戶端下一輪還是帶這個編號，所以下一輪再讀。（Requirement 1.5）
5. 開著的任務照舊走 `assembleTasks`，送完整版。欄位不變。（Requirement 1.6）

`gone` 的形狀：

```
gone: { number: number; result: "closed" | "deleted" | "moved"; task?: Task }[]
```

`task` 只有 `closed` 帶，且是 `slimClosed` 的瘦版本。

**`/api/poll` 路由**：讀查詢參數 `open`（逗號分隔的正整數）。非數字、非正整數、重複的丟掉；最多收 500 個。不合格的不報錯，只是不算。它只拿來比對編號，不拿去組任何對 GitHub 的路徑以外的東西——`getTask` 的編號用 `Number.isSafeInteger` 且大於 0 才用。

**邊界**

| 情況 | 結果 |
|---|---|
| 沒有任何消失 | 沒有額外請求，`gone: []` |
| 一次消失 30 筆 | 這一輪讀 20 筆，其餘下一輪 |
| 消失的那筆其實是 PR 編號被誤帶 | `getTask` 對 PR 的 issue 編號會回 `pull_request` 欄位；視為 `deleted`，不放進任務 |
| seed 模式 | 不用 memo，其餘同上。`overlay` 的「變了」「讀不到」要對得上新方法 |

PR 那一側：開著的任務若對應的 PR 已合併、而任務還開著，開著的 PR 清單就看不到它。現在的讀法會列到。**這是現在行為的一個差異**，列進第 11 節。

### 6.2 用戶端合併 — Full Block

`mergePoll(body, known)` 輸入：回應與用戶端手上的 `Map<number, Task>`（一開始是 `/api/load` 的全部任務）。輸出：新的清單，且 `known` 更新成同一份。

| 規則 | 說明 |
|---|---|
| 開著的 | `body.tasks` 每一筆放進去，同編號蓋掉舊的（包含已關的被重新打開） |
| 已關的 | 手上有的、`body.tasks` 沒提的，原樣留著 |
| 手上算開著、這一輪沒出現、也不在 `gone` | 原樣留著（讀取失敗的那種） |
| `gone` 的 `closed` | 用 `mergeSlim` 的方式把手上舊版的 `line`、`body`、`label_events` 換回來，狀態以 `gone` 的為準 |
| `gone` 的 `deleted`、`moved` | 從手上拿掉。這跟現在一致：現在這兩種不在 `listTasks` 裡，所以不算進已完成 |

`usePoll` 每一輪 `open` 取 `known` 裡 `state === "open"` 的編號。請求網址是 `/api/poll?open=1,2,3`。seed 模式的 `step` 與 `seed-script` 照舊接在後面。

畫面上每一個欄位的來源：

| 畫面 | 欄位 | 來源 |
|---|---|---|
| 地圖底部「已完成 N 筆」 | N | 合併後清單裡 `state === "closed"` 的筆數，與已完成頁用同一個清單，所以相等。（Requirement 2.2） |
| 排隊任務「在等誰」 | 擋住者已關與否 | `waitingOn` 的 `all` 參數，這一份合併後的清單。已關的都在裡面，所以結果與現在相同。（Requirement 2.1） |
| 「是 #N 的子任務」 | 主任務標題 | 合併後清單裡主任務那一筆的 `title`；已關的主任務也在。（Requirement 2.4） |
| 已完成頁 | 已關任務清單 | 同一份合併後清單；要完整內容時自己讀（`/api/load` 與任務頁的讀取），不靠 poll |

沒有新增欄位，也沒有新增畫面。

### 6.3 上限測試 — Summary Only

在 `budget.ts` 加一個函式，寫「開著的版本」每一輪的預算：兩份清單，加上每筆消失任務的讀取（單筆、時間線、它的 PR）。規格、開著的 PR 細節沿用既有的函式，不在這個新預算裡。測試用夾具造 496 筆（10 開著）與 543 個 PR（2 開著），再造 2000 筆的版本，數請求、量回應位元組與處理時間。

## 7. Data Models

| 型別 | 變更 |
|---|---|
| `PollResponse` | 加 `gone: GoneEntry[]`。`tasks` 變成只有開著的 |
| `PollResponse["gaps"]` 的 key | 加 `"gone"`。`parseBody` 的白名單同步 |
| `GoneEntry` | `{ number; result: "closed" \| "deleted" \| "moved"; task?: Task }` |
| `ReadSource` | 加 `listOpenTasks`、`getTask` |

舊的用戶端收到沒有 `gone` 的回應，當成空的；新的用戶端收到舊的回應（`tasks` 含已關）照 `body.tasks` 蓋上去，不壞。

## 8. System Flows

一輪：

```mermaid
sequenceDiagram
  participant W as 用戶端
  participant S as 伺服器
  participant G as GitHub
  W->>S: GET /api/poll?open=…
  S->>G: 開著的任務清單
  S->>G: 開著的 PR 清單
  S->>G: 消失的每一筆（單筆、時間線）
  S-->>W: tasks（開著）、gone、gaps
  W->>W: 合併
```

**多久被叫一次 × 一次多貴**

| | 多久一次 | 一次做多少事 |
|---|---|---|
| `/api/poll` | 畫面開著、分頁看得見時每 10 秒一次（`POLL_INTERVAL_MS`） | 兩份開著的清單各一頁；時間線讀 memo（只有 `updated_at` 變了才讀）；開著的 PR 細節每個 4 次；規格 3 次；消失的每筆 2 次加它的 PR |
| 與現在比 | 同 | 現在是任務 5 頁、PR 6 頁、再加每個 PR 的細節。歷史長一倍，現在的也長一倍；新的不長 |

頻率更高的成本（廠主問的）：每一輪的請求數不隨歷史長，所以成本只乘輪數。以暖的一輪約 13 個請求（清單 2、規格 3、開著的 2 個 PR 細節 8）算，10 秒一輪是每小時 360 輪、約 4700 個；5 秒一輪約 9400 個。GitHub 認證請求每小時 5000 個，其中 304（沒變）不計入。所以 5 秒一輪會貼近上限，要先把開著的 PR 細節與規格那兩項降下來。這是估算，不是實測，列進第 11 節。

## 9. Testing Strategy

| 測什麼 | 怎麼測 |
|---|---|
| 請求數 | 夾具（496／10 開著；543／2 開著）暖的一輪，數對 GitHub 的請求，與新預算函式比；超過就紅並印出實際與上限。（Requirement 3.1、3.5） |
| 回應大小 | 同夾具，序列化後位元組不超過 200 KB。（Requirement 3.2） |
| 處理時間 | 同夾具，暖的，量 `lightRead` 到回應。上限 2 秒。（Requirement 3.3） |
| 不隨歷史長 | 已關從 496 增到 2000，請求數與位元組都不增加。（Requirement 3.4） |
| 消失的處理 | 一筆關掉、一筆刪掉、一筆轉走、一筆讀取失敗：`gone` 各是什麼；失敗的在 `gaps`，下一輪還在 `open` 裡就再讀。（Requirement 1.3、1.5） |
| 清單失敗 | 開著的任務清單或 PR 清單丟例外：整輪 502，不是「全部消失」。（Requirement 1.4） |
| 新出現 | 重新打開的任務：在開著的清單裡，回完整版。（Requirement 1.2） |
| 合併 | 已關的留著、開著的蓋掉、`gone` 加減、重新打開蓋掉已關。（Requirement 2） |
| 在等誰 | 同一組資料，新讀法與舊讀法的 `waitingOn` 結果相同。（Requirement 2.1） |
| 已完成數 | 關掉一筆的那一輪加一，且在已完成頁清單裡。刪掉、轉走不加。（Requirement 2.3、2.5） |
| 並行 | 同時在飛的 `/api/poll` 最多一個，沿用既有測試。（Requirement 3.7） |

這些都在 `npm test` 裡，CI 擋得到。（Requirement 3.6）

## 10. Integration & Migration Notes

- 一次上線，不需要資料搬移。
- 用戶端與伺服器同一個版本一起出，不考慮兩邊版本差。第 7 節寫的相容只是保險。
- 兩塊各自合併都不能壞畫面。Boundary 1 的路由：**有 `open` 參數（可以是空字串）才走新路**；沒有這個參數仍照現在讀全部（過渡用）。通知路由直接呼叫 `lightRead`，只讀開著的。Boundary 2 讓用戶端永遠帶 `open`，並在同一塊把路由那條「沒有參數就讀全部」的過渡路徑拿掉，改成沒有參數等於空的。

## 11. Open Questions / Risks

| # | 事 | 目前的做法 |
|---|---|---|
| 1 | Requirement 3.1 寫「請求不超過 4 個」。現況每輪還有規格 3 個、開著的 PR 細節每個 4 個，那些沒列在「兩份清單加上有變化的任務的讀取」裡 | 照字面讀：4 個是任務與 PR 這一側的請求（兩份清單、一筆變化的單筆與時間線）。規格與開著的 PR 細節沿用 `WARM_POLL_BUDGET` 一類既有函式。若廠主要的是全部加起來 4 個，要另開一筆降規格與 PR 細節的任務 |
| 2 | 開著的任務的 PR 合併了而任務還開著，開著的 PR 清單不再列它。現在的讀法會列到合併的那個 | 要在實作時對照 `matchPulls` 與 `place` 怎麼用合併狀態；若會影響站位，開著的任務對它時間線裡 cross-referenced 的 PR 補一次 `getPull`（memo 以 `updated_at` 擋，合併後的 PR 不會再變） |
| 3 | `/api/notifications` 與 `useGateWatch` 也呼叫 `lightRead`。通知對已關任務原本有沒有結果，沒逐條確認 | Requirement 2.7 寫對開著的任務相同。實作站要先讀通知的程式，確認它不依賴已關的任務；有依賴就停下來問 |
| 4 | 暖的一輪約 13 個請求與每小時 4700 個是估算 | 實作站完成後，用請求計數測試的實際數字取代 |
| 5 | `GONE_PER_ROUND`（20）與 `open` 上限（500）是我定的數字 | 夾具一輪只有 0 到數筆消失，20 夠用；改數字只動一個常數 |

## 跟別的規格重疊

| 規格 | 加的是同一個東西嗎 | 怎麼辦 |
|---|---|---|
| #1050 load-slim-closed | 不是，只是改同一個檔案：它在 `src/shared/model.ts` 加 `Line.summary`，我加 `PollResponse.gone` 與 gaps 的 key；它在 `mergeSlim.ts` 改舊版精簡時的處理，我不改那一支，只呼叫它 | 不用等。`gone` 的瘦版本沿用 `slimClosed` 已有的 `line.summary` |
| #1052 relations-speed | 不是，只是改同一個檔案：它改 `getRelations`、`listTasks` 與限流器，我在 `src/server/source/github.ts` 加 `listOpenTasks`、`getTask`、`listOpenPullsLight` | 不用等 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1 只讀開著的清單 | 6.1 |
| R1.2 新出現的讀完整內容 | 6.1 |
| R1.3 消失的讀一次 | 6.1 |
| R1.4 清單失敗整輪失敗 | 6.1 |
| R1.5 讀那一筆失敗保留原樣 | 6.1、6.2 |
| R1.6 欄位不變 | 6.1 |
| R2.1 在等誰 | 6.2 |
| R2.2 已完成 N 等於已完成頁 | 6.2 |
| R2.3 關掉的同一輪加一 | 6.1、6.2 |
| R2.4 主任務標題 | 6.2 |
| R2.5 刪掉、轉走的算法 | 6.1、6.2 |
| R2.6 已完成頁、任務頁自己讀 | 6.2 |
| R2.7 鈴鐺通知 | 6.1（沒帶 `open` 時行為不變）、第 11 節 #3 |
| R3.1–R3.6 上限與測試 | 6.3 |
| R3.7 同時一個 | 6.1（不動 `usePoll` 的單一請求）、6.2 |

沒有塊對不到驗收條件。
