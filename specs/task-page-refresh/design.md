# 設計文件 — task-page-refresh

## 1. Overview

任務頁（`#/task/N`）與決定頁（`#/decide/N`）現在只用打開控制台那一次讀到的任務清單（`useLoad` 的 `ready.tasks`），之後不再更新。首頁每 30 秒用 `usePoll` 重讀，所以首頁看到的比任務頁新。

這一筆讓兩頁也吃 `usePoll` 的輸出，並讓輸入框裡的字不被洗掉。不新增任何會改 GitHub 的動作。

## 2. Goals / Non-Goals

| | |
|---|---|
| Goals | 兩頁開著時定期重讀；重讀後狀態與所在框更新；重讀之後才出現的任務找得到；輸入框的字與焦點不丟；預覽造得出這兩種情況 |
| Non-Goals | 已完成頁、規格書頁、學習頁、手機版的重讀；任務頁其他區塊（經過、PR、container、相關）的讀取方式；改輪詢間隔；重讀失敗的新提示（理由見 requirements 的「不包含」） |

## 3. Boundary Commitments

| # | Boundary | 一句話 |
|---|---|---|
| 1 | 初始資料與預覽情境 | 讓預覽造得出「重讀之後才出現的任務」，並登記情境 |
| 2 | 兩頁接上重讀 | `usePoll` 多一個「馬上讀」的入口；`App.tsx` 讓兩頁吃重讀的清單與時鐘；兩頁在「還沒讀完」時寫讀取中 |

第 1 塊先做。第 2 塊的畫面證據要靠它的初始資料。

## 4. Architecture

```mermaid
flowchart LR
  A[useLoad<br/>打開那一次] --> B[App]
  C[usePoll<br/>每 30 秒] --> B
  B --> D[首頁]
  B --> E[任務頁]
  B --> F[決定頁]
```

| 節點 | 說明 |
|---|---|
| useLoad | 只負責打開那一次，不變 |
| usePoll | 現在首頁、任務頁、決定頁共用同一個，不是各起一個 |
| App | 三頁都用「`poll.tasks`，沒有就用 `ready.tasks`」 |

**共用同一個 `usePoll` 是關鍵。** 從首頁點進任務頁時，`active` 一直是真的，hook 的資料留著，所以首頁看到的那筆任務任務頁一定也有。不會在換頁時丟掉資料再等 30 秒。

## 5. File Structure Plan

| 檔案 | 動作 | 塊 |
|---|---|---|
| `src/web/poll/usePoll.ts` | 改：多 `readAtOnce` 輸入與 `polled` 輸出 | 2 |
| `src/web/App.tsx` | 改：`onHome` 之外加 `polling`；兩頁用重讀的清單與時鐘 | 2 |
| `src/web/detail/DetailPage.tsx` | 改：多 `loading` 屬性，找不到的分支先看它 | 2 |
| `src/web/decide/DecidePage.tsx` | 改：同上 | 2 |
| `seed/issues.json` | 改：加一筆帶 `hidden_until` 的任務 | 1 |
| `seed/poll/task-refresh.json` | 新增：變化檔 | 1 |
| `src/server/source/seed.ts`、`src/server/poll/overlay.ts` | 改：略過隱藏的任務；變化檔列到時加回來 | 1 |
| `scripts/seed-verify.mjs`、`scripts/seed-verify.test.mjs` | 改：檢查新變化檔 | 1 |
| `.factory/contract.json` | 改：`preview.scenarios` 加一條 | 1 |
| 各自的 `*.test.ts(x)` | 新增或改 | 1、2 |

## 6. Components & Interfaces

### 6.1 `usePoll` 多兩格（Boundary 2）— Full Block

| | 現在 | 改成 |
|---|---|---|
| 輸入 | `active`、`info`、`search` | 加 `readAtOnce?: boolean` |
| 輸出 | `status`、`tasks`、`gaps`、`stale`、`lastOk`、`intervalMs` | 加 `polled: boolean` |

