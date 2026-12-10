# 設計文件 — github-budget

## 1. Overview

三件事，都是為了不在沒人注意時用光 GitHub 額度：

1. `usePoll` 看分頁可見性。看不見就不發、不排下一次；看得見就馬上讀一次。
2. server 在 `/api/poll` 的回應帶 GitHub 給的額度，前端交給 #580 的橫幅。
3. 一支伺服器端測試，數一次 `/api/poll` 打 GitHub 幾次，超過預算就紅。

requirements 已核准，三題照建議：額度橫幅由 #580 做；門檻沿用 #580 的 500；暖的 `/api/poll` 不超過 6 次，冷的另設上限。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 背景分頁不輪詢 | 第二條額度橫幅（#580 的事） |
| `/api/poll` 回應帶額度與重置時間 | 載入流程（`/api/load`）的限速 |
| 暖與冷各一個預算測試，加故意違規的對照 | `/api/poll` 以外的路由預算 |
| 預算數字只定義一處 | 派工與工人的額度 |

## 3. Boundary Commitments

| # | Boundary | 一句話 | 依賴 |
|---|---|---|---|
| 1 | 背景分頁暫停 | `usePoll` 依分頁可見性暫停與恢復 | 無 |
| 2 | 額度資訊上行 | GitHub 回應的額度記下來，帶進 `/api/poll` 回應 | 無 |
| 3 | 請求預算測試 | 數一次暖與冷的 `/api/poll` 打 GitHub 幾次 | 無 |
| 4 | 額度交給橫幅 | `usePoll` 把 `rate` 交給 #580 的橫幅 | 2、#580 |

## 4. Architecture

```mermaid
flowchart LR
  GH[GitHub] -->|回應標頭| SRC[github.ts]
  SRC -->|rateLimit| RT[routes/poll.ts]
  RT -->|PollResponse.rate| HOOK[usePoll]
  VIS[分頁可見性] --> HOOK
  HOOK -->|rate| BAN[#580 橫幅]
  BUD[budget.ts] --> TST[預算測試]
  TST -->|計次的假 OctokitLike| SRC
```

| 項 | 說明 |
|---|---|
| 形狀 | 沿用現有的 `OctokitLike` → `ReadSource` → `lightRead` → 路由。多的只有額度那一條旁路 |
| 暫存 | 額度只記一份「最後一次回應給的」在 `createGithubSource` 的閉包裡。不寫檔 |
| ETag | 現況的暖路徑靠 `memo`（`updated_at` 與 sha 當鍵）省下時間線、PR 細節與 blob，**沒有送 ETag**。requirements 寫的「ETag 有效」在這份設計指的就是「`memo` 命中」 |

## 5. File Structure Plan

| 檔案 | 動作 | Boundary |
|---|---|---|
| `src/web/poll/usePoll.ts` | 改：可見性 | 1、4 |
| `src/web/poll/usePoll.test.tsx` | 改：可見性案例 | 1 |
| `src/web/poll/visibility.ts` | 新：`usePageVisible()`，包 `document.visibilityState` 與 `visibilitychange` | 1 |
| `src/shared/model.ts` | 改：`PollResponse` 加選填的 `rate` | 2 |
| `src/shared/rate.ts` | 新：`RateInfo` 型別 | 2 |
| `src/server/source/github.ts` | 改：`OctokitLike.request` 回傳加選填 `headers`；記下額度；失敗時也記 | 2 |
| `src/server/source/types.ts` | 改：`ReadSource` 加選填 `rateLimit()` | 2 |
| `src/server/routes/poll.ts` | 改：回應帶 `rate`；額度用完的失敗帶重置時間的標頭 | 2 |
| `src/server/poll/budget.ts` | 新：預算數字與判斷函式，唯一定義處 | 3 |
| `src/server/poll/poll-budget.test.ts` | 新：暖、冷、故意違規 | 3 |
| `src/web/App.tsx` 與 #580 的橫幅元件 | 改：把 `rate` 交給橫幅。實際檔名以 #580 合併後為準 | 4 |

## 6. Components & Interfaces

### 6.1 背景分頁暫停 — Full Block

