# 設計文件 — console-traces

來源任務：#62。需求在 `requirements.md`，已核准，這一版沒有動它。

這是第一版。

## 1. Overview

控制台對每一筆任務、每一站都回「沒有動作紀錄」，因為 `src/server/local/traces.ts` 是空殼。這一筆讓它讀 `.factory/traces/` 的 span，把那一站對這筆任務跑過的每一輪算成總計加逐輪，交給「各站做過的事」的動作紀錄卡顯示。

動的地方：`src/server/local/`（讀與算）、`StationView.trace` 的型別、`src/web/line/StationPanel.tsx` 的動作紀錄卡、`seed/`。不動：按鈕、GitHub 事件、安全標頭、`SPEC.md`、`.factory/` 底下任何檔案。

讀的格式由 `.factory/trace.py` 寫出（OTLP JSON）。控制台只讀，不寫。

名詞對照，避免與 requirements 混用：

| 詞 | 在這份設計的意思 |
|---|---|
| 一輪 | 一個根 span，也就是 `run-worker.sh` 跑一次 |
| 輪數（總計） | 一站有幾個根 span |
| 對話輪數（每一輪） | 根 span 的 `fac.num_turns`。requirements 兩處都叫「輪數」，見第 11 節第 2 題 |
| 工具呼叫 | 根 span 底下的一個子 span |

---

## 2. Goals / Non-Goals

**Goals**

- 一站的總計與逐輪，缺欄位不當 0
- 失敗多次、token 偏高、費用偏高標得出來，而且畫面上寫出規則
- 工具呼叫的輸入一律當純文字
- 預覽讀合成的動作紀錄，涵蓋 Requirement 5 第 2 條那十種情況

**Non-Goals**

照 `requirements.md` 的「不包含」。這份設計另外不做：

- 跨請求的快取。不變量 4 要求關掉再打開跟 repo 上一樣，每次請求重讀
- 讀目錄以外的任何檔案，包括 `fac.run_log` 指到的 `.jsonl`
- 改 `.factory/trace.py` 或任何寫 span 的東西
- 新的 API 路由。動作紀錄跟著現有的 `Task.line.stations[].trace` 一起回，不另開

---

## 3. Boundary Commitments

切成五塊，一塊一筆子任務。

| | Boundary | 一句話 | 深度 |
|---|---|---|---|
| T1 | 讀 span 與歸站 | 把 `.factory/traces/` 的檔案讀成每一輪，缺欄位是「沒有」 | Full Block |
| T2 | 總計與標示 | 從每一輪算總計、失敗多次、偏高 | Full Block |
| T3 | 接進產品產線推導 | 取代空殼，依 `source` 選目錄，型別進 `StationView.trace` | Summary Only |
| T4 | 動作紀錄卡 | 在站的分頁畫總計、逐輪、工具呼叫、標示與規則 | Full Block |
| T5 | 初始資料與預覽 | `seed/traces/` 合成十種情況，`seed:verify` 檢查涵蓋 | Summary Only |

依賴順序：T1 → T2 → T3 → T4 → T5。

每一塊合併之後 CI 照樣綠，理由見第 10 節。

---

## 4. Architecture

```mermaid
flowchart LR
  F[".factory/traces/*.json<br/>或 seed/traces/*.json"] --> R["T1 讀與歸站"]
  R --> S["T2 總計與標示"]
  S --> D["T3 deriveLine"]
  D --> A["Task.line.stations[].trace"]
  A --> C["T4 動作紀錄卡"]
```

| 流程 | 說明 |
|---|---|
| 讀 | 每一次請求掃一次目錄，建一份「任務編號到一輪」的索引。同一次請求裡每一筆任務共用它 |
| 算 | 總計與標示在 server 算好，前端只畫。門檻常數放 `src/shared/`，server 判斷與畫面上的規則說明讀同一份 |
| 送 | 跟著現有的任務回應走，沒有新路由，沒有新權限 |
| 畫 | 純文字。沒有 `dangerouslySetInnerHTML`，沒有 Markdown 轉換 |

