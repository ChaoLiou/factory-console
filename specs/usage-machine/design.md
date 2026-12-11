# 技術設計 — usage-machine

來源任務：#836。需求見 `requirements.md`（已核准）。畫面方案見 `ui/machine-card.html`。接在 `specs/usage-page/`（#733）上，那一份的路由、頁面與預覽情境都已經在。

## 1. Overview

用量頁多第五塊「機器」卡。做法：

| 要做 | 怎麼做 |
|---|---|
| 取 CPU | 伺服器起來之後，每 10 秒用 `os.cpus()` 的累計時間取一次樣，兩次之間的忙碌比例是一筆。只留最近 30 筆在記憶體 |
| 取記憶體 | 不取樣。每次請求當下讀 `os.totalmem()` 與 `os.freemem()`（Linux 上是作業系統回報的可用量） |
| 給前端 | `GET /api/usage` 多回第五塊 `machine`，自己帶 `ok`。不新增路由 |
| 判結論 | 前端用 `src/shared/` 裡一個函式判，門檻只寫在那一處 |
| 預覽 | seed 模式不起取樣，回固定的數字，用 `?seed-usage=` 多四個值造情境 |

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 一條路由多一塊，一塊壞不影響其他塊（Req 5.6） | 歷史折線（#734，等腳手架 #207） |
| 取樣不打 GitHub、不叫外部程式、不讀控制台以外的路徑（Req 4.6） | 每個工人各用多少 |
| 頁面沒開也在取樣（Req 4.8） | 整台筆電的記憶體、多台電腦 |
| 預覽的數字固定（Req 7.4） | 到門檻通知或擋派工 |

## 3. Boundary Commitments

| # | Boundary | 做什麼 | 可以獨立完成的理由 |
|---|---|---|---|
| 1 | 機器取樣 | 型別 `MachineUsage`、門檻與判結論的純函式、CPU 取樣器 | 沒有路由與畫面，單元測試就驗得到。沒有人叫它，合併後現有行為不變 |
| 2 | 機器讀取路由與初始資料 | `GET /api/usage` 多回 `machine`；`main.ts` 起取樣器；seed 情境；`seed/usage.json`、`contract.json`、`seed-verify` | 只依賴第 1 塊。前端不認識新欄位，現有頁面照常 |
| 3 | 機器卡 | 畫面、空狀態、失敗、重讀 | 讀第 2 塊的回應。排最後，錄畫面要有第 2 塊的初始資料 |

順序：1 → 2 → 3。

## 4. Architecture

```mermaid
flowchart LR
  subgraph os[作業系統]
    C[os.cpus 累計時間]
    M[os.totalmem 與 os.freemem]
  end
  subgraph server[伺服器]
    S[CPU 取樣器 每 10 秒]
    R[最近 30 筆]
    U["GET /api/usage"]
  end
  subgraph web[前端]
    H[useUsage]
    L[判結論]
    K[機器卡]
  end
  C --> S --> R --> U
  M --> U
  U --> H --> L --> K
```

| 節點 | 說明 |
|---|---|
| CPU 取樣器 | 只在 github 模式、`main.ts` 起來之後起。計時器 `unref`，不擋行程結束。關伺服器時停掉 |
| 最近 30 筆 | 環形緩衝，只在記憶體，不寫檔 |
| 判結論 | `src/shared/machine-level.ts`。前端 import，伺服器不判，所以 80 與 95 只有一份 |
| 重讀 | 用量頁既有的 `useUsage`，同一條 `tick`，不新增計時器 |

