# 設計文件 — console-nav

來源任務：#169。需求見 `requirements.md`（已核准）。方案見 `ui/nav.html`。

## 1. Overview

每一頁頂端放同一排主導覽（首頁、規格列表），深一層的頁面再放麵包屑。導覽只是 `<a href="#/...">`：路由本來就在 hash 裡，連結切頁不重新載入，瀏覽器上一頁照常可用。

做法是新增兩個純畫面元件與一個純函式，由 `Shell` 放在內容區頂端；再把各頁原有零散的「首頁」「規格列表」「回產線」「規格」連結拿掉。不新增伺服器路由、不改網址格式、不新增資料。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 每一頁頂端同一排主導覽，兩格 | 「等你決定」「已完成」兩格（#172、#173 做完時各自加） |
| 規格內頁與任務詳細頁的麵包屑 | 決定頁的上一筆、下一筆（#172） |
| 標出現在在哪一頁，`aria-current="page"` | 手機底部導覽（#177，動到不變量 1、11） |
| 取代各頁零散連結 | 新增伺服器路由、改網址格式 |
| 窄視窗換行 | 動側欄的頁內錨點 |

## 3. Boundary Commitments

| Boundary | 內容 | 獨立完成的樣子 |
|---|---|---|
| **A. 導覽元件** | 路由對到導覽與麵包屑的純函式，加主導覽與麵包屑兩個元件，加樣式 | 合併後沒有任何頁面用到它，CI 照樣綠。單元測試涵蓋全部路由 |
| **B. 接進各頁** | `Shell` 與讀取中的畫面放導覽；拿掉各頁舊連結；更新被舊連結影響的測試 | 依賴 A。合併後預覽每一頁都有導覽，驗證站錄得到切換 |

初始資料不需要新的一塊：`seed/` 已有規格（`alpha`、`beta`、`gamma`）與任務（`seed/issues.json`），走得到規格內頁與任務詳細頁（Requirement 5 第 2 條，已對照）。

## 4. Architecture

```mermaid
flowchart LR
  Hash["location.hash"] --> Parse["parseRoute"]
  Parse --> Route["Route"]
  Route --> Model["navModel"]
  Model --> Main["MainNav"]
  Model --> Crumb["Breadcrumb"]
  Main --> Bar["NavBar"]
  Crumb --> Bar
  Bar --> Shell["Shell 內容區頂端"]
  Bar --> Loading["讀取中的畫面"]
```

| 圖上的 | 說明 |
|---|---|
| `parseRoute` | 既有，`src/web/route.ts`，不動 |
| `navModel` | 新。純函式：`Route` 進，哪一格亮、麵包屑每一段（文字與網址，最後一段沒有網址）出 |
| `NavBar` | 新。把主導覽與麵包屑排在一起，兩處共用：`Shell` 與還沒 ready 的讀取畫面 |
| 切頁 | 點連結只改 hash，`App` 既有的 `hashchange` 監聽換路由。沒有請求、沒有事件送出 |

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/web/nav/navModel.ts` | 新增 | A |
| `src/web/nav/navModel.test.ts` | 新增 | A |
| `src/web/nav/NavBar.tsx` | 新增，含 `MainNav`、`Breadcrumb` | A |
| `src/web/nav/NavBar.test.tsx` | 新增 | A |
| `src/web/styles.css` | 改，加導覽與麵包屑樣式 | A |
| `src/web/Shell.tsx` | 改，收 `route`，在 `Top` 下方放 `NavBar` | B |
| `src/web/App.tsx` | 改，各個 `Shell` 傳 `route`；拿掉規格頁的 `<nav>`；還沒 ready 的分支也放 `NavBar` | B |
| `src/web/Home.tsx` | 改，拿掉 `<nav aria-label="規格">` | B |
| `src/web/detail/DetailPage.tsx` | 改，拿掉「回產線」那一塊 | B |
| `src/web/specs/entry.test.tsx` | 改，「首頁有連到規格列表」改成 `Shell` 的導覽有 | B |
| `src/web/detail/detail.test.tsx` | 改，「回產線」兩條改成導覽仍在 | B |
| `src/web/Shell.test.tsx`、`src/web/App.test.tsx` | 改，補導覽的斷言 | B |

不動：`src/server/`、`src/shared/`、`seed/`、`.factory/`、`SPEC.md`。

## 6. Components & Interfaces

### 6.1 `navModel` — Full Block

深度 Full：它決定哪一格亮，三個畫面規則（1.6、1.7、3.1、3.2）都落在它身上。

```
type NavKey = "home" | "specs";
interface Crumb { label: string; href: string | null }   // null 是最後一段
interface NavView { current: NavKey | null; crumbs: Crumb[] }
navModel(route: Route): NavView
```

| `route` | `current` | `crumbs` |
|---|---|---|
| `home` | `home` | 空（首頁沒有麵包屑） |
| `specs` | `specs` | 空 |
| `spec`（名稱 N） | `specs` | 首頁 `#/`、規格列表 `#/specs`、N（無連結） |
| `task`（有編號 K） | `null` | 首頁 `#/`、`#K`（無連結） |
| `task`（編號不是正整數，原字 R） | `null` | 首頁 `#/`、`#R`（無連結） |

