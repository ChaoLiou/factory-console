# 設計文件 — pipeline-map-empty-width

## 1. Overview

#334（`pipeline-map-dynamic`）之後，產線圖沒有任務的框一律縮成 40px 直欄。一條帶完全沒有任務時，那一條就是八根細條。這一筆讓**沒有任務的那一條帶**回到 #334 之前的八欄版面，有任務的帶照舊。

只改前端的圖，加一個預覽造情境的方法。不改資料模型、不改 GitHub 事件。畫面的依據是 requirements 的「畫面」那一節（名分「照做」，原稿是 #334 之前的版面，不重畫）。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 一條帶沒有任何開著的任務，回到八欄等寬、固定欄數 | 卡片、圖例、展開鈕（廠主：其他行為不變） |
| 逐條帶判斷，別條帶有任務不影響它 | 有任務的帶裡沒任務的框（維持 40px 直欄） |
| 預覽造得出「整張圖沒任務」與「只有一條帶沒任務」 | 手機版產線圖 |
| 登記預覽情境 | 框的分帶、順序、框名 |

## 3. Boundary Commitments

| # | Boundary | 內容 | 能不能獨立合併 |
|---|---|---|---|
| 1 | 預覽情境 | server 讀 `seed-board`，前端把它帶給 `/api/load`，登記進 `contract.json` | 能。只動 server 與載入的網址，畫面不變 |
| 2 | 空帶版面 | `layout.ts` 補回欄位；`PipelineMap` 判斷一條帶是不是空的；CSS 八欄 | 排在 1 之後。畫面稿要靠 1 才錄得到 |

## 4. Architecture

```mermaid
flowchart LR
  A[Home] --> B[PipelineMap]
  B --> C[bandIsEmpty]
  B --> D[BoxView]
  B --> E[layout.ts]
  D --> E
  F[useLoad] --> G[api load]
  G --> H[seed-board 篩選]
```

| 節點 | 說明 |
|---|---|
| PipelineMap | 既有。每條帶多算一個「這條帶空不空」，寫在那條帶的容器上 |
| bandIsEmpty | 新。純函式，看那一條帶的每一框有沒有開著的任務 |
| BoxView | 既有。多收 `resting`，空帶裡的框不畫成直欄 |
| layout.ts | 既有。補回每一框的 `col`、`span` |
| useLoad、api load | 既有。多放行一個預覽參數 |
| seed-board 篩選 | 新。只在 seed 模式，把組好的任務清單濾掉一部分 |

