# 技術設計 — weekly-conclusion

來源任務：#874。需求見 `requirements.md`（已核准）。畫面方案見 `ui/weekly-conclusion.html`。接在 `specs/usage-page/`（#733）與 `specs/usage-where/`（#735）上，那兩份的路由、頁面、讀取與快取都已經在。

## 1. Overview

用量頁最上面多一區「每週結論」：三題，每題一串推導加一句結論。

現有的資料都在：動作紀錄（`.factory/traces/`，#735 已讀成輪）、派工紀錄（`.factory/dispatch-rounds.jsonl`，現在只讀最後一行取額度）、帳本（`docs/factory-log.md`）、`factory.json`。缺的是**把一整週算過**的那一層。

做法：

- 新增一條唯讀路由 `GET /api/usage/weekly`，伺服器把兩週的紀錄算成三題的步驟，每一步帶「看到什麼、標準、所以怎樣、追查的名單」。
- 前端只畫，不算、不判。顏色由伺服器給的 `verdict` 對照，標準的文字也由伺服器給，所以 5%、10%、20%、3 天、5 筆、20 輪**只在一個檔案**（Req 3.7、7.6）。
- 三題各自算、各自失敗（Req 9.6）。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 一條新路由，一次回三題 | 改 `GET /api/usage` 或 `GET /api/usage/where` 的回應 |
| 新增兩個讀取器：派工紀錄整檔、帳本與 commit | 改派工紀錄、動作紀錄的格式（共用零件，Req 範圍外） |
| 步驟與追查名單由伺服器組好 | 前端自己算比例、自己比標準 |
| 預覽用固定的回應檔 | 預覽讀真實紀錄（Req 11.4） |
| 一條重讀，跟用量頁同一個 tick | 新計時器（Req 9.4） |
| 不新增打 GitHub 的請求 | 任何寫入路徑（Req 8.3、8.4） |

## 3. Boundary Commitments

| # | Boundary | 做什麼 | 依賴 |
|---|---|---|---|
| 1 | 規則與型別 | `src/shared/weekly-rules.ts`（門檻與判斷用的常數、白話原因表）、`src/shared/model.ts` 的 `WeeklyResponse` 與子型別 | 無 |
| 2 | 計算 | 讀取器（派工紀錄整檔、帳本、commit、輪多一格時間）與三個純函式 `computeUpgrade`、`computeBetter`、`computeFocus` | 1 |
| 3 | 路由與初始資料 | `GET /api/usage/weekly`、重算的快取、seed 情境、`seed/weekly/`、`contract.json` 的 `preview.scenarios`、`seed-verify` | 1、2 |
| 4 | 畫面 | `WeeklySection` 與它的步驟列、追查面板、圖例；掛在 `UsagePage` 最上面；樣式 | 1、3 |

第 1、2 塊沒有畫面。第 3 塊之後畫面才有資料可以錄，所以第 3 塊排在第 4 塊前面（初始資料不在畫面之後）。

## 4. Architecture

```mermaid
flowchart LR
  A[dispatch-rounds.jsonl] --> R2[派工紀錄讀取器]
  B[traces 目錄] --> R1[輪讀取器 已有]
  C[factory-log.md] --> R3[帳本讀取器]
  D[factory.json] --> R4[設定與 commit 讀取器]
  R1 --> S[三個純函式]
  R2 --> S
  R3 --> S
  R4 --> S
  S --> RT[GET /api/usage/weekly]
  RT --> W[WeeklySection]
```

| 節點 | 說明 |
|---|---|
| 輪讀取器 | `readWhereRounds`（#735）。多讀一個欄位：根 span 的結束減開始，單位毫秒。兩條路由共用同一份記憶體快取，檔案內容不會各讀一次 |
| 派工紀錄讀取器 | 新增。讀整個 `dispatch-rounds.jsonl`，一行一筆，壞行略過，簽名沒變回上次的清單 |
| 帳本讀取器 | 新增。解析 `docs/factory-log.md`「## 帳」底下的表，取日期與「訊號」 |
| 設定與 commit | 新增。`factory.json` 的 `monitor.outliers` 走 `readJsonCached`；`.factory/factory.json` 在兩週內的 commit 用唯讀的 `git log`，見第 11 節 |
| 三個純函式 | 不讀檔、不看時鐘。輸入是輪、派工列、帳本列、commit、窗口，輸出是一題 |

