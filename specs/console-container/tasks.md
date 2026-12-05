# 實作任務 — console-container

來源任務：#59。需求 `requirements.md` 與設計 `design.md` 都已核准。

依賴順序：C1 → C2 → C3 → C4 → C5。每一塊合併之後 `npm test`、`npm run build`、`npm run check:secrets` 照樣通過（設計第 10 節）。

**實作站做不到的，不在完成狀態裡：** 往上捲不被拉回、暗色模式下圖示加文字、log 區固定高度不推開按鈕，這三項要真瀏覽器才看得到，由驗證站錄。實作站的完成狀態只寫測試看得到的那一半。

- [x] 1. C1 讀 Docker
- [x] 1.1 常數與型別
  - 新增 `src/shared/container-rules.ts`：`CONTAINER_LOG_LINES = 200`、`CONTAINER_POLL_MS = 3000`、`CONTAINER_LIST_POLL_MS = 10000`、狀態文字
  - 在 `src/shared/model.ts` 新增 `ContainersResult`、`ContainerView`、`ContainerLog`、`LogLine`，欄位照設計第 7 節；型別裡沒有容器 id、映像、Docker 原始狀態
  - 可觀察完成狀態：`npm run build` 通過；`ContainerView` 的欄位清單與設計第 7 節逐項相同，沒有 `id` 欄位
  - _Requirements: 1.4, 1.8, 3.1, 4.2_
  - _Boundary: C1 讀 Docker_
- [x] 1.2 `listTaskContainers` 與 `readLog`
  - 新增 `src/server/docker/docker.ts`：`listTaskContainers(task, run)`、`readLog(id, run)`、狀態對照
  - `DockerRun` 由呼叫端注入，預設用 `execFile("docker", args)`，不經 shell；逾時 5 秒、輸出上限 8 MB
  - 子指令程式裡寫死 `ps`、`inspect`、`logs`；容器 id 只用 Docker 回的值而且合 `^[0-9a-f]{64}$`；inspect 之後再驗 `fac.task` 等於請求的編號
  - 單行超過 20,000 字元截斷並加「…（已截斷）」；去 ANSI 控制碼；stdout 與 stderr 依時間合併，時間相同 stdout 在前
  - 不加任何 npm 依賴
  - 可觀察完成狀態：`src/server/docker/docker.test.ts` 通過，並涵蓋設計第 9 節 C1 那三列：狀態對照表每一列；`ps` 回空時假的 `DockerRun` 只被呼叫一次；所有被呼叫的參數裡第一個非旗標的參數只出現 `ps`、`inspect`、`logs`，id 都合格式；`ENOENT`、連不上、逾時、輸出超限、inspect 非 JSON 各自回 `unreadable` 與設計寫的原因；`--rm` 造成 inspect 少回的不列也不當錯誤；log 199、200、超過 200 行；標籤不符的丟掉；沒有輸出回 `lines: []`。`git diff` 裡 `package.json` 與 `package-lock.json` 沒有變
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.8, 2.1, 3.1, 3.2, 4.1, 4.3, 5.5, 5.6_
  - _Boundary: C1 讀 Docker_
  - _偏離原計畫：`listTaskContainers` 多一個可選的第三參數 `now`（預設系統時間），因為 `elapsed_s` 要用 server 的 now 算，測試要能固定它。`DockerRun` 的逾時、輸出超限、指令不存在用 `DockerRunError` 丟出，非 0 結束碼放在回傳的 `code`。_