**資安：** 沒有憑證進前端、沒有寫入、沒有出站請求。回應只有百分比、GB 與分鐘數，不含主機名稱、型號、路徑（Req 6.2）。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/shared/model.ts` | 改：新增 `MachineUsage`；`UsageResponse` 多 `machine` | 1 |
| `src/shared/machine-level.ts` | 新增：`MACHINE_WARN_PERCENT = 80`、`MACHINE_FULL_PERCENT = 95`、`machineLevel()` | 1 |
| `src/server/local/machine-sampler.ts` | 新增：取樣器與 `readMemory()` | 1 |
| `src/server/routes/usage.ts` | 改：組 `machine`；seed 情境多四個值 | 2 |
| `src/server/app.ts` | 改：把取樣器傳給用量路由 | 2 |
| `src/server/main.ts` | 改：github 模式建立並啟動取樣器，關閉時停掉 | 2 |
| `seed/usage.json` | 改：多一格 `machine`（預設的有餘裕數字） | 2 |
| `.factory/contract.json` | 改：`preview.scenarios` 多四條。任務內文要寫明「改 `contract.json` 的 `preview.scenarios`」 | 2 |
| `scripts/seed-verify.mjs` | 改：檢查 `seed/usage.json` 的 `machine` | 2 |
| `src/web/usage/api.ts` | 改：`SEED_USAGE_VALUES` 多四個值 | 3 |
| `src/web/usage/MachineCard.tsx` | 新增 | 3 |
| `src/web/usage/UsagePage.tsx` | 改：格子多一張卡 | 3 |
| `src/web/styles.css` | 改：機器卡樣式 | 3 |

不動 `.factory/` 的共用零件、不動 `fac-*`。

## 6. Components & Interfaces

### 6.1 型別與判結論（Full Block）

碰門檻，而且前後端共用，所以寫到介面。

```
MachineUsage =
  { ok: false }
  | {
      ok: true
      cpu: { now: number | null; avg: number | null; minutes: number }
      memory: { percent: number; used_gb: number; total_gb: number }
    }

