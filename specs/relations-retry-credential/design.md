# 技術設計 — relations-retry-credential

來源任務：#1029。需求見 `requirements.md`（已核准）。

## 1. Overview

三件事：

1. 卡片上的字從三種（關係還沒讀、關聯未知、關聯未知・沒有憑證）收成兩種（關聯讀取中、關聯讀取失敗）。
2. 關聯讀失敗而有憑證時，頁面上方出現一條提示列，裡面一顆重試按鈕。按一次重讀全部關聯。
3. 首頁最上面多一條「沒有憑證」標示，內有複製按鈕。複製的話需要 server 啟動時間，所以 `Console` 多一個欄位。

行為不動：判斷「讀不到不算在等、不算待派工」的規則（`src/shared/waiting-on.ts`）一個字都不改。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 卡片字、名詞表跟著改 | 改狀態五格、框標題的「・關係還沒讀」、圖例與計數的「關聯未知」（需求已定不改） |
| 一頁一顆重試，放頁面上方的提示列 | 每張卡片或每一框一顆（方案 B） |
| 首頁頂端的沒有憑證標示與複製 | 其他頁的頂端標示；手機首頁的標示；拿掉 `RepoChip` 的紅點 |
| `Console` 加 `started_at` | 讓憑證不重啟就能重讀（`src/server/credential.ts` 不動） |
| 預覽造得出讀取失敗而有憑證 | 抄讀取回來的錯誤文字進畫面 |

## 3. Boundary Commitments

| # | Boundary | 一句話 | 深度 |
|---|---|---|---|
| 1 | 預覽情境與啟動時間 | `Console.started_at`、`seed-fail=relations` 與 `relations-once`、`contract.json` 登記 | Full Block |
| 2 | 卡片字與名詞表 | `unknownNote` 改字，`CONTEXT.md` 跟著改 | Summary Only |
| 3 | 重試按鈕 | 重讀的入口、提示列元件、放進每一頁 | Full Block |
| 4 | 沒有憑證標示與複製 | 首頁頂端標示、複製的話、剪貼簿失敗的退路 | Full Block |

順序：1 先做。2 沒有依賴，可以跟 1 並行。3 與 4 都等 1（要預覽情境才錄得到畫面）；4 另外要 `started_at`，它在 1。3 與 4 互不等。

## 4. Architecture

```mermaid
flowchart LR
  S[server: /api/console] -->|started_at| W[App.tsx]
  L[/api/load 與 /api/relations/] --> H[useRelationsFollowPoll]
  H -->|state + retry| W
  W -->|RelationsRetryContext| R[RetryBar]
  W -->|info + version + relations| B[CredentialBanner]
  H --> C[unknownNote]
```

