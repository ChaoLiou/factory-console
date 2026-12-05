# 設計文件 — console-container

來源任務：#59。需求在 `requirements.md`，已核准（520b2f5），這一版沒有動它。

這是第二版。廠主回 design 那一題（#59 留言）：

> 頁面開著時，沒有容器也要定期問。廠主要的是「能看得到log就可以第一時間看出worker正在做甚麼」，工人起來要自己出現，不要重開頁面。

（Claude 代廠主，依「有重大問題再通知我 不然都用你建議的選項」。）改了兩處：輪詢分兩種間隔（C4 與第 4、8、9、11 節），列容器的間隔是 `CONTAINER_LIST_POLL_MS`。requirements 不動：R3 第 4 條寫的是容器不在跑了就停止重讀 **log**，列容器是另一件事。

## 1. Overview

詳細頁的「容器」那一塊現在只有一張寫著「在 #59」的卡（`src/web/detail/ContainerSlot.tsx`）。這一筆讓它有內容：server 用 Docker 的唯讀指令找出這筆任務的工人容器與最後 200 行 log，前端每隔幾秒重讀。詳細頁開著就一直問有沒有容器（工人起來會自己出現），有容器跑中時 log 讀得更勤。

動的地方：新的 `src/server/docker/`（讀 Docker、遮憑證）、`src/server/routes/` 多一條 GET、`src/shared/` 多型別與常數、`src/web/detail/ContainerSlot.tsx` 換成真的內容、`seed/` 多假容器。不動：按鈕、GitHub 事件、安全標頭、`SPEC.md`、`.factory/` 底下任何檔案（`contract.json` 除外，見 C5）。

名詞對照，避免與 requirements 混用：

| 詞 | 在這份設計的意思 |
|---|---|
| 容器 | 帶 `fac.task` 標籤的 Docker 容器。`.factory/run-worker.sh` 起它時貼 `fac.skill` 與 `fac.task` |
| 跑中、失敗 | requirements 的兩種狀態。對照表見 C1 |
| 最後一輪的結果 | 動作紀錄裡現在這一站最後一輪的結果。見 C4 |

---

## 2. Goals / Non-Goals

**Goals**

- 一筆任務的每個容器：名字、站、狀態、跑了多久、最後 200 行 log
- 只讀。server 只下三種 Docker 指令：`ps`、`inspect`、`logs`
- 瀏覽器只給任務編號，server 自己找容器
- log 在離開 server 之前遮掉像憑證的字串
- 預覽用假容器，不呼叫 Docker

**Non-Goals**

照 `requirements.md` 的「不包含」。這份設計另外不做：

- 跨請求的快取。每一次請求重新問 Docker
- 用 Docker 的 socket 或 HTTP API 直接連。見 C1
- 新依賴。不加 Docker 的 npm 套件，`package.json` 與 `package-lock.json` 不動
- 暫停頁面在背景分頁時的輪詢（兩種都是）。輪詢只在本機、一筆任務，成本小

---

## 3. Boundary Commitments

切成五塊，一塊一筆子任務。

| | Boundary | 一句話 | 深度 |
|---|---|---|---|
| C1 | 讀 Docker | 用 Docker 唯讀指令列出這筆任務的容器與最後 200 行 log | Full Block |
| C2 | 遮憑證 | 把 log 與錯誤原因裡像憑證的字串換掉 | Full Block |
| C3 | 路由與預覽來源 | 一條 GET，依 `source` 選真的 Docker 或 `seed/` | Full Block |
| C4 | 容器那一塊 | 取代 `ContainerSlot`：卡、log 區、輪詢、六種狀態 | Full Block |
| C5 | 初始資料與預覽 | `seed/containers.json`、`seed:verify` 涵蓋、容許清單 | Summary Only |

依賴順序：C1 → C2 → C3 → C4 → C5。

每一塊合併之後 CI 照樣綠，理由見第 10 節。

---

## 4. Architecture

```mermaid
flowchart LR
  B["瀏覽器 ContainerSlot"] -->|"GET 任務編號"| R["C3 路由"]
  R -->|"github 模式"| D["C1 讀 Docker"]
  R -->|"seed 模式"| S["seed/containers.json"]
  D --> M["C2 遮憑證"]
  S --> M
  M --> R
  R --> B
  D -->|"ps、inspect、logs"| K["本機 Docker"]
```

| 流程 | 說明 |
|---|---|
| 問 | 前端只送任務編號。server 在 Docker 上用 `fac.task` 標籤篩 |
| 讀 | 每一次請求問 Docker，不快取，不寫檔，不存狀態 |
| 遮 | 所有要交給瀏覽器的文字（log 與錯誤原因）都過 C2 |
| 畫 | 純文字。沒有 `dangerouslySetInnerHTML`，沒有 Markdown 轉換 |
| 輪詢 | 詳細頁開著就一直問。有容器跑中：每 3 秒，連 log 一起重讀。沒有跑中的：每 10 秒，通常只下 `ps`（沒有容器就沒有 `inspect` 與 `logs`） |

