# 設計文件 — status-cells-subtitle

來源任務：#427。需求見 `requirements.md`（已核准）。

## 1. Overview

產線頁「狀態」五格改成一行標題、一行副標。副標寫最久那一筆或異常原因，可點的直接換頁。

改動集中在前端：`src/web/standing/StatusRow.tsx` 重寫，副標的計算抽成一支純函式。server 的型別與路由不動。另外改 `CONTEXT.md`（縮寫、狀態區塊說明、學習順序），並在異常那一格接上 #416 的問號。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 五格兩行排版，四格副標可點 | 重大的副標可點（requirements 不包含） |
| 異常三種原因縮寫、各自可點 | 改異常的判定條件（requirements 不包含） |
| 縮寫進 `CONTEXT.md`、前情知識頁、異常問號 | 手機首頁、問號視窗本身的樣式（requirements 不包含） |
| 進行中的時間兩種來源、兩句話 | 新增任何會改動狀態的動作（R8） |

## 3. Boundary Commitments

| # | Boundary | 一句話 | 依賴 |
|---|---|---|---|
| 1 | 副標計算 | 純函式：吃任務、容器、現在時間，吐五格的標題、副標、點擊目標 | 無 |
| 2 | 五格畫面 | `StatusRow` 改排版，接容器讀取，加樣式 | 1 |
| 3 | 說明內容 | `CONTEXT.md` 加三個縮寫、改「狀態」區塊說明、前情知識頁多一課 | 2（文字要與畫面一致） |
| 4 | 異常問號 | 異常標題旁接 `HelpButton`，開「狀態」區塊說明 | 2、#420（`HelpButton` 還沒合併） |

## 4. Architecture

```mermaid
flowchart LR
  poll["/api/poll 的 tasks 與 now"] --> calc["副標計算"]
  cont["/api/containers/:編號"] --> hook["進行中的容器讀取"]
  hook --> calc
  calc --> row["StatusRow"]
  ctx["CONTEXT.md"] --> help["/api/block-help"]
  help --> q["異常的小問號"]
  row --> q
```

| 圖上的塊 | 說明 |
|---|---|
| 副標計算 | 無副作用，不讀時鐘，時間一律用 poll 帶來的 `now` |
| 進行中的容器讀取 | 只對「進行中」的任務各問一次既有的容器路由 |
| 小問號 | 只接 #416 做好的元件，不自己寫視窗 |

