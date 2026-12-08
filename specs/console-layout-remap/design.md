# 設計文件 — console-layout-remap

來源任務：#280。requirements 已核准（代設，commit 8687edc）。設計稿：`docs/design/ui-remap/design/` 的 `Main`、`Decision`、`TaskDetail`、`History`。

## 1. Overview

把桌面外殼與四頁的版面對回設計稿。

| 改什麼 | 怎麼改 |
|---|---|
| 外殼 | 左側欄拿掉，換成每頁頂端一條 |
| 路由 | 多一條 `#/decide/<編號>` |
| 決定頁 | 新增。用現有的 `DecisionLayout`、`RelatedColumn`、`Now` 組出設計稿的三欄 |
| 任務詳細頁 | 「現在」搬走，換成「去做決定 →」，側欄放「↩ 退回上一個標籤」 |
| 產線頁 | 版面對 `Main`，首頁底部的開新任務、跑派工、關掉清單拿掉 |
| 已完成頁 | 版面對 `History` |

**不改**：資料型別、伺服器介面、路由以外的 hash 規則、手機外殼、不變量。資料沒有來源的格子寫「還沒有資料」。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 頂端一條、主導覽、亮暗切換 | 手機三張（requirements 範圍不包含） |
| 決定頁與上一筆、下一筆、麵包屑 | 新增改任務的按鈕，包括設計稿的「改」（等級） |
| 四頁的區塊順序與外框對回設計稿 | 為了填滿格子而新增型別、欄位、伺服器介面（Requirement 6 第 4 條） |
| 沒有資料的格子留位置 | 編造內容 |
| 證據逐頁並排 | 判定「一不一樣」。驗證站只產證據 |

## 3. Boundary Commitments

| # | Boundary | 一句話 | 依賴 |
|---|---|---|---|
| 1 | 路由與清單模型 | `decide` 路由、決定清單的順序與前後筆、導覽筆數、頁面要讀的類。純函式，沒有畫面 | 無 |
| 2 | 外殼 | 頂端一條、主導覽、亮暗切換、開新任務與跑派工的面板、麵包屑；拿掉側欄與頁內錨點 | 1 |
| 3 | 決定頁 | `#/decide/<編號>` 三欄、上一筆下一筆、麵包屑 | 1、2 |
| 4 | 任務詳細頁 | 對版面，「現在」搬走 | 3 |
| 5 | 產線頁 | 對 `Main` 的版面，拿掉首頁底部三塊 | 2 |
| 6 | 已完成頁 | 對 `History` 的版面 | 2 |
| 7 | 驗證站證據 | 每一頁一組並排截圖。不是 code | 3、4、5、6 |

每一塊合併之後 CI 照樣綠：

- 塊 1 沒有畫面。`App` 在塊 3 之前把 `decide` 路由先畫成同一筆的現有詳細頁，行為不退步。
- 塊 3 合併後，決定的按鈕暫時在決定頁與詳細頁各有一份，塊 4 才拿掉詳細頁那一份。這一個中間狀態不違反不變量 5：每個按鈕一次仍然只作用在一筆。

## 4. Architecture

```mermaid
flowchart TD
  A[App] --> S[Shell 外殼]
  S --> T[頂端一條]
  S --> C[內容區]
  C --> P[產線頁]
  C --> D[決定頁]
  C --> K[任務詳細頁]
  C --> H[已完成頁]
  C --> G[規格頁]
  R[路由與清單模型] --> A
  R --> T
  R --> D
```

| 圖上的 | 說明 |
|---|---|
| 路由與清單模型 | 純函式，頂端、決定頁、產線頁共用同一份「等你決定」清單，筆數因此一定相同 |
| 頂端一條 | 取代 `Shell` 的 `aside.shell-side` 與 `Top` |
| 規格頁 | 不改版面，只是外殼換了。導覽多一格「規格」 |

