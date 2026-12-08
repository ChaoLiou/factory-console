# 實作任務 — decide-no-number

- [x] 1. 決定頁空編號帶到等最久那一筆
- [x] 1.1 `DecideRoute` 空編號時選等最久那一筆並換網址
  - 在 `src/web/App.tsx` 的 `DecideRoute`：`raw === ""` 且 `oldestWaiting(tasks)` 不是 null 時，有效編號用 `oldest.number`，傳給 `DecidePage`、`useSpec`、`relationOf`
  - 同一個條件下，在 effect 裡用 `window.location.replace` 把網址換成 `#/decide/<編號>`，不呼叫 `fetch`，不送出事件
  - 不改 `DecidePage.tsx`、`route.ts`、`navModel.ts`、`NavBar.tsx`
  - 可觀察完成狀態：測試裡，初始資料有任務在等時，渲染不帶編號的決定頁，畫面是等最久那一筆（`data-decide` 等於導覽列「等你決定」連到的編號），整頁沒有「找不到 #」，`location.replace` 以 `#/decide/<那個編號>` 呼叫一次，`history.length` 沒有增加，`fetch` 沒被呼叫
  - _偏離原計畫：jsdom 的 `location.replace` 不能被監看，測試改看 `window.location.hash` 已是 `#/decide/<編號>` 且 `history.length` 沒增加；`fetch` 沒有單獨斷言（換網址不碰 `fetch`，載入用的 stub 對其他網址回 500）_
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_
  - _Boundary: 決定頁空編號帶到等最久那一筆_
- [x] 1.2 載入中與沒變的行為的測試
  - 在 `src/web/App.test.tsx`：決定頁要的類別沒讀完時，不帶編號的 `#/decide` 畫讀取畫面，沒有「找不到 #」，也沒有「現在沒有任務在等你決定」
  - 在 `src/web/decide/decideRoute.test.tsx`：`#/decide/` 與 `#/decide` 結果一致；隊列是空的寫「現在沒有任務在等你決定」與連回產線的連結，不換網址；`#/decide/abc`、`#/decide/99999` 寫「找不到 #abc」「找不到 #99999」，不換網址；編號對但不在等寫「#N 現在不在等你決定」，不換網址
  - 可觀察完成狀態：上述每一種情況各有一條測試，而且在 1.1 之前的程式碼上，「隊列不空」那一條會失敗，其餘會過
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 3.1, 3.2, 3.3_
  - _Boundary: 決定頁空編號帶到等最久那一筆_
- 驗證站證據：用初始資料起預覽，開不帶編號的 `#/decide`，錄到畫面落在一筆任務的決定頁、網址變成 `#/decide/<編號>`、沒有「找不到 #」；再按瀏覽器上一頁，沒有又被帶回去
