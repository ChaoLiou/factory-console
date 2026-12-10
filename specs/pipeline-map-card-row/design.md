# 設計文件 — pipeline-map-card-row

## 1. Overview

產線圖每一框的卡片現在一張一排往下疊，標題最多兩行，一框最多畫 3 張。這一筆讓卡片橫著排：一排幾張由框的內寬決定，標題一行截斷，畫滿兩排之後其餘收成「＋N 筆」。展開的框照同樣的規則。

只改前端的圖、一段區塊說明、初始資料的守衛。不改資料模型、不改 server、不改框的寬度規則（`weightOf`、150px、320px、110px）。畫面依據是 requirements 的「畫面」那一節與 `ui/card-row.html`。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 卡片橫著排，一排幾張看框內寬，最小約 130px | 改框的寬度規則、40px 直欄、八欄空帶 |
| 卡片兩行：第一行圖示、編號、等級、時間，第二行標題一行截斷 | 改卡片的資訊、色條、顏色 |
| 畫滿兩排再收成「＋N 筆」，框寬變了就重算 | 改「＋N 筆」按下去的行為 |
| 展開的框照同樣規則 | 改展開鈕的行為、手機版、圖下面的清單 |
| 區塊說明與畫面一致；初始資料錄得到三種情況 | 零筆的框顯示 icon（#473）；新增預覽情境 |

## 3. Boundary Commitments

| # | Boundary | 內容 | 能不能獨立合併 |
|---|---|---|---|
| 1 | 初始資料守衛 | `scripts/seed-verify.mjs` 守住：一框多到兩排放不下、有長標題、有一框在兩排以內。現有初始資料不夠才補 `seed/` | 能。不碰畫面，守衛現在就要過 |
| 2 | 卡片橫排 | 每排張數的算法、量框寬的 hook、`BoxView` 的卡片容器與「＋N 筆」、卡片的 CSS、測試 | 能。依賴 1 的初始資料才錄得到「＋N 筆」，所以排在 1 之後 |
| 3 | 區塊說明 | `CONTEXT.md`「產線圖」→「名詞與筆數」第二條 | 能，跟 2 沒有先後 |

## 4. Architecture

```mermaid
flowchart LR
  A[PipelineMap] --> B[BoxView]
  B --> C[box-cards 卡片容器]
  C --> D[useCardsPerRow 量內寬]
  D --> E[cardsPerRow 算每排張數]
  C --> F[MapCard]
  B --> G[＋N 筆]
  H[CONTEXT.md] --> I[區塊說明 Heading help]
  J[seed-verify] --> K[seed 初始資料]
```

| 節點 | 說明 |
|---|---|
| useCardsPerRow | 新。ResizeObserver 量 `box-cards` 的內寬，回傳每排張數。框寬變（視窗縮放、別的框展開或縮回）就重量 |
| cardsPerRow | 新，純函式，放 `layout.ts`。內寬與最小卡寬、間距進去，每排張數出來，至少 1 |
| BoxView | 既有。畫出的張數改為每排張數乘排數 |
| MapCard | 既有。只改第二行標題的 CSS，結構不動 |

為什麼要量寬：「放滿兩排」要知道一排放幾張，純 CSS 讀不到。排版仍交給 CSS（`auto-fill` 格線），量出來的數字只決定畫幾張，兩邊用同一組常數（130px、間距 5px）算，數字一致。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `scripts/seed-verify.mjs` | 改。`IMPLEMENT_LIMIT` 提高；加長標題與「兩排以內的框」兩條檢查 | 1 |
| `seed/issues.json` | 只在現有資料不夠時補（見 11） | 1 |
| `src/web/map/layout.ts` | 改。`Cell.cap` 改名 `rows`（2；不處理 0）；加 `cardsPerRow`、`CARD_MIN`、`CARD_GAP`、`ROWS` | 2 |
| `src/web/map/useCardsPerRow.ts` | 新 | 2 |
| `src/web/map/PipelineMap.tsx` | 改。`BoxView` 加 `box-cards` 容器，算 `shown` 與 `more` | 2 |
| `src/web/styles.css` | 改。只留 `.box-cards` 格線（Mantine 沒有 `auto-fill` 加 `min()` 的 prop）與等寬數字共用 class；標題一行截斷改用 `truncate`，不再手寫 `.mc-title` | 2 |
| `src/web/map/layout.test.ts`、`mapLayoutStyles.test.ts`、`Home.test.tsx` | 改。只動會因 cap 3 變成兩排而紅的斷言 | 2 |
| `CONTEXT.md` | 改。「產線圖」→「名詞與筆數」第二條 | 3 |

不動：`MapCard.tsx` 的結構、`MapLegend.tsx`、`src/shared/`、`src/server/`、`.factory/contract.json`、「工廠運作」那一節。

## 6. Components & Interfaces

### 6.1 每排張數與畫幾張（Full Block，Boundary 2）

