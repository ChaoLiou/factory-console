# 設計文件 — station-drawer

來源任務：#642。需求見 `requirements.md`（已核准）。畫面見 `ui/drawer.html`。

## 1. Overview

把首頁圖下面的 `StationList`，改成固定在視窗右側、浮在內容上面的懸浮視窗 `StationDrawer`。視窗裡每一筆任務改成與待決定列表同一套的卡片（第一行編號、等級、等多久，第二行完整標題，整張可點）。拿掉「點一筆打開整頁」。純前端改動，不動 server、不動型別、不新增請求。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 點一站（含已關掉），視窗從右邊滑出 | 手機版（#632 的事） |
| 視窗開著點別站換內容；再點同一站、關閉鈕、Esc 收起 | 讓頁面往左讓開 |
| 卡片樣式重做；拿掉提示字 | 視窗裡新增按鈕或篩選 |
| 更新「各站的框」說明文字 | 改排序、改哪些任務算在這一站 |
| | 改待決定列表 |

## 3. Boundary Commitments

| Boundary | 內容 | 能獨立合併 |
|---|---|---|
| 懸浮視窗 | `StationDrawer` 元件、卡片、樣式、`Home` 接線、跟著改的既有測試、新測試 | 是。做完 `npm test`、`npm run build` 都綠 |
| 說明文字 | 「各站的框」那一區的說明，改成現在的樣子 | 是。只動文字與它的測試 |

兩塊互不依賴，但「說明文字」排在「懸浮視窗」之後，免得說明先講了還沒有的畫面。

## 4. Architecture

```mermaid
flowchart LR
  Map[PipelineMap] -- onPick 站名 --> Home
  Home -- 站名 與 tasks --> Drawer[StationDrawer]
  Drawer --> Card[StationCard]
  Home -- 已在記憶體的 tasks --> Drawer
```

| 節點 | 說明 |
|---|---|
| Home | 持有「現在開的是哪一站」這一格狀態，跟現在一樣。`onPick` 同一站就收起，不同站就換 |
| StationDrawer | 渲染視窗外殼：標題、關閉鈕、可捲動的清單。位置用 `position: fixed` |
| StationCard | 一筆任務一張卡 |

沒有新資料來源。任務清單是 `Home` 已經收到的 `tasks`，用現有的 `tasksInBox(tasks, name)` 過濾與排序。

## 5. File Structure Plan

| 檔案 | 動作 |
|---|---|
| `src/web/map/StationList.tsx` | 改。`StationList` 換成 `StationDrawer`，`TaskLink` 與卡片的對應見第 6 節。檔名可改為 `StationDrawer.tsx`，改名時 `severity.test.tsx` 的 import 跟著改 |
| `src/web/Home.tsx` | 改。接線、Esc、焦點還給剛才點的那一站 |
| `src/web/styles.css` | 改。拿掉 `.station-list-grid` 與 `.station-list .task-link` 的規則，加視窗與卡片規則。尺寸與配色用既有變數 |
| `src/web/map/PipelineMap.tsx` | 只在需要把焦點還給站時小改（見第 6 節）；不改它的對外介面以外的東西 |
| `src/web/poll/App.poll.test.tsx` | 改。它現在驗「輪詢後 `.station-list` 還是同一個節點」，改成驗視窗節點 |
| `src/web/severity/severity.test.tsx` | 改。import 跟著新名字 |
| `CONTEXT.md` | 改「各站的框」那一區，見「說明文字」塊 |
| `src/server/glossary/blockHelp.test.ts` | 只在說明區塊名變了才改；預期不改 |

沒有 `contract.json` 的改動：不需要新的預覽情境（Requirement 6 第 3 條）。

## 6. Components & Interfaces

### StationDrawer — Full Block

碰到焦點與鍵盤，多個行為互相牽動，所以寫完整。

