# 設計文件 — block-help

來源任務：#416。需求見 `requirements.md`（已核准）。

## 1. Overview

每個有標題的區塊在標題旁多一顆問號。點了開一個置中視窗，內容由 server 讀 `CONTEXT.md`「這個產品」那一節的區塊說明組成。另有一頁「前情知識」，把 `CONTEXT.md` 裡的名詞依學習順序排成一課一課。前端不放任何說明文字，只放區塊的識別名稱。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 每一頁（含手機版）每個有標題的區塊有問號 | 小控制項各自的問號（見 requirements 不包含） |
| 說明只在 `CONTEXT.md`，改了不用改前端 | 在控制台裡編輯說明 |
| 前情知識頁，視窗連得過去 | 搜尋、書籤、閱讀進度 |
| 與 #78 的 i 圖示、#356 的共用詞彙並存 | 拿掉或改動它們 |

## 3. Boundary Commitments

| # | Boundary | 一句話 |
|---|---|---|
| 1 | 來源與 API | 解析 `CONTEXT.md` 的區塊說明與學習順序，經一條唯讀 GET 交給前端 |
| 2 | 說明內容 | 在 `CONTEXT.md`「這個產品」寫齊每個區塊的說明與學習順序 |
| 3 | 前情知識頁 | 路由、導覽、頁面、手機版入口 |
| 4 | 問號與視窗 | 問號按鈕、置中視窗、接到每一個區塊、覆蓋測試 |

依賴順序 1 → 2 → 3 → 4。第 4 塊最後，因為覆蓋測試（R1.5）要求每個區塊都已有說明，而視窗的連結要求前情知識頁已存在。

## 4. Architecture

```mermaid
flowchart LR
  CTX[CONTEXT.md] --> P[server 解析]
  P --> API["GET /api/block-help"]
  API --> D[說明視窗]
  API --> L[前情知識頁]
  H[Heading 與標題] --> B[問號按鈕]
  B --> D
  D -->|連結| L
```

| 圖上的 | 說明 |
|---|---|
| server 解析 | 每次請求重讀 `CONTEXT.md`，不快取（同 `glossary.ts`），所以改了下一次讀取就生效（R4.3） |
| 說明視窗 | 全控制台只有一個，由 Providers 層持有「現在開的是哪個區塊」，所以同時最多一個（R2.5） |
| 問號按鈕 | 只帶區塊識別名稱，不帶文字 |

不碰憑證、不寫檔、不送 GitHub 事件（R7.1）。API 只回純文字，前端以文字節點顯示，不用 `dangerouslySetInnerHTML`（R7.3）。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `CONTEXT.md`（「這個產品」那一節） | 加「區塊說明」「學習順序」兩節 | 2 |
| `src/shared/model.ts` | 加 `BlockHelp`、`Lesson`、`BlockHelpResponse` | 1 |
| `src/server/glossary/blockHelp.ts`（新） | 解析區塊說明與學習順序 | 1 |
| `src/server/glossary/blockHelp.test.ts`（新） | 解析測試，含 R5.7 | 1 |
| `src/server/routes/read.ts` | 加 `GET /api/block-help` | 1 |
| `src/server/routes.blockhelp.test.ts`（新） | 路由測試，含讀不到 | 1 |
| `src/web/route.ts`、`route.test.ts` | 加 `learn` 與 `m-learn` | 3 |
| `src/web/nav/navModel.ts`、`NavBar.tsx` | 加「前情知識」 | 3 |
| `src/web/learn/LearnPage.tsx`（新）與測試 | 前情知識頁 | 3 |
| `src/web/App.tsx`、`src/web/mobile/MobileHome.tsx`、`MobileShell.tsx` | 接路由；手機版入口 | 3 |
| `src/web/help/HelpButton.tsx`（新）與測試 | 問號按鈕 | 4 |
| `src/web/help/HelpDialog.tsx`（新）與測試 | 置中視窗 | 4 |
| `src/web/help/HelpProvider.tsx`（新） | 持有開著的區塊 | 4 |
| `src/web/Providers.tsx` | 掛上 HelpProvider | 4 |
| `src/web/heading/Heading.tsx` | 加必填的 `help` 屬性，畫問號 | 4 |
| 第 6 節列的每一個畫標題的檔案 | 傳 `help` 或放 `HelpButton` | 4 |
| `src/web/help/coverage.test.ts`（新） | 掃出每個區塊識別名稱，對 `CONTEXT.md` | 4 |
| `src/web/styles.css`、`src/web/mobile/mobile.css` | 視窗與問號樣式 | 4 |