- [x] 2. C2 遮憑證
- [x] 2.1 `maskSecrets`
  - 新增 `src/server/docker/mask.ts`：純函式 `maskSecrets(text)`
  - 遮設計 C2 那張表的四種樣式，換成固定的 `[已遮]`；前綴後面不到 20 個英數字元不遮
  - 在 `docker.ts` 裡，log 與 `unreadable` 的原因先遮、再截斷、再交出去
  - 可觀察完成狀態：`src/server/docker/mask.test.ts` 通過：四種樣式各一；前綴不夠長不遮；一個權杖被換行切開仍遮掉；同一行兩個都遮；沒有東西可遮時原樣；遮兩次與遮一次結果相同。`docker.test.ts` 多一條：log 與錯誤原因裡的像憑證字串在回傳值裡找不到
  - _Requirements: 4.4_
  - _Boundary: C2 遮憑證_
  - _偏離原計畫：設計表寫「`Bearer …`、`token …` 後面那一段」，照字面會把一般句子裡 `token` 後面的字都遮掉。改成：`Authorization:` 後面的 `Bearer`／`token`／`Basic` 加值才遮；單獨的 `Bearer` 要後面至少 20 個字元才遮。權杖被換行切開，是前綴後面的本體允許 `\r?\n` 夾在中間。docker.ts 裡 log 是逐行處理，所以那一條在 `maskSecrets` 單元測試涵蓋，log 路徑上不會遇到。_

- [x] 3. C3 路由與預覽來源
- [x] 3.1 路由
  - 新增 `src/server/routes/containers.ts`：`GET /api/tasks/:number/containers`；只收 `^\d+$`，否則 400「任務編號不合法」；query 字串忽略；只有 GET；回應帶 `Cache-Control: no-store`
  - 在 `src/server/app.ts`、`src/server/main.ts` 掛上，掛在 `guard` 之後；不依賴 `reader`，沒有 GitHub 憑證也註冊；傳 `source`、seed 目錄、`now`
  - `ok` 與 `unreadable` 都回 200
  - 可觀察完成狀態：`src/server/routes/containers.test.ts` 通過：編號不合法 400；`ENOENT` 是 200 且 `unreadable`；沒有 `reader` 也回得出；Host 不對 403；回應有 `no-store`；POST 不被接受；帶 `?name=x` 與不帶時回應相同；測試確認沒呼叫 `events`；回應 JSON 裡找不到容器 id。`src/server/security` 既有的標頭測試與 `guard.ts` 不變
  - _Requirements: 2.3, 2.4, 4.1, 4.2, 4.3, 4.5, 4.7, 4.8, 6.2, 6.5_
  - _Boundary: C3 路由與預覽來源_
- [x] 3.2 seed 來源
  - 新增 `src/server/docker/seed.ts`：`source` 為 `seed` 時讀 `seed/containers.json`，同一個 `ContainersResult` 形狀，不呼叫 Docker；檔案不在或壞掉回 `unreadable`，原因「初始資料讀不到」；出來的文字照樣過 `maskSecrets`；`elapsed_s` 用 `now` 算
  - 在 `docs/tech-spec.md` 的目錄表與資料模型各加一列（`src/server/docker/`、`ContainersResult`）
  - 可觀察完成狀態：`containers.test.ts` 多測：seed 模式下假的 `DockerRun` 被呼叫 0 次；`seed/containers.json` 不存在時回 200 加 `unreadable` 加「初始資料讀不到」；seed 內容含像憑證字串時回應裡已遮；同一個 `now` 下兩次請求的 `elapsed_s` 相同。`docs/tech-spec.md` 找得到 `src/server/docker/` 與 `ContainersResult`
  - _Requirements: 7.1, 4.4_
  - _Boundary: C3 路由與預覽來源_

- [x] 4. C4 容器那一塊
- [x] 4.1 取資料與輪詢
  - 在 `src/web/api.ts` 加取容器的函式，只送任務編號
  - 新增 `src/web/detail/useContainers.ts`：下一次的間隔看上一次的結果，至少一個跑中 3 秒，否則 10 秒；卸載清計時器；換任務丟掉晚到的回應；讀失敗保留上一次的畫面並標「讀不到 Docker」；第一次讀之前是「正在讀容器」
  - 不用 `localStorage`，不存憑證
  - 可觀察完成狀態：用假計時器的測試通過：有跑中的每 3 秒再讀；沒有跑中的每 10 秒再讀；沒有容器時讀到新起來的跑中容器，畫面自己出現且改成 3 秒；跑中的結束後改回 10 秒；卸載後不再有請求；輪詢失敗時舊畫面還在而且標出讀不到，沒有出現「沒有容器在跑」；換任務後舊任務的回應不進畫面；第一次回應之前畫面寫「正在讀容器」
  - _Requirements: 3.3, 3.4, 5.7, 5.8, 6.3_
  - _Boundary: C4 容器那一塊_
