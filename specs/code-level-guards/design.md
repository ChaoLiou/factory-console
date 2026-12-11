# 設計文件 — code-level-guards

## 1. Overview

在 #527 的修法之上加三道守門，讓兩類 bug 在 `npm test` 就紅：

1. 前端：用型別把「輪詢帶來的時間」與「時鐘每秒的時間」分開。重讀的 hook 只收前者。
2. 前端：一個請求次數測試，首頁在假時間下跑 30 秒，每支 API 的次數對預算。
3. 後端：`src/server/` 讀檔一律走一個有快取的模組；一支不帶依賴的檢查腳本擋掉直接呼叫，進 `npm test` 與 CI。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 把 `ClockTick` 傳進重讀的 hook 就 `tsc` 失敗 | 改 #527 的行為（`useStationRuns` 只改參數型別） |
| 首頁 30 秒的請求次數有上限，超標指出路徑與次數 | 首頁以外的畫面的預算 |
| `src/server/` 非測試檔不直接呼叫 `readdirSync`、`readFileSync` | 非同步的 `readFile`、`readdir`；寫入類函式 |
| 檢查腳本不新增任何依賴 | 裝 eslint 或別的 lint |

## 3. Boundary Commitments

| # | Boundary | 內容 |
|---|---|---|
| 1 | 時間型別 | `PollStamp`、`ClockTick`；`usePoll`、`useClock` 各回一種；`useStationRuns` 只收 `PollStamp`；型別測試 |
| 2 | 請求預算測試 | 首頁 30 秒計次與預算判斷，含故意違規的對照 |
| 3 | 快取讀取模組 | `src/server/local/fs-cache.ts`，與把 13 個既有的直接讀檔改走它 |
| 4 | 靜態檢查 | `scripts/check-fs-reads.mjs`、它的測試、`npm run check:fs-reads`、登記進 `checks.json` |

依賴：4 要等 3（沒有改完，檢查一跑就紅，合併即紅）。1、2、3 互不依賴。2 會等 1 嗎：不用，計次測試不看型別。每一塊都沒有新畫面，也不需要新的初始資料。

## 4. Architecture

```mermaid
flowchart LR
  P[usePoll] --> S[PollStamp]
  K[useClock] --> T[ClockTick]
  S --> R[useStationRuns]
  T -.->|tsc 失敗| R
  T --> D[顯示與計算]
  A[路由與設定] --> F[fs-cache]
  F --> N[node:fs]
  C[check-fs-reads] -.->|掃 src/server| A
```

| 圖上的東西 | 說明 |
|---|---|
| PollStamp、ClockTick | 新增。兩個品牌字串型別，執行時就是字串 |
| useStationRuns | 既有，參數型別從 `string \| null` 收窄成 `PollStamp \| null` |
| fs-cache | 新增。`src/server/` 唯一碰 `readdirSync`、`readFileSync` 的檔案 |
| check-fs-reads | 新增。虛線是「掃」，不在執行路徑上 |
| 標「tsc 失敗」的虛線 | 型別規則，不是執行行為 |

