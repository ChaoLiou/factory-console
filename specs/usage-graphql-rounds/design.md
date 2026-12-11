# 技術設計 — usage-graphql-rounds

來源任務：#835。需求見 `requirements.md`（已核准）。接續 `specs/usage-page/`。

## 1. Overview

github 模式下，`GET /api/usage` 的 `quota.graphql` 改讀 `.factory/dispatch-rounds.jsonl` 的最後一行，不再問追蹤器。`QuotaLine` 的 `ok` 多兩個選填欄位：`as_of`（那一行的 `at`）與 `stale`（超過 10 分鐘）。畫面在 GraphQL 那一條多寫「截至 HH:mm」，過舊時多寫「資料過舊」。REST 不動。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| GraphQL 在真實環境有數字，標出時間與過舊 | REST 改來源（Req 3.1） |
| 只讀最後一行，檔案再大也不解析整檔（Req 1.4） | 時間軸、`halt`、`running`、`started`（#734） |
| 沒有新的 GitHub 請求（Req 1.3） | 改派工寫檔的格式或保留天數 |
| 預覽造得出過舊、檔案不存在、讀不了（Req 5） | 控制台自己打 `/rate_limit` |

## 3. Boundary Commitments

| # | Boundary | 做什麼 | 可以獨立完成的理由 |
|---|---|---|---|
| 1 | 讀取與路由 | 讀派工紀錄最後一行的純讀取模組、`QuotaLine` 的型別、`/api/usage` 的 github 模式改接它 | 只依賴已合併的 usage-page 第 1、2 塊（#747、#748）。單元測試與路由測試就驗得到，沒有畫面 |
| 2 | 預覽初始資料 | seed 的紀錄檔、seed 模式改走同一支讀取、三個情境、`contract.json`、`seed-verify` | 依賴第 1 塊，與 usage-page 第 3 塊（#749）的 `seed/usage.json`。只加檔案與路由裡的情境分支 |
| 3 | 額度卡的時間標示 | GraphQL 那一條的「截至 HH:mm」與「資料過舊」 | 依賴第 1 塊的型別，與 usage-page 第 4 塊（#750）的額度卡 |

順序：1 → 2 → 3。2 與 3 還要等 #749、#750 合併，因為它們改的檔案在那兩塊才出現。

## 4. Architecture

```mermaid
flowchart LR
  J[dispatch-rounds.jsonl]
  subgraph server[伺服器]
    T[紀錄尾端讀取]
    U["GET /api/usage"]
    Q[額度追蹤器]
  end
  subgraph web[前端]
    C[額度卡]
  end
  J --> T --> U
  Q -->|只給 REST| U
  U --> C
```

| 節點 | 說明 |
|---|---|
| 紀錄尾端讀取 | 開檔，只讀最後一段位元組，找最後一個非空白行。以檔案的 `size` 加 `mtimeMs` 為鍵，沒變就回上次的結果 |
| 額度追蹤器 | `snapshot().rest` 照舊。`snapshot().graphql` 在 github 模式不再被用 |

