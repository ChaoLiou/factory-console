# 技術設計 — decide-three-groups

來源任務：#882。需求見 `requirements.md`。承接 `specs/decide-auto-mark/design.md`。

## 1. Overview

`Handling` 從兩種（`auto`、`owner`）擴成三種：`owner`（要你介入）、`parked`（先放著）、`auto`（代處理）。「先放著」由一個純函式 `isParked(task)` 判：帶 `fac-needs-decision` 且 `task.body` 第一行去掉前後空白是「先放著，等廠主說開始。」。`task.body` 本來就在 `Task` 裡，前端已經有，不新增 API、不新增欄位、不新增請求。

`taskHandling` 先問 `isParked`，成立就回 `parked`，不再看等級、所在的框、`hold`。其餘照 #811 的八條判。排序、標記、筆數、通知、段標題都讀這個三值屬性。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| `Handling` 加 `parked`，一個純函式判先放著 | 改派工怎麼判停或自動（`gates.json`、`factory.json`） |
| 待決定那一區與手機首頁分三段，每段標題加筆數 | 新按鈕、新的派工觸發 |
| 所有待決定清單同一個比較函式，順序三段 | 重大卡、異常卡、進行中卡、待派工卡的筆數與順序 |
| 待決定卡上段、分頁標題三個數字 | 主導覽「等你決定」的總數 |
| 每一筆寫說明（三種各一句），決定頁頭同句 | 待決定那一區的高度（#877） |
| 先放著不發通知 | 產線圖框內順序（#723） |

## 3. Boundary Commitments

| # | Boundary | 做什麼 | 碰到哪些驗收條件 |
|---|---|---|---|
| 1 | 初始資料 | `seed/` 補先放著的任務，預覽讀得到三種 | 讓後面幾塊錄得到畫面 |
| 2 | 判斷與排序 | `Handling` 加 `parked`、`isParked`、`taskHandling` 先判它、`compareWaiting` 三段順序、`countByHandling` 回三個數字 | R1 第 1、4–6 條，R2 全部 |
| 3 | 分段與說明 | 待決定那一區與手機首頁分三段；每一筆右邊的說明；決定頁頭；`AutoMark` 換成三種標記 | R1 第 2、3、7–10 條 |
| 4 | 筆數與通知 | 待決定卡上段三個數字、分頁標題三個數字、先放著不通知、轉成別種時通知一次 | R3 全部，R4 全部 |

3 與 4 都依賴 2。1 排最前：3 要錄畫面，需要先放著的資料。

## 4. Architecture

```mermaid
flowchart LR
  A[Task.body 與 status_labels] --> P[isParked]
  B[Task.line.waiting_items] --> H[taskHandling]
  G[GateSettings 與 effective] --> H
  P --> H
  H --> C[compareWaiting]
  H --> K[countByHandling]
  H --> M[HandlingNote 說明]
  H --> N[PendingGate.handling]
  C --> L[輪播 區 手機 決定頁導覽]
  K --> T[待決定卡 分頁標題]
```

| 部分 | 說明 |
|---|---|
| `isParked`、`taskHandling` | 純函式，前端與測試共用，在 `src/shared/handling.ts` |
| 其他 | 前端既有元件，改成讀同一個三值屬性 |
| server | 不動 |

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `seed/` 底下的任務檔 | 新增：至少一筆先放著 | 1 |
| `src/shared/handling.ts` | `Handling` 加 `parked`；新增 `isParked`、`PARKED_LINE`；`taskHandling` 先判；`compareWaiting` 三段；`countByHandling` 回 `{ owner, parked, auto }` | 2 |
| `src/web/standing/WaitingList.tsx`、`src/web/standing/styles` 對應的 css | 分三段、段標題與筆數、空段寫 0 筆 | 3 |
| `src/web/mobile/MobileHome.tsx`、`src/web/mobile/mobile.css` | 同上 | 3 |
| `src/web/state/AutoMark.tsx` | 改成 `HandlingNote`：三種各一句說明，檔名可保留 | 3 |
| `src/web/decide/Header.tsx`、`DecidePage.tsx` | 頭上顯示種類與同一句 | 3 |
| `src/web/standing/StatusCard.tsx`、`cells.ts` | 上段三個數字；輪播 item 帶 `handling` | 4 |
| `src/web/notify/title.ts`、`src/web/App.tsx` | 分頁標題三個數字 | 4 |
| `src/shared/gate-notify.ts`、`src/web/notify/useGateWatch.ts`、`GateTip.tsx`、`desktop.ts` | `PendingGate` 帶 `handling`，先放著不進通知 | 4 |
| `src/web/help/` 的區塊說明 | 待決定那一節改成三段 | 3 |

