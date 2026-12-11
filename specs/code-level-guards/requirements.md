# 需求文件 — code-level-guards

## 專案描述

#527 修掉了兩個成本：首頁的站內時間每秒打一次 `/api/standing/runs`，而每一次伺服器都重讀並解析 52 MB 的動作紀錄。修完之後，下一個工人照同樣的寫法再寫一次，沒有東西會擋它。

廠主的話：「我覺得這個是可以從code層面就阻止的吧 根本不需要e2e測試才知道」。這一筆在那之上加三道守門，讓「請求跟著時鐘跑」與「每次請求重讀大量檔案」在 `npm test` 就紅，不用等到證據或上線：

1. 型別：把輪詢帶來的時間與時鐘每秒的時間分成兩個型別。會發請求的 hook 只收前者。
2. 請求預算測試：首頁在假時間下跑 30 秒，數每支 API 被打幾次。
3. 後端：`src/server/` 讀檔一律走有快取的讀取函式，靜態檢查擋掉直接呼叫。

三個「不確定的地方」廠主都答過：請求預算與 lint 範圍，廠主答「照建議」；#527 的修法不重做。

## 範圍界定

**本次範圍包含：**
- 前端新增兩個不能互相指派的時間型別，`usePoll` 與 `useClock` 各回一種
- 以時間為依據重讀的 hook，參數型別只收輪詢帶來的那一種
- 一個請求次數測試：首頁、30 秒、每支 API 的次數對預算
- `src/server/` 的快取讀取模組，與把既有的直接讀檔改走它
- 一個靜態檢查：`src/server/` 非測試檔案直接呼叫 `readdirSync`、`readFileSync` 就失敗
- 靜態檢查進 CI，紅了擋合併

**本次範圍不包含（相鄰但不擁有）：**
- 重做 #527 的修法：#527 已核准並在實作（#528、#529），這一筆只在它之上加守門，不改它的行為
- 首頁以外的畫面的請求預算：廠主點名的是首頁 30 秒，其他頁沒有已知的問題，先不加
- 改首頁輪詢間隔（30 秒）：預算以輪詢次數為基準，間隔改了預算自動跟著變
- 非同步的 `readFile`、`readdir`：廠主點名的是兩個同步函式。路由裡的讀取目前都是同步的；有需要再另開任務
- 寫入類函式（`writeFileSync`、`appendFileSync`）：問題在重讀，不在寫入
- 新增 eslint 或別的 lint 依賴：沒有 eslint，為一條規則裝一整套會多出依賴與設定，用一支不帶依賴的檢查腳本就夠

## Requirement 1: 兩種時間在型別上分開

**User Story:** 身為廠主，我希望把時鐘的時間傳進會發請求的 hook 就編譯失敗，以便這一類錯誤在 `tsc` 就被擋住。

#### Acceptance Criteria

1. The 前端 shall 有兩個不能互相指派的時間型別：`PollStamp`（輪詢帶來新資料才會變）與 `ClockTick`（時鐘每秒更新）。
2. The `usePoll` 回傳的 `lastOk` shall 是 `PollStamp`，而 `useClock` 回傳的現在 shall 是 `ClockTick`。
3. The 以時間為依據、時間變了就重發請求的 hook shall 只接受 `PollStamp`。
4. If 把 `ClockTick` 傳進那樣的 hook, then `tsc --noEmit` shall 失敗。
5. The `npm test` shall 含一個測試檔，用 `@ts-expect-error` 證明第 4 條：型別規則被拿掉時，那個測試檔編譯失敗。
6. When 畫面只用時間做顯示與計算（站內時間、等多久）, the 元件 shall 可以收 `ClockTick`，不必改成 `PollStamp`。

## Requirement 2: 首頁的請求次數有預算

**User Story:** 身為廠主，我希望任何新加的請求只要頻率不對就讓測試紅，以便不必等到證據才發現。

#### Acceptance Criteria

1. When 首頁在假時間下渲染 30 秒, the 每支 API 被打的次數 shall 不超過同一段時間 `/api/poll` 被打的次數加 1。
2. If 任何一支 API 超過預算, then the 測試 shall 失敗，並指出是哪一支路徑與實際次數。
3. The 請求次數測試 shall 跑在 `npm test` 裡，不起預覽、不連網路。
4. The 請求次數測試 shall 以路徑分組計次，不含查詢字串。
5. If 首頁打了測試沒預備回應的路徑, then the 測試 shall 照樣計次，並回 404。
6. The 請求次數測試 shall 有一個故意違規的對照：一個每秒發一次請求的元件，用同一套計次與預算判斷，結果是超標。

## Requirement 3: 伺服器讀檔一律走快取

**User Story:** 身為廠主，我希望伺服器不論哪條路由，都不會每次請求重讀同一批大檔，以便前端打得太頻繁時後端也撐得住。

#### Acceptance Criteria

1. The `src/server/` 底下除了快取讀取模組與測試檔之外的檔案 shall 不呼叫 `readdirSync`、`readFileSync`。
2. When 檔案的大小與修改時間都沒變, the 快取讀取模組 shall 回上次的結果，不重讀檔、不重新解析。
3. When 檔案的大小或修改時間變了, the 快取讀取模組 shall 回新的內容。
4. When 目錄的檔名清單、或其中任一檔的大小或修改時間變了, the 快取讀取模組 shall 回新的目錄清單。
5. If 檔案或目錄讀不到, then the 快取讀取模組 shall 把錯誤交給呼叫端，行為與直接讀相同，並且不快取失敗。
6. The 快取讀取模組 shall 只把快取放在記憶體，不寫任何檔案。
7. The 快取讀取模組 shall 限制快取佔用的檔案大小總和，超過就丟掉最舊的，丟掉的下次請求重讀。
8. The 既有各路由的回應內容 shall 與改走快取之前相同。

## Requirement 4: 違規在 CI 紅

**User Story:** 身為廠主，我希望有人在 route 裡直接呼叫 `readFileSync` 時 CI 就紅，以便不必靠人讀 diff 才發現。

#### Acceptance Criteria

1. If `src/server/` 有非測試、非快取模組的檔案呼叫 `readdirSync` 或 `readFileSync`, then the 檢查 shall 失敗，並列出檔案與行號。
2. The 檢查 shall 認得改名匯入與屬性呼叫（`import { readFileSync as r }`、`fs.readFileSync(...)`）。
3. The 檢查 shall 有測試證明它抓得到一個故意違規的檔案，也證明乾淨的檔案不報錯。
4. The 檢查 shall 跑在 `npm test` 裡。
5. The 檢查 shall 登記進 `.factory/checks.json`，而且紅了擋合併。
6. The 檢查 shall 不需要新增任何依賴套件。
