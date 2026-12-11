# 設計文件 — status-card-lines

## 1. Overview

三件事。第一，狀態卡的 `Card` 多帶補充行要的數字，`StatusCard` 在筆數下方畫出來。第二，「在等」這個狀態改名「等待中」，字串與 `CONTEXT.md` 一起換。第三，下段輪播從一次一筆改成一次兩筆。

不新增請求、不新增 API。所有數字都從 `computeCards` 已經拿到的任務、`runs`、`relations` 算出來。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 五張卡筆數下方的補充行（待決定那一行的字除外） | 待決定那一行的字：#974 的事 |
| 「在等」這個狀態改名，含無障礙名稱 | 一般句子的「在等」：`3 筆在等你`、`有工作在等 CPU`、`在等廠主`、`不在等回答` |
| 輪播一次兩筆、位置寫「1–2/N」 | 手機首頁 |
| 單數時最後一組只顯示一筆，卡片高度不變 | 新的 API、新的資料來源 |

## 3. Boundary Commitments

| # | Boundary | 一句話 | 順序 |
|---|---|---|---|
| 1 | 改名等待中 | 這個狀態所有顯示字、常數、無障礙名稱、`CONTEXT.md` 的名詞與區塊說明換字 | 第一 |
| 2 | 補充行 | `Card` 多帶數字，`StatusCard` 在筆數下方畫一行 | 在 1 之後（待派工那一行用「等待中」，`CONTEXT.md` 同一段） |
| 3 | 輪播兩筆 | `useCarousel` 一次進兩格，下段畫兩列，位置寫範圍 | 與 2 並行，不用等 |

## 4. Architecture

純前端。資料流不變：

```mermaid
flowchart LR
  A[任務 runs relations] --> B[computeCards]
  B --> C[Card]
  C --> D[StatusCard]
  D --> E[useCarousel]
```

| 節點 | 說明 |
|---|---|
| computeCards | `src/web/standing/cells.ts`。純函式，不讀時鐘 |
| Card | 加補充行要的數字 |
| StatusCard | 畫補充行與兩列下段 |
| useCarousel | 位置依第一筆的編號走，一次進兩格 |

## 5. File Structure Plan

| 檔案 | 改什麼 | Boundary |
|---|---|---|
| `src/web/standing/cells.ts` | `Card` 加欄位、`computeCards` 算數字 | 2 |
| `src/web/standing/StatusCard.tsx` | 補充行；筆數右邊的「・在等」拿掉；下段兩列；位置範圍 | 2、3 |
| `src/web/standing/useCarousel.ts` | 一次進兩格，回傳第一筆的位置 | 3 |
| `src/web/styles.css` | 補充行樣式；下段固定兩列高 | 2、3 |
| `src/web/map/PipelineMap.tsx` | 框標題「・等待中 M」；註解 | 1 |
| `src/web/map/MapCard.tsx` | 「等待中 #N」；無障礙尾綴「，等待中」 | 1 |
| `src/web/map/StationDrawer.tsx`、`src/web/map/cardState.ts`、`src/web/map/classify.ts` | 註解與顯示字 | 1 |
| `src/web/state/StateIcon.tsx`、`src/web/icons/index.ts` | holding 的文字與無障礙名稱 | 1 |
| `src/web/detail/BlockedNow.tsx` | 「等待中」「也等待中 #N」 | 1 |
| `src/web/relations/graph.ts`、`src/web/relations/Blocked.tsx` | `WAITING` 值改「等待中」；「（也等待中」 | 1 |
| `src/server/glossary/blockHelp.test.ts` 與同類測試 | 期待字換新 | 1 |
| `.factory/contract.json` | `allowance` 裡 `.box-count` 的說明字換字（只改 `why` 文字，不動 selector） | 1 |
| `CONTEXT.md` | 名詞「等待中」、待派工卡與產線圖的區塊說明、關係圖標記 | 1、2、3 |

「一般句子」逐處查：命中的句子保留，只換這個狀態的名字。換之前以字面搜尋「在等」，每一處判一次，並在 PR 內文列出保留的幾處。

## 跟別的規格重疊