## 6. Components & Interfaces

### 6.1 CONTEXT.md 的格式（Full Block）

「這個產品」那一節加兩節。格式固定，解析靠它。

| 節 | 格式 |
|---|---|
| `### 區塊說明` | 標題沒有括號，所以 `parseContext`（認 `### 中文 (english)`）不會把它當名詞。底下一個區塊一條：`#### <區塊名稱>` |
| 每個區塊條目 | 三個固定的 `#####`：`這一區是什麼`、`名詞與筆數`、`你該怎麼做`。第三個只有需要廠主介入的區塊才寫；沒寫就是沒有這一節（R3.4）。另可有一行 `想了解更多：<課名>`，課名必須是學習順序裡的一課 |
| `### 學習順序` | 有序清單，每一條是一個 `CONTEXT.md` 裡 `### 中文 (english)` 名詞的中文名。順序就是課的順序 |

一課的內文：那個名詞標題底下到下一個標題之間的文字，去掉 `_避免_` 行與註解。名詞可以在「工廠運作」或「這個產品」，只讀不改。

解析的邊界：

| 情況 | 結果 |
|---|---|
| 區塊條目缺 `這一區是什麼` | 當作沒有說明，視窗寫「這一區還沒有說明」（R4.5） |
| 學習順序寫了找不到的名詞 | 解析不丟例外，該課標 `missing`；測試對它失敗並指出名詞（R5.7） |
| 同名區塊兩條 | 先到的算 |
| `CONTEXT.md` 讀不到 | `status: "unreadable"` 與原因（R4.4） |

### 6.2 `GET /api/block-help`（Full Block）

唯讀，與 `/api/glossary` 同一組中介層（Host、Origin 檢查）。檔名固定為 `CONTEXT.md`，路徑不收請求的任何東西。

回傳型別 `BlockHelpResponse`：

| 形狀 | 欄位 |
|---|---|
| `status: "ok"` | `blocks: BlockHelp[]`、`lessons: Lesson[]` |
| `status: "unreadable"` | `reason: string` |

| 型別 | 欄位 | 來源 |
|---|---|---|
| `BlockHelp` | `name`（區塊名稱） | `####` 標題 |
| | `what` | `這一區是什麼` 底下的文字 |
| | `terms` | `名詞與筆數` 底下的文字 |
| | `todo`（選填） | `你該怎麼做` 底下的文字；沒有這一節就省略 |
| | `learn`（選填） | `想了解更多：` 那一行的課名 |
| `Lesson` | `order`（從 1） | 在學習順序裡的位置 |
| | `name` | 清單那一條的中文名 |
| | `body` | 該名詞的內文；找不到名詞時是 `null` |

文字欄位是未經處理的字串，粗體與行內程式碼標記留著，由前端既有的 `inline-text.tsx` 轉成粗體與程式碼（R3.5）。

### 6.3 問號按鈕 `HelpButton`（Full Block）

| 欄位 | 從哪裡來 |
|---|---|
| `block`（區塊名稱，必填） | 呼叫端傳入，是 `CONTEXT.md` 的 `####` 標題。這是識別名稱，不是說明文字 |
| 無障礙名稱 | 由 `block` 組成「說明：<block>」（R1.3） |
| 圖示 | 既有 `src/web/icons`（#icon-library）的問號圖示。若沒有，在同一個檔案新增，列在第 5 節的 `icons/index.ts`（第 4 塊的範圍） |

用原生 `<button type="button">`，Enter 與空白鍵開啟是瀏覽器內建（R1.4）。按下呼叫 `HelpProvider` 的 `open(block, 觸發的按鈕)`。

`Heading` 加必填屬性 `help: string`，在標題右邊畫 `HelpButton`。必填，所以漏了型別檢查就不過（R1.1、R1.2 的第一道防線）。不是用 `Heading` 畫的標題（`Title`、裸 `h2`／`h3`）直接放 `HelpButton`。

### 6.4 說明視窗 `HelpDialog`（Full Block）

用 Mantine 的 `Modal`：置中、半透明背景、Esc 與點外面關閉、鎖背景捲動、關閉後焦點回到觸發的元素，都是它內建的（R2.1–R2.4）。`HelpProvider` 只持有一個 `openBlock`，所以同時最多一個（R2.5）。

