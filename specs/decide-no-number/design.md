# 設計文件 — decide-no-number

## 1. Overview

不帶編號的 `#/decide`，隊列不空時現在落到「找不到 #」。原因在 `DecidePage`：它只在 `raw === ""` 且隊列是空的時候處理空編號，隊列不空就走到找不到。

要改的是：路由那一層（`DecideRoute`）發現網址不帶編號、而且有任務在等，就用等最久的那一筆畫決定頁，並把網址換成 `#/decide/<編號>`，取代目前那一格歷史。

載入中不用改。`App` 已經在決定頁要的類別沒讀完時畫讀取畫面，不會走到 `DecideRoute`。這次只補測試把它釘成驗收條件。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 不帶編號、隊列不空：畫等最久那一筆，並換網址 | 不帶編號時畫隊列清單 |
| 載入中維持讀取畫面，補測試 | 改導覽列載入前的連結 |
| 帶了編號但找不到、不在等：行為不變 | 改 `#/m/answer/<編號>` |
| 不帶編號、隊列空：維持「現在沒有任務在等你決定」 | 新增畫面、新增動作 |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| 決定頁空編號帶到等最久那一筆 | `DecideRoute` 選出有效編號並換網址；`DecidePage` 與其他頁不動；補載入中與沒變行為的測試 |

只有一塊。改動小，拆開沒有各自能合併的單位。

## 4. Architecture

```mermaid
flowchart LR
  A[網址 hash] --> B[parseRoute]
  B --> C[App 讀取檢查]
  C --> D[DecideRoute]
  D --> E[oldestWaiting]
  D --> F[DecidePage]
  D --> G[取代歷史]
```

| 節點 | 說明 |
|---|---|
| parseRoute | 不改。不帶編號給 `number: null`、`raw: ""` |
| App 讀取檢查 | 不改。沒讀完不進 DecideRoute |
| DecideRoute | 新增判斷：`raw === ""` 且 `oldestWaiting` 不是 null |
| oldestWaiting | 既有，導覽列用的同一支，所以兩邊一定同一筆 |
| 取代歷史 | 用 `window.location.replace` 帶 hash，不新增一格，也不呼叫 `fetch` |

選 `oldestWaiting` 而不是 `decisionQueue()[0]`：後者先照等級排，導覽列用的是前者。要求「與導覽列同一筆」，所以用前者。

## 5. File Structure Plan

| 檔案 | 動作 |
|---|---|
| `src/web/App.tsx` | 改 `DecideRoute`：算有效編號、換網址 |
| `src/web/decide/decideRoute.test.tsx` | 加測試 |
| `src/web/App.test.tsx` | 加載入中不帶編號的測試 |

`DecidePage.tsx`、`route.ts`、`navModel.ts`、`NavBar.tsx` 不動。

## 6. Components & Interfaces

### DecideRoute（Full Block）

這一塊有邊界條件，寫清楚。

| 項目 | 規則 |
|---|---|
| 觸發條件 | `props.raw === ""` 且 `oldestWaiting(props.tasks) !== null`。`#/decide/` 與 `#/decide` 的 raw 都是空字串，所以行為一致 |
| 有效編號 | 觸發時是 `oldest.number`；否則是 `props.number` |
| 畫什麼 | 把有效編號傳給 `DecidePage` 與 `useSpec`、`relationOf`，第一次繪製就是那一筆，不先閃過「找不到」 |
| 換網址 | 觸發時，在 effect 裡執行 `window.location.replace("#/decide/<編號>")`。只換 hash，不重載頁面，不呼叫 `fetch` |
| `hashchange` | 換網址會讓 `App` 重新解析，這時 `raw` 不是空的，不會再觸發 |
| 不觸發 | `raw` 不是空的（`abc`、`99999`、不在等的編號）一律照舊；空編號而隊列空照舊寫「現在沒有任務在等你決定」 |

`DecidePage` 的介面不變：它仍收 `number`、`raw`。

畫面上每個欄位的來源（4.4）：這次沒有新欄位。畫的是既有決定頁，欄位來源不變。

### 載入中（Summary Only）

`App` 的 `neededKeys(route)` 對決定頁已列出要等的類別。沒讀完就畫 `LoadingScreen`，不進 `DecideRoute`。不改程式，補測試。

### 沒變的行為（Summary Only）

帶編號的路徑不碰 `DecideRoute` 的新判斷，行為由既有測試與新增的回歸測試守。

## 7. Data Models

沒有新型別，沒有新欄位。

## 8. System Flows

| 情境 | 流程 |
|---|---|
| 書籤開 `#/decide`，35 筆在等 | 讀完 → `DecideRoute` 選等最久那一筆 → 畫那一筆 → effect 換成 `#/decide/<編號>` |
| 讀取中點導覽列（連到 `#/decide`） | 讀取畫面 → 讀完 → 同上 |
| 按上一頁 | 歷史那一格已被取代，回到進來之前的頁，不會又被帶過去 |
| 隊列空 | 「現在沒有任務在等你決定」，網址不變 |

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| 元件（`decideRoute.test.tsx`） | 空編號、隊列不空：畫等最久那一筆，不出現「找不到」；`location.replace` 以 `#/decide/<編號>` 呼叫一次；`history.length` 不增加；沒有 `fetch` 呼叫 |
| 元件 | `#/decide/` 與 `#/decide` 同一結果 |
| 元件 | 隊列空：仍寫「現在沒有任務在等你決定」，不換網址 |
| 元件 | `#/decide/abc`、`#/decide/99999`：寫「找不到 #abc」「找不到 #99999」，不換網址 |
| 元件 | 編號對但不在等：寫「#N 現在不在等你決定」，不換網址 |
| App（`App.test.tsx`） | 決定頁要的類別沒讀完：畫讀取畫面，沒有「找不到」也沒有「現在沒有任務在等你決定」 |
| 驗證站 | 用初始資料開 `#/decide`，錄到網址變成 `#/decide/<編號>` 且畫面是那一筆 |

「等最久」與導覽列同一筆：測試用同一份任務，比對導覽列「等你決定」的 href 與換過去的網址。

## 10. Integration & Migration Notes

只有前端改動，沒有資料、沒有設定、沒有部署順序。不改 `.factory/contract.json`，也不新增預覽情境。

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| 風險：effect 之前的第一次繪製 | 已用有效編號直接畫，不會閃過「找不到」 |
| 風險：`location.replace` 在測試環境 | jsdom 對 hash 的 replace 會觸發 `hashchange`；測試要確認不重複換 |
| 待廠主答 | 無 |

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| Requirement 1 第 1 條 | 6. DecideRoute（有效編號用 `oldestWaiting`） |
| Requirement 1 第 2 條 | 6. DecideRoute（換網址） |
| Requirement 1 第 3 條 | 6. DecideRoute（`location.replace`） |
| Requirement 1 第 4 條 | 6. DecideRoute（第一次繪製就是那一筆） |
| Requirement 1 第 5 條 | 6. DecideRoute（只換 hash，不呼叫 `fetch`） |
| Requirement 2 第 1、2 條 | 6. 載入中（`App` 既有的讀取檢查，補測試） |
| Requirement 2 第 3 條 | 6. DecideRoute |
| Requirement 2 第 4 條 | 6. DecideRoute（不觸發時走既有的空隊列畫面） |
| Requirement 3 第 1、2 條 | 6. 沒變的行為 |
| Requirement 3 第 3 條 | 6. DecideRoute（觸發條件看 `raw === ""`） |