## 5. File Structure Plan

| 檔案 | 動作 | 塊 |
|---|---|---|
| `src/shared/weekly-rules.ts` | 新增：常數與白話原因表（見第 6 節） | 1 |
| `src/shared/model.ts` | 改：新增 `WeeklyResponse`、`WeeklyQuestion`、`WeeklyStep`、`WeeklyTrace` 等 | 1 |
| `src/server/local/where-rounds.ts` | 改：`WhereRound` 多 `ms: number \| null`（根 span 結束減開始）；其他欄位不動 | 2 |
| `src/server/local/traces.ts` | 改：匯出 `durationOf`，函式本體不動 | 2 |
| `src/server/local/where-stats.ts` | 改：匯出 `medianOf`；新增匯出 `isHeavy(tokens, median, ratio)`，`computeWhere` 改呼叫它，結果不變 | 2 |
| `src/server/local/dispatch-rounds-full.ts` | 新增：`readDispatchRows(path, cache?)` | 2 |
| `src/server/local/factory-log.ts` | 新增：`readLogRows(path, cache?)` | 2 |
| `src/server/local/factory-commits.ts` | 新增：`readFactoryCommits(repoPath, fromMs, toMs)` | 2 |
| `src/server/local/weekly-upgrade.ts` | 新增：`computeUpgrade` | 2 |
| `src/server/local/weekly-better.ts` | 新增：`computeBetter` | 2 |
| `src/server/local/weekly-focus.ts` | 新增：`computeFocus` | 2 |
| `src/server/routes/usage-weekly.ts` | 新增：路由、窗口、重算的快取、seed 情境 | 3 |
| `src/server/app.ts` | 改：註冊 `registerUsageWeeklyRoutes`，傳入跟 `usage-where` 同一份目錄，另加派工紀錄、帳本、設定、本機路徑 | 3 |
| `src/server/main.ts` | 改：seed 模式多給 `seed/weekly/weekly.json`；github 模式給三個檔案路徑與 `local_path` | 3 |
| `seed/weekly/weekly.json` | 新增：預設與各情境的固定回應 | 3 |
| `scripts/seed-verify.mjs` | 改：檢查 `seed/weekly/weekly.json` 涵蓋每一種情境與極端量 | 3 |
| `.factory/contract.json` | 改：`preview.scenarios` 多五條（見第 10 節）。任務內文要寫明「改 `contract.json` 的 `preview.scenarios`」 | 3 |
| `src/web/usage/weekly/api.ts` | 新增：`fetchWeekly(opts)`，只放行 `seed-weekly` 的幾個值 | 4 |
| `src/web/usage/weekly/useWeekly.ts` | 新增：同 `useWhere`，`active` 時讀、`tick` 變就讀，失敗留上一次 | 4 |
| `src/web/usage/weekly/WeeklySection.tsx` | 新增：區標題、日期範圍、三欄、圖例、「只給建議」 | 4 |
| `src/web/usage/weekly/QuestionColumn.tsx`、`StepRow.tsx`、`TracePanel.tsx`、`Legend.tsx` | 新增 | 4 |
| `src/web/usage/weekly/format.ts` | 新增：`verdict` 對到顏色與字樣；時間、時數的寫法 | 4 |
| `src/web/usage/UsagePage.tsx` | 改：最上面掛 `WeeklySection`，多收 `repo` | 4 |
| `src/web/App.tsx` | 改：傳 `repo={state.info.repo}`（已有）給 `UsagePage` | 4 |
| `src/web/styles.css` | 改：這一區的樣式 | 4 |

## 6. Components & Interfaces

### 6.1 規則與型別（Full Block）

`src/shared/weekly-rules.ts`：只有這一個檔案寫門檻。伺服器 import，前端不 import 數字（標準的文字由伺服器放進步驟）。