介面：

| 項目 | 規則 |
|---|---|
| `cardsPerRow(innerWidth)` | `max(1, floor((innerWidth + CARD_GAP) / (CARD_MIN + CARD_GAP)))`。`CARD_MIN` 130、`CARD_GAP` 5 |
| `useCardsPerRow(ref)` | 回傳數字。還沒量到（第一次畫、沒有 ResizeObserver 的 jsdom）回 1 |
| 畫幾張 | `shown = tasks.slice(0, perRow * rows)`；`more = tasks.length - shown.length`；`rows` 取自 `cell.rows` |
| 順序 | 不動。`tasksInBox` 的排序照舊，被收起來的是排在最後的 |

畫面上的每一個欄位：

| 欄位 | 從哪來 |
|---|---|
| 狀態圖示、`#編號`、等級符號、等待時間 | `MapCard` 既有，`Task.place`、`Task.number`、`Task.severity`（既有型別，不改）。`#編號` 用 Mantine `Code`，`fz="xs"`；`MapCard` 的結構不動，只換元件 |
| 標題 | `Task.title`（既有）。第二行，一行截斷（`truncate`） |
| 完整標題 | 標題外面包 Mantine `Tooltip`，內容是 `#編號 標題`，來自 `Task.number`、`Task.title`（既有型別）。取代原本的 `title` 屬性，不再用 `title` 屬性 |
| 等待時間 | 用共用的等寬數字 class（`font-variant-numeric: tabular-nums`，即 `tabular-nums`） |
| 「＋N 筆」的 N | `more`，由 `tasks.length`（`tasksInBox`）減 `shown.length`。N 同樣用 `tabular-nums` class |
| 每排張數 | `useCardsPerRow` 量 `box-cards` 的內寬，新增，不來自資料 |

邊界條件：

| 條件 | 規則 |
|---|---|
| 內寬小於 130px（別的框展開，這一框讓到 110px） | `cardsPerRow` 回 1；格線欄寬用 `min(130px, 100%)`，卡縮到內寬 |
| 兩排放得下 | `more` 為 0，不畫「＋N 筆」 |
| 框寬改變 | ResizeObserver 觸發重算，React 重畫，N 跟著變 |
| 不處理（`rows` 為 0） | `shown` 為空，維持現狀：只放數量，點框名列出 |
| 沒有任務的框 | 不走這一塊（#334、#473） |
| 按「＋N 筆」 | `onPick(cell.box)`，不改 |
| 展開鈕 | 不改，只改畫面 |

### 6.2 卡片 CSS（Summary Only，Boundary 2）

`.box-cards` 是 `display: grid`，`grid-template-columns: repeat(auto-fill, minmax(min(130px, 100%), 1fr))`，間距 5px。`.box-cards` 格線仍在樣式檔，因為 Mantine 沒有 `auto-fill` 加 `min()` 的 prop；其餘一律用 Mantine 元件的 props，顏色走色階，不寫死色碼。

標題改成一行截斷：用 `truncate`，不再手寫 `.mc-title` 的 `white-space: nowrap`、`text-overflow: ellipsis`，也取代原本兩行的 `line-clamp`。卡片是 Flex 子項目的地方，子項目要 `miw={0}`，否則 `truncate` 不會生效。卡片的色條、顏色、`.mc-head` 不動。

**不照規範：標題用 Secondary Text（`fz={13}`），不用 Primary Title。** 理由：requirements R2.4 要求卡片在最小 130px 寬時標題至少放得下 8 個中文字；Primary Title 的 16px 放不下，13px 放得下。這一條對到 R2.4。

### 6.3 初始資料守衛（Summary Only，Boundary 1）

`seed-verify.mjs` 現在守「實作框多過 6 筆」。改守：實作框多過 12 筆（1440 寬下兩排約 6 張，留餘裕）、至少一筆開著的任務標題超過 30 字、至少一框有 1 到 2 筆（一排一張也兩排放得下）。

### 6.4 區塊說明（Summary Only，Boundary 3）

`CONTEXT.md`「名詞與筆數」第二條改成：框上的數字是那一框的筆數；卡片放滿兩排之後剩下的寫「＋N 筆」。名詞表上的詞不新增。

## 7. Data Models

沒有改。`Cell.cap` 改名 `rows` 是版面常數，不是資料模型；不改 `src/shared/model.ts`。

## 8. System Flows

