# 設計文件 — home-load-failed

requirements 已核准（2da3c0a）。畫面照 `ui/b-banner-detail.html`（廠主：「照你建議做 然後核准」，選 B）。

## 1. Overview

#142 之後，首頁用空的規格檔案與空的動作紀錄先組任務清單，背景讀完再換成完整的。規格檔案或動作紀錄讀失敗時，前端已經在 `LoadState.lines` 把那一行標成 `fail` 並留下原因原文，但首頁沒有人看它。

這一次只在前端把那兩行畫到首頁：

- 首頁最上面多一條標示，預設收起，展開後一類一行（類別、原因原文、影響首頁哪一塊）。
- 「等廠主」的筆數旁多一個「可能少算」。
- 不改 server 的讀取串流，不補讀，不重試。

為了讓驗證站在預覽裡錄得到失敗，`seed` 模式要有一個只在預覽生效的失敗開關，見 S1 與第 11 節 Q2。

## 2. Goals / Non-Goals

**Goals**
- 規格檔案或動作紀錄任一類 `fail`，首頁在任務清單之前顯示標示（Requirement 1）
- 標示沒有按鈕，展開收合不送出動作（Requirement 2）
- 標示預設收起、展開列出每一類的原因原文與影響（Requirement 3）
- 規格檔案沒讀到時，「等廠主」筆數旁標「可能少算」（Requirement 4 第 1、3 條）

**Non-Goals**
- 重試、自動重讀：不變量 3，見 requirements 不包含
- 「任務之間的關係」失敗的標示：廠主已定不標（#151 留言第 2 題）
- 改 `/api/load` 的事件或 `useLoad.ts` 的 `reduceLoad`：它已經把不擋類失敗標在那一行，標示只讀它
- 任務頁、規格頁的失敗顯示：#142 已做
- 在產品產線圖上標出「規格關卡」那一框可能少列：requirements 沒有這一條。見 Q3

## 3. Boundary Commitments

| 塊 | 做什麼 | 依賴 |
|---|---|---|
| S1 預覽造得出失敗 | `seed` 模式可以用網址參數讓規格檔案或動作紀錄讀失敗。只在預覽，生產不生效 | 無 |
| G1 首頁標示 | 從 `LoadState.lines` 取出失敗的類，畫在首頁最上面的可展開標示 | 無（驗證站要 S1） |
| G2 數字旁標記 | 規格檔案失敗時，「等廠主」筆數旁標「可能少算」 | G1（共用同一份失敗清單與傳進 `Home` 的參數） |

G1 與 G2 都只動 `src/web/`，新參數都有預設值，所以每一塊合併後 CI 照樣綠。S1 先排，因為 G1 是第一個要錄畫面的塊，它要的失敗情況由 S1 造（tasks.md 5.3 第三關）。

## 4. Architecture

```mermaid
flowchart LR
  L[useLoad 的 LoadState] --> F[loadGaps 純函式]
  F --> A[App]
  A --> H[Home]
  H --> B[LoadGapBanner 標示]
  H --> M[等廠主筆數旁的標記]
  U[網址 seed-fail 參數] -. 只在預覽 .-> S[seed 讀取來源]
  S --> L
```

| 圖上 | 說明 |
|---|---|
| `loadGaps` | 讀 `LoadState.lines`，回規格檔案與動作紀錄裡 `fail` 的那幾類。不讀別的狀態 |
| `App` → `Home` | `App` 已經有 `load`，多傳一個 `gaps` 給 `Home`。首頁以外的頁不收 |
| 虛線 | S1。生產沒有這條路 |

**架構規則照舊。** 標示只畫已經在前端的失敗原文。不新增請求，不帶憑證，CSP 不用改。

## 5. File Structure Plan

| 檔案 | 改或新增 | 塊 |
|---|---|---|
| `src/web/load/gaps.ts` | 新增。`loadGaps(lines)`、`GAP_EFFECT` | G1 |
| `src/web/load/gaps.test.ts` | 新增 | G1 |
| `src/web/load/LoadGapBanner.tsx` | 新增。標示與展開收合 | G1 |
| `src/web/load/LoadGapBanner.test.tsx` | 新增 | G1 |
| `src/web/Home.tsx` | 新增選用參數 `gaps`；最上面畫標示；G2 在「等廠主」筆數旁畫標記 | G1、G2 |
| `src/web/Home.test.tsx` | 加案例 | G1、G2 |
| `src/web/App.tsx` | 首頁那一支算 `loadGaps(load.lines)` 傳給 `Home` | G1 |
| `src/web/styles.css` | 標示樣式照 `ui/b-banner-detail.html`；標記樣式 | G1、G2 |
| `src/web/load/useLoad.ts` | `runLoad` 讀網址的 `seed-fail` 參數，轉給 `/api/load`。只認 `specs`、`traces` 兩個值 | S1 |
| `src/server/routes/load.ts` | 讀 `seed-fail` 參數，只在 `seed` 模式讓那一類丟例外 | S1 |
| `src/server/routes/load.test.ts` | 加案例 | S1 |

