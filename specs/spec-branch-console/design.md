# 設計文件 — spec-branch-console

## 1. Overview

控制台讀規格時，把還沒合併的 `spec/<n>` 分支上、`issue` 等於 `<n>` 的功能疊在預設分支那一版上面。核准、退回、改檔案三個寫入動作改成 commit 到那個功能所在的 `spec/<n>`，沒有分支就從預設分支開。「分支算不算已合併」的判斷只寫一處，讀與寫共用。

沒有畫面改動。`SpecFeature` 與 `SpecSummary` 的形狀不變。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 讀得到寫到一半的規格 | 合併規格 PR、開規格 PR（派工） |
| 核准與退回落在 `spec/<n>`，不 commit 到預設分支 | 改派工、腳手架的檔案 |
| 讀與寫對「已合併」的判法一致 | 畫面標出規格來自哪條分支 |
| 核准規則維持：只改那一道、前一道已核准 | 核准帶廠主原話（requirements 待答 #2，照建議不帶） |

## 3. Boundary Commitments

| 塊 | 內容 |
|---|---|
| B-A 分支判定 | 一個函式：給任務編號，回 `spec/<n>` 是「不存在」、「已合併」、還是「未合併」，以及預設分支名與兩邊的 head sha |
| B-B 讀 | `github.ts` 的 `listSpecFiles` 與 `listSpecFilesLight` 把未合併分支疊上預設分支；`SpecFile` 多一個 `ref` |
| B-C 寫 | `commitFile` 改落在 `spec/<n>`；`specs.ts` 的三個動作把 `issue` 與 `ref` 傳進去 |

依賴：B-B、B-C 都用 B-A。B-A 先做。

## 4. Architecture

```mermaid
flowchart LR
  A[B-A 分支判定] --> B[B-B 讀：疊分支]
  A --> C[B-C 寫：commit 到分支]
  B --> D[specs.ts 讀]
  D --> C
```

| 節點 | 說明 |
|---|---|
| B-A | `src/server/source/spec-branch.ts`，只收一個 `request` 函式，所以 `github.ts`（`get`）與 `writer.ts`（`ctx.request`）都能用 |
| B-B | 輸出還是 `SpecFile[]`，下游（`light-read.ts`、`read.ts`、`cached.ts`、`seed.ts`）不用改 |
| B-C | 寫之前先重讀分支上那個檔的 sha，跟現在一樣是樂觀鎖，只是對象換成分支 |

「已合併」的判法：`GET compare/{預設分支}...{分支}` 的 `ahead_by` 是 0。等於派工 `spec_branch_ref` 的 `merge-base --is-ancestor`（requirements 待答 #1，照建議）。

## 5. File Structure Plan

| 檔案 | 動作 |
|---|---|
| `src/server/source/spec-branch.ts` | 新增。B-A |
| `src/server/source/types.ts` | `SpecFile` 加 `ref?: string`；`listSpecFiles` 的註解改成「預設分支，疊上未合併的 spec 分支」 |
| `src/server/source/github.ts` | B-B。新增疊分支的邏輯與一份以兩個 sha 為鍵的比較結果記憶；檔頭「沒有模組層級的快取」那句補一句例外 |
| `src/server/events/writer.ts` | B-C。`commitFile` 改簽名 |
| `src/server/specs/specs.ts` | B-C。三個動作與 `recheck` 改傳 `issue`、`ref` |
| `src/server/source/spec-branch.test.ts`、`github.test.ts`、`events/writer.test.ts`、`specs/specs.test.ts` | 測試 |

不動：`cached.ts`、`seed.ts`、`light-read.ts`、`routes/*`、前端。`SpecFile` 多出的欄位原樣穿過它們。

## 6. Components & Interfaces

### B-A 分支判定（Full Block）

```
type SpecBranchState =
  | { kind: "absent"; defaultBranch: string; defaultSha: string }
  | { kind: "merged"; defaultBranch: string; defaultSha: string; sha: string }
  | { kind: "unmerged"; defaultBranch: string; defaultSha: string; sha: string }

locateSpecBranch(request, issue): Promise<SpecBranchState>
isSpecBranchName(name): number | null     // /^spec\/(\d+)$/
```

| 情況 | 結果 |
|---|---|
| `GET branches/spec/<n>` 回 404 | `absent` |
| 其他錯誤 | 丟出去，不吞（AC 1.6、2.8） |
| 存在，`compare` 的 `ahead_by` 是 0 | `merged` |
| 存在，`ahead_by` 大於 0 | `unmerged` |

預設分支名與 head sha 由同一支函式讀，`commitFile` 不再自己讀一次。

### B-B 讀（Full Block）

`listSpecFiles` 與 `listSpecFilesLight` 共用一條路：

