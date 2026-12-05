# 設計文件 — trace-duration

來源任務：#103。需求在 `requirements.md`，已核准，這一版沒有動它。

這是第一版。

## 1. Overview

動作紀錄卡（`specs/console-traces/`）現在判「偏高」看 token 或費用，每一輪沒有時間。這一筆做三件事：

1. 讀出每一輪的時間（根 span 的結束減開始），算進每一輪與總計。
2. 「偏高」改成 token 或時間，費用不再判偏高。
3. 預覽的初始資料補上時間偏高的情況。

動的地方：`src/shared/`（型別與規則常數）、`src/server/local/`（讀與算）、`src/web/line/TraceCard.tsx`（畫）、`seed/traces/`、`scripts/seed-verify.mjs`。不動：`SPEC.md`、`.factory/` 底下任何檔案、`fac-*`、按鈕與 GitHub 事件、`failed`／「失敗多次」的判準。

名詞：「一輪」是一個根 span，沿用 `console-traces`。「時間」在這份設計都指一輪的跑了多久，不是工具呼叫的開始時間（那個叫 `started_at`，不動）。

---

## 2. Goals / Non-Goals

**Goals**

- 每一輪與總計有時間，缺值不當 0
- 偏高看 token 與時間，兩個欄位各自判斷，標在各自旁邊
- 規則說明與判斷讀同一份常數

**Non-Goals**

照 `requirements.md` 的「不包含」。這份設計另外不做：

- 新的 API 路由。時間跟著現有的 `StationTrace` 一起回
- 改 `.factory/trace.py` 或任何寫 span 的東西
- 工具呼叫的耗時

---

## 3. Boundary Commitments

切成兩塊，一塊一筆子任務。

| | Boundary | 一句話 | 深度 |
|---|---|---|---|
| D1 | 初始資料 | `seed/traces/` 補時間的各種情況，`seed:verify` 多檢查它們 | Summary Only |
| D2 | 時間與偏高 | 型別、讀、算、卡、規則說明一起改 | Full Block |

依賴順序：D1 → D2。

**為什麼這樣切：** D2 把 `cost_high` 從型別拿掉，`tsc` 與 `seed-traces.test.ts` 會一起受影響，型別、讀、算、卡不能分開合併，否則中間那一塊 `npm run build` 是紅的。初始資料放前面，因為它只加新檔與新檢查，對舊程式碼是無害的；放後面的話 D2 合併時 `seed:verify` 與預覽缺資料。

每一塊合併之後 CI 照樣綠，理由見第 10 節。

---

## 4. Architecture

```mermaid
flowchart LR
  F["seed/traces/*.json<br/>或 .factory/traces/*.json"] --> R["讀：roundOf"]
  R --> S["算：summarize"]
  S --> A["StationTrace"]
  A --> C["TraceCard"]
  K["trace-rules.ts 常數"] --> S
  K --> C
```

| 流程 | 說明 |
|---|---|
| 讀 | `roundOf` 多讀根 span 的 `endTimeUnixNano`，算出 `duration_ms` |
| 算 | `summarize` 對 token 與時間各跑一次同一個 `highFlags`。總計多一個時間加總 |
| 畫 | 純文字，沿用現有的卡。時間用同一個格式函式 |

資安：這一筆只讀本機檔案與合成資料，不碰憑證，不碰 GitHub，不改 CSP。

---

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `seed/traces/t108-duration-high.json` 等新檔 | 新增：合成的 span，見第 6 節 D1 | D1 |
| `scripts/seed-verify.mjs` | 改：新增時間的涵蓋檢查，**不動**費用偏高那一條 | D1 |
| `scripts/seed-verify.test.mjs` | 改：新檢查對到哪個檔案 | D1 |
| `src/shared/model.ts` | 改：`TraceRound` 加 `duration_ms`、`duration_high`，拿掉 `cost_high`；`TraceSummary` 加 `duration_ms`、`duration_missing` | D2 |
| `src/shared/trace-rules.ts` | 改：`HIGH_FACTOR` 的註解與 `highRule()` 的文字 | D2 |
| `src/server/local/traces.ts` | 改：`roundOf` 算 `duration_ms`；`RoundRead` 的 Omit 跟著改 | D2 |
| `src/server/local/trace-stats.ts` | 改：時間的偏高與加總，拿掉 `cost_high` | D2 |
| `src/server/local/traces.test.ts`、`trace-stats.test.ts` | 改 | D2 |
| `src/server/seed-traces.test.ts` | 改：審查站那筆費用偏高的期望改成「沒有任何偏高標示」，加時間的期望 | D2 |
| `src/server/line/derive.test.ts`、`src/server/main.test.ts` | 改：只在它們引用 `cost_high` 或型別時 | D2 |
| `src/web/line/TraceCard.tsx` | 改：總計多一格、每一輪多一段、偏高標在時間旁、拿掉費用旁的標示 | D2 |
| `src/web/line/TraceCard.test.tsx` | 改 | D2 |
| `scripts/seed-verify.mjs` | 改：拿掉「費用偏高的一輪」那一條 | D2 |
| `scripts/seed-verify.test.mjs` | 改：同上 | D2 |

