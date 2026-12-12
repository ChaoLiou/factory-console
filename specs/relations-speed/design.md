# 技術設計 — relations-speed

## 1. Overview

`/api/relations` 慢，是因為讀取排隊。這一筆不改讀什麼、讀幾次、回什麼，只改排隊的地方：

- `getRelations` 的 4 個請求從一個等一個，改成同時發。
- `listTasks` 第一頁之後的頁數從一頁等一頁，改成同時發。
- `getRelations` 的請求加一個同時在飛的上限 50。現在 `readRelations` 讓每一筆開著的任務同時進行，沒有上限；4 個請求同時發之後，在飛的請求數會變成 4 倍，所以要上限。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 4 個請求同時發 | 只重讀 `updated_at` 有變的（requirements 不包含） |
| 第一頁之後的頁數同時發 | 重用 poll 的清單、加清單暫存 |
| `getRelations` 請求上限 50 | 改 `useRelations.ts` 與前端 |
| 請求預算與同時在飛的測試 | 改 `cached.ts`、改 `RawRelations` 的形狀 |

## 3. Boundary Commitments

| Boundary | 內容 | 可以獨立完成的理由 |
|---|---|---|
| 一、關係請求同時發 | `getRelations` 的 4 個請求同時發，加請求上限 50 | 只動 `getRelations` 與一個閉包內的限流器，回應形狀不變 |
| 二、清單頁數同時讀 | `listTasks` 第一頁之後的頁數同時讀 | 只動分頁讀法，與 `getRelations` 不共用函式 |
| 三、請求預算測試 | 數請求數、驗證同時在飛與上限 | 只加測試。等一與二，因為它驗它們 |

第一塊與第二塊都改 `github.ts`，但改的是不同函式，合併順序不影響。

## 4. Architecture

```mermaid
flowchart LR
  A["/api/relations"] --> B["listTasks"]
  A --> C["readRelations"]
  B --> D["第一頁"]
  D --> E["其餘頁同時讀"]
  C --> F["每筆開著的任務"]
  F --> G["限流器 50"]
  G --> H["4 個請求同時發"]
```

