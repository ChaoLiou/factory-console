# 實作任務 — get-origin-guard

- [x] 1. A. Origin 檢查涵蓋所有方法
- [x] 1.1 改 `guard`，讓不是 POST 的請求也檢查 Origin
  - 在 `src/server/guard.ts` 把 Origin 檢查移到 POST 判斷之外，用同一個 `origins`，不另立集合。
  - 非 POST：有帶 Origin 而且不在 `origins` 就回 403，內文與 POST 的 Origin 拒絕相同。沒帶就放行。
  - 判斷「有帶」用 header 是否存在，不用真值判斷。空字串與 `null` 都算有帶，不在集合就 403。
  - POST 專屬的只剩「沒帶 Origin 回 403」與 Content-Type 檢查。Host 檢查、順序都不動。
  - 可觀察完成狀態：用 `Origin: http://evil.example` 打 `GET /api/poll` 回 403；不帶 Origin 打同一條回 200；帶 `http://127.0.0.1:<埠>` 或 `http://localhost:<埠>` 回 200；空字串與 `null` 的 Origin 回 403。既有的 POST 與 Host 測試不改、照過。
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 2.3, 2.4_
  - _Boundary: A. Origin 檢查涵蓋所有方法_
- [x] 1.2 在 `src/server/app.test.ts` 加測試
  - 沿用 `get`、`post` 輔助函式，依 design 第 9 節那張表，一個情境一個測試。
  - 可觀察完成狀態：測試檔裡有 GET 帶 evil Origin 回 403、GET 帶兩種本機 Origin 回 200、GET 沒帶 Origin 回 200、GET 空字串與 `null` 的 Origin 回 403、OPTIONS 帶 evil Origin 回 403。GET Origin 被拒的 403 帶 CSP、nosniff、no-referrer，而且沒有 `Access-Control-Allow-*`。把 1.1 的改動還原，這些新測試會失敗。
  - _Requirements: 1.1, 1.2, 1.3, 1.5_
  - _Boundary: A. Origin 檢查涵蓋所有方法_
  - _偏離原計畫：測試用 `GET /api/health`，不用 `/api/poll`。`app.test.ts` 的 `make()` 沒接輪詢讀取器，`/api/poll` 在那裡不回 200。Origin 檢查在路由之前，對兩條一樣。OPTIONS 測試打 `/api/tasks`，沒有 Origin 檢查時回 404，加了之後回 403，仍然會紅。_
- 驗證：沒有可操作的畫面。驗證站不錄影，證據指向測試。
