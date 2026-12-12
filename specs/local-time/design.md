# 設計文件 — local-time

## 1. Overview

把畫面上的時間從 UTC 改成瀏覽器本地時區。改四個函式：`formatTime`、`formatClock`、`versionLabel`、`dayOf`。形狀不變，只拿掉「UTC」字樣。其他呼叫端不用動，它們已經走這四個函式。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 四個函式改用本地時區 | 改時間的呈現形狀 |
| 拿掉「UTC」字樣與註解 | 動額度重置、用量頁、鈴鐺 |
| 測試固定時區並涵蓋跨日 | 改預覽、合約、驗證站的時區設定 |
| | 改 server 端存的時間 |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| 本地時間格式化 | 四個函式、它們的註解、所有測試。一塊就夠：函式與測試必須一起改，拆開任一邊 CI 都會紅 |

## 4. Architecture

純函式。用 `Date` 的本地時區方法（`getFullYear`、`getMonth`、`getDate`、`getHours`、`getMinutes`）組字串，補零成固定寬度。不用 `Intl`，不用 `toLocale*`，所以輸出不隨語系變。

時區由執行環境決定：瀏覽器用使用者的時區，測試用 `TZ` 環境變數。

## 5. File Structure Plan

| 檔案 | 改什麼 |
|---|---|
| `src/web/time.ts` | `formatTime`、`formatClock` 改本地；註解改寫 |
| `src/web/version/versionLabel.ts` | `versionLabel` 改本地；註解改寫 |
| `src/web/history/ThreadTable.tsx` | `dayOf` 改本地日期；註解改寫 |
| `vitest.config.ts` | 全域固定 `TZ`，讓沒有特別設時區的測試在任何機器上結果一樣 |
| `src/web/time.test.ts`（沒有就新增） | 跨日例子，涵蓋 `formatTime`、`formatClock` |
| `src/web/version/version.test.tsx` | 改期待值，加跨日例子 |
| `src/web/history/history.test.tsx` | 加 `dayOf` 跨日例子 |
| `src/web/Home.test.tsx`、`src/web/detail/container.test.tsx`、`src/web/line/TraceCard.test.tsx`、`src/web/poll/UpdatedAt.test.tsx`、`src/web/poll/App.poll.test.tsx`、`src/web/related/RelatedColumn.test.tsx`、`src/web/poll/clock.test.ts` | 期待值拿掉「UTC」 |

`src/server/` 底下測試裡的 UTC 是 server 端的時間，不動。

## 6. Components & Interfaces

### 本地時間格式化 — Full Block

簽章都不變：輸入 ISO 字串，輸出字串。

| 函式 | 輸出 | 欄位來源 |
|---|---|---|
| `formatTime(iso)` | `YYYY-MM-DD HH:mm` | 既有的 `Date` 本地欄位 |
| `formatClock(iso)` | `HH:mm` | 同上 |
| `versionLabel(iso)` | `MM-DD HH:mm` | 同上 |
| `dayOf(closedAt)` | `YYYY-MM-DD`；`null` 回「—」 | 同上 |

邊界條件：

- 讀不懂的字串，前三個原樣回傳，與現在相同。
- `dayOf` 現在不檢查讀不讀得懂（直接切字串）。改本地後讀不懂時原樣回傳，不丟例外也不顯示 `NaN`。
- 年份固定四位，月、日、時、分固定兩位。
- 夏令時間切換那一小時照 `Date` 的結果，不另外處理。

畫面欄位：沒有新欄位。每個呼叫端拿的還是同一個 ISO 字串，不用新增型別或介面。

## 7. Data Models

沒有。存的時間仍是 UTC ISO，只改顯示。

## 8. System Flows

畫面渲染時對每個時間呼叫一次函式。四個函式沒有輪詢、計時器，也不讀檔、不打請求，成本是一次 `Date` 建構加字串組合。多久被叫一次：跟著畫面渲染，與改之前相同。一次做多少事：常數。沒有新增被反覆叫的東西，不用請求預算測試。

## 9. Testing Strategy

| 層 | 做法 |
|---|---|
| 全域 | `vitest.config.ts` 把 `TZ` 固定成 `UTC`。原有測試的期待值只差「UTC」字樣，機器時區不影響 |
| 跨日 | 單元測試在測試檔裡把 `process.env.TZ` 設成一個與 UTC 差整數小時又跨日的時區（例如 `Asia/Taipei`），用 UTC 23:30 這種輸入，驗證四個函式各自的日期與時間都是本地的，測完還原 |
| 字樣 | 全部測試不再期待「UTC」；另有一條斷言四個函式輸出都不含 `UTC` |
| 讀不懂 | 三個函式各一條原樣回傳；`dayOf(null)` 回「—」 |

證據一致性：不改預覽與合約。驗證站瀏覽器時區是容器預設，每次相同（requirements 第 3 題）。

## 10. Integration & Migration Notes

一次合併。不需要資料遷移。上線後使用者的瀏覽器時區不是 UTC 的，畫面上的時間會跟著變，這是這一筆要的結果。

## 11. Open Questions / Risks

| 風險 | 說明 |
|---|---|
| 驗證站時區若日後改變 | 證據的時間會跟著變。照 requirements 第 3 題，由廠主另開任務 |
| 測試內固定 `TZ` | Node 在執行中改 `process.env.TZ` 會生效，但同一個 worker 內其他測試檔看到的是還原後的值；測完一定要還原 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1、1.2、1.3 | 本地時間格式化：`formatTime`、`formatClock`、`versionLabel` |
| 1.4、1.5 | 本地時間格式化：`dayOf` |
| 1.6 | 本地時間格式化：邊界條件 |
| 2.1 | 本地時間格式化：拿掉字樣；測試的字樣斷言 |
| 2.2 | 本地時間格式化：呼叫端不用動，已走同一組函式 |
| 3.1 | 本地時間格式化：`vitest.config.ts` 與測試內固定 `TZ` |
| 3.2 | 本地時間格式化：跨日測試 |
| 3.3 | 本地時間格式化：測試期待值更新 |