防線：型別在架構層，靜態檢查在 CI 層，請求次數測試在 CI 層。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/web/poll/stamps.ts` | 新增 | 1 |
| `src/web/poll/stamps.test.ts` | 新增 | 1 |
| `src/web/poll/usePoll.ts` | 改：`lastOk` 型別 | 1 |
| `src/web/poll/clock.ts` | 改：`useClock` 回 `ClockTick` | 1 |
| `src/web/standing/useStationRuns.ts` | 改：參數型別 | 1 |
| `src/web/App.tsx`、`Home.tsx`、`standing/StatusRow.tsx` | 改：`pollAt` 型別 | 1 |
| 既有測試裡傳字串給 `pollAt` 的 | 改：用 `asPollStamp` | 1 |
| `src/web/home-request-budget.test.tsx` | 新增 | 2 |
| `src/server/local/fs-cache.ts`、`fs-cache.test.ts` | 新增 | 3 |
| `src/server/config.ts`、`dispatch/run.ts`、`docker/seed.ts`、`local/dispatch-outcome.ts`、`local/dispatch-state.ts`、`local/now.ts`、`local/runs.ts`、`local/traces.ts`、`local/typical-cache.ts`、`monitor-log/summarize.ts`、`monitor-log/writer.ts`、`poll/overlay.ts`、`source/seed.ts` | 改：換成快取模組 | 3 |
| `scripts/check-fs-reads.mjs`、`scripts/check-fs-reads.test.mjs` | 新增 | 4 |
| `package.json` | 改：加 `check:fs-reads` 一條 script | 4 |
| `.factory/checks.json` | 改：登記一條，`red_blocks_merge: true` | 4 |
| `docs/tech-spec.md` | 改：指令表與目錄結構各加一行 | 4 |

不動 `.factory/contract.json`：沒有讓預覽造出新情境的方法。`package.json` 只加一條 script，不加依賴，`package-lock.json` 不變。

## 6. Components & Interfaces

### 6.1 時間型別（Full Block）

有多種做法，且它就是守門本身，所以寫完整。

| 名稱 | 形狀 |
|---|---|
| `PollStamp` | `string & { readonly [pollBrand]: true }`，`pollBrand` 是模組內的 `unique symbol` |
| `ClockTick` | 同上，用另一個 `unique symbol` |
| `asPollStamp` | `(s: string) => PollStamp` |
| `asClockTick` | `(s: string) => ClockTick` |

- 兩個品牌的鍵不同，所以互相不能指派；它們都仍是 `string` 的子型別，所以傳給既有的 `now: string` 不用改（需求 1.6）。反過來，普通 `string` 不能指派給任何一個，所以沒有人能不經過 `as…` 就造出來。
- `asPollStamp` 只在 `usePoll` 呼叫，`asClockTick` 只在 `useClock` 呼叫。其他地方用 `as…` 就是在繞過守門；測試檔例外。這一條這次不用工具擋，列在第 11 節。
- `usePoll` 的 `lastOk`：`PollStamp | null`。它來自 `body.now` 與 `info.now`，在這兩處包。
- `useClock` 回 `ClockTick`；讀不出來的空字串也包成 `ClockTick`（沿用現有行為）。
- 以時間為依據重讀的 hook：目前只有 `useStationRuns`，參數 `pollAt: PollStamp | null`。實作時再 grep 一次有沒有別的 hook 把時間放進 `useEffect` 依賴並發請求；有的話一樣收窄並列進偏離。
- `Home`、`StatusRow` 的 `pollAt` prop 型別改成 `PollStamp | null`；`App` 傳 `poll.lastOk`，不用轉。

**型別測試：** `stamps.test.ts` 內，`useStationRuns` 收 `ClockTick` 的呼叫與 `PollStamp` 指派給 `ClockTick` 的那一行，前面各加 `// @ts-expect-error`。`npm test` 先跑 `tsc --noEmit`，`tsconfig.json` 的 `include` 有 `src`，測試檔在內。型別規則被拿掉，那些行變成沒有錯誤，`@ts-expect-error` 自己報錯，`tsc` 紅（需求 1.5）。測試檔裡不真的呼叫 hook：把呼叫包在永遠不執行的函式裡，只要型別檢查過。

**畫面欄位來源：** 沒有新欄位。

### 6.2 請求預算測試（Full Block）

多種做法、碰判斷標準，所以寫完整。

