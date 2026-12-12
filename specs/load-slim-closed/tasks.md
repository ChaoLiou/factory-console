# 實作任務 — load-slim-closed

- [x] 1. 前端能吃精簡版
- [x] 1.1 型別與 `slimClosed` 帶 `summary`
  - `src/shared/model.ts` 的 `Line` 加選填的 `summary: { visited: number; back: number }`
  - `src/server/poll/slim.ts` 的 `slimClosed` 在拿掉 `stations`／`edges` 之前算 `visited` 與 `back`，公式見 design 6.1
  - 可觀察完成狀態：單元測試在同一份夾具上，`slimClosed` 的 `summary` 等於 `history/threads.ts` 舊算法對完整版算出的兩個數字；開著的任務回傳同一個物件、沒有 `summary`；已關而 `stations` 為空的任務得 `{ visited: 0, back: 0 }`
  - _Requirements: 2.1_
  - _Boundary: 前端能吃精簡版_
- [x] 1.2 `mergeSlim` 精簡對精簡
  - `src/web/poll/mergeSlim.ts`：舊版也是精簡的，照新版用並保留 `slim: true`
  - 可觀察完成狀態：測試涵蓋 design 6.2 那張表的四列；「精簡對精簡」那一列的輸出 `slim` 為 `true`、`line.stations` 為空陣列、`line.summary` 保留；`usePoll` 與 `useGateWatch` 在 `known` 是精簡版時重讀，輸出仍是精簡版
  - _Requirements: 2.4_
  - _Boundary: 前端能吃精簡版_
- [x] 1.3 歷史頁讀 `summary`
  - `src/web/history/threads.ts`：`stations` 與 `back` 在有 `summary` 時讀它，沒有照舊算
  - 可觀察完成狀態：同一份夾具，完整版與精簡版（有 `summary`）各跑一次，每一筆的「走過幾站」「退回幾次」相同；開著的任務與 `line` 是 `undefined` 的任務結果與現在相同
  - _Requirements: 2.1, 2.2_
  - _Boundary: 前端能吃精簡版_
- [x] 1.4 `useFullTask` 與兩個畫面
  - 新增 `src/web/detail/useFullTask.ts`，行為照 design 6.3
  - `src/web/detail/DetailPage.tsx`、`src/web/App.tsx` 的 `DecideRoute`、`src/web/decide/DecidePage.tsx` 用它；`loading` 畫「讀取中」，`failed` 畫原因原文與重試，兩者都不畫站與時間線
  - `src/web/poll/mergeSlim.test.tsx` 的讀取點清單補這幾個檔案的處理方式
  - 可觀察完成狀態：測試中，精簡任務打開時發出一次 `GET /api/tasks/:n`、期間畫面有「讀取中」且沒有站與時間線；讀失敗時畫面有回應原文與重試按鈕，按了再發一次；成功後畫面的站、時間線、動作紀錄與完整版相同；poll 兩輪之後同一筆仍只發過一次；開著的任務與完整版任務發 0 次；讀取點清單測試是綠的
  - 驗證：沒有可操作的畫面（`/api/load` 還送完整版，預覽打不到精簡版任務）。證據指向測試
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 2.3_
  - _Boundary: 前端能吃精簡版_

- [x] 2. `/api/load` 送精簡版
- [x] 2.1 `ready` 與 `tasks` 事件套 `slimClosed`
  - `src/server/routes/load.ts`：兩個事件的 `tasks` 都過 `slimClosed`（`filterBoard` 之後）
  - 可觀察完成狀態：route 測試中，`ready` 與後來的 `tasks` 事件裡，已關的任務有 `slim: true`、`line.stations` 與 `line.edges` 是空陣列，`number`、`title`、`state`、`status_labels`、`kind_labels`、`severity`、`place`、`pulls`、`closed_at`、`line.waiting`、`waiting_items`、`anomaly`、`anomaly_reasons`、`current`、`unknown_labels`、`previous_state` 與精簡前逐欄相同；開著的任務與精簡前深度相等
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_
  - _Boundary: `/api/load` 送精簡版_
  - 依賴：1 的 `summary` 欄位與前端讀單筆，`--blocked-by` 第 1 塊
- [x] 2.2 大小上限測試
  - 新增 `src/server/routes/load-size.test.ts`：496 筆任務、10 筆開著，已關的帶大的 `trace.rounds[].tools`；量 `ready` 事件位元組，上限寫死 2 MB
  - 可觀察完成狀態：`npm test` 在夾具上綠；把 2.1 的 `slimClosed` 暫時拿掉，這支測試紅，且訊息有實際位元組數與上限；它在 `.factory/checks.json` 的 `commands.test`（`npm test`）範圍內
  - _Requirements: 1.6, 1.7, 1.8_
  - _Boundary: `/api/load` 送精簡版_
- 驗證站證據：預覽打開已關的任務頁，錄到「讀取中」之後動作紀錄出現；歷史頁的「走過幾站」「退回幾次」與精簡前相同
- 給其他任務：處理時間在 2 合併後於生產實例量一次，數字寫進 PR 內文（requirements 範圍不包含的那一條）

## 跟別的規格重疊

| 規格 | 加的是同一個東西嗎 | 怎麼辦 |
|---|---|---|
| #1018 showcase-snapshot | 不是，只是改同一個檔案 `src/web/App.tsx` | 不用等 |