**資安：** 不新增任何碰資料的路徑。決定頁用的按鈕都是現有元件，打現有的 `/api/` 動作路由。前端照舊不持有憑證。已讀 `.factory/security.md` 第 3 節的前提：這一筆只動 `src/web/`。

## 5. File Structure Plan

| 檔案 | 動作 | 塊 |
|---|---|---|
| `src/web/route.ts` | 改：加 `{ page: "decide"; number; raw }` | 1 |
| `src/web/load/pageNeeds.ts` | 改：`decide` 要 `specs`、`traces`、`relations`，同 `task` | 1 |
| `src/web/decide/queue.ts` | 新增：`decisionQueue`、`neighbours`、`oldestWaiting` | 1 |
| `src/web/nav/navModel.ts` | 改：三格加第四格「規格」，麵包屑改成「產線 / 框 / #編號」 | 1 |
| `src/web/App.tsx` | 改：`decide` 的分支；拿掉 `useAnchorScroll`；把 `Shell` 需要的筆數傳進去 | 1、2、3 |
| `src/web/Shell.tsx` | 改：側欄換頂端一條 | 2 |
| `src/web/nav/NavBar.tsx` | 改：頂端導覽、麵包屑 | 2 |
| `src/web/nav/TopBar.tsx` | 新增：標題、導覽、repo、憑證、更新時間、兩個按鈕、亮暗切換 | 2 |
| `src/web/nav/Panel.tsx` | 新增：頂端下面展開的面板，裝開新任務的表單與派工結果 | 2 |
| `src/web/Home.tsx` | 改：拿掉 `Top`、`NewTask`、`DispatchButton`、關掉清單；`NO_CREDENTIAL` 留在這裡 | 2、5 |
| `src/web/dispatch/DispatchButton.tsx` | 改：按鈕與結果拆成兩個出口，共用同一份狀態 | 2 |
| `src/web/useAnchorScroll.ts` 與它的測試 | 刪：錨點拿掉了 | 2 |
| `src/web/decide/DecidePage.tsx` | 新增 | 3 |
| `src/web/decide/Header.tsx` | 新增：任務頂端一塊（圖示、標題、標籤、走過的站） | 3 |
| `src/web/decide/Pager.tsx` | 新增：上一筆、下一筆、第幾筆 | 3 |
| `src/web/decide/RiskMatrix.tsx` | 新增：兩軸四格的小圖 | 3 |
| `src/web/detail/DetailPage.tsx` | 改：兩欄；拿掉決定的排法與 `Now` | 4 |
| `src/web/detail/Now.tsx` | 不動。塊 3 起決定頁用它，塊 4 起詳細頁不再用它 | 3、4 |
| `src/web/standing/*`、`src/web/map/*` | 改：對 `Main` 的版面 | 5 |
| `src/web/history/*` | 改：對 `History` 的版面 | 6 |
| `src/web/styles.css` | 改：拿掉 `.shell-side`，加頂端一條、決定頁、產線頁網格的樣式 | 2 至 6 |
| `src/web/App.test.tsx` 等引用 `aside.shell-side` 的測試 | 改：跟著外殼換 | 2 |

**不動**：`src/shared/`、`src/server/`、`seed/`、`.factory/contract.json`、`SPEC.md`。

## 6. Components & Interfaces

### 6.1 路由與清單模型（塊 1）— Full Block

| 項目 | 規則 |
|---|---|
| `Route` | 加 `{ page: "decide"; number: number \| null; raw: string }`。解析規則同 `task`：正整數才有編號，否則 `null` 並留原字 |
| 網址 | `^#/decide/([^/]*)/?$`。`#/decide` 沒有編號走同一條，`raw` 是空字串 |
| `decisionQueue(tasks)` | 回 `waitingTasks(tasks)` 再依 `sortInBox` 排好的新陣列。**右欄清單與前後筆都用它**，不另寫一份比較 |
| `neighbours(queue, number)` | 回 `{ index, total, prev, next }`。`number` 不在 `queue` 裡，`index` 是 `null`，`prev` 與 `next` 是 `null` |
| `oldestWaiting(tasks)` | 回 `waitingTasks(tasks)[0]`，沒有就 `null`。主導覽「等你決定」的目標用它（Requirement 2 第 9 條：等最久） |
| 「等你決定」連結 | 有 `oldestWaiting`：`#/decide/<編號>`。沒有：`#/decide`（Requirement 2 第 10 條，畫「現在沒有任務在等你決定」） |
| `neededKeys` | `decide` 回 `["specs", "traces", "relations"]` |
| `navModel` | 見 6.2 |