`seed/traces/t102-high-tokens-and-cost.json` 不動，也不改名。它裡面審查站那一輪的費用仍是中位數的數倍，D2 之後它單純不再被標，剛好是 Requirement 2 第 3 條要的樣子。

---

## 6. Components & Interfaces

### D1 初始資料 — Summary Only

新增合成檔，涵蓋 Requirement 3 第 1 條的五種情況，每一種至少一個檔案或一站：

| 情況 | 做法 |
|---|---|
| 時間偏高但 token 不高 | 一站 3 輪以上，token 相近，其中一輪跑的時間是同站中位數的 2 倍以上 |
| token 與時間都偏高 | 同一站同一輪兩個欄位都達 2 倍 |
| 缺時間 | 一輪的根 span 沒有 `endTimeUnixNano`（缺開始時間的根 span 本來就不成為一輪，見第 11 節第 1 題） |
| 不到一秒 | 一輪結束與開始相差不到 1000 毫秒 |
| 只有兩輪不判斷 | 一站兩輪，時間相差數倍 |

任務編號用 `seed/` 沒用過的，檔名沿用 `t<任務編號>-<情況>.json`。全部合成，不含 `/home/` 或 `.factory/traces`，維持 `seed:verify` 現有的合成檢查。

`scripts/seed-verify.mjs` 的群組紀錄多算 `duration_ms`（用 `BigInt` 算結束減開始，缺或負的是 `null`），多加五條 `need`，訊息照現有格式「動作紀錄沒有「…」」。**費用偏高那一條這一塊不動**，D2 才拿掉。

### D2 時間與偏高 — Full Block

**型別（`src/shared/model.ts`）**

| 型別 | 欄位 | 說明 |
|---|---|---|
| `TraceRound` | `duration_ms: number \| null` | 缺或不合理是 `null`，不是 0 |
| `TraceRound` | `duration_high: boolean` | 新增 |
| `TraceRound` | `cost_high` | **移除** |
| `TraceSummary` | `duration_ms: number \| null` | 所有有值的輪加總。一個都沒有是 `null` |
| `TraceSummary` | `duration_missing: number` | 缺的輪數 |

`cost`、`cost_missing`、`tokens_high` 不動。

**讀（`traces.ts` 的 `roundOf`）**

| 條件 | `duration_ms` |
|---|---|
| 開始與結束都是合法的 `*UnixNano`（字串整數或有限數字），結束大於或等於開始 | 結束減開始，換成毫秒，向下取整的整數 |
| 缺結束、不是數字、結束早於開始 | `null` |
| 結束等於開始 | `0`（真的是 0，不是缺） |

用 `BigInt` 算，不經浮點，避開 19 位數奈秒的精度。缺開始時間的根 span 沿用現行行為：整輪略過。這個函式不丟錯，壞值一律 `null`。

**算（`trace-stats.ts`）**

| 規則 | 說明 |
|---|---|
| `highFlags` | **不改。** 輪數少於 `HIGH_MIN_ROUNDS` 全不標、缺值不進中位數也不標、中位數 0 時只有大於 0 的標、中位數含被判的那一輪 |
| 對誰用 | `tokens` 與 `duration_ms` 各呼叫一次。**不對 `cost` 呼叫** |
| 總計 | 時間用現有的 `total()`，跟 token 同一個缺值規則 |

「輪數少於 3 不判斷」數的是一站全部的輪，不是有值的輪。沿用現行的 `highFlags`：它對 `values.length` 判斷，缺值照樣算一輪。