邊界條件：

- 名稱與編號原字照 `Route` 給的，不再編碼或截斷。換行靠樣式（3.4）。
- 主導覽固定兩格，順序固定：首頁、規格列表。連結固定 `#/` 與 `#/specs`。
- 找不到那一筆任務時，`App` 與 `DetailPage` 已經畫「找不到」；導覽照 `route` 畫，不看任務在不在，所以 1.8 自然成立。

### 6.2 `MainNav` 與 `Breadcrumb` — Summary Only

`MainNav` 畫 `<nav aria-label="主導覽">`，兩個 `<a>`，`current` 那一格帶 `aria-current="page"` 與粗體底色。`Breadcrumb` 畫 `<nav aria-label="麵包屑">` 的有序清單，有 `href` 的畫連結，最後一段畫純文字。`crumbs` 為空就不畫。兩者都不收任何會觸發事件的 props，也不用 `button`。

`NavBar` 收 `route`，呼叫 `navModel`，把兩者排在一起。

### 6.3 `Shell` 與讀取畫面 — Summary Only

`Shell` 多收 `route`，在 `Top` 下方、`children` 上方放 `NavBar`。因為所有頁面（包含「內容區畫讀取畫面」那一支）都已經走 `Shell`，1.1 與 1.9 的大部分自然成立。

還沒 ready 的那一支（`ready === null`）目前不走 `Shell`，因為 `Shell` 要 `info`。這裡直接在讀取畫面上方放 `NavBar`，不傳 `info`。

### 6.4 畫面欄位從哪來（4.4）

導覽只畫下面幾個欄位，沒有一個需要新增的型別、介面或檔案。

| 畫的欄位 | 從哪來 |
|---|---|
| 兩格的文字與網址 | `navModel` 寫死，與 `route.ts` 的網址格式一致 |
| 哪一格亮 | `Route.page`（`src/web/route.ts` 的 `Route`） |
| 規格名稱 | `Route` 的 `{ page: "spec"; name }` |
| 任務編號、不是編號的原字 | `Route` 的 `{ page: "task"; number; raw }` |

## 7. Data Models

不新增，也不改 `src/shared/model.ts`。新增的 `NavView`、`Crumb` 只在 `src/web/nav/` 內使用，不跨出前端。

## 8. System Flows

| 步驟 | 發生什麼 |
|---|---|
| 1 | 廠主點主導覽的一格，瀏覽器把 hash 改成那一頁的網址，不送請求 |
| 2 | `hashchange` 觸發 `App` 的 `setRoute` |
| 3 | `App` 依新的 `route` 畫那一頁，`Shell` 依同一個 `route` 重畫導覽 |
| 4 | 廠主按瀏覽器上一頁，hash 回到前一個，從步驟 2 重來 |
| 5 | 直接貼網址：`parseRoute` 在初始 state 讀到 hash，同一條路 |

