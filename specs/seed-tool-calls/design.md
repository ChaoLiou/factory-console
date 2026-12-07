# 設計文件 — seed-tool-calls

來源任務：#230。對應 `requirements.md`（已核准）。

## 1. Overview

預覽的初始資料裡，#112 實作站的 13 輪都沒有工具呼叫，驗證站展開任何一列都只看到空的。這一筆做三件事。

1. 在 `seed/traces/t112-implement-many-rounds.json` 加幾筆工具呼叫的 span，掛在既有的幾輪之下。
2. 在 `src/server/seed-traces.test.ts` 加一個 `it`，鎖住 #112 的工具呼叫形狀。
3. 在 `.factory/contract.json` 的 `preview.scenarios` 加一條。

不改 `src/` 底下任何顯示或讀取動作紀錄的程式，不改 `seed/issues.json`。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| #112 有幾輪帶工具呼叫，涵蓋一筆、多筆、被擋、輸入很長 | 改展開行為（#198 的事） |
| 至少一輪維持沒有工具呼叫 | 新加任務到 `seed/issues.json` |
| 驗證站從 `contract.json` 讀得到這個情境 | 改 #101、#103、#105 的工具呼叫 |
| 輪數、結果、模型、token、費用、時間不變 | 加網址參數造情境 |

## 3. Boundary Commitments

| # | Boundary | 一句話 | 可以獨立合併的理由 |
|---|---|---|---|
| 1 | #112 的工具呼叫 | 補資料、補測試、登記情境，三樣同一塊 | 只加 span 與一個 `it`，既有測試不受影響，合併後 `npm test`、`seed:verify` 仍綠。登記放同一塊，因為它描述的就是這份資料，分開合併會出現「登記了但資料沒有」 |

只有一塊。它改的檔案少，而且互相咬住，拆開沒有好處。

## 4. Architecture

```mermaid
flowchart LR
  A[t112 動作紀錄檔] --> B[readTraceIndex]
  B --> C[/api/tasks 實作站 trace/]
  C --> D[新的 it]
  E[contract.json scenarios] --> F[驗證站]
  A --> F
```

| 節點 | 是什麼 |
|---|---|
| A | `seed/traces/t112-implement-many-rounds.json`。這一筆要改 |
| B | `src/server/local/traces.ts`。依 `parentSpanId` 把子 span 掛到根 span 下。不動 |
| C | 控制台自己的輸出，`rounds[].tools` 與 `rounds[].blocked` |
| D | `src/server/seed-traces.test.ts` 新增的 `it` |
| E | `.factory/contract.json`。這一筆加一條 |
| F | 驗證站讀 E 找情境，在預覽操作 A 的資料 |

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `seed/traces/t112-implement-many-rounds.json` | 加 6 個子 span；第 4 輪的 `fac.blocked` 由 0 改 1 | 1 |
| `src/server/seed-traces.test.ts` | 新增一個 `it`，只加不改 | 1 |
| `.factory/contract.json` | `preview.scenarios` 加一條，既有三條不動 | 1 |

不動：`src/` 底下除了那一個測試以外的檔案、`seed/issues.json`、`scripts/seed-verify.mjs`、其他 `seed/traces/` 檔案。

## 6. Components & Interfaces

這一筆沒有畫面程式，所以 4.4 的欄位來源不適用。畫面欄位由 #198 負責。

### 6.1 #112 的工具呼叫 —— Full Block

碰資料格式，而且有多個極端量要涵蓋，所以寫清楚。

格式照 `t103-blocked-round.json` 與 `t105-long-input.json` 的既有子 span：`parentSpanId` 指向輪的 `spanId`，屬性 `tool.name`、`input.value`、`fac.tool.denied`；被擋的 `status.code` 是 2、`message` 是 `denied`，其餘 `status.code` 是 1。

13 輪裡動 3 輪，其他 10 輪維持沒有工具呼叫：

| 輪（`spanId`） | 原結果 | 工具呼叫 | 涵蓋 |
|---|---|---|---|
| `b101000000000002` | success | 1 筆：`Read`，輸入 `src/example.ts`，沒被擋 | R1.1 |
| `b101000000000004` | error | 2 筆：`Bash` 輸入 `curl https://example.invalid/`，被擋；`Edit` 輸入 `src/example.ts`，沒被擋。這一輪 `fac.blocked` 設 1 | R1.2、R1.4 |
| `b101000000000006` | success | 3 筆：`Read`、`Grep`、`Bash`。`Bash` 的輸入是 400 字元以上的合成長字串，結尾有 `END-OF-LONG-INPUT` | R1.2、R1.5 |
| 其餘 10 輪 | 不變 | 無 | R1.3 |

規定：

| 項目 | 規定 |
|---|---|
| 新 span 的 `spanId` | 用 `d112` 開頭的 16 位字串，例如 `d112000000000201`。`readTraceIndex` 同一個 `spanId` 取先讀到的，所以不可以跟任何既有檔案重複 |
| 新 span 的 `traceId` | 與那一輪相同 |
| 時間 | `startTimeUnixNano` 與 `endTimeUnixNano` 落在那一輪的起訖之間，每筆 1 到 2 秒 |
| 長輸入 | 純合成的 ASCII，不含 `/home/`、不含 `<script>`（那一種已由 #105 涵蓋）。長度超過 300 字元，server 會截斷 |
| 內容 | 只用 `example`、`example.invalid` 這類合成字樣，不含任何終端使用者內容（R2.5） |

邊界條件：