| 動作 | 發生什麼 |
|---|---|
| 載入首頁 | 第一次畫 `perRow` 是 1，ResizeObserver 回報內寬後重畫成實際張數 |
| 視窗縮放、別的框展開或縮回 | `box-cards` 內寬變，observer 回報，重算 `shown` 與 `more` |
| 展開這一框 | `weightOf` 變 7、`min-width` 320，內寬變大，一排張數變多 |
| 按「＋N 筆」或框名 | `onPick`，圖下面的清單換成那一框 |

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 |
|---|---|
| `cardsPerRow`：130→1、265→2、100→1、0→1 | `layout.test.ts` |
| `BoxView` 在給定每排張數時畫 `perRow × 2` 張，N 等於差額；兩排放得下沒有「＋N 筆」；不處理不畫卡 | `Home.test.tsx`，stub ResizeObserver 給定寬度 |
| 框寬改變後張數與 N 重算 | 元件測試：stub 觸發第二次 observer 回報 |
| 卡片順序不變 | 沿用既有的順序斷言 |
| 展開的框走同一套 | 元件測試 |
| CSS：`.box-cards` 含 `auto-fill` 與 `min(130px, 100%)`；等寬數字 class 含 `tabular-nums`；樣式檔不再含 `.mc-title` 與 `line-clamp: 2`；既有寬度規則斷言不變 | `mapLayoutStyles.test.ts` |
| 卡片用 `Code` 顯示 `#編號`；標題外面有 Tooltip，內容是 `#編號 標題`；卡片沒有 `title` 屬性；Flex 子項目帶 `miw={0}` | `Home.test.tsx` 元件測試 |
| 區塊說明含「放滿兩排」 | 元件測試開問號說明，或讀 `CONTEXT.md` |
| 守衛過得了 | `npm run seed:verify` |
| 實際長相：橫排、一排幾張隨寬度變、截斷、「＋N 筆」，1440、1280、1024 無水平捲動 | **驗證站證據**：jsdom 沒有排版 |

## 10. Integration & Migration Notes

順序：1 → 2，3 隨時。每塊合併後 `npm test`、`npm run build`、`npm run seed:verify` 都要過。第 1 塊先合併，所以第 2 塊的驗證站預覽就有東西可錄。沒有資料遷移。預覽不加參數就錄得到三種情況（requirements 6.4），`.factory/contract.json` 不改。

## 11. Open Questions / Risks

沒有要廠主回答的事。

| 風險 | 緩解 |
|---|---|
| 第一次畫是 1 張一排，量到之後才跳成多張，畫面閃一下 | 量寬在 layout effect 裡做，瀏覽器畫之前就重畫；實際看驗證站證據 |
| 量出來的張數與 CSS 格線算出來的不一致，多畫或少畫一張 | 兩邊共用 `CARD_MIN`、`CARD_GAP`，`mapLayoutStyles.test.ts` 斷言 CSS 的 130px 與 5px 與常數相同 |
| 現有初始資料沒有超過 30 字的標題或沒有 1 到 2 筆的框 | 第 1 塊補 `seed/issues.json`；`seed-verify` 先守，紅了才補 |
| 現有測試寫死 cap 3、「＋N 筆」是 `length - 3` | 第 2 塊只改這幾條，其餘不放寬 |
| 標題用 Secondary Text（`fz={13}`）而不是規範的 Primary Title，是不照規範的地方 | 理由是 R2.4：130px 放得下 8 個中文字，16px 放不下。審查站看這一條；若規範日後改了字級，要回頭對 R2.4 |
| Tooltip 取代 `title` 屬性後，觸控裝置沒有滑過 | R2.3 只要求滑過看全文，手機版不在範圍；不加任何替代 |
| 跨三個桌面寬度 `seed-verify` 的 12 筆算法是估的 | 驗證站證據會顯示實際有沒有「＋N 筆」，沒有就是這個數字太低 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1、1.2 橫排與換排 | 6.1、6.2 |
| 1.3 至少 130px | 6.1（`CARD_MIN`）、6.2 |
| 1.4 窄框一排一張 | 6.1 邊界條件、6.2 |
| 1.5 順序不變 | 6.1（順序） |
| 1.6 三種寬度無水平捲動 | 6.2、第 9 節驗證站證據 |
| 2.1 兩行 | 6.1（欄位）、6.2 |
| 2.2 標題一行截斷 | 6.2 |
| 2.3 滑過看全文 | 6.1（完整標題，既有） |
| 2.4 130px 至少 8 個中文字 | 6.2、第 9 節驗證站證據 |
| 2.5 色條與顏色不變 | 6.2（不動） |
| 3.1、3.2 兩排與 N | 6.1 |
| 3.3 兩排放得下不顯示 | 6.1 邊界條件 |
| 3.4 框寬改變重算 | 6.1、第 8 節 |
| 3.5 按「＋N 筆」 | 6.1 邊界條件 |
| 3.6 不處理 | 6.1 邊界條件 |
| 4.1、4.2 展開的框 | 6.1、第 8 節 |
| 4.3 展開鈕不變 | 6.1 邊界條件 |
| 5.1 區塊說明 | 6.4 |
| 6.1 到 6.3 初始資料 | 6.3 |
| 6.4 不加參數錄得到 | 第 10 節 |

塊對得到驗收條件：6.1 到 6.4 每一塊都出現在上表。
