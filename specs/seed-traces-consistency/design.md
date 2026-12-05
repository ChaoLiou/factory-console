# 設計文件 — seed-traces-consistency

來源任務：#95。對應 `requirements.md`（已核准）。

## 1. Overview

預覽的初始資料裡，動作紀錄掛的站與任務走過的站對不上。這一筆改兩樣東西。

1. 改 `seed/traces/`：把每一輪動作紀錄的 `fac.task` 或 `fac.skill` 改到那筆任務真的走過的站。不動 `seed/issues.json`。
2. 加一道測試：每一輪動作紀錄所屬的站，都要是控制台自己算出來「走過」的站。

不改 `src/` 底下任何判斷或顯示動作紀錄的程式。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 初始資料裡每一輪動作紀錄都落在走過的站 | 改 `derive.ts` 怎麼判斷走過（requirements 已排除） |
| 十種極端情況照樣涵蓋 | 在真實資料上檢查一致性（監控站的事） |
| 再不一致就在合併前失敗 | 改 `seed/issues.json`、`seed/pulls.json`、`seed/evidence/` |

## 3. Boundary Commitments

| # | Boundary | 一句話 | 可以獨立合併的理由 |
|---|---|---|---|
| 1 | 動作紀錄搬家 | 改 `seed/traces/` 與引用它的既有測試 | 資料與引用同一個 PR 改，合併後 `npm test` 仍綠 |
| 2 | 一致性測試 | 新增一道測試，擋住以後的不一致 | 在 Boundary 1 之後加，一加就綠；若放前面會是紅的 |

兩塊有先後：2 等 1。

## 4. Architecture

```mermaid
flowchart LR
  A[seed/issues.json] --> C[deriveLine]
  B[seed/traces/] --> D[readTraceIndex]
  D --> C
  C --> E[/api/tasks 每站 visited 與 trace]
  E --> F[新的一致性測試]
  B --> F
```

| 節點 | 是什麼 |
|---|---|
| A | 任務與時間線。這一筆不動 |
| B | 動作紀錄檔。這一筆要改 |
| C | `src/server/line/derive.ts`。「走過」只在這裡算 |
| D | `src/server/local/traces.ts`。壞檔與非八站 skill 在這裡被丟掉 |
| E | 控制台自己的輸出，測試讀它 |
| F | 新測試。只讀 E，不重算「走過」。B 只為了找檔名 |

「走過」的判斷只有 C 一份。測試讀 E 的 `visited`，所以兩套判斷不會分歧（Requirement 3.3）。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `seed/traces/t101-implement-many-rounds.json` | 改名為 `t112-implement-many-rounds.json`，13 個 span 的 `fac.task` 改 112 | 1 |
| `seed/traces/t102-high-tokens-and-cost.json` | 三個 `fac-review` span 的 `fac.task` 改 109。四個 `fac-implement` span 不動 | 1 |
| `seed/traces/t103-blocked-round.json` | `fac.skill` 與 span 的 `name` 改 `fac-spec` | 1 |
| `seed/traces/t101-triage-one-round.json` | 不動 | — |
| `src/server/seed-traces.test.ts` | 前四個 `it` 的任務編號與站改成新位置 | 1 |
| `scripts/seed-verify.test.mjs` | 第 242、243 行的檔名改 `t112-implement-many-rounds.json` | 1 |
| `src/server/seed-consistency.test.ts` | 新增 | 2 |

不動：`src/` 底下除了測試以外的檔案、`seed/issues.json`、`scripts/seed-verify.mjs`。

## 6. Components & Interfaces

這一筆沒有畫面，所以 4.4 的欄位來源不適用。

### 6.1 動作紀錄搬家 —— Summary Only

照任務走過的站，一筆一筆決定去哪。

| 任務 | 走過的站（派工表與時間線推出） | 現在的動作紀錄 | 改成 |
|---|---|---|---|
| #101 | 入口、分辨 | 分辨 1 輪、實作 13 輪 | 分辨 1 輪。實作的 13 輪搬到 #112 |
| #102 | 入口、分辨、實作 | 實作 4 輪、審查 3 輪 | 實作 4 輪不動。審查 3 輪搬到 #109 |
| #103 | 入口、分辨、規格 | 實作 1 輪（被擋過） | 規格 1 輪（被擋過） |
| #109 | 入口、分辨、實作、審查、驗證 | 無 | 審查 3 輪（費用偏高） |
| #112 | 入口、分辨、實作、審查、驗證 | 無 | 實作 13 輪（失敗 3 輪、一輪 no-result） |