**資安：** 沒有憑證進前端、沒有寫入、沒有出站請求。回應只帶數字與時間，不帶路徑，不帶紀錄裡的 `running`、`started`、`halt`（Req 4）。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/server/local/dispatch-rounds-tail.ts` | 新增：`readGraphqlFromRounds(path, nowMs)` | 1 |
| `src/shared/model.ts` | 改：`QuotaLine` 的 `ok` 加選填的 `as_of`、`stale` | 1 |
| `src/server/routes/usage.ts` | 改：`UsageDirs` 加 `roundsFile`；github 模式的 `quota.graphql` 改讀它；seed 情境分支 | 1、2 |
| `src/server/main.ts` | 改：`usageDirs` 填 `roundsFile`（github 指 `.factory/dispatch-rounds.jsonl`，seed 指 `seed/dispatch-rounds.jsonl`） | 1、2 |
| `seed/dispatch-rounds.jsonl` | 新增：最後一行是 `now` 前 2 分鐘，GraphQL 有值 | 2 |
| `seed/dispatch-rounds-stale.jsonl` | 新增：最後一行是 `now` 前 45 分鐘 | 2 |
| `seed/usage.json` | 改：拿掉 `quota.graphql`（seed 模式的 GraphQL 改走紀錄檔） | 2 |
| `.factory/contract.json` | 改：`preview.scenarios` 加三條；任務內文要寫明「改 `contract.json` 的 `preview.scenarios`」 | 2 |
| `scripts/seed-verify.mjs` | 改：檢查兩個紀錄檔合法、最後一行有 `github.graphql` | 2 |
| `src/web/usage/QuotaCard.tsx` | 改：GraphQL 那一條多兩個標示 | 3 |
| `src/web/styles.css` | 改：「資料過舊」的樣式 | 3 |

不動 `specs/usage-page/` 的任何檔，不動 `.factory/` 的共用零件。

## 6. Components & Interfaces

### 6.1 紀錄尾端讀取（Full Block）

碰檔案、新增資料路徑，所以寫到介面。

```
readGraphqlFromRounds(path, nowMs): QuotaLine
STALE_AFTER_MIN = 10
```

| 規則 | 說明 |
|---|---|
| 讀多少 | 從檔尾往前讀固定大小的一段（64 KB），找最後一個換行之前的非空白行。一行超過這個大小視為不合法，回 `failed`。檔案 10 MB 也只讀這一段（Req 1.4） |
| 檔案不存在（`ENOENT`） | `{ state: "none" }`（Req 1.8） |
| 其他讀取錯誤（權限、是目錄） | `{ state: "failed" }`（Req 1.9） |
| 檔案是空的、全是空白 | `none`。沒有任何一行，等同沒有資料 |
| 最後一行不是合法 JSON，或不是物件 | `failed`（Req 1.10）。**不往前找別行** |
| `at` | 必須是 `YYYY-MM-DDTHH:MM:SSZ` 且 `Date.parse` 得出。否則 `failed`（Req 2.3）。這個判斷在檢查 `github.graphql` 之前，所以「沒有 graphql 而 `at` 壞掉」也是 `failed` |
| `github.graphql` | 沒有，或 `remaining`、`limit`、`reset` 缺一個、不是有限數字、為負 → `none`（Req 1.6） |
| 重置時間 | `reset` 是 Unix 秒，轉成 ISO 字串給 `reset_at`（Req 1.5）。早於 `nowMs` 回 `none`（Req 1.7） |
| 過舊 | `nowMs − Date.parse(at) > 10 分鐘` 時 `stale: true`，否則省略。**邊界：剛好 10 分鐘不算過舊**。`at` 在未來（時鐘差）不算過舊 |
| 輸出 | `{ state: "ok", remaining, limit, reset_at, as_of: <at 的 ISO>, stale? }`。只有這幾個欄位（Req 4.4） |
| 快取 | 以 `statSync` 的 `size`、`mtimeMs` 為鍵，沒變就回上次**讀到的那一行解析結果**，但 `none`／`stale` 的判斷每次用新的 `nowMs` 重算（時鐘與資料分開） |
| 日誌 | 不記檔案內容，不記路徑（Req 4.3）。失敗只回 `failed`，錯誤種類由既有中介層記 |

### 6.2 `GET /api/usage` 的改動（Full Block）

| 規則 | 說明 |
|---|---|
| github 模式 | `quota.graphql = readGraphqlFromRounds(dirs.roundsFile, nowMs)`；沒有 `dirs`，回 `none`。`quota.rest` 照舊來自 `tracker.snapshot().rest`（Req 3.1） |
| 塊間獨立 | `graphql` 自己 try／catch，丟錯回 `failed`，不影響 `rest`（Req 3.2、3.3）。追蹤器丟錯只讓 `rest` 變 `failed` |
| `current()` 與橫幅 | 不動（Req 3.5） |
| 其他三塊 | 不動（Req 3.4） |
| seed 模式 | 見第 8 節 |
| `fail-quota` | 原樣：兩條都 `failed` |

### 6.3 額度卡的標示（Full Block：畫面的每個欄位寫出從哪裡來）

| 欄位 | 從哪來 |
|---|---|
| GraphQL 剩餘量、上限、重置時間 | `UsageResponse.quota.graphql` 的 `remaining`、`limit`、`reset_at`（既有） |
| 「截至 HH:mm」 | `UsageResponse.quota.graphql.as_of`（新）。格式化用既有的 `hhmm()`（`quota/api.ts`）。**只有 GraphQL 那一條**畫，REST 沒有 `as_of`，所以不畫（Req 3.1） |
| 「資料過舊」 | `UsageResponse.quota.graphql.stale`（新）。文字加黃色，不只靠顏色（Req 2.2） |
| 低於 500 變黃、0 變紅 | 既有規則，不看 `stale`，所以過舊時照樣套用（Req 2.4） |

`as_of` 沒有時（`none`、`failed`）不畫「截至」。`failed` 沿用 `usage-page` 的讀取失敗樣子。

### 6.4 其他（Summary Only）

| 塊 | 一段話 |
|---|---|
| `QuotaLine` 型別 | `ok` 變體多 `as_of?: string`、`stale?: boolean`。選填，所以追蹤器與 REST 的既有程式不用改 |
| 重讀 | 不新增計時器。`useUsage` 每一輪重讀就會拿到新的一行（Req 重讀的時機，見 requirements） |

## 7. Data Models

| 模型 | 位置 | 說明 |
|---|---|---|
| `QuotaLine`（`ok` 多兩欄） | `src/shared/model.ts` | 前後端共用 |
| 紀錄的一行 | `dispatch-rounds.jsonl` | `{ at, github: { rest?, graphql? }, running, started, halt }`。**只讀 `at` 與 `github.graphql`**，其餘欄位丟掉 |
| `seed/dispatch-rounds*.jsonl` | seed | 兩個檔，各幾行，格式同上 |

沒有新的持久化資料。

## 8. System Flows

```mermaid
sequenceDiagram
  participant H as useUsage
  participant S as GET /api/usage
  participant T as 紀錄尾端讀取
  participant F as dispatch-rounds.jsonl
  H->>S: 讀一次
  S->>T: 讀最後一行
  T->>F: stat，沒變就用快取，變了才讀尾端
  F-->>T: 最後一行
  T-->>S: QuotaLine
  S-->>H: UsageResponse
