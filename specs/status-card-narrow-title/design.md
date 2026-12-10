# 設計文件 — status-card-narrow-title

來源任務：#628。需求：`requirements.md`（已核准）。

## 1. Overview

首頁五張狀態卡的下段，窄時標題被擠到 0 到幾十 px。這次改成：卡片自己的寬度不到門檻時，下段變兩行。第一行是等待時間與號碼，第二行是標題。頁碼藏起來。「減少動態效果」設定下，頁碼換成一個「›」按鈕。

只動 `StatusCard.tsx` 與 `styles.css` 與它們的測試。不動資料、不動輪播。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 依卡片自己的寬度換行 | 依畫面寬換行 |
| 窄時藏頁碼、標題第二行 | 改上段（標籤、數字、圖示） |
| 「減少動態效果」窄時留「›」 | 改輪播節奏、動畫、暫停規則 |
| 任何寬度不疊字、不橫向捲動 | 改寬的時候的排法 |

## 3. Boundary Commitments

只有一塊：**狀態卡窄版排法**。它合併得了：改的是既有元件，CI 不會因它變紅。

## 4. Architecture

純前端排版。判斷「窄」用 CSS container query，容器是 `.status-card` 自己。不用 JS 量寬度、不用 ResizeObserver。

**門檻：卡片寬 279px 以下算窄。** 依據是草圖 `ui/narrow.html` 拖出來的結果：等待時間（最寬「多狀態」）加號碼加頁碼固定寬約 200px，標題至少要留約 80px 才讀得出。門檻是一個數字，改它只動一處。

`.status-card` 已經在 `.map-stats-row` 的 container 裡，`@container (max-width: 319px)` 查的是外層容器。`.status-card` 自己成為容器之後，它的子孫查的是它；`.status-card` 本身的樣式仍然查外層。兩者不互相干擾。

## 5. File Structure Plan

| 檔案 | 動作 |
|---|---|
| `src/web/standing/StatusCard.tsx` | 改：「減少動態效果」且有兩筆以上時，多渲染一個「›」按鈕 |
| `src/web/styles.css` | 改：`.status-card` 加 `container-type: inline-size`；加窄版的 `@container` 規則 |
| `src/web/standing/standing.test.tsx` | 改：加「›」的測試 |
| `src/web/map/mapLayoutStyles.test.ts` | 改：加窄版規則的 CSS 檢查 |

## 6. Components & Interfaces

### 6.1 StatusCard 下段（Full Block）

DOM 是兩種設定共用的，窄與寬的差別只在 CSS：

| 元素 | 何時渲染 | 寬時 | 窄時 |
|---|---|---|---|
| `.status-pill` | 有那一筆 | 顯示 | 第一行 |
| `.status-no` | 有那一筆 | 顯示 | 第一行 |
| `.status-title` | `item.title !== null` | 同一行，剩下的寬度 | 獨占第二行，一行截斷 |
| `.status-pos`（`span` 或 `button`） | `total >= 2`（照舊） | 顯示 | `display: none` |
| `.status-next`（新，`button`，文字「›」，`aria-label="換下一筆"`） | `total >= 2` 且 `reduced` | `display: none` | 顯示 |

欄位來源（4.4）：

| 欄位 | 來源 |
|---|---|
| 等待時間 | `item.pill`，既有 |
| 號碼 | `item.number`，既有 |
| 標題 | `item.title`，既有 |
| 頁碼 | `index`、`total`，既有 |
| 「›」按鈕 | 不新增資料。onClick 用既有的 `next` |

所以沒有新資料欄位，也不新增介面。

邊界條件：

| 情況 | 行為 |
|---|---|
| 只有一筆 | 沒有頁碼、沒有「›」（照舊） |
| `item.title === null` | 沒有第二行。窄時下段只有一行，高度不加 |
| 非「減少動態效果」、窄 | 沒有頁碼、沒有「›」。輪播照舊自動換 |
| 「減少動態效果」、寬 | 頁碼按鈕照舊（#485），沒有「›」 |
| 「減少動態效果」、窄 | 「›」可見，頁碼按鈕藏起來。藏起來的是 `display: none`，鍵盤聚焦不到 |
| 號碼很大（如 #432000） | `.status-no` 是 `flex: none`，第一行放得下；標題在第二行，不再跟它搶 |