**規則說明（`trace-rules.ts`）**

`highRule()` 回的句子改成：同一站對這筆任務至少有 N 輪時才判斷；token 或時間達同一站所有輪中位數的 M 倍（含）以上就標；缺的值不計入中位數，也不標。N 與 M 從常數組出來。**句子不出現「費用」。** 常數名稱與數值不變，沒有手寫數字。

**畫（`TraceCard.tsx`）**

每一個畫出來的欄位與它在畫面那一側從哪裡來（4.4）：

| 欄位 | 從哪裡來 |
|---|---|
| 總計「時間」 | `StationTrace.summary.duration_ms`、`duration_missing`，新增（D2 的型別） |
| 每一輪「跑了 X」 | `TraceRound.duration_ms`，新增 |
| 時間旁的「偏高」 | `TraceRound.duration_high`，新增 |
| token 旁的「偏高」 | `TraceRound.tokens_high`，已有 |
| 費用 | `TraceRound.cost`、`TraceSummary.cost`、`cost_missing`，已有。**費用旁不再有「偏高」** |
| 規則說明 | `highRule()`、`repeatedFailureRule()`，已有 |

時間格式（純函式，放在 `TraceCard.tsx`，跟 `formatTokens` 並列）：

| 值 | 顯示 |
|---|---|
| `null` | 沒有 |
| 小於 1000 毫秒 | 不到 1 秒 |
| 1 秒到不滿 1 分 | 「Y 秒」 |
| 1 分到不滿 1 小時 | 「X 分 Y 秒」 |
| 1 小時以上 | 「X 時 Y 分」 |

秒向下取整。總計的 `duration_missing > 0` 時用現有的 `Missing`，寫「不含缺的 N 輪」。

版面：總計那一排從 5 格變 6 格，時間放在 token 旁邊；每一輪的列在 token 與費用之間放時間，格式「跑了 X」，`data-col="duration"`。偏高沿用現有的 `High`（圖示與文字，不只靠顏色）。具體像素以 `ui/trace-duration.html` 為準，這份不重寫。

**邊界條件**

| 情況 | 結果 |
|---|---|
| 一站所有輪都缺時間 | 總計時間「沒有」，不標偏高，`duration_missing` 等於輪數 |
| 時間全是 0 | 中位數 0，沒有任何一輪是偏高 |
| 一輪只有時間偏高 | 只有時間旁有「偏高」，token 旁沒有 |
| 兩輪的一站 | 時間與 token 都不判斷，不標 |

---

## 7. Data Models

只有 `TraceRound` 與 `TraceSummary` 多欄位，見 D2。沒有新的持久資料，控制台不存狀態。

---

## 8. System Flows

```mermaid
sequenceDiagram
  participant B as 瀏覽器
  participant S as server
  participant D as traces 目錄
  B->>S: 要這筆任務
  S->>D: 掃一次，建索引
  D-->>S: 每一輪含開始與結束
  S->>S: summarize：token 與時間各判偏高
  S-->>B: StationTrace
  B->>B: TraceCard 畫
```

與 `console-traces` 的流程相同，只多讀一個欄位。

---

## 9. Testing Strategy

| 測什麼 | 怎麼測 |
|---|---|
| `roundOf` 的時間 | 單元測試：正常、缺結束、結束早於開始、結束等於開始、字串與數字兩種奈秒、19 位數精度 |
| `summarize` 的偏高 | 單元測試：時間偏高 token 不高、都高、兩輪不判斷、缺值不進中位數、中位數 0、費用數倍不標 |
| 總計 | 單元測試：加總、全缺是 `null`、缺的輪數 |
| `highRule()` | 單元測試：文字含「時間」不含「費用」，傳入別的常數時數字跟著變 |
| `TraceCard` | 元件測試：五種時間格式、缺時間顯示「沒有」、偏高標在對的旁邊、費用旁沒有「偏高」、規則說明沒有「費用」 |
| 初始資料 | `seed-traces.test.ts` 對 D1 的新檔；`seed:verify` 的新檢查 |
| 不變量 | 既有的整套測試照跑 |

驗證站要錄的畫面：時間偏高但 token 不高的一輪、都偏高的一輪、缺時間的一輪。這是真瀏覽器才看得到的，寫進驗證站的證據項目，不是實作站的完成狀態。

