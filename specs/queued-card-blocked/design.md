# 技術設計 — queued-card-blocked

來源任務：#709。需求見 `requirements.md`。

## 1. Overview

待派工卡上段，在待派工筆數之後多寫「・在等 M」。M 從產線圖同一份分類拿，不另外過濾。只改前端的狀態五格與一段名詞表，不新增請求、不碰資料。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| `Card` 多帶在等筆數與「關係還沒讀」旗標 | 改待派工的筆數算法 |
| 待派工卡上段畫出「・在等 M」或「・關係還沒讀」 | 下段輪播列在等的任務 |
| 待派工 0、在等大於 0 時不變淡 | 改其他四張卡 |
| `CONTEXT.md`「待派工卡」改寫 | 改產線圖 |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| 待派工卡的在等筆數 | `cells.ts` 算出 M 與「還沒讀」，`StatusCard.tsx` 畫，`CONTEXT.md` 對齊，附測試 |

只有一塊：資料與畫面各自改了都不能單獨合併，拆開會有一塊多出沒人用的欄位。

## 4. Architecture

`computeCards` 已經用 `classifyQueued` 分類排隊的任務，並只取 `free` 當待派工。同一份分類用 `countsOf` 就得到 `waiting` 與 `pending`，與產線圖框標題（`PipelineMap.tsx` 的 `counts.waiting`）同源，所以兩邊的總和一定相同。

## 5. File Structure Plan

| 檔案 | 改什麼 |
|---|---|
| `src/web/standing/cells.ts` | `Card` 加欄位；待派工那張填值 |
| `src/web/standing/StatusCard.tsx` | 上段畫「・在等 M」「・關係還沒讀」；`is-zero` 判斷 |
| `src/web/standing/cells.test.ts` | 筆數與旗標的測試 |
| `src/web/standing/standing.test.tsx` | 畫面的測試 |
| `CONTEXT.md` | 「待派工卡」那一節 |

## 6. Components & Interfaces

### 6.1 `Card`（Full Block）

新增兩個欄位，其他四張卡固定給「沒有」：

| 欄位 | 型別 | 意思 |
|---|---|---|
| `blocked` | `number`，預設 0 | 在等筆數：`countsOf(kinds).waiting` |
| `blockedPending` | `boolean`，預設 false | `countsOf(kinds).pending > 0`，擋住關係還沒讀 |

| 邊界條件 | 結果 |
|---|---|
| 關聯未知（`unknown`） | 不進 `count`，也不進 `blocked`（Requirement 2 第 2 條） |
| `blockedPending` 是 true | 畫面不寫 M，`blocked` 不使用 |
| `count` 的算法 | 不動（Requirement 1 第 4 條） |
| 下段 `items` | 不動（Requirement 3 第 1 條） |

### 6.2 `StatusCard` 待派工上段（Full Block）

畫面每個欄位從哪來：

| 欄位 | 來源 |
|---|---|
| 待派工筆數 | 既有 `card.count` |
| 「・在等 M」的 M | 新增 `card.blocked`（6.1），只在 `card.key === "queued"` 且 `blocked > 0` 且不是 `blockedPending` 時畫 |
| 「・關係還沒讀」 | 新增 `card.blockedPending`，只在 `queued` 卡畫 |
| 變淡 | 既有 `card.count === 0`，改成 `count === 0` 且 `blocked === 0` 且不是 `blockedPending` |

字級與排版：M 用 `fz="xs"`、`num-tabular`，與 `/max` 同一種次要數字；那一行的 `Group` 允許換行（`wrap="wrap"`，只對 queued 卡），不截斷。

沒有新動作，也不送 GitHub 事件（Requirement 3 第 2 條）。

## 7. Data Models

沒有新的持久資料。只多 `Card` 兩個欄位（6.1）。

## 8. System Flows

畫面既有的流程不變：首頁拿 `tasks`、`relations`，每次重畫呼叫 `computeCards`。

| 項目 | 數字 |
|---|---|
| 多久被叫一次 | 跟著現有的重畫，不新增計時器與輪詢 |
| 一次做多少事 | 多一次 `countsOf`，走已經有的 `Map`，不讀檔、不打請求 |

## 9. Testing Strategy

| 測試 | 驗什麼 |
|---|---|
| `cells.test.ts` | 在等 M 與產線圖 `counts.waiting` 相同；`count` 不含在等與關聯未知；`unknown` 不進 M；relations 還沒讀時 `blockedPending` 為 true |
| `standing.test.tsx` | M 大於 0 畫「・在等 M」；0 不畫；還沒讀畫「・關係還沒讀」；`count` 0 而 M 大於 0 時沒有 `is-zero`；下段只有待派工的任務 |
| 請求預算 | 不適用：這一塊沒有新增輪詢、計時器或路由。測試裡斷言重畫不多打請求即可沿用既有的預算測試 |

## 10. Integration & Migration Notes

沒有 migration。與「重大卡改成重大與重要」同檔（`cells.ts`、`StatusCard.tsx`），各自做，後合併的那一筆處理衝突。

## 11. Open Questions / Risks

| 風險 | 說明 |
|---|---|
| 同檔衝突 | 見第 10 節 |
| 窄卡換行 | 數字多時上段變高；用換行不截斷，驗證站錄極端量 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1、R1.3、R1.6 | 6.2 |
| R1.2、R1.4 | 6.1 |
| R1.5 | 6.2 變淡 |
| R2.1 | 6.1 `blockedPending`、6.2 |
| R2.2 | 6.1 邊界條件 |
| R3.1、R3.2 | 6.1、6.2 |