| 欄位 | 從哪裡來 |
|---|---|
| 視窗標題 | `openBlock`（區塊名稱） |
| 「這一區是什麼」「名詞與筆數」 | `BlockHelp.what`、`BlockHelp.terms` |
| 「你該怎麼做」 | `BlockHelp.todo`；`undefined` 時整節不畫（R3.4） |
| 最底下連結 | `BlockHelp.learn`；有才畫，文字「想了解更多：<課名>」，連到 `#/learn/<課名>`（手機版 `#/m/learn/<課名>`）（R3.6） |

| 狀態 | 畫什麼 |
|---|---|
| 讀取中 | 一行「讀取中」 |
| `unreadable` | 「讀不到說明」與 `reason`（R4.4） |
| 找不到那個區塊 | 「這一區還沒有說明」（R4.5） |
| 一般 | 上表 |

每次開啟視窗時請求一次 `/api/block-help`，不快取，所以 `CONTEXT.md` 改了下一次開就是新的（R4.3）。內容高過視窗就在視窗內捲動（`scrollAreaComponent` 或 `Modal` 的內捲動，R2.6）。`useIsMobile()` 為真時 `fullScreen`（R2.7）。視窗內沒有任何會改 GitHub 狀態的按鈕，只有關閉鈕與連結（R7.2）。

### 6.5 前情知識頁 `LearnPage`（Full Block）

| 欄位 | 從哪裡來 |
|---|---|
| 目錄、課的編號與名稱 | `Lesson.order`、`Lesson.name` |
| 內文 | `Lesson.body`；`null` 時寫「`CONTEXT.md` 找不到這個名詞」 |
| 「下一課」 | 下一個 `Lesson` 的 `name`；最後一課不畫（R5.5） |
| 讀不到 | `reason`，同視窗 |

路由：`{page:"learn"; lesson: string | null}` 對 `#/learn` 與 `#/learn/<課名>`；手機版 `{page:"m-learn"; lesson: string | null}` 對 `#/m/learn` 與 `#/m/learn/<課名>`。壞的百分比編碼回 `lesson: null`。頁面載入或 `lesson` 變了就捲到那一課（`scrollIntoView`；每課有固定的 `id`）。桌面版導覽多一個「前情知識」，手機版首頁多一個入口（R5.1）。`navModel` 的 `NavKey` 加 `learn`。

### 6.6 每個區塊要接的問號（Summary Only）

第 4 塊要接的區塊如下。區塊名稱就是 `CONTEXT.md` 的 `####` 標題，實作站在第 2 塊依這張表寫。

| 頁 | 區塊（`block`） | 畫標題的檔案 |
|---|---|---|
| 產線 | 狀態、待決定、產線圖、各站的框 | `standing/StatusRow`、`standing/WaitingList`、`map/PipelineMap`、`map/StationList` |
| 產線 | 重讀 | `poll/StaleBanner` |
| 任務 | 摘要、目前、經過、各站紀錄、標籤紀錄、描述、PR、container、相關、專有名詞 | `detail/` 底下對應的檔案 |
| 任務 | 任務串（依賴圖） | `relations/BlockedGraph` |
| 決定 | 決定頁頭、風險說明、變更 | `decide/Header`、`decide/DecidePage` |
| 決定 | 這一輪派了 | `dispatch/DispatchButton` |
| 決定 | 關卡的 container 警示 | `gate/GateContainerAlert` |
| 規格 | 規格功能頁、三份文件、`spec.json`、核准列 | `specs/SpecPage`、`specs/ApprovalBar` |
| 已完成 | 時間線 | `history/History` |
| 手機版 | 手機首頁、手機規格、手機答覆（含「廠主原本寫的話」「分辨站的提問」） | `mobile/` 底下三個檔案 |

實作站動手時以 `grep` 找出所有 `<Heading`、`<Title`、`<h2`、`<h3` 為準。這張表漏的，覆蓋測試（R1.5）會抓到。

### 6.7 覆蓋測試（Full Block）

`coverage.test.ts` 掃 `src/web` 底下非測試檔的 `help="…"` 與 `<HelpButton block="…"` 的字面值，取得區塊名稱集合，對 `CONTEXT.md` 的區塊說明比對：

| 比對 | 失敗時 |
|---|---|
| 有識別名稱、`CONTEXT.md` 沒條目 | 指出是哪一個區塊（R1.5） |
| `CONTEXT.md` 有條目、前端沒用到 | 指出是哪一條（防止說明留著沒人用） |
| `想了解更多：` 的課名不在學習順序 | 指出是哪一條 |
| 學習順序的名詞找不到 | 指出是哪一個（R5.7，同第 1 塊的解析測試） |

區塊名稱必須是字面字串。動態組出來的名稱掃不到，所以不准。

## 7. Data Models

