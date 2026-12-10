# 設計文件 — mobile-nav

## 1. Overview

手機外殼換成自己的導覽：頂端一行（repo 名、通知鈴鐺），底部固定一條五格分頁列（產線、待決定、已完成、規格書、更多）。新增五個手機頁：產線、已完成、規格書清單、規格書內頁、更多。前三者只看不操作。

桌面外殼不動。**不新增任何 server 路由，不新增任何會送 GitHub 事件的動作。** 手機頁用的是電腦版已經在讀的資料。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 頂端一行約 48px，沒有「工廠控制台」 | 桌面版（寬度大於等於 640）任何改動 |
| 底部固定分頁列約 56px，待決定帶筆數 | 派工、新任務放進手機 |
| 產線、已完成、規格書在手機上只看 | 手機上看動作紀錄、關係圖、容器 log、任務詳細頁（#177 定了回電腦） |
| 詳細頁、決定頁有返回連結 | 手機上編輯規格、核准或退回規格書頁上的規格（核准與退回仍只在待決定進的決定頁） |

## 3. Boundary Commitments

| 塊 | 做什麼 | 對到的驗收條件 |
|---|---|---|
| A. 手機外殼與路由 | 頂端一行、底部五格、待決定筆數、五條新路由、更多頁、返回連結、手機樣式。其餘四個新頁先放「建置中」空殼 | R1、R2、R5、R6 |
| B. 產線頁與已完成頁 | 把電腦版產線圖與已完成時間線放進手機頁，只讀 | R3 |
| C. 規格書頁與內頁 | 規格書清單、唯讀內頁 | R4 |

依賴順序：A 先。B、C 各自 `--blocked-by` A，彼此獨立。

A 合併後 CI 仍是綠的：五格都連得到頁，B、C 還沒做的頁顯示「建置中」，與 #177 的 C 塊同一個做法。

## 4. Architecture

```mermaid
flowchart LR
  App[App.tsx] --> MShell[MobileShell]
  MShell --> Top[頂端一行]
  MShell --> Main[內容區]
  MShell --> Tabs[底部分頁列]
  Main --> Line[產線頁]
  Main --> Wait[待決定頁]
  Main --> Done[已完成頁]
  Main --> Specs[規格書頁]
  Main --> More[更多頁]
  Line --> Map[PipelineMap]
  Done --> Hist[History]
  Specs --> Api[GET /api/specs]
```

| 元素 | 說明 |
|---|---|
| MobileShell | 外殼自己畫頂端與分頁列。內容區是 children |
| 內容頁 | 讀 `useLoad` 的同一份 `tasks`，或打電腦版已有的 `GET /api/specs`、`GET /api/specs/:feature` |
| 憑證 | 前端沒有新增任何憑證。沒有新路由，沒有新動作 |

## 5. File Structure Plan

| 檔案 | 動作 | 塊 |
|---|---|---|
| `src/web/route.ts` | 加 `m-line`、`m-done`、`m-specs`、`m-spec-view`、`m-more` | A |
| `src/web/mobile/MobileShell.tsx` | 頂端改一行、底部改五格、收 `pending` 筆數 | A |
| `src/web/mobile/MobileMore.tsx`（新） | 更多頁 | A |
| `src/web/mobile/mobile.css` | 頂端、分頁列、內容區留白、更多頁樣式 | A |
| `src/web/App.tsx` | 手機路由分派、算待決定筆數傳給外殼 | A |
| `src/web/load/pageNeeds.ts` | 新路由的 case | A |
| `src/web/nav/navModel.ts` | 新路由的 case | A |
| `src/web/mobile/MobileSpec.tsx`、`MobileAnswer.tsx` | 最上面一行返回連結 | A |
| `src/web/mobile/MobileLine.tsx`（新） | 產線頁 | B |
| `src/web/mobile/MobileDone.tsx`（新） | 已完成頁 | B |
| `src/web/mobile/MobileSpecs.tsx`（新） | 規格書清單與內頁 | C |

`.factory/contract.json` 不改：沒有新的預覽情境。驗證站把視窗設成手機寬度。

## 6. Components & Interfaces

### A. 手機外殼與路由 — Full Block（碰到路由與外殼）

路由：

