# 實作任務 — bell-notifications

來源任務：#875。四塊，每一塊是一筆子任務。順序：A，然後 B 與 C 並行，最後 D。

| 塊 | 等誰 | 驗證 |
|---|---|---|
| A 通知的型別與判斷 | 無 | 沒有可操作的畫面，證據指向測試 |
| B 通知讀取路由 | A | 沒有可操作的畫面，證據指向測試；新增的路由用請求驗 |
| C 瀏覽器端資料層 | A | 沒有可操作的畫面，證據指向測試 |
| D 清單畫面 | B、C | 有畫面 |

**實作站做不到的事：** 沒有。所有項目都是文字檔。圖示用既有圖示庫，不產生圖片。需要真瀏覽器才看得到的完成狀態寫在「驗證站證據」，不用核取方塊。

**改工廠零件：** 沒有。D 改 `.factory/contract.json` 的 `preview.scenarios` 與 `allowance`，那是產品的合約宣告，不是工廠零件；任務內文照實寫明這件事。

**給其他任務：** 沒有。

- [x] 1. A 通知的型別與判斷
- [x] 1.1 共用型別與「未讀」判斷
  - 新增 `src/shared/notify.ts`：`NotifyKind`、`Where`、`NotificationItem`、`NotificationPage`、`ReadState`、`NOTIFY_PAGE_SIZE`（20）、`NOTIFY_WINDOW_DAYS`（30）、`READ_IDS_MAX`（200）、`idPattern`、`parseCursor`、`isUnread`
  - 新增 `src/shared/notify.test.ts`
  - 可觀察完成狀態：`isUnread` 的測試涵蓋「已處理不是未讀」「`at` 等於 `base` 不是未讀」「編號在已讀裡不是未讀」「其餘是未讀」四種；`parseCursor` 對不合格的字串回 `null`；`idPattern` 擋掉缺段與多餘字元的編號；三個常數的值寫在測試裡
  - _Requirements: 3.3, 4.4, 5.1_
  - _Boundary: A 通知的型別與判斷_
- [x] 1.2 把任務算成通知
  - 新增 `src/server/notify/derive.ts`：`deriveNotifications`，規則照 `design.md` 6.1 的表
  - 新增 `src/server/notify/derive.test.ts`
  - 狀態標籤對 `Box` 用 `labelStation(table, label)` 與 `table.nodeOf`（`src/server/line/table.ts`），不另抄派工表
  - 可觀察完成狀態：測試用建出來的任務，四類（等廠主決定、待補充、出問題、做完了）各產生一筆；換站不產生；自動通過的規格、審查、驗證關卡不產生，待裁決與待補充在設定為 `auto` 時仍產生；子任務做完不產生、獨立任務與主任務做完產生、關係 `"unknown"` 不產生；剛好 30 天算在內、多一秒不算；`from` 是事件之前一刻的框，沒有就是「入口」；關卡標籤被撕掉的那一筆有 `handled`，`handled.to` 是下一個框或 `closed`；任務離開異常之後沒有「出問題」那一筆；同一秒兩個關卡的 `id` 不同；輸入的陣列與任務沒被改；空任務回空陣列；結果 `at` 新的在前、同時間 `id` 大的在前
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.6_
  - _Boundary: A 通知的型別與判斷_

- [x] 2. B 通知讀取路由
- [x] 2.1 通知暫存與關係、設定的讀取
  - 新增 `src/server/notify/cache.ts`：`NotifyCache`（`feed`、`fresh`，超過 30 秒回 `null`，同時兩個過期請求共用一個進行中的讀取）
  - 新增 `src/server/notify/context.ts`：設定讀取（5 分鐘暫存，失敗當 `null`）與主任務讀取（只問需要的任務；關掉的存到重啟，開著的存 5 分鐘；失敗回 `"unknown"`），只用 `reader` 既有的方法與 `readSettings`、`readRelations`
  - 新增 `src/server/notify/cache.test.ts`
  - 可觀察完成狀態：測試顯示 `feed` 之後 `fresh` 有值、30 秒後回 `null`、失敗的輪詢不餵、兩個同時過期的請求只觸發一次讀取；`context` 的測試顯示關掉的任務的關係只讀一次、設定 5 分鐘內只讀一次、讀失敗時 `parentOf` 回 `"unknown"`，設定失敗時每個關卡都算要介入
  - _Requirements: 1.4, 1.6, 7.2_
  - _Boundary: B 通知讀取路由_
  - _偏離原計畫：規格寫主任務讀取用 `readRelations`。它收 `IssueRef[]`，`relate` 只認清單裡的編號，只傳「需要的任務」會讓不在清單裡的主任務被丟掉，子任務就判成獨立任務。改成對需要的任務直接呼叫 `reader.getRelations`，取 `parent`。仍然只用 `reader` 既有的方法，沒有新增出站連線。_
  - _偏離原計畫：`NotifyCache` 多一個 `load(now, read)`，同時兩個過期請求共用進行中的讀取放在這裡，路由只呼叫它。`feed`、`fresh` 照規格。_