| 方塊 | 說明 |
|---|---|
| `useRelationsFollowPoll` | 現有。加一個 `retry`：重讀一次，成功就換掉手上那一份 |
| `RelationsRetryContext` | 新。App 放進去 `{ failed, retrying, retry }`，各頁的 `RetryBar` 讀它，不用每一頁多傳一個 prop |
| `RetryBar` | 新。失敗而有憑證才畫，不在任何一張卡片裡 |
| `CredentialBanner` | 新。只放在 `Home`，在 `QuotaBanner` 之前 |
| `credentialPrompt` | 新。純函式，組出複製的那段話 |

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/shared/model.ts` | 改：`Console` 加 `started_at: string` | 1 |
| `src/server/app.ts` | 改：`consoleInfo` 帶 `started_at`；`AppOptions` 加 `startedAt` | 1 |
| `src/server/main.ts` | 改：啟動時記一次時間傳進 `createApp` | 1 |
| `src/server/routes/load.ts` | 改：`SEED_FAIL_KEYS` 加 `relations`，relations 事件照真的讀失敗那條路 | 1 |
| `src/server/routes/read.ts` | 改：seed 模式 `/api/relations` 帶 `seed-fail=relations` 時回 502 | 1 |
| `src/web/load/useLoad.ts` | 改：`SEED_FAIL_VALUES` 加 `relations`、`relations-once` | 1 |
| `.factory/contract.json` | 改：`preview.scenarios` 加兩筆 | 1 |
| `src/web/map/classify.ts` | 改：`unknownNote` | 2 |
| `CONTEXT.md` | 改：卡片字那幾句 | 2 |
| `src/web/relations/useRelations.ts` | 改：`retry`、`loadRelations` 帶 seed 開關 | 3 |
| `src/web/relations/RetryBar.tsx` | 新增 | 3 |
| `src/web/relations/RelationsRetryContext.ts` | 新增 | 3 |
| `src/web/App.tsx` | 改：放 context provider | 3 |
| `src/web/Home.tsx` | 改：放 `RetryBar`；放 `CredentialBanner`（4） | 3、4 |
| `src/web/history/History.tsx` | 改：放 `RetryBar` | 3 |
| `src/web/mobile/MobileLine.tsx` | 改：放 `RetryBar` | 3 |
| `src/web/mobile/MobileDone.tsx` | 改：放 `RetryBar` | 3 |
| `src/web/mobile/MobileSpec.tsx` | 改：放 `RetryBar` | 3 |
| `src/web/styles.css` | 改：`.retry-bar`、`.cred-banner` | 3、4 |
| `src/web/credential/CredentialBanner.tsx` | 新增 | 4 |
| `src/web/credential/credentialPrompt.ts` | 新增 | 4 |

## 6. Components & Interfaces

### 6.1 預覽情境與啟動時間（Full Block）

| 項目 | 規格 |
|---|---|
| `Console.started_at` | ISO 字串。server 啟動時記一次，只放記憶體，不寫檔。seed 模式用 seed 的固定時間（`seed/now.txt`），證據才穩 |
| 邊界 | 所有造 `Console` 的測試資料與 seed 都要補這一欄，否則型別檢查紅 |
| `?seed-fail=relations` | 只有 seed 模式放行。`/api/load` 的 relations 事件與 `/api/relations` 都失敗，前端看到 `phase: "failed"`，有憑證。重試一樣失敗 |
| `?seed-fail=relations-once` | 只有第一次（`/api/load`）失敗，重試那一次不帶開關，讀得到。前端重試時只在值是 `relations` 時才帶開關 |
| `contract.json` | 加「關聯讀取失敗而有憑證」「關聯讀取失敗，重試一次就好」兩筆；既有的「整份關係沒有憑證」的 how 補一句「首頁最上面有沒有憑證標示」，`from` 照舊 |
| github 模式 | 連看都不看開關，與 `seed-fail` 的做法一致 |

### 6.2 卡片字與名詞表（Summary Only）

`unknownNote(view, relations)`：`view.kind === "pending"` 回「關聯讀取中」，其餘回「關聯讀取失敗」；不再分有沒有憑證。`CONTEXT.md` 卡片上的字那幾句換成同一組字，狀態五格與圖例的詞不動。

### 6.3 重試按鈕（Full Block）

| 欄位或行為 | 從哪裡來 |
|---|---|
| 要不要畫提示列 | `RelationsState`：`phase === "failed"`，或 `phase === "loaded"` 而 `status !== "ok"` 且不是 `"no-credential"`。「沒有憑證」不畫（Requirement 3 第 4 條）。成功（`ok`）不畫（第 9 條） |
| 單筆讀不到（`relations[number]` 缺） | 不算失敗，不畫提示列：整份回應是 `ok` 時，提示列看的是整份，不是每一筆 |
| 提示列的字 | 「關聯讀取失敗」加按鈕「重試」；重讀中按鈕停用，字改「重讀中」 |
| `retry()` | `useRelationsFollowPoll` 回傳：呼叫 `loadRelations()`；成功（`phase: "loaded"`）換掉手上那一份；失敗留著現在的失敗狀態 |
| `retrying` | 新的 `useState`。進行中再按不重送 |

型別：

| 名稱 | 形狀 |
|---|---|
| `RelationsRetry` | `{ failed: boolean; retrying: boolean; retry: () => void }` |
| `useRelationsFollowPoll` 回傳 | 由 `RelationsState` 改為 `{ state: RelationsState; retry: RelationsRetry }`；唯一的呼叫點是 `App.tsx` |

邊界條件：

| 情況 | 行為 |
|---|---|
| 重讀成功 | `latest` 換掉；提示列消失；卡片字換掉 |
| 重讀又失敗 | 提示列留著；不抄失敗原因 |
| 輪詢的自動重讀成功 | 照舊換掉，提示列一起消失 |
| 沒有憑證 | 提示列不畫 |
| 沒有 context（測試單獨畫一頁） | `RetryBar` 不畫，不丟錯 |

放哪：`Home` 在 `PipelineMap` 上方；`History`、`MobileLine`、`MobileDone`、`MobileSpec` 在內容最上方。卡片是連結，提示列不進卡片。

### 6.4 沒有憑證標示與複製（Full Block）

| 欄位 | 從哪裡來 |
|---|---|
| 要不要畫 | `Console`：`source === "github" && !has_credential`，或 `RelationsState` 是 `loaded` 而 `status === "no-credential"`。seed 模式 `has_credential` 一律是 false（`initCredential` 在 seed 不讀），所以 seed 只看第二條，不然每個預覽首頁都有這一條 |
| repo | `Console.repo` |
| 資料來源 | `Console.source` |
| 控制台版本與 commit | `VersionState.current`（`useVersion`，`App.tsx` 已經有）：`merged_at` 經 `versionLabel`、`commit`。`current` 或 `commit` 是 null 寫「版本未知」 |
| server 啟動時間 | `Console.started_at`（Boundary 1） |
| 憑證從哪裡拿 | 固定字：控制台啟動時跑一次 `gh auth token`，見 `src/server/credential.ts` |
| 修好之後要重啟 | 固定字：只重新整理頁面不會好 |

`credentialPrompt(input): string`，`input` 是 `{ repo, source, version, startedAt }`。**輸出不含 token**：輸入型別裡沒有任何憑證相關的欄位，前端本來也沒有。

`CredentialBanner` 的狀態只有「已複製」計時與「複製失敗」旗標，不進網址、不存。

| 情況 | 行為 |
|---|---|
| 按複製成功 | `navigator.clipboard.writeText`；按鈕寫「已複製」約兩秒後回「複製給 agent」 |
| 剪貼簿拒絕或不存在 | 按鈕旁寫「複製失敗」，並把那段話放進一個唯讀的文字區讓廠主自己選取 |
| 標示全文 | 不收起，一打開就看得到（Requirement 4 第 5 條） |

位置：`Home` 裡，在 `QuotaBanner` 之前。`Home` 要新的 props：`info`（已有 `now` 等，這裡傳整個 `Console`）與 `version`。

## 7. Data Models

只有一個：`Console.started_at: string`。沒有別的新資料，沒有存檔。

## 8. System Flows

重試：

```mermaid
sequenceDiagram
  participant U as 廠主
  participant B as RetryBar
  participant H as useRelationsFollowPoll
  participant S as /api/relations
  U->>B: 按重試
  B->>H: retry()
  H->>S: GET
  S-->>H: 回應
  H-->>B: 成功就換掉，失敗就留著
