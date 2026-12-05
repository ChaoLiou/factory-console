# 實作任務 — console-traces

來源任務：#62。需求在 `requirements.md`，設計在 `design.md`，兩份都已核准。

依賴順序：T1 → T2 → T3 → T4 → T5。每一塊合併之後 `.factory/checks.json` 裡 `red_blocks_merge: true` 的幾條照樣過，理由見 `design.md` 第 10 節。

T4 要等 #58（`console-pipeline`）對應的子任務，因為兩邊都改 `src/web/line/StationPanel.tsx`。廠主已定「等，掛 blocked-by」（`design.md` 第 11 節第 4 題）。開子任務時 #58 的子任務若還不存在，T4 先只掛 T3，並在 T4 內文寫明「等 #58 動 `StationPanel.tsx` 的那一塊」，不要自己猜編號。

- [x] 1. 讀 span 與歸站
- [x] 1.1 `readTraceIndex` 讀目錄並歸站
  - 改寫 `src/server/local/traces.ts`：`readTraceIndex(dir)` 取代空殼，回「任務編號 → 站名 → 輪的陣列」
  - 根 span 取沒有 `parentSpanId` 的；`fac.task` 轉整數，轉不出來丟那個根 span；`fac.skill` 對照 `STATION_SKILL`，對不上就丟
  - 子 span 取 `parentSpanId` 等於根 span 的 `spanId`
  - 每一輪的缺欄位是 `null`，不是 0；開始時間缺或不是數字就丟那一輪；結果依 `fac.result` 與 `fac.exit_code` 分成功、失敗、其他
  - 工具呼叫：名稱缺就用 span 的 `name`，兩個都沒有就丟；輸入超過 300 個 Unicode 字元就截斷並帶 `input_truncated`
  - 檔案依檔名排序讀；只讀 `.json` 一般檔案；不跟指到目錄外的符號連結；單檔超過 5 MB 略過；壞檔略過；目錄讀不到回空索引
  - `getTrace` 先保留，改成薄薄一層呼叫空索引，讓 `derive.test.ts` 不動
  - 可觀察完成狀態：`npm test` 的 `traces.test.ts` 涵蓋並通過這些情況：合法檔案、壞 JSON、缺 `resourceSpans`、`fac.task` 不是數字、不屬於八站的 skill（含 `fac-improve-*`）被丟、屬於別筆任務的 span 只出現在那一筆下面、缺各個欄位時是 `null`、工具呼叫缺名稱、輸入剛好 300 與 301 個字元（含非 ASCII 字元）、目錄不存在回空索引、單檔超過 5 MB 被略過、符號連結不被跟。兩個檔案有同一個 `spanId` 時取檔名排在前面的
  - 可觀察完成狀態：測試在讀完之後比對目錄的檔案清單與內容，兩者與讀之前相同；測試在目錄旁放一個 `.jsonl`，它的內容不出現在任何輸出
  - 可觀察完成狀態：一筆任務在索引裡沒有任何輪時，查詢回空陣列，不是 `undefined`
  - _偏離原計畫：`TraceRound`、`TraceToolCall` 在 T3 才進 `model.ts`，T1 先在 `traces.ts` 自己匯出 `RoundRead`、`ToolCallRead`（沒有 `tokens_high`、`cost_high`）。`TraceIndex` 的查詢是 `get(task, station)`。T3 再對到 `model.ts` 的型別_
  - _Requirements: R1 第 1 到 9 條、R2 第 4、5、8 條、R4 第 3、4、5、6 條、R6 第 7 條_
  - _Boundary: T1 讀 span 與歸站_