資安，這一筆碰了新的東西，所以寫清楚：

| 事 | 做法 |
|---|---|
| Docker 權限等於本機高權限 | 控制台不持有 Docker 憑證，用的是廠主筆電上 `docker` 指令本來就有的權限。**只在 server 端**，瀏覽器碰不到，連線位置不回給瀏覽器 |
| 指令注入 | 用 `execFile` 與 `spawn` 帶參數陣列，不經 shell。容器 id 只用 Docker 自己回的、而且合 `^[0-9a-f]{64}$` 的值，**不用瀏覽器給的任何字串** |
| 只准三種子指令 | 程式裡寫死 `ps`、`inspect`、`logs`。沒有一個函式接受「子指令」當參數 |
| 讀到別的容器 | 每一個容器 inspect 之後再驗一次 `fac.task` 等於請求的編號，不等就丟掉（R4 第 3 條） |
| log 裡的憑證 | C2 |
| log 是資料 | log 只進回應、只進畫面。不進 GitHub 事件，不進任何會被送到工人脈絡的地方 |
| 不變量 11 | 新路由掛在同一個 `guard` 之後，Host 不對就 403 |

---

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/shared/model.ts` | 改：新增 `ContainersResult`、`ContainerView`、`ContainerLog`、`LogLine` | C3 |
| `src/shared/container-rules.ts` | 新增：`CONTAINER_LOG_LINES = 200`、`CONTAINER_POLL_MS = 3000`（有跑中的）、`CONTAINER_LIST_POLL_MS = 10000`（沒有跑中的）、狀態文字 | C1 |
| `src/server/docker/docker.ts` | 新增：`listTaskContainers(task, run)`、`readLog(id, run)`、狀態對照 | C1 |
| `src/server/docker/docker.test.ts` | 新增 | C1 |
| `src/server/docker/mask.ts` | 新增：`maskSecrets(text)` | C2 |
| `src/server/docker/mask.test.ts` | 新增 | C2 |
| `src/server/docker/seed.ts` | 新增：讀 `seed/containers.json` | C3 |
| `src/server/routes/containers.ts` | 新增：`GET /api/tasks/:number/containers` | C3 |
| `src/server/routes/containers.test.ts` | 新增 | C3 |
| `src/server/app.ts`、`src/server/main.ts` | 改：掛路由，傳 `source` 與 seed 目錄與 `now` | C3 |
| `src/web/detail/ContainerSlot.tsx` | 改寫：取代空殼 | C4 |
| `src/web/detail/ContainerCard.tsx` | 新增：一個容器一張卡 | C4 |
| `src/web/detail/LogView.tsx` | 新增：log 區 | C4 |
| `src/web/detail/useContainers.ts` | 新增：讀與輪詢 | C4 |
| `src/web/detail/DetailPage.tsx` | 改：把 `task` 傳給 `ContainerSlot` | C4 |
| `src/web/api.ts` | 改：多一個取容器的函式 | C4 |
| 相關 `*.test.tsx` | 新增或改：`DetailPage` 原本預期「容器狀態與 log 在 #59」 | C4 |
| `seed/containers.json` | 新增：合成的容器與 log | C5 |
| `scripts/seed-verify.mjs` | 改：檢查涵蓋 | C5 |
| `.factory/contract.json` | 改：`allowance` 加兩項 | C5 |

`src/web/time.ts` 的 `formatTime` 已是絕對時間（UTC），log 的時間欄照用。

---

## 6. Components & Interfaces

### C1 讀 Docker — Full Block

為什麼用 `docker` 指令而不是連 socket：`.factory/run-worker.sh` 已經用它，廠主筆電上它一定在，認證與 `DOCKER_HOST` 設定它自己處理，不需要新依賴，也不需要控制台知道 socket 在哪。代價是每次請求起幾個子程序；單人本機、每 3 秒一次，可以接受。

```mermaid
flowchart TD
  A["任務編號"] --> B["docker ps -a<br/>篩 fac.task=編號"]
  B -- 失敗 --> E["unreadable 加原因"]
  B -- 成功 --> C["拿到 id 清單"]
  C --> D["docker inspect 全部 id"]
  D --> F{"標籤 fac.task 等於編號"}
  F -- 否 --> X["丟掉"]
  F -- 是 --> G{"對照成跑中或失敗"}
  G -- 都不是 --> Y["不列"]
  G -- 是 --> H["每個容器 docker logs 最後 200 行"]
