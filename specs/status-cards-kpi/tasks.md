# 實作任務 — status-cards-kpi

順序：1 → 2 → 3，4 排最後（與 3 沒有依賴，不用等它）。畫面照 `docs/design-system.md`（#468）。

- [x] 1. 初始資料
- [x] 1.1 補 seed 讓五張卡的情境都在
  - 先讀現有的 `seed/`，已經有的不重複加。補到：待決定、重大、進行中、待派工、異常各至少兩筆；有一筆標題長到會被截斷（超過 60 個字）；有一筆異常同時多狀態與多PR；有一筆重大在待決定、一筆重大不在待決定；有一筆進行中沒有 log；有一筆進行中站內時間達到平常的 2 倍
  - 新增的任務編號與標題都是合成的，不從真實任務複製；補的資料不能讓既有測試變紅（既有測試依 `docs/tech-spec.md` 從 seed 讀）
  - 可觀察完成狀態：`npm run seed:verify` 通過；測試從 seed 讀出任務後，用現有的判定函式（`waitingTasks`、`tasksInBox`）算出的五個集合各自至少兩筆，且至少一筆標題超過 60 個字、至少一筆同時符合多狀態與多PR；不新增任何寫死筆數的測試
  - 驗證：沒有可操作的畫面，證據指向測試
  - _Requirements: 3.3, 4.1, 4.2, 4.3, 4.4, 4.6_
  - _Boundary: 初始資料_
  - _偏離原計畫：不新增任務編號。新增待決定、排隊、異常的任務會讓 `routes.tasks.test.ts` 與 `seed-verify.test.mjs` 寫死的編號與筆數變紅，所以改在既有任務上補：#164 與 #122 加 `fac-sev-major`，#111 加兩個 PR（#208、#209）。另修 `seed-verify.test.mjs` 的 `STATUS` 正規式，讓 `fac-sev-*` 不被當成狀態標籤。_

- [x] 2. 卡資料計算
- [x] 2.1 `shortSpan` 與 `computeCards`
  - 在 `src/web/standing/cells.ts` 新增 `shortSpan`、`Card`（含 `failed`）、`CardItem`、`computeCards`，依 design 6.1；舊的 `computeCells` 與 `span` 不動，`StatusRow` 還用舊的
  - 可觀察完成狀態：`cells.test.ts` 顯示：`shortSpan` 在 59 秒是 `0分`、60 秒是 `1分`、59 分 59 秒是 `59分`、60 分是 `1時`、23 時 59 分是 `23時`、24 時是 `1天`、負數是 `0分`；五張卡依序是待決定、重大、進行中、待派工、異常；每張卡 `count` 與現在 `computeCells` 的筆數相同；待決定與待派工依等待時間長到短，沒有時間的排最後，時間相同編號小的在前；重大的待決定排在前、膠囊是框名或「決定」、`place` 為 `null` 時寫「—」；進行中只收有開始時間的、`count` 照算、站內時間剛好等於平常的 2 倍時膠囊是 `⚠ <時間>` 且 `alert` 為 `true`、少一毫秒不是、該站沒有平常時不警示；`runs` 為 `null` 或 `ok: false` 時 `items` 為空、`count` 照算、`failed` 為 `true`，其餘情況（含有 `count` 但沒有任何開始時間）`failed` 為 `false`，其餘四張卡 `failed` 永遠為 `false`；異常的膠囊同時多狀態與多PR 時是「多狀態、多PR」、重大排在前；待決定的 `href` 是 `#/decide/<編號>`，其他四張是 `#/task/<編號>`；標題為空字串時 `title` 是 `null`；0 筆的卡 `items` 為空陣列；原始碼的字串只在這一支出現「多狀態」「多PR」「例外」
  - `cells.seed.test.ts` 加一條：從 `seed/` 算出的每張卡 `items.length` 與用 `waitingTasks`、`tasksInBox` 等現有函式算出的預期相同，不寫死數字
  - 驗證：沒有可操作的畫面，證據指向測試
  - _Requirements: 3.1, 3.5, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 7.1, 7.2, 11.2, 11.3_
  - _Boundary: 卡資料計算_
  - _偏離原計畫：design 6.1 寫 `computeCards(tasks, now, runs)`，待派工 count 寫「開著且 `place.state === "queued"`」，但同一段說「與現在五格完全相同」，而 `computeCells` 的待派工只算 `classifyQueued` 的 free。照字面寫會讓 count 比現在多（把在等的也算進去）。改成 `computeCards` 多一個選用的 `relations` 參數（預設與 `computeCells` 相同），待派工用同一份 `classifyQueued`。第 3 塊 `StatusRow` 要把它現在傳給 `computeCells` 的 relations 一起傳進來。_

- [x] 3. 卡畫面與輪播
- [x] 3.1 `useCarousel`
  - 新增 `src/web/standing/useCarousel.ts`，依 design 6.2
  - 可觀察完成狀態：假計時器測試顯示：兩筆以上時每 4000 毫秒前進一格、到尾回第一格；一筆或零筆不計時；`pause()` 後不前進、`resume()` 後從目前這一筆重新計 4000 毫秒；減少動態效果為真時不計時、索引為 0、`next()` 仍前進；項目陣列換成新陣列但編號相同時索引不變、計時不重來；目前那一筆的編號不在新陣列時索引夾回範圍；卸載後沒有殘留計時器
  - _Requirements: 5.1, 5.2, 5.3, 5.5, 6.1, 6.2, 6.3, 6.4, 6.5_
  - _Boundary: 卡畫面與輪播_
  - _偏離原計畫：design 6.2 寫 `useCarousel(length, reduced)`，但「項目陣列換成新陣列但編號相同時索引不變」要靠編號比對，只給項目數做不到。改成 `useCarousel(numbers, reduced)`，傳每一筆的編號陣列；回傳照 design 加了 `index`、`pause`、`resume`、`next`。_
