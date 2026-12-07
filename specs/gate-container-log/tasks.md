# 實作任務 — gate-container-log

依賴順序：G1 → G2 → G3 → G4。G4 另外要等 #172 關掉（決定頁做完）。

- [ ] 1. 判斷狀況
- [ ] 1.1 寫 `gateAlerts` 純函式
  - 新增 `src/shared/gate-alert.ts`：`gateAlerts(task, state)`，`state` 是 `useContainers` 的 `ContainersState`；回傳 `GateAlert[]`，順序固定：容器失敗、讀不到 Docker、第 N 輪失敗
  - 第 N 輪失敗只看 `task.line.stations` 裡 `current` 為真的那一站；`trace` 為 `null`、`rounds` 為空、最後一輪是 `success` 或 `other`，都不成立
  - `stale` 不是 `null` 時當成讀不到 Docker；`loading` 時只判第三種
  - 新增 `src/shared/gate-alert.test.ts`
  - 驗證：沒有可操作的畫面，證據指向測試
  - 可觀察完成狀態：`npm test` 的 `gate-alert.test.ts` 通過，且涵蓋：三種各自成立、三種同時成立回三筆、三種都不成立回空陣列、`loading` 只判第三種、`stale` 判讀不到、別站失敗不算、沒有 `current` 站回空、最後一輪是 `success` 或 `other` 回空、前一輪失敗而最後一輪成功回空、`round` 等於 `rounds.length`。檔案裡沒有 `fetch`、`Date`、`docker` 字樣
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 5.4_
  - _Boundary: G1 判斷狀況_

- [x] 2. 容器有狀況那一塊
- [x] 2.1 寫 `GateContainerAlert` 元件
  - 新增 `src/web/gate/GateContainerAlert.tsx`（`#172` 已建決定頁目錄的話放進同一個）：外殼呼叫 `useContainers(task.number)`；`GateContainerAlertView({ task, state })` 畫面本身
  - `gateAlerts` 回空陣列就回 `null`，不留空位
  - 紅色虛線框，標題前有「✕」；主標題「容器有狀況」，副標題放狀況種類；一行「來自 Docker，不是 GitHub」
  - 三種狀況各一條，圖示與文字都不同：✕「容器失敗」、!「讀不到 Docker」（含「這不等於容器正常」）、↻「第 N 輪失敗」
  - 每個容器用既有的 `ContainerCard`，不重寫 log 區，不改 `ContainerCard`、`LogView`、`useContainers`
  - 只有第三種而且容器清單是空：不畫 log 區，寫「這一輪的容器已經不在，跑完的容器不留 log」
  - 一條連到詳細頁「容器」那一塊的連結，沿用 `data-block="container"`；路徑找不到就回報，不猜
  - 樣式寫在既有放 `container-*` 樣式的檔案，用 Mantine 主題色，不寫死色碼
  - 新增 `src/web/gate/GateContainerAlert.test.tsx`
  - 驗證：沒有可操作的畫面（還沒有頁面掛它），證據指向測試
  - 可觀察完成狀態：`npm test` 的 `GateContainerAlert.test.tsx` 通過，且涵蓋：無狀況時渲染結果是空的、沒有任何節點；三種各自的文字與圖示；三種同時成立時三條都在；只有第三種且沒有容器時有那句話、沒有 log 區；有容器時有 `ContainerCard`；`loading` 時不出現「沒有容器」；`<script>` 字樣以文字出現；整塊沒有 `button` 元素；有連結；有「來自 Docker，不是 GitHub」；讀容器失敗不丟例外。`git diff` 沒有動到 `ContainerCard.tsx`、`LogView.tsx`、`useContainers.ts`、`src/server/`
  - 驗證站證據：亮暗兩種模式下圖示加文字、log 往上捲不被拉回、決定按鈕不被推開。**這幾項要真瀏覽器，等 4.1 掛上頁面之後才錄得到**
  - _偏離原計畫：詳細頁路由是 hash（`#/task/<編號>`），`data-block="container"` 只是標記，沒有錨點捲動。連結指向 `#/task/<編號>`，並帶 `data-block-target="container"`，不會自動捲到容器那一塊_
  - _偏離原計畫：G1 的 `container-failed` 與 `docker-unreadable` 互斥（stale 取代容器失敗），所以「三種同時成立」實際只有兩兩組合。測試照 `gateAlerts` 的實際行為寫_
  - _Requirements: 1.5, 2.2, 2.4, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 5.1, 5.2, 5.3, 5.5, 5.7_
  - _Boundary: G2 容器有狀況那一塊_