- [x] 2.2 路由與 `/api/poll` 餵暫存
  - 新增 `src/server/routes/notifications.ts`：`GET /api/notifications`，參數與回應照 `design.md` 6.2；改 `src/server/routes/poll.ts` 成功時呼叫 `feed`（回應不變）；改 `src/server/app.ts` 建 `NotifyCache` 並傳給兩條路由
  - 新增 `src/server/routes/notifications.test.ts`
  - 可觀察完成狀態：`/api/poll` 的回應本文與改之前逐位元組相同（既有的 `poll-size` 與 `poll.route` 測試照過）；`tab` 不合法、`after` 不合格、`base` 讀不懂、`read` 超過 200 筆或有不合格的編號都回 400，查詢字串超過 8 KB 回 414；`tab=unread` 的每一頁都只有未讀；`tab=count` 的 `items` 是空陣列；在清單最上面多一筆通知之後，用舊游標讀的下一頁不重複也不遺漏；`total` 與 `unread` 算全部；讀取失敗回 502，文字開頭是「讀取失敗：」且不含路徑；路由檔沒有 `app.post`；**請求預算**：暫存新鮮時連打 20 次 `count`，假的 `reader` 被呼叫 0 次；暫存過期時連打 20 次只讀 1 次
  - _Requirements: 3.3, 3.5, 3.6, 5.1, 5.3, 5.7, 5.8, 7.3_
  - _Boundary: B 通知讀取路由_
- [x] 2.3 預覽情境與初始資料
  - 新增 `src/server/notify/seed-scenario.ts`：`seed-notify` 的 `empty`、`many`、`fail`、`fail-next`，只有 `source === "seed"` 才讀；路由呼叫它
  - 先用 `deriveNotifications` 對 `seed/` 算算看。四類（等廠主決定、待補充、出問題、做完了）缺哪一類，就在 `seed/` 補任務與標籤時間，時間落在 `seed/now.txt` 往前 30 天內；`seed:verify`（`scripts/` 底下它現在的檔案）多檢查四類通知各至少一筆
  - 可觀察完成狀態：測試顯示 `seed-notify=empty` 回空、`unread` 與 `total` 是 0；`many` 回的 `total` 大於 `NOTIFY_PAGE_SIZE` 的三倍，而且每次請求內容相同；`fail` 對每個 `tab` 回 502，`fail-next` 只有帶 `after` 的請求回 502；github 模式帶 `seed-notify` 也被忽略；不加參數時用 `seed/` 算出的清單四類各至少一筆；`npm run seed:verify` 通過
  - _Requirements: 8.1_
  - _Boundary: B 通知讀取路由_
  - _偏離原計畫：`seed/` 算出來缺「做完了」，補了 #522（獨立任務，三十天內關掉）與它的子任務 #523。#523 讓 #522 有子單，已完成頁既有的兩種初始資料檢查（沒有子單的主單、只有一筆的脈絡）才不會被 #522 頂替。_

- [x] 3. C 瀏覽器端資料層
- [x] 3.1 已讀的儲存
  - 新增 `src/web/notify/readStore.ts`：`readState`、`writeState`、`markRead`、`markAllRead`、`dropOldKeys`，key 是 `console-bell-read-v2`，規則照 `design.md` 6.3
  - 新增 `src/web/notify/readStore.test.ts`
  - 可觀察完成狀態：沒有值、壞 JSON、形狀不對、`getItem` 丟錯，四種情況都回 `base` 等於傳進來的 `now`、`ids` 是空；`setItem` 丟錯不丟出去；`markRead` 去重、超過 200 筆切掉最舊的、丟掉超過 30 天的編號；`markAllRead` 的 `base` 是傳進來的 server 時間且 `ids` 清空；`dropOldKeys` 對 `console-skipped-gates` 與 `console-bell-seen` 只呼叫 `removeItem`，沒有任何 `getItem`；整個 `localStorage` 只多一個 key，值裡沒有 `token` 之類的字；新檔案原始碼沒有 `Date.now()` 與無參數 `new Date()`
  - _Requirements: 4.1, 4.2, 4.3, 4.5, 4.6, 4.7, 4.8, 4.9, 7.1, 7.4_
  - _Boundary: C 瀏覽器端資料層_