| 項 | 內容 |
|---|---|
| props | `name: MapBox`、`tasks: Task[]`（已排序）、`now: string`、`onClose: () => void` |
| 外殼 | `<aside role="region" aria-label="這一站" className="station-drawer">`（Requirement 4 第 1 條）。沒開的時候不渲染，Home 決定 |
| 位置 | `position: fixed; right: 0; top: var(--top-bar-h, 56px); bottom: 0`，z-index 低於頂端那一條的下拉與彈出層、高於頁面內容（比照 `styles.css` 既有的 `top: calc(var(--top-bar-h, 56px) + 8px)` 浮層做法）。不放遮罩 |
| 寬度 | `width: min(420px, 100vw)`（Requirement 1 第 9 條） |
| 捲動 | 外殼 `display: flex; flex-direction: column`，清單區 `overflow-y: auto; min-height: 0`（第 8 條）。頁面不加 `overflow: hidden` |
| 動畫 | 用 CSS transition 從 `translateX(100%)` 到 `0`；`@media (prefers-reduced-motion: reduce)` 內 `transition: none`（第 13 條）。因為沒開時不渲染，滑入靠掛上之後下一個影格再加 `.open` class；減少動態時直接就是 `.open` |
| 標題 | 站名＋「N 筆」。**只寫筆數**，不寫別的字（Requirement 3）。用既有 `Heading`，`sub` 只放 `${tasks.length} 筆`，`help` 仍是「各站的框」 |
| 關閉鈕 | `<button type="button">關閉</button>`，呼叫 `onClose`。它不改任何任務，不違反不變量 |
| 空 | `tasks.length === 0` 寫「這一站現在沒有任務」（第 10 條） |
| 順序 | 照傳進來的陣列。Home 用 `tasksInBox` 的結果，那已經是框內順序（第 12 條） |
| Esc | `keydown` 監聽放在 Home 的 `useEffect`，只在視窗開著時掛上，收起時卸掉。Esc 收起後把焦點還給剛才點的那一站（Requirement 4 第 3 條） |
| 長標題 | 卡片 `overflow-wrap: anywhere`，視窗 `min-width: 0`（Requirement 2 第 2 條） |

換站（第 1 條第 4 款）：Home 的狀態從站 A 改成站 B，`StationDrawer` 同一個實例收到新的 `name` 與 `tasks`，清單捲動位置回到頂端（用 `key={name}` 讓清單區重掛）。

### StationCard — Summary Only

取代 `TaskLink`。整張是一個 `<a href="#/task/<編號>">`（第 3 條），沒有按鈕。結構與待決定卡片同一套 class 命名風格，但**不複製待決定卡片的元件**：待決定卡片多了站名、說明、關聯與「決定」連結，這裡都不要。

| 畫面上的欄位 | 從哪來 |
|---|---|
| 編號 `#N` | `Task.number`，沿用既有 `task-no` 樣式（Code & Metadata） |
| 等級 | `Task.severity`，用既有 `SeverityBadge`；沒分級它本來就寫「還沒分級」（Requirement 2 第 4 條） |
| 等多久 | `Task.place.since` 與 props `now`，用既有 `AgeBadge`（不知道時它自己寫「不知道等多久」，第 7 條）。**只在 `place?.state === "waiting"` 時畫**（第 5 條） |
| 已關掉 | `Task.place === null` 時寫「已關掉」，不畫 `AgeBadge`（第 6 條） |
| 標題 | `Task.title`，一律當文字節點，不當 HTML |

所有欄位都已經在 `Task` 上，不需要新增型別欄位或介面。

狀態圖示 `StateIcon` 在現在的連結上有，卡片不再畫：廠主要的是「編號、等級、等多久」三樣。等級靠顏色加文字，不靠圖示。

## 7. Data Models

沒有新增或改動。用 `src/shared/model.ts` 的 `Task`、`MapBox`。

## 8. System Flows

```mermaid
flowchart TD
  A[廠主點一站] --> B{現在開著的是同一站}
  B -- 是 --> C[收起]
  B -- 否 --> D[開著或換成這一站]
  E[Esc 或 關閉鈕] --> C
  C --> F[Esc 時焦點回到那一站]
```

**被叫的頻率與成本（第 4.6 節）：**

| 項 | 多久一次 | 一次做多少 |
|---|---|---|
| 新請求 | 0 | 0。沒有新的 fetch |
| 重算清單 | 跟著首頁既有輪詢，每次 `tasks` 變時一次 | 在記憶體裡對 `tasks` 過濾一框並排序 |
| `keydown` 監聽 | 只在視窗開著時掛，按鍵時一次 | 比對是不是 Esc |

