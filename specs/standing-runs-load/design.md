# 設計文件 — standing-runs-load

## 1. Overview

兩處改動，各自擋掉一半的成本。

前端：`useStationRuns` 現在以每秒更新的時鐘 `now` 當重讀的依據，所以每秒打一次 `/api/standing/runs`。改成以輪詢帶來的時間（`poll.lastOk`）當依據，跟首頁其他資料同一個節奏（30 秒）。站內時間的秒數仍由時鐘算。

伺服器：`/api/standing/runs` 每次都 `readTraceIndex` 掃讀並解析全部動作紀錄。改成先只看每個檔的檔名、大小、修改時間，這個「簽名」沒變就回上次算出的各站平常。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 首頁重讀 `/api/standing/runs` 的週期不短於 30 秒 | 改 `readTraceIndex` 本身或其他路由的讀法 |
| 動作紀錄沒變就不讀檔、不解析 | 壓縮、封存、清理動作紀錄 |
| 站內時間每秒前進、不打路由 | 改首頁輪詢間隔、其他頁的重讀 |
| 回應的三欄與意義不變 | 跨行程或寫入磁碟的快取 |

## 3. Boundary Commitments

| # | Boundary | 內容 |
|---|---|---|
| 1 | 伺服器快取 | 各站平常以動作紀錄目錄的簽名做快取，`/api/standing/runs` 用它 |
| 2 | 前端重讀節奏 | `useStationRuns` 改依輪詢時間重讀；`Home`、`StatusRow` 多傳一個輪詢時間 |

兩塊互不依賴，各自合併後 CI 都是綠的。兩塊都沒有新畫面，也不需要新的初始資料（`seed/dispatch-running.json` 已有三筆進行中，滿足需求 4.1）。

## 4. Architecture

```mermaid
flowchart LR
  A[usePoll 每30秒] --> B[poll.lastOk]
  B --> C[useStationRuns]
  C --> D[GET standing/runs]
  D --> E[簽名比對]
  E -->|沒變| F[回快取的各站平常]
  E -->|變了| G[readTraceIndex 重算]
  H[useClock 每秒] --> I[computeCells]
  C --> I
```

| 圖上的東西 | 說明 |
|---|---|
| usePoll、poll.lastOk | 既有。首頁其他資料用的輪詢，每次成功就換一個值 |
| useStationRuns | 既有，只改它依賴誰 |
| 簽名比對、快取 | 新增，在伺服器這一側 |
| useClock、computeCells | 既有，不改。時鐘每秒走，清單用已讀到的那份 |

進行中檔案（`dispatch-running.json`）很小，每個請求照舊重讀，不進快取（需求 3.6）。

## 5. File Structure Plan

| 檔案 | 動作 | 為什麼 |
|---|---|---|
| `src/server/local/typical-cache.ts` | 新增 | 簽名計算與各站平常的快取 |
| `src/server/routes/standing.ts` | 改 | 改用快取，不再每次呼叫 `readTraceIndex` |
| `src/web/standing/useStationRuns.ts` | 改 | 依賴從 `now` 換成輪詢時間，更新說明文字 |
| `src/web/standing/StatusRow.tsx` | 改 | 多一個 prop，傳給 `useStationRuns` |
| `src/web/Home.tsx` | 改 | 多一個 prop，傳給 `StatusRow` |
| `src/web/App.tsx` | 改 | 把 `poll.lastOk` 傳給 `Home` |
| 對應的測試檔 | 新增或改 | 見第 9 節 |

不動 `.factory/contract.json`：沒有讓預覽造出新情境的方法。

## 6. Components & Interfaces

### 6.1 伺服器快取（Full Block）

碰資料、有多種做法，所以寫完整。

**介面：**

| 名稱 | 形狀 | 說明 |
|---|---|---|
| `createTypicalCache` | `(traceDir: string) => { get(): Partial<Record<Station, number>> }` | 每個目錄一個實例，放在 `registerStandingRoutes` 裡，不是模組層級的全域 |