- 位置：`src/web/home-request-budget.test.tsx`，jsdom 環境，沿用 `useStationRuns.test.tsx` 的 `createTestRoot`、`act`、`stubGlobal("fetch")` 寫法。
- 假時間：`vi.useFakeTimers`，`toFake` 含 `setTimeout`、`setInterval`、`performance`，使 `usePoll` 的排程與 `useClock` 的每秒更新都受控。推進 30 秒（對照 12 秒）用 `advanceTimersByTimeAsync`，分成一秒一步，每步都包 `act`。
- 掛的東西：首頁整頁（`App`，帶 `seed` 模式的 `info`），不是單一 hook。這才擋得住「新加的元件自己發請求」。
- 假 `fetch`：一個函式，每次呼叫把網址去掉查詢字串與 hash 後，以路徑為鍵計次（需求 2.4）。有預備回應的路徑回預備的；沒有的回 `404` 並照樣計次（需求 2.5）。預備回應從 `seed/` 與既有測試用的形狀拿，不寫死筆數。
- 預算：`budget(path) = pollCount + 1`，`pollCount` 是同一次跑裡 `/api/poll` 被打的次數（需求 2.1）。`/api/poll` 自己也套同一條。
- 失敗訊息：列出每個超標的路徑與實際次數、預算（需求 2.2）。
- 判斷寫成純函式 `overBudget(counts): { path, count, budget }[]`，測試與對照共用同一套。
- 對照（需求 2.6）：一個測試用元件，`useEffect` 以每秒的 `ClockTick` 當依賴去 `fetch("/api/probe")`，掛在同一個假環境，跑 12 秒，斷言 `overBudget` 回的清單含 `/api/probe`。這證明守門抓得到，而不是預算被放太寬。
- 不起預覽、不連網路：全部 `fetch` 被取代（需求 2.3）。

邊界：`/api/poll` 的次數依 `POLL_INTERVAL_MS`（10 秒）推算；實作時以實際計次為準，不寫死。

### 6.3 快取讀取模組（Full Block）

碰資料、有多種做法，所以寫完整。位置 `src/server/local/fs-cache.ts`。

| 名稱 | 形狀 | 說明 |
|---|---|---|
| `readTextCached` | `(path: string) => string` | UTF-8 文字 |
| `readBytesCached` | `(path: string) => Uint8Array` | 原始位元組，回傳的是唯讀視圖 |
| `readJsonCached` | `<T>(path: string) => DeepReadonly<T>` | 讀文字並 `JSON.parse`，連解析的結果一起快取 |
| `listDirCached` | `(dir: string) => { names: string[]; signature: string }` | 檔名清單，與依檔名、大小、修改時間算出的簽名 |
| `clearFsCache` | `() => void` | 只給測試 |

都是同步的，簽名與直接讀同一個呼叫形狀，所以改走它是機械式替換。

**簽名：** 單一檔案用 `statSync(path, { bigint: true })` 的大小、`mtimeNs`、`ctimeNs`、`ino`。比需求要的（大小與修改時間）多放 `ctimeNs` 與 `ino`，因為 `monitor-log/writer.ts` 與 `dispatch/run.ts` 讀的檔案會被同一個行程改寫或換掉；只看大小與 mtime 有同大小、同毫秒的漏洞，而放寬不會讓需求 3.2、3.3 變假。

**行為：**

| 情況 | 行為 |
|---|---|
| 簽名與上次相同 | 回快取的內容或解析結果，不讀檔、不解析（需求 3.2） |
| 簽名不同，或第一次 | 讀檔（與解析），存下來，回傳（需求 3.3） |
| `stat` 或讀取丟錯 | 原樣丟給呼叫端，錯誤物件與直接讀相同；不快取，也不留下舊的那一筆（需求 3.5） |
| `readJsonCached` 解析失敗 | 丟出 `SyntaxError`，與 `JSON.parse` 相同；不快取解析結果，文字照常可以快取 |
| 目錄 | `readdirSync` 加每個檔 `lstatSync`，簽名是「檔名、大小、mtimeNs」依序串起。簽名不變時回傳同一個物件。不跟符號連結，沿用 #527 的取捨（需求 3.4） |
| 總量超過上限 | 上限 128 MB，以 `stat` 的 `size` 加總，包含文字、位元組、解析結果各自對應的檔案大小。超過就從最久沒被讀過的丟起，直到回到上限內；丟掉的下次請求重讀（需求 3.7） |
| 單一檔案大於上限 | 讀了照回，不放進快取，也不丟別人 |
| 寫檔 | 這個模組不寫任何檔案，快取只在記憶體（需求 3.6） |

**為什麼 `DeepReadonly`：** `readJsonCached` 把同一個物件交給每個呼叫端。其中一個改了它，下一個拿到的就是壞的，而且測試不一定抓得到。型別是唯讀，呼叫端改它就編譯失敗，這也是架構層的守門。呼叫端要改就自己複製。