只有第 6.2 節的三個型別，加到 `src/shared/model.ts`。控制台不存資料，每一次請求重算。

## 8. System Flows

| 情境 | 流程 |
|---|---|
| 開說明 | 點問號 → `HelpProvider.open(block)` → 視窗開啟並請求 `/api/block-help` → 取出 `name` 等於 `block` 的那條 → 畫三節與連結 |
| 學更多 | 點連結 → 視窗關閉 → hash 變成 `#/learn/<課名>` → `LearnPage` 載入並捲到那一課 |
| 讀不到 | 請求回 `unreadable` 或網路失敗 → 視窗畫原因 |

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 | 對到 |
|---|---|---|
| 解析：三節、缺節、選填的 `todo`、`learn`、學習順序、找不到的名詞 | `blockHelp.test.ts`，用 `CONTEXT.md` 的片段字串當輸入 | R3.3、R3.4、R4.5、R5.7 |
| 路由：`ok`、`unreadable`、不收請求的路徑 | `routes.blockhelp.test.ts` | R4.4、R4.6 |
| 路由解析 | `route.test.ts` | R5.1 |
| 問號與視窗：無障礙名稱、鍵盤、Esc、點外面、焦點歸位、只開一個、手機全版 | RTL 測試 | R1.3、R1.4、R2.* |
| 視窗不含前端寫死的說明；文字不當 HTML | 測試以含 `<b>` 的說明文字確認顯示為文字 | R4.2、R7.3 |
| 前情知識頁：目錄、下一課、最後一課、捲到那一課 | RTL 測試 | R5.2–R5.5 |
| 覆蓋 | `coverage.test.ts` | R1.1、R1.2、R1.5 |
| 並存 | 既有 `FactoryPanel.test.tsx`、`Tip.test.tsx` 不改且仍通過 | R6.1、R6.2 |

比對初始資料的筆數時，從 `seed/` 讀，不寫死數字（`docs/tech-spec.md` 測試慣例）。本功能不需要新的初始資料。

## 10. Integration & Migration Notes

上線順序就是第 3 節的依賴順序。第 1、2 塊沒有畫面。第 3 塊合併後前情知識頁就能用，但還沒有問號連過去。第 4 塊合併後才整個可見。每一塊合併後 `npm test` 與 `npm run build` 都是綠的：第 2 塊只改文件，只要第 1 塊的解析測試與 `CONTEXT.md` 對得上；覆蓋測試放第 4 塊，所以不會在前面幾塊變紅。

不改 `.factory/contract.json`：本功能沒有讓預覽多一個造情境的方法。

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| 區塊很多（約 40 條） | 第 2 塊的內容量大。每條只寫該區的，不擴充（廠主原話）。審查站看的是格式與只講該區 |
| `CONTEXT.md` 的 `_避免_` 規則 | 區塊說明裡不要用 `_避免_` 列的詞，實作站寫時對照 |
| 新增區塊 | 以後加區塊要同時加 `CONTEXT.md` 條目，不然覆蓋測試失敗。這是設計想要的 |
| 「工廠運作」那一節的名詞當課文 | 只讀不改。腳手架升級改了它，課文跟著變，學習順序用名詞指到它，名詞被改名才會失敗，測試會抓到 |

沒有需要廠主回答的事。

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1、R1.2 | 6.3、6.6（`Heading` 必填 `help`；手機版同一組元件）、6.7 |
| R1.3、R1.4 | 6.3 |
| R1.5 | 6.7 |
| R2.1–R2.7 | 6.4 |
| R3.1、R3.2 | 6.1、6.4（一個區塊只取自己那一條）、第 2 塊內容 |
| R3.3、R3.4 | 6.1、6.4 |
| R3.5 | 6.2（保留標記）、6.4（`inline-text.tsx`） |
| R3.6 | 6.1、6.4 |
| R4.1、R4.2 | 6.1、6.3、6.7 |
| R4.3 | 4、6.4（每次開啟重讀） |
| R4.4、R4.5 | 6.1、6.2、6.4 |
| R4.6 | 6.2（只讀） |
| R5.1 | 6.5 |
| R5.2、R5.6 | 6.1、6.2、6.5 |
| R5.3、R5.4、R5.5 | 6.5 |
| R5.7 | 6.1、6.7 |
| R6.1–R6.3 | 2（不動既有檔案）、6.1（同一份 `CONTEXT.md`）、9 |
| R7.1–R7.3 | 4、6.4 |

塊都對得到驗收條件：6.6 的接線對 R1.1、R1.2，其餘各節見上表。