| 對方 | 重疊的檔案 | 怎麼辦 |
|---|---|---|
| #974（`decide-tabs`） | `src/web/standing/StatusCard.tsx`、`src/web/standing/cells.ts`、`CONTEXT.md` | 不是同一個東西：#974 改待決定那一行的字與輪播標記 `label`，本次不碰 `Card.handling` 與那一段 JSX。不用等 |
| #734（`usage-timeline`） | `src/web/styles.css`、`.factory/contract.json` | 不是同一個東西：#734 加用量頁第二區的樣式與 `preview.scenarios`；本次加狀態卡的樣式，`contract.json` 只改 `allowance` 裡一條的 `why` 文字，不加 scenario。不用等 |
| #868（`usage-monitor-report`） | `src/web/styles.css`、`.factory/contract.json` | 不是同一個東西：同上，各加各的樣式。不用等 |
| #925（`avatar-menu`） | `.factory/contract.json` | 不是同一個東西：#925 加兩條 `preview.scenarios`；本次不加 scenario。不用等 |

## 6. Components & Interfaces

### 6.1 `Card`（Full Block）

`Card` 新增三個欄位，都選填，只有該張卡有值。`handling` 不動。

| 欄位 | 型別 | 哪張卡 | 從哪來 |
|---|---|---|---|
| `severity` | `{ major: number; important: number }` | 重大與重要 | 現有的 `major` 清單，依 `x.severity.level` 分 `major` 與 `important` 計數。兩者相加等於 `count` |
| `slow` | `number \| null` | 進行中 | `runningItems` 回傳的項目中 `alert` 為 true 的數量。`failed` 時是 `null`。與下段警示同一個來源，不另算 |
| `blockedUnknown` | `number` | 待派工 | `countsOf(kinds).unknown`（`classify.ts` 的 `QueuedCounts`，已有） |
| `anomalyReasons` | `{ multi: number; pr: number; off: number }` | 異常 | 對 `anomaly` 每一筆：`status_labels.length >= 2` 加 `multi`；`pulls.length >= 2` 加 `pr`；`line.unknown_labels.length > 0` 或前兩者都沒有加 `off`。判法與現有 `anomalyReasons(task)` 同一份，抽成共用函式，兩處不各寫一套 |

待派工卡既有的 `blocked`（等待中筆數）與 `blockedPending`（關係還沒讀）沿用。`blocked` 換到筆數下方畫；`blockedPending` 是 true 時整行不畫。

邊界條件：

| 情況 | 結果 |
|---|---|
| 進行中 `failed` | `slow` 是 `null`，畫面不寫補充行（Requirement 1 第 5 條） |
| 進行中沒有任何任務 | `slow` 是 0，寫「比平常久 0」 |
| 待派工 `blockedPending` | 整行補充不畫：不寫「關係還沒讀」、等待中的數字與關聯未知 |
| 待派工 `blockedUnknown` 是 0 | 不加「關聯未知」那一段 |
| 異常 `count` 是 0 | 不寫補充行；三個數字都 0 的 `anomalyReasons` 不會被畫 |
| 一筆有兩個原因 | 兩個都加，總和可大於 `count` |

### 6.2 `StatusCard` 補充行（Summary Only）

在筆數那一列下方畫一個 `status-handling` 同款樣式的一行，五張卡一致。字只寫數字、不寫「筆」。待決定卡沿用現有 `handling` 區塊。筆數右邊的「・在等 M」拿掉，改進這一行；「・關係還沒讀」拿掉，不再寫。

畫面欄位來源：

| 欄位 | 在畫面這一側從哪拿 |
|---|---|
| 重大 N・重要 M | `card.severity` |
| 比平常久 K | `card.slow` |
| 等待中 M | `card.blocked`（已有） |
| 關聯未知 U | `card.blockedUnknown` |
| （整行不畫） | `card.blockedPending`（已有）是 true |
| 多狀態 A・多PR B・例外 C | `card.anomalyReasons` |

三個縮寫的字串（`多狀態`、`多PR`、`例外`）沿用 `cells.ts` 現有常數，前端不另放一份。

### 6.3 `useCarousel`（Full Block）

| 項目 | 規則 |
|---|---|
| 輸入 | 下段每一筆的編號陣列、`reduced` |
| 回傳 | `index`（目前第一筆的位置）、`pause`、`resume`、`next`，另加 `span`：這一組顯示幾筆（1 或 2） |
| `step` | `index` 加 2；超過尾端回 0。位置依目前第一筆的編號找回，同現有 `locate` |
| `span` | `min(2, total - index)` |
| 輪播條件 | `numbers.length >= 3`、非 `reduced`、非暫停。一、兩筆不輪播 |
| 計時 | `setTimeout` 一次一個，4000 ms，依 `current` 重設，同現有 |
| 資料更新 | 第一筆的編號還在就跟著它走；不在就夾回範圍。不跳回第一組 |