`src/shared/model.ts` 與 `src/server/` 不動。

## 6. Components & Interfaces

### 6.1 `isParked` 與 `taskHandling`（Full Block）

碰到「通知要不要發」與「會不會替廠主過關」的判斷，寫清楚。

```
isParked(task) → boolean
taskHandling(task, ctx) → "owner" | "parked" | "auto"
```

`isParked`：

| 條件 | 結果 |
|---|---|
| `status_labels` 不含 `fac-needs-decision` | `false` |
| `task.body` 不是字串（舊資料、slim） | `false` |
| `body` 第一行（以第一個換行切，`\r` 一併去掉，去掉前後空白）等於 `先放著，等廠主說開始。` | `true` |
| 其他 | `false` |

「第一行」是第一個非空白行還是文字的第一行：取文字**第一個換行之前**，不跳過空行。開頭有空行的內文不算先放著（CLAUDE.md 規定它寫在第一行，跳過空行會把引用或範例誤判）。比對用全形逗號與句號，完全相等，不做模糊比對。

`taskHandling`，由上往下，第一條成立就回：

| 順序 | 條件 | 回 |
|---|---|---|
| 1 | `isParked(task)` | `parked`（R1.4：不管等級或所在的框） |
| 2 | 沿用 `decide-auto-mark` 6.1 的八條與「多條取最嚴」 | `owner` 或 `auto`（R1.5、R1.6） |

第 2 條就是現有的實作，不改。第 1 條放在最前面，所以重大、異常、`hold` 都不會把先放著的拉回要介入。

邊界條件：
- 設定讀不到（`settings` 是 `null`）：先放著照樣是 `parked`，因為它不靠設定。其餘全部 `owner`（R1.6）。
- 一筆任務同時帶 `fac-needs-decision` 與別的狀態標籤：工廠規定一筆只帶一個狀態標籤，這種資料本來就算異常；`isParked` 只看有沒有 `fac-needs-decision`，不另判。
- 先放著的任務之後第一行被拿掉：下一次讀取就判成 `owner`，不特別處理（R4.3）。

### 6.2 `compareWaiting` 與 `countByHandling`（Summary Only）

比較函式：先看三種的順位（`owner` 0、`parked` 1、`auto` 2），再等級高的在前、再等最久的在前（沒有 `since` 的排最後）、最後編號小的在前。等級與時間的比較沿用 `compareSeverity` 與 `sinceOf`，已經在現有檔案裡。

`countByHandling` 回 `{ owner, parked, auto }`，三個都是整數，某一種沒有就是 0，不省略。

### 6.3 `HandlingNote`（Full Block，有畫面）

取代 `AutoMark`。三種都畫，不再「要介入不畫」（R1 已定的事第 7 條）。

| 種類 | 文字 | 說明 |
|---|---|---|
| `owner` | 要廠主做的那一句 | 沿用現有每一筆的那一句；沒有的補：待補充寫「補充資料」，待裁決寫「裁決」，關卡寫「核准<關卡>」 |
| `parked` | 說開始就會跑，不急 | 固定一句 |
| `auto` | 卡在<關卡>，派工會自動過 | `<關卡>` 是那一筆在等的那一格的名稱 |