```

介面：

| | |
|---|---|
| 函式 | `listTaskContainers(task: number, run: DockerRun): Promise<ContainersResult>` |
| `DockerRun` | 注入的函式：`(args: readonly string[], opts) => Promise<{ stdout, stderr, code }>`。預設用 `execFile("docker", args)`；測試給假的。**注入的目的是讓單元測試不需要 Docker** |
| 每次呼叫的上限 | 逾時 5 秒、輸出上限 8 MB。超過就當讀失敗，不當空 |
| 指令一 | `docker ps -a --no-trunc --filter label=fac.task=<編號> --format {{.ID}}`。編號是整數，由路由驗過 |
| 指令二 | `docker inspect <id> <id> …`，id 全部先驗過格式。輸出是 JSON 陣列 |
| 指令三 | 每個容器 `docker logs --timestamps --tail 200 <id>`，stdout 與 stderr 兩條都收 |
| 指令四 | 只在指令三回了滿 200 行時才有：`docker logs <id>` 只數換行，不存內容，上限 5 秒或 32 MB |

狀態對照（R1 第 8 條）。Docker 的原始狀態只在這一塊用，**不進回應**：

| Docker 回報 | 對照成 | 說明 |
|---|---|---|
| `running` 而且健康檢查不是 `unhealthy` | 跑中 | |
| `running` 而且健康檢查是 `unhealthy` | 失敗 | 「不健康」 |
| `restarting` | 失敗 | 一直重起不是正常 |
| `created`、`paused` | 跑中 | 沒有壞，只是還沒或暫停 |
| `exited` 或 `dead`，結束碼不是 0，或被 OOM 殺掉 | 失敗 | |
| `exited`，結束碼是 0 | 不列 | 跑完了。`--rm` 之下通常看不到它；看得到時也不是「在跑」 |

回應裡一個容器：

| 欄位 | 來源 |
|---|---|
| `name` | inspect 的 `Name`，去掉開頭的 `/` |
| `skill` | inspect 的 `Config.Labels["fac.skill"]`，沒有就是 `null` |
| `station` | `skill` 對照 `STATION_SKILL`（`src/server/line/table.ts`）；對不上是 `null`。對不上時畫面顯示 `skill` 原文 |
| `state` | 上面那張表 |
| `started_at` | inspect 的 `State.StartedAt`（ISO 8601）；`0001-01-01…` 或缺就是 `null` |
| `elapsed_s` | 以 server 的 `now()` 減 `started_at`，整數秒，最小 0；`started_at` 是 `null` 就是 `null` |
| `log` | 見下 |

`log`：

| 情況 | 回 |
|---|---|
| 讀得到 | `{ status: "ok", lines: LogLine[], total: number, total_exceeds: boolean }`。`lines` 最多 200 行，由舊到新；`total` 是已知行數；`total_exceeds` 為真表示指令四碰到上限，真正的行數更多 |
| 讀不到 | `{ status: "unreadable", reason: string }`。`reason` 過 C2 |
| 沒有輸出 | `{ status: "ok", lines: [], total: 0, total_exceeds: false }`。畫面寫「還沒有輸出」 |

`LogLine`：`{ at: string | null, text: string }`。`at` 是 `--timestamps` 行首的時間，轉成 ISO 8601；解不出來就是 `null`，整行當 `text`。

stdout 與 stderr 是兩條分開的串流，順序在 pipe 裡已經丟了。這裡依行首時間合併，**時間相同的 stdout 在前**，結果每次一樣。這是近似，不是 Docker 原本的順序，列進第 11 節第 3 題。

邊界條件：

| 情況 | 行為 |
|---|---|
| `docker` 指令不存在（`ENOENT`） | `unreadable`，原因寫「找不到 docker 指令」 |
| Docker 沒開（指令二、一回非 0，stderr 帶 `Cannot connect`） | `unreadable`，原因寫「連不上 Docker」加 stderr 第一行（過 C2、截 200 字元） |
| 逾時、輸出超過上限 | `unreadable`，原因寫「Docker 沒有及時回應」或「Docker 的輸出太大」 |
| inspect 輸出不是 JSON、不是陣列 | `unreadable`，原因寫「看不懂 Docker 的回應」 |
| 指令一回空 | `{ status: "ok", containers: [] }` |
| 某一個 id 在指令一與指令二之間消失（`--rm`） | inspect 會少回它；少了就不列。**不當錯誤** |
| 某一個容器的 log 失敗 | 只標那一個容器的 `log`，其他照列（R5 第 6 條） |
| 容器標籤 `fac.task` 與請求的編號不符 | 丟掉（R4 第 3 條） |
| 一行超過 20,000 字元 | 在 server 截斷，後面加「…（已截斷）」。避免一行撐大回應 |
| log 裡有 ANSI 控制碼 | 在 server 去掉，只留文字 |

### C2 遮憑證 — Full Block

介面：`maskSecrets(text: string): string`。純函式。

要遮的（來源：工人環境真的有的兩把權杖，加 `scripts/check-secrets.mjs` 掃的那一組）：

| 樣式 | 例子 | 換成 |
|---|---|---|
| GitHub 權杖 | `ghp_`、`gho_`、`ghu_`、`ghs_`、`ghr_`、`github_pat_` 開頭加英數底線 | `[已遮]` |
| Claude 權杖 | `sk-ant-` 開頭，以及 `CLAUDE_CODE_OAUTH_TOKEN` 的值 | `[已遮]` |
| 環境變數寫法 | `GH_TOKEN=…`、`CLAUDE_CODE_OAUTH_TOKEN=…`、`GITHUB_TOKEN=…`，到空白為止 | 變數名留著，值換成 `[已遮]` |
| `Authorization` 標頭 | `Bearer …`、`token …` 後面那一段 | 前綴留著，值換成 `[已遮]` |

做法：

| 規則 | 為什麼 |
|---|---|
| 遮不到的寧可多遮 | 憑證漏出去比一行文字少了幾個字糟得多。誤遮看得出來（有「[已遮]」），漏遮看不出來 |
| 先遮再截斷再交出去 | 先截斷可能把一個權杖切成兩半，後半沒有前綴就遮不到 |
| 長度不洩漏 | 換成固定的 `[已遮]`，不留原長度 |
| 不遮只有前綴沒有後面的字 | `ghp_` 單獨出現是文字，不是憑證。門檻：前綴後面至少 20 個英數字元 |

這一塊是**第二道防線**。第一道是工人環境：生產密鑰本來就不進工人的執行層（`.factory/security.md` 3.5）。第三道是 CI 的 `check:secrets`，掃建置輸出，不掃執行時的 log，所以它擋不到這裡。

### C3 路由與預覽來源 — Full Block

介面：

| | |
|---|---|
| 路徑 | `GET /api/tasks/:number/containers` |
| 參數 | `number`：`^\d+$` 才收，否則 400「任務編號不合法」。**沒有別的參數**，query 字串一律忽略 |
| 回應 | `ContainersResult`，見第 7 節 |
| 狀態碼 | 200：`ok` 或 `unreadable` 都是 200。「讀不到 Docker」是這一塊的內容，不是請求失敗，畫面才畫得出「讀不到不等於沒有」。400：編號不合法 |
| 需要 GitHub 憑證嗎 | **不需要**（R6 第 5 條）。這條路由不依賴 `reader`，沒有憑證也註冊 |
| 方法 | 只有 GET。沒有 POST、PUT、DELETE |
| 快取 | 回應帶 `Cache-Control: no-store` |

依 `source`：

| `source` | 做法 |
|---|---|
| `github` | 呼叫 C1 的 `listTaskContainers` |
| `seed` | 讀 `seed/containers.json`，同一個 `ContainersResult` 形狀，**不呼叫 Docker**（R7 第 1 條）。檔案不在或壞掉回 `unreadable`，原因寫「初始資料讀不到」 |

兩個來源出來的文字都過 C2。seed 也過，這樣預覽驗得到遮憑證（R7 第 3 條）。

不新增任何會送 GitHub 事件的東西：路由裡沒有 `events`，測試確認沒呼叫它（R2 第 3 條）。

`now`：用 `AppOptions.now`，沒給就用系統時間。seed 模式有固定的 `now`，所以預覽的「跑了多久」是固定的。

### C4 容器那一塊 — Full Block

位置：詳細頁最後一塊，照 #58 留的，不動 `DetailPage` 的順序。方案：`ui/container.html`。

元件：

| 元件 | 做什麼 |
|---|---|
| `ContainerSlot` | 區塊本身：`Heading`、來源說明、依狀態選內容 |
| `ContainerCard` | 一個容器一張卡：名稱、站、狀態、跑了多久、log |
| `LogView` | log 區 |
| `useContainers(number, running)` | 讀與輪詢 |

由上而下：

| 區 | 內容 | 對到 |
|---|---|---|
| 標題 | 主標題「容器」，副標題「沒有容器在跑」、「N 個容器在跑」或「讀不到 Docker」 | R5 第 1 條，已定的事第 4 條 |
| 來源說明 | 一行「來自 Docker，不是 GitHub」 | R2 第 5 條 |
| 卡（每個容器一張） | 一列：圖示加狀態文字、名稱、站、跑了多久。下面是 log 區 | R1 第 4、5、9 條 |
| 沒有容器 | 灰色「–」加「沒有容器在跑」，說明跑完的容器不留 log；有最後一輪的結果就再帶一行 | R1 第 6、10 條 |
| 讀不到 Docker | 紅色「!」加「讀不到 Docker」加原因，一句「這不等於沒有容器在跑」 | R5 第 5、8 條 |

每一個畫面上的欄位從哪來（第 4.4 條）：

| 畫面上的欄位 | 它在畫面那一側從哪拿 | 已有嗎 |
|---|---|---|
| 副標題的數量 | `ContainersResult.containers.length`，只數 `state` 為跑中的 | 新增，C3 |
| 狀態（圖示、文字） | `ContainerView.state` | 新增，C3 |
| 名稱 | `ContainerView.name` | 新增，C3 |
| 站 | `ContainerView.station`（`Station` 型別，已有），`null` 時用 `ContainerView.skill` | `Station` 已有，其餘新增 |
| 跑了多久 | `ContainerView.elapsed_s`；`null` 顯示「沒有」 | 新增，C3 |
| log 行 | `ContainerView.log.lines[]` 的 `at` 與 `text`；`at` 用 `formatTime`（`src/web/time.ts`，已有） | `formatTime` 已有，其餘新增 |
| 「只顯示最後 200 行，共 N 行」 | `log.total`、`log.total_exceeds`、常數 `CONTAINER_LOG_LINES` | 新增，C1 與 C3 |
| log 讀不到的原因 | `log.reason`（`log.status` 為 `unreadable`） | 新增，C3 |
| 「讀不到 Docker」與原因 | `ContainersResult.status` 與 `reason` | 新增，C3 |
| 最後一輪的結果 | `Task.line.stations[]`（`StationView.current` 為真的那一站）的 `trace.rounds` 最後一個的 `result` 與 `started_at`；`Task.line` 與 `TraceRound` 已有，**不需要新欄位，也不打新 API** | 已有 |

最後一輪的結果的取法：現在所在的那一站（`line.stations` 裡 `current` 為真的那一個）。`trace` 是 `null`、沒有任何一站是現在、或最後一輪的 `result` 是 `other`，就**不顯示這一行**（R1 第 10 條與其後說明：沒有這一站的輪時不寫成功也不寫失敗；`other` 既不是成功也不是失敗，同樣不寫）。

規則：

| 項目 | 做法 |
|---|---|
| 狀態圖示 | 跑中是藍色 ▶，失敗是紅色 ✕，沒有容器是灰色 –，讀不到是紅色 !。**圖示、顏色、文字三樣都有**。亮暗兩種模式都用 Mantine 主題色，不寫死色碼 |
| 失敗與讀不到 | 都是紅色，**所以靠形狀與文字區分**：✕「失敗」與 !「讀不到 Docker」 |
| log 區 | 高度固定、自己捲動；換行用 `white-space: pre-wrap` 加 `overflow-wrap: anywhere`；字型等寬。每行：時間欄加文字欄，時間欄沒有就空著 |
| 純文字 | 每一行是一個文字節點，沒有 `dangerouslySetInnerHTML`，沒有 Markdown。`<script>` 字樣原樣顯示 |
| 往上捲不被拉回 | 重讀之後，只有在「重讀之前使用者就貼在最下面」時才捲到最下面；否則保持原本的 `scrollTop`。貼在最下面的判斷容許 8 像素 |
| 輪詢 | 詳細頁開著就一直問，**下一次的間隔看上一次的結果**：至少一個容器是跑中，3 秒（`CONTAINER_POLL_MS`，R3 第 3 條）；沒有跑中的（零個容器、只剩失敗的、讀不到 Docker），10 秒（`CONTAINER_LIST_POLL_MS`）。工人在頁面開著時才起來，下一次問就會看到，畫面自己出現，不用重開。元件卸載就清掉計時器，**不留下沒有人看的請求** |
| 沒有跑中時 log 不勤讀 | 沒有跑中的容器，就不再每 3 秒重讀 log（R3 第 4 條）。零個容器時 server 只下 `ps`，沒有 log 可讀；只剩失敗的容器時，每 10 秒讀一次，是為了讓它重起時看得到，不是為了看新行 |
| 輪詢中失敗 | 下一次讀失敗時，保留上一次的畫面並在標題下標「讀不到 Docker」，**不把舊的當新的**，不清成「沒有容器」 |
| 一筆任務之間切換 | 換任務編號就清掉狀態重讀。舊任務的回應晚到，丟掉 |
| 第一次讀之前 | 寫「正在讀容器」。不寫「沒有容器」 |
| 按鈕 | **沒有。** 六種狀態都沒有（R2 第 2 條）。log 區可以捲、可以選取文字，這不是按鈕 |
| 沒有 GitHub 憑證 | 照樣顯示（R6 第 5 條） |
| 其他區塊 | 容器讀失敗不影響詳細頁別的區塊（R5 第 7 條）：它是自己的元件，自己的錯誤狀態，不丟例外往外 |

### C5 初始資料與預覽 — Summary Only

`seed/containers.json`：以任務編號為鍵，值是 `ContainersResult`。合成的，不從真實容器複製；容器名稱用 `fac-<站>-<編號>-<時分秒>` 的格式但數字是編的。`started_at` 與 log 的時間寫死，配合 `seed/now.txt`，所以 server 算出來的 `elapsed_s` 每次一樣。

涵蓋（R7 第 2、3、4 條）：

| # | 情況 | 對到 |
|---|---|---|
| 1 | 一筆任務，一個跑中的容器 | R7 第 2 條 |
| 2 | 一筆任務，兩個容器同時跑（審查與驗證） | R7 第 2 條，R1 第 5 條 |
| 3 | 一筆任務，沒有容器（鍵不存在或 `containers` 為空） | R7 第 2 條，R1 第 6 條 |
| 4 | 容器 log 還是空的 | R7 第 2 條，R3 第 9 條 |
| 5 | log 超過 200 行 | R7 第 3 條，R3 第 2 條 |
| 6 | 很長的一行 | R7 第 3 條，R3 第 6 條 |
| 7 | 含 `<script>` 字樣的一行 | R7 第 3 條，R3 第 5 條 |
| 8 | 含像憑證字串的一行 | R7 第 3 條，R4 第 4 條 |
| 9 | 讀不到 Docker | R7 第 4 條，R5 第 5 條 |
| 10 | 容器有，但 log 讀不到 | R7 第 4 條，R5 第 6 條 |
| 11 | 一個失敗的容器 | R1 第 8 條 |

「沒有容器」那一種要有最後一輪的結果：掛在 `seed/traces/` 已有的任務上，不新增動作紀錄檔。哪一筆任務有哪一種，在 `seed/containers.json` 旁的 `seed:verify` 檢查裡驗。

**含像憑證字串的那一行不能真的寫成像憑證的字**：`scripts/check-secrets.mjs` 掃的是 `dist/`，`seed/` 不在其中，但為了不讓任何人（含推送掃描）誤判，seed 裡寫「拆開」的樣子，在 `seed/containers.json` 載入時由 server 拼回來（例如前綴與後半兩個欄位）。實作時選一種，要求：檔案本身 grep 不到完整的像憑證字串。

`scripts/seed-verify.mjs` 多檢查：`seed/containers.json` 存在、上面十一種各至少一筆、沒有檔案含 `/home/` 或完整的像憑證字串。

`.factory/contract.json` 的 `allowance` 加兩項（R7 第 5 條）：「跑了多久」與 log 的時間欄。`allowance_why` 同步改寫。這是 `contract.json`，不是共用層的檔案。

---

## 7. Data Models

型別寫在 `src/shared/model.ts`，server 與前端共用。

| 模型 | 欄位 |
|---|---|
| `ContainersResult` | 兩種：`{ status: "ok", containers: ContainerView[] }` 或 `{ status: "unreadable", reason: string }` |
| `ContainerView` | `name`、`skill: string \| null`、`station: Station \| null`、`state: "running" \| "failed"`、`started_at: string \| null`、`elapsed_s: number \| null`、`log: ContainerLog` |
| `ContainerLog` | 兩種：`{ status: "ok", lines: LogLine[], total: number, total_exceeds: boolean }` 或 `{ status: "unreadable", reason: string }` |
| `LogLine` | `at: string \| null`、`text: string` |

不放進型別的東西：容器 id、映像、連接埠、資源用量、重啟次數、Docker 的原始狀態字串（R1 第 8 條）、標籤的其他項目、環境變數。**容器 id 不回給瀏覽器**：它沒有用處，而且是「指名容器」的一個把手（R4 第 2 條）。

`containers` 依 `started_at` 由舊到新；`null` 排最後；同時間依 `name`。結果每次一樣。

---

## 8. System Flows

```mermaid
sequenceDiagram
  participant B as 瀏覽器
  participant S as server
  participant D as docker 指令
  B->>S: GET 任務編號的容器
  S->>D: ps，篩 fac.task
  D-->>S: id 清單
  S->>D: inspect 全部 id
  D-->>S: 狀態與標籤
  S->>D: logs 最後 200 行，每個容器一次
  D-->>S: log
  S->>S: 遮憑證、對照狀態
  S-->>B: ContainersResult
  B->>B: 有跑中的 3 秒後再問，沒有跑中的 10 秒後再問