沒有計時器。「等多久」由 `AgeBadge` 照現有方式算，不新增每秒更新的東西。

## 9. Testing Strategy

測試放在被測檔旁邊。比對初始資料時從 `seed/` 讀，不寫死筆數。

| 測什麼 | 怎麼測 |
|---|---|
| 點站出現視窗，再點同一站收起，點別站換內容 | 渲染 `Home`，點產線圖的站（Requirement 1 第 1、4、5 條） |
| 頁面最底下不再有清單 | 視窗以外沒有 `.station-list` |
| Esc 與關閉鈕收起；Esc 後焦點在剛才那一站 | 鍵盤事件加 `document.activeElement` |
| 空站寫「這一站現在沒有任務」；標題只有筆數、沒有「點一筆打開整頁」 | 文字斷言 |
| 卡片：已關掉寫「已關掉」且沒有等多久；待決定有等多久；沒分級寫「還沒分級」；長標題在 DOM 裡完整（不被程式截斷） | 從 `seed/issues.json` 挑每一種情況的任務 |
| 沒有按鈕會改任務：視窗裡只有關閉鈕一個 `button` | 查詢 |
| 樣式：`position: fixed`、有 `prefers-reduced-motion` 規則、沒有遮罩 | 比照 `mapLayoutStyles.test.ts` 讀 CSS 字串斷言 |
| **請求預算** | 渲染 `Home` 並開關視窗與換站十次，數 `fetch` 與讀檔次數，新增量為 0（上限寫死為 0） |
| 既有保證 | `npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify`（Requirement 5） |

「說明文字」塊多測一條：`blockHelp.test.ts` 通過，且「各站的框」說明不再寫「狀態圖示」或「點一筆打開整頁」。

## 10. Integration & Migration Notes

- 沒有資料遷移、沒有 API 改動，合併就是上線。
- 回滾就是還原這一筆 PR。
- 順序：先「懸浮視窗」，後「說明文字」。

## 11. Open Questions / Risks

| 項 | 說明 |
|---|---|
| 說明文字放在哪 | Requirement 範圍寫「更新 `SPEC.md`『各站的框』區塊」，但實際上那一區在 `CONTEXT.md` 的「這個產品」那一節，`SPEC.md` 裡沒有。設計照實際位置，改 `CONTEXT.md` 那一區。**不動 `SPEC.md` 的不變量** |
| 視窗遮住圖的右半邊 | 已定：不讓開，要點被蓋住的站先關視窗（廠主「照建議」）。寬度上限 420px 是為了降低被蓋的範圍；風險是窄一點的桌面視窗會蓋掉右欄大半 |
| 焦點管理 | 只做 Requirement 4 要求的三件事，不做焦點困住（視窗不是強制對話框，也沒有遮罩） |
| 頂端那一條的高度 | 用既有 `--top-bar-h`；若它在某些頁面沒設，退回 56px，與既有浮層一樣 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1 第 1–13 條 | StationDrawer（外殼、位置、寬度、捲動、動畫、標題、關閉鈕、空、順序、Esc、換站）與 Home 接線 |
| R2 第 1–8 條 | StationCard |
| R3 第 1–2 條 | StationDrawer 標題 |
| R4 第 1 條 | StationDrawer 外殼 `aria-label` |
| R4 第 2 條 | StationDrawer 關閉鈕與 StationCard 都是原生可聚焦元素 |
| R4 第 3 條 | StationDrawer 的 Esc 與焦點還給站（Home） |
| R5 第 1–3 條 | 全部。沒有新憑證、請求目標、按鈕；測試「視窗裡只有關閉鈕」 |
| R5 第 4 條 | 第 8 節與請求預算測試 |
| R5 第 5 條 | 第 9 節既有指令 |
| R6 第 1–3 條 | StationDrawer 在預覽用既有 `seed/` 就走得到；不新增情境 |
| 說明文字塊 | Requirement 範圍「更新各站的框說明」，無對應驗收條件；它是範圍包含的一條，所以單獨一塊 |

反向檢查：兩個 Boundary 都對得到範圍或驗收條件，沒有在做沒人要的東西。