- [x] 2. 總計與標示
- [x] 2.1 `trace-rules.ts` 門檻常數與規則說明
  - 新增 `src/shared/trace-rules.ts`：`FAIL_REPEAT_MIN` 為 2、`HIGH_FACTOR` 為 2、`HIGH_MIN_ROUNDS` 為 3
  - 規則說明文字由三個常數組出來，不手寫數字
  - 可觀察完成狀態：測試把三個常數改成別的值之後，規則說明文字裡的數字跟著變；原始碼裡規則說明文字沒有手寫的 2 或 3
  - _偏離原計畫：規則說明做成 `repeatedFailureRule(c?)`、`highRule(c?)` 兩個函式，可傳入別的常數值，測試才能驗「改常數、數字跟著變」（模組常數是 `const`，測試改不了）_
  - _Requirements: R6 第 5 條_
  - _Boundary: T2 總計與標示_
- [x] 2.2 `summarize` 算總計、失敗多次、偏高
  - 新增 `src/server/local/trace-stats.ts`：`summarize(rounds)` 為純函式，不讀檔、不看時間
  - `rounds` 依開始時間由舊到新，相同的依 `spanId`
  - 總計：輪數、失敗輪數、token 與費用與被擋的總和（缺的輪略過並計入 `*_missing`）、去重後依第一次出現順序的模型
  - `repeated_failure` 為失敗輪數大於等於 `FAIL_REPEAT_MIN`；`no-result` 不算失敗
  - 偏高：token 與費用各算一次；少於 `HIGH_MIN_ROUNDS` 輪不判斷；缺值不進中位數也不標；中位數包含被判斷的那一輪；偶數個值取中間兩個平均；大於等於中位數乘 `HIGH_FACTOR` 就標
  - 呼叫端保證至少有一輪。沒有任何一輪的站由 3.1 回 `null`，`summarize` 不處理空陣列
  - 可觀察完成狀態：`trace-stats.test.ts` 通過這些邊界：2 輪不判斷、3 輪剛好兩倍有標、兩倍少一點沒標、缺值不進中位數、中位數 0 時值大於 0 的輪有標、偶數個值、失敗 1 輪沒標與 2 輪有標、`no-result` 不計入失敗、全部缺 token 時總計是 `null` 且 `tokens_missing` 等於輪數、開始時間相同時順序固定
  - 可觀察完成狀態：測試傳入的輪陣列在呼叫前後內容相同（不改輸入）
  - _偏離原計畫：`StationTrace` 等型別在 T3 才進 `model.ts`，T2 先在 `trace-stats.ts` 匯出 `StationTraceRead`、`TraceSummaryRead`、`RoundStat`，輸入吃 T1 的 `RoundRead`。T3 再對到 `model.ts`_
  - _偏離原計畫：中位數 0 時，值是 0 的輪不標（多一個 `v > 0`）。字面「大於等於 0」會把沒有費用的輪也標偏高，與設計 11 第 3 題「值大於 0 的輪才標」不符。中位數大於 0 時結果不變_
  - _Requirements: R2 第 2、3、9 條、R6 第 1、2、3、6、7 條_
  - _Boundary: T2 總計與標示_

- [x] 3. 接進產品產線推導
- [x] 3.1 型別、`deriveLine`、每次請求取一次索引
  - `src/shared/model.ts`：新增 `StationTrace`、`TraceRound`、`TraceToolCall`、`TraceSummary`；`StationView.trace` 改成 `StationTrace | null`
  - `LineContext` 多一個取索引的函式，依 `source` 選目錄：github 模式用 `<local_path>/.factory/traces`，seed 模式用 `<root>/seed/traces`，seed 模式不讀前者
  - `src/server/routes/read.ts` 與 `src/server/main.ts`：每一次請求取一次索引，傳給每一筆任務
  - `src/server/line/derive.ts`：`getTrace` 換成從索引取 `summarize(索引[任務][站])`；一輪都沒有的站回 `null`
  - `src/web/line/StationPanel.tsx` 只做到能編譯、行為不變（真的畫法在 T4）
  - 不新增路由、按鈕、安全標頭，不改 `Content-Security-Policy`
  - 可觀察完成狀態：`derive.test.ts` 通過：沒有紀錄的站 `trace` 是 `null`、有紀錄的站有值；`CONSOLE_SOURCE=seed` 時測試在 `.factory/traces/` 放一個會被認出來的檔案，結果裡看不到它
  - 可觀察完成狀態：測試對同一個目錄先讀一次、改檔案、再讀一次，第二次的結果反映改動（沒有跨請求快取）
  - 可觀察完成狀態：`npm test`、`npm run build`、`npm run check:secrets` 通過；回應的 `Content-Security-Policy` 測試仍是 `default-src 'self'`；路由清單與改動前相同
  - _偏離原計畫：`LineContext` 的函式叫 `traces`，每次呼叫回一份 `TraceIndex`；`deriveLine` 的輸入多一個 `traces` 欄位（已讀好的索引），不是函式。`RoundStat`、`TraceSummaryRead`、`StationTraceRead` 刪掉，`summarize` 直接回 `model.ts` 的 `StationTrace`；`RoundRead` 改成 `TraceRound` 去掉兩個偏高欄位。T1 留的 `getTrace`、`NO_TRACE` 與它的測試一併刪除。既有五個測試檔手組的 `LineContext` 補上 `traces`_
  - _Requirements: R1 第 1 條、R2 第 7 條、R5 第 1、4、5、6、7 條_
  - _Boundary: T3 接進產品產線推導_