`specs/home-load-failed/ui/a-banner.html` 方案 A 沒選，刪掉（`push-spec.sh --remove`），留在 git 歷史。

## 6. Components & Interfaces

### 6.1 G1 首頁標示 — Full Block

它畫失敗原因（`LoadLine.reason`，伺服器丟出的錯誤原文），而且要守「展開不送動作」「不帶憑證」，所以寫到介面。

```ts
// src/web/load/gaps.ts
type GapKey = "specs" | "traces";
interface LoadGap { key: GapKey; name: string; reason: string; effect: string }
function loadGaps(lines: LoadLine[]): LoadGap[];
```

| 規則 | 怎麼做 |
|---|---|
| 只看哪兩類 | `specs`、`traces`，照 `LOAD_KEYS` 的順序。`relations` 不看（廠主已定） |
| 什麼算沒讀到 | `LoadLine.state === "fail"`。`wait`、`run`、`done` 都不算 |
| 沒有失敗 | 回空陣列；`Home` 不畫標示（Requirement 1 第 3、4 條） |
| `reason` 是 `null` | 寫「沒有原因文字」。`reduceLoad` 標失敗時一定帶字串，這只是型別上的防呆 |
| 標示一直在 | `loadGaps` 每次重算，`fail` 的那一行在 `LoadState` 裡不會回到別的狀態，所以標示留到重新整理（Requirement 1 第 6 條）。不新增任何「關掉標示」的狀態 |

**欄位（每個畫出來的東西從哪來，tasks.md 的介面限定也照這張表）：**

| 欄位 | 從哪裡來 |
|---|---|
| 標題的類數 | `loadGaps(...).length`，新增純函式；資料是既有的 `LoadState.lines` |
| 類別名稱 | 既有：`TEXT[key].name`（`src/web/load/Details.tsx`） |
| 失敗原因原文 | 既有：`LoadLine.reason`。原樣當文字放進去，不轉成 HTML |
| 影響首頁哪一塊 | **新增**常數 `GAP_EFFECT`：`specs` →「可能少列「等你核准規格」的任務」；`traces` →「任務走過哪幾站可能不完整」。寫死在畫面，跟 `TEXT` 同一種做法 |
| 展開收合 | 元件自己的 `useState(false)`，不進網址、不存任何地方 |

**元件：** `LoadGapBanner({ gaps })`。`gaps` 空的時候回 `null`。

| 規則 | 怎麼做 |
|---|---|
| 預設收起 | 初始值 `false`，只畫標題一行：「⚠ 有 N 類資料沒讀到，首頁可能不完整」（Requirement 3 第 1 條） |
| 展開控制 | 一個 `<button type="button" aria-expanded>`。不呼叫 `fetch`，不送任何事件（Requirement 2 第 2 條） |
| 沒有別的按鈕 | 整個元件只有這一顆（Requirement 2 第 1 條） |
| 展開之後 | 每一類一行：類別名稱、原因原文、影響（Requirement 3 第 2、3、4 條） |
| 長原因、很多類 | CSS：列表容器 `max-height` 與 `overflow: auto`；原因那一格 `overflow-wrap: anywhere` 加自己的 `max-height` 與 `overflow: auto`；容器 `min-width: 0`（Requirement 3 第 5、6 條） |
| 警告色、不用紅色 | `--warn`。紅色留給 #142 整個畫面停住的失敗 |
| 位置 | `Home` 回傳的 `Stack` 的第一個子項，在規格連結、開新任務、現況、產品產線圖之前（Requirement 1 第 2 條） |

**憑證：** 標示不新增任何請求，只畫 `LoadLine.reason`。原因原文是 server 在 `routes/load.ts` 用 `message(e)` 組的，沿用 #119 不帶憑證的規則；標示不另外處理，也不另外取值（Requirement 2 第 3 條）。見第 11 節的風險。

**擋住進入的失敗：** `App` 在 `ready === null` 就回讀取畫面，首頁根本不畫，所以標示不會出現（Requirement 1 第 5 條）。不用新程式碼，只要測試守住。

### 6.2 G2 數字旁標記 — Summary Only

`Home` 的「等廠主」筆數旁：`gaps` 裡有 `specs` 時多畫一個「可能少算」文字標記（警告色），`traces` 或空的時候不畫。筆數、順序、其他數字照舊，不隱藏任何算得出的部分（Requirement 4 第 1、3 條）。