圖仍是 `tasks` 的純函式。一條帶的寬度規則由 `bandIsEmpty` 決定，沒有新的狀態。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/server/routes/load.ts` | 改。讀 `seed-board`，濾掉任務 | 1 |
| `src/server/routes/load.test.ts` | 改。驗兩個值與其他值 | 1 |
| `src/web/load/useLoad.ts` | 改。`loadUrl` 放行 `seed-board` | 1 |
| `src/web/load/useLoad.test.ts` | 改 | 1 |
| `.factory/contract.json` | 改。`preview.scenarios` 加兩條 | 1 |
| `src/web/map/layout.ts` | 改。`Cell` 補 `col`、`span` | 2 |
| `src/web/map/layout.test.ts` | 改。驗欄位表 | 2 |
| `src/web/map/PipelineMap.tsx` | 改。`bandIsEmpty`、`resting` | 2 |
| `src/web/styles.css` | 改。空帶的八欄規則 | 2 |
| `src/web/map/mapLayoutStyles.test.ts` | 改。空帶規則的字串斷言 | 2 |
| `src/web/Home.test.tsx` | 改。只動會因為空帶變了而紅的斷言 | 2 |

不動：`src/shared/`、`seed/`、`MapCard.tsx`、`MapLegend.tsx`。

## 6. Components & Interfaces

### 6.1 預覽情境（Full Block，Boundary 1）

網址的 `seed-board` 只放行兩個值，其他值丟掉。

| 值 | 效果 |
|---|---|
| `empty` | 任務清單裡開著的任務全拿掉，關掉的留著（「已完成 N 筆」照舊） |
| `bottom-empty` | 開著、而且 `place.box` 是「待補充、待裁決、不處理、異常」的任務拿掉，其他留著 |

| 規則 | 說明 |
|---|---|
| 只有 seed 模式才讀 | 與 `seed-fail`、`seed-severity` 同一種寫法。github 模式連看都不看 |
| 濾在組好任務之後 | 兩個 `assembleTasks` 的結果（`ready` 與補送的 `tasks` 事件）都濾，不然補送那一次會把任務還回來 |
| 與別的參數並存 | `seed-fail`、`seed-severity` 照舊 |
| 前端 `loadUrl` | 只放行 `empty`、`bottom-empty`，其他值不帶 |

「下帶四框」是 server 這一側寫死的一份清單，型別是 `Box`。`layout.test.ts` 或 `load.test.ts` 其中一處驗它與 `CELLS` 裡 `row: "bottom"` 的框相同。

登記進 `contract.json`：

| name | how | from |
|---|---|---|
| 整張產線圖沒有任務 | seed 模式，網址加 `?seed-board=empty` | `specs/pipeline-map-empty-width/` |
| 只有下帶沒有任務 | seed 模式，網址加 `?seed-board=bottom-empty` | `specs/pipeline-map-empty-width/` |

### 6.2 layout.ts（Full Block，Boundary 2）

`Cell` 補回 `col`（起始欄，1 到 8）與 `span`（跨幾欄）。

| 帶 | 框 → `col`／`span` |
|---|---|
| 上 | 畫面稿 1／2，規格關卡 3／1，審查關卡 5／1，驗證關卡 6／1 |
| 中 | 入口 1，分辨 2，規格 3，實作 4，審查 5，驗證 6，上線 7，監控 8，`span` 都是 1 |
| 下 | 待補充 1／2，待裁決 3／2，不處理 5／1，異常 6／2 |

上帶第 4、7、8 欄與下帶第 8 欄沒有框，留空。`weightOf`、`toggleExpanded`、`cap` 不動。

### 6.3 PipelineMap 與 BoxView（Full Block，Boundary 2）

`bandIsEmpty(tasks, row)`：這一條帶的每一框，`tasksInBox` 都是空的，回傳 true。

PipelineMap 對每條帶算一次。是 true 就在那一條的 `map-grid` 加 `data-band-empty`，並讓 BoxView 收 `resting`。

| 畫面上的東西 | 從哪來 |
|---|---|
| 這一條帶是不是空的 | `bandIsEmpty(tasks, b.row)`（新，吃既有的 `tasks`） |
| 框名 | `Cell.box`（既有） |
| 筆數 0 | `tasksInBox(...).length`（既有） |
| 欄位 `--col`、`--span` | `Cell.col`、`Cell.span`（6.2 新增） |
| 是否畫成直欄 | `resting`：空帶裡的框是 true，不輸出 `data-empty`，改輸出 `data-resting` |

| 情況 | 框長什麼樣 |
|---|---|
| 空帶裡的框 | `data-resting`，`--col`、`--span`，框名按鈕（橫寫，「<框名>：0 筆」）與 0。不畫展開鈕、圖示、說明 |
| 有任務的帶裡沒任務的框 | 照 #334：`data-empty`、40px 直欄 |
| 有任務的框 | 照 #334，不動 |

空帶裡的框不畫圖示與說明，與 #334 的沒單框一致（見第 11 節第 1 題）。框名按鈕仍是 `onPick`，圖下面的清單照舊可選。

### 6.4 styles.css（Summary Only）

| 規則 | 值 |
|---|---|
| `.map-grid[data-band-empty]` | `display: grid; grid-template-columns: repeat(8, minmax(0, 1fr))`，間距沿用 8px |
| `.map-box[data-resting]` | `grid-column: var(--col) / span var(--span); min-width: 0; width: auto`，框名橫寫 |

八欄 `minmax(0, 1fr)` 不會被框的內容撐寬，1440、1280、1024 都不水平捲動（Requirement 1 第 6 條）。`data-empty` 的 40px 規則不動，只給有任務的帶用。

## 7. Data Models

沒有改。不新增型別、不改 `src/shared/model.ts`。`seed-board` 是網址參數，不進資料模型。

## 8. System Flows

| 動作 | 發生什麼 |
|---|---|
| 載入首頁 | `tasks` 到，PipelineMap 逐條帶算 `bandIsEmpty`，空的用八欄，不空的用動態寬度 |
| 一條帶的任務從有變沒（或反過來） | 下一次 `tasks` 更新重畫，換成對應規則。沒有額外狀態 |
| 預覽加 `?seed-board=empty` | 前端把參數帶給 `/api/load`，server 濾掉開著的任務，三條帶全空 |

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 |
|---|---|
| 欄位表：每一框的 `col`、`span`，上帶第 4、7、8 欄與下帶第 8 欄沒有框，沒有兩框重疊 | `layout.test.ts` |
| `bandIsEmpty`：整條空、有一框有任務、只有別條有任務 | 元件測試 |
| 空帶裡每一框有 `data-resting`、沒有 `data-empty`、沒有展開鈕、文字含 0 | 元件測試 |
| 有任務的帶裡沒任務的框仍是 `data-empty` | 元件測試 |
| 一條空、兩條有任務：只有那一條有 `data-band-empty` | 元件測試 |
| CSS：`data-band-empty` 含 `repeat(8, minmax(0, 1fr))`，`data-resting` 含 `grid-column` | `mapLayoutStyles.test.ts` |
| `seed-board` 兩個值、其他值、github 模式不讀、與別的參數並存、補送的 `tasks` 事件也濾 | `load.test.ts`、`useLoad.test.ts` |
| 下帶四框與 `CELLS` 一致 | 測試 |
| 實際寬度、1440／1280／1024 無水平捲動 | **驗證站證據**：jsdom 沒有排版 |

## 10. Integration & Migration Notes

Boundary 1、2 依序合併。每一塊合併之後 `npm test`、`npm run build`、`npm run seed:verify` 都要過。沒有資料遷移。Boundary 1 合併後畫面完全沒變，只是預覽多了兩個網址。

## 11. Open Questions / Risks

預先核准在，下面兩題沒有人回答之前照預設做。廠主要改，在任務上說。

| # | 問題 | 預設 |
|---|---|---|
| 1 | 回到 #334 之前的版面時，空框要不要帶回圖示與說明（例如「↩ 可退回實作」） | 不帶。與 #334 的沒單框一致，廠主說其他行為不變 |
| 2 | 預覽的 `seed-board` 值取名 | `empty`、`bottom-empty`。只影響預覽，改名不影響產品 |

風險：

| 風險 | 緩解 |
|---|---|
| jsdom 沒有排版，寬度測不到 | 寬度交給驗證站證據；CSS 用字串斷言守 |
| server 那份「下帶四框」與 `layout.ts` 各一份 | 測試比對，不一致就紅 |
| 補送的 `tasks` 事件漏濾，預覽的空情境被還原 | 6.1 規定兩處都濾，測試覆蓋 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1 八個等寬欄 | 6.4（`repeat(8, minmax(0, 1fr))`）、6.3 |
| 1.2 每框欄數 | 6.2 |
| 1.3 空的欄不畫框 | 6.2（沒有框的欄不產生元素） |
| 1.4 不是 40px、沒有展開鈕 | 6.3（`data-resting`，不輸出 `data-empty`） |
| 1.5 框名與 0、橫寫 | 6.3、6.4 |
| 1.6 三種桌面寬度 | 6.4、第 9 節驗證站證據 |
| 2.1 有任務的帶照 #334 | 6.3（有任務的帶不加 `data-band-empty`） |
| 2.2 逐條帶判斷 | 6.3（`bandIsEmpty` 每條帶一次） |
| 2.3 任務變動時換規則 | 第 8 節（純函式，下一次更新） |
| 2.4 卡片、圖例、展開鈕不變 | 6.3、第 2 節 |
| 3.1 整張圖沒任務 | 6.1（`empty`） |
| 3.2 只有一條帶沒任務 | 6.1（`bottom-empty`） |
| 3.3 登記 `scenarios` | 6.1 |

塊對得到驗收條件：6.1 到 6.4 每一塊都出現在上表。