- [x] 4. 動作紀錄卡
- [x] 4.1 `TraceCard` 畫總計、逐輪、規則與標示
  - 新增 `src/web/line/TraceCard.tsx`，在 `StationPanel.tsx` 的動作紀錄那張卡用它；版面依 `ui/traces-hybrid.html`
  - 標題兩行：主標題「動作紀錄」，副標題「共 N 輪」
  - `repeated_failure` 為真才在最上方出現框：圖示、「失敗多次」、失敗輪數
  - 總計：輪數、失敗輪數、token（千分位）、費用（美元兩位小數，小於 0.01 顯示「小於 $0.01」）、被擋、模型；有缺的輪在旁標「不含缺的 N 輪」；`null` 顯示「沒有」，不顯示 0
  - 規則說明讀 `trace-rules.ts`
  - 逐輪每一輪一列：開始時間（`formatTime`，絕對時間）、結果、對話輪數、模型、token、費用、被擋；`tokens_high`、`cost_high` 在該欄旁標「偏高」；被擋大於 0 的那一列標「被擋 N 次」
  - 結果、失敗多次、偏高、被擋都是圖示加文字加顏色，只用 Mantine 主題色，不寫死色碼
  - 沒有任何一輪（`trace` 是 `null`）：卡裡寫「沒有動作紀錄」，不畫總計與規則說明
  - 可觀察完成狀態：元件測試涵蓋並通過：`null` 時只有「沒有動作紀錄」，沒有總計與規則說明；缺欄位顯示「沒有」而不是 0；失敗多次的框含圖示、「失敗多次」與失敗輪數；偏高的欄位旁有圖示與「偏高」；被擋的列有「被擋 N 次」；結果三種各有不同的圖示與不同的文字；規則說明文字裡的數字等於 `trace-rules.ts` 的常數；時間顯示為 UTC 絕對時間且畫面上沒有「分鐘前」
  - 可觀察完成狀態：測試自己組資料，不讀 `seed/`
  - 要有人補：亮與暗兩種色彩模式下圖示加文字看得出來，這要真瀏覽器，列為驗證站證據項目，不是這一塊的完成狀態
  - _偏離原計畫：圖示用 Unicode 字元（✔ ✖ ？ ▲ ⛔），包在 `aria-hidden` 的 `data-icon` 裡，沒有新增圖示套件，因為 `package.json` 不動。原型 `traces-hybrid.html` 也是這樣畫_
  - _Requirements: R2 第 1、3、4、5、6、7、8、9、10 條、R3 第 1 到 6 條、R6 第 1 到 5 條_
  - _Boundary: T4 動作紀錄卡_