欄位來源：「可能少算」的條件是 `gaps.some((g) => g.key === "specs")`，用的是 G1 傳進 `Home` 的 `gaps`。不新增資料。

Requirement 4 第 2 條沒有對到畫面，見第 11 節 Q1。

### 6.3 S1 預覽造得出失敗 — Full Block

它碰資料來源，而且是只在預覽生效的開關，所以寫到介面。

| | |
|---|---|
| 做什麼 | 網址帶 `?seed-fail=specs`、`?seed-fail=traces` 或 `?seed-fail=specs,traces` 時，前端打 `/api/load?seed-fail=…`；`seed` 模式下 server 讓那一類丟例外，其他照常讀 |
| 前端 | `runLoad` 從 `window.location.search` 取 `seed-fail`，**只放行 `specs`、`traces` 兩個值**，其他丟掉。不帶時打 `/api/load`，跟今天一樣 |
| server | `source === "seed"` 才讀這個參數。`github` 模式一律不看（參數放在網址也一樣），跟 `CONSOLE_SEED_DELAY_MS` 同一種做法 |
| 例外的訊息 | 寫死：「預覽模擬的讀取失敗」。不含路徑、不含憑證 |
| 為什麼用網址參數不用環境變數 | 環境變數要寫進 `up_command`，整個預覽的每一份證據都會帶著標示。網址參數讓驗證站只在這一筆要錄的地方打開 |
| 不改 | `.factory/contract.json`、`seed/` 的內容 |

**這一塊動到的是讀取路由，審查站要特別看：** `github` 模式下參數必須無效。測試要覆蓋（見第 9 節）。

## 7. Data Models

不新增模型。新增的型別只有前端用的 `LoadGap`，寫在 `src/web/load/gaps.ts`，不進 `src/shared/model.ts`。`LoadEvent`、`LoadState` 都不改。

## 8. System Flows

```mermaid
sequenceDiagram
  participant S as /api/load
  participant B as useLoad
  participant H as 首頁
  S-->>B: ready（用空的規格與動作紀錄組）
  Note over H: 進首頁，沒有標示
  S-->>B: specs 的 fail
  B-->>H: LoadState.lines 的 specs 變 fail
  Note over H: 標示出現，預設收起
  Note over H: 廠主展開看原因，只是顯示
  Note over H: 之後一直在，到重新整理瀏覽器
```

失敗的路：

| 失敗的是 | 結果 |
|---|---|
| 規格檔案或動作紀錄 | 首頁標示加上那一類。「等廠主」旁標記只跟規格檔案有關 |
| 擋住進入的四類之一 | 照 #142 停在讀取畫面，沒有首頁 |
| 進去之後串流中斷 | `reduceLoad` 的 `broken` 已經把沒讀完的不擋類標成 `fail`，標示自然出現 |
| 「任務之間的關係」 | 不標 |

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 | 塊 |
|---|---|---|
| `loadGaps`：`specs`、`traces` 各自 `fail` 時回哪幾項、順序；`wait`、`run`、`done` 不回；`relations` `fail` 不回；`reason` 是 `null` 的字樣 | 純函式測試 | G1 |
| 沒有失敗時首頁沒有標示（讀完與還在讀兩種） | Testing Library | G1 |
| 有失敗時標示在 DOM 裡排在規格連結與「等廠主」之前 | 同上 | G1 |
| 預設收起，只有標題與類數；展開後每一類一行，有名稱、原文、影響 | 同上 | G1 |
| 原因原文不當 HTML：原因帶 `<b>` 字樣，畫出來是文字 | 同上 | G1 |
| 標示裡只有一顆按鈕；展開收合不呼叫 `fetch`（換成會記錄的假的） | 同上 | G1 |
| 擋住進入的類 `fail`、`ready` 是 `null`：`App` 畫讀取畫面，沒有標示 | `App` 層級測試，餵 `LoadState` | G1 |
| 標示出現之後，後續事件（例如 `tasks`）進來不讓它消失；展開狀態保留 | 同上 | G1 |
| 規格檔案 `fail`：「等廠主」旁有「可能少算」，筆數照舊；只有動作紀錄 `fail` 時沒有 | Testing Library | G2 |
| 失敗時沒有隱藏其他數字與產品產線圖 | 同上 | G2 |
| `seed-fail` 在 `seed` 模式讓那一類 `fail`、串流不停、仍有 `ready`；`github` 模式帶同一個參數不受影響；不認得的值丟掉 | Vitest，假的 `ReadSource` | S1 |
| `runLoad` 沒有參數時打 `/api/load`；有參數時只放行 `specs`、`traces` | Vitest，`fetch` 換成會記錄的假的 | S1 |
| 長原因、很多類不撐破版面 | **驗證站的證據**：預覽用 `?seed-fail=specs,traces` 開首頁，展開標示。jsdom 量不到版面 | G1 |
| 警告色、位置、展開看起來什麼樣 | **驗證站的證據**：同上，加只有規格檔案失敗時的「等廠主」旁標記 | G1、G2 |