整條路上沒有 `fetch`，沒有 GitHub 事件（Requirement 4 第 1 條）。

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 | 對到 |
|---|---|---|
| 每種 `route` 的 `current` 與 `crumbs` | `navModel.test.ts` 逐列對照第 6.1 節的表，含不是編號的原字、很長的名稱 | 1.6、1.7、3.1、3.2 |
| 兩格各連到哪、只有一格有 `aria-current`、沒有第三格 | `NavBar.test.tsx` 用 `renderToStaticMarkup` | 1.2、1.3、1.5 |
| 麵包屑除了最後一段都是連結 | 同上 | 3.3 |
| 導覽沒有 `button`、沒有送請求 | 同上，加 `fetch` 計數（Shell.test 已有同型做法） | 4.1 |
| 找不到任務、內容區讀取中、還沒 ready 都有導覽 | `App.test.tsx`、`detail.test.tsx` | 1.8、1.9 |
| 舊連結已拿掉 | `entry.test.tsx`、`detail.test.tsx` 改成斷言它們不在 | 3.5 |
| 側欄的頁內錨點照舊 | 既有 `Shell.test.tsx`、`useAnchorScroll.test.tsx` 不改、照樣過 | 4.2 |
| 換行不橫向捲動 | jsdom 量不到版面，列為驗證站證據：窄視窗加很長的規格名稱 | 1.10、3.4 |
| 上一頁、貼網址 | 單元測試只驗 `parseRoute` 已有的行為；實際上一頁列為驗證站證據 | 2.1、2.2 |
| 四個既有指令 | CI | 4.4 |

## 10. Integration & Migration Notes

先合併 A，再合併 B。A 單獨合併不會被任何頁面用到，所以不改變畫面。B 合併時舊連結與新導覽同時換掉，不會有同時出現兩排的版本。

容許清單：導覽沒有時間、動畫、隨機排序，不需要新增項目（Requirement 5 第 4 條），`.factory/contract.json` 不改。

## 11. Open Questions / Risks

| # | 事項 | 目前的決定 |
|---|---|---|
| 1 | 還沒 ready 的讀取畫面是不是「一頁」。Requirement 1 第 9 條寫「頁面還在讀取仍顯示並可以點」 | 照字面做：也放導覽。這時沒有 `info`，所以不顯示 repo。若廠主覺得這時不該有導覽，拿掉那一處即可，不影響別處 |
| 2 | 任務詳細頁沒有一格亮著，廠主可能找不到「我在哪」 | 麵包屑補這個位置。要不要改成讓「首頁」亮著，等看了證據再說 |
| 3 | 窄視窗的實際版面只有真瀏覽器量得到 | 列為驗證站證據，不用單元測試假裝量過 |
| 4 | 舊測試寫死了「回產線」與首頁的「規格」連結 | 列在第 5 節，B 一起改。這是預期的改動，不是偏離 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1 每一頁頂端同一排 | 6.3 `Shell`、讀取畫面 |
| R1.2 兩格與連結 | 6.1、6.2 `MainNav` |
| R1.3 沒有連到不存在頁面的連結 | 6.1 固定兩格 |
| R1.4 點了不重新載入 | 第 8 節，`<a href="#/...">` |
| R1.5 標出現在這一頁、`aria-current` | 6.2 `MainNav` |
| R1.6 規格內頁標規格列表 | 6.1 表 |
| R1.7 任務詳細頁不標 | 6.1 表 |
| R1.8 找不到任務仍有導覽 | 6.1 邊界條件、6.3 |
| R1.9 讀取中仍有導覽 | 6.3 |
| R1.10 窄視窗換行 | 6.2 樣式（第 5 節 `styles.css`） |
| R2.1 每頁有自己的網址 | 第 8 節；`route.ts` 既有，不動 |
| R2.2 上一頁回到上一頁並標出 | 第 8 節步驟 4 |
| R2.3 不新增伺服器路由、不改網址格式 | 第 2 節、第 5 節「不動」 |
| R3.1 規格內頁麵包屑 | 6.1 表 |
| R3.2 任務詳細頁麵包屑 | 6.1 表 |
| R3.3 除最後一段都連到那一頁 | 6.1 的 `href: null`、6.2 `Breadcrumb` |
| R3.4 長名稱換行 | 6.2 樣式 |
| R3.5 移除舊連結 | 第 5 節 B 的 `App.tsx`、`Home.tsx`、`DetailPage.tsx` |
| R4.1 沒有改任務的按鈕 | 6.2 不用 `button`、第 8 節 |
| R4.2 頁內錨點照舊 | 第 2 節不動側欄、第 9 節 |
| R4.3 前端不持有憑證 | 第 7 節不新增資料、不碰 `fetch` |
| R4.4 四個指令照樣過 | 第 9 節 |
| R5.1 預覽畫出主導覽 | 6.3，預覽讀 `seed/` 走同一套 `Shell` |
| R5.2 初始資料有規格與任務 | 第 3 節已對照 `seed/specs/`、`seed/issues.json` |
| R5.3 初始資料是合成的 | 不新增、不改 `seed/` |
| R5.4 容許清單 | 第 10 節：沒有會變的區域 |
