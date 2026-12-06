# 設計文件 — console-loading

requirements 已核准（f1f1898）。畫面照 `ui/loading.html`。

## 1. Overview

現在打開控制台，前端同時打 `/api/console` 與 `/api/tasks` 兩個請求，回來之前只畫「讀取中」。`/api/tasks` 在 server 裡做了好幾類事：讀任務清單、PR 與 CI、規格檔案、動作紀錄，再逐筆讀每一筆任務的時間線。進去之後才另外打 `/api/relations`。

這一次加一個新的讀取路由 `GET /api/load`。它把同樣的事做一遍，邊做邊用一行一個 JSON 的串流回報每一類資料讀到哪裡。前端把那些回報畫成讀取畫面，擋住進入的幾類讀完就進去，關係在背景繼續讀。

## 2. Goals / Non-Goals

**Goals**
- 讀取畫面上的每一行對到 server 一類真的在讀的資料（Requirement 2）
- 逐筆讀的那幾類回報已讀與總筆數
- 失敗時回報是哪一類與原因原文
- 預覽裡讀取畫面停得夠久，驗證站錄得到

**Non-Goals**
- 讓讀取變快。讀法與請求數跟現在一樣
- 快取讀過的資料
- 改其他頁的「讀取中」
- 拿掉 `/api/console`、`/api/tasks`、`/api/relations`。它們留著，動作之後重讀單筆任務等地方還會用到。這一次只有打開控制台那一次改走 `/api/load`

## 3. Boundary Commitments

| 塊 | 做什麼 | 依賴 |
|---|---|---|
| L1 讀取串流 | server 的 `/api/load`、讀取來源回報筆數、預覽讀慢一點 | 無 |
| L2 讀取畫面 | 前端讀串流、畫讀取畫面、讀完進入、關係從串流來、名詞提示 | L1 |

L1 合併之後沒有畫面用到 `/api/load`，CI 照樣綠：它是新加的路由，有自己的測試。

## 4. Architecture

```mermaid
flowchart LR
  B[瀏覽器 讀取畫面] -- GET /api/load --> S[server 讀取串流]
  S --> C[設定]
  S --> R[讀取來源 github 或 seed]
  S --> T[筆電上的動作紀錄]
  S -- 一行一個 JSON --> B
  B -- GET /api/glossary --> G[名詞定義]
```

| 圖上 | 說明 |
|---|---|
| 讀取串流 | 新的路由。回 `application/x-ndjson`，每一行一個事件 |
| 讀取來源 | 既有的 `ReadSource`。`listPulls`、`listSpecFiles` 多一個選填的回報參數 |
| 名詞定義 | 既有的 `/api/glossary`。讀取畫面的提示用它，讀不到就不畫提示 |

**架構規則照舊。** 憑證只在 server：串流裡只有讀出來的工廠狀態與錯誤原文，跟 `/api/tasks` 現在回的一樣。`connect-src 'self'` 不用改：串流是同一個來源的 `fetch`。不用 SSE 的 `EventSource`，因為一般的 `fetch` 讀串流就夠，測試也比較好寫。

## 5. File Structure Plan

