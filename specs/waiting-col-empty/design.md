# 設計文件 — waiting-col-empty

## 1. Overview

首頁右欄沒有任務時，把「沒有任務在等你」改成「無」，並且給右欄一圈框線。框的高度沿用現有版面：格子本來就跟左邊的產線圖等高，框畫在格子上，就和圖底部對齊。

只動兩個檔案：`src/web/standing/WaitingList.tsx` 的那一行字，`src/web/styles.css` 的右欄樣式。外加對應的測試。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 沒有任務時寫「無」 | 右欄標題與副標題（#357 的事） |
| 右欄外圍加框線，有任務、沒有任務都在 | 手機版 `MobileHome` |
| 框與左邊的圖同高，底部對齊 | 決定頁的空頁（#355 第 6 塊已處理） |
| 窄螢幕版（小於 1100px）也有框線 | 改變窄螢幕的 50vh 上限 |
| 卡片多時在框裡捲，長字在框內折行 | 卡片本身的樣式 |

## 3. Boundary Commitments

只有一塊：

| Boundary | 內容 |
|---|---|
| 右欄空狀態與框線 | 「無」那一行字、右欄的框線與內距、對應的測試 |

一塊就是一筆子任務。字與框線改的是同一個元件的同一組樣式，拆開反而互相等。

## 4. Architecture

不新增元件、不新增資料來源。右欄仍是 `WaitingList`，仍只收 `tasks`、`now`、`relations`。

右欄現在的做法：外層 `.waiting-col` 不貢獻高度，裡面一層 `.waiting-scroll` 用絕對定位鋪滿外層並自己捲。所以外層高度完全來自格子，格子由 `.standing-grid` 的 `align-items: stretch` 拉成與左邊的圖同高。這個做法不動，只在外層加框、在裡層加內距。

框畫在外層（區塊），不畫在卡片，也不只在空狀態時畫。

## 5. File Structure Plan

| 檔案 | 改什麼 |
|---|---|
| `src/web/standing/WaitingList.tsx` | 空狀態那一行字改成「無」 |
| `src/web/styles.css` | `.waiting-col` 加框線與圓角；`.waiting-scroll` 加內距；窄螢幕那一段保留現有規則 |
| `src/web/standing/standing.test.tsx` | 空狀態的斷言改成「無」；新增框線的樣式斷言 |

不動 `contract.json`：這次沒有新增預覽造情境的方法。空狀態用既有的「沒有任務」初始資料就看得到；有任務的情況用既有的種子資料。

## 6. Components & Interfaces

### 6.1 WaitingList（Summary Only）

介面不變。空陣列時，欄裡渲染一個 `<p className="waiting-empty">無</p>`，不再渲染舊的那句。有任務時不渲染這一行。

畫面欄位從哪裡來：

| 欄位 | 來源 |
|---|---|
| 「無」 | 寫死的文字，不來自資料 |
| 其餘欄位（標題、副標題、卡片） | 不變，沿用 `WaitingList` 現有的 `tasks`／`now`／`relations` |

### 6.2 右欄樣式（Summary Only）

| 規則 | 做法 |
|---|---|
| 外圍框線 | `.waiting-col` 用既有的 `--map-waiting-border` 畫 2px 框線與圓角，跟「主要統計格」同一套顏色，不新增顏色變數 |
| 內距 | 絕對定位的子層是相對外層的內緣鋪開，外層的 padding 管不到它，所以內距加在 `.waiting-scroll` |
| 同高 | 不動：格子等高，外層撐滿格子 |
| 框內捲動 | 不動：`.waiting-scroll` 自己捲，框不變長 |
| 長字折行 | 不動：`.waiting-card` 已有 `overflow-wrap: anywhere`，外層 `min-width: 0` 也在 |
| 窄螢幕 | 框線跟著 `.waiting-col` 一起在；現有的 `order: -1`、`max-height: 50vh` 不動 |

深度理由：沒有資料、授權、金流，也沒有多種做法，所以都是 Summary Only。

## 7. Data Models

無變動。

## 8. System Flows

無新的請求。畫面只依 `tasks` 篩出的待決定清單是否為空，選擇寫「無」或列卡片。

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 |
|---|---|
| 空的時候寫「無」，不寫舊句 | `standing.test.tsx`：掛 `tasks={[]}`，文字含「無」、不含「沒有任務在等你」 |
| 有任務時不寫「無」 | 同檔：掛 `sample`，沒有 `.waiting-empty` |
| 框線在 | 同檔：讀 `styles.css`，`.waiting-col` 規則含 `border` |
| 兩種情況框都在 | 框線在樣式層而不在元件層，兩種情況共用同一個 `.waiting-col`；測試斷言兩種情況都渲染 `.waiting-col` |
| 同高、框內捲、折行、窄螢幕 | 既有斷言保留；真實高度要真瀏覽器，列為驗證站證據：預覽首頁，錄「0 筆」「多筆」兩種，右欄底部與圖底部對齊 |

## 10. Integration & Migration Notes

與 #357（ui-wording 第 2 塊）碰同一個檔案 `WaitingList.tsx`。這次只改「無」那一行，標題行不動，衝突範圍很小。誰後合併誰處理。

沒有資料遷移，沒有上線順序。

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| 「高度到底」的解讀 | requirements 已核准，採「與左邊的圖同高」。頁面比視窗短時框不拉到視窗底部 |
| 與 #357 的衝突 | 見第 10 節 |
| 舊測試 | `standing.test.tsx` 第 186 行的斷言寫舊句，必須同一塊改掉，否則 CI 紅 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| Requirement 1 第 1、2、3 條 | 6.1 WaitingList |
| Requirement 2 第 1 條 | 6.2 右欄樣式（外圍框線） |
| Requirement 2 第 2 條 | 6.2 右欄樣式（同高，沿用格子等高） |
| Requirement 2 第 3 條 | 6.2 右欄樣式（框內捲動） |
| Requirement 2 第 4 條 | 6.2 右欄樣式（長字折行） |
| Requirement 2 第 5 條 | 6.2 右欄樣式（窄螢幕） |

每一塊都對得到驗收條件，每條驗收條件都對得到塊。