```ts
export const WINDOW_DAYS = 7;
export const COVER_MIN_DAYS = 3;        // 第一題：派工紀錄本週至少涵蓋幾天
export const DONE_MIN_TASKS = 5;        // 第二題：兩週各至少幾筆做完的任務
export const ROUNDS_MIN = 20;           // 第三題：本週至少幾輪
export const STOP_SHARE_PCT = 5;        // Claude、GitHub：占有事做的時間達這個算擋住
export const CPU_WAIT_SHARE_PCT = 20;   // CPU：暫定，之後可以調
export const CHANGE_PCT = 10;           // 第二題：變化超過這個才算
export const ROW_GAP_MAX_MS = 10 * 60_000;   // 派工紀錄一列代表的時間最長算幾分鐘
export const SEGMENT_GAP_MAX_MS = ROW_GAP_MAX_MS; // 合併時段時，相隔超過就拆開
export const WINDOW_BUCKET_MS = 10 * 60_000; // 窗口結束時間取到幾分鐘，見 6.3
export const REDO_STATIONS = ["實作", "審查", "驗證"] as const;
export const REASON_TEXT: Record<"usage-limit" | "github-quota" | "cpu", string> = {
  "usage-limit": "撞到用量上限",
  "github-quota": "GitHub 額度低而停派",
  cpu: "有工作在等 CPU",
};
```

`WeeklyResponse`（`src/shared/model.ts`）：

```ts
type Verdict = "pass" | "over" | "watch" | "better" | "worse" | "unknown" | "plain";
// pass：過關（一般文字色，粗）；over：超過標準或變差（紅）；watch：要注意（黃）；
// better：變好（藍）；worse 同 over 的顏色，只是字樣是「變差」；unknown：沒有資料（灰）；plain：沒有判斷

interface Seg { t: string; num?: true; verdict?: Verdict }  // 一句話拆成片段：num 用等寬粗，verdict 上色

type WeeklyTrace =
  | { kind: "tasks"; label: string; rows: { task: number; value: string }[] }
  | { kind: "spans"; label: string; rows: { from: string; to: string; reason: "usage-limit" | "github-quota" | "cpu"; share_pct: number | null }[] }
  | { kind: "changes"; label: string; log: { date: string; title: string }[]; commits: { sha: string; at: string }[] | null }
  | { kind: "where"; label: string }   // 連到「用在哪裡」
  | { kind: "none"; label: string };   // 沒有可追查的，寫明為什麼

interface WeeklyStep {
  key: string;
  seen: Seg[];                          // 第一行
  standard: string;                     // 第二行左：標準，小字
  so: { verdict: Verdict; text: string }; // 第二行右：所以
  trace: WeeklyTrace;
}

type WeeklyQuestion =
  | { ok: true; conclusion: Seg[]; verdict: Verdict; steps: WeeklyStep[]; stopped_at: string | null; skipped_why: string | null }
  | { ok: false };

interface WeeklyResponse {
  now: string;                          // 窗口結束，ISO
  week: { from: string; to: string };
  prev: { from: string; to: string };
  upgrade: WeeklyQuestion;
  better: WeeklyQuestion;
  focus: WeeklyQuestion;
}
```

`stopped_at` 有值表示推導停在不夠的那一步，`skipped_why` 是後面為什麼沒畫（Req 7.4）。`trace.kind: "where"` 與 `"none"` 的 `label` 是整句白話。**回應不帶**：任務標題與內文、路徑、動作紀錄的指令與輸出、commit 訊息（Req 10.2、10.3）。

### 6.2 計算（Full Block）

**窗口。** `to` = `now` 取到 `WINDOW_BUCKET_MS` 的整數倍（往前），`week` = `[to − 7 天, to)`，`prev` = `[to − 14 天, to − 7 天)`。窗口邊界是左閉右開。

**派工列的時間（`DispatchRow`）。** 欄位 `at`、`running`（數字，或編號陣列，兩種都收：大於 0 或陣列非空算有工人在跑）、`halt`（字串或 `null`，空字串當 `null`）、`machine.cpu.wait`（0 到 1 的數字，沒有或 `null` 就是沒有機器資料）。一列代表的時間是 `min(下一列的 at − 這一列的 at, ROW_GAP_MAX_MS)`；窗口最後一列到 `to` 或 `ROW_GAP_MAX_MS`，取小的。

**第一題 `computeUpgrade`。**