`usePageVisible(): boolean`：初值 `document.visibilityState !== "hidden"`；監聽 `visibilitychange`；`document` 沒有 `visibilityState` 時回 `true` 且不監聽（需求 1.8）。

`usePoll` 的 effect 依賴加 `visible`，`active` 改成 `active && visible` 的語意，但**不能直接把 `visible` 放進現有依賴**：現有 effect 清理時會中止進行中的請求（`ctl?.abort()`），這違反需求 1.3。做法：

| 事件 | 行為 |
|---|---|
| 變成看不見 | 清掉 `timer`，**不**中止進行中的請求。請求結束的 `finally` 看 `visible` ref，看不見就不 `schedule()` |
| 變成看得見 | 沒有請求在進行就 `run()`，有就什麼都不做（它結束時 `finally` 會 `schedule()`）。需求 1.2、1.4 |
| 看不見期間 | `setReading` 照常收尾；`stale` 不動；`lastOk` 不動。需求 1.7 |
| 看得見後第一次讀成功 | 照現有 `finally` 排 30 秒。需求 1.5 |
| 看不見期間請求失敗 | 照現有記 `stale`。這是請求的結果，不是暫停造成的 |

實作用一個 `visibleRef` 加一個只依 `visible` 的小 effect 處理切換；主 effect 的依賴維持現狀，避免切換時被重建。

| 畫面欄位 | 從哪來 |
|---|---|
| 「最後更新」 | 既有 `PollView.lastOk`，不變 |
| 讀取失敗標示 | 既有 `PollView.stale`，不變 |
| 無新欄位 | 暫停不加畫面 |

多久被叫一次 × 一次多貴（4.6）：

| | 多久一次 | 一次做多少 |
|---|---|---|
| 可見時的輪詢 | 每 30 秒一次，不變 | 見 6.3 |
| 背景分頁 | 0 次 | 0 |
| `visibilitychange` 處理 | 只在使用者切換分頁時 | 讀一個 ref 與一次 `run()` |

### 6.2 額度資訊上行 — Full Block

```
RateInfo { remaining: number; reset: string }   // reset 是 ISO 字串
PollResponse.rate?: RateInfo
```

| 項 | 規則 |
|---|---|
| 來源 | GitHub 回應標頭 `x-ratelimit-remaining`、`x-ratelimit-reset`（epoch 秒） |
| 記錄 | `github.ts` 的 `get()` 每次回來更新閉包裡的「最後一次」。**整數解析失敗或缺任一個，這一次不更新**（需求 2.2） |
| 讀出 | `ReadSource.rateLimit?(): RateInfo \| undefined` |
| 回應 | `/api/poll` 成功時，若 `rateLimit()` 有值就放 `rate`，沒有就不放這個欄位（需求 2.1、2.2） |
| 額度用完的失敗 | Octokit 丟的錯帶 `response.headers`。`get()` 在 catch 裡也記一次再重丟。路由失敗時若有重置時間，在 502 回應加標頭 `X-GitHub-Reset`（ISO 字串）。內文維持現在的純文字（需求 2.3） |
| 憑證 | 只複製上面兩個標頭的值。不轉 `authorization` 或任何其他標頭（需求 2.4） |
| seed 模式 | `ReadSource` 沒有 `rateLimit`，回應不帶 `rate` |

| 欄位 | 畫面那一側從哪拿 |
|---|---|
| 剩餘次數、重置時間 | 新增 `PollResponse.rate`（`src/shared/model.ts`），`usePoll` 的 `parseBody` 放行選填的 `rate` |
| 用完時的重置時間 | 新增：502 回應的 `X-GitHub-Reset` 標頭，`usePoll` 在 `!res.ok` 時讀 |

`parseBody` 對 `rate` 要驗：`remaining` 是有限數、`reset` 是可解析的時間，否則丟掉這個欄位，不丟整個回應。

### 6.3 請求預算測試 — Full Block

**單一定義處：`src/server/poll/budget.ts`。**

```
WARM_POLL_BUDGET = 6
coldPollBudget(fixture: { issues: number; pulls: number; specBlobs: number }): number
overPollBudget(calls: string[], budget: number): { count: number; budget: number; paths: string[] } | null
```