### 6.2 窄版 CSS（Summary Only）

窄時：`.status-lower` 的高度從固定 28px 改成最少 28px、可長高；`.status-item` 改成可換行，第一行等待時間與號碼，標題 `flex-basis: 100%` 排第二行；「›」靠第一行右側。標題維持一行截斷與滑過去的完整提示（`Tooltip`，照舊）。

`.status-lower` 的 `overflow: hidden` 保留，換筆的滑入動畫照舊。

## 7. Data Models

沒有。

## 8. System Flows

按「›」：`onClick` 呼叫既有的 `next`，index 加一（到底回到第一筆），與按寬時的頁碼按鈕同一條路。

**被叫的頻率與成本（4.6）：** 沒有新的輪播、計時器或請求。「›」只在使用者按的時候跑一次 `setState`。成本是零。CSS 規則由瀏覽器在版面變動時重算，不是我們的程式在跑。

## 9. Testing Strategy

| 測什麼 | 怎麼測 |
|---|---|
| 「減少動態效果」、兩筆以上：有 `button.status-next`，名稱「換下一筆」，文字「›」 | `standing.test.tsx` |
| 按 `.status-next` 換到下一筆 | 同上，看 `.status-title` 或 `.status-no` 變了 |
| 一般設定：沒有 `.status-next` | 同上 |
| 只有一筆：沒有 `.status-next` | 同上 |
| 寬時 `.status-next` 預設隱藏、窄版規則存在 | `mapLayoutStyles.test.ts` 讀 `styles.css`：`.status-card` 有 `container-type: inline-size`；`@container (max-width: 279px)` 內 `.status-pos` 為 `display: none`、`.status-title` 為 `flex-basis: 100%` |
| 窄時真的換行、不疊字、不橫向捲動 | 驗證站證據：在預覽拖到 280px 以下與 279px 以上各錄一次，一般與「減少動態效果」各一次。jsdom 不跑 container query，單元測試看不到 |

請求預算的測試不適用：這次沒有新增輪詢或請求（見第 8 節）。

## 10. Integration & Migration Notes

沒有資料遷移，沒有新依賴。回滾就是還原這個 commit。

## 11. Open Questions / Risks

| 風險 | 說明 |
|---|---|
| 門檻 279px 是草圖量的 | 實機字型不同時可能差幾 px。改門檻只動 `styles.css` 一處 |
| 窄且 `reduced` 時按鈕太小 | 「›」只佔一個字寬（廠主已定）。給 `.status-next` 最少約 24px 的點擊區，不改變它佔的視覺寬度以外的排版 |

沒有要廠主回答的事。

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1 窄時標題換第二行 | 6.1 `.status-title` 窄時；6.2 |
| R1.2 依卡片寬度 | 4 container query |
| R1.3 窄時藏頁碼 | 6.1 `.status-pos` 窄時 |
| R1.4 窄時仍顯示號碼與標題 | 6.1 `.status-no`、`.status-title` |
| R1.5 寬時維持現狀 | 6.1 寬時欄 |
| R2.1 「減少動態效果」窄時「›」 | 6.1 `.status-next` |
| R2.2 按了換下一筆 | 8 |
| R2.3 一般設定窄時沒有頁碼與「›」 | 6.1 邊界條件 |
| R2.4 名稱與鍵盤 | 6.1 `.status-next` 用 `button` 與 `aria-label` |
| R2.5 一筆時沒有 | 6.1 邊界條件 |
| R3.1 不疊字 | 6.2 |
| R3.2 不橫向捲動 | 6.2 `overflow: hidden`、標題 `min-width: 0` |
| R3.3 第二行截斷與提示 | 6.1 `.status-title`、既有 `Tooltip` |