| 步驟 | 看到什麼 | 標準 | 所以 |
|---|---|---|---|
| 1 夠不夠 | 本週列涵蓋的天數（第一列到最後一列，一位小數）、有事做的時數（`running` 大於 0 或 `halt` 非空的列，時間加總） | 涵蓋 ≥ `COVER_MIN_DAYS`，而且有事做的時數 > 0 | 不夠：停在這裡，結論「還不能判斷」（`unknown`），不畫後面，`skipped_why` 寫還差幾天 |
| 2 Claude | `halt` 是 `usage-limit` 的列的時間加總，占有事做時間的百分比（整數） | 達 `STOP_SHARE_PCT` | `over`（撞到用量上限，擋住了）或 `pass` |
| 3 GitHub | `halt` 是 `github-quota` 的列的時間加總與百分比 | 同上 | 同上 |
| 4 CPU | 有機器資料的列：`wait` × 該列時間的加總，占「有事做且有機器資料」的時間；另寫有機器資料的天數 | 達 `CPU_WAIT_SHARE_PCT` | `watch`（偏擠，會變慢，但沒有停）或 `pass` |

結論：Claude 與 GitHub 達標的都列為「先看」（兩項都達標就兩項都寫），並寫其餘各項的狀況；只有 CPU 達標寫「偏擠，會變慢，但沒有停」；都沒達標寫「這週沒有明顯被擋」。Claude 與 GitHub 達標用 `over`，不推薦規格（Req 2.9）。

追查：第 1 步 `none`（label 寫「這是紀錄本身的涵蓋範圍，沒有名單」）；第 2、3 步 `spans`：同一個 `halt` 原因、相鄰列相隔不超過 `SEGMENT_GAP_MAX_MS` 的合成一段，`from` 是第一列的 `at`，`to` 是最後一列的 `at` 加它那一列的時間；第 4 步 `spans` 的 `reason` 是 `cpu`：連續 `wait > 0` 的列（相隔同上）合成一段，`share_pct` 是該段的時間加權平均排隊比例（整數）。名單全部帶，由新到舊。

**第二題 `computeBetter`。**

| 名詞 | 定義 |
|---|---|
| 做完的任務 | 動作紀錄裡有一輪站別是 `上線` 的任務；它屬於「最早那一輪上線的 `at`」落在的那一週 |
| 一筆任務的 token | 那筆任務**所有輪**的 `tokens` 加總（不分窗口），缺 token 的輪不計；整筆都缺不算進中位數 |
| 一筆任務跑多久 | 所有輪的 `ms` 加總；缺的輪不計，整筆都缺不算進中位數 |
| 重做率 | 在該週做完的任務裡，對實作、審查、驗證三站，（任務，站）組有一輪以上才算一組；有兩輪以上的組數 ÷ 全部組數；沒有任何組是 `null` |
| 變化 | `(本週 − 上週) ÷ 上週`，四捨五入到整數百分比。三個指標都是越低越好。上週是 0 而本週大於 0：寫「從 0 到 X」，判 `worse`；兩週都是 0：沒有變化 |
| 指標判斷 | 變化超過 `CHANGE_PCT` 往下是 `better`，往上是 `worse`，否則 `plain`（沒有明顯變化）；有一週沒有資料是 `unknown`，不用它判斷（Req 3.5） |

步驟：1 夠不夠（兩週做完的筆數，標準 `DONE_MIN_TASKS`；任何一週不夠就停）、2 token 中位數、3 跑多久中位數、4 重做率、5 綜合、6 那週改了什麼。

綜合：`better` 的指標 ≥ 2 且沒有 `worse`，結論「變好」（`better`）；`worse` ≥ 2 且沒有 `better`，結論「變差」（`over`）；其餘「看不出來」（`plain`），並列出各指標的變化。第 5 步 `trace` 是 `none`（label：「結論由上面幾步推出來，沒有另一份名單」）。

第 6 步：`changes`，`log` 是帳本日期落在兩週內的列，`commits` 是兩週內動過 `.factory/factory.json` 的 commit（只有 `sha` 與時間；讀不到是 `null`，那一步寫「commit 讀不到，只列帳本」，整題不失敗）。`so.verdict` 一律 `plain`，不寫因果（範圍不包含）。

