# 設計文件 — status-cells-revise

來源任務：#433。需求見 `requirements.md`（已核准）。它改的是 #427（`specs/status-cells-subtitle/`）已上線與還沒上線的部分，沒提到的 #427 設計照舊。

## 1. Overview

進行中那一格的副標改成「站內時間」：從這一站這一輪的 run log 檔名取開始時間，只在有 log 的任務裡抓最久，比這一站平常久就警示。另外異常縮寫換字、0 筆留空並垂直置中、「跑中」「已執行」統一成「進行中」「已進行」。

新增一條只讀的 server 路由，讀 `.factory/runs/` 的檔名與大小，並算每一站「平常」的時間。前端 `cells.ts` 改吃這條路由的結果，不再讀 Docker。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| run log 檔名取開始時間、判有沒有 log | 讀 Docker 容器的起動時間（R3.4） |
| 站內最久那一筆、比平常久的警示 | 跳針偵測（requirements 不包含） |
| 縮寫、0 筆留空、垂直置中、換字 | 改異常的判定條件 |
| `CONTEXT.md` 的名詞與狀態說明 | 讀或顯示 log 內容（R7.2） |
| | 改讀派工記的開始時間（#436） |

## 3. Boundary Commitments

| # | Boundary | 一句話 | 依賴 |
|---|---|---|---|
| 1 | 站內時間讀取 | server 新增 run log 讀取與「平常」的計算、一條 GET 路由、seed 的 run log | 無 |
| 2 | 五格副標與畫面 | `cells.ts` 與 `StatusRow` 改成吃第 1 塊、0 筆留空置中、新縮寫、新句子 | 1 |
| 3 | 進行中統一與說明 | 容器卡「跑中」改「進行中」；`CONTEXT.md` 的名詞、狀態說明、「跑中」換字 | 2、#430（它也改 `CONTEXT.md` 的同一段） |

## 4. Architecture

```mermaid
flowchart LR
  runs[".factory/runs 的檔名與大小"] --> reader["run log 讀取"]
  trace[".factory/traces 的動作紀錄"] --> typical["各站平常"]
  reader --> route["/api/standing/runs"]
  typical --> route
  route --> hook["useStationRuns"]
  poll["/api/poll 的 tasks 與 now"] --> calc["副標計算 cells.ts"]
  hook --> calc
  calc --> row["StatusRow"]
```