| 檔案 | 改或新增 | 塊 |
|---|---|---|
| `src/shared/model.ts` | 加 `LoadKey`、`LoadEvent` | L1 |
| `src/server/routes/load.ts` | 新增。`/api/load` | L1 |
| `src/server/routes/load.test.ts` | 新增 | L1 |
| `src/server/routes/read.ts` | 把 `/api/tasks` 組任務的那一段與 `/api/relations` 的那一段抽成兩個函式，讓 `load.ts` 共用。兩條既有路由的行為不變 | L1 |
| `src/server/source/types.ts` | `listPulls`、`listSpecFiles` 加選填的 `onProgress` | L1 |
| `src/server/source/github.ts` | 每讀完一個 PR、一份規格檔案呼叫一次 `onProgress` | L1 |
| `src/server/source/seed.ts` | 同上；加上預覽用的延遲 | L1 |
| `src/server/config.ts` | 讀 `CONSOLE_SEED_DELAY_MS`，只在 `seed` 模式生效 | L1 |
| `src/server/app.ts` | 掛上 `/api/load` | L1 |
| `.factory/contract.json` | `preview.up_command` 加 `CONSOLE_SEED_DELAY_MS`；`allowance` 加讀取畫面 | L1 |
| `src/web/load/useLoad.ts` | 新增。讀串流，算每一行的狀態 | L2 |
| `src/web/load/LoadingScreen.tsx` | 新增。讀取畫面 | L2 |
| `src/web/load/*.test.ts(x)` | 新增 | L2 |
| `src/web/main.tsx` | 打開那一次改用 `useLoad`；「讀取中」那一行拿掉；關係改從 `useLoad` 拿 | L2 |
| `src/web/relations/useRelations.ts` | 匯出把 `/api/relations` 回應轉成 `RelationsState` 的函式，讓 `useLoad` 共用 | L2 |
| `src/web/styles.css` | 讀取畫面的樣式 | L2 |

## 6. Components & Interfaces

### 6.1 L1 讀取串流 — Full Block

它碰資料，而且失敗時的行為有好幾種做法，所以寫到介面。

**路由：** `GET /api/load`。經過既有的 `guard.ts`（Host 與 Origin）。回應標頭 `Content-Type: application/x-ndjson`、`Cache-Control: no-store`。

**七類資料與它們的順序：**

| key | 讀什麼 | 什麼時候開始 | 有沒有筆數 | 擋不擋進入 |
|---|---|---|---|---|
| `console` | 設定：repo、有沒有權杖、來源、現在 | 一開始 | 無 | 擋 |
| `tasks` | `reader.listTasks()` | `console` 完成後 | 無。完成時帶筆數 | 擋 |
| `pulls` | `reader.listPulls(onProgress)` | `console` 完成後 | 有 | 擋 |
| `specs` | `reader.listSpecFiles(onProgress)` | `console` 完成後 | 有 | 擋 |
| `traces` | `line.traces()` | `console` 完成後 | 無 | 擋 |
| `timeline` | 每一筆任務 `reader.getTimeline(n)` | `tasks` 完成後 | 有，總數是任務筆數 | 擋 |
| `relations` | 每一筆任務 `reader.getRelations(n)` | `tasks` 完成後 | 有，總數是任務筆數 | **不擋** |

`pulls`、`specs`、`traces` 與 `tasks` 同時開始。`timeline` 與 `relations` 同時開始。

**事件：** 每一行一個 `LoadEvent`。

```ts
type LoadKey = "console" | "tasks" | "pulls" | "specs" | "traces" | "timeline" | "relations";

type LoadEvent =
  | { type: "run"; key: LoadKey }
  | { type: "count"; key: LoadKey; done: number; total: number }
  | { type: "done"; key: LoadKey; total: number | null; repo?: string }  // repo 只有 console 帶
  | { type: "fail"; key: LoadKey; reason: string }
  | { type: "ready"; info: Console; tasks: Task[] }
  | { type: "relations"; body: RelationsResponse };
```