追查：第 2、3 步 `tasks`，`rows` 是算進去的任務，`value` 是那筆的 token 或時間（文字，如「12 萬」「9 分」）；兩週都要列，由 `label` 寫明哪一週，所以每一步帶兩份名單（本週一份、上週一份，同一個 `trace` 用 `rows` 加週別前綴：`task` 與 `value`，`value` 開頭是「本週」或「上週」）。第 4 步 `tasks`，`value` 寫「重做」或「一輪」與站名。

**第三題 `computeFocus`。**

| 名詞 | 定義 |
|---|---|
| 特別重的輪 | 跟 #735 同一個函式 `isHeavy(tokens, median, ratio)`：token ≥ `ratio` × 該站在本週所有輪（含它自己，缺 token 的不算）的中位數。`ratio` 讀 `monitor.outliers.ratio_to_median`，缺或壞用 `HIGH_FACTOR`；該站本週有 token 的輪少於 `monitor.outliers.min_runs`（缺或壞用 3）整站不比 |
| 多花 | 一站特別重的輪各自的（token − 該站中位數）加總 |
| 占比 | 該站多花 ÷ 本週所有輪的 token 加總（整數百分比）。全部缺 token 就是沒有資料 |

步驟：1 夠不夠（本週輪數 ≥ `ROUNDS_MIN`）、2 特別重的輪有幾輪（所有站合計）、3 每一站多花多少（**每一站一步**，由多到少排；這一步的 `trace` 是 `tasks`，列那一站特別重的輪的任務編號，`value` 寫倍數）、4 排第一的站、5 上週同一站的對照（只並排：上週同站多花多少、占比；不當理由）。

排第一：多花最多；平手依序取：該站本週重做率較高、本週輪數較多、`STATIONS` 順序在前，並在步驟寫明用了哪一條。沒有任何一站有特別重的輪：結論「這週沒有特別重的輪」（`plain`），不硬指一站。

第 4 步 `trace`：`where`（連到「用在哪裡」，Req 5.6）；第 5 步 `none`。

三個函式都是純函式，丟錯由路由的 `try/catch` 接住（見 6.3）。

### 6.3 路由與快取（Full Block）

`GET /api/usage/weekly`，回 `WeeklyResponse`，HTTP 200，`Cache-Control: no-store`。只有 GET。

| | |
|---|---|
| 三題各自 try／catch | 一題丟錯只讓那一題是 `{ ok: false }`（Req 9.6）。整條讀不到（目錄不存在）三題都是 `{ ok: false }` |
| 重算的快取 | 結果以「動作紀錄目錄的簽名 + 派工紀錄檔、帳本檔、`factory.json` 的 `size + mtimeMs` + 窗口結束 `to`」為鍵。鍵沒變回上一次的結果，不讀檔、不算（Req 9.5）。`to` 取到 `WINDOW_BUCKET_MS`，所以「現在」往前一分鐘不會讓整週重算 |
| 讀失敗不快取 | 同 `readWhereRounds` |
| 重讀失敗 | 前端留上一次的結果（Req 9.7），伺服器不管 |
| github 模式 | 讀 `.factory/dispatch-rounds.jsonl`、`docs/factory-log.md`、`.factory/factory.json`，其餘路徑不讀（Req 10.6） |
| seed 模式 | 不讀任何真實的檔，讀 `seed/weekly/weekly.json` 裡 `?seed-weekly=` 指到的情境（Req 11.4）。其餘的值丟掉；github 模式不看這個參數 |
| 日誌 | 走既有的日誌中介層，只記時間、路徑樣板、狀態碼、錯誤種類，不記算出來的內容（Req 10.4） |

### 6.4 畫面（Summary Only，欄位來源另列）

`WeeklySection` 掛在 `UsagePage` 所有卡的上方，三欄（窄了直排），每欄上面是結論，下面是步驟。步驟固定兩行，追查可展開，展開後在框裡捲動。圖例寫顏色與字體的意思。已展開的項目由 `WeeklySection` 持有（`Set<string>`，鍵是題目加步驟），重讀不收起（Req 9.9）。

畫面欄位從哪裡來（4.4）：