回傳型別就是 `StandingRuns["typical"]`，路由拿到直接放進回應。

**簽名：**

- 做法：`realpathSync(dir)`、`readdirSync`，只取 `.json`，排序；每個檔用 `lstatSync` 取大小與 `mtimeMs`。簽名是「檔名、大小、mtimeMs」依序串起來的字串。
- 為什麼不只看目錄的 mtime：就地改寫既有檔案不會改目錄的 mtime，會漏掉需求 3.2 的「改動」。
- 成本：一個請求 1275 次 `lstat`，沒有讀檔、沒有 `JSON.parse`，比現在少了 52 MB 的讀取與解析。
- 符號連結：簽名只看 `lstat` 的結果，不跟連結。連結指到的檔案改了，簽名不變，那一筆要等連結本身或別的檔變了才反映。可接受：`readTraceIndex` 對指到目錄外的連結本來就不收，目錄內連結在這座工廠的動作紀錄裡不出現。

**行為：**

| 情況 | 行為 |
|---|---|
| 簽名與上次相同 | 回上次算出的 `typical`，不讀檔 |
| 簽名不同，或第一次 | `readTraceIndex(dir)`，照現在的迴圈算 `typicalOf`，存下來，回傳 |
| 目錄讀不到 | 簽名步驟捕捉錯誤，回空的 `typical`，不快取失敗，不報錯（需求 3.4）。下一個請求重試 |
| 單一檔案 `lstat` 失敗（掃到一半被刪） | 略過那個檔，當作沒有它 |
| 兩個請求同時進來 | 同步執行，Node 單執行緒，不會交錯。不需要鎖 |

**只讀：** 不寫任何檔案（需求 3.5）。快取只在記憶體。

**重啟：** 快取在記憶體，重啟後第一個請求照舊讀一次全部。這一次的成本跟現在一個請求相同，之後就不用了。

### 6.2 前端重讀節奏（Summary Only）

`useStationRuns` 的參數從 `now`（時鐘）換成 `pollAt`（`poll.lastOk`）。`useEffect` 的依賴改成 `pollAt`，所以只在輪詢帶來新值時重讀；時鐘每秒更新不再觸發它。cleanup 與「晚到的回應不採用」照舊，所以離開首頁就停（需求 1.3），失敗給 null 也照舊（需求 1.4）。

`Home` 新增 `pollAt` prop，`StatusRow` 照傳。`StatusRow` 的 `computeCells(tasks, now, runs)` 不改：`now` 仍是每秒更新的時鐘，`runs` 是已讀到的那份，所以站內時間每秒前進、不打路由（需求 2.1、2.2）；`runs` 換成新的時就重算（需求 2.3）。

**畫面上的欄位來源**（本次沒有新欄位，列出既有的）：

| 欄位 | 來源 |
|---|---|
| 狀態那一格的站內時間 | `computeCells` 用 `StandingRuns.runs`（既有）與時鐘 `now`（既有） |
| 站內時間的警示 | `computeCells` 用 `StandingRuns.typical`（既有） |

`seed` 模式的 `poll.lastOk` 是固定的 `seed/now.txt`，所以預覽裡只讀一次；需要看到重讀的話用既有的 `?seed-poll-ms=2000` 與 `seed-poll-script`（已登記在 `contract.json`）。

## 7. Data Models

沒有新的型別。`StandingRuns`（`ok`、`runs`、`typical`）不變（需求 3.3）。快取內部存 `{ signature: string; typical: StandingRuns["typical"] }`，不外露。

## 8. System Flows

一個請求：

1. 讀 `dispatch-running.json`。讀不到就回 `ok: false`，跟現在一樣。
2. 取簽名。
3. 與上次相同就用快取；不同就重算。
4. 回 `{ ok: true, runs, typical }`。

首頁：打開時讀一次；之後每次輪詢成功讀一次；時鐘每秒更新只重算畫面。

## 9. Testing Strategy

