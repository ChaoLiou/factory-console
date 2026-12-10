# 設計文件 — disk-read-cache

## 1. Overview

`github-read-cache`（#291）已經在記憶體裡快取關掉的任務、關掉的 PR 與規格檔內容（`src/server/source/cached.ts`）。重啟之後全部歸零，冷啟動整批重讀。

這一筆做兩件事：

1. 把分類快取層「不會再異動」的那幾張表寫到磁碟，啟動時讀回來當初始內容。
2. 在請求層旁邊記下 GitHub 回應帶的額度標頭，用一條不碰 GitHub 的路由交給前端，前端在額度不多或用完時寫出來。

`SPEC.md` 與不變量的文字不動。磁碟上的東西是 GitHub 資料的副本（廠主 2026-12-10：「照建議」）。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 重啟之後關掉的任務、PR、規格檔內容不再重讀 | 用到才讀（requirements 範圍不包含） |
| 讀的過程中就寫磁碟，讀到一半失敗，下一次不重讀已經成功的 | 把 ETag 寫磁碟 |
| 快取壞了、寫不了，控制台照常 | 快取上限與清理 |
| 額度不多或用完，載入畫面與首頁寫出來 | 限制分頁重試的速度、替派工與工人限速 |

## 3. Boundary Commitments

| Boundary | 做什麼 | 可以獨立完成的理由 |
|---|---|---|
| A 磁碟存放 | 一個模組：依 repo 讀、寫一份快取檔。格式、版本、壞檔當沒有、原子寫入、權限 | 只認識一份可序列化的快取形狀與檔案路徑，用暫存目錄就能測 |
| B 接進分類快取層 | `createCachedSource` 啟動時從 A 讀回、每次成功讀就排一次寫；`main.ts` 決定路徑並接線；seed 不接 | 依賴 A 的介面。不接線時行為與現在一樣 |
| C 額度追蹤與路由 | 請求層旁邊記額度標頭；`GET /api/quota`；seed 預覽情境與 `contract.json` 登記 | 只認識 `OctokitLike` 與回應標頭，不依賴 A、B |
| D 前端額度提示 | 載入畫面額度用完的標題、首頁頂端橫幅 | 依賴 C 的路由 |

## 4. Architecture

```mermaid
flowchart LR
  R[routes] --> B[分類快取層]
  B --> D[(磁碟存放)]
  B --> G[github.ts]
  G --> A[請求層]
  A --> Q[額度記錄]
  Q --> O[Octokit]
  O --> GH[(GitHub)]
  R2[/api/quota/] --> Q
```

| 方塊 | 說明 |
|---|---|
| 磁碟存放 | 新增。只被分類快取層呼叫 |
| 分類快取層 | 既有，啟動時讀回、成功後排寫 |
| 額度記錄 | 新增，包在 Octokit 外面、請求層裡面，所以 304 也記得到 |
| `/api/quota` | 新增。只讀額度記錄，不打 GitHub |