- [x] 4.2 工具呼叫清單
  - 每一輪預設收起；用 Mantine 的 `Collapse` 加可聚焦的 `UnstyledButton`，`aria-expanded` 帶狀態，Enter 與空白鍵都能開關
  - 每一列：工具名稱、輸入、開始時間、結果；依開始時間由舊到新，開始時間是 `null` 的排最後；被擋的列用圖示加「被擋」
  - 輸入放在 `<code>` 或 `<pre>` 裡當文字節點；`input_truncated` 為真就在後面加「…已截斷」
  - 一輪沒有工具呼叫：展開處寫「這一輪沒有工具呼叫」
  - 展開與收起只改元件自己的狀態，不呼叫任何 API，不送 GitHub 事件
  - 可觀察完成狀態：元件測試涵蓋並通過：載入時清單不可見且 `aria-expanded` 為 false；點一下或按 Enter 或空白鍵後展開且 `aria-expanded` 為 true，再按一次收起；輸入 `<b>x</b>` 在畫面上是字面文字，找不到 `<b>` 元素；截斷的輸入後面有「已截斷」；被擋的工具呼叫有圖示與「被擋」；零個工具呼叫時展開處是「這一輪沒有工具呼叫」；開始時間是 `null` 的排在最後
  - 可觀察完成狀態：測試在展開與收起前後攔 `fetch`，次數為 0；原始碼沒有 `dangerouslySetInnerHTML`
  - 要有人補：真瀏覽器裡用鍵盤實際操作展開與收起，列為驗證站證據項目
  - _偏離原計畫：「Enter 與空白鍵都能開關」的單元測試只斷言它是可聚焦的原生 `<button type="button">`，再用 click 測開關。jsdom 不會把按鍵變成 click，加自己的 keydown 處理會在真瀏覽器裡開關兩次。實際按鍵由驗證站在真瀏覽器操作_
  - _Requirements: R4 第 1 到 10 條_
  - _Boundary: T4 動作紀錄卡_

- [x] 5. 初始資料與預覽
- [x] 5.1 `seed/traces/` 合成 span 與 `seed:verify` 檢查
  - 新增 `seed/traces/*.json`，格式與 `.factory/trace.py` 寫的 OTLP JSON 相同；全部手寫合成，不從 `.factory/traces/` 複製；時間寫死
  - 十種情況各至少一筆，掛在 `seed/issues.json` 的任務下（既有或新增）：一站零輪、一站一輪、一站至少 12 輪、失敗至少 2 輪的一站、token 偏高的一輪（站內至少 3 輪）、費用偏高的一輪、被擋過的一輪（輪與工具呼叫都有）、缺 token 與費用與模型的一輪、輸入超過 300 字元並含一行像 HTML 的字的工具呼叫、一輪沒有工具呼叫
  - 另外各一個：不屬於八站的 skill 的 span、壞掉的檔案、屬於別筆任務的 span
  - 改 `scripts/seed-verify.mjs`：檢查 `seed/traces/` 存在、十種情況各至少一筆、沒有檔案含 `/home/` 或 `.factory/traces`
  - 不新增逐像素比對的容許清單項目，因為時間寫死
  - 可觀察完成狀態：`npm run seed:verify` 通過；把任一種情況的檔案移走再跑，它失敗並指出缺的是哪一種；在任一檔案加一行 `/home/` 再跑，它失敗
  - 可觀察完成狀態：`CONSOLE_SOURCE=seed` 起 server 後，讀那幾筆任務，零輪的站 `trace` 是 `null`、失敗多次的站 `repeated_failure` 為真、偏高的輪 `tokens_high` 或 `cost_high` 為真、被丟掉的 span 與壞檔不出現在任何一站（這一條由測試檢查，不需要瀏覽器）
  - 可觀察完成狀態：`npm test`、`npm run build`、`npm run check:secrets` 通過
  - 要有人補：預覽裡錄下動作紀錄卡（失敗多次的任務、點開一輪、暗色模式）是驗證站的證據，不是這一塊的完成狀態
  - _Requirements: R5 第 2、3、7、8 條_
  - _Boundary: T5 初始資料與預覽_