1. 讀預設分支的檔案，照現在。
2. `GET branches` 分頁列出全部，只留名字符合 `spec/<數字>` 的。列失敗就丟例外（AC 1.6）。
3. 每一條用 B-A 的比較判已合併與否，只留未合併的。
4. 每一條未合併分支讀 `git/trees/{sha}?recursive`，只取 `specs/` 底下。**跟預設分支同一路徑、同一 blob sha 的不要**：那是從預設分支繼承來的，不是這條分支寫的。剩下的依功能分組。
5. 每一組讀它的 `spec.json`（sha 在 `known` 裡就不再讀內容），**`issue` 等於分支編號的才算這條分支的功能**。不等於的丟掉：分支開出之後預設分支又前進了，分支上舊的副本不該蓋掉預設分支。
6. 這條分支的功能，整個目錄的檔案換掉預設分支同名功能的檔案，每個 `SpecFile` 帶 `ref: "spec/<n>"`。
7. 同一個功能出現在兩條以上未合併分支：兩條都不挑，該功能的檔案全拿掉，只放一個 `spec.json`，內容是空字串、sha 是固定的 `conflict:<功能名>`。`parseSpecJson` 讀不懂它，`listSpecs` 顯示讀不懂，`recheck` 與 `editSpecFile` 不送（AC 1.5）。

| 欄位 | 從哪來 |
|---|---|
| `SpecFile.ref` | 新增，`SpecFile` 型別（`types.ts`）。沒有＝預設分支 |
| 其餘欄位 | 既有 `SpecFile.path`、`content`、`sha` |

`listSpecFiles` 的完整路徑不再逐檔打 `contents`，疊分支那一段一律用 tree 與 blob（`known` 傳空 Map）。

### B-C 寫（Full Block）

`commitFile(ctx, { path, content, sha, message, issue, ref })`：

| 步驟 | 做什麼 |
|---|---|
| 1 | 路徑正規式照舊 |
| 2 | `issue` 不是正整數就不送（AC 3.3） |
| 3 | `locateSpecBranch(ctx.request, issue)` |
| 4 | `merged`：不送，回「規格已合併進預設分支，不從這裡改」。寫上已合併的分支，那個 commit 永遠進不了預設分支 |
| 5 | `absent`：`POST git/refs` 從 `defaultSha` 開 `refs/heads/spec/<n>`。開失敗就不送（AC 2.2、2.8） |
| 6 | `GET contents/{path}?ref=spec/<n>`，sha 對不上就回 `STALE`（AC 2.7、3.2） |
| 7 | `PUT contents/{path}`，`branch: spec/<n>`。**程式裡沒有任何一條路徑會把 `branch` 設成預設分支**（AC 2.3） |

`ref` 參數只用來斷言：呼叫端讀到的功能在 `spec/<n>` 上，或在預設分支上。寫的落點永遠是 `spec/<n>`。不一致時（讀到的是預設分支那一版、分支現在已存在且未合併），步驟 6 的 sha 比對會擋下並回 `STALE`，畫面重載最新版。所以 `ref` 不另外做判斷，只在訊息裡帶出來。

`specs.ts`：

| 動作 | 改什麼 |
|---|---|
| `editSpecFile` | 從 `spec.json` 讀 `issue` 傳進 `commitFile`；沒有 `issue` 就不送 |
| `recheck` | 沒有 `issue` 就 `fail`。其餘檢查照舊（前一道已核准、這一道已產出未核准、兩個 sha） |
| `approveGate`、`returnGate` | 傳 `issue`。commit 內容只改那一道與 `updated_at`，照舊 |
| `returnGate` | 先 commit 後留言，照舊（AC 2.9） |

核准 commit 訊息維持「控制台核准 …」，不帶原話（待答 #2 照建議）。

### 讀寫兩邊 sha 的語意（Summary Only）

讀出來的 `sha` 是該檔在**它所在那條分支**的 blob sha。`commitFile` 比對的也是同一條分支的 blob sha，所以兩邊一致。

## 7. Data Models

只多 `SpecFile.ref?: string`。不落地、不進 API 的回應形狀（`SpecFeature` 不帶它）。

## 8. System Flows

```mermaid
sequenceDiagram
  participant W as 畫面
  participant S as specs.ts
  participant R as 讀 B-B
  participant C as commitFile B-C
  participant G as GitHub
  W->>S: 核准
  S->>R: listSpecFiles
  R->>G: 預設分支、branches、compare、tree
  R-->>S: 疊好的 SpecFile
  S->>C: commit，帶 issue
  C->>G: branches/spec/n、不在就 POST git/refs
  C->>G: GET 檔案（分支）、PUT 檔案（分支）
  C-->>W: ok 或 STALE 或失敗
```

### 會被反覆叫的東西

畫面開著，輪詢每 30 秒一次（`POLL_INTERVAL_MS`）。每次讀規格多做的事：

| 項目 | 數字 |
|---|---|
| `GET branches` | 1 次，分頁，每頁 100 條 |
| `compare` | 每條 `spec/<數字>` 分支 1 次，**但記憶以（分支 head sha、預設分支 head sha）為鍵**，兩個 sha 都沒變就不再打。穩態是 0 次 |
| 每條未合併分支的 `git/trees` | 1 次 |
| `git/blobs` | 只讀分支上不在 `known` 裡的檔。穩態是 0 次 |