- [x] 3.2 視窗與分組的純函式
  - 新增 `src/web/notify/pagesWindow.ts`：`ROW_H`、`HEAD_H`、`FOOT_H`、`pageOffsets`、`windowFor`、`anchorDelta`；新增 `src/web/notify/groupByDay.ts`：`dayKey`、`dayLabel`；各加測試
  - 可觀察完成狀態：`pageOffsets` 的頁高等於列數乘 `ROW_H` 加標題數乘 `HEAD_H`，跨頁時標題照上一頁最後一筆判；零頁回空陣列；任何捲動位置 `windowFor` 回的 `render` 長度不超過 3 而且含 `current`；`viewportH` 為 0 時 `current` 是 0；把任一頁換成空白，其他每一頁的 `top` 不變；`windowFor` 的「要讀下一頁」判斷在視窗下緣離最後一頁底端不到 5 列時成立、且 `next` 為 `null` 時不成立；`dayLabel` 對今天、昨天、更早各回「今天」「昨天」「M 月 D 日」，跨午夜的兩筆分在兩組；新檔案原始碼沒有 `Date.now()` 與無參數 `new Date()`
  - _偏離原計畫：`windowFor` 多收第四個參數 `next`，回傳多一個 `wantNext`，「要讀下一頁」的判斷放在這裡；`design.md` 6.3 的簽名只有三個參數。_
  - _Requirements: 3.2, 5.2, 5.4, 5.5, 5.6_
  - _Boundary: C 瀏覽器端資料層_
- [x] 3.3 分頁讀取的 hook
  - 新增 `src/web/notify/useBellFeed.ts` 與 `src/web/notify/useBellFeed.test.tsx`：`BellFeed` 與 `PageState`，規則照 `design.md` 6.3；`fetch` 只出現在這個檔案
  - 可觀察完成狀態：測試用假的 `fetch` 與假的計時器顯示：鈴鐺關著時走 N 個輪詢間隔，恰好送 N 次 `tab=count`，每次都帶 `base` 與 `read`；打開之後停送 `count`，只送當下分頁的第一頁；捲過 5 頁恰好 5 次頁請求；`next` 是 `null` 時 `loadNext` 不送；下一頁失敗時已讀進來的頁還在、`more` 是 `failed`，`retry` 只重送失敗的那一頁；第一頁失敗時 `phase` 是 `failed`；關掉時進行中的請求被中斷，舊回應不覆蓋新的；`mark` 讓 `unread` 先減一且最少 0；`markAll` 讓 `unread` 變 0 並用最近一次回應的 `now` 當 `base`；打開、切分頁、`loadNext` 都沒有寫儲存
  - _偏離原計畫：`BellFeed` 多了 `tab` 與 `setTab`（當下分頁要有地方放，切過去才送另一個分頁的第一頁）；`useBellFeed` 收 `{ info, search? }`，seed 模式把網址的 `seed-notify` 帶給 server。_
  - _Requirements: 3.1, 3.6, 4.1, 4.2, 4.3, 5.2, 5.8, 6.3, 6.4, 6.5_
  - _Boundary: C 瀏覽器端資料層_