**目錄的成本：** 驗證簽名要 `lstat` 每個檔，成本與檔數成正比，沒有讀檔與解析。#527 的「簽名」就是這個做法，現在把它收進模組，`typical-cache.ts` 改用 `listDirCached` 的簽名，不重寫一份。

**既有 13 處的替換：**

| 檔案 | 原本 | 換成 |
|---|---|---|
| `config.ts`、`docker/seed.ts`、`local/dispatch-outcome.ts`、`local/dispatch-state.ts`、`local/runs.ts`、`poll/overlay.ts`、`source/seed.ts` 的 JSON 讀取 | `JSON.parse(readFileSync(…))` | `readJsonCached` |
| `dispatch/run.ts`、`local/now.ts`、`monitor-log/summarize.ts`、`monitor-log/writer.ts`、`source/seed.ts` 的文字讀取 | `readFileSync(…, "utf8")` | `readTextCached` |
| `source/seed.ts` 的 bytes | `readFileSync(path)` | `readBytesCached` |
| `local/traces.ts`、`local/typical-cache.ts`、`source/seed.ts` 的目錄 | `readdirSync` | `listDirCached` |

`existsSync`、`statSync`、`lstatSync`、`realpathSync` 不在禁止之列，照舊。呼叫端原本會改解析結果的（若有），實作時改成先複製；改完回應內容要與改之前相同（需求 3.8）。`traces.ts` 的 `readTraceIndex` 對每個檔解析一次的迴圈照舊，只是每個檔的解析結果被快取；它的輸出形狀不變。

### 6.4 靜態檢查（Full Block）

碰 CI、有多種做法，所以寫完整。

**為什麼不用語法樹：** `typescript` 7 在 `node_modules/typescript/lib` 底下沒有給 JS 呼叫的編譯器介面（只有 `tsc.js` 與 `getExePath`），不新增依賴的前提下沒有可用的解析器。所以用字元掃描。

| 項目 | 規則 |
|---|---|
| 掃哪裡 | `src/server/` 底下全部 `.ts`、`.tsx`，遞迴 |
| 不掃 | 檔名結尾 `.test.ts`、`.test.tsx`；`src/server/local/fs-cache.ts` |
| 演算法 | 逐字元掃一遍，跳過 `//` 與 `/* */` 註解；字串與樣板字串的內容不比對，唯一例外是內容恰好等於那兩個名字 |
| 命中 | 註解與字串之外，出現識別字 `readdirSync` 或 `readFileSync`（前後不是識別字元）；或字串內容恰好是那兩個名字（`fs["readFileSync"]`） |
| 輸出 | 一個命中一行：`檔案:行號：直接呼叫 readFileSync，請走 fs-cache`，結束碼 1；沒命中印一行並結束碼 0 |

**認得的寫法：** 具名匯入、改名匯入（`readFileSync as r` 的 `readFileSync` 本身就是命中）、`fs.readFileSync(…)`、`import * as fs` 後的屬性呼叫、解構、字串鍵。

**認不得的寫法：** 完全動態的鍵（`fs[name]`，`name` 是變數）、`createRequire` 取出再改名。它們需要有意圖地繞，這一道擋的是疏忽。列在第 11 節。

**匯出：** `scanSource(text) => { line: number; name: string }[]` 與 `scanDir(dir)`，跟 `check-secrets.mjs` 同樣的寫法：`process.argv[1]` 是自己才跑 CLI，測試可以直接 import。

**測試：** `scripts/check-fs-reads.test.mjs`（`vitest.config.ts` 的 `include` 已含 `scripts/**/*.test.mjs`）：

| 輸入 | 預期 |
|---|---|
| `import { readFileSync } from "node:fs"` | 命中 |
| `import { readFileSync as r } from "node:fs"` | 命中 |
| `fs.readdirSync(dir)` | 命中 |
| `fs["readFileSync"](p)` | 命中 |
| 註解、字串裡提到 `readFileSync` 的一句話 | 不命中 |
| 乾淨的檔案（`existsSync`、`statSync`） | 不命中 |
| 臨時目錄放一個違規檔、一個 `.test.ts` 違規檔、一個 `fs-cache.ts` | 只回報第一個，並含行號 |
| 掃真正的 `src/server/` | 沒有命中（這條讓「規則在，而且程式碼是乾淨的」成為 `npm test` 的一部分，需求 4.4） |