| 規則 | 為什麼 |
|---|---|
| `done` 的 `repo` 只有 `console` 帶 | 讀取畫面一開始就要顯示 repo，不能等 `ready`。repo 不是憑證，畫面上本來就顯示 |
| 七類的名稱與說明不在事件裡，前端照 key 對 | 名稱是廠主的話，屬於畫面。server 只說事實 |
| `count` 在每讀完一筆送一次 | Requirement 1 第 4 條。一千五百筆就是一千五百行，對本機的串流不是負擔 |
| 一類的 `done` 只在它的資料真的回來之後送 | Requirement 2 第 1 條 |
| 擋住進入的六類都 `done` 之後，送 `ready`，內容跟現在的 `/api/console` 加 `/api/tasks` 一樣 | Requirement 5 第 1 條 |
| `ready` 之後串流不關，`relations` 讀完送 `relations`，內容跟現在的 `/api/relations` 回應一樣，然後關掉 | Requirement 5 第 3 條 |
| 擋住進入的任一類丟例外：送那一類的 `fail`，原因是例外訊息原文，然後**關掉串流**。其他還在讀的不再送事件 | Requirement 4。跟現在的 `/api/tasks` 一樣，一處失敗就整筆失敗，不回一半 |
| `relations` 裡一筆失敗：照現在 `/api/relations` 的做法標那一筆，不送 `fail` | 現在的行為。關係慢或壞都不拖住任務 |
| `relations` 整個讀不到（例如沒有 reader）：送 `relations`，`body` 是現在的 `no-credential` 那一種 | 同上 |
| 沒有 reader 或沒有 `line`：`console` 照常 `done`，然後 `tasks` 送 `fail`，原因「找不到讀取來源」 | 現在 `/api/tasks` 回 404。讀取畫面要說出是哪一行沒讀到 |
| 錯誤原文不會帶權杖 | 原文是 Octokit 的錯誤訊息，現在 `/api/tasks` 已經原樣回給前端。這一條沿用，不新增路徑 |

**`ReadSource` 的改動：**

```ts
listPulls(onProgress?: (done: number, total: number) => void): Promise<PullInfo[]>;
listSpecFiles(onProgress?: (done: number, total: number) => void): Promise<SpecFile[]>;
```

總數在拿到清單之後才知道，所以第一次呼叫是 `(0, total)`。不傳 `onProgress` 時行為跟現在一樣。

**預覽讀慢一點：** `seed` 模式讀得太快，讀取畫面一閃就沒了，驗證站錄不到。`CONSOLE_SEED_DELAY_MS` 設了的話，`seed` 來源每讀一筆（一個 PR、一份規格檔案、一筆時間線、一筆關係）等那麼多毫秒。`github` 模式不讀這個變數。合約的 `up_command` 設成 40，一般的初始資料大約五秒讀完。

### 6.2 L2 讀取畫面 — Full Block

它有畫面，照 4.4 要列出每一個欄位從哪裡來。

**`useLoad()`**：打開控制台時 `fetch("/api/load")` 一次，逐行解析。回傳：

```ts
interface LoadState {
  lines: LoadLine[];             // 固定七行，照第 6.1 節的順序
  failed: boolean;
  ready: { info: Console; tasks: Task[] } | null;
  relations: RelationsState;     // 跟現在 useRelations 回的同一個型別
  startedAt: number;             // performance.now()
}
interface LoadLine {
  key: LoadKey;
  state: "wait" | "run" | "done" | "fail";
  done: number | null;
  total: number | null;
  runAt: number | null;          // performance.now()
  endAt: number | null;
  reason: string | null;
}
```

| 情況 | 怎麼辦 |
|---|---|
| 回應不是 200 | 第一個不是 `done` 的那一行標 `fail`，原因是「讀取失敗：<狀態碼> <回應原文>」 |
| 串流中途斷掉、或某一行不是合法的 JSON | 正在讀的那幾行標 `fail`，原因是「連線中斷：<錯誤訊息>」 |
| 收到 `ready` | `App` 照網址畫那一頁。讀取畫面消失 |

**秒數用瀏覽器的時鐘。** `model.ts` 寫「算等了多久不讀瀏覽器的時鐘」，那是任務等了幾天那一種，要跟 server 的「現在」對得上。讀取畫面的秒數只是這一次載入花了多久，用 `performance.now()`。

**`LoadingScreen`** 畫的每一個欄位：

