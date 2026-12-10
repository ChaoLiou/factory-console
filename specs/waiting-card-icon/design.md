# 設計文件 — waiting-card-icon

## 1. Overview

產線圖的任務卡，左上角的狀態圖示現在只看 `place.state`，排隊的一律是時鐘。這次讓它多看一眼分類（`view`）：在等的換成沙漏，關聯未知的換成斷開的連結。「在等 #N」那一行前面的沙漏拿掉。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 在等的卡片左上角是沙漏 | 改「關聯未知」那一行的字（#686） |
| 「在等 #N」前面沒有圖示 | 改 `MapCard.tsx` 的其他部分（#680） |
| 關聯未知的左上角是斷開的連結 | 換「關係還沒讀」的圖示（維持時鐘） |
| 讀螢幕的人照樣讀得到「在等」與「關聯未知」 | 進行中、待決定卡片的圖示 |

## 3. Boundary Commitments

只有一塊，改動集中在三個檔案，沒有可再切開獨立合併的單位。

| Boundary | 內容 |
|---|---|
| 卡片圖示 | 圖示庫入口加一個名字；`StateIcon` 多一種；`MapCard` 依分類挑圖示、拿掉「在等」前的圖示 |

## 4. Architecture

圖示一律走 `src/web/icons/index.ts`。`StateIcon` 已經有「不是 TaskState 的狀態」的先例：`holding`（在等）。「關聯未知」照同一個做法再加一種 `unlinked`。`MapCard` 本來就拿得到 `view`，只是左上角沒用它。

`StationDrawer` 的卡已經在在等時用 `holding`，所以抽屜裡的卡不用改，這次是讓產線圖上的卡跟它一致。

## 5. File Structure Plan

| 檔案 | 改什麼 |
|---|---|
| `src/web/icons/index.ts` | 匯入 `IconLinkOff`，新增 `StateUnlinked = IconLinkOff` |
| `src/web/state/StateIcon.tsx` | `StateKind` 加 `"unlinked"`；`LOOK` 加一列，文字「關聯未知」 |
| `src/web/styles.css` | `.state-icon.unlinked .state-glyph` 的底色，亮暗兩套 |
| `src/web/map/MapCard.tsx` | 左上角依 `view` 挑 `holding`／`unlinked`／`place.state`；`Waiting` 拿掉前面的 `StateIcon`；在等的 `aria-label` 帶「在等」 |
| `src/web/map/MapCard.test.tsx`、`src/web/state/state.test.tsx` | 對應的測試 |

不改 `.factory/contract.json`：預覽造得出這兩種卡的方法已經登記，見第 9 節。

## 6. Components & Interfaces

### 6.1 StateIcon（Summary Only）

加一種 `unlinked`，樣子與 `holding` 同一套：圓形底色加圖示，`compact` 時不畫字，文字放 `aria-label` 與 `title`。底色挑一個與灰（待派工）、紫（在等）、橘（待決定）都分得出來的顏色，亮暗各一個。

### 6.2 MapCard（Full Block）

碰到「左上角挑哪個圖示」的判斷，有兩個容易錯的邊界，所以寫清楚。

左上角的狀態只在下表挑，`place === null` 照舊不畫：

| 條件 | 左上角 |
|---|---|
| `place.state === "queued"` 且 `view.kind === "waiting"` | `holding`（沙漏） |
| `place.state === "queued"` 且 `view.kind === "unknown"` | `unlinked`（斷開的連結） |
| `place.state === "queued"` 且 `view.kind === "pending"`、`free`，或沒給 `view` | `queued`（時鐘） |
| `place.state` 是 `running`、`waiting` | 照舊 |

`StationDrawer` 現在用同一個判斷（`queued` 且在等才換），所以抽出一個共用的小函式放在 `src/web/map/` 底下，兩邊都用它。`StationDrawer` 取用後，在關聯未知時也會換成斷開的連結，這是同一個意思，不是範圍外的改動；Requirement 3 沒有禁止它。

`aria-label` 現在是 `#N 標題，等級`。在等與關聯未知的卡片，圖示換掉之後 `aria-label` 是唯一的讀法，所以：

