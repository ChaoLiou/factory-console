# 實作任務 — station-task-order

- [x] 1. 框內排序
- [x] 1.1 新增 orderInBox 並讓產線圖與換框比對改用它
  - 在 `src/web/map/PipelineMap.tsx` 新增 `orderInBox(list, kinds)`：四組（進行中、等廠主決定、待派工含未知與還沒讀、在等），組內先 `compareSeverity` 再 `compareSince`
  - `PipelineMap` 與 `src/web/map/moves.ts` 的 `visibleNumbers` 都改呼叫 `orderInBox`，移除 `orderQueued`
  - 不改 `sortInBox`、`compareSince`、`waitingTasks`，不碰待決定清單、決定頁、手機首頁
  - 可觀察完成狀態：測試裡，同一框有等級高的待派工與等級低的進行中時，`orderInBox` 的結果進行中在前；四組依序為進行中、等廠主、待派工、在等；組內等級高的在前；缺某一組時沒有空位；輸入陣列沒被改動
  - 可觀察完成狀態：測試裡，`BoxCards` 畫出的卡加上「＋N 筆」收起的卡，順序等於 `orderInBox` 的結果，且 `visibleNumbers` 取的是同一個順序
  - 可觀察完成狀態：`sortInBox` 既有測試、`queue.test.ts`、`MobileHome.test.tsx` 不改動就通過；程式裡沒有新增 fetch 或會改動狀態的動作
  - 驗證站證據：預覽的產線圖，同一框裡進行中排在待派工前、在等排在最後。預覽沒有這種初始資料時，證據指向測試
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.2, 2.3, 2.4_
  - _Boundary: 框內排序_