#112 的時間線貼過 `fac-ready`、`fac-in-pr`、`fac-review-flagged`，在實作與審查之間來回三趟。`fac-review-flagged` 在派工表對到 `fac-verify`，所以驗證站也算走過。實作站走過是這一筆要的。

為什麼選 #112 放 13 輪：它在實作與審查之間來回三趟，是整份初始資料裡唯一「做很多輪」說得通的任務。為什麼選 #109 放審查：它的標籤是 `fac-review-flagged`，審查站剛做完。

**與 requirements 現況表不同的地方：** 那張表寫 #102 的實作也對不上。查 `.factory/dispatch.py`，`fac-ready` 對到 `fac-implement`，所以 #102 的實作站走過，只有審查沒走過。#103 的 `fac-needs-spec` 對到規格站，所以它的實作才是錯的。這一點不影響任何一條驗收條件，因為條文沒有寫死誰搬去哪。

極端情況落點（Requirement 2.1 與 2.2）：

| 情況 | 落在 | 那一站走過 |
|---|---|---|
| 一站零輪 | #101 規格（沒有紀錄，也沒走過）、#112 分辨（走過但沒有紀錄） | 零輪不是有紀錄，不檢查 |
| 一站一輪 | #101 分辨、#103 規格 | 是 |
| 一站很多輪 | #112 實作 | 是 |
| 失敗多次 | #112 實作 | 是 |
| token 偏高 | #102 實作（4 輪，第 4 輪） | 是 |
| 費用偏高 | #109 審查（3 輪，第 3 輪） | 是 |
| 被擋過 | #103 規格 | 是 |
| 缺欄位、輸入很長、沒有工具呼叫 | #104、#105、#106 分辨 | 是 |

### 6.2 一致性測試 —— Full Block

檔案：`src/server/seed-consistency.test.ts`。照 `seed-traces.test.ts` 的寫法，走真的 `createApp`、`createLineContext`、`createSeedSource`，打 `/api/tasks`。

| 項目 | 規定 |
|---|---|
| 資料來源 | `/api/tasks` 回的每一筆任務的 `line.stations[]`，用 `Station.visited` 與 `Station.trace` |
| 判斷 | 對每一筆任務、每一站：`trace !== null` 時，`visited` 必須為真。不重算 `visited` |
| 要看的輪 | `trace.rounds[].id`（就是 span 的 `spanId`） |
| 找檔名 | 另外掃 `seed/traces/*.json`，能 `JSON.parse` 的才收，建一張 `spanId → 檔名`。壞檔略過 |
| 失敗訊息 | 要含任務編號、站名、檔名。例如「#112 實作站有動作紀錄，但這筆任務沒走過實作站（t112-implement-many-rounds.json）」 |
| 八站以外的 skill | `readTraceIndex` 已丟掉，測試不另寫過濾（Requirement 3.4） |
| 壞檔 | 同上，`readTraceIndex` 已略過；測試找檔名時也略過（Requirement 3.5） |

邊界條件：

| 情況 | 行為 |
|---|---|
| 任務沒有任何動作紀錄 | 不檢查，通過 |
| 找不到某個 `spanId` 的檔名 | 失敗訊息的檔名寫「找不到」，仍然失敗，不吞掉 |
| `seed/traces/` 讀不到 | 測試失敗，指出目錄。空目錄會讓檢查變成空的（見第 11 節） |
| 檢查到零輪 | 測試要先斷言至少檢查到一輪動作紀錄，否則失敗。空檢查不算通過 |

這一道要能被證明有咬合。測試檔裡再放一個「負向」`it`：用一份記憶體裡合成的任務與動作紀錄（#101 實作有紀錄、時間線只有分辨），餵進同一個比對函式，斷言它失敗並且訊息含任務、站、檔名。比對寫成一個可以獨立呼叫的函式，不綁 `/api/tasks`。

## 7. Data Models

不新增。動作紀錄用既有的 OTLP JSON 格式，只改 `fac.task`、`fac.skill`、`name` 三個值。