| 圖上的塊 | 說明 |
|---|---|
| run log 讀取 | 只讀目錄列表與檔案大小，不開檔案內容 |
| 各站平常 | 用既有的動作紀錄索引，每一站所有輪的 `duration_ms` 取中位數 |
| 副標計算 | 純函式，時間一律用 poll 的 `now` |

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/server/local/runs.ts` | 新增。run log 檔名解析、列出每一筆任務每一站最新的一份 | 1 |
| `src/server/local/runs.test.ts` | 新增 | 1 |
| `src/server/local/traces.ts` | 改。`TraceIndex` 加 `rounds(station)`，回該站所有任務的所有輪 | 1 |
| `src/server/local/trace-stats.ts` | 改。匯出 `typicalOf(rounds)`，與 `highFlags` 共用中位數與門檻 | 1 |
| `src/server/routes/standing.ts` | 新增。`GET /api/standing/runs` | 1 |
| `src/server/app.ts`、`src/server/main.ts` | 改。註冊路由、把 run log 目錄傳進去 | 1 |
| `src/shared/model.ts` | 改。加 `StandingRuns` 型別 | 1 |
| `seed/runs/` | 新增。檔名與大小對得上 R4 的各種情況 | 1 |
| `src/web/api.ts` | 改。加 `fetchStandingRuns` | 2 |
| `src/web/standing/useStationRuns.ts` | 新增，取代 `useRunningContainers.ts` | 2 |
| `src/web/standing/useRunningContainers.ts` | 刪除。它只給五格用，不再有人用 | 2 |
| `src/web/standing/cells.ts`、`cells.test.ts` | 改 | 2 |
| `src/web/standing/StatusRow.tsx`、`standing.test.tsx` | 改 | 2 |
| `src/web/styles.css` | 改。副標空時標題垂直置中、警示樣式 | 2 |
| `src/shared/container-rules.ts` 與它的測試 | 改。running 顯示「進行中」 | 3 |
| `src/web/detail/container.test.tsx` | 改。「跑中」改「進行中」 | 3 |
| `CONTEXT.md` | 改。縮寫、狀態說明、「跑中」換字 | 3 |

`contract.json` 不動：沒有新增預覽造情境的方法，情境靠 seed 的檔案。

## 6. Components & Interfaces

### 6.1 站內時間讀取（Full Block）

`GET /api/standing/runs`。只有 GET，沒有參數，`Cache-Control: no-store`。

輸出 `StandingRuns`：

| 欄位 | 型別 | 說明 |
|---|---|---|
| `ok` | `boolean` | 目錄讀不到是 `false`，R7.3 |
| `runs` | `{ task: number; station: Station; started_at: string }[]` | 每一筆任務每一站**最新**一份、非空、檔名讀得出時間的 run log。`started_at` 是 ISO UTC |
| `typical` | `Partial<Record<Station, number>>` | 每一站的「平常」毫秒。輪數不足或沒有任何一輪有時間的站不放，R4.6 |

run log 檔名 `YYYYMMDD-HHMMSS-<skill>-<任務>.jsonl`：

| 情況 | 結果 |
|---|---|
| 時間 | 當成 server 這台機器的本地時間，轉成 ISO UTC。這是已知限制（requirements 要廠主答的第 4 題） |
| 檔名不合、時間不存在（例如 13 月）、skill 不是八站之一 | 略過，等於這一筆沒有 log，R4.9 |
| 檔案大小 0 | 略過，R4.9 |
| `.recovered.txt` 與其他副檔名 | 略過，只收 `.jsonl` |
| 符號連結、非一般檔案 | 略過 |
| 同一筆任務同一站有多份 | 取開始時間最晚的一份 |
| 目錄讀不到 | `ok: false`，`runs` 與 `typical` 為空 |
| seed 模式 | 讀 `seed/runs/`，不碰工廠的 `.factory/runs/` |

「平常」：`typicalOf` 取該站所有任務、所有輪的 `duration_ms`，不含 `null`。輪數（含缺值的）少於 `HIGH_MIN_ROUNDS`，或沒有任何一輪有值，就不放。中位數與 `trace-stats.ts` 的 `median` 同一支，倍數用 `HIGH_FACTOR`，兩個常數都讀自 `src/shared/trace-rules.ts`。這個路由只回中位數，乘倍數在前端，常數也由前端從同一個檔案讀。

只讀目錄列表與檔案大小，不開檔案內容，不寫入，R7.2。

### 6.2 五格副標與畫面（Full Block）

`computeCells(tasks, now, runs)`，`runs` 取代原本的 `containers`：`StandingRuns | null`（還沒讀到或失敗）。

進行中那一格：

| 情況 | 結果 | 對到 |
|---|---|---|
| 筆數 | `running.length`，沒有 log 的也算 | R4.1 |
| 候選 | 每一筆進行中的任務，在 `runs.runs` 找 `task` 等於它、`station` 等於 `place.box` 的那一份。`started_at` 早於 `place.since` 的當成沒有 log。`place.since` 是 `null` 時不能比，當成沒有 log | R3.3、R4.2、R4.9 |
| 最久 | 候選中 `now - started_at` 最大；相同取編號小的 | R4.2、R4.7 |
| 沒有候選 | 副標沒有字，筆數照算 | R4.3 |
| `runs` 是 `null` 或 `ok: false` | 副標沒有字 | R7.3 |
| 一般句 | 「最久已進行 <時間>（站內）」，連到 `#/task/<編號>` | R3.1、R3.5 |
| 警示 | 最久那一筆的站有 `typical`，且站內時間 ≥ `typical × HIGH_FACTOR`，改寫「⚠ #<編號> 已進行 <時間>（站內，平常 <時間>）」，同樣連到 `#/task/<編號>` | R4.4、R4.5、R4.6、R4.8 |
| 警示的判斷 | 只對最久那一筆 | requirements 要廠主答的第 1 題 |

0 筆與留空：