```

**多久被叫一次 × 一次多貴：**

| 路 | 多久一次 | 一次做多少 |
|---|---|---|
| 重試 | 只在廠主按的時候；進行中按鈕停用，不重送 | 一次 `GET /api/relations`，讀整份 |
| `CredentialBanner` | 不打請求 | 純畫面，複製只寫剪貼簿 |
| `started_at` | 隨 `/api/console` 與 load 一起，不新增請求 | 讀一個記憶體變數 |

沒有新增輪詢與計時器；「已複製」的兩秒計時只在按下之後起，卸載時清掉。

## 9. Testing Strategy

| 測試 | 看什麼 |
|---|---|
| `unknownNote` | pending 回「關聯讀取中」；unknown 在有憑證、沒有憑證兩種都回「關聯讀取失敗」 |
| `RetryBar` | failed 且有憑證才畫；`no-credential` 不畫；`ok` 不畫；停用時不重送 |
| 請求預算 | 渲染含 `RetryBar` 的頁面，等一段時間，`/api/relations` 的次數不增加；連按兩次，只有一次請求 |
| `credentialPrompt` | 含六項；版本是 null 時寫「版本未知」；輸出不含 `token` 值（用一個假憑證字串餵 server 端，確認它不出現在任何前端輸入） |
| `CredentialBanner` | 剪貼簿成功與拒絕兩條；全文一打開就在 DOM |
| `Console` | `/api/console` 有 `started_at`，seed 模式是固定值 |
| 判斷規則不動 | `waiting-on` 既有測試照樣綠 |

## 10. Integration & Migration Notes

先 Boundary 1（欄位與預覽開關），2 同時，再 3 與 4。`Console` 多一個必填欄位，所以 1 要一次補完全部造 `Console` 的地方。沒有資料遷移。

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| 重試按鈕 A 或 B | 需求「要廠主回答」那一題。廠主沒答，照 A（一頁一顆） |
| 單筆讀不到 | 整份 `ok` 而缺某一筆，卡片寫「關聯讀取失敗」但提示列不出現，沒有按鈕可按。這種是 server 回應不完整，少見，先不處理 |
| seed 的 `has_credential` | 一律 false，標示判斷因此在 seed 只看 relations。若日後 seed 要模擬 `has_credential`，這一條要改 |

## 跟別的規格重疊

| 規格 | 加的是同一個東西嗎 | 怎麼辦 |
|---|---|---|
| #1018 showcase-snapshot | 不是，只是改同一個檔案 `src/web/App.tsx`。對方在頂端列放 `SnapshotTime` 並在旗標時不起輪詢計時器；這一份放重試的 context provider 與把 `useRelationsFollowPoll` 的回傳拆開 | 不用等 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1、1.2、1.3 | 6.2、6.3（自動重讀照舊） |
| R2.1、2.2、2.3、2.5 | 6.2 |
| R2.4 | 6.2（只改字，`waiting-on.ts` 不動，9 的最後一列） |
| R3.1、3.4、3.9 | 6.3 提示列何時畫 |
| R3.2、3.3、3.5、3.6 | 6.3 `retry`、`retrying` |
| R3.7 | 6.3 放哪 |
| R3.8 | 6.3 放哪（四個頁面） |
| R4.1–4.7 | 6.4 |
| R5.1–5.5 | 6.4 |
| R5.6 | 6.1 |
| R6.1 | 6.2 |
| R6.2、6.3 | 6.1 |