| 規則 | 說明 |
|---|---|
| `polled` | 這個 hook 的生命期內，有過至少一次成功的重讀。就是 `data !== null` |
| `readAtOnce` | 只在 effect 起頭讀一次：為真就馬上 `run()`，不等一個間隔。**不放進 effect 的依賴**，不然它一變就會取消排程重來 |
| 起頭的判斷 | 現有的 `leftHome` 分支已經是「馬上讀」。新的條件是 `leftHome.current \|\| readAtOnce` |
| 其他 | 失敗不動 `tasks`、只記 `stale`、請求結束才排下一次、同時只一個請求，全部照舊 |

邊界條件：

| 情況 | 結果 |
|---|---|
| `readAtOnce` 為真但 `info` 是 `null` | 不讀（`ready` 還沒成立），跟現在一樣 |
| 第一次馬上讀失敗 | `polled` 仍是 `false`，`stale` 有值。呼叫端靠 `stale` 區分「還在讀」與「讀不到」 |
| 預覽的 seed 模式 | `step` 照舊每次加一，`seed-poll-script` 照舊帶過去 |

欄位來源：兩格都是 `usePoll` 自己的狀態，不碰別的介面。

### 6.2 `App.tsx` 接線（Boundary 2）— Full Block

| 欄位／行為 | 從哪來 |
|---|---|
| `polling` | 新增，`ready !== null && !isMobile && route.page` 是 `home`、`task`、`decide` 其中之一。`onHome` 保留，給只屬於首頁的東西用 |
| `usePoll({ active: polling, … })` | 原本是 `active: onHome` |
| `readAtOnce` | `route.page` 是 `task` 或 `decide`，且網址的編號不在 `ready.tasks` 裡 |
| `clockNow` | 原本 `useClock(poll.lastOk, onHome, speed)`，改成 `polling`，讓兩頁的「等了多久」跟著走 |
| 兩頁的 `tasks` | `poll.tasks ?? state.tasks`，同時給 `Shell` 的 `tasks`（導覽列的數字） |
| 兩頁的 `now` | `clockNow`，原本是 `state.info.now` |
| 給兩頁的 `loading` | `!poll.polled && poll.stale === null`，只在「編號不在清單裡」時才有意義，頁面自己判斷 |

不動：

| | 理由 |
|---|---|
| `useGateWatch` | 它在非首頁自己讀 `/api/poll`。兩頁開著時會有兩個每 30 秒的請求。server 有讀取快取（`specs/github-read-cache/`），先不改，見第 11 節 |
| 其他頁（已完成、規格書、學習）、手機版 | 不在範圍 |
| 首頁的 `homeTasks`、`gaps` | 首頁行為不變 |

**輸入框不丟字的做法：不重掛。** `DecideRoute` 與 `TaskRoute` 在 `App` 裡是同一個位置的同一個元件；`tasks` 換成新陣列只會讓它們重畫，不會重掛，輸入框自己的 `useState`、焦點、游標都留著。這一塊要守的是：**不加任何會讓它們重掛的 `key`，也不在頁面外面包一層隨資料變的元件。**

### 6.3 兩頁的「還沒讀完」（Boundary 2）— Full Block

兩頁各多一個 `loading?: boolean`（預設 `false`）。

| 判斷（找不到那個分支裡） | 畫什麼 |
|---|---|
| 編號在清單裡 | 照畫，不看 `loading` |
| 編號不在，`loading` 為真 | `讀取中`，不帶 `role="alert"`。DetailPage 的外框 `data-detail="loading"`；DecidePage 是 `data-decide="loading"` |
| 編號不在，`loading` 為假 | 現有的 `找不到 #<編號>` |

決定頁的其他分支不動：不帶編號而沒有任何任務在等 → `無`；已不是待決定 → 說明並保留連到任務頁的連結（Requirement 4 第 3 條就是這個現有分支，這一筆不重寫它，只靠它被重讀餵到新資料）。

欄位來源（兩頁畫的欄位都不新增）：