點副標只是改 `window.location.hash`（用 `<a href>`），沒有任何請求（R8.1）。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/web/standing/cells.ts` | 新增。副標計算 | 1 |
| `src/web/standing/cells.test.ts` | 新增 | 1 |
| `src/web/standing/useRunningContainers.ts` | 新增。對進行中的任務讀容器 | 2 |
| `src/web/standing/StatusRow.tsx` | 改 | 2 |
| `src/web/standing/standing.test.tsx` | 改 | 2 |
| `src/web/styles.css` | 改。副標、底線、灰字、換行 | 2 |
| `seed/` | 視 `npm run seed:verify` 結果補：三種異常各一筆、進行中有容器與沒容器各一筆 | 2 |
| `CONTEXT.md` | 改。「這個產品」加縮寫名詞、改「狀態」區塊說明、學習順序加一課 | 3 |
| `src/web/standing/StatusRow.tsx` | 再改。異常標題旁放 `HelpButton` | 4 |

第 4 塊不新增檔案。`contract.json` 不動：沒有新增預覽情境的方法，只靠 seed 的資料。

## 6. Components & Interfaces

### 6.1 副標計算（Full Block）

`cells.ts` 匯出一個函式，輸入與輸出如下。

輸入：`tasks: Task[]`、`now: string`、`containers: Map<number, string | null>`。`containers` 的值是那一筆任務最早的 running 容器的 `started_at`；沒有容器、讀不到、沒有開始時間都放 `null`，或不放這個鍵。

輸出：五格，順序待決定、重大、進行中、待派工、異常。每格：

| 欄位 | 型別 | 說明 |
|---|---|---|
| `key` | `"waiting" \| "major" \| "running" \| "queued" \| "anomaly"` | 格 |
| `title` | `string` | 「<格名> n 筆」 |
| `sub` | `SubPart[]` | 副標的片段。每片段有 `text`、`href: string \| null` |

邊界條件：

| 情況 | 結果 | 對到 |
|---|---|---|
| 筆數 0 | 副標一片段「沒有」，`href` 是 `null` | R1.3、R6.7 |
| 待決定：這批都沒有 `place.since` | 「沒有等待時間」，`href` 是 `null` | R2.4 |
| 待決定：最久的一筆 | `compareSince` 排第一，等待時間相同取編號小的（`compareSince` 已以編號收尾） | R2.2、R2.5 |
| 待決定點擊 | `#/decide/<編號>` | R2.3 |
| 進行中：每一筆的時間 | 有容器開始時間用它，否則用 `place.since`；兩個都沒有的那一筆不參與 | R3.3 |
| 進行中：最久那一筆 | 時間最長；相同取編號小的。副標用那一筆所用來源的那一句 | R3.1、R3.2、R3.3 |
| 進行中：全部取不到 | 「沒有時間」，`href` 是 `null` | R3.5 |
| 進行中點擊 | `#/task/<編號>` | R3.4 |
| 待派工 | 時間從 `place.since` 算；點擊 `#/task/<編號>`；全部沒有時「沒有等待時間」 | R4.1–R4.3 |
| 重大 | 「<k> 筆待決定」，`href` 一律 `null`。k 是重大任務裡 `place.state === "waiting"` 的筆數。重大的筆數沿用現在的算法 | R5.1–R5.3 |
| 異常：標題筆數 | `tasksInBox(tasks, "異常")` 的長度 | R6.1 |
| 異常：原因 | 見下表。一筆任務可以落在多個原因下 | R6.2、R6.6 |
| 異常：每個原因的點擊 | 該原因裡等級最高那一筆的 `#/task/<編號>`；等級相同取編號小的；沒標等級排最後（`compareSeverity` 加編號） | R6.4、R6.5 |
| 異常：副標 | 依序（多標、多PR、表外）列出有任務的原因，每個「<縮寫> <n> 筆」 | R6.3 |

異常原因怎麼從任務判：

| 縮寫 | 判法（只讀既有欄位） |
|---|---|
| 多標 | `task.status_labels.length >= 2` |
| 多PR | `task.pulls.length >= 2` |
| 表外 | `task.line.unknown_labels.length > 0`。若任務在異常框、卻上面三條都不成立，也算表外（`place.ts` 的 `boxOf` 唯一剩下的路） |

三種縮寫的字串只寫在 `cells.ts` 一處，說明文字不寫在前端（R7.4）：前端只放縮寫本身，意思在 `CONTEXT.md`。

進行中的兩句話是兩個常數字串，數字之外的字不同：

| 來源 | 句子 |
|---|---|
| 容器開始時間 | 「最久已執行 <時間>（從容器開始算）」 |
| 貼標籤時間 | 「最久已在這站 <時間>（從貼標籤算，讀不到容器）」 |

時間的格式照現有 `AgeBadge` 的分、小時、天，但不帶「已等」二字，由 `cells.ts` 自己組句。讀不懂的時間（`NaN`）當成沒有時間。

### 6.2 五格畫面（Full Block）

畫面每一個欄位從哪裡來（4.4）：