---

## 10. Integration & Migration Notes

**順序：D1 → D2。**

| 合併到 | CI 與 `npm test` | 理由 |
|---|---|---|
| D1 | 綠 | 只新增檔案與新檢查。`seed-traces.test.ts` 與 `seed-verify.test.mjs` 對舊檔的期望不受影響；新檔的任務編號不撞既有的 |
| D2 | 綠 | 型別、讀、算、卡、舊測試的期望與 `seed-verify` 費用那一條在同一塊改完 |

不需要資料搬移：`.factory/traces/` 的舊檔本來就有結束時間，讀出來就有時間。

**要回報腳手架、不在這一筆：** 監控站的同一組偏高門檻（共用層）。

---

## 11. Open Questions / Risks

**需要提醒的事（沒有要廠主回答）：**

| | 事 | 這份設計怎麼處理 |
|---|---|---|
| 1 | 驗收條件寫「缺開始時間」，但現行的讀取讓缺開始時間的根 span 整輪被略過，根本不會成為一輪 | 沿用現行行為，不動。缺時間實際只會出現在缺結束或結束早於開始。驗收條件對這種情況是空成立，不衝突 |
| 2 | 驗收條件第 4 條寫「分秒」，沒說不滿 1 分怎麼寫 | 寫成「Y 秒」，不寫「0 分 Y 秒」。要改回廠主說 |

**風險：**

| | 風險 | 緩解 |
|---|---|---|
| 1 | 「時間」是牆鐘時間，工人卡在等外部事情也算進去，可能比實際工作長 | 這是廠主要的「是否長久」本身。畫面不拆分，真有需要另開任務 |
| 2 | 舊的審查站範例資料（費用偏高）不再被標，看起來像資料沒涵蓋 | 它是 Requirement 2 第 3 條的活的證據，D2 的測試明寫它「不標」 |

**三題廠主的回答（來自任務 #103 代設核准的留言）：** 費用留著顯示；時間用根 span 結束減開始；門檻同一組，中位數 2 倍。已套用在上面。

---

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| Requirement 1 第 1 條 | D2 畫：每一輪「跑了 X」 |
| Requirement 1 第 2 條 | D2 讀：`roundOf` |
| Requirement 1 第 3 條 | D2 算：總計；D2 畫：總計格 |
| Requirement 1 第 4 條 | D2 畫：時間格式表 |
| Requirement 1 第 5 條 | D2 讀：`null`；D2 畫：顯示「沒有」 |
| Requirement 1 第 6 條 | D2 算：`duration_missing`；D2 畫：`Missing` |
| Requirement 1 第 7 條 | D2 畫：token 與費用不動 |
| Requirement 2 第 1 條 | D2 算：`highFlags(tokens)`；D2 畫：token 旁 |
| Requirement 2 第 2 條 | D2 算：`highFlags(duration_ms)`；D2 畫：時間旁 |
| Requirement 2 第 3 條 | D2 算：不對 `cost` 判斷、型別拿掉 `cost_high` |
| Requirement 2 第 4 條 | D2 算：`highFlags` 缺值規則 |
| Requirement 2 第 5 條 | D2 算：`highFlags` 中位數 0 規則 |
| Requirement 2 第 6 條 | D2 算：`repeated_failure` 不動 |
| Requirement 2 第 7 條 | D2 畫：`High` 圖示加文字 |
| Requirement 2 第 8 條 | D2 規則說明：`highRule()` |
| Requirement 2 第 9 條 | D2 規則說明：常數組句子 |
| Requirement 2 第 10 條 | D2 算：`summarize` 只吃同一站同一任務的輪 |
| Requirement 3 第 1 條 | D1 初始資料 |
| Requirement 3 第 2 條 | D1 初始資料：全部合成 |
| Requirement 3 第 3 條 | D1、D2：只讀、不動不變量 |
| Requirement 3 第 4 條 | D2 畫：只用主題色，圖示加文字 |
| Requirement 3 第 5 條 | D1、D2：第 10 節 |
| Requirement 3 第 6 條 | D1、D2：時間由 span 算出，畫面只顯示絕對時間與固定長度，不會變，`contract.json` 的 `allowance` 維持空的 |

每一條驗收條件都對到一塊，每一塊都對到至少一條驗收條件。
