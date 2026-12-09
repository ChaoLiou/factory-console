# 實作任務 — status-fix

四塊。第 1 塊（初始資料）先，其他塊的預覽要有東西可以錄。第 2、3 塊各自合併之後 CI 都是綠的。第 4 塊最後。

- [x] 1. 初始資料
- [x] 1.1 預覽的初始資料加兩筆任務
  - _偏離原計畫：#111 已經同時帶 `fac-ready` 與 `fac-in-pr`，「有一筆」的檢查擋不住拿掉新那筆，所以改成要求至少兩筆。另外 `seed/poll/clear.json` 補了 #259，`src/server/routes.tasks.test.ts` 寫死的兩份編號清單補了 259、260（廠主在任務留言確認過）。_
  - 一筆開著、只帶 `fac-needs-decision`，`dispatch-state.json` 記的是 `fac-needs-decision`，`dispatch-outcome.json` 的簽名是別的標籤
  - 一筆開著、同時帶 `fac-ready` 與 `fac-in-pr`，不帶 `fac-needs-info`、`fac-needs-decision`、`fac-evidence`、`fac-wont-do`
  - 改 `scripts/seed-verify.mjs` 的檢查，要求這兩筆存在；`scripts/seed-verify.test.mjs` 跟著改
  - 可觀察完成狀態：`npm run seed:verify` 通過；刻意拿掉其中一筆它會紅並說出缺的是哪一筆
  - 驗證：沒有可操作的畫面（這一塊只加資料，畫面變化在第 2 塊以後錄）
  - _Requirements: 1.1, 1.2, 2.1, 2.6_
  - _Boundary: 初始資料_

- [x] 2. 判狀態
- [x] 2.1 `derivePlace` 改判法
  - _偏離原計畫：廠主在任務 #502 追加（2026-12-09）：進行中改成「在 `dispatch-running.json` 裡」，取代 skill 條件。`PlaceInput` 的 `dispatch`、`outcome` 換成 `running`，`LineContext` 加 `runningTasks`，`main.ts` 接 `readRuns`。因此「沒有 log 的進行中」不再存在：`seed-runs.test.ts`、`cells.seed.test.ts`、`seed-verify.mjs` 的那一種拿掉；`scenarios.test.ts` 的 #163 與 clear 的期望照新判法改；加「進行中 ≤ parallel + 1」的測試。_
  - 照 design 6.1 的順序：異常框先判待決定；進行中只看在不在 `dispatch-running.json`
  - `scripts/seed-verify.mjs` 的 `placeAll` 照新判法改，並更新「異常框的任務不算排隊」那句註解；`seed-verify.test.mjs` 跟著改
  - `place` 測試新增案例：`fac-needs-info`、`fac-needs-decision`、`fac-wont-do`、`fac-evidence` 各一案、紀錄對得上也不是進行中；`fac-review-flagged` 紀錄對得上是進行中；有 skill 的單一標籤紀錄對得上、結果簽名不同是進行中；異常三種原因各一案是待決定；異常加紀錄對得上是待決定；異常加要廠主做的標籤是待決定
  - 狀態列測試：異常框的任務算進待決定筆數，不算進進行中與待派工筆數，待決定區與筆數是同一批
  - 排序測試：沒有等待時間的異常任務排在同級有等待時間的之後
  - 決定頁測試：異常任務在 `decisionQueue` 裡，上一筆、下一筆走得到
  - 可觀察完成狀態：上面每一案都有測試且通過；把 `derivePlace` 的 skill 條件拿掉，不派工標籤那幾案會紅；把異常先判拿掉，異常案會紅
  - 驗證站證據：預覽首頁錄一段，看得到停在 `fac-needs-decision` 的那筆在待決定、不在進行中；異常的那筆在待決定區、狀態列待決定筆數含它
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 3.6, 3.7_
  - _Boundary: 判狀態_

- [x] 3. 異常的在等什麼
- [x] 3.1 `anomalyWaitingItems` 與 `toTask`
  - _偏離原計畫：`src/server/routes.tasks.test.ts` 寫死的待決定編號清單補了 111、258、260（異常任務現在有 `line.waiting`）。`anomalyWaitingItems` 的 `unknownLabels` 參數照設計留著，但「例外」是保底，所以函式沒有用到它。_
  - `waiting.ts` 新增 `anomalyWaitingItems`，照 design 6.2
  - `read.ts` 的 `toTask`：所在框是異常、`line.waiting` 是空的，才補；`line.waiting` 與 `line.waiting_items` 同長同序
  - 測試：三種原因各一條；兩種原因兩條；有要廠主做的標籤不補（只算一次）
  - 網頁測試：手機首頁列出異常任務，寫出原因，寫「回電腦做」，沒有「決定」連結
  - 可觀察完成狀態：沒有要廠主做標籤的異常任務，`line.waiting` 的第一句以「異常：」開頭並寫出原因；手機首頁的待決定清單含它；有要廠主做標籤的異常任務，`line.waiting` 與補之前相同
  - 驗證站證據：預覽的手機首頁錄一段，看得到異常任務與原因與「回電腦做」；電腦版待決定區同一筆寫出同一句原因
  - _Requirements: 2.2, 2.3, 2.6, 3.4, 3.5_
  - _Boundary: 異常的在等什麼_

- [ ] 4. 名詞表
- [ ] 4.1 `CONTEXT.md`「這個產品」的區塊說明
  - 狀態：待決定含異常框的任務；進行中、待派工不含異常框；異常那一條說明它也算待決定
  - 待決定：異常框的任務也在這一區，「在等什麼」寫異常原因
  - 手機首頁：異常任務寫「回電腦做」
  - 只改與新判法不符的句子，不改別的區塊，不動共用的那一節
  - 可觀察完成狀態：`CONTEXT.md` 沒有任何一句說異常框的任務是待派工或進行中；上面三處各有一句提到異常框；共用那一節（`fac:shared` 區）的雜湊不變
  - 驗證：沒有可操作的畫面
  - _Requirements: 範圍：名詞表_
  - _Boundary: 名詞表_