邊界：

- 筆數超過 99：`navCount(n)` 回 `"99+"`。0 回 `null`（不畫標）。
- 上一筆、下一筆的順序以**進頁當下**的清單為準；輪詢換了清單，決定頁照新清單算，不記舊的。
- 清單只含開著、`place.state` 是 `waiting` 的任務，與 `waitingTasks` 一致。

### 6.2 導覽模型（塊 1）— Summary Only

`navModel` 回 `{ current, crumbs }`，現在是兩格，改成四格（Requirement 2 第 1、11 條）。`current` 對照：

| 路由 | `current` | 麵包屑 |
|---|---|---|
| `home` | 產線 | 無 |
| `decide` | 等你決定 | 產線 / 那一個框 / #編號 · 看任務詳細 |
| `task` | 無 | 產線 / 那一個框 / #編號 |
| `done` | 已完成 | 無 |
| `specs`、`spec` | 規格 | `spec` 有：產線 / 規格 / 名稱 |

任務不在開著的框裡（已關掉、找不到）：麵包屑只有「產線 / #編號」。框名取 `Task.place.box`，沒有 `place` 就省略那一段。

### 6.3 外殼與頂端一條（塊 2）— Full Block

外殼只管排法，不判斷頁面該畫什麼。頂端一條畫在每一頁，包括讀取中的頁（現在的 `App` 在 `ready === null` 時只畫 `NavBar`，改成畫頂端一條，沒有 `Console` 的欄位時寫「還沒有資料」）。

頂端一條的欄位，每一個都寫從哪來：

| 欄位 | 從哪來 |
|---|---|
| 標題「工廠控制台」 | 寫死的字 |
| 主導覽四格 | 6.2 的 `navModel` |
| 「等你決定」的筆數 | `waitingTasks(tasks).length`。`tasks` 在首頁是 `poll.tasks ?? state.tasks`，其他頁是 `state.tasks`。**不用 `useGateWatch.pendingCount`**：它是通知的計數，與圖和清單可能差一筆 |
| repo | `Console.repo` |
| 憑證標記 | `Console.has_credential`。沒有憑證寫「沒有憑證，按鈕不會送出」；有憑證寫「有憑證，按鈕會送出」 |
| 更新時間 | 首頁：`UpdatedAt`（`poll.lastOk`、`intervalMs`、`stale`）。其他頁：`Console.now` 的時分加「更新」，**不寫「每 N 秒重讀」**，因為其他頁不重讀 |
| 「跑派工」 | 現有 `DispatchView` 的按鈕；按下去的行為不變（`POST` 派工，不是 GitHub 事件，不變量 3 的例外） |
| 「開新任務」 | 按下展開面板，面板裡是現有 `NewTask` 的表單。表單送出的行為不變 |
| 亮暗切換 | `useMantineColorScheme`，三個值 亮、暗、跟著系統。放最右邊，橫排的 `SegmentedControl` |

面板（`Panel`）：

- 在頂端一條的下面展開，同一時間只開一個：開新任務，或派工結果。
- `aria-expanded` 帶在觸發它的按鈕上。
- 這兩樣只出現在頂端一條與它的面板，內容區不再有（Requirement 1 第 7 條）。

其他：

- `GateTip`、`StaleBanner` 照舊，放頂端一條下面。
- 窄視窗換行，不橫向捲動（Requirement 1 第 3 條）：頂端一條用 flex wrap。
- 亮暗切換只寫 `localStorage`（`Providers` 現有行為），不送事件。

