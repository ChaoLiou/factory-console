# 實作任務 — trace-duration

來源任務：#103。需求與設計都已核准，這一份沒有動它們。

依賴順序：1 → 2。一個 Boundary 一筆子任務，各自走實作、審查、驗證、合併。每一塊合併之後 `npm test`、`npm run build`、`npm run check:secrets` 都是綠的，理由見 `design.md` 第 10 節。

- [x] 1. 初始資料
- [x] 1.1 補上時間各種情況的合成動作紀錄
  - 在 `seed/traces/` 新增合成檔，檔名 `t<任務編號>-<情況>.json`，任務編號用 `seed/` 沒用過的
  - 涵蓋五種情況：時間偏高但 token 不高（一站 3 輪以上）、token 與時間都偏高（同一站同一輪）、缺時間（根 span 沒有 `endTimeUnixNano`）、不到一秒（結束與開始相差不到 1000 毫秒）、只有兩輪不判斷（兩輪時間相差數倍）
  - 全部合成，不含 `/home/` 或 `.factory/traces`
  - 不動 `t102-high-tokens-and-cost.json`
  - 可觀察完成狀態：`seed/traces/` 底下有新檔，而且逐一對得到上面五種情況；新檔的任務編號與既有的檔案都不重複；`npm test` 照樣通過，`seed-traces.test.ts` 對任務 101、102 等既有編號的期望沒有被改
  - _偏離原計畫：`seed/` 的 `issues.json` 已用掉 101 到 124，`design.md` 舉例的 `t108` 是既有任務，所以新檔檔名用 125 到 129（`t125`…`t129`）。第 1 輪退回後，檔內的 `fac.task` 改掛到已走過實作站的既有任務：`t125`→#108、`t126`→#109、`t127`→#110、`t128`→#113、`t129`→#115。檔名的數字不是任務編號，檢查只讀檔內的 `fac.task`。_
  - _Requirements: 3.1, 3.2_
  - _Boundary: 初始資料_
- [x] 1.2 `seed:verify` 檢查時間的涵蓋
  - `scripts/seed-verify.mjs` 的群組紀錄多算 `duration_ms`，用 `BigInt` 算結束減開始，缺或結束早於開始是 `null`
  - 多加五條 `need`，各對應 1.1 的一種情況，訊息照現有格式「動作紀錄沒有「…」」
  - **不動**「費用偏高的一輪」那一條，那一條留給第 2 塊拿掉
  - `scripts/seed-verify.test.mjs` 補：每一條新檢查，在對應的檔案被拿掉時會失敗並說出訊息
  - 可觀察完成狀態：`npm run seed:verify` 通過；`seed-verify.test.mjs` 對五條新檢查各有一個「拿掉那種資料就失敗」的測試，而且費用偏高那一條的測試原封不動
  - _偏離原計畫：新檔 `t126`（token 與時間都偏高）也讓「token 偏高的一輪」成立，所以 `seed-verify.test.mjs` 裡「token 偏高的一輪」那一個測試要多移走 `t126` 才會失敗。改的是它的檔案清單，不是它的期望。費用偏高那一條的測試沒動。_
  - _Requirements: 3.1, 3.2, 3.5_
  - _Boundary: 初始資料_

- [ ] 2. 時間與偏高
- [ ] 2.1 型別與讀：每一輪的時間
  - `src/shared/model.ts`：`TraceRound` 加 `duration_ms: number | null`、`duration_high: boolean`，移除 `cost_high`；`TraceSummary` 加 `duration_ms: number | null`、`duration_missing: number`
  - `src/server/local/traces.ts`：`roundOf` 用 `BigInt` 算根 span 結束減開始，換成毫秒向下取整；缺結束、不是數字、結束早於開始是 `null`；結束等於開始是 `0`；不丟錯。缺開始時間的根 span 沿用現行行為，整輪略過
  - `RoundRead` 的 `Omit` 跟著改
  - 可觀察完成狀態：`traces.test.ts` 有測試涵蓋正常、缺結束、結束早於開始、結束等於開始（得 `0` 不是 `null`）、字串與數字兩種奈秒、19 位數奈秒不失精度，全部通過；`src/shared/model.ts` 裡找不到 `cost_high`
  - _Requirements: 1.2, 1.5_
  - _Boundary: 時間與偏高_