| 項 | 規則 |
|---|---|
| 計次 | 測試給 `createGithubSource` 一個假的 `OctokitLike`，每次 `request(route)` 記一筆 route。不連網路（需求 3.6） |
| 暖 | 先讀一次把 `memo` 暖起來，第二次起每次都在預算內。預備資料的 `updated_at` 要比 `now` 早超過 `SETTLE_MS`，否則 `memo` 不信它，暖的測試變冷的 |
| 冷 | 新的 `createMemo()` 的第一次讀 |
| 冷的上限 | 照 `getPaged` 與 `toPull` 的現況推：`repo 1 + tree 1 + blob 數 + issues 頁數 + pulls 頁數 + 每筆任務時間線 1 頁 + 每個 PR 4 次（reviews、comments、check-runs、status）`。寫成 `coldPollBudget` 的公式，**隨固定的測試資料大小算出來**。多打一次 N+1 的路就超標 |
| 暖的平常次數 | 照現況：`issues` 一頁、`pulls` 一頁、`repo`、`tree`，約 4 次，加上開著的 PR 每次重讀的 4 次。測試資料**不放開著的 PR**，否則暖的就不是 4。放開著的 PR 的暖讀另寫一個案例，上限用公式 `4 + 4 × 開著的 PR 數` |
| 失敗訊息 | 列出打了幾次、預算幾次、每一條 route 各打幾次（需求 3.3） |
| 違規對照 | 包一層假 `ReadSource`，每個方法多打一次同樣的 route；同一個 `overPollBudget` 必須回非 null（需求 3.5） |
| 放哪 | 與其他 `*.test.ts` 同在 `npm test` 裡，`checks.json` 的 `commands.test` 已涵蓋（需求 3.4） |
| 數字引用 | 這份文件與測試都引用 `WARM_POLL_BUDGET`，不各自寫 6（需求 3.7） |

測試資料大小固定寫在測試檔頂端的一個物件，不從 `seed/` 讀：這裡要的是一個穩定的計次基準，不是涵蓋每種情況。

多久被叫一次 × 一次多貴（4.6）：

| | 多久一次 | 一次做多少 |
|---|---|---|
| `/api/poll`（可見分頁） | 每 30 秒一次 | 暖：約 4 次 GitHub 請求；冷：見公式 |
| 測試本身 | 每次 `npm test` 一次 | 記憶體內計次，無網路 |

### 6.4 額度交給橫幅 — Summary Only

`usePoll` 的 `PollView` 加 `rate: RateInfo | null`（最後一次成功回應帶的；失敗時是 `X-GitHub-Reset` 的重置時間），由 `App.tsx` 傳給 #580 的橫幅元件。橫幅怎麼畫、門檻、用光時寫什麼都以 #580 Requirement 4 為準，這裡不碰。

| 欄位 | 從哪拿 |
|---|---|
| 橫幅要的剩餘次數與重置時間 | `PollView.rate`，來源是 6.2 |

## 7. Data Models

| 型別 | 變動 |
|---|---|
| `RateInfo` | 新：`remaining: number`、`reset: string` |
| `PollResponse` | 加選填 `rate` |
| `PollView` | 加 `rate: RateInfo \| null` |
| `OctokitLike.request` | 回傳 `{ data, headers? }`。真的 Octokit 本來就有 `headers`，測試的假物件不給也能過 |
| `ReadSource` | 加選填 `rateLimit()` |

## 8. System Flows

| 流程 | 步驟 |
|---|---|
| 可見 → 看不見 | 清計時器。進行中的請求讀完，`finally` 不排下一次 |
| 看不見 → 可見 | 沒有請求在進行就馬上 `run()`。讀成功後排 30 秒 |
| 一次輪詢 | `/api/poll` → `lightRead` → GitHub（每次回應記額度）→ 回應帶 `rate` |
| 額度用完 | GitHub 回 403 或 429 → `get()` 記重置時間並重丟 → 路由回 502 加 `X-GitHub-Reset` → `usePoll` 記 `stale` 與 `rate` |