| 情況 | 結果 | 對到 |
|---|---|---|
| 某格筆數 0 | 標題照寫，`sub` 是空陣列 | R2.1 |
| 異常沒有任何原因 | `sub` 是空陣列，不再回「沒有」 | R2.1 |
| 待決定、待派工、重大的「沒有等待時間」 | 照 #427，不動。那是有筆數而讀不到時間，不是 0 筆 | requirements 不包含 |
| 重大 0 筆 | `sub` 空陣列 | R2.1 |
| `sub` 空 | `StatusRow` 給這一格一個 class，標題在格內垂直置中；五格高度一樣 | R2.2、R2.3 |

縮寫：`MULTI_LABEL` 改成「多狀態」、`OFF_TABLE` 改成「例外」，`MULTI_PR` 不變。字只寫在 `cells.ts` 一處，R1.2、R1.3。

句子：`FROM_CONTAINER`、`FROM_LABEL` 兩個常數刪掉，不留「已執行」，R5.3。

警示不只靠顏色：開頭有「⚠」，加粗並用紅字，R4.8。

畫面每一個欄位從哪裡來（4.4）：

| 畫面欄位 | 從哪裡來 |
|---|---|
| 五格標題、副標、`href` | `cells.ts` 的輸出。已有 |
| 進行中的任務與所在的站 | `Task.place.state`、`Task.place.box`。已有 |
| 這一站這一輪的開始時間 | `StandingRuns.runs[].started_at`。**新增**，第 1 塊 |
| 這一站狀態標籤貼上的時間 | `Task.place.since`。已有 |
| 這一站的平常 | `StandingRuns.typical[station]`。**新增**，第 1 塊 |
| 偏高的倍數與最少輪數 | `HIGH_FACTOR`、`HIGH_MIN_ROUNDS`（`src/shared/trace-rules.ts`）。已有 |
| 現在時間 | `StatusRow` 的 `now`，來自 `PollResponse.now`。已有 |

`useStationRuns()`：呼叫 `fetchStandingRuns`，跟著 `now` 變（poll 每 30 秒）才重讀，不另開計時器。還沒回來或失敗都給 `null`，晚到的回應不採用已卸載的元件。整份請求只有一次，不再對每一筆進行中的任務各問一次。

### 6.3 進行中統一與說明（Summary Only）

容器卡的狀態字表 `running` 那一格從「跑中」改成「進行中」，同一支測試跟著改（R5.1）。CI 狀態與派工按鈕本來就寫「進行中」，不動（R5.4）。

`CONTEXT.md`：「跑中」全部換成「進行中」（R5.2）；「區塊說明 › 狀態」依 R6 改：進行中旁的時間從這一站這一輪開始算、沒有 log 的算在筆數但不進時間、三個縮寫的意思、警示條件（倍數與最少輪數用 `HIGH_FACTOR` 與 `HIGH_MIN_ROUNDS` 的值，說明由常數組，不手寫數字）。縮寫的名詞條目與「狀態」說明裡只留「多狀態」「多PR」「例外」，R1.2。#430 合併後這一塊才動手，所以最後的 `CONTEXT.md` 只剩新縮寫。

`docs/design/` 底下的「跑中」是廠主給的原稿，不改。

## 7. Data Models

新增 `StandingRuns`（6.1），放 `src/shared/model.ts`。不改 `Task`、`Place`。

## 8. System Flows

```mermaid
sequenceDiagram
  participant P as 首頁 poll
  participant S as StatusRow
  participant H as useStationRuns
  participant R as /api/standing/runs
  participant C as computeCells
  P->>S: tasks 與 now
  S->>H: now
  H->>R: GET
  R-->>H: runs 與 typical（或 ok false）
  H-->>S: StandingRuns 或 null
  S->>C: tasks、now、runs
  C-->>S: 五格
```

點副標只改 `window.location.hash`，沒有任何請求，R7.1。

## 9. Testing Strategy

