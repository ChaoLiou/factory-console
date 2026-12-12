# 技術設計 — showcase-preview

## 1. Overview

預覽要多起一個展示版：把 `dist/showcase`（#1039 的 `build:showcase` 建出）用一支靜態伺服器供應在 `127.0.0.1:4871`，並在合約宣告登記怎麼打開它。一般預覽（4870）不動。

做法：`preview.up_command` 在 `npm run build` 之後、`npm start` 之前，多跑一支 `scripts/showcase/start.mjs`。它負責「有就建、建好就背景起伺服器、任何一步失敗都退出 0」，所以一般預覽不會被展示版拖垮。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 驗證站照 `preview.up_command` 起預覽，4871 也有展示版 | 改 `.factory/preview.sh`、`fac-verify`（共用零件） |
| 沒有 `build:showcase` 的 main 上行為跟現在一樣 | 新增依賴 |
| 展示版起不來，一般預覽照樣起來 | 改 `build:showcase` 或展示版前端（#1024） |
| `preview.sh down` 一起收掉 | 展示版上 GitHub Pages |

## 3. Boundary Commitments

| # | Boundary | 做什麼 | 順序 |
|---|---|---|---|
| 1 | 展示版伺服器與起法 | `scripts/showcase/serve.mjs`、`scripts/showcase/start.mjs` 與它們的測試 | 先 |
| 2 | 合約宣告 | `contract.json` 的 `preview.up_command` 與 `preview.scenarios` | 等 1 |

Boundary 2 的 `up_command` 點名 `scripts/showcase/start.mjs`，它是 Boundary 1 新增的，所以 2 `--blocked-by` 1（`fac-spec` 5.3 第四關）。

## 4. Architecture

```mermaid
flowchart LR
  V[驗證站] --> P[preview.sh up]
  P --> U[up_command]
  U --> B[npm run build]
  B --> S[start.mjs]
  S -->|有 build:showcase| BS[build:showcase]
  BS --> SV[serve.mjs 4871]
  S -->|退出 0| N[npm start 4870]
```

| 項目 | 說明 |
|---|---|
| 行程組 | `preview.sh` 用 `setsid` 起 `up_command`，整組是一個行程組。`start.mjs` 起的伺服器不另開行程組，所以 `preview.sh down` 的 `kill -TERM -- -pid` 一起收掉 |
| 等候 | `preview.sh` 只等 4870。`start.mjs` 在退出前最多等 10 秒讓 4871 回應，等不到只寫 log，仍退出 0 |
| 資安 | 靜態檔，不帶憑證、不連資料。綁 `127.0.0.1`，預覽本來就在一次性容器裡沒有發布 port |

## 5. File Structure Plan

| 檔案 | 動作 | Boundary |
|---|---|---|
| `scripts/showcase/serve.mjs` | 新增 | 1 |
| `scripts/showcase/start.mjs` | 新增 | 1 |
| `scripts/showcase/serve.test.mjs` | 新增 | 1 |
| `scripts/showcase/start.test.mjs` | 新增 | 1 |
| `.factory/contract.json` | 改 | 2 |

跟別的規格重疊的檔案由 `push-spec.sh` 比對，見最後一節。

## 6. Components & Interfaces

### 6.1 serve.mjs（Full Block：碰對外位址與請求方法）

| 項目 | 規定 |
|---|---|
| 依賴 | 只用已有的 `@hono/node-server`（`serve`、`serveStatic`）與 `hono` |
| 輸入 | 環境變數 `SHOWCASE_PORT`（預設 4871）；根目錄寫死 `dist/showcase`（相對於工作目錄） |
| 綁定 | `hostname: "127.0.0.1"`，寫死，不讀環境變數 |
| 方法 | 只回 `GET`、`HEAD`。其他方法回 405，帶 `Allow: GET, HEAD` |
| 路徑 | 只供應 `dist/showcase` 底下。含 `..` 的路徑由 `serveStatic` 擋；測試要驗 |
| 找不到 | 回 404，不 fallback 到別的目錄。根路徑回 `index.html` |
| `dist/showcase` 不存在 | 印一行原因到 stderr，非零退出 |
| 埠被占用 | 印一行原因到 stderr，非零退出，不重試 |
| 不使用 4870 | 若 `SHOWCASE_PORT` 等於 4870，非零退出 |

### 6.2 start.mjs（Full Block：它決定一般預覽會不會被拖垮）

| 步驟 | 行為 | 失敗時 |
|---|---|---|
| 1 | 讀 `package.json` 的 `scripts`，沒有 `build:showcase` 就印一行「沒有展示版，跳過」，退出 0 | — |
| 2 | 跑 `npm run build:showcase`，stdio 接到自己的（進 `preview.log`） | 印「展示版建置失敗」與退出碼，退出 0 |
| 3 | 確認 `dist/showcase/index.html` 在 | 不在就印原因，退出 0 |
| 4 | 起 `node scripts/showcase/serve.mjs`，不 `detached`，stdio 導到 `preview.log`，`unref()` | 起不來印原因，退出 0 |
| 5 | 最多等 10 秒 `http://127.0.0.1:4871/` 回應 | 逾時印原因，退出 0 |

**不變：start.mjs 永遠退出 0。** `up_command` 用 `&&` 串起來，非零會讓 `npm start` 不跑。

### 6.3 contract.json（Summary Only）

