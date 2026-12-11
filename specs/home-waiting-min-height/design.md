# 設計文件 — home-waiting-min-height

## 1. Overview

視窗寬於等於 1100 時，首頁的產線圖與待決定兩個外框，下緣都停在視窗底部；內容比視窗高就一起往下長。待決定加一個外框，樣式同產線圖。窄於 1100 的高度不動。

現在的做法：`.standing-grid` 的高度只來自產線圖，右欄 `.waiting-col` 不貢獻高度，裡面一層 `.waiting-scroll` 用絕對定位鋪滿並自己捲。所以內容少時，整個格子停在內容的高度，下面空了一塊。

改法只動版面與樣式：讓首頁的內容區成為一條直向的 flex，格子吃掉剩下的高度；右欄在寬視窗不再絕對定位，改成跟著內容長。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 寬視窗兩個外框下緣到視窗底部，齊 | 窄於 1100 的高度（Requirement 3，照現在） |
| 待決定外框同產線圖的邊框與圓角 | 待決定區內的分段與內容（#882） |
| 內容多時兩個外框一起往下長，右欄不內捲 | 手機版首頁（`mobile.css`、`MobileHome`） |
| 圖例與「已完成 N 筆」貼外框底部 | 五張狀態卡與頂端的高度 |
| 待決定 0 筆時外框裡寫「沒有」 | 圖例與「已完成」的內容 |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| 首頁兩個外框到視窗底部 | `Shell.tsx` 首頁加 class、`Home.tsx` 根加 class、`styles.css` 的寬視窗規則與外框、`WaitingList.tsx` 的空狀態那一行、對應的測試 |

一塊就是一筆子任務。外框、高度鏈、空狀態改的是同一組樣式與同一個畫面，拆開每一塊單獨合併都看不出效果，也互相等。

## 4. Architecture

不新增元件、不新增資料來源，`WaitingList`、`PipelineMap` 的 props 不變。

高度怎麼傳到格子：

| 層 | 現在 | 改成 |
|---|---|---|
| `.shell` | 直向 flex，`min-height: 100vh` | 不動 |
| `.shell-main` | `flex: 1`，不是 flex 容器 | 首頁才多一個 `is-home`，把它變成直向 flex |
| 首頁根（`Stack`） | 直向 flex，高度照內容 | 加 `home-page`，`flex: 1` 吃掉剩下的高度 |
| `.standing-grid` | 高度照內容 | 寬視窗 `flex: 1 0 auto`：吃掉剩下的，內容更高就往下長 |
| `.pipeline-map` 與 `.map-frame` | 照內容 | 寬視窗直向 flex，`map-frame` 撐滿格子；`map-foot` 用 `margin-top: auto` 貼底 |
| `.waiting-col` | 不貢獻高度，絕對定位的 `.waiting-scroll` 自己捲 | 加外框；寬視窗 `.waiting-scroll` 改 `position: static`、不捲，高度由內容貢獻 |

為什麼 `is-home` 不是改全部頁面：`.shell-main` 是每一頁共用的，改成 flex 會動到決定頁、規格頁、用量頁的版面。只在首頁加。

窄於 1100：新規則都放進 `@media (min-width: 1100px)`，窄視窗那一段（`order: -1`、`max-height: 50vh`、`.waiting-scroll` 靜態並自己捲）一個字不動。外框的邊框與圓角放在基本規則，兩種寬度都有（Requirement 1 第 3 條）。

「視窗底部」留不留白：不改 `.shell-main` 的 `padding: 1rem`，所以外框下緣離視窗底部是現有的下緣留白（Requirement 1 第 1 條）。

## 5. File Structure Plan

| 檔案 | 改什麼 |
|---|---|
| `src/web/Shell.tsx` | 路由是首頁時，`<main>` 的 class 加 `is-home` |
| `src/web/Home.tsx` | 根 `Stack` 加 `className="home-page"` |
| `src/web/standing/WaitingList.tsx` | 清單為空時渲染 `<p className="waiting-empty">沒有</p>` |
| `src/web/styles.css` | `.waiting-col` 加邊框與圓角；`@media (min-width: 1100px)` 加首頁高度鏈、`.waiting-scroll` 靜態、`.map-foot` 貼底 |
| `src/web/standing/standing.test.tsx` | 改 202 行與 231 行那兩條的斷言，新增外框與高度鏈的樣式斷言 |

不動 `.factory/contract.json`：沒有新增預覽造情境的方法。0 筆用既有的「沒有任務在等」初始資料，多筆用既有種子資料。

## 6. Components & Interfaces

### 6.1 首頁高度鏈（Summary Only）

介面不變。`Shell` 只多一個 class，`Home` 只多一個 class。樣式規則見第 4 節的表。不碰資料、授權，也沒有多種做法，所以 Summary Only。

### 6.2 待決定外框（Summary Only）

| 規則 | 做法 |
|---|---|
| 邊框與圓角 | `.waiting-col` 的邊框與圓角取自 `.map-frame` 的同一組值：`1px solid var(--map-idle-border)`、`border-radius: 10px`，不新增顏色變數 |
| 內距 | 沿用 `.waiting-scroll` 的 `padding: 8px` |
| 寬視窗高度 | `.waiting-scroll` 改 `position: static`、`overflow: visible`，外框高度由卡片撐起；格子的 stretch 讓它與產線圖等高 |
| 窄視窗 | 現有規則不動，邊框跟著 `.waiting-col` 在 |

