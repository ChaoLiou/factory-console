# 實作任務 — github-read-cache

依賴順序：A、B 互不依賴；C 等 A 與 B；D 等 C。每一塊合併之後 `npm test` 與 `npm run build` 都過：A、B 只新增模組，沒有人呼叫；C 才接線；D 才顯示。

- [x] 1. A 請求層
- [x] 1.1 ETag 條件式請求與同一時間同一個請求合併
  - 新增 `src/server/source/conditional.ts`，匯出 `createConditionalOctokit(inner)`，只處理 GET，鍵是 route 加排序後的全部參數
  - 同一個鍵之前有 `etag` 就帶 `if-none-match`；接住 `status === 304` 的錯誤並回上一次的 `data`；200 且有 `etag` 才存；其他錯誤原樣丟出、不存
  - 同一個鍵還有請求在飛就共用同一個 Promise；完成（成功或失敗）後從表裡拿掉
  - 驗證：沒有可操作的畫面。證據指向測試
  - 可觀察完成狀態：`conditional.test.ts` 用假的 `OctokitLike`，看得到：(a) 第二次同一個請求帶了第一次回應的 `etag`；(b) 假 octokit 丟 304 時回的是第一次的 `data`；(c) 假 octokit 回新 `data` 與新 `etag` 時，第三次請求帶的是新 `etag`；(d) 第一次沒有 `etag` 時請求沒有 `if-none-match`；(e) 兩個同時發出的同鍵請求，假 octokit 只被呼叫一次且兩邊拿到同一份；(f) 那一次完成後再發一個，假 octokit 被呼叫第二次；(g) 假 octokit reject 時兩個等待者都拿到同一個錯誤，而且之後的請求重發；(h) 非 GET 的請求原樣轉給 `inner`，沒有加條件也沒有合併；(i) 該檔沒有 `fs` 的匯入
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.2, 5.3, 2.4, 2.5, 2.6_
  - _Boundary: A 請求層_

- [x] 2. B 分類快取層
- [x] 2.1 包住 `ReadSource` 的三類快取
  _偏離原計畫：`ReadSource` 的 `readEvidence(number, path)` 拿不到 blob 的 sha，包在外面的這一層看不到，所以證據檔案內容沒有快取，維持每次讀線上。規格檔內容依 sha 快取是靠 `listSpecFilesLight(known)` 把已存的 sha 傳進去。_
  _偏離原計畫：(i) 讀成「refresh 之後 `inner` 丟錯，原樣丟出（畫面才看得到失敗原文），舊的留著，標記還在所以下一次讀還是再試」，沒有把舊內容當成功回傳。_
  - 新增 `src/server/source/cached.ts`，匯出 `createCachedSource(inner, now)`，回 `ReadSource & CacheControl`；`types.ts` 加 `CacheControl` 型別，`ReadSource` 本身不改
  - 照 design 第 6 節 B 的表：任務清單、PR 清單、開著的任務與 PR 的細節不快取；關掉的任務的時間線與關係依編號、關掉的 PR 的細節依編號與 `updated_at`、規格檔與證據的 blob 依 sha 快取；規格目錄樹與預設分支依 `TREE_TTL_MS`（預設 5 分鐘）快取
  - `listTasks` 每次讀線上並記下每一筆的 `state`；某一筆變成 open 就丟它的時間線與關係的快取；清單裡沒有那一筆或是 open，`getTimeline`、`getRelations` 讀線上且不存
  - 丟例外的讀取不存；`refreshTask(n, pulls)` 只標記、讀成功才換掉，讀失敗留舊的；`cachedAt(n)` 只看 `getTimeline(n)` 最近一次
  - 驗證：沒有可操作的畫面。證據指向測試
  - 可觀察完成狀態：`cached.test.ts` 用假的 `ReadSource` 數呼叫次數，看得到：(a) 清單回 closed 的一筆，第二次 `getTimeline` 與 `getRelations` 不再呼叫 `inner`；(b) `listTasks`、`listPulls` 清單、open 任務的 `getTimeline` 第二次仍呼叫 `inner`；(c) 清單先回 closed 再回 open 的同一筆，第二次 `getTimeline` 呼叫了 `inner`；(d) closed PR 的細節在 `updated_at` 沒變時不再讀，`updated_at` 變了就重讀；(e) 同一個 sha 的規格檔內容只讀一次；(f) 目錄樹在 `TREE_TTL_MS` 內不再讀、過了再讀（假時鐘）；(g) `inner` 第一次丟錯、第二次成功時，第二次真的呼叫了 `inner`；(h) 兩筆關掉的任務都已快取，`refreshTask` 其中一筆之後，那一筆的下一次讀呼叫 `inner`、另一筆不呼叫；(i) `refreshTask` 之後 `inner` 丟錯，回的是 refresh 之前的內容，下一次讀還是會再試；(j) 命中時 `cachedAt(n)` 回當初讀的時間，沒命中時回 `undefined`；(k) 該檔沒有 `fs` 的匯入；沒有任何任務時，`listTasks` 回空陣列且不快取任何東西
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 3.2, 6.1, 6.2, 7.3_
  - _Boundary: B 分類快取層_