| 網址 | Route | 頁 | 所屬的那一格 |
|---|---|---|---|
| `#/m` | `m-home`（現有） | 待決定 | 待決定 |
| `#/m/line` | `m-line` | 產線 | 產線 |
| `#/m/done` | `m-done` | 已完成 | 已完成 |
| `#/m/specs` | `m-specs` | 規格書清單 | 規格書 |
| `#/m/specs/<name>` | `m-spec-view` | 規格書內頁（唯讀） | 規格書 |
| `#/m/more` | `m-more` | 更多 | 更多 |
| `#/m/spec/<name>`（現有） | `m-spec` | 決定頁（核准、退回） | 待決定 |
| `#/m/answer/<n>`（現有） | `m-answer` | 答覆頁 | 待決定 |
| `#/m/learn[/<課>]`（現有） | `m-learn` | 前情知識 | 更多 |

`#/m/specs` 與 `#/m/spec` 只差一個 s。路由的比對用整段，不用前綴。壞的百分比編碼回手機首頁，同現有做法。

頂端（R1）：

| 欄位 | 從哪來 |
|---|---|
| repo 名 | `Console.repo` 的 repo 部分（最後一段）。沿用 `RepoChip` 取的同一個值，不寫組織名 |
| 通知鈴鐺 | 現有 `Bell`，吃 `useGateWatch` 的 `skipped`。App 手機分支把它傳給外殼 |

頂端不放標題、派工、新任務、亮暗切換（R1.2、R1.4）。`RepoChip` 的浮層在手機頂端現有的樣式沿用；若 `RepoChip` 的下拉會讓頂端超過一行，頂端只畫純文字的 repo 名。

分頁列（R2）：

| 欄位 | 從哪來 |
|---|---|
| 五格順序與文字 | 寫死：產線、待決定、已完成、規格書、更多 |
| 圖示 | `src/web/icons/index.ts` 現有的圖示；缺的格（更多）在同檔補一個，並把它列進第 5 節 A 塊的檔案 |
| 目前在哪一格 | 從 `Route` 算，對照上面路由表的「所屬的那一格」。標出用 `aria-current="page"`、粗體、上緣底線，不只靠顏色（R2.3） |
| 待決定筆數 | `waitingCards(tasks).length`（`MobileHome.tsx` 現有），與電腦版首頁「等廠主」清單同一個過濾（`line.waiting.length > 0`），所以一致（R2.4） |

筆數的邊界：

| 情況 | 行為 |
|---|---|
| 筆數 0 | 不畫數字（R2.5） |
| `tasks` 還沒讀完，或 `useLoad` 的 tasks 那一類失敗 | 傳 `null`，不畫數字，也不畫成 0（R2.6） |
| 大於 99 | 畫「99+」 |

尺寸：頂端 `min-height: 48px`、分頁列 `min-height: 56px` 且 `position: fixed; bottom: 0`，每格與每個可按的東西 `min-height: 44px`。內容區上下 padding 加上頂端與分頁列的高度，並加 `env(safe-area-inset-bottom)`（R2.7、R2.8）。分頁列用 `padding-bottom: env(safe-area-inset-bottom)` 讓出 iOS 的底部橫條。

更多頁（R5）：一頁三個可按的列。「前情知識」連 `#/m/learn`；「亮暗切換」沿用現有 `ThemeMenu` 元件，只改 `theme.ts` 的偏好，不送任何請求（R5.4）；「電腦版」呼叫現有 `preferDesktop()` 並連 `#/`（R5.3）。外殼原本每頁底部的「電腦版」連結拿掉。

返回連結（R6）：`MobileSpec` 與 `MobileAnswer` 最上面一行「‹ 待決定」連 `#/m`；`MobileSpec` 現有的「回待決定」就是它，改放到最上面一行並加「‹」。規格書內頁（C 塊）的「‹ 規格書」連 `#/m/specs`。三者都不動頂端（R6.3），分頁列照顯示並標出所屬的格（R6.4）。

### B. 產線頁與已完成頁 — Summary Only

產線頁在手機寬度畫電腦版首頁的 `PipelineMap`，已完成頁畫 `History`，各給同一份 `tasks`。不放 `Home` 裡的派工與新任務（那兩個本來就在頂端，不在 `Home`）。只讀（R3.3）：頁內不出現送出動作的按鈕；框的展開（`PipelineMap` 的 `onPick`）是前端狀態，不改 GitHub。讀取失敗寫失敗與原因，沿用 `loadGaps` 的原文；沒有任務寫「沒有什麼」。內容折行，不出現橫向捲軸（R3.4）。

按一筆任務（R3.7）：兩個元件裡任務的連結是 `#/task/<n>`，手機沒有這一頁。手機頁在外層攔下這類連結，改開 `https://github.com/<Console.repo>/issues/<n>`（新分頁，`rel="noopener noreferrer"`）。只在手機頁攔，桌面元件不改。`<n>` 只收正整數；`Console.repo` 還沒讀到時不動作，不組出壞的網址。框的展開與其他按鈕照舊。