### 6.4 決定頁（塊 3）— Full Block

三欄，用現有 `DecisionLayout`（DOM 順序右、左、中）。每一個欄位的來源：

**頂端一塊（`Header`）**

| 欄位 | 從哪來 |
|---|---|
| 狀態圖示 | `StateIcon`，`Task.place.state` |
| 標題 | `Task.number`、`Task.title` |
| 「審查關卡 · 等你送評論」 | `Task.place.box`、`STATE_TEXT[place.state]`。「送評論」這種動詞沒有欄位：只寫框名與狀態 |
| 等了多久 | `AgeBadge`，`Task.place.since` 與 `Console.now` |
| 標籤 | `Task.status_labels`、`Task.kind_labels`、`Task.severity`（`SeverityBadge`） |
| 走過的站 | `Task.line.stations` 與 `Task.line.edges`，現有的 `Walked` |
| 「完整歷史 →」 | 連到 `#/task/<編號>` |

**左欄：關聯的任務**

| 欄位 | 從哪來 |
|---|---|
| 每一張卡 | 現有 `RelatedColumn`（`Relations` 與 `tasks`） |
| 關係小圖 | `relations/graph.ts` 現有的 `BlockedGraph`。沒有就「還沒有資料」 |

**中欄：材料**

| 欄位 | 從哪來 |
|---|---|
| 風險說明的內容 | `PullRequest.risk_note.body`、`.commit`、`.at` |
| 兩軸四格小圖 | `Task.severity.level` 對 `SEVERITY[level]`（`shared/severity.ts`）。沒有等級就都不亮，寫「還沒分級」 |
| 變更（檔案清單、增減行數、展開 diff） | **沒有來源**。寫「還沒有資料」，加一個連到 GitHub 的連結：`https://github.com/<Console.repo>/pull/<PullRequest.number>` |
| CI 狀態 | `PullRequest.ci` |
| 任務內文 | `Task.body`，現有 `TaskBody` |
| 內文旁的「廠主 12/06 寫的」 | **沒有來源**（`Task` 沒有作者與建立時間）。寫「還沒有資料」 |
| 規格關卡的文件全文 | 現有 `useSpec` 與 `ApprovalBar`（不變量 8） |
| 證據 | 現有 `PullCard`（不變量 7：一打開就展開） |

**右欄：你的決定與容器**

| 欄位 | 從哪來 |
|---|---|
| 決定的按鈕 | 現有 `Now`：規格 `ApprovalBar`、審查 `ReviewPanel`、驗證 `Merge`、補資訊與待決定 `Triage` |
| 「一次只作用在 PR #N」 | 開著的 `PullRequest.number`。沒有 PR 的框不寫這句 |
| 「↩ 退回實作，讓它重跑」 | 現有 `StepBack`，`Task.line.previous_state` |
| 容器有狀況 | 現有 `GateContainerAlert`（`ContainersResult`） |
| 「第 1 輪 exit 137：記憶體不夠」 | **沒有來源**（`ContainerView` 沒有 exit code）。寫「還沒有資料」 |
| 「這一站花了」 | `StationView.trace.summary`：`rounds`、`tokens`、`duration_ms`；工具呼叫數是 `trace.rounds[].tools` 長度加總。沒有動作紀錄就整行寫「還沒有資料」 |

上一筆、下一筆（`Pager`）：

- 放在頂端一條右邊，`navModel` 之外自己畫。
- 「上一筆 #N」「下一筆 #N」，加「第幾筆 / 共幾筆」。
- 第一筆沒有上一筆，最後一筆沒有下一筆（Requirement 3 第 9、10 條）：**不畫**，不是 disabled。
- 只有一筆：兩個都不畫，只寫「1 / 1」。

邊界條件：