| 要驗什麼 | 怎麼驗 |
|---|---|
| 簽名沒變就不重讀（需求 3.1） | 測試目錄放幾個檔，連打兩次，第二次不呼叫 `readTraceIndex`。用注入的讀取函式計次 |
| 新增、改動檔案後反映（需求 3.2） | 打一次，新增一個檔（以及改一個既有檔的內容與大小），再打，`typical` 變了 |
| 回應三欄不變（需求 3.3） | 跟既有的路由測試同一組斷言，全部仍然通過 |
| 目錄讀不到（需求 3.4） | 指到不存在的目錄，`typical` 為 `{}`，狀態 200 |
| 進行中檔案不快取（需求 3.6） | 打一次後改 `dispatch-running.json`，再打，`runs` 反映 |
| 只讀（需求 3.5） | 既有的「不寫入」斷言保留 |
| 時鐘不觸發重讀（需求 1.2、4.2） | 前端測試，假時鐘與假 `fetch`：走過多個一秒，請求次數不增；`pollAt` 換一次才多一次 |
| 離開首頁停止（需求 1.3） | unmount 後再走時鐘與換 `pollAt`，次數不增 |
| 失敗沿用（需求 1.4） | `fetch` 失敗，`useStationRuns` 回 null |
| 站內時間每秒走（需求 2.1、2.2） | 假時鐘走過幾秒，站內時間的字變了，請求次數不增 |
| 新清單重算（需求 2.3） | `pollAt` 換、回新的 `runs`，站內時間與警示照新清單 |
| 初始資料（需求 4.1） | 檢查 `seed/dispatch-running.json` 至少一筆 |

驗證站：預覽有進行中的任務，錄狀態那一格的站內時間前進。「請求次數不增加」由上面的測試證明，不靠錄影。

## 10. Integration & Migration Notes

兩塊可以任何順序合併。伺服器那一塊先合併也有效：就算前端還每秒打，每一次也只是 1275 次 `lstat`。前端那一塊單獨合併也有效：每 30 秒才讀一次全部。沒有資料遷移。

## 11. Open Questions / Risks

- 簽名要 `lstat` 每個檔，檔案繼續長（現在 1275 個）時成本隨檔數線性。比讀取解析小兩個數量級，這一次夠用。檔數再大到有感，是動作紀錄保存政策的事，已列在「不包含」。
- 輪詢本身失敗（`usePoll` 判 stale）時 `lastOk` 不換，各站平常不重讀。這是對的：資料也沒有新的。
- 工人剛寫完一半的動作紀錄檔：簽名的大小與 mtime 會在寫完時再變一次，下一個請求就更新。中間讀到壞的 JSON，`readTraceIndex` 本來就略過。

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| 1.1 重讀週期不短於輪詢間隔 | 6.2 前端重讀節奏 |
| 1.2 時鐘更新不重讀 | 6.2 前端重讀節奏 |
| 1.3 離開首頁停止 | 6.2 前端重讀節奏 |
| 1.4 失敗沿用現有行為 | 6.2 前端重讀節奏 |
| 1.5 一次輪詢只重讀一次 | 6.2 前端重讀節奏 |
| 2.1 站內時間以時鐘與已讀清單算 | 6.2 前端重讀節奏 |
| 2.2 時鐘更新不打路由 | 6.2 前端重讀節奏 |
| 2.3 新清單重算 | 6.2 前端重讀節奏 |
| 3.1 沒變不重讀 | 6.1 伺服器快取 |
| 3.2 變了就反映 | 6.1 伺服器快取 |
| 3.3 回應內容不變 | 6.1 伺服器快取 |
| 3.4 目錄讀不到 | 6.1 伺服器快取 |
| 3.5 維持只讀 | 6.1 伺服器快取 |
| 3.6 進行中檔案每次重讀 | 6.1 伺服器快取 |
| 4.1 初始資料有進行中任務 | 第 3 節說明：既有的 `seed/dispatch-running.json` 已滿足，不新增 |
| 4.2 假時鐘測試 | 第 9 節，掛在 6.2 |