兩個元件原本為桌面寬度寫。B 塊要先量手機寬度下有沒有撐出橫向捲軸，有就在 `mobile.css` 以 `.m-main` 為範圍收窄，**不改**這兩個元件的檔案（桌面版不動）。收不下的，列進 B 塊的回報，不自己改桌面元件。

### C. 規格書頁與內頁 — Full Block（讀資料，且要與決定頁分開）

清單頁：打 `GET /api/specs`，畫 `SpecItem[]`（`name`、`issue`、`phase`，`SpecIndex.tsx` 現有型別）。每一筆連 `#/m/specs/<name>`，與電腦版 `SpecIndex` 列出同一份資料，數量一致（R4.1）。

內頁：打 `GET /api/specs/:feature`，畫 `SpecFeature`。

| 欄位 | 從哪來 |
|---|---|
| 功能名稱 | `SpecFeature.name` |
| 來源任務 | `SpecFeature.issue`；`null` 寫「找不到來源任務」 |
| 三道的狀態 | `gateStates(feature)` 與 `GATES`、`GATE_LABEL`（`ApprovalBar.tsx` 現有匯出）。讀不懂寫「讀不懂」 |
| 三份文件 | `SpecFeature.files["requirements.md" \| "design.md" \| "tasks.md"].content`，用 `Text.tsx` 的 `Text` 畫排版，長字折行 |

內頁**不引入** `ApprovalBar`、`SpecEditor`，也不畫 `spec.json`。所以沒有編輯、核准、退回按鈕（R4.3）。唯讀頁與決定頁（`MobileSpec`）是兩個元件、兩種網址（R4.4）。

| 情況 | 行為 |
|---|---|
| 讀取失敗 | 寫「讀不到：<原因>」，不畫成空清單（R4.5） |
| 清單是空的 | 寫「沒有什麼」（R4.6） |
| 某份文件讀不到（`files[...]` 不存在） | 該節寫「讀不到這份文件」，其他節照畫 |
| 讀取中 | 寫「讀取中」 |

## 7. Data Models

沒有新資料。`SpecItem`、`SpecFeature`、`Task`、`Console` 都是現有型別。新增的只有 `Route` 的五個成員。

## 8. System Flows

```mermaid
sequenceDiagram
  participant U as 廠主
  participant S as MobileShell
  participant P as 內容頁
  participant A as 電腦版既有 API
  U->>S: 按底部一格
  S->>P: 換網址，hashchange
  P->>A: GET 唯讀資料
  A-->>P: 資料
  P-->>U: 畫出來
```

被反覆叫的東西（4.6）：

| 塊 | 多久一次 | 一次多少 |
|---|---|---|
| 分頁列的筆數 | 隨 `useLoad` 的 `tasks` 變時算一次，不自己輪詢、不自己打請求 | 對記憶體裡的 `tasks` 過濾一次 |
| 規格書清單 | 進頁時一次 | 一個請求 |
| 規格書內頁 | 進頁時一次 | 一個請求 |
| 產線頁、已完成頁 | 不自己打請求 | 用 App 已有的 `tasks`。手機分支現在不啟動輪詢（`polling` 在手機時為 false），這一筆不改它 |

手機頁不新增輪詢與計時器。畫面上的現在（`now`）沿用 `ready.info.now`，不開每秒的時鐘。

## 9. Testing Strategy

| 要驗 | 怎麼驗 |
|---|---|
| 路由 | 單元測試：五條新網址各自解成對的 Route；`#/m/specs` 與 `#/m/spec/x` 不互相誤判；壞編碼回 `m-home` |
| 分頁列 | 元件測試：五格順序與文字、`aria-current` 在對的格（含決定頁、答覆頁、規格書內頁屬於哪一格）、筆數 0 不畫、`null` 不畫、大於 99 畫「99+」 |
| 頂端 | 元件測試：沒有「工廠控制台」、沒有派工、新任務；有 repo 名與鈴鐺；repo 名不含組織名 |
| 筆數一致 | 單元測試：同一份 tasks，分頁列筆數等於電腦版首頁等廠主清單的筆數 |
| 更多頁 | 元件測試：三項、「電腦版」呼叫 `preferDesktop`、亮暗切換不呼叫 `fetch` |
| 返回連結 | 元件測試：決定頁、答覆頁、規格書內頁最上面是返回連結，連到對的網址 |
| 唯讀 | 元件測試：產線頁、已完成頁、規格書頁與內頁沒有送出類按鈕；規格書內頁不含 `ApprovalBar` 與編輯框 |
| 按一筆任務 | 元件測試：產線頁與已完成頁各按一筆，開的是 `https://github.com/<repo>/issues/<n>`，網址列沒有變成 `#/task/<n>`；展開框不受影響 |
| 讀取失敗、空狀態 | 元件測試：失敗寫原因、空寫「沒有什麼」 |
| 桌面不動 | 現有桌面測試全數照舊通過；另加一條：寬度大於等於 640 時不畫分頁列 |
| 請求預算 | 測試：進規格書清單頁一次，在一段時間內 `fetch` 呼叫數為 1，不隨時間增加；分頁列在 `tasks` 不變時重畫不發請求。上限寫死在測試裡，超過就紅 |
| 看得到的畫面 | 驗證站證據：視窗 390×844，錄五格切換、待決定很多筆與 0 筆、長標題、決定頁的返回連結。量頂端與分頁列高度 |