machineLevel(m: MachineUsage & { ok: true }): { level: "ok" | "warn" | "full"; causes: ("cpu" | "memory")[] }
```

| 規則 | 說明 |
|---|---|
| 百分比 | 伺服器回整數（四捨五入，Req 2.6）。判結論用這個整數，所以畫面上寫 95 就一定是「滿了」 |
| GB | 一位小數 |
| `cpu.now` | 最近一筆取樣的忙碌比例。一筆都還沒有是 `null` |
| `cpu.avg` | 留著的取樣的平均。少於 6 筆（不到 1 分鐘）是 `null`（Req 4.4） |
| `cpu.minutes` | 留著的取樣涵蓋幾分鐘，`floor(筆數 × 10 / 60)`，最多 5（Req 4.5） |
| 判 CPU 用什麼 | `cpu.avg`。`null` 時 CPU 不參與判斷，結論只依記憶體，畫面寫明（Req 4.4） |
| 判記憶體用什麼 | `memory.percent` |
| 級 | 任一個 ≥ 95 是 `full`；否則任一個 ≥ 80 是 `warn`；否則 `ok`（Req 3.1 至 3.3） |
| `causes` | 達到該級門檻的那幾個。`ok` 時是空（Req 3.4） |
| 門檻位置 | 兩個常數只在 `machine-level.ts`。伺服器不 import 它（Req 3.6） |

### 6.2 CPU 取樣器（Full Block）

碰系統資料，有計時器與緩衝，所以寫到介面。

```
createMachineSampler(deps?: { cpus?: () => CpuTimes[]; intervalMs?: number; keep?: number }): {
  start(): void
  stop(): void
  snapshot(): { now: number | null; avg: number | null; minutes: number }
}
readMemory(deps?: { total?: () => number; free?: () => number }): { percent: number; used_gb: number; total_gb: number }
```

| 規則 | 說明 |
|---|---|
| 預設 | `intervalMs` 10000、`keep` 30 |
| 一筆怎麼算 | 這一次與上一次 `os.cpus()` 的各核 `idle` 與總時間加起來相減：`1 − Δidle / Δtotal`，夾在 0 到 1。第一次只存基準，不產生一筆 |
| 取樣失敗 | `cpus()` 丟錯，或 `Δtotal ≤ 0`，略過那一次，不清緩衝，不動基準（Req 4.7） |
| 超過 keep | 丟最舊的 |
| `start` | 立即取一次基準，之後每 `intervalMs` 一次。重複呼叫不起第二個計時器。計時器 `unref` |
| `stop` | 清掉計時器。緩衝留著 |
| `snapshot` | 只讀緩衝，不呼叫 `os` |
| 記憶體 | `used = total − free`，`free` 是 `os.freemem()`。不另外減快取（Req 2.7）。`total` 為 0 或 `free > total` 丟錯，路由接住，那一塊 `ok: false` |
| 不做的事 | 不讀 `/proc`、不叫外部程式、不寫檔。所以 `check:fs-reads` 不受影響 |

### 6.3 `GET /api/usage` 多一塊（Full Block）

| 規則 | 說明 |
|---|---|
| 位置 | `UsageResponse.machine`，與另外四塊同一個回應，同樣 `Cache-Control: no-store` |
| 來源 | `opts.machine`（取樣器）。沒給是 `{ ok: false }` |
| 每塊獨立 | 同其他四塊：自己 try／catch，丟錯只讓 `machine` 是 `{ ok: false }`，HTTP 仍是 200（Req 5.6） |
| 回應內容 | 只有 6.1 列的欄位，沒有主機名稱、型號、路徑（Req 6.2） |
| 日誌 | 走既有中介層，不新增欄位（Req 6.4） |
| seed 模式 | 不用取樣器，不讀 `os`（Req 7.4）。預設值讀 `seed/usage.json` 的 `machine`；沒有那一格是 `{ ok: false }` |
| 預覽情境 | 只有 seed 模式讀。值接在 `usage-page` 的後面：`machine-warn`（CPU 平均 84、記憶體 71）、`machine-full`（CPU 平均 97、記憶體 96）、`machine-warming`（`cpu.now` 22、`avg` 為 `null`、`minutes` 0）、`fail-machine`（`ok: false`）。數字寫在路由裡，同 `QUOTA_LOW_REMAINING` 的做法 |
| 前端認得的值 | `src/web/usage/api.ts` 的 `SEED_USAGE_VALUES` 多這四個，其餘丟掉 |

### 6.4 機器卡（Full Block：畫面的每個欄位寫出從哪裡來）

| 欄位 | 從哪來 |
|---|---|
| 結論一句話與外框顏色 | `machineLevel(machine)`（新）：`ok` blue「有餘裕」、`warn` yellow「快滿」、`full` red「滿了」 |
| 結論旁的原因 | `machineLevel().causes`（新） |
| 記憶體主數字 | `UsageResponse.machine.memory.percent`（新） |
| 記憶體旁的 `用掉 / 共 GB` | `machine.memory.used_gb`、`total_gb`（新） |
| 「分給 WSL 的那一份」 | 固定一行字，不是資料 |
| CPU 主數字 | `machine.cpu.now`（新）；`null` 寫「還在量」 |
| CPU 下面「近 5 分鐘平均」 | `machine.cpu.avg`（新）；`null` 寫「還在量」並說結論只依記憶體；`minutes` 小於 5 寫「只有 N 分鐘的資料」 |
| 兩條進度條 | 同上兩個百分比 |
| 讀取失敗 | `machine.ok` 為假：寫「機器用量讀取失敗」，不畫百分比，外框 red（Req 5.4） |
| 重讀失敗 | `useUsage` 既有的 `stale`：保留上一次的數字並寫出重讀失敗（Req 5.5） |
| 回應裡沒有 `machine` | 當成 `ok: false`。不丟錯 |

| 規則 | 說明 |
|---|---|
| 沒有按鈕 | 整張卡沒有 `<button>`（Req 1.2） |
| 標題與結論 | 卡有可被螢幕閱讀器讀到的標題；結論是文字，圓點只是裝飾（Req 1.3、3.5） |
| 數字 | 套用等寬數字的樣式類別（Req 2.8） |
| 排版 | 放進 `.usage-grid`，成為第四格。`auto-fit` 已經處理窄了直排（Req 5.2）。1280 × 720 放得下（Req 5.1） |
| 顏色 | 照 `docs/design-system.md` 的 Status Card 與 Primary Metric，兩種色階都有足夠對比（Req 5.7） |
| 重讀 | 不新增計時器（Req 5.3） |

## 7. Data Models

| 模型 | 位置 | 說明 |
|---|---|---|
| `MachineUsage` | `src/shared/model.ts` | 6.1。前後端共用 |
| 取樣緩衝 | 取樣器內部 | 最多 30 筆 `{ busy: number }`，只在記憶體 |
| `seed/usage.json` 的 `machine` | seed | `{ "cpu": { "now": 38, "avg": 41, "minutes": 5 }, "memory": { "percent": 52, "used_gb": 4.1, "total_gb": 7.8 } }` |

沒有新的持久化資料。

## 8. System Flows

**取樣與讀取：**

```mermaid
sequenceDiagram
  participant T as 取樣計時器
  participant B as 緩衝
  participant S as GET /api/usage
  participant P as 用量頁
  T->>B: 每 10 秒一筆
  P->>S: 每輪重讀
  S->>B: 讀 snapshot
  S->>S: 當下讀記憶體
  S-->>P: machine