規則：文字節點，不靠顏色表達；`flex-shrink: 0`，標題截斷加 Tooltip，說明不截斷（R1.9）；`owner` 用紫，另兩種灰（沿用 #811）；先放著與代處理的卡底色比要介入的淡。草圖見 `ui/three-groups.html`。

畫面上每個欄位從哪來：

| 畫面欄位 | 從哪來 |
|---|---|
| 這一筆屬於哪一段 | `taskHandling(task, ctx)`，既有，回傳多一種 |
| 每一段的筆數 | `countByHandling(tasks, ctx)`，既有，回傳多一個欄位；吃的是已經載入的 `Task[]` |
| `owner` 那一句「要廠主做什麼」 | 既有的 `Task.line.waiting`（文字）與 `waiting_items`（`text`、`cell`），與現有每一筆那一句同一個來源 |
| `auto` 那一句的關卡名 | `Task.line.waiting_items[].cell`，既有；沒有 `cell` 時用 `Task.place.box` |
| 待決定卡的「k/N」 | 輪播清單長度，既有 |
| 決定頁頭的種類 | 該頁的 `Task` 與同一個 `taskHandling`，`Header.tsx` 已經拿到 `Task` |
| 手機卡 | `waitingCards` 每一筆，既有 |
| 標題、等級、等待時間 | 全部既有欄位，不變 |

沒有欄位需要新的 API。

### 6.4 分段（Summary Only）

待決定那一區與手機首頁：以 `compareWaiting` 排好之後，依 `taskHandling` 分成三組，每組畫標題與筆數；0 筆的組仍畫標題與「0 筆」。待決定卡的輪播不分段，只排序，上段寫三個數字。決定頁導覽用同一個比較函式（R2.3）。

### 6.5 通知（Full Block）

| 項目 | 規則 |
|---|---|
| `PendingGate` | `auto: boolean` 改成 `handling: Handling`。`key` 不變，仍是 `${number}:${gate}`（R4.4） |
| 判斷 | `待補充`、`待裁決` 一律 `owner`，先放著本身是 `待裁決`，所以進到這裡的先放著要在 `pendingGates` 開頭就**不輸出** |
| 先放著 | `pendingGates` 不輸出先放著的那一筆，所以不進頁內提示、桌面通知、`known`（R4.2） |
| 之後判成要介入或代處理 | 因為它之前沒進 `known`，下一次讀取就是 `arrivals`，通知一次（R4.3） |
| 頁內提示（`GateTip`） | 代處理那一行帶「代處理」說明，行為同 #811 |
| 桌面通知 | 同 #811：單筆代處理標題加「（代處理）」，多筆內文每筆代處理後面加「（代處理）」 |
| 已通知過的不重通知 | `known` 只存 `key`（R4.4） |

邊界：先放著的任務被關掉再重開、或第一行拿掉之後又加回去：加回去時 `known` 若還記得它的 `key`（它之前通知過）就不再通知。這是對的，同一筆任務在同一個關卡只通知一次。

## 7. Data Models

| 型別 | 變動 |
|---|---|
| `Handling` | `"owner" \| "auto"` → `"owner" \| "parked" \| "auto"` |
| `countByHandling` 回傳 | `{ owner, auto }` → `{ owner, parked, auto }` |
| `PendingGate` | `auto: boolean` → `handling: Handling` |
| `Task`、`WaitingItem`、`GateSettings` | 不變 |

## 8. System Flows

一次渲染：任務與設定已在記憶體 → 對待決定的每一筆呼叫一次 `taskHandling` → 排序、分段、標記、筆數共用那份結果。

| 部分 | 多久被叫一次 | 一次做多少事 |
|---|---|---|
| `isParked`、`taskHandling`、`compareWaiting` | 跟著現有畫面重算：首頁每次輪詢一輪、其他頁每 10 秒一次（`useGateWatch`）、決定頁每次 render | 對待決定那幾筆（個位數到上百）各做一次標籤檢查、一次字串切第一行、一次五格查表，記憶體內，不讀檔、不發請求 |
| 新增的網路請求 | 0 | 0 |