## 10. Integration & Migration Notes

1. S1 先合併，再 G1，最後 G2。G1 的「不撐破版面」證據要 S1 才錄得到。
2. 沒有資料要搬，`.factory/contract.json` 不改。
3. 生產不受影響：S1 的參數在 `github` 模式無效，G1、G2 在沒有失敗時什麼都不畫。

## 11. Open Questions / Risks

| # | 事 | 工人的建議 | 廠主回 |
|---|---|---|---|
| 1 | **Requirement 4 第 2 條對不到畫面。** 它寫「在每筆任務的『走過哪幾站』旁標出可能不完整」，但首頁沒有任何地方畫每筆任務走過哪幾站：首頁的任務只有編號、標題、狀態圖示，位置由標籤與規格檔案決定。「走過哪幾站」只在任務頁。動作紀錄只影響任務頁每一站的輪數，不影響首頁畫的任何東西 | 這一條在首頁沒有東西可標，由標示展開後那一行「任務走過哪幾站可能不完整」（Requirement 3 第 4 條）涵蓋。設計不為它另畫東西。要保留這一條的意思，請廠主退回 requirements 改寫或刪掉它 | |
| 2 | 預覽怎麼造出失敗。三種做法：（a）網址參數 `?seed-fail=`，只在預覽生效，驗證站只在要錄的地方打開（6.3）；（b）環境變數寫進 `up_command`，改合約，預覽的每一份證據都帶標示；（c）不造，驗證站只錄「沒有失敗」的畫面，標示靠單元測試 | （a）。（c）的話，標示的版面（不撐破、警告色）沒有任何證據，這正是廠主要看的 | |
| 3 | 規格檔案沒讀到時，產品產線圖上「規格關卡」那一框會少列任務，那幾筆被放進「規格」站的框。requirements 只要求標「等廠主」筆數（Requirement 4 第 1 條），標示展開後也說了「可能少列等你核准規格」（Requirement 3 第 3 條）。產品產線圖本身不標 | 不標。再加一個標記屬於新的需求，丟進入口站 | |

**風險：**
- **憑證不外洩（Requirement 2 第 3 條）靠的是 server 組錯誤原文的那一端。** 標示只是把它畫出來。實作站要確認 `routes/load.ts` 的 `message(e)` 對 Octokit 的錯誤不帶請求標頭；有疑慮就在那裡處理，不是在標示處理。
- `Home` 多一個選用參數，`Home.test.tsx` 既有的案例不傳它，預期不受影響。
- S1 動到讀取路由，`github` 模式下參數必須無效，是這次唯一碰到生產路徑的改動。

## 12. Requirements Traceability

| 驗收條件 | 塊 |
|---|---|
| 1.1 任一類讀失敗顯示標示 | G1 `loadGaps`、`LoadGapBanner` |
| 1.2 標示在任務清單之前 | G1 位置（`Home` 第一個子項） |
| 1.3 都讀到了不顯示 | G1 `loadGaps` 回空陣列 |
| 1.4 還在讀不顯示 | G1 只認 `fail` |
| 1.5 擋住進入的失敗停在讀取畫面 | 既有 `App` 的 `ready === null`；G1 測試守住 |
| 1.6 標示一直顯示 | G1 `fail` 不回頭、不新增關掉的狀態 |
| 2.1 不含重試按鈕 | G1 元件只有一顆展開鈕 |
| 2.2 展開收合不送動作 | G1 展開控制 |
| 2.3 不帶憑證 | G1 憑證一段；第 11 節風險 |
| 3.1 預設收起，只顯示類數 | G1 元件 |
| 3.2 展開每一類一行，名稱與原文 | G1 欄位表 |
| 3.3 規格檔案沒讀到的說明 | G1 `GAP_EFFECT` |
| 3.4 動作紀錄沒讀到的說明 | G1 `GAP_EFFECT` |
| 3.5 長原因不撐破 | G1 CSS；驗證站證據 |
| 3.6 很多類捲動 | G1 CSS；驗證站證據 |
| 4.1 等廠主筆數旁可能少算 | G2 |
| 4.2 每筆任務走過哪幾站旁標出 | **對不到塊**，見 Q1 |
| 4.3 不隱藏算得出的部分 | G2 |

沒有塊對不到驗收條件：S1 不對到驗收條件，它是讓 G1、G2 錄得到證據的預覽開關，理由見 6.3 與 Q2。
