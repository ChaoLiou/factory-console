# 實作任務 — showcase-preview

- [x] 1. 展示版伺服器與起法
- [x] 1.1 寫 `scripts/showcase/serve.mjs` 與測試
  - 只用 `@hono/node-server` 與 `hono`，不新增依賴
  - 綁 `127.0.0.1`，埠預設 4871（`SHOWCASE_PORT` 可改），等於 4870 就非零退出
  - 只回 GET、HEAD，其他方法回 405 帶 `Allow`
  - 根目錄寫死 `dist/showcase`，不存在或埠被占用時印原因並非零退出
  - 可觀察完成狀態：`serve.test.mjs` 在暫存目錄驗到：GET 根路徑 200；POST、PUT、DELETE 都 405；`..` 路徑拿不到根之外的檔；根目錄不存在時非零退出；`SHOWCASE_PORT=4870` 非零退出；伺服器只綁 `127.0.0.1`。`npm test` 綠
  - _Requirements: 1.2, 1.5_
  - _Boundary: 展示版伺服器與起法_
- [x] 1.2 寫 `scripts/showcase/start.mjs` 與測試
  - 讀 `package.json` 的 `scripts`，沒有 `build:showcase` 就印一行並退出 0
  - 有就跑 `npm run build:showcase`，確認 `dist/showcase/index.html`，再不 `detached` 地起 `serve.mjs` 並 `unref()`，stdio 進 log
  - 最多等 10 秒 `http://127.0.0.1:4871/` 回應
  - 任何一步失敗都印原因並退出 0
  - 可觀察完成狀態：`start.test.mjs` 在暫存專案裡驗到：沒有 `build:showcase` 時退出 0 且 4871 沒有東西在聽；建置失敗退出 0；缺 `index.html` 退出 0；成功時退出 0 且 4871 回應首頁，測試結束收掉行程。`npm test` 綠
  - _Requirements: 1.1, 1.3, 1.4, 1.6, 4.2_
  - _Boundary: 展示版伺服器與起法_

- [ ] 2. 合約宣告
- [ ] 2.1 改 `.factory/contract.json` 的 `preview.up_command` 與 `preview.scenarios`
  - 改 `contract.json` 的 `preview.scenarios`：這一筆的任務內文要寫明這句，實作站才准改那一份
  - `up_command` 在 `npm run build` 之後、`npm start` 之前加 `node scripts/showcase/start.mjs`，用 `&&` 串
  - `scenarios` 加一條「展示版」：位址 `http://127.0.0.1:4871/`，列出產線地圖、站的抽屜、任務頁、動作紀錄頁與頂端列快照時間，`from` 是 `specs/showcase-preview/`
  - `preview.address`、`seed.ready_check` 不動
  - PR 內文的「給其他任務」那一節寫給 #1039 與 #1024：這一筆先合併進 main，#1039 合併 main，再重跑 #1024 的驗證
  - 可觀察完成狀態：`contract.json` 是合法 JSON；`preview.address` 仍是 `http://127.0.0.1:4870`；`up_command` 裡 `scripts/showcase/start.mjs` 出現在 `npm run build` 之後、`npm start` 之前；`scenarios` 有一條 `from` 為 `specs/showcase-preview/` 且 how 含 `4871`；PR 內文有「給其他任務」那一節。`npm test` 綠
  - 驗證站證據：合併 #1039 之後，4871 每個畫面頂端列的快照時間，以及產線地圖、站的抽屜、任務頁、動作紀錄頁沒有動作控制項。在 #1024 重跑時錄，不在這一筆的 PR 上
  - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.2, 3.3, 4.1, 4.3_
  - _Boundary: 合約宣告_

## 跟別的規格重疊

`push-spec.sh` 比對過 design 第 5 節的檔案清單，沒有重疊。Boundary 2 要等 Boundary 1：`up_command` 點名的 `scripts/showcase/start.mjs` 是 Boundary 1 新增的，開子任務時 `--blocked-by` 第 1 塊。