| 情況 | 畫什麼 |
|---|---|
| 編號不是正整數，或找不到 | 「找不到 #<網址裡的字>」，主導覽與頂端照樣顯示（Requirement 3 第 13 條） |
| 任務不在等廠主的框 | 「#N 現在不在等你決定」，連到 `#/task/<編號>`（第 12 條）。沒有 `Pager` |
| 規格關卡 | 核准與退回按鈕旁有文件全文（第 5 條）。文件讀不到，不畫按鈕，寫原因（現有 `SpecGate` 行為） |
| 驗證關卡沒有證據 | 不畫合併按鈕（第 6 條，現有 `Merge` 行為） |
| 送出失敗 | 不顯示成功（不變量 9，現有 `useSend`） |
| 實作、上線、監控 | `Now` 只有一句話與 `StepBack`（不變量 10，現有行為） |

### 6.5 任務詳細頁（塊 4）— Summary Only

兩欄：主欄（路線、各站紀錄、PR 與證據、內文、容器）、側欄（這筆任務、關係、名詞、「↩ 退回上一個標籤」）。頂端一塊加「去做決定 →」。

| 設計稿的欄位 | 從哪來 |
|---|---|
| 路線的八格 | `Task.line.stations`（`visited`、`current`、`not_visited_note`） |
| 路線下的時間線 | `Task.label_events`（現有 `Timeline`）。設計稿那欄白話句子沒有來源，**用「貼上 / 撕掉 標籤名」代替**，這是真資料 |
| 各站紀錄的分頁與表 | `StationTabs`、`StationView.trace.rounds` |
| PR 與證據 | `PullCard` |
| 這筆任務的「等級」旁「改」 | 不畫（範圍不包含） |
| 這筆任務的「花費」 | `traceTotals(stations)`（`detail/summary.ts`） |
| 名詞 | `FactoryPanel` 與 `useGlossary` |
| 「去做決定 →」 | 連到 `#/decide/<編號>`。`Task.place.state` 不是 `waiting` 就不畫（Requirement 4 第 3 條） |
| 「↩ 退回上一個標籤」 | 現有 `StepBack`，每一框都有 |

保留現有全部資訊（Requirement 4 第 6 條）：設計稿沒有位置的現有區塊（`TaskSummary`、`Relations`、`GateContainerAlert`）放側欄下面，不拿掉。

### 6.6 產線頁（塊 5）— Summary Only

三條帶，每條八欄的網格，格子有任務時照設計稿的跨欄。取代 `map/layout.ts` 的絕對座標。

| 設計稿的欄位 | 從哪來 |
|---|---|
| 現況五格 | `StatusRow`：等你決定（`waitingTasks`）、重大（`Task.severity.level`）、工人跑中、排隊、異常（`tasksInBox("異常")`） |
| 「最久 2 天 3 小時」 | `waitingTasks(...)[0].place.since` 與 `Console.now` |
| 「異常 · 容器失敗」副標 | **沒有來源**。只寫「異常」，副標寫「還沒有資料」 |
| 格子的任務 | `tasksInBox`；任務連到 `#/task/<編號>` |
| 格子的「▲N」、筆數、備註 | `Task.severity`、`tasks.length`、`layout.ts` 現有的 `note` |
| 右欄的卡 | `WaitingList`；「處理」連到 `#/decide/<編號>`（Requirement 5 第 2 條） |
| 右欄卡上的 `q.ask`（「核准或退回 design.md」） | `Task.line.waiting` 現有的句子 |
| 右欄卡上的「關聯 3 筆 · 擋住 #119」 | `Relations`（`blocks`、`blocked_by`）。讀不到就「還沒有資料」 |
| 圖例與「已完成 N 筆 →」 | 圖例寫死；N 是 `tasks.filter(state === "closed").length`，連到 `#/done` |
| 右欄上方的黑色提示條（新到的關卡） | 現有 `GateTip` |

拿掉：首頁底部的「關掉的 N 筆」展開與 `StationList` 的關掉清單、`Home` 的 `NewTask` 與 `DispatchButton`。