seed 模式：`buildReader` 不建磁碟存放（R2 第 5 條）。額度由 seed 預覽情境造。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/server/source/disk-store.ts` | 新增。磁碟存放 | A |
| `src/server/source/disk-store.test.ts` | 新增 | A |
| `src/server/source/cached.ts` | 改。接受選填的磁碟存放，讀回與排寫 | B |
| `src/server/source/cached.test.ts` | 改。加重啟情境 | B |
| `src/server/source/types.ts` | 改。加 `DiskStore` 介面 | B |
| `src/server/main.ts` | 改。算快取路徑、建磁碟存放、接線；接額度記錄 | B、C |
| `src/server/main.test.ts` | 改。接線測試 | B、C |
| `src/server/source/quota.ts` | 新增。額度記錄 | C |
| `src/server/source/quota.test.ts` | 新增 | C |
| `src/server/routes/quota.ts` | 新增。`GET /api/quota` | C |
| `src/server/routes/quota.test.ts` | 新增 | C |
| `src/server/app.ts` | 改。註冊路由 | C |
| `src/shared/model.ts` | 改。加 `Quota` 與 `QuotaResponse` | C |
| `.factory/contract.json` | 改。`preview.scenarios` 登記 `?seed-quota=` | C |
| `src/web/quota/` | 新增。讀 `/api/quota` 的 hook 與橫幅元件，與測試 | D |
| `src/web/load/LoadingScreen.tsx` 與測試 | 改。額度用完的標題 | D |
| 首頁頂端的元件與其測試 | 改。放橫幅 | D |

`.factory/contract.json` 在 C 塊的第 5 節列出，C 塊子任務內文要寫明「改 `contract.json` 的 `preview.scenarios`」（見 4.5）。

**`npm run check:fs-reads`：** 它禁 `src/server/` 直接用 `readFileSync`、`readdirSync`，只准 `fs-cache.ts`。磁碟存放只在啟動讀一次、寫的時候寫一次，用非同步的 `readFile`、`writeFile`、`rename`（不在禁用清單），不經 `fs-cache`，因為 `fs-cache` 是為了反覆讀的檔案、而且不寫檔。

## 6. Components & Interfaces

### A 磁碟存放 — Full Block

碰檔案、有格式要守，所以寫到介面。

```
interface DiskStore {
  load(): Promise<DiskSnapshot | undefined>;   // 檔案不存在、讀不了、格式不對、版本不認得、repo 不符：一律回 undefined，不丟例外
  save(snapshot: DiskSnapshot): Promise<void>; // 寫失敗丟例外，由呼叫端吞掉
}
createDiskStore(opts: { file: string; repo: string }): DiskStore
```

| 項目 | 內容 |
|---|---|
| 路徑 | `~/.local/share/factory-console/cache/<owner>__<repo>.json`。依 repo 分開存（R1 第 8 條）；不在 release 目錄底下，換版不消失（R1 第 2 條）。`~/.local/share/factory-console/` 是自動更新已經在用的狀態目錄 |
| 檔案內容 | `{ version: 1, repo, tasks: {編號: {at, timeline, relations}}, pulls: {編號: {updated_at, at, value}}, blobs: {sha: 內容} }`。`at` 是當初讀 GitHub 的毫秒時間 |
| 寫法 | 寫到同目錄的暫存檔再 `rename`，所以讀的人不會讀到寫一半的檔。目錄 `0700`，檔案 `0600` |
| 壞檔 | `JSON.parse` 失敗、`version` 不是 1、`repo` 不是這個 repo、欄位型別不對：回 `undefined`，並**不刪檔**（下一次 `save` 會整份覆蓋） |
| 不含的東西 | 沒有權杖、沒有標頭、沒有 ETag。內容只來自 GitHub 的回應資料（R1 第 6 條，R3 第 2 條） |
| 日誌 | 這個模組不匯入日誌（R1 第 7 條） |

邊界條件：

- 空的：`tasks`、`pulls`、`blobs` 都是空物件也合法，等於沒有快取。
- 日期不能是未來：`at` 大於現在就當成讀不到那一筆，避免時鐘錯亂的檔案把舊資料顯示成剛讀到（R2 第 4 條）。
- 單一檔案：沒有上限，量級是關掉的 303 筆任務與 276 個 PR。上限在範圍不包含。

### B 接進分類快取層 — Full Block

決定什麼被寫、什麼時候寫，是這一筆的核心。

```
createCachedSource(inner, now, store?: DiskStore): ReadSource & CacheControl & { ready: Promise<void> }
```

`store` 不給就與現在一模一樣（seed、測試）。

| 規則 | 內容 |
|---|---|
| 啟動讀回 | 建立時呼叫 `store.load()`，把 `tasks`、`pulls`、`blobs` 填進既有的 `timelines`、`relations`、`pullDetails`、`blobs` 四張表，`at` 照檔案裡的。`ready` 是那個 Promise。每個公開方法先 `await ready`。`load` 不會丟例外 |
| 「仍然是關掉的」 | 不改。命中的條件仍然是 `states.get(n) === "closed"`，`states` 每次 `listTasks` 重建，磁碟讀回的那一筆不會越過它（R1 第 4 條對現有行為的延續） |
| 排寫 | 每一次**成功**寫進記憶體表（`timelines`、`relations`、`pullDetails`、`blobs`）就標 dirty，並排一次延遲寫（`FLUSH_MS` = 2 秒，已經排著就不重排）。讀失敗不標 dirty，不存失敗（R1 第 5 條） |
| 為什麼讀的過程中就寫 | 2026-12-10 的第二次事故是分頁重試：那一次載入沒讀完，重試從頭再讀。只在讀完才寫，讀不完就永遠不寫，重試一樣便宜不了。邊讀邊寫，已經讀成功的下一次就不重讀 |
| 寫失敗 | `save` 的例外被吞掉，標記回 dirty，下一次成功讀取再試。載入不因此失敗（R2 第 2 條）。不寫日誌 |
| 丟掉 | `listTasks` 發現某筆變開著、`refreshTask`、PR `updated_at` 變了，都是既有的丟法，同時標 dirty，讓磁碟上那一筆也被覆蓋掉 |
| `cachedAt` | `cachedAtMap` 的值來自表裡的 `at`，所以磁碟讀回的那一筆，標示的時間是當初讀 GitHub 的時間，不是讀回的時間（R2 第 4 條）。顯示的元件沿用 `CacheNote` |
| 快取是副本 | 刪掉檔案：下一次啟動 `load` 回 `undefined`，全部讀線上，畫面內容相同（R3 第 1 條） |

`main.ts` 接線：`config.source === "github"` 且有 octokit 時才建 `createDiskStore`，路徑由 `homedir()` 與 owner、repo 組。seed 模式不建（R2 第 5 條）。

`buildReader` 加一個選填的 `store` 參數，呼叫端（`main`）給；測試給暫存目錄的存放。

### C 額度追蹤與路由 — Full Block

碰授權相關的標頭與一條新路由，所以寫到介面。

```
createQuotaTracker(now: () => number): QuotaTracker
interface QuotaTracker {
  observe(headers: Record<string, unknown> | undefined): void;
  current(): Quota | null;
}
createQuotaOctokit(inner: OctokitLike, tracker: QuotaTracker): OctokitLike
```

`Quota`（`src/shared/model.ts`）：

| 欄位 | 值 |
|---|---|
| `state` | `"low"`（剩 `LOW_QUOTA` = 500 以下）或 `"out"`（剩 0） |
| `remaining` | 剩幾次 |
| `reset_at` | ISO 字串，取自 `x-ratelimit-reset`（秒）轉出來，不由控制台推算（R4 第 6 條） |

`GET /api/quota` 回 `{ quota: Quota | null }`，`null` 是額度夠或不知道。

| 規則 | 內容 |
|---|---|
| 從哪讀 | 成功的回應讀 `res.headers`；丟出來的錯誤讀 `error.response.headers`（304 與 403／429 都是 Octokit 丟的錯）。所以 `createQuotaOctokit` 包在請求層**裡面**、Octokit 外面 |
| 只認三個標頭 | `x-ratelimit-remaining`、`x-ratelimit-reset`，以及用不到的 `x-ratelimit-limit` 不讀。缺一個就不更新（R4 第 7 條） |
| 最後一次為準 | 每一次有標頭的回應都蓋掉上一次，所以額度重置後的下一次成功讀取，自然變回 `null`（R4 第 4 條） |
| 重置時間過了 | `current()` 發現 `reset_at` 已經過了且最後一次是 `out`，回 `null`，不等下一次請求。否則額度明明恢復，因為所有讀取都停手而沒有人更新它，橫幅就卡著 |
| 不是額度的失敗 | 不影響 `Quota`。403 沒有 `remaining: 0`（例如權限不足）不記成 `out`（R4 第 8 條） |
| 路由 | 只讀記憶體，不打 GitHub，額度用完時照樣回得出來。走現有的 `guard.ts` |
| 預覽 | seed 模式讀網址 `?seed-quota=low` 或 `?seed-quota=out`，回固定的假額度（`reset_at` 是「現在 + 38 分鐘」）。github 模式連看都不看，與 `seed-fail` 一致。登記進 `contract.json` 的 `preview.scenarios` |
| 不放的東西 | 不含權杖、不含帳號、不含其他標頭 |

邊界：沒有任何請求回過 → `null`。`remaining` 不是數字 → 不更新。

### D 前端額度提示 — Summary Only

依 `ui/quota-notice.html`。兩處：

1. 載入畫面：載入失敗時，向 `/api/quota` 問一次；是 `out`，標題換成「GitHub 額度用完」並寫恢復的絕對時間；不是，照舊顯示「讀取失敗」與原文（R4 第 2、8 條）。
2. 首頁頂端：一條橫幅。`low` 橘色「額度不多」寫剩幾次與重置時間；`out` 紅色「額度用完」寫恢復時間與資料是什麼時候讀到的（R4 第 1、3 條）。`null` 什麼都不顯示（R4 第 5 條）。

橫幅跟著首頁既有的 30 秒重讀一起讀 `/api/quota`。額度拿掉之後下一次重讀就消失（R4 第 4 條）。

#### 畫面上的每一個欄位從哪裡來（4.4）

| 欄位 | 前端從哪拿到 |
|---|---|
| 額度不多或用完 | `QuotaResponse.quota.state`。**新增**（C 塊，第 5 節已列） |
| 剩幾次 | `QuotaResponse.quota.remaining`。**新增** |
| 恢復時間 | `QuotaResponse.quota.reset_at`，前端轉成絕對時間。**新增** |
| 資料是什麼時候讀到的 | 首頁既有的 `PollResponse.now` 與前端已持有的任務資料的讀取時間。既有 |
| 載入失敗原因 | `LoadEvent` 的 `fail.reason`。既有 |

## 7. Data Models

| 模型 | 欄位 | 在哪 |
|---|---|---|
| `Quota`、`QuotaResponse` | 見 C 塊 | `src/shared/model.ts` |
| `DiskSnapshot` | 見 A 塊的檔案內容 | `src/server/source/types.ts` |
| 磁碟上的快取檔 | `version: 1` 的一份 JSON | `~/.local/share/factory-console/cache/<owner>__<repo>.json` |

## 8. System Flows

重啟之後第一次載入：

```mermaid
sequenceDiagram
  participant W as 分頁
  participant S as 伺服器
  participant D as 磁碟
  participant G as GitHub
  S->>D: 啟動時讀快取檔
  W->>S: /api/load
  S->>G: 任務清單、PR 清單（帶不到 ETag，各 1 次加分頁）
  Note over S,G: 關掉的任務、PR、規格檔：在磁碟快取裡，不發請求
  S-->>W: 全部
  S->>D: 有新讀到的才寫