## 9. Testing Strategy

| 測什麼 | 怎麼測 |
|---|---|
| 可見性 | `usePoll.test.tsx` 加：看不見時 60 秒 `/api/poll` 0 次；切回來馬上 1 次；切走時進行中的請求讀完、不被中止、不排下一次；切回時已有請求不重發；沒有 `visibilityState` 照舊 30 秒；看不見期間 `stale` 為 null |
| 前端請求預算 | 沿用 `home-request-budget.test.tsx` 的做法，加一個案例：分頁看不見的 60 秒內每支 API 都是 0 次 |
| 額度 | `github.test.ts` 加：標頭解析、缺標頭不更新、壞值不更新、403 的錯誤帶重置時間；`poll.route.test.ts` 加：有額度時回應帶 `rate`、沒有時不帶欄位、502 帶 `X-GitHub-Reset`、回應不含 `authorization` |
| 請求預算 | 6.3 的測試。**這一條就是 4.6 要的請求預算測試** |

## 10. Integration & Migration Notes

| 順序 | 為什麼 |
|---|---|
| 1、2、3 互不依賴，可以並行 | 各自合併後 CI 都綠 |
| 4 等 2 與 #580 | 橫幅元件在 #580 才有。#580 還沒合併，4 不開工 |
| 沒有資料遷移 | 沒有新的初始資料。預覽用 seed，沒有額度標頭，所以畫面上看不到額度（見 11） |

## 11. Open Questions / Risks

| # | 項目 | 影響 |
|---|---|---|
| 1 | **#580 目前還沒合併**，現況沒有任何額度橫幅或額度處理碼。4 的檔名與元件介面是猜的 | 4 要等 #580 合併後再看它的實際輸入，必要時 `PollView.rate` 的形狀跟著調。2 與 3 不受影響 |
| 2 | 預覽是 seed 模式，沒有真的 GitHub 標頭，**驗證站在預覽裡看不到額度**。需求 2 的驗證靠測試 | 要在預覽看得到，得讓 seed 模式造一個額度情境，並登記 `contract.json` 的 `preview.scenarios`（4.5）。範圍不含，要的話開新任務 |
| 3 | `overlaySpecBranches` 的請求數沒有讀過，冷的公式可能少算 | 3 的工作是用假 `OctokitLike` 實際跑一次，公式與實測對不上就修公式，不放寬到測試能過為止 |
| 4 | requirements 寫的「ETag 有效」與現況不符：現況沒有送 ETag | 見第 4 節。不在這一筆加 ETag；要加另開任務 |
| 5 | 分頁看不見時，瀏覽器本身會把計時器節流到 1 分鐘一次，但不會停。所以 1 仍然要自己停 | 無 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1 看不見不發 | 6.1 |
| R1.2 變可見馬上發 | 6.1 |
| R1.3 進行中讓它讀完 | 6.1（不中止） |
| R1.4 已在進行不再發 | 6.1 |
| R1.5 讀成功後恢復 30 秒 | 6.1 |
| R1.6 看不見不重排 | 6.1 |
| R1.7 保留最後資料與時間，不標失敗 | 6.1 |
| R1.8 沒有可見性就照舊 | 6.1 |
| R2.1 成功回應帶額度 | 6.2 |
| R2.2 沒有額度就不帶欄位 | 6.2 |
| R2.3 用光時帶重置時間 | 6.2 |
| R2.4 不含憑證 | 6.2 |
| R2.5 交給 #580 橫幅 | 6.4 |
| R3.1 暖的計次與上限 | 6.3 |
| R3.2 冷的計次與上限 | 6.3 |
| R3.3 失敗訊息 | 6.3 |
| R3.4 跑在 `commands.test` | 6.3 |
| R3.5 故意違規的對照 | 6.3 |
| R3.6 不連網路 | 6.3 |
| R3.7 數字定義一處 | 6.3 |

| 區塊 | 對到驗收條件 |
|---|---|
| 6.1 | R1.1–1.8 |
| 6.2 | R2.1–2.4 |
| 6.3 | R3.1–3.7 |
| 6.4 | R2.5 |