- [x] 4.2 卡與 log 區
  - 新增 `src/web/detail/ContainerCard.tsx`、`LogView.tsx`：一個容器一張卡；名稱、站（`station` 為 `null` 時顯示 `skill` 原文）、狀態圖示加文字、跑了多久（`null` 顯示「沒有」）；log 區高度固定、自己捲動、`white-space: pre-wrap`、`overflow-wrap: anywhere`、等寬；每行一個文字節點，沒有 `dangerouslySetInnerHTML`；時間欄用 `formatTime`，沒有就空著
  - 重讀之後只有重讀之前貼在最下面（容許 8 像素）才捲到最下面
  - log 超過 200 行標「只顯示最後 200 行，共 N 行」；`total_exceeds` 為真時標明行數不只 N；沒有輸出寫「還沒有輸出」；log 讀不到時卡上寫原因，卡照樣列出
  - 可觀察完成狀態：元件測試通過：`<script>` 字樣以文字出現，DOM 裡沒有 `script` 元素；log 容器的樣式含 `overflow-wrap`；跑中是 ▶ 加「跑中」，失敗是 ✕ 加「失敗」；log 空時看得到「還沒有輸出」；超過 200 行時看得到標示；log 讀不到的卡看得到原因，且另一張卡的 log 照常；卡裡沒有 `button` 元素；捲動位置的判斷函式有單元測試（貼底、離底超過 8 像素、離底剛好 8 像素）
  - _Requirements: 1.4, 1.5, 1.8, 1.9, 2.2, 3.2, 3.5, 3.6, 3.7, 3.8, 3.9, 5.2, 5.3, 5.6_
  - _Boundary: C4 容器那一塊_
- [x] 4.3 區塊與 `DetailPage`
  - 改寫 `src/web/detail/ContainerSlot.tsx`：主標題「容器」，副標題「沒有容器在跑」、「N 個容器在跑」（只數跑中的）或「讀不到 Docker」；一行「來自 Docker，不是 GitHub」；沒有容器時灰色「–」加「沒有容器在跑」加「跑完的容器不留 log」；讀不到時紅色「!」加原因加「這不等於沒有容器在跑」
  - 沒有容器而且 `Task.line` 現在所在那一站最後一輪的 `result` 是成功或失敗時，多一行最後一輪的結果；`trace` 為 `null`、沒有現在的站、或 `result` 是 `other` 時不顯示這一行
  - 在 `src/web/detail/DetailPage.tsx` 把 `task` 傳給 `ContainerSlot`，順序不動；原本預期「容器狀態與 log 在 #59」的測試改成新行為；`ContainerSlot` 自己處理錯誤，不丟例外
  - 不放任何按鈕；沒有 GitHub 憑證也顯示
  - 可觀察完成狀態：元件測試通過：六種狀態（跑中、沒有容器、兩個一起跑、log 空、讀不到 Docker、log 讀不到）各有一條；零個容器時副標題是「沒有容器在跑」；讀不到 Docker 時畫面沒有「沒有容器在跑」；最後一輪的結果四種情況：有成功、有失敗、`other`、沒有動作紀錄，各一條，後兩種沒有那一行；`ContainerSlot` 的輸出裡沒有 `button`；容器讀失敗時 `DetailPage` 其他區塊照樣渲染；`DetailPage` 區塊順序與改之前相同；`首頁` 與產線圖的測試不變
  - _Requirements: 1.5, 1.6, 1.7, 1.10, 2.2, 2.5, 5.1, 5.2, 5.3, 5.5, 5.7, 5.8, 6.1, 6.4, 6.5_
  - _Boundary: C4 容器那一塊_
  - 要有人補：亮暗兩種色彩模式下的視覺、往上捲不被拉回、log 區不推開按鈕，列為驗證站的證據項目，不是這一筆的完成狀態
  - _偏離原計畫：`ContainerSlot` 拆成 `ContainerSlotView`（狀態由外面給，只畫）加 `ContainerSlot`（掛 `useContainers`），因為六種狀態要能用靜態渲染各測一條。輪詢讀失敗之後的下一次間隔固定 10 秒（設計只寫「看上一次的結果」，失敗沒有結果可看）。_
  - _偏離原計畫：`FactoryPanel.test.tsx` 有一條斷言整頁掛起來之後攔到的 fetch 只有 `/api/glossary`。容器那一塊掛上就輪詢，所以那條改成排除 `/containers` 再比對。它要守的是「展開與點 i 不多打請求」，意思沒變。_