- [x] 4. D 清單畫面
- [x] 4.1 清單畫面、接線與拿掉舊的
  - 重寫 `src/web/notify/Bell.tsx`，新增 `src/web/notify/BellRow.tsx`，欄位與規則照 `design.md` 6.4；`App` 呼叫一次 `useBellFeed`，經 `Shell` 傳給 `TopBar` 與 `MobileShell`；`src/web/icons/index.ts` 加「做完了」的圖示
  - 改 `src/web/styles.css` 的 `.bell-*`（亮暗兩套）與 `src/web/mobile/mobile.css` 的 `.m-header .bell-list`（占滿寬）；`--bell-row-h`、`--bell-head-h`、`--bell-foot-h` 的值與 `pagesWindow.ts` 的三個常數相同
  - 刪 `src/shared/skipped.ts`、`src/shared/skipped.test.ts`、`src/web/notify/skipStore.ts`、`src/web/notify/skipStore.test.ts`；`useGateWatch` 拿掉 `skipped`、`dismiss`、`record` 與時鐘；`GateTip` 拿掉 `onDismiss`；`Shell`、`App` 拿掉 `skipped`、`onDismiss` 的傳遞；其餘行為（`pendingCount`、`batch`、桌面通知、分頁標題）不動
  - 改 `.factory/contract.json`：`preview.scenarios` 換掉「鈴鐺：紀錄有幾筆」那一列，加 `design.md` 6.4 寫的三列；`allowance` 加 `.bell-foot-loading`
  - 把 `useGateWatch.test.tsx`、`GateTip.test.tsx`、`Shell.test.tsx`、`TopBar.test.tsx`、`mobile.test.tsx`、`subtask.test.tsx`、`contract.test.ts`、`scenarios.test.ts` 裡寫到跳過紀錄與舊鈴鐺的案例，改成新行為或刪掉
  - 可觀察完成狀態：`Bell.test.tsx` 顯示：沒有未讀時不畫紅點、有未讀時畫紅點且沒有數字；兩個空的分頁各寫對應的字；第一頁沒回來時畫骨架、不寫「沒有」；失敗時寫失敗與「重試」；一列有從哪裡、箭頭、到哪裡、編號連結、標題、多久以前，且 `title` 是完整本地時間；已處理的整列有灰色的 class 並多一格；`of #主任務` 只在關係讀回來之後出現；長標題單行截斷且有 `title`；點一列呼叫 `mark` 且沒有 `preventDefault`；打開、切分頁、捲動不呼叫 `mark`；沒有未讀時「全部標成已讀」是 `disabled`；再按鈴鐺、按外面、Esc、按關閉鈕各自收起；在 130 筆的資料上由頂捲到底再捲回，每個時刻 `data-pages` 都不超過 3，離開的頁換成同高的空白；樣式裡 `.bell-*` 沒有 `animation`、`transition`，CSS 的三個高度與 `pagesWindow.ts` 同值；手機的 `.bell-list` 左右貼邊；`localStorage` 只出現在 `readStore.ts`；新檔案原始碼沒有 `Date.now()` 與無參數 `new Date()`；`src/shared/skipped.ts` 與 `skipStore.ts` 不存在，專案裡沒有任何檔案 import 它們；`npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 通過
  - 驗證站證據：預設（不加參數）打開鈴鐺，停在「未讀」，看得到幾類通知，亮暗各一張
  - 驗證站證據：網址加 `?seed-notify=empty`，兩個分頁各寫空的
  - 驗證站證據：網址加 `?seed-notify=many`，在「全部」分頁捲到底再捲回頂端，錄影裡捲動位置沒有跳，`data-pages` 最多 3
  - 驗證站證據：網址加 `?seed-notify=fail` 與 `?seed-notify=fail-next`，各看到失敗與「重試」
  - 驗證站證據：窄螢幕（手機寬度）展開鈴鐺，占滿螢幕寬
  - _偏離原計畫：`BellFeed` 多一個 `now`（最近一次 server 回應的時間）。設計 6.4 的「多久以前」要最近一次回應的 now，但 6.3 的 `BellFeed` 沒有放它，`Bell` 拿不到。_
  - _偏離原計畫：`useBellFeed` 的計數輪詢在分頁看不見時也停（用既有的 `usePageVisible`）。設計 6.3 只寫「鈴鐺關著每個間隔送一次」，但 `home-request-budget.test.tsx` 要求分頁看不見的 60 秒內，除 `/api/poll` 外每支 API 都不超過 1 次；接上 `App` 之後計數輪詢撞到這條。看得見之後從下一個間隔恢復。_
  - _偏離原計畫：`TopBar`、`Shell`、`MobileShell` 的 `feed` 是選填，沒給用 `Bell.tsx` 匯出的 `IDLE_FEED`（鈴鐺不亮、打開是骨架）。設計寫「經 `Shell` 傳給」，沒說沒給時怎麼辦；既有測試大量直接掛 `TopBar` 與 `Shell`，`App` 一律會給。_
  - _偏離原計畫：點一列之後鈴鐺不自己收起，而是監聽 `hashchange` 收起。點的是 `<a href>`，收起要拆掉這個元素，怕在瀏覽器做預設導覽之前它就不在了；換網址之後收起效果相同。_
  - _Requirements: 1.7, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 3.1, 3.2, 3.4, 3.7, 3.8, 4.1, 4.2, 4.3, 4.7, 5.4, 5.5, 6.1, 6.2, 6.3, 6.4, 6.5, 7.3, 8.1, 8.2, 8.3_
  - _Boundary: D 清單畫面_
