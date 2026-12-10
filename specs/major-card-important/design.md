# 技術設計 — major-card-important

## 1. Overview

首頁第二張卡現在只算等級是重大的任務。改成重大與重要都算：筆數合成一個數字，下段輪播列出兩個等級，重大排前面，標籤與問號說明改寫。版面、顏色、圖示不動。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| `computeCards` 第二張卡的算法與排序 | 其他四張卡（待派工卡是 #709） |
| 標籤改「重大與重要」 | `severity` 的判定與顏色 |
| `CONTEXT.md` 重大卡那一節的文字 | 「只看重大」等其他篩選 |
| 測試跟著改 | 版面、圖示、`styles.css` |

## 3. Boundary Commitments

只有一塊，不再拆。

| Boundary | 內容 |
|---|---|
| 重大與重要卡 | `cells.ts` 的算法、排序、標籤；`CONTEXT.md` 說明；對應測試 |

這一塊合併之後 CI 仍是綠的：不改型別與介面，只改一個函式的內容與兩處文字。

## 4. Architecture

不變。`computeCards` 是純函式，從 `Task[]` 算出五張 `Card`。`StatusCard` 只畫 `Card`，問號說明從 `CONTEXT.md` 的「重大卡」那一節讀（區塊名不變，仍是「重大卡」）。

## 5. File Structure Plan

| 檔案 | 改什麼 |
|---|---|
| `src/web/standing/cells.ts` | 第二張卡的篩選、排序、`label` |
| `CONTEXT.md` | 「這個產品」那一節，重大卡的「名詞與筆數」兩條 |
| `src/web/severity/severity.test.tsx` | 重大卡的測試改成重大與重要 |
| `src/web/standing/standing.test.tsx` | 只在斷言到標籤文字時跟著改 |

`StatusCard.tsx` 不改。待派工那一筆（#709）可能也改 `cells.ts`，後合併的跟著改。

## 6. Components & Interfaces

### computeCards 第二張卡（Full Block）

筆數與下段是這一塊唯一的邏輯，且排序有多個鍵，所以寫完整。

| 項目 | 規則 |
|---|---|
| 納入 | `state === "open"` 且 `severity.level` 是 `major` 或 `important`。沒標等級、標籤互相矛盾的任務，`deriveSeverity` 已不給這兩級，不另外處理 |
| `count` | 納入的任務數，一個數字 |
| 排序鍵 1 | 重大在重要前面 |
| 排序鍵 2 | 待決定（`place?.state === "waiting"`）在前 |
| 排序鍵 3 | `bySince`：目前這個框等最久的在前 |
| 排序鍵 4 | `bySince` 相同取編號小的（沿用現有 `bySince` 的行為，不重寫） |
| 膠囊 | 沿用：`place === null` 寫「—」，待決定寫「決定」，其餘寫框名 |
| `label` | 「重大與重要」 |
| 空的 | `count` 為 0、`items` 為空；畫面既有的「沒有」與變淡不改 |

欄位來源（畫面每個欄位）：

| 畫面欄位 | 來源 |
|---|---|
| 標籤 | `Card.label`，改成「重大與重要」 |
| 筆數 | `Card.count`，既有 |
| 下段編號、標題、膠囊 | `Card.items` 的 `itemOf` 輸出，既有 |
| 角落 k/N | 既有，由 `items.length` 算 |

沒有新欄位，沒有新介面。

### 說明文字（Summary Only）

`CONTEXT.md` 重大卡兩條改成：筆數是開著、等級是重大或重要的任務數；下段重大在前，再依待決定在前、等最久的在前。

## 7. Data Models

不變。

## 8. System Flows

`computeCards` 在首頁的資料更新時跑，多久被叫一次與現在一樣，沒有新增輪詢或計時器。這一塊多做的事是：篩選條件多一個等級，排序多一個鍵。兩者都是對記憶體裡已讀進來的 `Task[]` 做一次過濾與排序，不多讀檔、不多打請求。

## 9. Testing Strategy

| 測什麼 | 怎麼測 |
|---|---|
| 筆數 | 重大 2、重要 1、一般 1、沒等級 1、已關掉的重大 1 → 筆數 3 |
| 排序 | 重要待決定、重大在某框 → 重大在最前；同級內待決定在前；同級同狀態等最久的在前；相同取編號小 |
| 膠囊 | 待決定寫「決定」，其他寫框名 |
| 空的 | 只有一般任務與空陣列 → 0、「沒有」 |
| 標籤與說明 | 卡的文字是「重大與重要」；`blockHelp` 讀得到「重大卡」，內容含「重要」 |
| 現有測試 | 既有「重大卡」測試的前提（重大 2 筆）依新算法調整，不刪 |

這一塊沒有輪詢、計時器或新路由，不排請求預算測試。

## 10. Integration & Migration Notes

單一 PR。與 #709 可能在 `cells.ts` 衝突，後合併的 rebase。

## 11. Open Questions / Risks

- 三題照建議走（合成一個數字、列出重要重大在前、標籤「重大與重要」），猜錯了改 `computeCards` 與 `CONTEXT.md`，好撤銷。
- 重要任務多的時候，輪播變長、重大不一定在眼前。這是排序鍵 1 要解決的，不另設上限。

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1 筆數合成一個數字 | computeCards 第二張卡：納入、`count` |
| R1.2 不計沒等級、矛盾、已關掉 | computeCards：納入 |
| R1.3 沒有時 0、「沒有」、變淡 | computeCards：空的（畫面沿用） |
| R2.1 輪播列出重大與重要 | computeCards：納入、`items` |
| R2.2 重大在重要前 | computeCards：排序鍵 1 |
| R2.3 同級內待決定在前，再等最久，再編號 | computeCards：排序鍵 2、3、4 |
| R2.4 膠囊照舊 | computeCards：膠囊 |
| R3.1 標籤「重大與重要」 | computeCards：`label` |
| R3.2 問號說明 | 說明文字 |