資安：這一筆只讀本機檔案，不碰憑證，不碰 GitHub，不改 CSP。`.factory/traces/` 不進版本控制（`.gitignore` 已列），預覽讀的是 `seed/traces/`，所以預覽的容器裡沒有真的紀錄。

---

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/shared/model.ts` | 改：新增 `StationTrace`、`TraceRound`、`TraceToolCall`、`TraceSummary`；`StationView.trace` 從 `unknown \| null` 改成 `StationTrace \| null` | T3 |
| `src/shared/trace-rules.ts` | 新增：門檻常數與規則說明文字 | T2 |
| `src/server/local/traces.ts` | 改寫：`readTraceIndex(dir)`，取代空殼 | T1 |
| `src/server/local/trace-stats.ts` | 新增：總計與標示 | T2 |
| `src/server/local/traces.test.ts` | 改寫 | T1 |
| `src/server/local/trace-stats.test.ts` | 新增 | T2 |
| `src/server/line/derive.ts` | 改：`getTrace` 換成吃索引 | T3 |
| `src/server/routes/read.ts`、`src/server/main.ts` | 改：`LineContext` 多一個取索引的函式，每次請求取一次 | T3 |
| `src/web/line/StationPanel.tsx` | 改：動作紀錄那一張卡 | T4 |
| `src/web/line/TraceCard.tsx` | 新增：卡的內容 | T4 |
| `seed/traces/*.json` | 新增：合成的 span | T5 |
| `scripts/seed-verify.mjs` | 改：多檢查動作紀錄的十種情況 | T5 |

`src/web/time.ts` 的 `formatTime` 已是絕對時間（UTC），照用。

---

## 6. Components & Interfaces

### T1 讀 span 與歸站 — Full Block

```mermaid
flowchart TD
  A["目錄"] --> B{"讀得到"}
  B -- 否 --> E["空索引"]
  B -- 是 --> C["逐檔讀"]
  C --> D{"合法 OTLP JSON"}
  D -- 否 --> X["略過這個檔案"]
  D -- 是 --> G["取根 span 與其子 span"]
  G --> H{"fac.skill 屬於八站"}
  H -- 否 --> Y["丟掉"]
  H -- 是 --> I["依 fac.task 進索引"]
```

介面：

| | |
|---|---|
| 函式 | `readTraceIndex(dir: string): TraceIndex`。同步或非同步由實作決定，錯誤一律吞下回空 |
| `TraceIndex` | 任務編號對應到「站名對應到一輪的陣列」。查不到回空陣列 |
| 目錄 | github 模式 `<local_path>/.factory/traces`，seed 模式 `<root>/seed/traces`。seed 模式不讀前者（Requirement 5 第 1 條） |

判斷規則：

| 判斷 | 規則 |
|---|---|
| 根 span | 沒有 `parentSpanId` 的 span。一個檔案可有多個 |
| 屬於哪一筆任務 | 根 span 的 `fac.task`（`intValue` 是字串，轉成整數；轉不出來就丟掉那個根 span） |
| 屬於哪一站 | 根 span 的 `fac.skill`，對照八站的 skill 名稱（`STATION_SKILL`）。對不上就丟掉，`fac-improve-*` 在這裡被丟 |
| 子 span | `parentSpanId` 等於根 span 的 `spanId` 的那些 |
| 檔名 | **不用。** 檔名只是人看的，歸屬只看 span 屬性 |

每一輪的欄位，缺了就是 `null`，不是 0：

| 欄位 | 來源屬性 |
|---|---|
| 開始時間 | `startTimeUnixNano`，轉成 ISO 8601（UTC）。缺或不是數字就丟掉這一輪，因為排序與顯示都靠它 |
| 結果 | `fac.result` 加 `fac.exit_code`，見下表 |
| 對話輪數 | `fac.num_turns` |
| 模型 | `llm.model_name` |
| token 總數 | `llm.token_count.total` |
| 費用（美元） | `llm.cost.total`，來源是 `total_cost_usd`（`.factory/trace.py`） |
| 被擋次數 | `fac.blocked` |

結果只有三種，對到 Requirement 3 第 1 條的「成功、失敗、其他」：

| 結果 | 條件 |
|---|---|
| 成功 | `fac.result` 是 `success`，而且 `fac.exit_code` 是 0 或沒有 |
| 失敗 | `fac.result` 是 `error`，或 `success` 但 `fac.exit_code` 不是 0 |
| 其他 | `no-result`、缺，或不認得的值 |

這與 `trace.py` 的 `ok = outcome == "success" and a.exit == 0` 一致。

工具呼叫（子 span）：

| 欄位 | 來源 | 缺的時候 |
|---|---|---|
| 工具名稱 | `tool.name`，沒有就用 span 的 `name` | 兩個都沒有就丟掉這個子 span |
| 輸入 | `input.value` | 空字串。顯示上限見下 |
| 開始時間 | `startTimeUnixNano` | `null`，排在最後 |
| 被擋 | `fac.tool.denied` 為 true | false |
| 結果 | `status.code` 是 2 就是失敗，否則成功 | 成功 |

輸入的上限：**300 個字元（以 Unicode 字元計，不是位元組）。** 超過就在 server 截斷，並帶 `truncated: true`。截斷在 server 做，是為了不把幾十 KB 的指令全文送進瀏覽器。全文不在這個回應裡，控制台因此也不會顯示全文，這是 Requirement 4 第 6 條要的。

邊界條件：

| 情況 | 行為 |
|---|---|
| 目錄不存在、不是目錄、讀不到 | 空索引 |
| 單一檔案讀不到、不是 JSON、頂層沒有 `resourceSpans` | 略過那個檔案，其他照讀 |
| 一個檔案的根 span 有一個壞了 | 只丟那一個 |
| 同一個 `spanId` 出現兩次 | 取先讀到的。檔案依檔名排序讀，所以結果每次一樣 |
| 目錄裡有非 `.json` 的檔案 | 不讀 |
| 目錄裡有符號連結指到目錄外 | 不跟。只讀一般檔案 |
| 檔案很大 | 單檔超過 5 MB 就略過，並視為不合法。避免一個壞檔拖垮每一次請求 |

### T2 總計與標示 — Full Block

介面：`summarize(rounds: TraceRound[]): StationTrace`。純函式，不讀檔、不看時間。

輸出 `StationTrace`：

| 欄位 | 內容 |
|---|---|
| `rounds` | 依開始時間由舊到新。開始時間相同的依 `spanId` 排，讓結果固定 |
| `summary.rounds` | 輪數 |
| `summary.failed_rounds` | 結果是「失敗」的輪數 |
| `summary.tokens` | 有 token 的那幾輪的總和，一輪都沒有就是 `null` |
| `summary.tokens_missing` | 缺 token 的輪數 |
| `summary.cost` | 同上，費用 |
| `summary.cost_missing` | 缺費用的輪數 |
| `summary.blocked` | 有 `fac.blocked` 的那幾輪的總和；缺的輪略過，計入 `blocked_missing` |
| `summary.models` | 去重後的模型，依第一次出現的順序。全缺就是空陣列 |
| `repeated_failure` | `failed_rounds >= 2` |
| 每一輪的 `tokens_high`、`cost_high` | 見下 |

門檻常數在 `src/shared/trace-rules.ts`：

| 常數 | 值 | 來源 |
|---|---|---|
| `FAIL_REPEAT_MIN` | 2 | 廠主：「三題都照建議」，requirements 待決定表第 1 題 |
| `HIGH_FACTOR` | 2 | 同上，第 2 題 |
| `HIGH_MIN_ROUNDS` | 3 | 同上，第 2 題 |
| 規則說明文字 | 由上面三個常數組出來，不手寫數字 | Requirement 6 第 5 條 |

偏高的算法，對 token 與費用各算一次：

1. 這一站對這筆任務的輪數少於 3，全部不判斷。
2. 取有值的那幾輪（缺的不算，Requirement 6 第 6 條），算中位數。中位數**包含被判斷的那一輪自己**，因為 requirements 寫「所有輪」。
3. 一輪的值大於等於中位數乘 2，就標偏高。缺值的那一輪不標。
4. 中位數是 0 的時候：值大於 0 的輪都會被標。這是「達 2 倍」的字面結果，列進第 11 節第 3 題。
5. 偶數個值的中位數取中間兩個的平均。

只拿同一站對這筆任務的輪比。索引本來就是「任務、站」分開的，所以不會跨任務（Requirement 6 第 7 條）。

### T3 接進產品產線推導 — Summary Only

把 `derive.ts` 裡 `getTrace(task.number, station)` 換成從索引取 `summarize(索引[任務][站])`。一輪都沒有的站回 `null`，畫面就是「沒有動作紀錄」，跟現在的單元測試預期同一個形狀。

`LineContext` 多一個「取索引」的函式，跟 `dispatchRecords` 同一個寫法：依 `source` 選目錄。`read.ts` 每一次請求取一次，傳給每一筆任務。

`StationView.trace` 的型別改成 `StationTrace | null`。這是型別變窄，`StationPanel.tsx` 目前把它當 `unknown` 印 JSON，T3 合併後那一行要能編譯。T3 只做到讓它編譯、行為不變；真的畫法在 T4。

### T4 動作紀錄卡 — Full Block

動作紀錄卡是「各站做過的事」每個分頁裡的一張卡，位置照 #58，不在這裡定。方案是 `ui/traces-hybrid.html`。

卡由上而下：

| 區 | 內容 | 對到 |
|---|---|---|
| 標題 | 主標題「動作紀錄」，副標題「共 N 輪」 | Requirement 2 第 6 條、Requirement 3 第 4 條 |
| 失敗多次的框 | `repeated_failure` 為真才出現：圖示、「失敗多次」、失敗輪數 | Requirement 6 第 1、4 條 |
| 總計 | 輪數、失敗輪數、token、費用、被擋、模型；有缺的輪就在旁邊標「不含缺的 N 輪」 | Requirement 2 第 3、9 條 |
| 規則說明 | 「失敗多次」與「偏高」的規則，讀 `trace-rules.ts` | Requirement 6 第 5 條 |
| 逐輪 | 每輪一列：開始時間、結果、對話輪數、模型、token、費用、被擋；token 與費用旁可有「偏高」 | Requirement 2 第 4、5、10 條，Requirement 6 第 2、3、4 條 |
| 工具呼叫 | 點開一輪才出現 | Requirement 4 |

規則：

| 項目 | 做法 |
|---|---|
| 結果 | 圖示加文字加顏色三樣都有：成功、失敗、其他 |
| 缺欄位 | 顯示「沒有」。總計的格子在 `null` 時也顯示「沒有」，不顯示 0 |
| 被擋 > 0 | 那一列用圖示加「被擋 N 次」標出來 |
| 沒有任何一輪 | 卡裡寫「沒有動作紀錄」，不畫總計，不畫規則說明 |
| 工具呼叫清單 | 預設收起。用 Mantine 的 `Collapse` 加可聚焦的 `UnstyledButton`，`aria-expanded` 帶狀態，Enter 與空白鍵都能開關 |
| 展開與收起 | 只改元件自己的狀態。不呼叫任何 API |
| 工具呼叫的列 | 工具名稱、輸入、開始時間、結果；被擋的用圖示加「被擋」 |
| 輸入 | 放在 `<code>` 或 `<pre>` 裡當文字節點。有 `truncated` 就在後面加「…已截斷」 |
| 沒有工具呼叫 | 展開後寫「這一輪沒有工具呼叫」 |
| 時間 | `formatTime`，絕對時間（UTC） |
| 費用 | 美元，小數兩位；小於 0.01 顯示「小於 $0.01」；缺的顯示「沒有」 |
| token | 加千分位 |
| 亮與暗 | 只用 Mantine 的主題色，不寫死色碼。圖示形狀與文字不隨模式變 |

### T5 初始資料與預覽 — Summary Only

`seed/traces/` 放合成的 OTLP JSON，格式與 `trace.py` 寫的一樣。**不從真實的 `.factory/traces/` 複製。** 時間寫死在檔案裡，所以逐像素比對時動作紀錄卡沒有會自己變的區域，**容許清單不需要新增項目**（Requirement 5 第 8 條）。

涵蓋的十種情況，掛在 `seed/issues.json` 裡既有或新增的任務下：

| # | 情況 | 對到 |
|---|---|---|
| 1 | 一站零輪 | Requirement 2 第 7 條 |
| 2 | 一站一輪 | 基本形 |
| 3 | 一站很多輪（至少 12 輪） | 排序、捲動 |
| 4 | 失敗多次的一站（至少 2 輪失敗） | Requirement 6 第 1 條 |
| 5 | token 偏高的一輪（站內至少 3 輪） | Requirement 6 第 2 條 |
| 6 | 費用偏高的一輪 | Requirement 6 第 3 條 |
| 7 | 被擋過的一輪（輪與工具呼叫都有） | Requirement 2 第 10 條、Requirement 4 第 5 條 |
| 8 | 缺欄位的一輪（缺 token、缺費用、缺模型） | Requirement 2 第 8、9 條、Requirement 6 第 6 條 |
| 9 | 輸入很長的工具呼叫（超過 300 字元，含一行像 HTML 的字） | Requirement 4 第 6、8 條 |
| 10 | 一輪沒有工具呼叫 | Requirement 4 第 7 條 |

另外各放一個：不屬於八站的 skill 的 span（驗證被丟掉）、壞掉的檔案（驗證被略過）、屬於別的任務的 span（驗證不混進來）。

`scripts/seed-verify.mjs` 多檢查：`seed/traces/` 存在、上面十種情況各至少一筆、沒有檔案含 `/home/` 或 `.factory/traces` 這類像真實路徑的字（合成的證明）。

---

## 7. Data Models

型別寫在 `src/shared/model.ts`，server 與前端共用。

| 模型 | 欄位 |
|---|---|
| `StationTrace` | `rounds: TraceRound[]`、`summary: TraceSummary`、`repeated_failure: boolean` |
| `TraceSummary` | `rounds`、`failed_rounds`、`tokens: number \| null`、`tokens_missing`、`cost: number \| null`、`cost_missing`、`blocked: number \| null`、`blocked_missing`、`models: string[]` |
| `TraceRound` | `id`（span id）、`started_at: string`、`result: "success" \| "failure" \| "other"`、`turns: number \| null`、`model: string \| null`、`tokens: number \| null`、`cost: number \| null`、`blocked: number \| null`、`tokens_high: boolean`、`cost_high: boolean`、`tools: TraceToolCall[]` |
| `TraceToolCall` | `name`、`input`、`input_truncated`、`started_at: string \| null`、`denied`、`failed` |

不放進型別的東西：`fac.run_log`、`session.id`、`traceId`。前者是禁區，後兩者畫面用不到。

`rounds` 只在一站至少有一輪時出現；沒有任何一輪的站，`trace` 是 `null`，不是空的 `StationTrace`。

---

## 8. System Flows

```mermaid
sequenceDiagram
  participant B as 瀏覽器
  participant S as server
  participant D as 目錄
  B->>S: 讀任務（現有路由）
  S->>D: 掃一次，建索引
  D-->>S: span
  S->>S: 每一筆任務每一站算總計與標示
  S-->>B: Task，stations[].trace 有值或 null
  B->>B: 點一輪，只改元件狀態
```

| 步驟 | 說明 |
|---|---|
| 掃 | 每一次請求一次。任務很多時，一次請求不會掃好幾遍 |
| 算 | 沒有副作用，沒有寫檔 |
| 展開 | 不送任何請求。工具呼叫已經在回應裡了 |

---

## 9. Testing Strategy

| 層 | 驗什麼 |
|---|---|
| T1 單元 | 用小的 OTLP 檔案：合法、壞 JSON、缺 `resourceSpans`、`fac.task` 不是數字、不屬於八站的 skill、屬於別的任務、缺各個欄位、工具呼叫缺名稱、輸入超過 300 字元、目錄不存在、單檔超過 5 MB、符號連結 |
| T1 不寫 | 讀完後目錄的檔案清單與內容不變（Requirement 1 第 9 條） |
| T1 不讀 run_log | 目錄旁放一個 `.jsonl`，確認它的內容不出現在任何輸出（Requirement 1 第 5 條） |
| T2 單元 | 偏高的邊界：2 輪不判斷、3 輪剛好兩倍、兩倍少一點、缺值不進中位數、中位數 0、偶數個值；失敗 1 輪與 2 輪；總計缺的輪數；排序穩定 |
| T3 | `derive.test.ts` 原本預期 `trace: null`，改成沒有紀錄時 `null`、有紀錄時有值；seed 模式不讀 `.factory/traces/` |
| T4 | 元件測試：零輪、缺欄位顯示「沒有」、偏高與失敗多次有圖示與文字、預設收起、鍵盤開關、輸入裡的 `<b>x</b>` 以文字出現、截斷標示、規則說明的數字等於常數 |
| T5 | `npm run seed:verify` 涵蓋十種情況 |
| 全部 | `npm test`、`npm run build`、`npm run check:secrets` |
| 證據 | 驗證站錄影：開一筆有失敗多次的任務、點開一輪、切暗色模式。**要真瀏覽器看的那一半（暗色模式下圖示加文字看得出來、鍵盤操作）由驗證站錄，不是實作站的完成狀態** |

SPEC.md 不變量 1 到 11：這一筆沒有新按鈕、沒有新路由、沒有改標頭，所以 3、5、6、7、8、9、10、11 沒有動到。4 靠「每次請求重讀」。1、2 沒有動到。

---

## 10. Integration & Migration Notes

上線順序就是依賴順序，每一塊合併後 CI 的樣子：

| 合併到 | CI | 理由 |
|---|---|---|
| T1 | 綠 | 只新增函式與測試，`getTrace` 先保留（把它改成薄薄一層呼叫空索引），`derive.test.ts` 不動 |
| T2 | 綠 | 只新增純函式與常數 |
| T3 | 綠 | 型別改窄，`StationPanel.tsx` 目前 `JSON.stringify(trace)` 照樣能編譯；`derive.test.ts` 與 `Home.test.tsx` 隨著改 |
| T4 | 綠 | 畫面測試自己組資料，不靠 `seed/` |
| T5 | 綠 | 新增初始資料與檢查。T4 之前 `seed/` 沒有 traces，所以 T4 的測試不能依賴它 |

沒有資料遷移。沒有新依賴，所以 `package.json` 與 `package-lock.json` 不動。

和 #58（`console-pipeline`）的關係：T4 改的是現有 `StationPanel.tsx` 那張動作紀錄卡。#58 還沒核准，它若改了卡的位置，T4 的檔案會跟著它走，卡裡面不變。兩邊同時改 `StationPanel.tsx` 會衝突，派工看 blocked-by 排，見第 11 節第 4 題。

---

## 11. Open Questions / Risks

| # | 題 | 設計暫定 | 影響 |
|---|---|---|---|
| 1 | 「失敗」怎麼認 | `fac.result` 是 `error`，或 `success` 但 exit code 不是 0；`no-result` 算「其他」，**不算進失敗輪數** | 若 `no-result` 該算失敗，`failed_rounds` 與「失敗多次」都會變 |
| 2 | 每一輪的「輪數」與總計的「輪數」同名不同義 | 每一輪那一欄標「對話輪數」，總計那一格標「輪數」 | requirements 沒改字，只在畫面上分開。廠主要不要改成別的詞 |
| 3 | 中位數是 0 時 | 值大於 0 的輪都標偏高（字面結果） | 一站多數輪沒有費用（記成 0）時，有費用的那一輪會被標。這是「達 2 倍」的字面意思。要不要另設下限，要廠主決定 |
| 4 | #58 若在 T4 之前改了 `StationPanel.tsx` | T4 掛 blocked-by 在 #58 對應的子任務，或廠主允許 T4 先行、#58 跟著改 | 沒有排好會衝突 |
| 5 | 每次請求掃整個目錄，檔案會越積越多（現在 130 個，每一輪新增一個） | 不快取。單檔 5 MB 上限擋壞檔 | 數千個檔案時請求會變慢。要快取就違反不變量 4 的簡單解釋，要另開一筆任務 |
| 6 | 費用的單位 | 美元，`trace.py` 寫的 `total_cost_usd` | 若改了單位，畫面上的「$」會錯 |
| 7 | 工具呼叫輸入 300 字元的上限是我定的 | 照 requirements 第 6 條「上限由 design 定」 | 太短看不出指令，太長推走卡裡其他東西。廠主可改數字 |

風險：

- 輸入是工人下的指令，可能含任何字，含看起來像憑證的字串。畫面純文字顯示，但**顯示就是暴露給螢幕前的人**。控制台只在 `127.0.0.1`、只有廠主看，所以接受。若將來控制台對外，這一筆要重看。
- 動作紀錄的格式由 `.factory/trace.py` 決定，不歸這一筆。它改了版本（`scope.version` 現在是 `"1"`），T1 讀不懂就略過那個檔案，不丟錯。要不要在畫面上標「有 N 個檔案讀不懂」不在 requirements 裡，這一版不做。

### 廠主的回答

廠主 2026-12-04 回覆「召見一」，Claude 理解為「照建議」的選字錯誤：五題都照暫定。

| # | 事 | 定成什麼 |
|---|---|---|
| 1 | `no-result` 算不算失敗 | 不算 |
| 2 | 兩個「輪數」怎麼分 | 每一輪標「對話輪數」 |
| 3 | 中位數是 0 時要不要設下限 | 不設，照字面 |
| 4 | T4 要不要等 #58 | 等，掛 blocked-by |
| 5 | 工具呼叫輸入的截斷上限 | 300 字元 |

**這一道沒有要工廠共用層（`fac-*`、`.factory/` 底下除了 `contract.json`、`checks.json` 以外的檔案）改動的東西。** 第 6 節 T5 的 `seed/` 與 `scripts/` 都是產品自己的檔案。

---

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1 第 1 條 | T1、T3 |
| R1 第 2、3、4 條 | T1 |
| R1 第 5 條 | T1 |
| R1 第 6 條 | T1 |
| R1 第 7 條 | T1 |
| R1 第 8 條 | T1 |
| R1 第 9 條 | T1 |
| R2 第 1 條 | T4 |
| R2 第 2 條 | T2 |
| R2 第 3 條 | T2、T4 |
| R2 第 4、5 條 | T1、T4 |
| R2 第 6 條 | T4 |
| R2 第 7 條 | T3、T4 |
| R2 第 8 條 | T1、T4 |
| R2 第 9 條 | T2、T4 |
| R2 第 10 條 | T4 |
| R3 第 1、2、3 條 | T4 |
| R3 第 4 條 | T4 |
| R3 第 5 條 | T4 |
| R3 第 6 條 | T4 |
| R4 第 1、2 條 | T4 |
| R4 第 3 條 | T1、T4 |
| R4 第 4 條 | T1、T4 |
| R4 第 5 條 | T1、T4 |
| R4 第 6 條 | T1、T4 |
| R4 第 7 條 | T4 |
| R4 第 8 條 | T4 |
| R4 第 9 條 | T4 |
| R4 第 10 條 | T4 |
| R5 第 1 條 | T3 |
| R5 第 2、3 條 | T5 |
| R5 第 4 條 | T3（不新增路由、按鈕、標頭） |
| R5 第 5 條 | T1、T3（每次請求重讀） |
| R5 第 6 條 | T3（不動標頭） |
| R5 第 7 條 | T1 到 T5 各自的測試 |
| R5 第 8 條 | T5（時間寫死，容許清單不新增） |
| R6 第 1 條 | T2、T4 |
| R6 第 2、3 條 | T2、T4 |
| R6 第 4 條 | T4 |
| R6 第 5 條 | T2（常數與說明文字）、T4（顯示） |
| R6 第 6 條 | T2 |
| R6 第 7 條 | T1、T2 |

反過來看，每一塊都對得到驗收條件：T1（R1、R2 第 4、5、8 條）、T2（R2 第 2、3、9 條、R6）、T3（R1 第 1 條、R2 第 7 條、R5 第 1、4、5、6 條）、T4（R2、R3、R4、R6 的畫面）、T5（R5 第 2、3、8 條）。沒有塊對不到條件。
