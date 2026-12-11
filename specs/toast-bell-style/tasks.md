# 實作任務 — toast-bell-style

來源任務：#878。兩塊，每一塊是一筆子任務。順序：A，然後 B。

| 塊 | 等誰 | 驗證 |
|---|---|---|
| A 提示的資料 | 無 | 沒有可操作的畫面，證據指向測試 |
| B 提示的畫面 | A | 有畫面 |

**實作站做不到的事：** 沒有。所有項目都是文字檔，不產生圖片。要真瀏覽器才看得到的完成狀態寫在「驗證站證據」，不用核取方塊。

**改工廠零件：** 沒有。B 改 `.factory/contract.json` 的 `preview.scenarios`（必要時 `allowance`），那是產品的合約宣告，不是工廠零件；B 的任務內文照實寫明這件事。

**給其他任務：** 沒有。

**依賴的東西哪一塊新增：** A 新增 `matchToast`、`ToastBatch`、`toast` 欄位、`BellFeed.latest`；B 用它們，所以 B 等 A。`openBell.ts` 與 `BellRow` 的 `fresh` 是 B 自己新增的，沒有別塊用到。

- [x] 1. A 提示的資料
- [x] 1.1 `matchToast` 與 `ToastBatch`
  - 新增 `src/web/notify/matchToast.ts`：`ToastBatch`（`gates`、`problems`）與 `matchToast`，規則照 `design.md` 6.1 的表
  - 新增 `src/web/notify/matchToast.test.ts`
  - 可觀察完成狀態：測試顯示：待補充配 `info`、其他關卡配 `decision`、出問題配 `problem`；`handled` 不是 `null` 的不配；同一個編號有兩個關卡時各配一個、一個候選只配一次；配不到的（自動通過、第一頁之外）不列；結果順序照 `items`；`batch` 空與 `items` 空都回 `[]`；輸入沒被改；新檔案原始碼沒有 `Date.now()` 與無參數 `new Date()`
  - _Requirements: 1.1, 1.2, 1.4_
  - _Boundary: A 提示的資料_
- [x] 1.2 `useGateWatch` 多回 `toast`
  - 改 `src/web/notify/useGateWatch.ts`：回傳多 `toast: ToastBatch | null`；出問題的已知集合與關卡的分開，key 是 `${number}:異常`，規則照 `design.md` 6.1；其餘欄位一個字不動
  - 改 `src/web/notify/useGateWatch.test.tsx`：加出問題的案例，既有案例不改
  - _偏離原計畫：既有案例「回傳只有 pendingCount、pendingByHandling、batch」逐一比對回傳的鍵，多了 `toast` 就會紅。只改那一條的鍵清單與案例名稱，其餘既有案例沒動。_
  - _偏離原計畫：`Bell.test.tsx` 的 `makeFeed` 補一行 `latest: vi.fn()`，否則 `BellFeed` 型別多了 `latest` 之後 `tsc --noEmit` 過不了。只有型別，行為沒變。_
  - 可觀察完成狀態：測試顯示：第一次讀到的異常不通知；之後新進異常有 `toast.problems`；離開異常再進再通知；關卡與異常同一輪出現時在同一個 `toast`；只有異常新到的那一輪，`pendingCount`、`pendingByHandling`、`batch`、桌面通知、分頁標題都與沒有它時相同；沒有新批時 `toast` 是 `null` 或沿用同一個物件
  - _Requirements: 1.1, 1.2, 5.1_
  - _Boundary: A 提示的資料_