| 卡片 | `aria-label` 結尾 |
|---|---|
| 在等 | `，在等` |
| 關聯未知 | `，關聯未知` |
| 其他 | 不變 |

畫面上每個欄位從哪來：

| 欄位 | 來源 |
|---|---|
| 左上角圖示 | `Task.place.state`（既有）與 `view`（`BlockView`，既有，`classifyQueued` 產生） |
| 「在等 #N」 | `view.blockers`（既有） |
| 讀螢幕的字 | 同上，不新增欄位 |

沒有新欄位，沒有新介面。

「在等」那一行：`Waiting` 去掉 `<StateIcon state="holding" compact />`，文字照舊。

## 7. Data Models

不改。

## 8. System Flows

沒有新的請求、輪詢或計時器。分類（`view`）原本就在每次畫面更新時算好，這次只是多讀它一次，沒有多讀檔、沒有多打請求。所以第 9 節不排請求預算測試。

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 |
|---|---|
| 在等：左上角是沙漏、「在等」那行沒有 svg、`aria-label` 帶「在等」（R1.1–R1.3） | `MapCard.test.tsx` 畫一張在等的卡，數 `svg` 與 class |
| 不在等：沒有沙漏（R1.4） | 同一檔，畫待派工與關聯未知的卡 |
| 關聯未知：不是時鐘、是斷開的連結、`aria-label` 帶「關聯未知」（R2.1、R2.2、R2.4） | 同一檔 |
| 關聯未知的圖示形狀與問號圈、時鐘、沙漏都不同（R2.3） | `state.test.tsx` 照現有「形狀各不相同」那條擴充 |
| 一般待派工、關係還沒讀是時鐘；進行中、待決定不變；第一行順序不變（R3.1–R3.3） | `MapCard.test.tsx` |
| 沒有直接匯入圖示庫（R3.4） | 既有的檢查；`StateIcon.tsx` 沒有 `<svg`、`<path` 那條照舊 |
| 預覽錄得到（R4） | 見下 |

**預覽（R4）：** seed 的初始資料裡已經有在等、一般待派工的卡，不加參數就錄得到。關聯未知的卡用 `preview.scenarios` 已登記的「一筆任務的關係讀不到」與「整份關係沒有憑證」。所以不新增登記，`contract.json` 不動。實作站動手前要先確認這兩個方法打開後，產線圖上確實出現關聯未知的卡；若出現的只是詳細頁，列進第 11 節。

## 10. Integration & Migration Notes

一塊、一個 PR，沒有順序。與 #680、#686 都碰 `MapCard.tsx`：#686 改 `unknownNote` 那一行的字，#680 的內容見它自己的規格。誰先合併，後面的人重基準，衝突只會在同一區的幾行。

## 11. Open Questions / Risks

| 風險 | 說明 |
|---|---|
| `IconLinkOff` 是否在目前鎖的 `@tabler/icons-react` 版本裡 | 這個環境沒裝依賴，沒有驗過。實作站先查；沒有的話改用 `IconUnlink` 或其他斷開類的圖示，只動圖示庫入口一行 |
| 關聯未知的卡在產線圖上要靠哪個方法才出現 | 見第 9 節，實作站先確認 |
| 底色對比 | 新底色要在亮暗兩種模式下與白字（暗色是深字）夠對比，實作站目視確認，驗證站的證據會錄到 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1、R1.4 | 6.2 左上角判斷表 |
| R1.2 | 6.2 「在等」那一行 |
| R1.3 | 6.2 `aria-label` 表 |
| R2.1、R2.2 | 6.2 左上角判斷表；6.1 StateIcon |
| R2.3 | 6.1 StateIcon（形狀與底色） |
| R2.4 | 6.2 `aria-label` 表 |
| R3.1 | 6.2 左上角判斷表 |
| R3.2 | 6.2 左上角判斷表（`running`、`waiting` 照舊） |
| R3.3 | 6.2（只換圖示，不改 `mc-head` 結構） |
| R3.4 | 第 5 節：只改圖示庫入口，元件從那裡取 |
| R4.1、R4.2 | 第 9 節預覽 |