- [x] 5. C5 初始資料與預覽
- [x] 5.1 `seed/containers.json`
  - 以任務編號為鍵，涵蓋設計 C5 那十一種；容器名稱格式 `fac-<站>-<編號>-<時分秒>`，數字是編的；`started_at` 與 log 時間寫死，配合 `seed/now.txt`
  - 「沒有容器」那一種掛在 `seed/traces/` 已有的任務上，不新增動作紀錄檔
  - 像憑證的那一行寫成拆開的樣子，載入時由 server 拼回；檔案本身 grep 不到完整的像憑證字串，也沒有 `/home/`
  - 可觀察完成狀態：`seed/containers.json` 存在；十一種情況各至少一筆；log 超過 200 行的那一筆 `lines` 有 200 行而且 `total` 大於 200；一筆含 `<script>` 字樣的一行；`npm run check:secrets` 通過
  - _Requirements: 7.2, 7.3, 7.4_
  - _Boundary: C5 初始資料與預覽_
  - _偏離原計畫：像憑證的那一行沒有拆開成前綴與後半。`seed.ts` 載入時沒有拼回的步驟，加它要改 C3 的程式，超出這一筆範圍。改寫成 `GH_TOKEN=<明顯是合成的值>`：檔案裡沒有完整的像憑證字串，`maskSecrets` 的環境變數樣式照樣把值遮成 `[已遮]`，預覽驗得到遮憑證。_
- [x] 5.2 `seed:verify` 與容許清單
  - 改 `scripts/seed-verify.mjs`：檢查 `seed/containers.json` 存在、十一種各至少一筆、沒有檔案含 `/home/` 或完整的像憑證字串
  - 改 `.factory/contract.json`：`allowance` 加兩項（「跑了多久」與 log 的時間欄），`allowance_why` 同步改寫；格式先查 `fac-verify` 與 `.factory/` 裡的說明，查不到就停下來回報，不猜
  - 不動 `.factory/` 底下 `contract.json`、`checks.json` 以外的檔案
  - 可觀察完成狀態：`npm run seed:verify` 通過；把 `seed/containers.json` 裡任一種情況拿掉再跑會失敗並指出缺哪一種（測試或手動演練留在 PR 說明）；`.factory/contract.json` 的 `allowance` 有兩項，各自寫明對象；`git diff --stat` 裡 `.factory/` 只有 `contract.json`
  - _Requirements: 7.2, 7.3, 7.4, 7.5_
  - _Boundary: C5 初始資料與預覽_
  - 要有人補：預覽裡實際看到那十一種的錄影與截圖，是驗證站的證據，不是這一筆的完成狀態
  - _偏離原計畫：`allowance` 的格式（`kind`、`value`、`why`）由廠主在任務留言裡給，不是查 `fac-verify` 得來。「跑了多久」沒有自己的元素，selector 用 `.container-row .container-meta`，它同時包住「站」，所以「站」也跟著被跳過。要分開要改 `ContainerCard.tsx`，不在這一筆範圍。_