- [x] 3.2 `StatusCard`、`StatusRow` 與樣式
  - 新增 `StatusCard.tsx`；`StatusRow.tsx` 改畫五張卡；`styles.css` 換掉 `stat-*` 那一組，含深色、窄螢幕、`prefers-reduced-motion`；刪 `computeCells`、舊的 `span`、副標型別與它們的測試；改 `standing.test.tsx`、`Home.test.tsx`
  - 可觀察完成狀態：`standing.test.tsx` 顯示：五張卡同樣的結構、依序是待決定、重大、進行中、待派工、異常；上段有標籤、數字、「筆」、圖示，圖示在讀屏上有名稱；下段一行：膠囊、號碼、標題、`k/N`，一筆時沒有 `k/N`；標題一行截斷，外面包 Tooltip，內容是完整標題；標題為 `null` 時只有膠囊與號碼、不包 Tooltip，畫面文字沒有 `undefined`；0 筆的卡有變淡的 class 且下段寫「沒有」；進行中 `failed` 為 `true` 時下段寫「讀取失敗」且大數字照舊顯示原本讀得到的筆數；`count` 大於 0 而 `items` 為空且不是失敗時下段寫「沒有可顯示的時間」；待決定下段是 `<a>`、`href` 指向決定頁，其他四張指向任務頁；上段與卡的空白處沒有 `<a>`；下段容器有「第 k 筆，共 N 筆」的 `aria-label` 且整個畫面沒有 `aria-live`；`matchMedia` 設成減少動態效果時不輪播、`k/N` 是 `<button>`、點一下換下一筆；換筆時 `fetch` 的呼叫次數不變；點下段與點 `k/N` 前後沒有非 GET 請求；「可能少算」只在待決定卡、問號只在異常卡且仍開「狀態」說明；原始碼與畫面找不到「副標」與重大、異常卡的舊彙總字（「筆待決定」「多狀態 <n> 筆」）；`styles.css` 的卡的樣式沒有寫死色碼
  - 驗證站證據：預覽首頁錄到一般（五張都有多筆輪播）、停在卡上不動、很長的標題被截成一行、減少動態效果、深色、窄螢幕六種畫面；全部 0 筆那一種由測試看（seed 不含它，驗證站不錄）
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 3.4, 5.4, 5.5, 6.5, 6.6, 6.7, 7.1, 7.2, 7.3, 7.4, 7.5, 8.1, 8.2, 8.3, 9.1, 9.2, 9.3, 9.4, 11.1_
  - _Boundary: 卡畫面與輪播_
  - _偏離原計畫：design 6.2 的「空」表把 `count` 為 0 排在 `failed` 之前讀，兩者同時成立（讀不到時間、任務也是 0 筆）時沒有寫。照 design-system「讀取失敗不畫成空狀態」，`failed` 先判：寫「讀取失敗」，卡仍照 0 筆變淡。_
  - _偏離原計畫：design 6.4 寫外框顏色走主題色階；新增的 `.status-card` 內用 `--card-wait`、`--card-red`、`--card-link` 三個變數指向 Mantine 色階（淺色 `orange-6`／`red-6`／`blue-6`，深色 `orange-4`／`red-4`／`blue-3`），不用既有的 `--map-waiting-border`、`--sev-*`（它們是色碼）。`mapLayoutStyles.test.ts` 與其他引用舊 `stat-*` 的測試（`LoadGapBanner.test.tsx`、`severity.test.tsx`、`useStationRuns.test.tsx`）一併改成新結構。_

- [x] 4. 說明
- [x] 4.1 `CONTEXT.md`
  - 改「區塊說明 › 狀態」：每張卡上段是標籤與筆數，下段一次一筆輪播，各卡膠囊與排序依 design 6.1；寫明停在卡上與鍵盤焦點在卡裡會停下輪播、減少動態效果時不輪播；站內時間與警示的說明保留，數字仍由 `HIGH_FACTOR`、`HIGH_MIN_ROUNDS` 組出。拿掉「副標」「第二行」「有底線的副標可以點」。「這個產品」那一節指畫面上那個框的「格」改成「卡」，第 269 行「在狀態那一格的副標依序列出」依新樣子改寫；`格`（四格表）的條目不動
  - 可觀察完成狀態：`statusHelp.test.ts` 顯示：「狀態」那一段含「輪播」「減少動態效果」，不含「副標」「第二行」；說明裡的倍數與最少輪數等於 `HIGH_FACTOR`、`HIGH_MIN_ROUNDS`；「這個產品」那一節找不到指畫面框的「格」，四格表的「格」條目仍在；既有的區塊說明與涵蓋測試仍通過；前端與 server 原始碼沒有新增的說明文字
  - 驗證：沒有可操作的畫面，證據指向測試
  - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_
  - _Boundary: 說明_