穩態每 30 秒多 `1 + 未合併分支數` 次請求。尖峰是剛開起來或 sha 剛變，多 `spec/<數字>` 分支數次 `compare`。未合併的規格分支同時存在的數量很少（一筆複雜任務一條，核准完就合併）。已合併但沒被刪的分支只在剛開起來付一次 `compare`。

寫入路徑不是反覆叫的，一次動作最多 `locate`（2 次）加開分支（1 次）加讀檔、寫檔（2 次）。

## 9. Testing Strategy

假 `OctokitLike`，不碰網路。

| 測什麼 | 對到 |
|---|---|
| 分支不存在、已合併、未合併三種判定；`branches` 其他錯誤丟出去 | 1.1–1.3、1.6 |
| 預設分支與未合併分支都有同一個功能，回分支那一版，`ref` 有值 | 1.4 |
| 分支上 `issue` 不符的舊副本不蓋掉預設分支 | 1.1、1.4 |
| 兩條未合併分支的 `issue` 都指向同一個功能，只回一個讀不懂的 `spec.json` | 1.5 |
| `branches` 失敗，`listSpecFiles` 丟例外，不退回預設分支 | 1.6 |
| 核准、退回、改檔案：`PUT` 的 `branch` 是 `spec/<n>`；測試掃全部請求，沒有任何一次寫入的 `branch` 是預設分支 | 2.1、2.3、3.1 |
| 分支不存在：先 `POST git/refs` 再 `PUT`；`POST` 失敗就沒有 `PUT` | 2.2、2.8 |
| 分支已合併：不送 | 2.1（落點） |
| commit 內容只有那一道與 `updated_at` 不同 | 2.4 |
| 前一道沒核准、這一道不在等核准、sha 對不上：不送 | 2.5–2.7 |
| 退回成功才留言 | 2.9 |
| 沒有 `issue`：零個請求 | 3.3 |
| 分支上的檔 sha 與預設分支的不同，用分支的比對 | 3.2 |

**請求預算**：數 `listSpecFilesLight` 在「兩條未合併分支、sha 都沒變、`known` 滿」的情況下打了幾次請求，上限寫死為 `1（預設分支）+ 1（tree）+ 1（branches）+ 2（每條分支 tree）`，`compare` 與 `blobs` 為 0，超過就紅。跑在 `checks.json` 的 `commands.test`。

## 10. Integration & Migration Notes

| 項目 | 說明 |
|---|---|
| 上線順序 | B-A、B-B、B-C。B-A 合併後 CI 綠（只加一個沒人用的模組與它的測試）。B-B 合併後讀得到分支，寫還在預設分支，舊的 `commitFile` 簽名不變。B-C 合併後寫入才換地方 |
| 憑證 | 沿用現有的伺服器端憑證。`git/refs` 與 `contents` 的寫入權限已含在現在送 commit 的權限裡 |
| 預覽 | 預覽用 seed 來源，沒有分支，行為與現在相同 |
| 合約宣告 | 不新增預覽情境。分支讀寫靠假 `OctokitLike` 在測試裡驗 |

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| 已合併的分支又被改檔案 | B-C 步驟 4 選擇不送。這時規格已在預設分支，要改得另開任務。這是設計加上的限制，requirements 沒寫它。廠主核准 design 時看這一條 |
| `GET branches` 的條數 | 分頁讀全部。倉庫分支極多時每次輪詢多讀幾頁。目前 `spec/<n>` 很少，列為風險不處理 |
| 分支被刪、`compare` 與 `branches` 之間的競爭 | `locate` 在 `compare` 得 404 時當成 `absent`，下一輪讀就一致 |
| 派工的 `spec_locate` 還沒升級進這座工廠 | 兩邊各一份判法，行為以「分支沒有多出任何 commit 才算已合併」對齊。哪天升級進來，要不要共用是另一筆任務 |

## 12. Requirements Traceability

| 驗收條件 | 塊 |
|---|---|
| 1.1、1.2、1.3 | B-A（判定）、B-B（疊分支） |
| 1.4 | B-B 第 6 步 |
| 1.5 | B-B 第 7 步 |
| 1.6 | B-A（錯誤丟出）、B-B 第 2 步 |
| 2.1 | B-C 步驟 7 |
| 2.2 | B-C 步驟 5 |
| 2.3 | B-C 步驟 7 |
| 2.4 | B-C `specs.ts` 的 `approveGate`、`returnGate` |
| 2.5、2.6 | B-C `recheck` |
| 2.7 | B-C 步驟 6 與 `recheck` 的 sha 比對 |
| 2.8 | B-C 步驟 5、7 的失敗路徑 |
| 2.9 | B-C `returnGate` |
| 3.1 | B-C 步驟 7 |
| 3.2 | B-C 步驟 6 |
| 3.3 | B-C 步驟 2 與 `recheck`、`editSpecFile` |

| 塊 | 對到的驗收條件 |
|---|---|
| B-A | 1.1–1.3、1.6、2.2 |
| B-B | 1.1–1.6 |
| B-C | 2.1–2.9、3.1–3.3 |