### 6.4 `StatusCard` 下段（Summary Only）

下段固定兩列高。有第二筆畫第二列；最後一組只有一筆時第二列是同高的空白。位置標記：`span` 是 2 寫「第一筆–第二筆/總數」，是 1 寫「第一筆/總數」；總數不到 3 不寫。`reduced` 時位置與「›」都是按鈕，換下一組。無障礙：`role="group"` 的名稱改寫範圍。

## 7. Data Models

沒有持久資料。`Card` 的新欄位只活在前端記憶體。

## 8. System Flows

一次重算：任務、`runs`、`relations` 任何一個變了，`computeCards` 重算一次，與現在相同。

| 項目 | 多久一次 | 一次做多少事 |
|---|---|---|
| `computeCards` 新增的計數 | 資料進來時（輪詢間隔，沿用現有） | 對已經在記憶體的陣列多掃幾次，不讀檔、不發請求 |
| 輪播計時 | 每張卡每 4 秒一次，三筆以上才有 | 一次 `setState`，不重算 `computeCards` |

時鐘與資料分開：輪播的計時只換位置，不碰資料；「已等多久」的膠囊仍由 `now` 算，沿用現有。

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| `cells.test.ts` | 每張卡補充數字：重大＋重要＝筆數；進行中 `failed` 時 `slow` 是 `null`；待派工的 `blockedUnknown`；異常一筆兩因都算 |
| `useCarousel` 單元測試 | 三筆、七筆（單數）、兩筆不輪播；資料更新後跟著第一筆走；`reduced` 不自動輪播 |
| `StatusCard` 元件測試 | 補充行字面；七筆時「1–2/7」→「3–4/7」→「5–6/7」→「7/7」；最後一組第二列留空；暫停（hover、focus） |
| 字面搜尋測試 | 範圍內的檔案沒有這個狀態的舊名；一般句子仍在 |
| 說明測試 | `blockHelp.test.ts` 等換成新字 |
| **請求預算** | 在假計時器下讓三張卡各輪播 20 秒，數 `fetch` 與檔案讀取次數，上限是 0。跑在 `commands.test`，CI 擋得到 |
| 預覽 | 驗證站錄首頁：一般量與極端量（0 筆、單數、很多筆、長標題）。seed 若缺極端量由實作站補 `seed/` |

## 10. Integration & Migration Notes

先 Boundary 1（改名）再 2。3 與 2 並行。沒有資料遷移、沒有 API 變動、沒有 contract 的新情境（不新增 `preview.scenarios`；既有 seed 的資料量夠看，不夠時才由實作站補）。

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| 漏改或誤改字 | 「在等」同時是狀態名與一般詞。靠字面搜尋逐處判，PR 內文列出保留的幾處 |
| 與 #974 同檔 | 同改 `StatusCard.tsx`、`cells.ts`、`CONTEXT.md` 不同段。後合併的一方可能要解衝突 |
| 資料更新後兩組錯位 | 第一筆位置可能變成奇數位。接受：顯示仍是兩筆，下一組從那裡往後算 |

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| 1.1 | 6.2 |
| 1.2、1.3 | 6.1 `severity`、6.2 |
| 1.4、1.5 | 6.1 `slow`、6.2 |
| 1.6、1.9 | 6.1（沿用 `blocked`）、6.2 |
| 1.7 | 6.1 `blockedUnknown`、6.2 |
| 1.8 | 6.1 邊界條件、6.2 |
| 1.10、1.11、1.12 | 6.1 `anomalyReasons`、6.2 |
| 1.13 | 6.2（不動 `handling`） |
| 2.1、2.5、2.6 | Boundary 1（第 5 節的改名各檔） |
| 2.2 | `PipelineMap.tsx`、`MapCard.tsx` |
| 2.3 | `BlockedNow.tsx`、`Blocked.tsx` |
| 2.4 | `CONTEXT.md` |
| 3.1、3.2、3.3、3.4 | 6.3、6.4 |
| 3.5、3.6 | 6.3 輪播條件、6.4 |
| 3.7 | 6.3 資料更新 |