- [x] 1.3 `BellFeed.latest`
  - 改 `src/web/notify/useBellFeed.ts`：`BellFeed` 加 `latest(signal?)`，一次 `GET /api/notifications?tab=all`，帶 `base`、`read` 與 `seed-notify`，不帶 `after`；改 `src/web/notify/Bell.tsx` 的 `IDLE_FEED` 補 `latest`（只為型別過關，`Bell` 的行為不變）
  - 改 `src/web/notify/useBellFeed.test.tsx`：加 `latest` 的案例
  - 可觀察完成狀態：測試顯示：呼叫一次恰好一個請求，是 `tab=all` 且沒有 `after`；不改 `tabs`、`unread`、已讀；非 2xx 與網路錯誤都 reject；`signal` 中斷時 reject 且不寫任何狀態；**請求預算**：假計時器走 N 個間隔而沒有呼叫 `latest`，`latest` 的請求 0 次；`fetch` 仍只出現在 `useBellFeed.ts`；`npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 通過，畫面沒有變
  - 驗證：沒有可操作的畫面，證據指向測試
  - _Requirements: 1.1, 1.2, 5.1, 5.3, 5.4_
  - _Boundary: A 提示的資料_

- [x] 2. B 提示的畫面
- [x] 2.1 重寫頁內提示、接線、樣式與合約宣告
  - _偏離原計畫：`seed-script` 只有 `/api/poll` 吃，`/api/notifications` 在 seed 模式讀不到輪詢腳本的變化，提示配不到那一批。廠主 2026-12-11 回「好」，選：讓 `/api/notifications` 在 seed 模式也吃 `seed-script` 與 `step`（`src/server/routes/notifications.ts`、`app.ts`），`useBellFeed.latest()` 把兩者帶上，新增 `seed/poll/single.json`、`seed/poll/problem.json`，`scripts/seed-verify.mjs` 加對應檢查。github 模式不讀這些參數。_
  - 新增 `src/web/notify/openBell.ts`（事件名與 `requestOpenBell()`）；改 `Bell.tsx` 聽它，收到等於按了鈴鐺，已經開著不動
  - 改 `BellRow.tsx` 加選用屬性 `fresh`（預設 `false`，為真時不加 `is-unread`、畫一個空的 `<i />`）
  - 改寫 `GateTip.tsx`：吃 `toast`、`feed`，新批一到取一次 `latest()` 並 `matchToast`，最多三筆 `BellRow`、標題列、叉、「還有 N 筆」、最下面一行，規則照 `design.md` 6.2
  - 改 `Shell.tsx`、`App.tsx` 把 `watch.toast` 與 `feed` 傳給 `GateTip`
  - 改 `styles.css` 的 `.gate-tip*`（亮暗兩組陰影），必要時改 `mobile/mobile.css`
  - 改 `.factory/contract.json` 的 `preview.scenarios`：先查 `seed-poll-script` 現在支援哪些值，一筆與出問題造不出就加列（`from: specs/toast-bell-style/`），要新增 script 值時同一塊改產生它的 seed 程式；任務內文寫明「改 `contract.json` 的 `preview.scenarios`」
  - 把 `GateTip.test.tsx`、`Shell.test.tsx`、`nav/TopBar.test.tsx`、`notify/App.gate.test.tsx`、`notify/subtask.test.tsx` 裡寫到舊的 `.gate-tip-row`、舊規則、「知道了」的案例，改成新行為或刪掉
  - 可觀察完成狀態：`GateTip.test.tsx` 顯示：一筆、超過三筆（三列加「還有 N 筆」，N 對）、還沒允許、已拒絕、已允許各一個；標題列「新通知」，兩筆以上才接筆數；叉關掉提示且不呼叫 `mark`；新批取代舊的，舊請求被中斷、舊回應不覆蓋新的；點一列呼叫 `mark` 且沒有 `preventDefault`；點「還有 N 筆」呼叫 `requestOpenBell` 且提示還在；`Bell` 收到訊號就打開、已開著不動；列沒有 `is-unread` 與紫點；取資料失敗與取資料中都不畫提示；按「允許桌面通知」只呼叫 `Notification.requestPermission()`；樣式裡 `.gate-tip*` 沒有 `animation`、`transition`、`@keyframes`，亮暗各有陰影，窄螢幕寬度上限是 `min(420px, calc(100vw - 24px))`，`z-index` 比鈴鐺下拉低；`localStorage` 仍只出現在 `readStore.ts`；新檔案原始碼沒有 `Date.now()` 與無參數 `new Date()`；`npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 通過
  - 驗證站證據：一筆，亮色與深色各錄一張
  - 驗證站證據：超過三筆，看得到三列與「還有 N 筆」，亮暗各一張；點「還有 N 筆」鈴鐺展開、提示還在
  - 驗證站證據：還沒允許桌面通知，最下面一行帶按鈕，亮暗各一張
  - 驗證站證據：出問題的一筆，到哪裡那一格是紅色
  - 驗證站證據：窄螢幕（手機寬度）一次，提示不超出螢幕
  - 驗證站證據：按叉提示收起，鈴鐺紅點還在
  - _Requirements: 1.1, 1.2, 1.3, 1.5, 1.6, 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 4.1, 4.2, 4.3, 4.4, 5.1, 5.2, 5.3, 5.4, 5.5, 6.1, 6.2_
  - _Boundary: B 提示的畫面_