| 畫面欄位 | 來源 |
|---|---|
| 任務的狀態、所在框、`status_labels`、`kind_labels`、`severity` | `Task`（`src/shared/model.ts`），來自 `/api/poll` 的 `tasks` |
| 「目前」內容 | `Now.tsx` 依 `Task.state` 與 `Task.place` 畫，已有 |
| 等了多久 | `AgeBadge`，`now` 與 `Task.place.since` |

`/api/poll` 回的 `tasks` 型別與打開那一次同為 `Task[]`（`PollResponse`），任務頁畫的 `line`、`pulls`、`body` 都在其中。見第 11 節。

任務頁沒有輸入框（輸入框都在決定頁的 `Now`、`Triage`、`Review` 裡），所以 Requirement 3 第 3、4 條在任務頁是空集合，在決定頁由「已不是待決定就換成說明」滿足：輸入框隨整個分支卸載，所以第 4 條的「變回來不還原」自然成立。

### 6.4 初始資料與預覽情境（Boundary 1）— Summary Only

兩件事：

1. 新增一筆打開時不存在的任務。`seed/issues.json` 的那一筆帶 `hidden_until: "task-refresh"`；seed 來源讀的時候略過它。新變化檔 `seed/poll/task-refresh.json` 列出它並標 `reveal: true`，`overlay.ts` 的 `applyChange` 在套用時把它加回來。同一個變化檔也換一筆既有任務的標籤，讓「狀態在重讀之後改變」與「新任務出現」在同一個劇本的第一次重讀就同時發生。編號不撞既有的，標題與標籤要讓它出現在首頁產線圖上。
2. 登記 `preview.scenarios`：名稱「重讀之後出現新任務、換了狀態」，`how` 是 seed 模式網址加 `?seed-poll-ms=2000&seed-poll-script=change:task-refresh`，`from` 是 `specs/task-page-refresh/`。

已經有、不用再加的：`change:change` 讓 #109 換狀態；`change:clear` 讓沒有任務在等你。決定頁「已不是待決定」靠 `change:clear`，驗證站直接用。

不帶 `hidden_until` 的任務與現有的預設預覽、其他情境完全不變。

## 7. Data Models

不新增持久資料。

| 型別 | 變動 |
|---|---|
| `PollView`（`usePoll.ts`） | 加 `polled: boolean` |
| `Change.issues[]`（`overlay.ts`） | 加選填 `reveal?: boolean` |
| `seed/issues.json` 一筆 | 加選填 `hidden_until?: string` |

## 8. System Flows

```mermaid
sequenceDiagram
  participant H as 首頁
  participant P as usePoll
  participant T as 任務頁
  H->>P: 每 30 秒重讀
  P-->>H: 新清單，多一筆 N
  H->>T: 點 N
  T->>P: 取 poll.tasks
  P-->>T: 有 N
```

| 步驟 | 說明 |
|---|---|
| 打開網址直接進任務頁、編號不在清單 | `readAtOnce` 為真，馬上讀；回來之前寫讀取中；回來之後有就畫，沒有寫找不到 |
| 讀失敗 | `stale` 有值，`loading` 轉假；清單是上一次成功的，編號仍不在就寫找不到 |
| 離開兩頁、也不是首頁 | `polling` 轉假，effect 清理：停排程、中止請求 |

## 9. Testing Strategy

| 層 | 驗什麼 |
|---|---|
| `usePoll.test.tsx` | `readAtOnce` 為真時第一次請求不等間隔；為假時等；`polled` 在第一次成功前後；失敗時 `polled` 仍假、`stale` 有值；改 `readAtOnce` 不重啟排程 |
| `App.test.tsx` | 首頁重讀到新任務，換到任務頁（hash）時找得到，不寫找不到；已在的任務重讀後換標籤，任務頁顯示新標籤；離開兩頁後不再發請求；重讀不送 POST（requirement 1 第 6 條） |
| `DecidePage.test.tsx`、`DetailPage.test.tsx` | `loading` 的三種分支 |
| 決定頁 | 在輸入框打字、換 `tasks` 陣列重畫，字還在、焦點還在 |
| 原始碼檢查 | 兩頁的路由沒有隨資料變的 `key` |
| seed | `seed:verify` 檢查新變化檔：存在、合法、`reveal` 的編號在 `issues.json`、套用前不在清單、套用後在清單 |
| 驗證站證據 | 預覽用新情境：從首頁點重讀後出現的任務，任務頁不寫找不到；開著任務頁等一次重讀，狀態文字換掉；在決定頁打字、等一次重讀，字與焦點還在；用 `change:clear` 看決定頁換成說明與連結 |