## 8. System Flows

```mermaid
sequenceDiagram
  participant T as 新測試
  participant R as /api/tasks
  participant D as deriveLine
  participant I as readTraceIndex
  T->>R: 要全部任務
  R->>I: 讀 seed/traces
  R->>D: 每筆任務
  D-->>R: 每站 visited 與 trace
  R-->>T: tasks
  T->>T: trace 有值而 visited 為假就失敗
```

## 9. Testing Strategy

| 層 | 做什麼 |
|---|---|
| 新測試的正向 | 真的初始資料：每一輪都在走過的站 |
| 新測試的負向 | 合成一個不一致的輸入，確認它失敗並報對訊息（見 6.2） |
| 既有測試 | `seed-traces.test.ts` 的前四個 `it` 改成新位置，其餘不動 |
| `seed-verify` | `npm run` 底下的 seed 驗證與它的測試，檔名更新後仍通過十種情況 |
| 手動看 | 驗證站在預覽看 #101（分辨 1 輪、實作標沒走過、沒有紀錄）、#112（實作 13 輪）、#109（審查 3 輪）、#103（規格 1 輪被擋） |

## 10. Integration & Migration Notes

1. 先合併 Boundary 1（資料與引用同一個 PR），再合併 Boundary 2。
2. Boundary 1 之後 `npm test` 要綠：資料搬了而既有測試沒跟上會紅，所以它們在同一個 PR。
3. 沒有資料遷移。初始資料是每次預覽重置的。

## 11. Open Questions / Risks

| # | 事 | 處理 |
|---|---|---|
| 1 | 動作紀錄裡的任務不在 `seed/issues.json`（例如打錯編號）。控制台不為它產生任務，所以 `/api/tasks` 看不到，新測試也抓不到 | 這一筆不處理。要抓就得測試自己讀動作紀錄，會多一套讀法。記在這裡，出事再開任務 |
| 2 | 若有人把 `seed/traces/` 清空，新測試會變成空檢查 | 6.2 已規定先斷言至少檢查到一輪 |
| 3 | requirements 現況表對 #102 寫錯了（見 6.1） | 不改已核准的 requirements，記在這裡。條文不受影響 |

要廠主回答：無。

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1 每一輪都在走過的站 | 6.1 搬家（Boundary 1）；6.2 測試（Boundary 2） |
| R1.2 有紀錄的站不標沒走過 | 6.1；`visited` 為真由派工表推出，6.2 檢查 |
| R1.3 `fac-triage` 只有分辨站紀錄 | 6.1 的 #101 |
| R1.4 #107 維持不顯示 | 6.1 不動 `t107-not-a-station-skill.json`；`seed-traces.test.ts` 既有 `it` 持續檢查 |
| R1.5 不改 `seed/issues.json` | 第 5 節不動清單 |
| R2.1 十種情況涵蓋 | 6.1 極端情況落點；`seed-verify.mjs` 持續檢查 |
| R2.2 每種落在走過的站 | 6.1 極端情況落點；6.2 測試 |
| R2.3 保持合成 | 第 5 節只改既有合成檔；`seed-verify.mjs` 既有的 `/home/` 檢查 |
| R2.4 不引入終端使用者內容 | 第 7 節只改三個值，不加新文字 |
| R3.1 `npm test` 檢查 | 6.2 |
| R3.2 失敗訊息含任務、站、檔案 | 6.2 失敗訊息 |
| R3.3 用控制台自己的判斷 | 第 4 節；6.2 判斷欄 |
| R3.4 略過八站以外的 skill | 6.2 |
| R3.5 略過壞檔 | 6.2 |
| R4.1 不變量照樣成立 | 第 2 節不動判斷與顯示 |
| R4.2 三條指令照樣通過 | 第 9 節；第 10 節順序 |
| R4.3 不改 `src/` 判斷或顯示 | 第 5 節只動測試 |
| R4.4 同一個 PR 更新引用 | 第 5 節 Boundary 1 的兩個測試檔 |

| 塊 | 對到的驗收條件 |
|---|---|
| 6.1 動作紀錄搬家 | R1.1–1.5、R2.1–2.4、R4.4 |
| 6.2 一致性測試 | R1.1、R1.2、R2.2、R3.1–3.5 |
