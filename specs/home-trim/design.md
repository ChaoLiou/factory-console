# 設計文件 — home-trim

## 1. Overview

首頁拿掉狀態區與產線圖的標題列、待決定列表的外框與多餘字。狀態區的問號從標題搬到五張卡上，區塊說明的「狀態」一條拆成五條。只動首頁（桌面）的元件、`CONTEXT.md` 的區塊說明與兩支測試。

## 2. Goals / Non-Goals

| | |
|---|---|
| Goals | 對到 requirements 的三個 Requirement |
| Non-Goals | 手機首頁、其他頁的標題、狀態卡版面與輪播、待決定排序規則、產線圖說明改放別處（見 requirements「不包含」） |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| B1 狀態卡問號 | `StatusRow` 拿掉標題列；`StatusCard` 五張都有問號；`CONTEXT.md` 把「狀態」拆成五條 |
| B2 待決定列表 | `WaitingList` 副標只寫筆數、不畫「無」；右欄外框拿掉；任務卡框線改灰 |
| B3 產線圖只剩圖 | `PipelineMap` 拿掉標題列；三條帶的說明字拿掉；「N 筆停在這裡」拿掉；覆蓋測試容許「產線圖」沒有入口；`CONTEXT.md` 拿掉標題那一行與「停在這裡」 |

三塊互不依賴。B1 與 B3 都改 `CONTEXT.md`，改的是不同的條目。

## 4. Architecture

沒有新元件、沒有新資料。全部是拿掉既有的字與線，加上四個既有 `HelpButton` 的用法。

## 5. File Structure Plan

| Boundary | 檔案 | 動作 |
|---|---|---|
| B1 | `src/web/standing/StatusRow.tsx` | 拿掉 `Heading` |
| B1 | `src/web/standing/StatusCard.tsx` | 五張卡都畫 `HelpButton`，區塊名依卡而定 |
| B1 | `CONTEXT.md` | 「狀態」拆成五條 |
| B1 | `src/web/standing/standing.test.tsx`、`src/server/glossary/*.test.ts`、`src/server/routes.blockhelp.test.ts`、`src/web/help/HelpDialog.test.tsx` | 依新的區塊名改測試 |
| B2 | `src/web/standing/WaitingList.tsx` | 副標與「無」 |
| B2 | `src/web/styles.css` | `.waiting-col` 拿框、`.waiting-card` 框線改灰 |
| B2 | `src/web/standing/standing.test.tsx` | 「無」那條測試改成「沒有 `.waiting-empty`」 |
| B3 | `src/web/map/PipelineMap.tsx`、`src/web/map/layout.ts` | 拿掉 `Heading`、`StationNote`；`BANDS` 拿掉 `sub` |
| B3 | `src/web/map/StationNote.tsx` | 刪掉 |
| B3 | `src/web/map/blocked.test.tsx`、`src/web/styles.css` | 拿掉「停在這裡」的測試與樣式 |
| B3 | `src/web/load/LoadingScreen.tsx` 與它的測試 | 有畫到「停在這裡」的話跟著拿掉 |
| B3 | `src/web/help/coverage.test.ts` | 容許「產線圖」 |
| B3 | `CONTEXT.md` | 「產線圖」條目拿掉標題那一行與「停在這裡」那一句；拿掉名詞「停在這裡」 |
| B3 | `src/web/Home.test.tsx`、`src/web/standing/standing.test.tsx`、`src/web/map/layout.test.ts` | 原本讀標題副標「N 筆等你」的測試改讀框 |

## 6. Components & Interfaces

### 6.1 B1 狀態卡問號 — Full Block

區塊名是問號讀的名稱，要與 `CONTEXT.md` 的條目一一對上，而且不能與既有的「待決定」（右欄列表）撞名。五個新名稱：

| 卡（`CellKey`） | 區塊名 |
|---|---|
| `waiting` | 待決定卡 |
| `major` | 重大卡 |
| `running` | 進行中卡 |
| `queued` | 待派工卡 |
| `anomaly` | 異常卡 |

| 畫面欄位 | 從哪來 |
|---|---|
| 問號 | 既有 `HelpButton`，`block` 取上表。對照用 `StatusCard` 內新增的常數表 `CellKey → 區塊名`，不改 `Card` 型別與 `cells.ts` |
| 位置 | 沿用 `status-head` 內「異常」那張現在的位置，五張一致 |

邊界條件：「可能少算」標記只在待決定卡，問號排在它後面，與現況「異常」的順序相同。

`CONTEXT.md` 五條，各自有「這一區是什麼」與「名詞與筆數」：

