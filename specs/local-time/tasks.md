# 實作任務 — local-time

- [x] 1. 本地時間格式化
- [x] 1.1 四個函式改用本地時區
  - `formatTime`、`formatClock` 改成 `Date` 的本地欄位，不帶「UTC」
  - `versionLabel` 改成本地 `MM-DD HH:mm`
  - `dayOf` 改成本地日期，讀不懂的字串原樣回傳，`null` 回「—」
  - 改掉 `time.ts`、`versionLabel.ts`、`ThreadTable.tsx` 裡說用 UTC 的註解
  - 可觀察完成狀態：`TZ=Asia/Taipei` 時，輸入 `2026-12-11T23:30:00Z`，`formatTime` 回 `2026-12-12 07:30`、`formatClock` 回 `07:30`、`versionLabel` 回 `12-12 07:30`、`dayOf` 回 `2026-12-12`；輸入「abc」時前三個回「abc」；`src/web` 底下非測試的檔案不再含「UTC」字樣
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.2_
  - _Boundary: 本地時間格式化_
- [x] 1.2 測試固定時區並更新期待值
  - `vitest.config.ts` 把 `TZ` 固定成 `UTC`
  - 新增或補上跨日測試：測試檔內設 `process.env.TZ`，四個函式各一次，測完還原
  - `Home`、`container`、`TraceCard`、`UpdatedAt`、`App.poll`、`RelatedColumn`、`clock`、`version`、`history` 的測試期待值拿掉「UTC」
  - 加一條斷言：四個函式輸出不含 `UTC`
  - 可觀察完成狀態：`npm test` 在 `TZ=Asia/Taipei` 與 `TZ=America/Los_Angeles` 的機器上都綠；`src/web` 底下的測試不再有期待字串含「UTC」；跨日測試在 `process.env.TZ` 被還原後，同檔其他測試不受影響
  - _Requirements: 3.1, 3.2, 3.3_
  - _Boundary: 本地時間格式化_
- 驗證站證據：沒有可操作的新畫面，只有既有畫面的時間字樣改變。錄任務詳情時間軸與頂端「更新」，畫面上看不到「UTC」。