| 欄位 | 從哪裡來 |
|---|---|
| repo 名稱 | **新增**：`console` 那一類的 `done` 事件帶的 `repo`。不等 `ready`，因為那時 `ready` 還沒到 |
| 整體百分比 | `lines` 裡擋住進入的六行：`done` 算 1，有筆數的算 `done / total`，其他算 0，平均後取整數 |
| 總共讀了幾秒 | `performance.now() - startedAt`，每 100 毫秒重畫 |
| 每一行的名稱與說明 | 寫死在 `LoadingScreen.tsx`，照 `ui/loading.html` 的七行字 |
| 每一行的狀態圖示 | `LoadLine.state` |
| 每一行的筆數 | `LoadLine.done`、`LoadLine.total` |
| 每一行的秒數 | `run` 時是現在減 `runAt`，`done` 或 `fail` 時是 `endAt - runAt` |
| 「進去之後繼續讀」 | 寫死在 `relations` 那一行 |
| 失敗原因 | `LoadLine.reason`，原樣顯示，不轉成 HTML |
| 失敗說明 | 寫死：「有一項讀失敗，控制台停在這裡。原因在紅色那一行下面。修好之後，重新整理瀏覽器再試一次。」 |
| 名詞提示 | 既有的 `useGlossary()`。只取 `source` 是 `CONTEXT.md` 的條目，每 4 秒換一個。`status` 不是 `ok` 或沒有條目時不畫這一行 |

**讀取畫面沒有任何按鈕。** Requirement 4 第 5 條。

**深淺色：** 跟著控制台現在的色彩設定（Mantine 的 color scheme）。

**`main.tsx`：** `App` 用 `useLoad()` 換掉 `load()` 與 `useRelations()`。`ready` 還沒到就畫 `LoadingScreen`。`relationOf(relations, n)` 的用法不變。

### 6.3 抽出的兩個函式 — Summary Only

`read.ts` 裡 `/api/tasks` 組 `Task[]` 的那一段，與 `/api/relations` 讀每一筆關係並 `relate` 的那一段，各抽成一個函式。兩個函式都收一個選填的「每讀完一筆」回報。既有兩條路由呼叫它們時不傳，行為與回應都不變；`load.ts` 傳。

## 7. Data Models

新增兩個型別，放在 `src/shared/model.ts`，server 與前端共用：`LoadKey`、`LoadEvent`，定義見第 6.1 節。

`RelationsResponse` 是現在 `/api/relations` 回應的形狀。它現在沒有具名的型別的話，在 `model.ts` 補一個名字，形狀不變。

不改既有的模型。

## 8. System Flows

```mermaid
sequenceDiagram
  participant B as 讀取畫面
  participant S as /api/load
  participant R as 讀取來源
  B->>S: GET
  S-->>B: run console / done console + repo
  par
    S->>R: listTasks
    S->>R: listPulls
    S->>R: listSpecFiles
    S->>R: traces
  end
  R-->>S: 每一筆
  S-->>B: count pulls / count specs
  S-->>B: done tasks
  par
    S->>R: getTimeline 每一筆
    S->>R: getRelations 每一筆
  end
  S-->>B: count timeline / count relations
  S-->>B: done 其他五類
  S-->>B: ready
  Note over B: 進入網址指向的那一頁
  S-->>B: done relations / relations
```

| 圖上 | 說明 |
|---|---|
| 第一個 par | 四類同時讀。哪一類先完成不一定 |
| ready | 擋住進入的六類都完成才送。關係可能還在讀 |
| 最後一段 | 關係讀完才送，然後串流關掉 |

失敗的路：擋住進入的任一類丟例外 → 送那一類的 `fail` → 串流關掉 → 讀取畫面停住，那一行變紅並寫原因。

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 | 塊 |
|---|---|---|
| 事件順序：`console` 在最前；`timeline`、`relations` 在 `tasks` 完成之後才 `run`；`ready` 在六類 `done` 之後 | Vitest，假的 `ReadSource` | L1 |
| `count` 的總數與最後一次 `done` 對得上 | 同上，含 0 筆的情況 | L1 |
| 擋住進入的一類丟例外：送 `fail` 帶原文，沒有 `ready`，串流關掉 | 同上，`listPulls` 讀到一半丟例外 | L1 |
| 關係一筆失敗：照樣有 `ready` 與 `relations`，那一筆標失敗 | 同上 | L1 |
| 沒有 reader：`tasks` 送 `fail`「找不到讀取來源」 | 同上 | L1 |
| `ready` 的內容跟 `/api/console` 加 `/api/tasks` 一樣；`relations` 的內容跟 `/api/relations` 一樣 | 同一份假資料打兩邊比對 | L1 |
| Host 或 Origin 不是本機時擋掉 | 照既有 `app.test.ts` 的寫法 | L1 |
| `CONSOLE_SEED_DELAY_MS` 只在 `seed` 模式生效 | `config.ts` 的測試 | L1 |
| 七行、四種狀態、筆數、失敗原因原樣、失敗時沒有按鈕、收到 `ready` 就換頁 | Vitest + Testing Library，餵假的串流 | L2 |
| 回應不是 200、串流中途斷掉 | 同上 | L2 |
| 名詞提示只取 `CONTEXT.md`；讀不到就不畫 | 同上 | L2 |
| 真的跑起來長什麼樣 | **驗證站的證據**：預覽打開首頁，錄下讀取畫面到進入首頁 | L2 |