- 共用的輪播與滑鼠停住說明，只放進每一條一句，不整段複製；各條只講自己那張卡的名詞與筆數怎麼算（從現有「狀態」條拆出）。
- 「讀不到某些來源時待決定旁寫可能少算」只放待決定卡；「進行中讀不到寫讀取失敗」只放進行中卡；「0 筆下段寫沒有、整張變淡」每條一句。
- 「站內時間」「警示」放進行中卡；「想了解更多：多狀態」放異常卡。
- 待決定卡的條目維持「與右欄待決定是同一批」一句。

### 6.2 B2 待決定列表 — Summary Only

`WaitingList` 的 `Heading` 副標改成 `${list.length} 筆`；`list.length === 0` 時不畫 `.waiting-empty`。`.waiting-col` 拿掉 `border`；`.waiting-card` 的 `border` 改一般灰（沿用既有的設計 token，實作時用 styles.css 裡其他卡片用的灰框變數）。問號保留（`help="待決定"` 不動）。畫面欄位全是既有欄位，沒有新增。

### 6.3 B3 產線圖只剩圖 — Summary Only

`PipelineMap` 拿掉 `Heading`，連同只給它用的 `open`、`waiting` 兩個變數（`closed` 還要給「已完成 N 筆」）。`BANDS` 拿掉 `sub`，不畫 `band-sub`。

`StationNote` 與 `stoppedHere` 沒有別人用，整個檔案刪掉。框的寬度與「這一條帶是不是空的」不再看有沒有停在這裡的任務：沒有任務的框就是空框。`place.stopped_from` 與 `sourceText` 照留，待裁決的卡片、任務頁、手機首頁還在用。`PipelineMap` 也給手機產線頁用，兩邊一起變。

`HelpButton block="產線圖"` 不再有人用，覆蓋測試的 `coverageProblems` 加一個「容許沒入口的區塊」清單，只含「產線圖」；其他條目照舊要求前端有用到。`CONTEXT.md`「產線圖」條目拿掉「標題的 N 筆開著、N 筆等你」那一行，其餘保留。

## 7. Data Models

沒有改。

## 8. System Flows

沒有新請求、沒有輪詢、沒有計時器。五個問號只在點擊時開說明視窗，說明由既有的區塊說明端點讀，與現在一樣一次讀整份 `CONTEXT.md` 的解析結果。

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 |
|---|---|
| Req 1.1、1.2 | `standing.test.tsx`：首頁沒有「狀態」標題；五張 `[data-cell]` 各有一個問號 |
| Req 1.3–1.5 | `blockHelp` 與 `statusHelp` 測試：五個區塊名都解析得到，各條不含別張卡的名詞；覆蓋測試要求五個名稱前端都用到 |
| Req 2.1–2.5 | `standing.test.tsx`：副標只匹配 `^\d+ 筆$`；沒任務時沒有 `.waiting-empty`、仍有「0 筆」；`styles.css` 的 `.waiting-col` 沒有橘色邊框、`.waiting-card` 邊框不是橘色變數；標題旁還有問號 |
| Req 3.1–3.4 | `Home.test.tsx`：產線圖區沒有標題、問號；三條帶都沒有說明字；沒有「停在這裡」，待裁決的卡片仍有來源；首頁沒有 `block="產線圖"` 的入口 |
| Req 3.5–3.6 | `coverage.test.ts`：真正的 `CONTEXT.md` 仍通過；拿掉其他條目仍然失敗；「產線圖」條目存在 |
| 請求預算 | 沒有新增輪詢、計時器或路由，這一件不排請求預算測試 |

## 10. Integration & Migration Notes

三塊沒有順序。每一塊合併後 CI 都要綠：B1 的區塊名與 `CONTEXT.md` 與測試同一塊改完；B3 的覆蓋測試容許清單與「前端不再用產線圖入口」同一塊改完。

## 11. Open Questions / Risks

- 五個區塊名（待決定卡等）是這份設計取的，不是廠主定的。名稱只出現在說明視窗標題，成本低，核准時看得到。
- 手機首頁（`MobileHome`）若仍用 `help="狀態"`，B1 拿掉那一條會讓覆蓋測試紅。實作時先搜；有就改成不用，並在 PR 內文「給其他任務」寫明。

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1 | 6.1（`StatusRow` 拿掉 `Heading`） |
| 1.2 | 6.1（五張卡的問號） |
| 1.3、1.4、1.5 | 6.1（`CONTEXT.md` 五條） |
| 2.1、2.2 | 6.2 |
| 2.3、2.4 | 6.2 |
| 2.5 | 6.2（`help="待決定"` 不動） |
| 3.1、3.2、3.3、3.7 | 6.3 |
| 3.8、3.9、3.10 | 6.3（刪 `StationNote`） |
| 3.4、3.5 | 6.3 |
| 3.6 | 6.3 |