`preview.up_command` 在 `npm run build` 與 `npm start` 之間加 `node scripts/showcase/start.mjs`。`preview.address` 不動。`preview.scenarios` 加一條：名稱「展示版」，how 寫「位址 `http://127.0.0.1:4871/`，純靜態，開產線地圖、站的抽屜、任務頁、動作紀錄頁，每個畫面看頂端列的快照時間與有沒有動作控制項」，`from` 是 `specs/showcase-preview/`。

## 7. Data Models

沒有資料模型。唯一的輸入是 `dist/showcase`，它的格式是 #1018 `showcase-snapshot` 與 #1024 定的。

## 8. System Flows

1. 驗證站跑 `.factory/preview.sh up`，它 `setsid bash -c "<up_command>"`。
2. `npm ci`、`npm run build` 照舊。
3. `start.mjs`：有 `build:showcase` 就建，建好就背景起 `serve.mjs`，等 4871 回應，退出 0。
4. `npm start` 起一般預覽在 4870，`preview.sh` 等到它回應。
5. 驗證站先錄 4870，再開 4871 錄展示版。
6. `preview.sh down` 殺整個行程組，兩個伺服器一起收掉。

**頻率與成本（4.6）：** 沒有輪詢、沒有計時器。4871 只在驗證站開頁時被叫，一次讀一個靜態檔。`start.mjs` 的 10 秒等候是每次起預覽一次。所以不排請求預算的測試。

## 9. Testing Strategy

| 測試 | 驗什麼 |
|---|---|
| `serve.test.mjs` | 用暫存目錄當根：GET 根路徑回 200；POST、PUT、DELETE 回 405；`..` 路徑回 404 或 400，不回到根之外的檔；根目錄不存在時非零退出；`SHOWCASE_PORT=4870` 非零退出；只綁 `127.0.0.1` |
| `start.test.mjs` | 在暫存專案裡：沒有 `build:showcase` 退出 0 且沒有起伺服器；建置失敗退出 0；`dist/showcase/index.html` 缺退出 0；成功時 4871 回應。測試結束收掉起的行程 |
| 合約宣告 | `contract.json` 是合法 JSON；`preview.address` 仍是 4870；`up_command` 含 `scripts/showcase/start.mjs` 且順序在 `npm run build` 之後、`npm start` 之前；`scenarios` 有一條 `from` 是 `specs/showcase-preview/` |
| 驗證站證據 | 驗證站證據：合併 #1039 之後，在 4871 錄每個畫面頂端列的快照時間，以及產線地圖、站的抽屜、任務頁、動作紀錄頁沒有動作控制項。這一筆自己的 PR 在 main 上沒有 `build:showcase`，驗證站只會錄到一般預覽照舊 |

測試跑在 `commands.test`（`npm test`），所以 CI 擋得到。

## 10. Integration & Migration Notes

1. 這一筆先合併進 main（不新增依賴，沒有 `build:showcase` 時行為不變）。
2. #1039 合併 main，驗證站讀得到新的 `contract.json`。
3. 重跑 #1024 的驗證。

**給其他任務**（實作站不能在別的任務留言，寫在 PR 內文的「給其他任務」那一節，規格站收尾時列出）：給 #1039 與 #1024，說明上面三步。

## 11. Open Questions / Risks

| # | 風險 | 處理 |
|---|---|---|
| 1 | `build:showcase` 還沒進 main，`start.mjs` 的偵測靠 `package.json` 的 `scripts` 名字。#1039 若改了指令名，這一筆失效而且不會報錯 | 名字寫在 requirements 與這份設計。#1039 改名時要一起改 |
| 2 | `build:showcase` 的輸出若不在 `dist/showcase`，步驟 3 會跳過並寫 log | 同上 |
| 3 | 驗證站讀 main 還是 PR commit 的合約宣告是推測，見 requirements「沒有人答，照建議走」第 1 題 | 兩種情況都是先合併這一筆，再重跑 |

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| R1.1 | 6.2、6.3（Boundary 1、2） |
| R1.2 | 6.1（Boundary 1） |
| R1.3 | 6.2 步驟 1 |
| R1.4 | 6.2 步驟 2、3 |
| R1.5 | 6.1「不使用 4870」 |
| R1.6 | 6.2 步驟 2：建置沿用 `build:showcase`，這一筆不帶憑證；伺服器不讀環境變數裡的憑證 |
| R2.1 | 6.3（Boundary 2） |
| R2.2 | 6.3（Boundary 2） |
| R2.3 | 6.3（Boundary 2） |
| R3.1 | 6.2 步驟 5、第 8 節 |
| R3.2 | 6.3 的情境說明，加驗證站證據（第 9 節）；畫面本身是 #1024 的 |
| R3.3 | 同上 |
| R4.1 | 6.3：`preview.address` 與 `seed.ready_check` 不動 |
| R4.2 | 6.2「永遠退出 0」 |
| R4.3 | 第 4 節行程組 |

| 塊 | 對到的驗收條件 |
|---|---|
| 6.1 | R1.2、R1.5 |
| 6.2 | R1.1、R1.3、R1.4、R4.2 |
| 6.3 | R2.1、R2.2、R2.3、R4.1 |

## 跟別的規格重疊

`push-spec.sh` 比對過第 5 節的檔案清單，沒有跟其他還沒做完的規格重疊。
