# 技術設計 — parked-source-text

## 1. Overview

待裁決卡片的來源那一行，現在有三份各寫一份的對照。這一筆讓它們先問同一個函式：任務是待開工就寫「待開工」，不是才照舊走 `stopped_from`。判法直接用 #882 已合併的 `isParked`（`src/shared/handling.ts`）。#882 已關，不用 blocked-by。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 三處來源那一行，待開工寫「待開工」 | 改 `Place.stopped_from` 的型別或 `place.ts`。server 端沒有 `isParked` 要的 `body`，來源欄位照舊 |
| 判斷只一份：`isParked` | 另寫第二份判法 |
| `CONTEXT.md` 補詞 | 派工提醒另給一個詞 |
| 沒有新請求、新按鈕 | #882 的分段、排序、通知 |

## 3. Boundary Commitments

| # | Boundary | 一句話 |
|---|---|---|
| 1 | 來源的字 | 共用函式 `sourceWord(task)`，三處改用它，測試涵蓋 |
| 2 | 名詞表 | `CONTEXT.md` 的「來源」與待裁決卡片說明 |

順序：1 → 2。兩塊互不點名對方新增的東西，2 可以並行，但依序比較單純。

## 4. Architecture

```mermaid
flowchart LR
  T[Task] --> P{isParked}
  P -- 是 --> W[待開工]
  P -- 否 --> S[place.stopped_from]
  S --> F[站名或來源不明]
  W --> U[三處畫面]
  F --> U
```

| 節點 | 說明 |
|---|---|
| Task | 前端已經讀進來的任務，帶 `status_labels`、`body`、`place` |
| isParked | #882 的判法，不改 |
| place.stopped_from | 照舊，server 推出來的站名或「來源不明」 |
| 三處畫面 | 產線圖卡片、詳細頁、手機首頁 |

## 5. File Structure Plan

| 檔案 | 改什麼 | Boundary |
|---|---|---|
| `src/shared/waiting-on.ts` | `sourceText` 改成吃 `Task`，新增 `sourceWord` | 1 |
| `src/web/map/MapCard.tsx` | 傳 task 給 `sourceText` | 1 |
| `src/web/stoppedFrom.ts` | 改成吃 `Task`，委派 `sourceWord` | 1 |
| `src/web/mobile/MobileHome.tsx` | 傳 task | 1 |
| `src/web/detail/sourceText.ts`、`Now.tsx`、`BlockedNow.tsx` | 改成吃 `Task`，委派 `sourceWord` | 1 |
| 對應的 `*.test.ts(x)` | 補案例 | 1 |
| `CONTEXT.md` | 補詞 | 2 |
| `src/server/glossary/blockHelp.test.ts` | 若它釘著名詞表的字，跟著改 | 2 |

## 6. Components & Interfaces

### 6.1 `sourceWord(task)` — Full Block

```
sourceWord(task: Task): "待開工" | "來源不明" | Station | null
```

| 條件 | 回 |
|---|---|
| `isParked(task)` | `"待開工"`，不看 `place`、不看有沒有走過上線站（R1.2） |
| 否則 `task.place?.stopped_from` 為 null 或沒有 `place` | `null` |
| 否則 | `stopped_from` 原值（站名或 `"來源不明"`） |

邊界：`isParked` 要 `fac-needs-decision` 才成立，所以待開工一定在待裁決框。`body` 缺欄位時 `isParked` 回 false，退回照舊，不丟錯。字只有三種固定字串，不引用標題、內文、留言（R1.6、R1.7）。

### 6.2 三處畫面 — Summary Only

三處保留各自現有的版面與非待開工的寫法：產線圖與手機首頁是「來源：某站」，詳細頁 `Now` 是「來源：」加站名、`BlockedNow` 是「某站停下」。差別只在 `sourceWord` 回「待開工」時，三處都只寫「待開工」，不加前綴後綴。

欄位來源：

| 畫面欄位 | 從哪來 |
|---|---|
| 來源那一行的字 | `sourceWord(task)`，輸入是既有的 `Task`（`status_labels`、`body`、`place.stopped_from`），都已在前端 |

沒有新欄位、沒有新介面。

### 6.3 名詞表 — Summary Only

`CONTEXT.md` 的「來源」補第三種字與判法，寫明待開工等廠主說開始、待派工等派工來派；「來源不從內文的字推」改成只有待開工看內文第一行；待裁決卡片說明補待開工。

## 7. Data Models

不變。

## 8. System Flows

畫面每次繪製時對每張待裁決卡片呼叫一次 `sourceWord`：多久一次是跟著畫面重畫（輪詢帶來新資料時），一次做的事是一個標籤陣列比對加取內文第一行，不讀檔、不發請求。成本可忽略。

## 9. Testing Strategy

| 測什麼 | 怎麼測 |
|---|---|
| `sourceWord`：待開工回「待開工」 | 單元測試 |
| 待開工且 `place.stopped_from` 是站名、是「來源不明」、是 null、`place` 缺 | 都回「待開工」 |
| 待開工且走過上線站（`stopped_from` 是「上線」） | 回「待開工」 |
| 不是待開工：站名、「來源不明」、null 照舊 | 單元測試 |
| 派工提醒（`fac-needs-decision`、第一行不是那句）仍是「來源不明」 | 單元測試 |
| `body` 缺欄位、第一行全形半形不同 | 不丟錯，退回照舊 |
| 三處畫面對同一筆待開工任務寫同一個字 | 元件測試：`MapCard`、`Now`／`BlockedNow`、`MobileHome` 各一條 |
| 來源那一行沒有引用標題、內文 | 任務內文含別的字時，輸出仍只有三種字之一 |
| 不新增請求 | 既有的請求預算測試維持綠；這一塊不新增輪詢或計時器 |
| 名詞表 | `blockHelp.test.ts` 與 `CONTEXT.md` 對得上 |

預覽有東西可以錄：#882 的初始資料已有待開工的任務（`seed/`），不新增。

## 10. Integration & Migration Notes

先 1 後 2。1 合併就生效，2 只是文字。沒有資料遷移。

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| 「同一個函式」的解讀 | R2.2 要三處從同一個函式取字。這裡解成：三處都問 `sourceWord` 取「是哪一種」，各自的前綴後綴照舊。若廠主要三處連前綴後綴都統一，是另一筆 |
| 派工提醒 | 照舊「來源不明」，已寫進需求 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1、R1.2 | 6.1 |
| R1.3 | 6.1、6.2 |
| R1.4、R1.5 | 6.1（不符合時退回 `stopped_from`） |
| R1.6、R1.7 | 6.1 |
| R2.1 | 6.1（呼叫 `isParked`） |
| R2.2 | 6.1、6.2 |
| R3.1–R3.4 | 6.3 |
| R4.1–R4.3 | 第 8 節、6.2（無新欄位、無新按鈕） |