| 畫面上的 | 從哪裡來 |
|---|---|
| 區頂端的日期範圍 | `WeeklyResponse.week`、`prev`（新） |
| 一句結論 | `WeeklyQuestion.conclusion`（新），片段的 `verdict` 對到顏色 |
| 一步的第一行 | `WeeklyStep.seen`（新） |
| 一步的第二行：標準 | `WeeklyStep.standard`（新） |
| 一步的第二行：所以 | `WeeklyStep.so`（新） |
| 追查名單的任務 | `WeeklyTrace.rows[].task`（新），連到 `#/task/<編號>`（既有路由 `route.ts`） |
| 追查名單的時段與原因 | `WeeklyTrace.rows[].from/to/reason`（新），原因的白話由前端 import `REASON_TEXT`（字樣表，不含數字）轉出 |
| commit 連結 | `WeeklyTrace.commits[].sha`（新）加 `Console.repo`（既有，`state.info.repo`），連到 GitHub 的 commit 頁 |
| 帳本列 | `WeeklyTrace.log[]`（新），就地展開，不連出去 |
| 連到「用在哪裡」 | 同頁錨點，`WhereSection` 的外框多一個 `id`（第 4 塊改 `WhereSection.tsx` 一行） |
| 「還不能判斷」與停在哪一步 | `WeeklyQuestion.stopped_at`、`skipped_why`（新） |
| 一題讀取失敗 | `WeeklyQuestion.ok === false`；整條讀不到沒有上一次的結果：三欄各寫失敗 |

## 7. Data Models

只有第 6.1 節的型別。控制台不存資料；`WeeklyResponse` 每次由紀錄算出，記憶體裡留最近一次的結果當快取（見 6.3）。

## 8. System Flows

```mermaid
sequenceDiagram
  participant P as 用量頁
  participant R as /api/usage/weekly
  participant C as 結果快取
  participant F as 紀錄檔
  P->>R: 每個 tick 一次
  R->>C: 鍵是否沒變
  alt 沒變
    C-->>R: 上一次的結果
  else 變了
    R->>F: 讀派工紀錄、輪、帳本、設定、commit
    R->>R: 三題各算
    R->>C: 存
  end
  R-->>P: WeeklyResponse
```

### 8.1 多久被叫一次 × 一次多貴（4.6）

| | 多久 | 一次做多少事 |
|---|---|---|
| 路由 | 用量頁開著，跟首頁同一條重讀，約 30 秒一次；頁面沒開不叫 | 鍵沒變：一個 `readdir`、動作紀錄每個檔一次 `lstat`（跟 `/api/usage/where` 同一個量級，現有約 1700 個）、三個檔各一次 `stat`，不開檔、不解析、不執行 `git`。鍵變了（紀錄有新內容或窗口進到下一個 10 分鐘）：派工紀錄整檔解析一次（保留 30 天、約每 2 分鐘一列，約兩萬列）、輪的清單線性掃兩遍、帳本解析、`git log` 一次 |
| `git log` | 只有鍵變了才跑 | 一次子行程，路徑只有 `.factory/factory.json`，參數固定 |