### 6.3 產線圖外框（Summary Only）

寬視窗：`.pipeline-map` 變直向 flex，`.map-frame` `flex: 1` 並直向 flex，`.map-foot` 的 `margin-top: auto` 把圖例與「已完成 N 筆」推到外框底部，多出來的空白落在最後一條帶子與 `map-foot` 之間。窄視窗不套。

### 6.4 WaitingList 空狀態（Full Block）

這一塊有一個測試要反轉，所以寫清楚。

| | |
|---|---|
| 介面 | 不變：`tasks`、`now`、`relations` |
| 清單為空 | 標題「待決定」與副標「0 筆」之後，渲染一個 `<p className="waiting-empty">沒有</p>` |
| 清單不為空 | 不渲染 `.waiting-empty` |
| 文字來源 | 寫死的字，不來自資料 |
| 不要寫的 | 舊句「沒有任務在等你」 |

畫面欄位從哪裡來：

| 欄位 | 來源 |
|---|---|
| 「沒有」 | 寫死的文字 |
| 標題「待決定」、副標「N 筆」 | 沿用 `Heading` 與 `waitingTasks(tasks).length`，不變 |
| 卡片的各欄 | 沿用 `WaitingList` 現有的 `Task` 欄位，不變 |

邊界條件：0 筆時外框高度仍是 Requirement 1 的高度，不因為沒有卡片縮起來。

## 7. Data Models

無變動。

## 8. System Flows

無新的請求、輪詢或計時器。全部是 CSS 版面，由瀏覽器排版時一次算完。多久被叫一次：只在視窗大小改變或內容改變時重排；一次做多少事：一次版面計算，不讀檔、不打請求。沒有新增每秒或每次請求都跑的東西，所以不排請求預算的測試。

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 |
|---|---|
| 0 筆寫「沒有」，不寫舊句 | `standing.test.tsx`：改 202 行那條，掛 `tasks={[]}`，有 `.waiting-empty` 且文字是「沒有」，不含「沒有任務在等你」 |
| 有任務時沒有 `.waiting-empty` | 既有 218 行那條保留 |
| 外框在，兩種情況都渲染 `.waiting-col` | 既有 223 行保留 |
| 外框樣式 | 改 231 行那條：`.waiting-col` 規則含 `border` 與 `border-radius`，且仍有 `min-width: 0`、窄視窗的 `max-height: 50vh` 與 `order: -1` |
| 高度鏈 | 新增：`styles.css` 在 `min-width: 1100px` 的區塊裡有 `.standing-grid` 的 `flex`、`.waiting-scroll` 的 `position: static`、`.map-foot` 的 `margin-top: auto`；窄視窗區塊沒有這幾條 |
| 首頁才有 `is-home` | 新增：掛首頁路由的 `Shell`，`main` 有 `is-home`；掛別的路由沒有 |
| 真實高度 | 要真瀏覽器，列為驗證站證據：預覽首頁，1920×1080 錄 0 筆、少筆、多筆，兩個外框下緣齊且貼視窗底部；縮到小於 1100 錄一張，高度同現在 |

## 10. Integration & Migration Notes

與 #882 碰同一個檔案 `WaitingList.tsx`：它把清單分成三段，這一筆只加空狀態那一行。誰後合併誰處理；高度規則只看外框，不看裡面幾段，兩筆沒有硬依賴。

沒有資料遷移，沒有上線順序。

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| 反轉舊決定 | 現在的測試（202 行）明寫「不畫無」，這一筆照已核准的 Requirement 2 第 3 條改成寫「沒有」。同一塊改掉，否則 CI 紅 |
| 內容很多時頁面變長 | 照建議表的決定，猜錯了改 Requirement 2，退回固定高度加外框內捲 |
| `is-home` 只在首頁 | 其他頁的 `.shell-main` 不變。要是之後有別頁想要同樣的行為，那是另一筆 |
| 圖例貼底後 | 帶子與圖例之間可能出現一大塊空白，是 Requirement 1 第 4 條的取捨 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| Requirement 1 第 1 條 | 6.1 首頁高度鏈 |
| Requirement 1 第 2 條 | 6.2 待決定外框（邊框與圓角） |
| Requirement 1 第 3 條 | 6.2 待決定外框（窄視窗）、第 4 節 |
| Requirement 1 第 4 條 | 6.3 產線圖外框 |
| Requirement 1 第 5 條 | 6.1 首頁高度鏈（格子 stretch）、6.2（寬視窗高度） |
| Requirement 2 第 1 條 | 6.2 待決定外框（寬視窗高度） |
| Requirement 2 第 2 條 | 6.1 首頁高度鏈、6.3 產線圖外框 |
| Requirement 2 第 3 條 | 6.4 WaitingList 空狀態 |
| Requirement 3 第 1、2 條 | 第 4 節（窄視窗現有規則不動）、6.2 |
| Requirement 3 第 3 條 | 第 4 節（新規則只在 `min-width: 1100px`）、6.3 |

每一塊都對得到驗收條件，每條驗收條件都對得到塊。