| 層 | 驗什麼 |
|---|---|
| `runs.test.ts` | 檔名解析；壞檔名、不存在的時間、空檔、`.recovered.txt`、非八站、符號連結略過；同站多份取最新；目錄讀不到；本地時間轉 UTC（測試設 `TZ`） |
| `trace-stats` 測試 | `typicalOf`：輪數不足不放、沒有時間不放、缺值不進中位數、偶數個取中間兩個平均 |
| 路由測試 | 只有 GET；回應形狀；`ok: false`；seed 模式讀 `seed/runs/`；沒有寫入 |
| `cells.test.ts` | 0 筆 `sub` 空；進行中全無 log 空副標、筆數照算；只在有 log 裡取最久；同時間取編號小；`since` 之後才算有 log；警示的邊界（剛好 2 倍、不足 2 倍、輪數不足不判斷）；警示只對最久那一筆；新縮寫；「已執行」「跑中」不再出現 |
| `standing.test.tsx` | 五格一樣高、副標空的格有垂直置中的 class；警示有「⚠」；連結是 `<a>`；`runs` 讀不到副標空；點副標沒有非 GET 請求 |
| `CONTEXT.md` | 既有的區塊說明與涵蓋測試讀真正的檔案；加測試確認沒有「跑中」「多標」「表外」，且三個新縮寫找得到；說明裡的倍數與最少輪數等於常數 |
| 前端沒有說明文字 | 前端原始碼只有縮寫字串（R1.3、R6.4） |
| 證據 | 驗證站在預覽錄產線頁：一般、全部 0 筆、進行中都沒有 log、只有一筆有 log、最久那筆比平常久 |

筆數與時間從 `seed/` 讀，不寫死。

## 10. Integration & Migration Notes

順序：1 → 2 → 3。

| 塊 | 合併後 CI 的狀況 |
|---|---|
| 1 | 只新增路由與測試，還沒有人用。`npm run seed:verify` 要認得 `seed/runs/`。綠 |
| 2 | `useRunningContainers.ts` 與它的測試同一塊刪掉，`standing.test.tsx` 同一塊改。綠 |
| 3 | 等 #430 合併。沒等的話兩邊都改 `CONTEXT.md` 同一段，會衝突 |

不需要資料遷移。

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| 檔名沒有時區 | 見 6.1。控制台與派工在同一台機器時沒問題。#436 改讀派工記的開始時間後消失 |
| 「平常」含這一輪本身 | 進行中的這一輪還沒有 `duration_ms`（動作紀錄在輪結束才寫），所以不進中位數，不會自己拉高自己 |
| 目錄大 | `.factory/runs/` 已超過 1000 個檔案，只讀檔名與大小，每 30 秒一次，可以接受。變成問題再改成只讀最近的 |
| #430 還在 PR | 第 3 塊 `--blocked-by` #430。它不合併，第 3 塊不開工 |
| 最久那一筆不是最該警示的 | 見 requirements 要廠主答的第 1 題，已建議照原話 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1、R1.2、R1.3 | 6.2 縮寫；6.3 `CONTEXT.md` |
| R2.1 | 6.2「0 筆與留空」 |
| R2.2、R2.3 | 6.2「0 筆與留空」最後一列 |
| R3.1、R3.5 | 6.2 進行中「一般句」 |
| R3.2、R3.3 | 6.1 檔名與「同站多份取最新」；6.2「候選」 |
| R3.4 | 6.1（不讀 Docker）；6.2 刪 `useRunningContainers.ts` |
| R4.1、R4.2、R4.3 | 6.2 進行中前三列 |
| R4.4、R4.5、R4.6 | 6.1 `typical`；6.2「警示」 |
| R4.7 | 6.2「最久」 |
| R4.8 | 6.2 末段 |
| R4.9 | 6.1 略過各列；6.2「候選」 |
| R5.1、R5.2 | 6.3 |
| R5.3 | 6.2「句子」 |
| R5.4 | 6.3 |
| R6.1、R6.2、R6.3 | 6.3 `CONTEXT.md` |
| R6.4 | 6.2（前端只放縮寫）；9 測試 |
| R7.1 | 8 |
| R7.2 | 6.1 末段 |
| R7.3 | 6.1 `ok: false`；6.2 `runs` 是 `null` |

反過來：6.1 到 6.3 每一塊都對得到上面的條目，沒有沒人要的塊。