兩個乘起來：穩定時約每 30 秒 1700 次 `lstat`，加上 `/api/usage/where` 已有的那一份；重算時一次線性掃描，最多每 10 分鐘一次。輪的清單與 `lstat` 兩條路由共用（同一個 `FsCache`、同一個 `memo`），所以頁面開著時不會讓檔案內容多讀一次。

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| 純函式（`computeUpgrade` 等） | 第一題：不夠停在第一步且後面不畫；剛好 5%、剛好 20%、剛好 3 天的邊界；`running` 是數字與陣列兩種；`halt` 是 `null` 與空字串；沒有機器資料的列不進 CPU 的分母；兩項都達標兩項都寫；三項都沒達標。第二題：剛好 10%、上週 0、兩週都 0、一個指標沒有資料不用它判斷、兩好一壞是看不出來、兩個以上同向且沒有反向才下結論、重做率只算三站、做完的任務算在最早上線那一週。第三題：`ratio` 讀設定、少於 `min_runs` 整站不比、多花的加總、平手規則三層、沒有任何特別重的輪、全部缺 token |
| 讀取器 | 派工紀錄壞行略過、簽名沒變不重讀；帳本表解析（沒有那一節、欄位少、日期壞）；`git log` 失敗回 `null`，不丟錯 |
| 路由 | 一題丟錯其他兩題照回；整條讀不到；`seed-weekly` 在 github 模式被忽略；回應不含標題、內文、路徑、commit 訊息（以型別與一個序列化後找不到固定字串的測試守）；兩條路由共用輪的快取；github 模式沒有任何 octokit 呼叫 |
| **請求預算** | 注入假的 `FsOps`。模擬 60 秒、每 30 秒呼叫 N 次、檔案沒變：派工紀錄、帳本、`factory.json`、每個動作紀錄檔的 `readFileSync` 各 ≤ 1 次，`readdirSync` ≤ N 次，`git log` 呼叫 ≤ 1 次，假的 octokit `request` 呼叫數 = 0。另一條：同一個測試連呼叫 `/api/usage/where` 與 `/api/usage/weekly`，動作紀錄檔內容仍 ≤ 1 次。超過就紅。跑在 `commands.test` 裡（Req 9.5） |
| 前端 | 顏色對照：只有 `better` 用藍；`pass` 與連結是一般文字色；沒超過標準的數字沒有色 class；每一步兩行；`stopped_at` 之後不畫；一題 `ok: false` 只那一欄寫失敗；重讀失敗保留上一次並寫「重讀失敗」；展開的追查在重讀後沒收起；清單全部列出、沒有「另 N 筆」；`aria` 標題與展開狀態；沒有任何 `<button>` 改狀態（不變量 3、5） |
| seed | `seed-verify` 檢查 `weekly.json` 涵蓋預設、資料不夠、沒有被擋、看不出來、變差、一題失敗，且追查名單有一份 ≥ 100 筆、有一個很長的標題；`npm run seed:verify` 照樣通過（Req 11.6） |

## 10. Integration & Migration Notes

順序：1 → 2 → 3 → 4。每一塊合併後 CI 都是綠的：第 1 塊只加型別與常數；第 2 塊加純函式與讀取器，路由還沒接，不影響現有頁面；第 3 塊加路由，前端還不呼叫；第 4 塊接上畫面。

預覽情境（4.5）：第 3 塊登記進 `.factory/contract.json` 的 `preview.scenarios`，`from` 都是 `specs/weekly-conclusion/`：

| 名稱 | 怎麼造 |
|---|---|
| 每週結論：預設 | seed 模式，開 `#/usage`（不加參數）：第一題指出 Claude、第二題變好、第三題指出一站 |
| 每週結論：資料不夠 | `?seed-weekly=thin`：三題都停在第一步 |
| 每週結論：沒有明顯被擋 | `?seed-weekly=quiet`：第一題寫「這週沒有明顯被擋」 |
| 每週結論：看不出來／變差 | `?seed-weekly=unclear`、`?seed-weekly=worse` |
| 每週結論：一題讀取失敗 | `?seed-weekly=fail-upgrade`（也可 `fail-better`、`fail-focus`） |

沒有資料遷移。派工紀錄只讀。`dispatch-rounds.jsonl` 從 2026-12-10 才有、`machine` 從 2026-12-11 才有、只留 30 天：這是資料夠不夠的問題，由第一題的第一步寫明，不是遷移。

## 11. Open Questions / Risks