```

額度用完：

```mermaid
sequenceDiagram
  participant W as 分頁
  participant S as 伺服器
  participant G as GitHub
  W->>S: /api/load
  S->>G: 讀取
  G-->>S: 403，remaining 0，reset 時間
  S-->>W: fail
  W->>S: /api/quota
  S-->>W: out 與 reset_at
```

### 多久一次 × 一次多貴（4.6）

| 項目 | 多久被叫一次 | 一次做多少事 |
|---|---|---|
| 讀回快取檔 | 行程啟動一次 | 讀並解析一個檔案，量級數 MB |
| 寫快取檔 | 有新的成功讀取時，最多每 2 秒一次；沒有新讀取就零次 | 序列化並寫一個檔案，數 MB。冷啟動讀 300 筆任務時約幾十次（每 2 秒一次），穩態零次 |
| `GET /api/quota` | 首頁開著每 30 秒一次，跟著既有的重讀 | 讀一個記憶體變數，零次 GitHub 請求、零次檔案讀取 |
| `observe` | 每一次 GitHub 回應一次 | 讀兩個標頭 |

時鐘與資料的時間分開：`FLUSH_MS` 用 `setTimeout`，不用輪詢；額度的「現在」只在 `current()` 被叫時取，沒有計時器。

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 | 對到 |
|---|---|---|
| 讀回之後關掉的任務、PR、規格檔不再發請求 | 同一個暫存目錄建兩次 `createCachedSource`，第二次數假 `inner` 的呼叫：關掉的那幾類是 0 | R1.3、R1.4 |
| 讀成功才寫、失敗不寫 | 假 `inner` 丟錯，檢查檔案內容沒有那一筆 | R1.5 |
| 寫入在放路徑之下、不在 release 目錄 | 路徑函式的測試：給 home，回 `<home>/.local/share/factory-console/cache/<owner>__<repo>.json` | R1.2 |
| 依 repo 分開 | 兩個 repo 兩個檔名；檔案內 `repo` 不符當沒有 | R1.8 |
| 檔案裡沒有權杖與 ETag | 寫完掃檔案內容：不含 `Authorization`、`etag`、假權杖字串 | R1.6、R3.2 |
| 日誌不含快取內容 | 跑一輪之後，日誌只有允許的欄位（接現有日誌測試） | R1.7 |
| 壞檔、舊版本、被截斷 | 三個壞檔各一條：`load` 回 `undefined`，`createCachedSource` 照舊讀 `inner` | R2.1 |
| 寫失敗不擋 | 目錄唯讀；載入照樣成功 | R2.2 |
| 讀完才顯示 | 既有 `/api/load` 的 `ready` 規則不改；加一條：快取只有一半時，`ready` 要等其餘讀完 | R2.3 |
| 標示的時間是當初讀的 | 讀回的 `at` 是一小時前，`cachedAt` 回那個時間，不是現在 | R2.4 |
| seed 不讀不寫 | `buildReader` seed 模式不建存放（測試掃檔案系統沒有變動） | R2.5 |
| 沒有快取時內容一樣 | 同一份假資料，有檔與沒檔，`assembleTasks` 的輸出相同 | R3.1 |
| 沒動 `SPEC.md` | 這一筆的 diff 不含 `SPEC.md` | R3.3 |
| 額度標頭 | 假 octokit 回不同的 `remaining`：499 → `low`、0 → `out`、500 → `null` | R4.1、R4.2、R4.5 |
| 重置時間取自標頭 | 標頭 `reset` 轉 ISO，與控制台的時鐘無關 | R4.6 |
| 沒有標頭、只有一個標頭 | `null`、不更新 | R4.7 |
| 非額度的 403 | 沒有 `remaining: 0`，`current()` 是 `null`，載入失敗原文照舊 | R4.8 |
| 恢復 | 先 `out`，過了 `reset_at` 回 `null`；再一次成功回應 `remaining` 夠，回 `null` | R4.4 |
| 前端 | 三種狀態各一條元件測試；載入失敗時額度用完標題與一般失敗標題 | R4.2、R4.3、R4.5 |

**請求預算測試（4.6）：** 在 `cached.test.ts` 加一條：造 300 筆關掉的任務與 280 個關掉的 PR，第一輪讀完後重建一份（模擬重啟），第二輪對假 `inner` 的 `getTimeline`、`getRelations`、PR 細節、規格檔內容的呼叫次數總和上限寫死 0；再加一條：第一輪中途丟錯、重試一輪，兩輪加起來每一筆任務最多讀 1 次。它跑在 `npm test`，所以 CI 擋得到。另一條：`/api/quota` 在 100 次呼叫中對假 octokit 的請求次數是 0。

驗證站：預覽用 `?seed-quota=low` 與 `?seed-quota=out` 錄首頁橫幅與載入畫面。

## 10. Integration & Migration Notes

上線順序 A → B → C → D。每一塊合併後 CI 都綠：

- A 新增模組與測試，沒人呼叫。
- B 接線。第一次啟動沒有快取檔，行為與現在一樣，之後才開始寫。
- C 新增路由與型別，前端還沒呼叫。
- D 才顯示。

沒有資料遷移。快取檔的 `version` 不認得就當沒有。第一次上線的那次重啟會是一次完整冷啟動（檔案還不存在），之後的重啟才受益，**這一次要有心理準備**。

## 11. Open Questions / Risks

| # | 項目 | 這一份的決定 | 風險 |
|---|---|---|---|
| 1 | 「設定的根目錄」 | 寫死 `~/.local/share/factory-console/`，與自動更新的狀態目錄同一處，沒有新的設定項 | 要改路徑得改程式碼。要設定項是另一筆 |
| 2 | 關掉的任務被留言、被提到之後磁碟上是舊的 | 沿用 `github-read-cache` 的取捨：不自動過期，靠 reopen 與 refresh。磁碟讓這個「舊」撐過重啟 | 舊的時間比以前更長（以前重啟會洗掉）。畫面有快取標示，廠主可 refresh。refresh 之後磁碟上那一筆被覆蓋 |
| 3 | 邊讀邊寫的寫入量 | 最多每 2 秒一次，每次整份檔案 | 冷啟動讀 300 筆任務時寫幾十次，每次幾 MB。只發生一次。要改成增量檔案是另一筆 |
| 4 | 額度「不多」500 次 | requirements 已定，門檻是一行常數 | 廠主改數字就改常數 |
| 5 | 派工與工人用同一個帳號 | 控制台只讀得到它自己的請求的額度標頭，看到的是**整個帳號剩的**，因為標頭是帳號層級的 | 剩的次數包含派工與工人用掉的，這正是廠主要看的。但控制台沒有自己用了多少的數字 |
| 6 | 事件寫入不經額度記錄 | `events/` 用自己的 octokit，不納入 | 寫入也耗額度，但標頭只在經過記錄的那條讀取路徑更新；最後一次讀取的標頭已經反映寫入的消耗，數字不會比實際高 |
| 7 | 快取的內容是使用者寫的留言 | 它是 GitHub 的副本，放在廠主自己的家目錄、`0600`、不進日誌、不進版本控制 | 與記憶體裡本來就有的同一份資料。進工人脈絡的問題不在這裡：快取不給工人讀 |

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| R1.1 成功讀取寫磁碟 | B（排寫），A（`save`） |
| R1.2 放在 `~/.local/share/factory-console/` | A（路徑），B（`main.ts` 接線） |
| R1.3 啟動讀回 | B（啟動讀回），A（`load`） |
| R1.4 已在快取且關掉，不發請求 | B（命中條件不變） |
| R1.5 失敗不寫 | B（成功才標 dirty） |
| R1.6 不含憑證 | A（不含的東西） |
| R1.7 不寫日誌 | A、B |
| R1.8 依 repo 分開 | A（路徑與檔內 `repo`） |
| R2.1 快取壞了當沒有 | A（壞檔），B（`ready`） |
| R2.2 寫失敗不擋 | B（寫失敗） |
| R2.3 讀完才顯示 | B（不改 `/api/load` 的規則） |
| R2.4 快取標示與時間 | B（`cachedAt` 取 `at`），A（`at` 不得是未來） |
| R2.5 seed 不讀不寫 | B（`buildReader` 不建存放） |
| R3.1 沒有快取同樣內容 | B（快取是副本） |
| R3.2 不寫 GitHub 上沒有的資訊 | A（不含的東西） |
| R3.3 不改不變量 | 第 5 節沒有 `SPEC.md` |
| R4.1 額度不多寫出剩幾次與重置時間 | C（`low`），D（橫幅） |
| R4.2 額度用完寫出與恢復時間 | C（`out`），D（載入畫面、橫幅） |
| R4.3 用完時保留資料並寫讀取時間 | D（橫幅） |
| R4.4 恢復後拿掉 | C（最後一次為準、重置時間過了），D（跟著重讀） |
| R4.5 額度夠不顯示 | C（`null`），D |
| R4.6 恢復時間取自 GitHub | C（`reset_at`） |
| R4.7 沒有額度資訊不顯示 | C（只認標頭、缺就不更新） |
| R4.8 非額度失敗照舊 | C（不是額度的失敗），D（載入畫面） |

反過來：A、B、C、D 每一塊都至少對到一條驗收條件。