```

| 步驟 | 說明 |
|---|---|
| 問 | 一個請求最多起 `2 + 容器數 + 滿 200 行的容器數` 個子程序。一筆任務通常一到兩個容器。沒有容器時只有 `ps` 一個 |
| 遮 | 回應離開 server 之前 |
| 再問 | 瀏覽器自己排。沒有伺服端推送 |

---

## 9. Testing Strategy

| 層 | 驗什麼 |
|---|---|
| C1 單元（假的 `DockerRun`） | ps 空、ps 失敗（`ENOENT`、連不上、逾時、輸出超限）、inspect 不是 JSON；狀態對照表每一列；標籤不符的丟掉；`--rm` 造成 id 在 inspect 少回；log 剛好 200 行、199 行、超過 200 行；指令四碰上限；單行超過 20,000 字元；ANSI 控制碼；stdout 與 stderr 時間相同的順序；沒有輸出 |
| C1 零個容器 | `ps` 回空時，假的 `DockerRun` 只被呼叫一次（沒有 `inspect`、沒有 `logs`） |
| C1 指令只讀 | 假的 `DockerRun` 記下每一次的參數，確認第一個非旗標的參數只出現 `ps`、`inspect`、`logs`，而且 id 都合 `^[0-9a-f]{64}$` |
| C2 單元 | 每一種樣式；前綴後面不夠 20 字元不遮；一個權杖被換行切開；同一行兩個；沒有東西可遮時原樣；遮完再遮一次結果不變 |
| C3 | 編號不合法 400；`ENOENT` 是 200 且 `unreadable`；沒有 `reader` 也能回；seed 模式不呼叫 `DockerRun`；Host 不對 403；`Cache-Control: no-store`；沒有 POST；請求帶了 `?name=` 等額外參數時回應不變；沒呼叫 `events` |
| C4 元件測試 | 六種狀態；零個容器；兩個容器；log 空；超過 200 行的標示；`<script>` 以文字出現；很長的一行不撐寬（容器有 `overflow-wrap`）；沒有 `button` 元素；失敗與讀不到都有圖示加文字；輪詢（用假計時器）：有跑中時每 3 秒再讀；沒有跑中時每 10 秒再讀；沒有容器時讀到新起來的跑中容器，畫面自己出現而且改成 3 秒；跑中的結束後改回 10 秒；卸載後不再讀；輪詢失敗保留舊畫面並標出來；換任務丟掉晚到的回應；最後一輪的結果：有、`other`、沒有動作紀錄、沒有現在的站 |
| C5 | `npm run seed:verify` 涵蓋十一種 |
| 全部 | `npm test`、`npm run build`、`npm run check:secrets` |
| 證據 | 驗證站錄影：開 #103 之類有容器的任務，看跑中與 log 往上捲、切暗色模式、開沒有容器的任務、開讀不到 Docker 的任務。**要真瀏覽器才看得到的那一半（往上捲不被拉回、暗色模式下圖示加文字、log 區固定高度不推開按鈕）由驗證站錄，不是實作站的完成狀態** |

SPEC.md 不變量：

| 不變量 | 這一筆 |
|---|---|
| 1、2、11 | 沒有動綁定與標頭；新路由在 `guard` 之後；瀏覽器沒有任何憑證 |
| 3、10 | 沒有新按鈕 |
| 4 | 容器那一塊不是 GitHub 與 repo 的狀態，廠主決定不改它。其他部分每次請求重讀 |
| 5 | 沒有新按鈕 |
| 6、7、8、9 | 沒有動到 |

---

## 10. Integration & Migration Notes

上線順序就是依賴順序，每一塊合併後 CI 的樣子：

| 合併到 | CI | 理由 |
|---|---|---|
| C1 | 綠 | 只新增函式、常數與測試，沒有人呼叫它 |
| C2 | 綠 | 只新增純函式與測試 |
| C3 | 綠 | 新增路由與型別。`seed/containers.json` 還沒有，seed 模式回 `unreadable`（原因「初始資料讀不到」）。**沒有前端呼叫它，所以預覽畫面照舊** |
| C4 | 綠 | 取代空殼。元件測試自己組資料，不靠 `seed/`。原本預期「容器狀態與 log 在 #59」的測試隨著改 |
| C5 | 綠 | 新增初始資料與檢查。C4 的測試不能依賴它 |

沒有資料遷移。沒有新依賴。

和 `.factory/run-worker.sh` 的關係：這一筆**依賴它貼的兩個標籤**（`fac.skill`、`fac.task`）與容器名稱格式，但不改它。它改了標籤名稱，C1 會找不到容器、畫面會說「沒有容器在跑」。這個風險列在第 11 節第 4 題。

和 #58（`console-pipeline`）：它已經合併並留下 `ContainerSlot` 的位置。C4 只改那個檔案與 `DetailPage.tsx` 的一行傳參數，不改別的區塊。

---

## 11. Open Questions / Risks

| # | 題 | 設計暫定 | 影響 |
|---|---|---|---|
| 1 | 頁面開著時工人才起來，畫面要不要自己出現 | **要**（廠主已回）。沒有跑中的容器時每 10 秒問一次，只下 `ps`；有跑中的 3 秒一次連 log。R3 第 4 條不動：它停的是頻繁讀 log | 10 秒是我定的，廠主可改。工人起來到畫面出現最多慢 10 秒 |
| 10 | 只剩失敗的容器時，每 10 秒仍讀它的 log | 照讀。失敗的容器 log 最有用，而 `--rm` 下它通常很快消失 | 多幾個 `docker logs` 子程序；單人本機可接受 |
| 2 | 「這一站最後一輪的結果」的「這一站」 | 取任務現在所在的那一站（`StationView.current`）。requirements 沒有指名 | 任務在等廠主、沒有「現在的站」時不顯示這一行 |
| 3 | stdout 與 stderr 的先後 | 依 `--timestamps` 合併，時間相同 stdout 在前。是近似 | 同一毫秒的兩行可能顛倒；對看工人在做什麼影響很小 |
| 4 | 依賴 `.factory/run-worker.sh` 的兩個標籤與 `--rm` | 標籤改名時 C1 找不到容器。C1 測試用假資料，不會發現 | 共用檔案改了，這一塊會靜靜變成「沒有容器」。監控站或外迴圈要看得到。不在這一筆處理 |
| 5 | Docker 指令的路徑與環境 | 用 `PATH` 上的 `docker`，繼承 server 的環境（`DOCKER_HOST` 等） | 廠主用不尋常的 Docker 設定（遠端、context）時可能連錯；那是他自己的設定 |
| 6 | 逾時 5 秒與輸出上限 8 MB、單行 20,000 字元、數行數 32 MB 是我定的 | 照 requirements 沒有指定 | 太緊會把慢的 Docker 當讀失敗；太鬆會拖慢請求。廠主可改數字 |
| 7 | `contract.json` 的 `allowance` 格式 | 目前是空陣列，沒有範例。C5 照 `fac-verify` 與 `.factory/` 的說明寫 | 寫錯格式驗證站可能不認。實作站先查格式；查不到就回報，不猜 |
| 8 | 遮憑證只認已知樣式 | 見 C2 | 工人 log 裡出現別種格式的祕密（例如一般 API 金鑰）不會被遮。工人環境本來只有那兩把權杖 |
| 9 | `docs/tech-spec.md` 的目錄表與資料模型沒有 `src/server/docker/` 與 `ContainersResult` | 實作時順手加兩列（它是產品自己的文件） | 沒加不影響執行，只是文件落後 |

風險：

- **Docker 權限等於本機的高權限。** 這一筆讓控制台的 server 能下 `docker` 指令。已限制為三個唯讀子指令、不經 shell、id 只用 Docker 自己回的值。**但「server 程式碼寫錯，變成能下任何 docker 指令」的後果比別的路由重**，所以 C1 是 Full Block，審查站應逐行讀，而且測試有一條專門斷言子指令只有那三個。
- log 裡可能有終端使用者寫的字（任務內文）。顯示是純文字，只給螢幕前的廠主；不進 GitHub 事件，不進工人的脈絡（R4 第 5、6 條）。
- log 顯示就是暴露給螢幕前的人。控制台只在 `127.0.0.1`、只有廠主看，所以接受；遮憑證是額外的一層，不是唯一的一層。

### 要廠主回答

| | 還沒決定的事 | 這一版寫成什麼 | 廠主要做什麼 |
|---|---|---|---|
無。上一版的那一題廠主已回（見最上面），這一版照它寫。10 秒這個數字是暫定值，列在第 11 節第 1 題。

**這一道沒有要工廠共用層（`fac-*`、`.factory/` 底下除了 `contract.json`、`checks.json` 以外的檔案）改動的東西。** `.factory/run-worker.sh` 與 `dispatch.py` 不動。

---

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1 第 1、2、3 條 | C1（篩選與再驗標籤）、C3 |
| R1 第 4 條 | C1（欄位）、C4（畫） |
| R1 第 5 條 | C1、C4 |
| R1 第 6 條 | C4 |
| R1 第 7 條 | C4（只換 `ContainerSlot`，不動首頁與產線圖） |
| R1 第 8 條 | C1（狀態對照）、C4 |
| R1 第 9 條 | C4 |
| R1 第 10 條 | C4（取自 `Task.line`） |
| R2 第 1 條 | C1（只有三個唯讀子指令） |
| R2 第 2 條 | C4 |
| R2 第 3 條 | C3（沒有 `events`） |
| R2 第 4 條 | C3（不快取，`no-store`） |
| R2 第 5 條 | C4 |
| R3 第 1 條 | C1 |
| R3 第 2 條 | C1（`total`、`total_exceeds`）、C4 |
| R3 第 3 條 | C4（有跑中的，3 秒） |
| R3 第 4 條 | C4（沒有跑中的，不再頻繁讀 log；只每 10 秒列容器） |
| R3 第 5、6、7、8、9 條 | C4 |
| R4 第 1 條 | C1、C3（只在 server） |
| R4 第 2 條 | C3（只收編號）、第 7 節（不回容器 id） |
| R4 第 3 條 | C1（再驗標籤）、C3 |
| R4 第 4 條 | C2 |
| R4 第 5 條 | C3（沒有 `events`，不外送） |
| R4 第 6 條 | C4（純文字）、C3 |
| R4 第 7 條 | C3（掛在 `guard` 之後） |
| R4 第 8 條 | C3（不回連線位置）、第 7 節 |
| R5 第 1、2、3、4 條 | C4 |
| R5 第 5 條 | C1（`unreadable` 與原因）、C4 |
| R5 第 6 條 | C1（每個容器各自的 `log`）、C4 |
| R5 第 7、8 條 | C4 |
| R6 第 1 條 | C3、C4（沒有新按鈕、沒有改標頭）。第 9 節那張表 |
| R6 第 2 條 | C3（不動 `guard.ts`） |
| R6 第 3 條 | C4（不存 `localStorage`） |
| R6 第 4 條 | C4（沒有按鈕） |
| R6 第 5 條 | C3（不依賴 `reader`） |
| R6 第 6 條 | C1 到 C5 各自的測試與建置 |
| R7 第 1 條 | C3 |
| R7 第 2、3、4 條 | C5 |
| R7 第 5 條 | C5（`allowance`） |

反過來看，每一塊都對得到驗收條件：C1（R1 第 1 至 5、8 條、R2 第 1 條、R3 第 1、2 條、R4 第 1、3 條、R5 第 5、6 條）、C2（R4 第 4 條）、C3（R2 第 3、4 條、R4 第 2、5、7、8 條、R6 第 2、5 條、R7 第 1 條）、C4（R1 第 6 至 10 條、R2 第 2、5 條、R3 第 3 至 9 條、R5、R6 第 3、4 條）、C5（R7 第 2 至 5 條）。沒有塊對不到條件。