```

**會被反覆叫的東西：**

| 路徑 | 多久被叫一次 | 一次做多少事 |
|---|---|---|
| 紀錄尾端讀取 | 用量頁開著時，每一輪首頁重讀一次（約 30 秒）。頁面沒開不叫 | 一次 `stat`；檔案沒變就沒有別的。派工一分鐘寫一行，所以約每兩次請求有一次要讀 64 KB 的尾端。**不打 GitHub** |

兩個數字乘起來：約每 30 秒一次 `stat`，每分鐘一次 64 KB 讀取。比 `usage-page` 的動作紀錄目錄掃描小得多。

**seed 情境（只有 seed 模式讀 `?seed-usage=`，加進 `usage-page` 已有的那一組）：**

| 值 | 效果 |
|---|---|
| 不加 | GraphQL 讀 `seed/dispatch-rounds.jsonl`，有數字、「截至」是 `now` 前 2 分鐘，不過舊 |
| `graphql-stale` | 讀 `seed/dispatch-rounds-stale.jsonl`：數字仍顯示、「截至」是 45 分鐘前、標「資料過舊」 |
| `graphql-no-file` | 讀一個不存在的路徑：`none`，寫「還沒有資料」 |
| `graphql-unreadable` | GraphQL 回 `failed`，REST 照常 |

前端 `api.ts` 的放行清單要加這三個值（做法照既有）。seed 模式的 `nowMs` 是固定的 `seed/now.txt`，所以「過舊」是固定的，不會隨時間變。

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| 尾端讀取 | 沒有檔、空檔、一行、很多行取最後一行、最後一行後面有多個空行；最後一行是壞 JSON → `failed` 而不看前一行；沒有 `github.graphql` → `none`（即使前一行有）；缺欄位／非數字／負數；`reset` 已過 → `none`；`at` 壞掉 → `failed`；剛好 10 分鐘不過舊、10 分鐘加 1 秒過舊；`at` 在未來；權限錯誤 → `failed`；一行超過 64 KB → `failed` |
| 只讀尾端 | 注入假的檔案操作：一個 10 MB 的檔，讀取的總位元組 ≤ 64 KB。超過就紅 |
| **請求預算（效能）** | 呼叫路由 N 次（模擬 60 秒、每 30 秒一次）檔案沒變：`readSync` 總共 ≤ 1 次、`statSync` ≤ N 次；假的 octokit 的 `request` 呼叫數 = 0。檔案變了才多一次。超過就紅。跑在 `commands.test` 裡 |
| 路由 | github 模式 GraphQL 來自紀錄、REST 來自追蹤器；紀錄壞掉時 REST 照回；追蹤器丟錯時 GraphQL 照回；回應沒有路徑、沒有 `running`、`started`、`halt`；seed 三個情境；github 模式忽略 `seed-usage` |
| 既有測試 | `current()`、橫幅、`usage-page` 其他三塊的測試一條都不改 |
| 畫面 | GraphQL 有「截至 HH:mm」、REST 沒有；`stale` 時有「資料過舊」文字、數字與「截至」仍在；499 變黃、0 變紅在 `stale` 時也成立；`none`、`failed` 不畫「截至」 |
| 初始資料 | `npm run seed:verify` 通過，並檢查兩個紀錄檔的最後一行合法 |
| 驗證站證據 | 預設畫面（有「截至」）、`graphql-stale`、`graphql-no-file`、`graphql-unreadable` 各一張。**要真瀏覽器的完成狀態寫成驗證站證據** |

## 10. Integration & Migration Notes

| 項目 | 說明 |
|---|---|
| 上線順序 | 1 → 2 → 3。第 1 塊合併後 CI 綠：只動伺服器與型別，前端不看新欄位。第 2 塊只加檔案與情境分支。第 3 塊才有畫面 |
| 依賴 | 第 2 塊等 #749、第 3 塊等 #750 合併。第 1 塊不用等 |
| 第 1 塊合併之後 | `usage-page` 的額度卡還沒做時，新欄位沒有人用，沒有可見變化 |
| 真實環境 | `dispatch-rounds.jsonl` 不進版本控制（派工的 `.gitignore`）。檔案不存在是正常狀態（寫「還沒有資料」） |
| 現有行為 | `/api/quota`、橫幅、其他三塊不變 |
| 回滾 | 還原路由那一行就回到「GraphQL 永遠還沒有資料」 |

## 11. Open Questions / Risks

1. **三題照建議走**（requirements 已列）：要寫是幾點、10 分鐘門檻、REST 照舊。猜錯要改的地方見 requirements。
2. **派工停了，檔案就停在舊的最後一行。** 10 分鐘後標「資料過舊」，是這個設計刻意的結果。`reset` 已過則當作沒有資料，兩個規則同時成立時以「沒有資料」為先。
3. **seed 模式拿掉 `usage.json` 的 `quota.graphql`。** 會改到 #749 要新增的檔案。如果 #749 合併時還帶 `graphql`，第 2 塊的工人要把它拿掉；留著無害但是沒人讀，檢查要允許兩種。
4. **64 KB 的尾端大小是假設。** 派工一行約 200 位元組，64 KB 夠好幾百行。派工格式變長時要調。
5. **派工格式是共用零件，由腳手架改。** 欄位改名時這一支會變成 `none`，不會壞，但 GraphQL 又回到「還沒有資料」。

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊（第 6 節） |
|---|---|
| 1.1、1.5 | 6.1（`github.graphql`、`reset_at`）、6.2 |
| 1.2 | 6.1（`as_of`）、6.3 |
| 1.3 | 6.1（只讀檔）、第 9 節請求預算 |
| 1.4 | 6.1（只讀尾端）、第 9 節只讀尾端 |
| 1.6、1.7 | 6.1 |
| 1.8、1.9、1.10 | 6.1 |
| 2.1、2.2 | 6.1（`stale`）、6.3 |
| 2.3 | 6.1（`at` 壞掉 → `failed`） |
| 2.4 | 6.3（既有規則不看 `stale`） |
| 3.1 | 6.2（`rest` 照舊）、6.3 |
| 3.2、3.3 | 6.2（塊間獨立） |
| 3.4、3.5 | 6.2 |
| 4.1、4.2 | 第 4 節資安 |
| 4.3 | 6.1（日誌） |
| 4.4 | 6.1（輸出）、第 7 節 |
| 5.1 | 第 8 節 seed 情境（不加） |
| 5.2 | 第 8 節三個情境 |
| 5.3 | 第 5 節 `contract.json` |
| 5.4 | 第 9 節初始資料 |

| 塊 | 對到的驗收條件 |
|---|---|
| 6.1 尾端讀取 | 1.1 至 1.10、2.1、2.3、4.3、4.4 |
| 6.2 路由 | 1.1、3.1 至 3.5、4.1、4.2、5.1、5.2 |
| 6.3 額度卡 | 1.2、2.1、2.2、2.4、3.1 |
| 第 8、5 節 seed 與 contract | 5.1 至 5.4 |

每一條驗收條件都對得到塊，每一塊都對得到驗收條件。