| 情況 | 行為 |
|---|---|
| 第 4 輪 `fac.blocked` 與被擋的筆數 | 兩者要相等，都是 1。照 `t103` 的慣例，`blocked` 與被擋工具呼叫一致 |
| 既有欄位 | 13 輪的 `fac.result`、`fac.exit_code`、`fac.num_turns`、`llm.model_name`、`llm.token_count.total`、`llm.cost.total`、起訖時間一個字都不改（R2.1）。`fac.blocked` 是唯一動到的既有欄位，R2.1 沒有把它列進不變的清單 |
| `repeated_failure`、`failed_rounds`、`tokens_high`、`duration_high` | 只看結果、token、時間，所以不受影響 |

### 6.2 鎖住形狀的測試 —— Summary Only

在 `seed-traces.test.ts` 加一個 `it`，走既有的 `tasks()` 取 #112 的實作站，斷言：至少一輪恰有 1 筆、至少一輪 2 筆以上、至少一輪是空的、至少一筆 `denied` 為真、至少一筆 `input_truncated` 為真。再斷言 13 輪的 `result`、`model`、`tokens`、`cost`、`duration_ms` 與補之前一樣。

「與補之前一樣」的做法：測試裡寫死 13 輪的 `tokens` 與 `cost`（資料就在上面那份檔案裡）。不另外讀檔比對。

### 6.3 情境登記 —— Summary Only

`preview.scenarios` 加一條：

| 欄位 | 內容 |
|---|---|
| `name` | `#112 有帶工具呼叫的輪次` |
| `how` | `seed 模式，開 #112 的詳細頁，實作站的動作紀錄表：第 2 輪 1 筆、第 4 輪 2 筆（1 筆被擋）、第 6 輪 3 筆（1 筆輸入很長），展開那幾列。第 1 輪展開是空的` |
| `from` | `specs/seed-tool-calls/` |

「第幾輪」指實作站 13 輪依開始時間由舊到新數。既有三條原樣保留（R3.4）。

## 7. Data Models

不新增。用既有的 OTLP JSON 格式，只多幾個子 span。

## 8. System Flows

```mermaid
sequenceDiagram
  participant V as 驗證站
  participant C as contract.json
  participant S as 預覽（seed 模式）
  V->>C: 讀 scenarios
  C-->>V: #112 有帶工具呼叫的輪次
  V->>S: 開 #112，展開第 2、4、6、1 輪
  S-->>V: 1 筆、2 筆含被擋、3 筆含長輸入、空
```

## 9. Testing Strategy

| 層 | 做什麼 |
|---|---|
| 新的 `it` | 見 6.2 |
| 既有測試 | `seed-traces.test.ts` 其餘 `it`、`seed-verify.test.mjs` 不改，持續通過 |
| `seed:verify` | 既有檢查（被擋的一輪、長輸入、無工具呼叫的一輪）由別的任務供應，持續成立 |
| 四條指令 | `npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` |
| 驗證站證據 | 預覽裡開 #112，展開第 2、4、6、1 輪，錄下 |

## 10. Integration & Migration Notes

1. 一塊，一個 PR。資料、測試、登記一起合併。
2. 沒有資料遷移。初始資料每次預覽重置。
3. 與 #198 無先後：資料先到的話，現有畫面就看得到工具呼叫；#198 重做完，驗證站才錄得到它的展開。

## 11. Open Questions / Risks

| # | 事 | 處理 |
|---|---|---|
| 1 | `fac.blocked` 是 13 輪裡唯一被改的既有欄位 | R2.1 沒有把它列進不變的清單，而且不改的話第 4 輪會出現「被擋的呼叫但 blocked 是 0」，與 `t103` 不一致。這裡照一致的做 |
| 2 | 「第幾輪」的排序依開始時間。#198 若改排序（例如新的在上），`how` 的描述會對不上 | `how` 寫的是由舊到新。#198 改了就由它的任務改這一條 |
| 3 | 6 個新 span 的 `spanId` 與別的檔案撞到 | 6.1 規定用 `d112` 開頭，現有檔案沒有 `d112` |

要廠主回答：無。requirements 的兩題建議（補在 #112、要登記）已隨 requirements 核准。

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1 一輪有 1 筆以上 | 6.1 第 2 輪、第 4 輪、第 6 輪；6.2 |
| R1.2 一輪有 2 筆以上 | 6.1 第 4 輪、第 6 輪；6.2 |
| R1.3 一輪沒有 | 6.1 其餘 10 輪；6.2 |
| R1.4 被擋的 | 6.1 第 4 輪；6.2 |
| R1.5 輸入很長 | 6.1 第 6 輪；6.2 |
| R1.6 掛在 #112 的輪之下 | 6.1 規定 `parentSpanId`；6.2 從 #112 實作站讀 |
| R2.1 輪的欄位不變 | 6.1 邊界條件；6.2 寫死的 token 與費用 |
| R2.2 不改 `seed/issues.json` | 第 5 節不動清單 |
| R2.3 不改 #101、#103、#105 | 第 5 節只動一個動作紀錄檔 |
| R2.4 保持合成 | 6.1 內容規定 |
| R2.5 不含終端使用者內容 | 6.1 內容規定 |
| R2.6 不變量照樣成立 | 第 2 節 Non-Goals；只加資料 |
| R2.7 不改 `src/` 的程式 | 第 5 節只加一個測試 |
| R2.8 四條指令通過 | 第 9 節 |
| R3.1 有一條情境 | 6.3 |
| R3.2 三個欄位，`from` 指向本功能 | 6.3 |
| R3.3 `how` 說明哪一筆、哪一列 | 6.3 |
| R3.4 既有三條不變 | 6.3；第 5 節 |

| 塊 | 對到的驗收條件 |
|---|---|
| 6.1 #112 的工具呼叫 | R1.1–1.6、R2.1–2.5 |
| 6.2 鎖住形狀的測試 | R1.1–1.6、R2.1、R2.8 |
| 6.3 情境登記 | R3.1–3.4 |