**進 CI：** `package.json` 的 `check:fs-reads` 是 `node scripts/check-fs-reads.mjs src/server`；`checks.json` 的 `ci` 加一筆，`command` 是 `npm run check:fs-reads`，`red_blocks_merge: true`，`blocks` 寫「`src/server/` 直接讀檔，繞過快取」，`why` 寫「廠主：根本不需要 e2e 測試才知道」。

## 7. Data Models

沒有新的資料模型。`PollStamp`、`ClockTick` 在執行時就是字串；快取內部存 `{ signature, value }` 與總量，不外露。

## 8. System Flows

**前端：** `usePoll` 每次成功把 `body.now` 包成 `PollStamp` → `Home` → `StatusRow` → `useStationRuns` 的 `useEffect` 依賴。`useClock` 每秒更新的值是 `ClockTick`，只流向 `computeCells`、`AgeBadge` 這類顯示與計算。

**後端：** 路由 → `fs-cache` → 簽名比對 → 沒變回快取，變了讀檔。

**CI：** `npm test` 先 `tsc --noEmit`（型別守門），再 `vitest run`（請求預算、檢查腳本對真實 `src/server/`）；`factory-checks` 另跑 `npm run check:fs-reads`。

## 9. Testing Strategy

| 要驗什麼 | 怎麼驗 |
|---|---|
| ClockTick 傳進重讀的 hook 編譯失敗（需求 1.4、1.5） | `stamps.test.ts` 的 `@ts-expect-error` |
| 型別分開、各 hook 回的型別（需求 1.1、1.2） | 同一個測試檔，用指派的方向驗：`usePoll` 的 `lastOk` 指派給 `PollStamp` 通過，`useClock` 的回傳指派給 `ClockTick` 通過 |
| 顯示用的元件收 ClockTick 不改（需求 1.3、1.6） | `tsc` 通過本身就是證明：`AgeBadge`、`computeCells` 的 `now: string` 不動 |
| 30 秒預算（需求 2.1 至 2.5） | `home-request-budget.test.tsx` |
| 故意違規的對照（需求 2.6） | 同一個檔，會每秒發請求的元件，`overBudget` 回非空 |
| 快取命中與重讀（需求 3.2、3.3） | `fs-cache.test.ts`：讀兩次，第二次不呼叫底層；改內容與大小後再讀，內容變。用注入的 `node:fs` 計次，或 `vi.spyOn` |
| 目錄簽名（需求 3.4） | 加檔、改一個檔的大小，簽名變；沒變回同一個物件 |
| 錯誤不快取（需求 3.5） | 不存在的路徑丟 `ENOENT`；檔案之後出現，下一次讀得到 |
| 不寫檔（需求 3.6） | 讀完，目錄內容與修改時間不變 |
| 總量上限（需求 3.7） | 把上限調小（測試用的建構參數），讀超過的量，最舊的被丟，再讀重讀 |
| 回應內容不變（需求 3.8） | 既有的路由與 seed 測試全部仍然通過，不改它們的斷言 |
| 檢查腳本（需求 4.1 至 4.4） | `check-fs-reads.test.mjs`，見 6.4 |
| 登記與不加依賴（需求 4.5、4.6） | 測試讀 `.factory/checks.json`，斷言有一筆 command 含 `check:fs-reads` 且 `red_blocks_merge` 為 `true`；檢查腳本的 `import` 只有 `node:` 內建模組，測試掃 `scripts/check-fs-reads.mjs` 斷言這一點；`package.json` 的依賴有沒有變，由審查站看 `package-lock.json` 有沒有 diff |

驗證站：沒有畫面可以錄，證據指向測試。

## 10. Integration & Migration Notes

合併順序：1、2、3 任意；4 最後，要等 3。理由：4 在 CI 紅了擋合併，而 3 沒改完時 `src/server/` 還有 13 處違規，4 一合併就讓後面每一個 PR 都紅。2 的對照用元件要在任何時候都能跑，不依賴別的塊。