**產線圖的格寬：** 照設計稿等寬八欄（requirements 第 3 題建議，廠主「全部照建議」）。`console-pipeline` 已定的第 11 條「框的大小固定」因此仍成立；`pipeline-standing` 的「大小有別」不再成立，在塊 5 的 PR 說明裡寫出。

### 6.7 已完成頁（塊 6）— Summary Only

標題列與搜尋、篩選列、脈絡表、右欄「來龍去脈」。

| 設計稿的欄位 | 從哪來 |
|---|---|
| 「37 筆，串成 12 條脈絡」 | `buildThreads` 的輸出（`history/threads.ts`） |
| 搜尋 | 現有 `filterThreads` |
| 篩選列：近 30 天、類型、只看重大、有回頭的 | 類型：現有。其餘三顆沒有現成的篩選：**畫出來，寫「還沒有資料」，不動作**（廠主要沒有資料的格子留位置） |
| 脈絡表的欄 | 任務、類型（`kind_labels`）、路線（`Line.stations` 走過幾站）、PR（`Task.pulls`）、關閉（`Task.closed_at`） |
| 「↩2」回頭次數 | `Line.edges` 裡 `required: false` 或回頭的邊的 `count`。對不到就「還沒有資料」 |
| 「衍生自 #N」 | **沒有來源**，不畫標記，欄位位置留著（`README` 已說明要先定記法，不在這一筆） |
| 「載入更多」 | **沒有分頁來源**。不畫 |
| 右欄來龍去脈 | 現有 `Context` |

### 6.8 驗證站證據（塊 7）— Summary Only

驗證站對每一頁產出兩張圖：設計稿一張、實際畫面一張，並排。設計稿的圖由 `docs/design/ui-remap/design/*.dc.html` 在驗證站的瀏覽器裡截。`support.js` 不在 repo 裡，設計稿不連外部資源失敗的話，這一塊停下來回報，**不改設計稿**。

## 7. Data Models

**不新增、不改。** 全部欄位來自第 6 節列的現有型別。`Console`、`Task`、`Line`、`PullRequest`、`Relations`、`ContainersResult` 都不動。

新增的只有前端內部的型別：

| 型別 | 欄位 |
|---|---|
| `Route` 的 `decide` | `number: number \| null`、`raw: string` |
| `Neighbours` | `index: number \| null`、`total: number`、`prev: Task \| null`、`next: Task \| null` |

## 8. System Flows