失敗的讀取畫面在預覽裡錄不到：`seed` 模式不會失敗。它靠 L2 的元件測試。

## 10. Integration & Migration Notes

1. L1 先合併。`/api/load` 上線但沒人用；預覽因為延遲變慢，大約多五秒，其他 PR 的證據不受影響，因為讀取畫面還沒做，畫面照舊是「讀取中」直到讀完。
2. L2 合併後，打開控制台改走 `/api/load`。
3. 沒有資料要搬，沒有設定要改。廠主的 `npm start` 不帶 `CONSOLE_SEED_DELAY_MS`，所以生產不受延遲影響。

## 11. Open Questions / Risks

| # | 事 | 工人的建議 | 廠主回 |
|---|---|---|---|
| 1 | 預覽加 40 毫秒的延遲，所有 PR 的預覽都變慢約五秒 | 接受。不加的話讀取畫面在證據裡錄不到 | 同意，或改 |
| 2 | 合約的 `allowance` 加讀取畫面（`.loading-screen`），因為秒數與百分比每次都不同 | 加 | 同意，或改 |

**風險：**
- 擋住進入的一類失敗時，其他類可能還在讀，server 照樣讀完才停，只是不再送事件。浪費一點 GitHub 的請求額度，跟現在 `/api/tasks` 的 `Promise.all` 一樣。
- 一次打開要讀的請求數跟現在加總一樣，沒有變多。

## 12. Requirements Traceability

| 驗收條件 | 塊 |
|---|---|
| 1.1 一項一行列出每一類 | L2 `LoadingScreen` 七行；L1 七類 |
| 1.2 每一行四種狀態 | L1 `run`／`done`／`fail`；L2 `LoadLine.state` |
| 1.3 廠主看得懂的名稱 | L2 寫死的名稱與說明 |
| 1.4 逐筆讀的顯示筆數 | L1 `count`；L2 筆數欄 |
| 1.5 讀取中顯示秒數，每秒更新 | L2 `runAt`，每 100 毫秒重畫 |
| 1.6 整體進度與百分比 | L2 整體百分比 |
| 2.1 真的讀回來才標完成 | L1 `done` 的規則 |
| 2.2 每一行對到 server 一類真的在讀的資料 | L1 七類 |
| 2.3 整體進度只由讀回來的算 | L2 百分比的算法 |
| 3.1 讀完的那一行留著 | L2 `done` 不移除 |
| 3.2 顯示花了幾秒 | L2 `endAt - runAt` |
| 4.1 失敗那一行標失敗 | L1 `fail`；L2 |
| 4.2 原因原文 | L1 `reason`；L2 原樣顯示 |
| 4.3 留在讀取畫面 | L1 失敗不送 `ready`；L2 |
| 4.4 顯示「重新整理瀏覽器再試一次」 | L2 失敗說明 |
| 4.5 沒有任何按鈕 | L2 |
| 5.1 讀完直接顯示那一頁 | L1 `ready`；L2 `main.tsx` |
| 5.2 關係標成不擋進入 | L2 |
| 5.3 關係在背景繼續讀 | L1 `ready` 之後不關串流；L2 `relations` |
| 6.1 最下面顯示名詞與定義 | L2 名詞提示 |
| 6.2 讀不到就不顯示提示 | L2 名詞提示 |