| # | 項目 | 狀況 |
|---|---|---|
| 1 | **commit 從哪讀。** Req 10.6 說只讀 `.factory/` 與 `docs/` 底下的紀錄，而 Req 3.6 要列 `.factory/factory.json` 的 commit。commit 歷史不在檔案裡，只能叫 `git log`。我的做法：唯讀、參數固定、路徑只有 `.factory/factory.json`、只取 `sha` 與時間、不取訊息；失敗時那一步寫「commit 讀不到，只列帳本」而不是整題失敗。`config.ts` 已經有叫 `git` 的先例（`remote get-url`）。**請廠主在核准 design 時看這一條**：同意就照做；不同意就把「commit」從 Req 3.6 拿掉，只列帳本 | 要廠主看 |
| 2 | 「特別重的輪」的中位數。Req 4.2 寫「其他輪」，#735 的實作是「該站所有輪（含它自己）」。我照 #735（共用 `isHeavy` 與 `medianOf`），兩邊才不會分叉；`min_runs` 只在這一區用，#735 不動 | 照 #735 |
| 3 | 窗口結束取到 10 分鐘。這讓「幾點到幾點」最多落後 10 分鐘，換來沒有新紀錄時不重算整週。畫面的日期範圍寫的是取整後的 `to` | 我定的 |
| 4 | 派工列的時間：一列代表到下一列，最長 10 分鐘。派工停擺時（機器關機）不會被當成「工廠有事做」 | 我定的 |
| 5 | 真實派工紀錄的 `running` 是數字，初始資料的是編號陣列。兩種都收。**共用零件的格式我沒改**，只在讀的時候相容 | 風險小 |
| 6 | 預覽的固定回應檔是手寫的回應，不是從輸入算的。畫面證據看得到每種結論，但「算對」只靠單元測試守 | 接受 |
| 7 | 前端 import `REASON_TEXT`（字樣表），不 import 任何門檻數字。要保證這一點，前端測試掃 `src/web/usage/weekly/` 沒有 `5`、`10`、`20` 的比較式（用 grep 式測試，守 Req 7.6） | 守法 |

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| 1.1、1.2、1.3 | 6.4 `WeeklySection` 與 `QuestionColumn`（第 4 塊） |
| 1.4 | 6.2 窗口；6.1 `WeeklyResponse.week/prev`；6.4 日期範圍 |
| 1.5、1.10 | 6.4 `StepRow`（預設展開、兩行） |
| 1.6、1.7、1.8 | 6.1 `WeeklyStep` 與 `conclusion`；6.2 三個純函式（結論由最後一步推出） |
| 1.9 | 6.4 `WeeklySection`（標題、`aria`、展開狀態）；第 9 節前端測試 |
| 1.11 | 6.1 `REASON_TEXT`；6.2 白話字樣由伺服器給 |
| 2.1–2.9 | 6.2 `computeUpgrade` |
| 3.1–3.5、3.8 | 6.2 `computeBetter` |
| 3.6 | 6.2 第 6 步；6.2 `readFactoryCommits`、`readLogRows`；第 11 節 1 |
| 3.7、7.6 | 6.1 `weekly-rules.ts`（常數只在一處）；第 11 節 7 |
| 4.1–4.8、4.10 | 6.2 `computeFocus` |
| 4.9 | 6.3 只有 GET、無寫入；6.4 沒有控制項 |
| 5.1–5.5、5.9、5.10 | 6.1 `WeeklyTrace`；6.2 各步驟的追查；6.4 `TracePanel` |
| 5.6 | 6.2 第三題第 4 步 `where`；6.4 錨點 |
| 5.7、8.1、8.3、8.4 | 6.3（只有 GET、不打 GitHub）；6.4（沒有按鈕） |
| 5.8 | 6.4 `TracePanel`（展開全部、框內捲動、長項目截斷可看全文）；6.2 名單全部帶 |
| 6.1–6.9 | 6.1 `Verdict`；6.4 `format.ts` 與 `Legend` |
| 7.1–7.4 | 6.2 三個函式的第 1 步與 `stopped_at`、`skipped_why` |
| 7.5 | 6.1 `Verdict` 的 `unknown`（灰） |
| 8.2 | 6.4 `WeeklySection` 寫「只給建議，不改任何東西」 |
| 9.1、9.2、9.3、9.8 | 6.4 版面與樣式 |
| 9.4 | 6.3 重讀；6.4 `useWeekly`（跟 `tick`，不起計時器） |
| 9.5 | 6.3 重算的快取；第 8.1 節；第 9 節請求預算測試 |
| 9.6、9.7 | 6.3 每題各自 try／catch；6.4 `useWeekly` 留上一次 |
| 9.9 | 6.4 展開狀態由 `WeeklySection` 持有 |
| 10.1 | 6.3（前端只收固定的 JSON，不碰憑證） |
| 10.2、10.3 | 6.1 回應不帶的欄位；第 9 節路由測試 |
| 10.4 | 6.3 日誌 |
| 10.5 | 6.2（只讀紀錄，不讀任務內文與留言） |
| 10.6 | 6.3 github 模式只讀三個檔；第 11 節 1 |
| 11.1–11.5 | 第 10 節；`seed/weekly/weekly.json`；6.3 seed 模式 |
| 11.6 | 第 9 節 seed；`seed-verify.mjs` |