```

**會被反覆叫的東西：**

| 路徑 | 多久被叫一次 | 一次做多少事 |
|---|---|---|
| CPU 取樣計時器 | 每 10 秒，頁面開不開都一樣 | 一次 `os.cpus()`（每核一個物件，8 核約 8 個）加幾次加減，緩衝最多 30 筆。**不碰檔案、不打網路** |
| `machine` 那一塊 | 用量頁開著時，每一輪重讀（約 30 秒）一次 | 讀緩衝算平均（≤ 30 筆）加兩次 `os` 記憶體呼叫。不呼叫 `os.cpus()` |
| 前端 | 沒有自己的計時器 | 不多一個 `fetch`，同一個回應 |

兩個數字乘起來：每秒不到 1 次的記憶體內運算，沒有 I/O。

時鐘與資料分開：取樣的時間由取樣計時器定；「現在」的記憶體在請求時讀；`minutes` 由筆數算，不看牆上時鐘。

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| 判結論 | 79、80、94、95 的邊界（CPU 與記憶體各一）；兩個都達到 `causes` 有兩個；`avg` 為 `null` 時 CPU 不參與；`ok` 時 `causes` 為空 |
| 取樣器 | 注入假的 `cpus` 與假的計時：第一次不產生一筆；一筆的算式；超過 30 筆丟最舊的；`cpus()` 丟錯與 `Δtotal ≤ 0` 略過且緩衝不清；少於 6 筆 `avg` 為 `null`；`minutes` 的算法與上限 5；`start` 重複呼叫只一個計時器；`stop` 之後不再取樣；`snapshot()` 不呼叫 `cpus` |
| 記憶體 | `used = total − free`；四捨五入到整數；`total` 為 0、`free > total` 丟錯 |
| **請求預算（效能）** | 注入計數的假 `os` 與假的計時器。呼叫路由 N 次（模擬 60 秒、每 30 秒一次）：`cpus()` 在路由裡的呼叫數 = 0；取樣器 60 秒內的 `cpus()` 呼叫數 ≤ 7；`fs` 讀取 = 0；octokit 的 `request` = 0。超過就紅。跑在 `commands.test` 裡 |
| 路由 | `machine` 丟錯時其他四塊照回、HTTP 200；沒給取樣器是 `ok: false`；回應沒有 `/` 開頭的字串、沒有主機名稱；seed 模式不呼叫 `os`；四個新情境各自的效果；github 模式忽略 `seed-usage`；既有 `/api/usage` 的測試一條都不改 |
| 畫面 | 三種結論的字與顏色類別；`avg` 為 `null` 的「還在量」；`minutes` 小於 5 的字；`ok: false` 不畫 0%、不畫「有餘裕」；`stale` 保留數字並寫出失敗；沒有 `machine` 欄位不丟錯；沒有 `<button>`；數字套用等寬類別 |
| 初始資料 | `npm run seed:verify` 通過，並檢查 `seed/usage.json` 的 `machine` 兩個百分比在 0 到 100、`used_gb ≤ total_gb`、預設是有餘裕（兩個都 < 80） |
| 驗證站證據 | 預設、`machine-warn`、`machine-full`、`machine-warming`、`fail-machine`、亮色與暗色各一張；1280 × 720 下五塊不用捲動。**要真瀏覽器的完成狀態寫成驗證站證據** |

## 10. Integration & Migration Notes

| 項目 | 說明 |
|---|---|
| 上線順序 | 1 → 2 → 3。每一塊合併後 CI 都是綠的：第 1 塊沒有人呼叫，第 2 塊多一個前端還不認得的欄位，第 3 塊才有畫面 |
| 現有行為 | 另外四塊的回應與行為不變。`isUsage`（前端檢查）只查那四個鍵，不因為多一個鍵而壞 |
| 取樣只在 github 模式 | 預覽（seed 模式）不起。預覽的數字固定 |
| 取樣的暖機 | 伺服器剛重啟（含自動更新換版）後，前 1 分鐘 `avg` 是 `null`，畫面寫「還在量」。這是 Req 4.4 的設計，不是壞了 |
| `contract.json` | `preview.scenarios` 加四條：機器快滿、機器滿了、機器剛啟動、機器讀取失敗。`from` 寫 `specs/usage-machine/` |
| 回滾 | 全是新增。要退就移掉取樣器、`machine` 與卡 |

## 11. Open Questions / Risks

1. **WSL 的記憶體是那一半，不是整台。** 照 requirements 的建議走，畫面標明。猜錯了要改 Requirement 2 第 1、4 條，來源要換成 Windows 那一側，那會需要呼叫外部程式，與 Req 4.6 衝突，要一起改。
2. **`os.freemem()` 在 Linux 是「可用量」。** Node 26 的底層（libuv）在 Linux 回的是 `MemAvailable`。實作時用單元測試只驗「總量減 `freemem()`」這個算式；是不是 `MemAvailable` 靠驗證站在真機看一次，預覽驗不到（預覽不讀 `os`）。
3. **WSL 看到的 CPU 是 WSL 的執行緒數。** 在這台是 8 個執行緒。在別台不同，百分比是相對 WSL 看到的那幾個。不另外處理。
4. **Docker 容器的用量算不算在內。** WSL 裡跑的 Docker 容器是 WSL 的一部分，`os.cpus()` 看得到它們的負載，所以工人的負載有算進去。不拆（Non-Goal）。
5. **取樣計時器與測試。** 計時器 `unref`，測試不用等它。`main.ts` 的啟動測試要確認 `stop` 在關閉時被呼叫，否則測試行程不退出。
6. **近 5 分鐘平均會讓「滿了」遲到。** 一瞬間衝到 100% 的 CPU 要平均過 95 才寫「滿了」，這是 Req 3.1 的意思（看最近幾分鐘，不看一瞬間）。`cpu.now` 照樣顯示在主數字上，廠主看得到瞬間的值。

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| 1.1、1.4 | 6.4 排版（放進 `.usage-grid`）、6.3（同一條路由，只描述本機） |
| 1.2、1.3 | 6.4 規則（沒有按鈕、標題與結論） |
| 2.1、2.4 | 6.4（記憶體主數字、GB、標明 WSL）、6.1（`memory`） |
| 2.2、2.3 | 6.4（CPU 主數字與近 5 分鐘平均）、6.1（`cpu`） |
| 2.5 | 6.4（兩條進度條） |
| 2.6 | 6.1（伺服器回整數） |
| 2.7 | 6.2（記憶體的算式） |
| 2.8 | 6.4 規則（等寬數字） |
| 3.1、3.2、3.3、3.4 | 6.1（`machineLevel`） |
| 3.5 | 6.4 規則（圓點加文字） |
| 3.6 | 6.1（門檻位置）、第 4 節 |
| 4.1、4.2、4.3 | 6.2（取樣、一筆怎麼算、平均） |
| 4.4、4.5 | 6.1（`avg` 為 `null`、`minutes`）、6.4（還在量與只有 N 分鐘） |
| 4.6 | 6.2（不做的事）、第 9 節請求預算 |
| 4.7 | 6.2（取樣失敗） |
| 4.8 | 6.2（`start`）、第 4 節（`main.ts` 起） |
| 5.1、5.2 | 6.4 排版 |
| 5.3 | 第 4 節（重讀）、6.4 |
| 5.4、5.5 | 6.4（讀取失敗、重讀失敗） |
| 5.6 | 6.3（每塊獨立） |
| 5.7 | 6.4（顏色） |
| 6.1、6.3 | 第 4 節資安、6.3（沒有新路由、沒有寫入） |
| 6.2 | 6.1、6.3（回應內容） |
| 6.4 | 6.3（日誌） |
| 6.5 | 6.4（沒有按鈕、沒有控制項） |
| 7.1、7.2、7.4 | 6.3（seed 模式與預覽情境）、第 7 節 |
| 7.3 | 第 5 節 `contract.json`、第 10 節 |
| 7.5 | 第 9 節初始資料、第 5 節 `seed-verify.mjs` |

| 塊 | 對到的驗收條件 |
|---|---|
| 6.1 型別與判結論 | 2.1 至 2.3、2.6、3.1 至 3.4、3.6、4.4、4.5、6.2 |
| 6.2 CPU 取樣器 | 2.7、4.1 至 4.3、4.6 至 4.8 |
| 6.3 路由 | 1.4、5.6、6.1 至 6.4、7.1、7.2、7.4 |
| 6.4 機器卡 | 1.1 至 1.3、2.1 至 2.5、2.8、3.5、5.1 至 5.5、5.7、6.5 |
| 第 5、10 節 seed 與 contract | 7.3、7.5 |

每一條驗收條件都對得到塊，每一塊都對得到驗收條件。