| 節點 | 說明 |
|---|---|
| 第一頁 → 其餘頁 | 第一頁回來才知道總頁數，所以第一頁一定先讀 |
| 限流器 | 在 `createGithubSource` 的閉包裡，只包 `getRelations` 的請求 |

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/server/source/github.ts` | 改 `getRelations`、`listTasks`；加限流器與讀 Link 標頭的輔助 | 一、二 |
| `src/server/source/github.test.ts` | 加同時在飛、請求數、頁數的測試 | 三 |
| `src/server/routes.relations.test.ts` | 加整條路由的請求預算測試 | 三 |

## 6. Components & Interfaces

### 6.1 getRelations 同時發（Full Block）

- 4 個請求：issue、sub_issues、blocked_by、timeline。sub_issues、blocked_by、timeline 各自仍是分頁讀（`getPaged`，一頁等一頁），只有 4 條之間同時。
- 用 `Promise.all` 發出。任何一條拒絕，整個 `getRelations` 就拒絕，與現在一樣（AC 1.2）。`readRelations` 已經把每一筆各自包 try/catch，只標那一筆失敗（AC 1.3），不改。
- 回傳的 `RawRelations` 欄位、排序、去重照舊（AC 3.1）。
- 失敗時的副作用：`Promise.all` 拒絕後，其他還在飛的請求會繼續跑完，結果丟掉。它們仍佔限流器的名額，直到結束。

### 6.2 限流器（Full Block）

- 介面：一個閉包內的函式，接一個回傳 Promise 的函式，回傳它的結果；同時在跑的不超過 50 個，多的排隊，先到先做。
- 上限是寫死的常數 50，放在 `github.ts` 的頂端，測試可以讀到它。
- 只包 `getRelations` 裡的 `get`（每一個分頁請求各算一個）。其他路徑（`listTasks`、`listPulls` 等）不經過它。
- 單位是請求，不是任務。AC 4.2 說多出來的任務等前面做完：任務的第一個請求排不到名額就等，效果相同。任務之間在上限內同時進行（AC 4.3）。
- 失敗的請求要釋放名額，不然一次失敗會讓後面永遠排不到。

### 6.3 listTasks 頁數同時讀（Full Block）

- 第一頁照現在讀。回應若有 `Link` 標頭且有 `rel="last"`，從裡面取 `page` 當總頁數；其餘頁（2..總頁數）同時發，結果依頁碼順序接起來（AC 2.1、2.3）。
- 沒有 `Link` 標頭（只有一頁，或回應沒給）：第一頁不足 `PER_PAGE` 就結束；滿了而沒給總頁數，照現在一頁一頁往下讀（AC 2.2）。
- 總頁數超過 `MAX_PAGES` 時，只讀到 `MAX_PAGES`，與現在一樣。
- 任何一頁失敗整份失敗（AC 2.4）。
- 這是 `ReadSource.listTasks` 的實作，每個呼叫端自動用同一套（AC 2.5），`types.ts` 與 `cached.ts` 不動。
- 需要讀標頭：現有的 `get` 只回 `res.data`。加一個內部輔助，同樣更新 `lastRate`，並多回傳標頭；`get` 不改簽名。
- 同時讀的頁數不經過限流器（最多 `MAX_PAGES - 1` 個），不影響上限 50 的意義。

### 6.4 測試（Summary Only）

用一個每個請求固定延遲、並記錄在飛數與請求總數的假 octokit。見第 9 節。

## 7. Data Models

沒有新增或改動。`RawRelations`、`IssueRef`、`RelationsResponse` 照舊。

## 8. System Flows

一次 `/api/relations`：

1. `listTasks`：第一頁，再同時讀其餘頁。
2. `readRelations`：對每一筆開著的任務呼叫 `getRelations`；關掉且已快取的由 `cached.ts` 擋下，不打請求。
3. 每筆的 4 個請求同時發，經限流器。

多久被叫一次 × 一次多貴（見 design 4.6）：

| | 多久被叫一次 | 一次做多少事 |
|---|---|---|
| `/api/relations` | 每次 poll 成功之後一次（`useRelationsFollowPoll`） | 清單 ≤ 5 頁（現在一頁等一頁，之後第一頁加一輪同時）；開著的任務每筆 4 個請求，不變 |

請求總數不變，只是更集中。所以速度上去、GitHub 額度的消耗不變，同時在飛的數量由上限 50 管。

## 9. Testing Strategy

| 測試 | 驗什麼 | 對到 |
|---|---|---|
| 同時在飛：一筆任務 | 假來源每個請求延遲固定；`getRelations` 在任何一個回來之前已發出 4 個（issue、sub_issues、blocked_by、timeline 各一） | 1.1 |
| 失敗：一個請求拒絕 | 整筆拒絕；`readRelations` 只標那一筆 | 1.2、1.3 |
| 頁數同時在飛 | 第一頁的 `Link` 給總頁數 5，第一頁回來後其餘 4 頁同時在飛；結果順序與內容和一頁一頁讀相同 | 2.1、2.3、2.5 |
| 沒給總頁數 | 回應沒有 `Link`、第一頁是滿的：一頁一頁讀 | 2.2 |
| 一頁失敗 | 任何一頁拒絕，`listTasks` 拒絕 | 2.4 |
| 回應不變 | 同一份假資料，回應與固定的預期值相等 | 3.1 |
| 關掉且已快取 | 這種任務請求數為 0 | 3.2 |
| 開著的任務每次重讀 | 兩次呼叫，請求數都是每筆 4 個，不看 `updated_at` | 3.3 |
| 請求預算 | 一次 `/api/relations`：開著 N 筆、關掉已快取 M 筆，總請求數 = 4N + 清單頁數（忽略各自的分頁），超過寫死的上限就紅 | 5.1 |
| 上限 | 開著的任務多到超過 50 個請求同時要打，最高在飛數 ≤ 50，且大於 4（任務之間同時進行） | 4.1、4.2、4.3 |

這些測試跑在 `commands.test` 裡，CI 擋得到。

5.4 靠廠主在自己的機器上量，預覽沒有權杖，量不到。

## 10. Integration & Migration Notes

- 沒有資料遷移，沒有新的設定。
- 第一塊與第二塊順序不拘，第三塊最後。
- 回滾就是還原 `github.ts`。

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| 上限 50 夠不夠 | 是寫死的猜測。太低就慢，太高可能被 GitHub 的次級限流擋。量過之後再調，常數只有一處 |
| 2 輪是不是真的 3 秒內 | 預覽量不到。5 頁變 2 輪，每筆 4 條變 1 輪，理論上夠，實際靠廠主量 |
| `Link` 標頭取不到 | 用 octokit 的 `res.headers.link`；欄位大小寫由 octokit 正規化。取不到就退回一頁一頁，不會錯，只是不變快 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1、1.2、1.3 | 6.1（一） |
| 2.1、2.2、2.3、2.4、2.5 | 6.3（二） |
| 3.1 | 6.1、6.3 不改回應；測試見第 9 節 |
| 3.2 | `cached.ts` 不動；測試驗它沒被改壞（三） |
| 3.3 | 6.1 不引入 `updated_at` 判斷；測試（三） |
| 4.1、4.2、4.3 | 6.2（一） |
| 5.1、5.2、5.3 | 6.4、第 9 節（三） |
| 5.4 | 廠主自己量，不對到塊 |

沒有塊對不到驗收條件：6.1、6.2、6.3、6.4 各自有對應的條件。