| 畫面欄位 | 從哪裡來 |
|---|---|
| 五格的標題與副標、`href` | 6.1 的輸出。已有 |
| 待決定的筆數與最久那一筆 | `waitingTasks(tasks)`（`PipelineMap.tsx`）。已有 |
| 待決定最久那一筆的等待時間 | `Task.place.since`。已有 |
| 重大的筆數、其中等廠主的筆數 | `Task.severity.level` 與 `Task.place.state`。已有 |
| 進行中與待派工的任務 | `Task.place.state`。已有 |
| 進行中的貼標籤時間 | `Task.place.since`。已有 |
| 進行中的容器開始時間 | `ContainerView.started_at`（`src/shared/model.ts`），經 `fetchContainers(number)`（`src/web/api.ts`）。已有 |
| 異常的原因 | `Task.status_labels`、`Task.pulls`、`Task.line.unknown_labels`。已有 |
| 異常的等級排序 | `Task.severity`、`compareSeverity`。已有 |
| 現在時間 | `StatusRow` 的 `now` 參數，來自 `PollResponse.now`。已有 |
| 「可能少算」 | 既有的 `gaps` 參數，搬到待決定的標題旁，判定不變 |

所有欄位都已存在，第 5 節沒有新的介面要列。

`useRunningContainers(tasks)`：對每一筆「進行中」的任務呼叫 `fetchContainers`，回 `Map<編號, 開始時間 | null>`。

| 情況 | 行為 |
|---|---|
| 讀到 `ok` | 取該任務 `state === "running"` 的容器中最早的 `started_at`；沒有就 `null` |
| `unreadable` 或請求失敗 | 該任務放 `null`（落到貼標籤的那一句），不顯示猜測的時間（R8.3） |
| 還沒回來 | 該任務放 `null`。回來後更新 |
| 任務離開進行中 | 丟掉那一筆，晚到的回應不採用 |
| 重讀 | 跟著 `now` 變（poll 每 30 秒）才重讀，不另開計時器 |

讀取任務的來源整個失敗時，「狀態」那一區照現在 `gaps` 與載入失敗的方式顯示，副標不顯示時間（R8.3）。

可點的副標用 `<a href>`：天生可聚焦、Enter 開啟（R1.5）。樣式：可點加底線與藍字；不可點灰字、不加底線。副標用 `overflow-wrap`，不設 `text-overflow`（R1.4）。

### 6.3 說明內容（Summary Only）

在 `CONTEXT.md`「這個產品」加三個名詞條目：多標、多PR、表外，各寫意思與對應的判法。「區塊說明 › 狀態」改成五格名稱用「進行中」、副標可點、不再寫「純顯示，沒有按鈕」，並列出三個縮寫。「學習順序」加一課，放在「待決定」那一族附近，並讓「狀態」的「想了解更多」可指向它。`parseBlockHelp` 與 `coverage.test.ts` 照現有規則讀，不改程式。

### 6.4 異常問號（Summary Only）

#420 合併後有 `HelpButton`。異常標題旁放一顆，區塊名稱給「狀態」，開的視窗就是「狀態」那條說明，含三個縮寫。「狀態」區的標題旁本來就會有一顆（#416 第 4.2 塊）；兩顆開同一條，異常旁那一顆是就近查縮寫用。

## 7. Data Models

不新增資料模型，不改 `src/shared/model.ts`。`cells.ts` 的輸入輸出是前端內部型別（6.1）。

## 8. System Flows

```mermaid
sequenceDiagram
  participant P as 首頁 poll
  participant S as StatusRow
  participant H as 容器讀取
  participant C as 副標計算
  P->>S: tasks 與 now
  S->>H: 進行中的任務編號
  H-->>S: 開始時間（或空）
  S->>C: tasks、now、開始時間
  C-->>S: 五格
  S->>S: 畫標題與副標
```

廠主點副標：瀏覽器改 hash，路由切到 `#/decide/<n>` 或 `#/task/<n>`，不送請求。

## 9. Testing Strategy