## 10. Integration & Migration Notes

1. A 先合併。合併後 B、C 的頁是「建置中」空殼，CI 綠。
2. B、C 各自合併，互不依賴。
3. 預覽的初始資料已有 `seed/specs/` 的三個功能與長標題任務，這一筆不新增初始資料。

沒有資料遷移。`sessionStorage` 的「要電腦版」沿用現有鍵。

## 11. Open Questions / Risks

| # | 事 | 我怎麼處理 | 風險 |
|---|---|---|---|
| 1 | `PipelineMap`、`History` 裡任務的連結指向 `#/task/<n>`。手機分支沒有任務詳細頁，這些連結在手機上會落到待決定頁 | #177 定了任務詳細頁回電腦看，這一筆沒推翻它。B 塊把它寫進回報；不改桌面元件去藏連結 | 廠主點了卡片，落到待決定，會覺得壞掉。若要在手機畫成純文字，要改這兩個元件（動到桌面檔案），另開任務 |
| 2 | `RepoChip` 的下拉浮層在一行頂端是否塞得下 | A 塊先照現有樣式量；超過一行就退成純文字 repo 名 | 退成純文字會失去切換 repo 的入口（手機本來就不是切 repo 的場景） |
| 3 | `PipelineMap` 在手機寬度的版面是 #624 剛修的框名被切 | #624 已合併，這一筆在它之後。B 塊以現狀量 | 無 |
| 4 | 圖示庫沒有「更多」圖示的話要補一個 | 列進 A 塊的檔案 `src/web/icons/index.ts` | 無 |

## 12. Requirements Traceability

| 驗收條件 | 對到的塊 |
|---|---|
| R1.1 頂端一行約 48px | A |
| R1.2 不顯示「工廠控制台」 | A |
| R1.3 左 repo 名，右鈴鐺 | A |
| R1.4 頂端不放派工、新任務、亮暗切換 | A |
| R1.5 寬度大於等於 640 維持現有 | A |
| R2.1 分頁列固定，約 56px | A |
| R2.2 五格依序，圖示加文字 | A |
| R2.3 目前所在那一格不只靠顏色 | A |
| R2.4 待決定筆數與電腦版一致 | A |
| R2.5 筆數 0 不顯示 | A |
| R2.6 讀取失敗不顯示、不當 0 | A |
| R2.7 每格不低於 44px | A |
| R2.8 內容區留出頂端與分頁列高度 | A |
| R3.1 產線頁內容 | B |
| R3.2 已完成頁內容 | B |
| R3.3 無派工、新任務、改狀態按鈕 | B |
| R3.4 無橫向捲軸 | B |
| R3.5 讀取失敗寫原因 | B |
| R3.6 空寫「沒有什麼」 | B |
| R4.1 規格書清單，數量一致 | C |
| R4.2 內頁：三道狀態與三份文件 | C |
| R4.3 無編輯、核准、退回 | C |
| R4.4 內頁與決定頁不同網址 | A（路由）、C |
| R4.5 讀取失敗寫原因 | C |
| R4.6 清單空寫「沒有什麼」 | C |
| R5.1 更多頁列三項 | A |
| R5.2 前情知識 | A |
| R5.3 電腦版 | A |
| R5.4 亮暗切換不改 GitHub | A |
| R6.1 返回連結在最上面一行 | A（決定頁、答覆頁）、C（規格書內頁） |
| R6.2 回到來源那一頁 | A、C |
| R6.3 頂端不換 | A |
| R6.4 分頁列仍顯示並標所屬的格 | A |

塊都對得到驗收條件，驗收條件也都對得到塊。