沒有資料遷移。快取只在記憶體，重啟後第一個請求照舊讀一次。

## 11. Open Questions / Risks

- **`as PollStamp` 能繞過。** 型別只擋疏忽，不擋有意的強制轉型。`asPollStamp` 只該在 `usePoll` 出現；這次不加檢查，要加是另一筆任務。
- **檢查腳本是字元掃描。** 會漏掉完全動態的鍵與 `createRequire`；也可能把樣板字串內的 `${}` 運算式裡的呼叫當字串略過。這一道擋的是疏忽，漏掉的要靠審查站。
- **13 處改走快取的風險：** 呼叫端若原本會改解析結果，改成 `DeepReadonly` 之後會編譯失敗，要在實作時逐一處理；`monitor-log/writer.ts` 讀了又寫同一個檔，簽名多放 `ctimeNs` 與 `ino` 是為了這個，但它也是這 13 處裡最容易讀到舊內容的，測試要涵蓋「寫完再讀」。
- **簽名放寬。** 比需求多放 `ctimeNs`、`ino`；差別只在更常重讀，不會少讀，需求 3.2 與 3.3 都仍成立。
- **128 MB 的上限是估的。** 現在動作紀錄約 52 MB。上限寫成模組內的常數，之後要調只改一處。
- **預算的基準。** `pollCount + 1` 在 `/api/poll` 自己也成立。首頁打開時另有一次初始讀取（`/api/console` 之類），算在 `+ 1` 裡；如果實作時發現正常首頁就有某一支超過，那是預算與現實不符，要停下來問，不要放寬預算讓測試過。

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| 1.1 兩個不能互相指派的型別 | 6.1 時間型別 |
| 1.2 `usePoll`、`useClock` 各回一種 | 6.1 時間型別 |
| 1.3 重讀的 hook 只收 `PollStamp` | 6.1 時間型別 |
| 1.4 傳 `ClockTick` 則 `tsc` 失敗 | 6.1 時間型別 |
| 1.5 `@ts-expect-error` 測試檔 | 6.1 時間型別 |
| 1.6 顯示與計算可收 `ClockTick` | 6.1 時間型別 |
| 2.1 每支 API 不超過 poll 次數加 1 | 6.2 請求預算測試 |
| 2.2 超標時指出路徑與次數 | 6.2 請求預算測試 |
| 2.3 跑在 `npm test`、不連網路 | 6.2 請求預算測試 |
| 2.4 以路徑分組計次 | 6.2 請求預算測試 |
| 2.5 沒預備的路徑照計次回 404 | 6.2 請求預算測試 |
| 2.6 故意違規的對照 | 6.2 請求預算測試 |
| 3.1 非快取模組不直接讀 | 6.3 快取讀取模組（13 處替換）；由 6.4 擋 |
| 3.2 沒變回上次結果 | 6.3 快取讀取模組 |
| 3.3 變了回新內容 | 6.3 快取讀取模組 |
| 3.4 目錄清單的變動 | 6.3 快取讀取模組 |
| 3.5 錯誤交給呼叫端、不快取 | 6.3 快取讀取模組 |
| 3.6 只在記憶體、不寫檔 | 6.3 快取讀取模組 |
| 3.7 總量上限、丟最舊的 | 6.3 快取讀取模組 |
| 3.8 回應內容不變 | 6.3 快取讀取模組（替換表與 `DeepReadonly`） |
| 4.1 違規則失敗並列出檔案與行號 | 6.4 靜態檢查 |
| 4.2 認得改名匯入與屬性呼叫 | 6.4 靜態檢查 |
| 4.3 抓得到違規、乾淨不報錯的測試 | 6.4 靜態檢查 |
| 4.4 跑在 `npm test` | 6.4 靜態檢查（測試掃真實的 `src/server/`） |
| 4.5 登記進 `checks.json`、紅了擋合併 | 6.4 靜態檢查 |
| 4.6 不新增依賴 | 6.4 靜態檢查（不用解析器） |