## 10. Integration & Migration Notes

先做第 1 塊（只加資料與檢查，沒有畫面），再做第 2 塊。兩塊各自合併後 CI 都綠：第 1 塊新增的任務被略過、不影響既有測試與預設預覽。沒有 migration。

## 11. Open Questions / Risks

| # | 風險 | 處理 |
|---|---|---|
| 1 | `/api/poll` 的 `PollResponse.tasks` 型別是 `Task[]`，與打開那一次同形；輪詢只是不讀關係（`light-read.ts`）。關係仍由 `useLoad` 的串流給，不在這一筆動 | 已對照型別確認。實作時若發現某一欄兩邊不同，寫 `_偏離原計畫_` |
| 2 | 兩頁開著時，`usePoll` 與 `useGateWatch` 各讀一次 `/api/poll` | 先不合併。有讀取快取擋著。外迴圈若看到額度問題再開任務 |
| 3 | 讀失敗後編號不在清單，寫「找不到」其實是「沒讀到」 | requirements 第 2 條第 2 點要的就是這樣；不加失敗提示是 requirements 範圍已排除的事 |

沒有要廠主回答的事。

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1 以首頁間隔重讀 | 6.1、6.2（共用同一個 `usePoll`） |
| 1.2 狀態標籤變了顯示新狀態與「目前」內容 | 6.2（兩頁的 `tasks` 用重讀的）、6.3（欄位來源） |
| 1.3 所在框變了顯示新所在框 | 6.2、6.3 |
| 1.4 離開頁停止重讀 | 6.2（`polling`）、8 |
| 1.5 重讀失敗保留上一次資料 | 6.1（失敗不動 `tasks`）、6.3 |
| 1.6 不送事件、不改任何東西 | 6.1（只 GET `/api/poll`）、9 |
| 2.1 重讀後才出現的任務，點了找得到 | 4、6.2（共用 hook）、6.4（初始資料） |
| 2.2 最新清單也沒有就寫找不到 | 6.3 |
| 2.3 剛打開、還沒回來先讀取中 | 6.1（`readAtOnce`、`polled`）、6.3（`loading`） |
| 3.1 保留輸入框的字 | 6.2（不重掛） |
| 3.2 保留焦點與游標 | 6.2（不重掛） |
| 3.3 區塊不再出現就隱藏並說明 | 6.3（決定頁現有分支；任務頁無輸入框） |
| 3.4 變回來不還原 | 6.3（分支卸載） |
| 3.5 不重設送出中的按鈕狀態 | 6.2（不重掛） |
| 4.1 決定頁以首頁間隔重讀 | 6.2 |
| 4.2 決定頁保留字與焦點 | 6.2 |
| 4.3 已不是待決定就說明並保留連結 | 6.3（現有分支） |
| 4.4 不帶編號沿用現有行為 | 6.2（`DecideRoute` 不動）、6.3 |
| 5.1 一筆重讀之後才出現的任務 | 6.4 |
| 5.2 一筆狀態重讀之後改變的任務 | 6.4（變化檔換標籤；`change:change`、`change:clear` 也可用） |
| 5.3 兩筆都能從首頁點進任務頁 | 6.4（標籤要讓它出現在首頁） |

| 塊 | 對到的驗收條件 |
|---|---|
| 6.1、6.2、6.3 | 1.1 至 1.6、2.1 至 2.3、3.1 至 3.5、4.1 至 4.4 |
| 6.4 | 5.1 至 5.3 |