`isParked` 只切第一行（`indexOf("\n")` 之後取子字串），不對整段 `body` 做正則，長內文也只付第一行的成本。

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| `isParked` 單元 | 第一行吻合；前後空白；`\r\n`；開頭有空行不算；第二行才有不算；沒有 `fac-needs-decision` 不算；`body` 缺欄位不丟錯；半形逗號不算 |
| `taskHandling` 單元 | 先放著且 `fac-sev-major` 仍是 `parked`；先放著且在異常框仍是 `parked`；設定 `null` 時先放著仍是 `parked`、其餘是 `owner`；#811 的八條案例不變 |
| `compareWaiting` 單元 | 三段順序；同段內等級再等待；沒有 `since` 排最後；0 筆、只有先放著、沒有要介入、128 筆 |
| `countByHandling` | 三個數字；某一種 0 仍在回傳裡；合計等於輸入長度 |
| 元件 | 三段標題與筆數含「0 筆」；每一筆說明文字；長標題下說明完整；決定頁頭種類；手機同樣分三段；待決定卡三個數字含 0 與全 0 寫「沒有」且整張變淡；分頁標題三個數字 |
| 順序一致 | 同一份任務丟進輪播、區、手機、決定頁導覽，順序完全相同，「k/N」的 N 是三種合計（R2.3） |
| 通知 | 先放著不進 `pendingGates`；之後判成要介入通知一次；同 key 不重發；`待補充`、`待裁決` 不標代處理；代處理的文字含「代處理」 |
| 請求預算 | 在測試裡數 `fetch` 次數：渲染待決定那幾處並跑 3 輪輪詢，新增的請求數必須是 0，超過就紅。跑在 `npm test` 裡（R5.5） |
| 不變量 | 沒有新的會改 GitHub 狀態的按鈕；日誌不多出欄位（R5） |

## 10. Integration & Migration Notes

上線順序 1 → 2 → 3、4。`Handling` 多一個值，用到 `Handling` 的 `switch` 與 `=== "auto"` 判斷都要查一遍；`PendingGate.auto` 改名會讓編譯器逐處指出，不會漏。沒有資料搬移，沒有新設定。

#877 改這一區的最小高度：沒有硬依賴，後合併的那一筆以三段的版面重算高度（照 requirements「沒有人答，照建議走」）。

## 11. Open Questions / Risks

| 項目 | 處理 |
|---|---|
| 先放著靠 `Task.body` 第一行比對字串：廠主改了那句話，判斷就失效 | 常數 `PARKED_LINE` 只寫一處，出處註明 `CLAUDE.md`；測試釘住它 |
| `Task.body` 是廠主自己寫的任務內文，不是終端使用者內容 | 只比對第一行是否完全相等，不顯示、不執行 |
| 輪詢送的瘦版任務（已關掉的）`body` 仍在，不影響；只看開著的任務 | 無 |
| 「說開始就會跑，不急」是否精確：先放著的任務廠主說開始才會貼 `fac-triage` | 文字照廠主同意的那一句，不改寫 |
| seed 現在沒有先放著的任務 | 第 1 塊補，並讓寫死筆數的測試跟著改 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1、R1.4–R1.6 | 6.1 `isParked`、`taskHandling` |
| R1.2、R1.3 | 6.4 分段 |
| R1.7、R1.8、R1.9、R1.10 | 6.3 `HandlingNote` |
| R2.1、R2.2、R2.4 | 6.2 `compareWaiting` |
| R2.3 | 6.4 輪播、區、手機、決定頁導覽 |
| R3.1–R3.3 | 6.2 `countByHandling`、6.3 |
| R3.4 | 5 分頁標題、7 |
| R4.1–R4.4 | 6.5 通知 |
| R5.1–R5.5 | 第 2 節 Non-Goals、第 8 節請求數為 0、`isParked` 只讀已載入的 `Task` |