- [ ] 2.2 算：偏高改看 token 或時間
  - `src/server/local/trace-stats.ts`：`highFlags` 不改，對 `tokens` 與 `duration_ms` 各呼叫一次，**不對 `cost` 呼叫**；拿掉 `cost_high`
  - 總計的時間用現有的 `total()`，得到 `duration_ms` 與 `duration_missing`
  - `repeated_failure` 不動
  - 可觀察完成狀態：`trace-stats.test.ts` 有測試涵蓋：時間偏高 token 不高（只有 `duration_high`）、兩者都高、兩輪不判斷、缺值不進中位數也不標、中位數 0 只標大於 0 的、費用是中位數數倍但沒有任何偏高標示、總計加總、一站全缺時間時總計是 `null` 且 `duration_missing` 等於輪數、`repeated_failure` 的既有測試原封不動；一次只拿同一站同一任務的輪比，有一個測試證明別的任務的輪不影響結果
  - _Requirements: 1.3, 1.6, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.10_
  - _Boundary: 時間與偏高_
- [ ] 2.3 規則說明
  - `src/shared/trace-rules.ts`：`HIGH_FACTOR` 的註解與 `highRule()` 的句子改成「token 或時間達同一站所有輪中位數的 M 倍（含）以上」，N 與 M 從常數組出來，常數名稱與數值不變
  - 可觀察完成狀態：測試證明 `highRule()` 的句子含「時間」、不含「費用」，傳入別的常數時句子裡的數字跟著變；檔案裡沒有手寫的 `2`、`3` 當門檻
  - _Requirements: 2.8, 2.9_
  - _Boundary: 時間與偏高_
- [ ] 2.4 卡：畫時間與偏高
  - `src/web/line/TraceCard.tsx`：總計從 5 格變 6 格，時間放在 token 旁邊；每一輪的列在 token 與費用之間放「跑了 X」，帶 `data-col="duration"`；時間旁用 `TraceRound.duration_high` 標「偏高」，token 旁用 `tokens_high`，費用旁不再標
  - 時間格式純函式放在 `formatTokens` 旁：`null` 顯示「沒有」、不到 1000 毫秒「不到 1 秒」、不滿 1 分「Y 秒」、不滿 1 小時「X 分 Y 秒」、1 小時以上「X 時 Y 分」，秒向下取整
  - 總計的 `duration_missing > 0` 時用現有的 `Missing` 寫「不含缺的 N 輪」
  - 「偏高」沿用 `High`：圖示加文字，只用主題色
  - 可觀察完成狀態：`TraceCard.test.tsx` 有測試涵蓋五種時間格式（含 `null` 顯示「沒有」而不是 0）、偏高標在對的旁邊（只有時間偏高時 token 旁沒有）、費用旁沒有「偏高」、規則說明沒有「費用」、總計有「不含缺的 N 輪」、token 與費用的顯示與改動前一致
  - 真瀏覽器才看得到的部分（亮暗兩種模式下的樣子）不是這一筆的完成狀態，由驗證站錄：時間偏高但 token 不高的一輪、都偏高的一輪、缺時間的一輪
  - _Requirements: 1.1, 1.3, 1.4, 1.5, 1.6, 1.7, 2.1, 2.2, 2.7, 2.8, 3.4_
  - _Boundary: 時間與偏高_
- [ ] 2.5 舊的測試與 `seed:verify` 跟著改
  - `src/server/seed-traces.test.ts`：審查站那筆費用偏高的期望（現在斷言 `cost_high` 有 1 筆）改成「沒有任何偏高標示」；對 1.1 的新檔加時間的期望
  - `src/server/line/derive.test.ts`、`src/server/main.test.ts`：只在它們引用 `cost_high` 或相關型別時才改
  - `scripts/seed-verify.mjs` 與 `scripts/seed-verify.test.mjs`：拿掉「費用偏高的一輪」那一條與它的測試
  - 可觀察完成狀態：整個專案裡搜不到 `cost_high`；`npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 都通過；`t102-high-tokens-and-cost.json` 沒有被動，而且審查站那一輪（費用是中位數的數倍）在測試裡被明寫為「不標」
  - _Requirements: 2.3, 3.3, 3.5_
  - _Boundary: 時間與偏高_

## 不排給實作站的事

| 事 | 誰做 | 為什麼 |
|---|---|---|
| 亮暗兩種色彩模式下三種畫面的錄影與截圖 | 驗證站 | 要真瀏覽器才看得到，見 2.4 |
| `contract.json` 的 `allowance` 維持空的 | 不用做 | 時間由 span 算出，畫面只顯示固定值，不會變，見 `design.md` 第 12 節 |
| 監控站同一組偏高門檻 | 外迴圈 | 在共用層，另外回報腳手架，見 `requirements.md` 範圍不包含 |