- [x] 3. 初始資料
- [x] 3.1 補預覽的容器資料與關卡上的任務
  - _偏離原計畫：「三種同時成立」靜態的 seed 做不出來（容器失敗與讀不到 Docker 在 `containers.json` 同一個任務編號互斥）。廠主選方案 1（見 #203 內文「決定」）：改成「容器失敗加最後一輪失敗」兩種同時，`seed:verify` 照此檢查；`stale` 的組合只在 `gateAlerts` 的單元測試與元件測試覆蓋。_
  - 先看 `seed/containers.json`、`seed/issues.json`、`seed/traces/`，已有的情況重用，只補缺的；#172 已補了關卡上的任務就用它的
  - 補到涵蓋：一筆 Docker 回報失敗的容器（帶 log）；一筆 `unreadable`；一筆現在的站最後一輪 `failure` 而 Docker 上沒有容器；一筆三種同時成立；一筆在關卡上而三種都不成立
  - 補到涵蓋：log 超過 200 行、很長的一行、還沒有輸出、讀不到 log，各一個容器
  - 檔案本身不含完整的像憑證字串，不含 `/home/`
  - 改 `scripts/seed-verify.mjs`：檢查上面前五種各至少一筆
  - 確認 `.factory/contract.json` 的 `allowance` 已含「跑了多久」與 log 時間欄；沒有才補。任務內文要寫明改 `contract.json` 的 `allowance`
  - 驗證：沒有可操作的畫面，證據指向 `npm run seed:verify`
  - 可觀察完成狀態：`npm run seed:verify` 通過，輸出列出五種各至少一筆；故意刪掉其中一種的資料，`seed:verify` 會失敗；`npm run check:secrets` 與 `npm test` 照樣通過；`grep` 在 `seed/` 找不到完整的像憑證字串
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_
  - _Boundary: G3 初始資料_

- [x] 4. 掛上決定頁右欄
- [x] 4.1 把 `GateContainerAlert` 放進「你的決定」下面
  - 先找 #172 的決定頁右欄檔案；找不到右欄就停下來回報，不猜
  - 在「你的決定」下面放 `<GateContainerAlert task={task} />`；規格、審查、驗證三個關卡與分辨站提問都放
  - 不動產線圖
  - 可觀察完成狀態：決定頁的元件測試確認四種決定頁都渲染這一塊，且它在「你的決定」之後；無狀況的任務，決定頁的 DOM 裡沒有「容器有狀況」；產線圖相關檔案 `git diff` 為空；`npm test`、`npm run build`、`npm run check:secrets` 通過
  - 驗證站證據：開三種狀況各一筆、三種同時一筆、都沒有的一筆；切暗色模式；log 往上捲不被拉回；決定按鈕在這一塊出現與消失之間位置不動
  - _偏離原計畫：#172 已在 `DecisionLayout` 右欄留好 `data-slot="alert"`，所以給 `DecisionLayout` 加可選的 `alert` 屬性，由 `DetailPage` 傳入 `<GateContainerAlert task={task} />`，沒有另找右欄檔案。「待決定」「補資訊」框也走同一個版面，一併掛上_
  - _Requirements: 2.1, 2.2, 2.3, 2.5, 5.6, 5.8_
  - _Boundary: G4 掛上決定頁右欄_