| 流程 | 走法 |
|---|---|
| 點主導覽「等你決定」 | 連結 `#/decide/<等最久的編號>` → `hashchange` → `parseRoute` → `App` 畫決定頁。不重新載入 |
| 在決定頁按核准 | 現有 `ApprovalBar` → `POST` 動作路由 → GitHub 事件。成功才顯示成功 |
| 按「下一筆」 | 連結 `#/decide/<下一筆的編號>`。不送事件 |
| 瀏覽器上一頁 | hash 換回去，主導覽標回那一頁（Requirement 8 第 6 條） |
| 在手機寬度打開 `#/decide/<n>` | `isMobile` 分支先擋掉，畫手機首頁。手機外殼不在這一筆 |

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| 純函式 | `parseRoute` 的 `decide`（正常、非正整數、壞的百分比編碼）；`decisionQueue` 順序與 `sortInBox` 一致；`neighbours`（第一筆、最後一筆、只有一筆、不在清單）；`navCount`（0、1、99、100）；`navModel` 每個路由 |
| 元件 | 沒有 `aside.shell-side`；頂端一條有七樣；`aria-current`；亮暗切換不打 API；兩個按鈕只出現一次 |
| 決定頁 | 五種框各畫對應的按鈕；規格關卡有全文；驗證關卡沒證據沒有合併；上一筆下一筆的有無；找不到、不在等的框 |
| 不變量 | 沒有任何新按鈕打 API；「處理」、導覽、上一筆下一筆都只是 `<a>` |
| 初始資料 | `seed/` 裡開著且等廠主的任務至少三筆。**從 `seed/` 讀出來比**，不寫死筆數（`docs/tech-spec.md` 測試慣例）。現有的 `seed/standing.json` 的 `waiting_min` 已經保證，測試只是不讓它被改掉 |
| 既有測試 | `aside.shell-side` 的斷言（`App.test.tsx`、`Shell.test.tsx` 等）跟著外殼改 |
| 指令 | `npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 都要過（Requirement 8 第 5 條） |
| 驗證站 | 塊 7 的並排截圖。容許清單照現有 `contract.json`，**這一筆不新增**：`.age-badge` 已在裡面，更新時間在 seed 模式是固定的 |

## 10. Integration & Migration Notes

- 上線順序就是第 3 節的順序：1 → 2 → 3 → 4、5、6 → 7。
- 4、5、6 互相獨立，可以並行。
- 沒有資料遷移，沒有伺服器改動，不需要重啟之外的動作。
- **不登記 `preview.scenarios`**：這一筆沒有新增造情境的方法。決定頁用現有 seed 就開得到。

## 11. Open Questions / Risks

**要廠主回答**

| # | 問題 | 我的建議 |
|---|---|---|
| 1 | 主導覽「等你決定」連到**等最久**的那一筆（Requirement 2 第 9 條），而決定頁的上一筆、下一筆依**右欄清單的順序**（重大優先，再依等待時間，Requirement 3 第 8 條）。兩個順序不同時，點進去的那一筆可能不是「1 / N」 | 照現在寫的做，不改 requirements。「第幾筆 / 共幾筆」照清單順序算，所以可能落在中間。要一致的話，改 requirements 第 2 條第 9 款成「清單的第一筆」 |
| 2 | 設計稿的頂端是一條平的，沒有地方放「開新任務」的表單與派工結果。這份設計把它們放在**頂端下面展開的面板**。設計稿沒畫這個 | 同意面板。另一個做法是開對話框，會蓋住畫面 |
| 3 | 頂端的「更新時間」：首頁會每 30 秒重讀，其他頁不會。其他頁寫「HH:MM 更新」，不寫「每 N 秒重讀」。這與設計稿四張都寫「每 30 秒重讀」不一樣 | 照這份設計。寫了不會重讀的重讀間隔是假資訊（不變量 4 的精神） |
| 4 | 已完成頁篩選列的「近 30 天」「只看重大」「有回頭的」三顆沒有現成的篩選。這份設計把它們畫出來但不動作，寫「還沒有資料」 | 同意。要它們真的動，是另一筆任務 |

**風險**

| 風險 | 影響 | 處理 |
|---|---|---|
| 產線圖從絕對座標改成八欄網格，是這一筆最大的一塊 | 現有圖的測試與樣式要重寫 | 塊 5 單獨一筆子任務，出事只退這一塊 |
| 設計稿的檔案開頭是 `<script src="./support.js">`，repo 裡沒有 `support.js` | 驗證站可能截不到設計稿 | 塊 7 遇到就停下來回報，不改設計稿 |
| 塊 3 到塊 4 之間，決定的按鈕在兩頁各有一份 | 短時間不一致 | 每個按鈕一次仍只作用一筆，不違反不變量 5。塊 4 緊接著拿掉 |
| 窄視窗的頂端一條放七樣東西 | 換行後高度可能很高 | Requirement 1 第 3 條要換行不捲動，塊 7 的證據看得到 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1 不畫側欄 | 6.3 外殼 |
| R1.2 頂端同一條 | 6.3 欄位表 |
| R1.3 順序與設計稿一致、窄視窗換行 | 6.3 其他 |
| R1.4 亮暗切換在最右邊 | 6.3 欄位表 |
| R1.5 只改色彩、存 `localStorage`、不送事件 | 6.3 其他 |
| R1.6 沒有憑證的字 | 6.3 欄位表（憑證標記） |
| R1.7 兩個按鈕只在頂端 | 6.3 面板、6.6 拿掉 |
| R2.1 三格連到頁 | 6.1、6.2 |
| R2.2 筆數 | 6.3 欄位表 |
| R2.3 0 不畫標 | 6.1 邊界 |
| R2.4 99+ | 6.1 邊界 |
| R2.5 `aria-current` | 6.2、6.3 |
| R2.6 決定頁標「等你決定」 | 6.2 |
| R2.7 詳細頁不標 | 6.2 |
| R2.8 不重新載入 | 8 System Flows |
| R2.9 等最久那一筆 | 6.1 `oldestWaiting` |
| R2.10 沒有任務在等 | 6.1 連結規則、6.4 邊界 |
| R2.11 第四格「規格」 | 6.2 |
| R2.12 規格頁標「規格」 | 6.2 |
| R3.1 `#/decide/<編號>` | 6.1 |
| R3.2 三欄 | 6.4 |
| R3.3 五種框 | 6.4 邊界 |
| R3.4 右欄按鈕與現在一致 | 6.4 右欄 |
| R3.5 規格全文 | 6.4 邊界 |
| R3.6 沒證據不畫合併 | 6.4 邊界 |
| R3.7 上一筆下一筆與幾筆 | 6.4 `Pager` |
| R3.8 依清單順序 | 6.1 `decisionQueue` |
| R3.9 第一筆沒有上一筆 | 6.4 `Pager` |
| R3.10 最後一筆沒有下一筆 | 6.4 `Pager` |
| R3.11 麵包屑 | 6.2 |
| R3.12 不在等廠主的框 | 6.4 邊界 |
| R3.13 找不到 | 6.4 邊界 |
| R3.14 一次一筆一道一個 PR | 6.4 右欄（現有元件）、9 不變量 |
| R4.1 照設計稿排 | 6.5 |
| R4.2 去做決定 | 6.5 |
| R4.3 不在等就不畫 | 6.5 |
| R4.4 退回上一個標籤 | 6.5 |
| R4.5 麵包屑 | 6.2 |
| R4.6 保留現有資訊 | 6.5 末段 |
| R4.7 不再有四種按鈕 | 6.5、5 File Structure（`DetailPage`） |
| R5.1 照 `Main` 排 | 6.6 |
| R5.2 「處理」連決定頁 | 6.6 欄位表 |
| R5.3 圖例與已完成 N 筆 | 6.6 欄位表 |
| R5.4 拿掉關掉清單 | 6.6 拿掉 |
| R5.5 照 `History` 排 | 6.7 |
| R5.6 每列連詳細頁 | 6.7 脈絡表（現有 `ThreadTable`） |
| R6.1 每個區塊有位置 | 6.3 至 6.7 的「還沒有資料」列 |
| R6.2 寫「還沒有資料」 | 同上 |
| R6.3 不編內容 | 同上，與第 2 節 Non-Goals |
| R6.4 不新增型別欄位介面 | 第 7 節 |
| R7.1 預覽畫得出四頁 | 9 初始資料 |
| R7.2 至少三筆等廠主 | 9 初始資料 |
| R7.3 合成的 | 9 初始資料（不動 `seed/`） |
| R7.4 容許清單 | 9 驗證站 |
| R7.5 每頁一組並排 | 6.8 |
| R8.1 不新增改任務的按鈕 | 2 Non-Goals、9 不變量 |
| R8.2 三站只有退回 | 6.4 邊界 |
| R8.3 失敗不顯示成功 | 6.4 邊界 |
| R8.4 前端不持有憑證 | 第 4 節資安 |
| R8.5 四個指令 | 9 指令 |
| R8.6 上一頁 | 8 System Flows |

**反向檢查**：第 6 節每一塊都至少對到一條驗收條件。6.8 對 R7.4、R7.5；6.1 對 R2、R3。沒有在做沒人要的塊。