- [x] 3. C 接線與 refresh 路由
- [x] 3.1 接上兩層、refresh 路由、`cached_at`、預覽情境
  - `main.ts`：github 模式用 `createConditionalOctokit` 包 octokit，再用 `createCachedSource` 包 `createGithubSource` 的結果；seed 模式兩層都不包
  - 新增 `src/server/routes/refresh.ts`：`POST /api/tasks/:number/refresh`，回 204，不送任何 GitHub 事件，找不到那一筆回 404 `找不到`；seed 模式回 204、什麼都不做；`app.ts` 註冊
  - `src/shared/model.ts` 的 `Task` 加選填 `cached_at?: string`；`read.ts` 的 `toTask` 在 `cachedAt(n)` 有值時帶上，沒有就不帶這個欄位
  - 預覽情境：seed 模式網址加 `?seed-cache=<任務編號>`，那一筆的 `/api/tasks` 回應帶固定的過去時間 `cached_at`；github 模式不讀這個參數。改 `.factory/contract.json` 的 `preview.scenarios` 登記一條（`name`、`how`、`from: "specs/github-read-cache/"`）
  - 驗證：沒有可操作的畫面。畫面在第 4 塊。證據指向測試
  - 可觀察完成狀態：測試看得到：(a) github 模式組出來的 `ReadSource` 是包過的，seed 模式不是；(b) 對一筆存在的任務 POST refresh 回 204，且假 `events` 的寫入函式一次都沒被呼叫；(c) 對不存在的編號 POST 回 404；(d) 沒有任何接受兩個以上編號的 refresh 路由；(e) 一筆任務命中快取時 `GET /api/tasks/:number` 的回應有 `cached_at`，讀線上時回應沒有 `cached_at` 這個鍵；(f) seed 模式帶 `?seed-cache=<編號>` 時那一筆有 `cached_at`、其他筆沒有，github 模式帶同一個參數時沒有；(g) `contract.json` 的 `preview.scenarios` 有一條 `from` 是 `specs/github-read-cache/`，而且有測試守它與 `seed-cache` 參數同一組寫法；(h) 讀取一次之後，本機日誌的內容只含時間、路徑樣板、狀態碼、錯誤種類
  - _Requirements: 2.5, 3.1, 3.3, 3.4, 6.1, 6.2, 6.3, 7.1, 7.2, 7.3, 7.4_
  - _Boundary: C 接線與 refresh 路由_

- [x] 4. D 前端標示與入口
- [x] 4.1 任務詳細頁的快取標示與「重新讀取」按鈕
  - 任務詳細頁既有的標題列旁：`Task.cached_at` 有值才顯示「快取．N 分鐘前讀」與「重新讀取」按鈕；N 用 `cached_at` 與既有的現在時間算
  - 按鈕呼叫 `POST /api/tasks/:number/refresh`，204 之後重讀這一筆；失敗時顯示失敗與原文，畫面上留著按之前的內容
  - 沒有 `cached_at` 時兩樣都不出現；按鈕只作用在這一筆
  - 驗證站證據：預覽用 `?seed-cache=<編號>` 開那一筆的詳細頁，錄到標示與按鈕出現、按下去之後標示消失（預覽不經過快取，重讀不帶 `cached_at`）；再開沒有 `?seed-cache` 的另一筆，錄到兩樣都沒有
  - 可觀察完成狀態：元件測試看得到：(a) `cached_at` 有值時出現含「快取」與經過時間的文字與一顆按鈕，沒有值時兩樣都不在；(b) 按下按鈕送出一次 `POST /api/tasks/<編號>/refresh`，沒有送別的編號；(c) 204 後重讀了那一筆；(d) refresh 回非 2xx 時畫面出現失敗與回應原文，且原本的標示與內容還在
  - _Requirements: 3.1, 3.2, 3.4, 6.1, 6.2, 6.3_
  - _Boundary: D 前端標示與入口_