| 層 | 驗什麼 |
|---|---|
| `cells.test.ts` | 每格的標題與副標；0 筆；最久那一筆與編號收尾；進行中兩句話各一次、混合來源取最長；沒有時間；重大不可點；異常三個原因、一筆多原因各算一次、點擊取最高等級、沒標等級排最後 |
| `standing.test.tsx` | 五格各兩行；可點的是 `<a>` 且 `href` 對；重大與「沒有」不是連結；容器讀取失敗時畫貼標籤那一句；Enter 開啟；`gaps` 有 `specs` 時出現「可能少算」 |
| 前端不送請求 | 測試中攔 `fetch`，點副標後沒有新的非 GET 請求（R8.1） |
| `CONTEXT.md` | 既有 `blockHelp.test.ts` 與 `coverage.test.ts` 讀真正的檔案；加測試確認三個縮寫在 `CONTEXT.md` 找得到 |
| 前端沒有說明文字 | 測試確認前端原始碼只有縮寫字串，意思只在 `CONTEXT.md`（R7.4） |
| 證據 | 驗證站在預覽錄產線頁：五格兩行，點待決定副標到決定頁，點進行中副標到任務頁，點異常縮寫到任務頁，點問號開視窗 |

測試的筆數從 `seed/` 讀，不寫死（見 `docs/tech-spec.md` 測試慣例）。

## 10. Integration & Migration Notes

順序：1 → 2 → 3，第 4 塊等 2 與 #420。每一塊合併後 `npm test` 與 `npm run build` 都要綠。

| 塊 | 合併後 CI 的狀況 |
|---|---|
| 1 | 只新增模組與測試，沒有人用它。綠 |
| 2 | `StatusRow` 用它。既有 `standing.test.tsx` 要跟著改，同一塊內處理 |
| 3 | 只改 `CONTEXT.md`。既有的區塊說明測試仍通過 |
| 4 | 要有 `HelpButton`，所以排在 #420 之後 |

不需要資料遷移。

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| 縮寫與廠主的傾向不同 | 廠主在任務上的原話是「我先回縮寫: 多狀態 多PR 例外　我傾向這樣」。requirements（已核准）寫的是「多標、多PR、表外」。這份設計照 requirements 寫，沒有自行改字。字只在 `cells.ts` 與 `CONTEXT.md` 兩處，要改成本低；請廠主在任務上確認用哪一組 |
| 進行中要問 N 次容器路由 | 進行中的任務通常不多。若很多，可改成一支彙總路由，那是另一筆任務 |
| 「表外」與 `place.ts` 的判法可能對不齊 | `line.unknown_labels` 與 `boxOf` 的 `nodeOf` 判法不是同一個欄位。6.1 加了保底（在異常框卻沒原因就算表外），並用測試確認「異常框裡每一筆都落在至少一個原因」 |
| `seed/` 可能缺情境 | 預覽要有三種異常與兩種進行中來源才錄得到。第 2 塊先跑 `npm run seed:verify`，缺的補在 seed |
| #420 還沒合併 | 第 4 塊 `--blocked-by` #420 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1、R1.2 | 6.1 輸出的 `title`；6.2 畫五格 |
| R1.3 | 6.1 邊界條件「筆數 0」 |
| R1.4、R1.5 | 6.2 樣式與 `<a href>` |
| R2.1 | 6.1 待決定，用 `waitingTasks` |
| R2.2、R2.3、R2.4、R2.5 | 6.1 待決定各列 |
| R3.1、R3.2、R3.3、R3.5 | 6.1 進行中各列；6.2 `useRunningContainers` |
| R3.4 | 6.1 進行中點擊 |
| R4.1、R4.2、R4.3 | 6.1 待派工 |
| R5.1、R5.2、R5.3 | 6.1 重大 |
| R6.1 | 6.1 異常標題筆數 |
| R6.2 | 6.1 異常原因表 |
| R6.3、R6.4、R6.5、R6.6、R6.7 | 6.1 異常各列 |
| R7.1 | 6.4 異常問號 |
| R7.2、R7.3 | 6.3 說明內容 |
| R7.4 | 6.1 末段（前端只放縮寫）；9 測試 |
| R8.1、R8.2 | 6.2（`<a href>`）；6.1（一次一個 `href`）；9 測試 |
| R8.3 | 6.2 `useRunningContainers` 與載入失敗 |

反過來：6.1 到 6.4 每一塊都對得到上面的條目，沒有沒人要的塊。
