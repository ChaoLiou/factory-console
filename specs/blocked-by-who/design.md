# 設計文件 — blocked-by-who

來源任務：#506。requirements 已核准（commit a61e24b）。

## 1. Overview

控制台要把兩種卡住標出來：在等 blocked-by 的任務，與停在待裁決的任務。

三件事：

1. 一個共用的純函式判斷「在不在等」。它放在 `src/shared/`，產線圖、狀態五格、詳細頁共用同一份結果。另有一支對照測試，派工的規則改了就紅。
2. server 在每筆待裁決任務的位置上多算一格「來源」，從既有的標籤事件與 PR 狀態推，不讀任何文字。
3. 三處畫面讀這兩份結果：產線圖、詳細頁、手機首頁。

只讀、只顯示。不新增按鈕，不新增 API 路由，不寫 GitHub。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 在等與待派工分開，筆數分開 | 在控制台解除擋住或改 blocked-by |
| 待裁決標來源，來源站的框寫「N 筆停在這裡」 | 待裁決細分原因（範圍、疑似指令）。已核准：只分到站 |
| 詳細頁寫出在等誰、來源 | 手機首頁新增「在等」清單。已核准 |
| 數字與說明對得上 | 狀態五格新增「在等」一格 |
| 預覽錄得到全部情況 | 「合併就解除」（腳手架 #155），派工先改之後的事 |

## 3. Boundary Commitments

| # | Boundary | 一句話 | 有畫面 |
|---|---|---|---|
| 1 | 在等的判斷 | 共用純函式、關係資料多留一欄、站是否因擋住者而停、對照派工的測試 | 否 |
| 2 | 待裁決的來源 | server 在位置上多算「來源」 | 否 |
| 3 | 初始資料 | `seed/` 補上全部情況，`seed:verify` 檢查 | 否 |
| 4 | 產線圖與數字 | 產線圖、狀態五格、區塊說明與名詞 | 是 |
| 5 | 詳細頁 | 「目前」區的擋住者與來源 | 是 |
| 6 | 手機首頁 | 待裁決卡片的來源 | 是 |

依賴：4、5、6 依賴 1、2、3。1 與 2 互不依賴。3 在所有要錄畫面的塊之前。

## 4. Architecture

```mermaid
flowchart LR
  GH[GitHub 或 seed] --> SRC[讀取來源]
  SRC --> REL[relate 關係]
  SRC --> LINE[derive 與 place]
  LINE -->|Place.blocker_station 與 Place.stopped_from| API[/api/load 與輪詢/]
  REL -->|Relations 多一欄| API
  API --> WEB[前端狀態]
  WEB --> WO[waitingOn 共用函式]
  WO --> MAP[產線圖與五格]
  WO --> DET[詳細頁]
  WEB --> MOB[手機首頁]
  DISP[dispatch.py 規則] -.對照測試.-> WO
```

| 元素 | 說明 |
|---|---|
| `waitingOn` | 輸入任務、關係、全部任務，輸出在等、不在等、不知道、還沒讀 |
| 對照測試 | 讀 `.factory/dispatch.py` 的 `WAIT_FOR_BLOCKERS` 與 `spec_reads_code`，與 TS 這邊的規則比對 |
| 來源 | 不靠 blocked-by，所以關係讀不到時照樣有 |

**為什麼判斷放前端。** 關係是 `/api/load` 在任務之後另外讀的，不擋進入。place 在 server 算的時候關係還沒到。把「在不在等」塞進 server 的 place，就得讓 place 等關係，進入會變慢，而且關係讀不到時整份 place 都不完整。所以 server 只算與關係無關的那一半（這一站派工會不會因擋住者而停），關係那一半在前端合併。

**怎麼做到「不另外算一套」。** 派工是 Python，控制台是 TypeScript，無法共用同一份程式。做法是：

1. 規則只在 `waitingOn` 一個地方寫，各畫面不自己判斷。
2. 對照測試把派工的兩條規則（哪些站要等、規格什麼時候要等）讀出來與 TS 比對，派工改了就紅。
3. 規則改法由派工先改，這一邊是跟著改，見 Non-Goals。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/shared/waiting-on.ts` | 新增：`waitingOn` 與型別 | 1 |
| `src/shared/waiting-on.test.ts` | 新增：情況表 | 1 |
| `src/shared/waiting-on.dispatch.test.ts` | 新增：對照 `.factory/dispatch.py` | 1 |
| `src/shared/model.ts` | 改：`Relations` 加 `blocked_by_unlisted`；`Place` 加 `blocker_station`、`stopped_from` | 1、2 |
| `src/server/relations/relate.ts` | 改：保留不在清單裡的擋住者 | 1 |
| `src/web/relations/useRelations.ts` | 改：`empty` 補新欄位 | 1 |
| `src/server/line/place.ts` | 改：算 `blocker_station`、`stopped_from` | 1、2 |
| `seed/issues.json`、`seed/pulls.json` | 改：補情況 | 3 |
| `scripts/seed-verify.mjs`（現有檢查腳本） | 改：檢查新情況都有 | 3 |
| `src/web/map/PipelineMap.tsx`、`MapCard.tsx`、`layout.ts` | 改 | 4 |
| `src/web/map/StationNote.tsx` | 新增：「N 筆停在這裡」與點開的清單 | 4 |
| `src/web/standing/cells.ts`、`StatusRow.tsx` | 改：待派工不含在等 | 4 |
| `src/web/icons/index.ts`、`src/web/state/StateIcon.tsx` | 改：在等的圖示 | 4 |
| `src/web/App.tsx`、`Home.tsx` | 改：把關係交給產線圖與五格 | 4 |
| `src/web/styles.css` | 改 | 4 |
| `src/server/glossary/blockHelp.ts`、`CONTEXT.md`「這個產品」 | 改：說明與名詞 | 4 |
| `src/web/detail/Now.tsx` | 改：多一段「卡住」 | 5 |
| `src/web/detail/DetailPage.tsx`、`src/web/App.tsx` | 改：把關係交給「目前」區 | 5 |
| `src/web/mobile/MobileHome.tsx`、`mobile.css` | 改：卡片多一行來源 | 6 |
| `ui/blocked.html` | 已有，不動 | — |

`.factory/contract.json` 不動：這一筆沒有新的造情境的方法。「關係讀不到」用 `seed` 任務的 `relations_fail`，「沒有憑證」用 `relations-no-credential`，兩者已在（`task-relations` 登記）。

## 6. Components & Interfaces

### 6.1 在等的判斷（Boundary 1）— **Full Block**

碰關係與派工一致，有多種做法，所以寫到型別。

**型別，加在 `src/shared/model.ts`：**

| 型別 | 新增的欄位 | 意思 |
|---|---|---|
| `Relations` | `blocked_by_unlisted: number[]` | 同 repo 的擋住者但不在已載入的任務清單。`status` 不是 `ok` 時一律空陣列 |
| `Place` | `blocker_station: boolean` | 這一站派工會因擋住者而不派。實作為真；規格看 `spec.json` 的 `phase`，與 `spec_reads_code` 同一張表；其他站為假 |

**`waitingOn` 的輸出：**

| 種類 | 欄位 | 什麼時候 |
|---|---|---|
| `free` | — | 站不因擋住者而停；或擋住者全部已關掉 |
| `waiting` | `blockers: { number, via: "self" \| "parent", parent?: number, box: Box \| null }[]` | 有還開著的擋住者。`box` 是擋住者現在的框，不在清單裡是 `null` |
| `unknown` | `reason` | 這一筆或它的主任務的關係讀不到 |
| `pending` | — | 關係還沒讀到 |

**規則，與 `dispatch.py` 的 `waiting_on` 逐條對應：**

| 規則 | 對應 |
|---|---|
| 只看 `Relations.blocked_by` 與 `blocked_by_unlisted`，不看內文 | Req 1.1 |
| 擋住者在任務清單裡而且 `state` 是 `closed`，丟掉 | 派工只取 `state == open` |
| 擋住者不在清單裡：當作還開著，`box` 為 `null` | 派工「讀不到就當作在等」的同一個精神。清單是 `state: all`，同 repo 不在清單裡幾乎不會發生 |
| 這一筆有 `parent`：加上主任務的擋住者，`via: "parent"`，去掉自己與重複的 | 腳手架 #152 |
| 這一筆或主任務的關係 `status` 不是 `ok`：`unknown` | 派工讀不到回 `None` |
| `Place.blocker_station` 為假：`free`，不管擋住者 | Req 1.7 |
| 關係還沒到（`RelationsState.phase === "loading"`）：`pending` | Req 7.1 |
| `phase === "failed"` 或 `status === "no-credential"`：`unknown` | Req 7.2、7.3 |

**只有 `place.state === "queued"` 的任務才會被分類。** 進行中的在跑，等廠主的在等廠主，兩者派工都不會因擋住者而不派。

**對照測試（Req 1.9）：**

1. 情況表：自己擋、主任務擋、擋住者已關、兩者重疊、不在清單裡、讀不到、規格 requirements、規格 implementing、非實作站。
2. 讀 `.factory/dispatch.py`，用正規表示式取出 `WAIT_FOR_BLOCKERS = {…}` 的站名與 `spec_reads_code` 的三條 `phase` 判斷，與 `place.ts` 用的常數比對。取不出來（派工改了寫法）就紅，訊息寫明「派工的規則改了，要對照更新」。

**邊界條件：** 擋住者就是自己，丟掉。擋住者重複，只留一筆。主任務自己是擋住者，丟掉（`n != number`）。

### 6.2 待裁決的來源（Boundary 2）— **Full Block**

碰資料推導，而且「讀不出就標來源不明」是要驗證的邊界。

**型別：** `Place.stopped_from: Station | "來源不明" | null`。只有 `box === "待裁決"` 才不是 `null`。

| 順序 | 條件 | 值 |
|---|---|---|
| 1 | `box` 不是待裁決 | `null` |
| 2 | 這筆任務的 `Line` 裡「上線」站走過（有已合併的 PR） | 上線 |
| 3 | `line.previous_state` 是標籤，而 `labelStation` 對得到一站 | 那一站 |
| 4 | 其他：沒有上一個標籤、上一個標籤是狀態表外的、不屬於任何站（如待補充） | 來源不明 |

來源只來自固定的站名與「來源不明」，不引用標題、內文、留言（Req 3.7）。放在 `place.ts` 的 `derivePlace`，用 `PlaceInput` 已有的 `line`、`table`，不新增輸入。

**邊界條件：** 同時帶兩個狀態標籤是異常框，不是待裁決框，不算來源。第 2 條排在第 3 條前面，因為上線站停下時，上一個標籤是 `fac-evidence` 或 `fac-review-clean`，會被誤認成驗證或審查。

### 6.3 初始資料（Boundary 3）— Summary Only

在 `seed/issues.json` 補合成的任務：在等（自己擋、主任務擋、多個擋住者、很多個擋住者、擋住者不在清單裡）、待派工（擋住者已關、沒有擋住者）、待裁決（來源上線、來源分辨、讀不出來源）、很長的標題含沒有空格的長字串、`relations_fail` 一筆。`seed/pulls.json` 補一筆已合併的 PR 給上線來源。`seed:verify` 加檢查，每一種情況都有。測試從 `seed/` 讀，不寫死筆數。

### 6.4 產線圖與數字（Boundary 4）— Summary Only，欄位表如下

| 畫面欄位 | 在畫面這一側從哪裡拿到 |
|---|---|
| 框標題的待派工數、在等數 | `waitingOn` 對該框 `place.state === "queued"` 的任務分類後計數 |
| 卡片「在等 #N」、「＋N」 | `waitingOn(...).blockers[].number` |
| 在等卡片的圖示 | 新增一個圖示，加進 `src/web/icons/index.ts` 與 `StateIcon.tsx` |
| 「不知道在不在等」、「關係還沒讀」 | `waitingOn` 的 `unknown`、`pending` |
| 待裁決卡片的來源那一行 | `Task.place.stopped_from`（6.2 新增） |
| 來源站框的「N 筆停在這裡」 | 對 `box === "待裁決"` 的任務依 `place.stopped_from` 分組計數 |
| 點開「N 筆停在這裡」的清單 | 同一組任務的編號與標題（`Task`，純文字） |
| 狀態五格的待派工 | 與產線圖同一個分類，只算 `free` |
| 待派工副標 | 只在 `free` 的任務裡取等最久 |
| 區塊說明 | `blockHelp.ts` 與 `CONTEXT.md` 的「這個產品」 |

框內順序：待派工在前、在等在後，各自依編號。標題寫「待派工 N ・在等 M」，M 為 0 不寫。

**一個前端函式管分類。** `src/web/map/PipelineMap.tsx` 與 `cells.ts` 都呼叫 `classifyQueued(tasks, relationsState)`，回每一筆的種類。不各自過濾。

### 6.5 詳細頁（Boundary 5）— Summary Only，欄位表如下

| 畫面欄位 | 在畫面這一側從哪裡拿到 |
|---|---|
| 擋住者編號與連結 | `waitingOn(...).blockers[].number`，連到 `#/task/<N>` |
| 擋住者現在的站 | `blockers[].box`，`null` 寫「所在站讀不到」 |
| 「主任務掛的」 | `blockers[].via === "parent"` |
| 來源 | `Task.place.stopped_from` |
| 「讀不到擋住者，不知道在不在等」 | `waitingOn` 的 `unknown` |

放進 `Now.tsx` 的 `data-block="now"` 區，在句子之後。沒有在等也不在待裁決就整段不畫。不新增按鈕。`DetailPage` 與 `App.tsx` 已有全部任務與 `RelationsState`，不新增請求。

### 6.6 手機首頁（Boundary 6）— Summary Only，欄位表如下

| 畫面欄位 | 在畫面這一側從哪裡拿到 |
|---|---|
| 待裁決卡片的來源那一行 | `Task.place.stopped_from`，與電腦版同一個字串對照 |

`waitingCards` 的種類、順序、按鈕不動。來源那一行用既有卡片的換行樣式。

## 7. Data Models

| 模型 | 改動 |
|---|---|
| `Relations` | 加 `blocked_by_unlisted: number[]` |
| `Place` | 加 `blocker_station: boolean`、`stopped_from: Station \| "來源不明" \| null` |
| `BlockView`（前端） | `free`、`waiting`、`unknown`、`pending` 四種，見 6.1 |

沒有新的持久化。`Relations` 欄位加了之後，`task-relations` 的測試要補新欄位，是同一塊的事。

## 8. System Flows

```mermaid
sequenceDiagram
  participant B as 瀏覽器
  participant S as server
  participant G as GitHub 或 seed
  B->>S: /api/load
  S->>G: 任務、標籤事件、PR、規格
  S-->>B: 任務（含 place）
  S->>G: 每筆的關係
  S-->>B: 關係
  B->>B: waitingOn 合併
```

| 時間點 | 畫面 |
|---|---|
| 任務到、關係還沒到 | 待裁決的來源已有；實作框的排隊任務標「關係還沒讀」，不算待派工 |
| 關係到 | 分類完成，各處筆數一起更新 |
| 關係整批失敗 | 受影響的標「關係讀不到」，來源照樣顯示 |
| 沒有憑證 | 標「沒有憑證，讀不到關係」，來源照樣顯示 |
| 輪詢更新任務 | `place` 重算；關係用上次的，輪詢重讀關係時一起更新 |

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| 單元 | `waitingOn` 情況表；`derivePlace` 的 `stopped_from` 四條；`relate` 保留不在清單的擋住者 |
| 對照 | 6.1 的派工規則比對 |
| 元件 | 產線圖框標題的兩個數字、卡片圖示與文字、「＋N」、標題當純文字（含 `<b>` 的標題）、空的與一筆與很多筆 |
| 數字 | 五格待派工 = 產線圖各框待派工總和；說明文字與畫面一致 |
| 失敗路徑 | 關係還沒到、失敗、沒有憑證三種 |
| 既有 | `npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` |
| 證據 | 驗證站錄產線圖、詳細頁、手機首頁；亮暗兩色；`relations_fail` 與 `relations-no-credential` 兩種情況 |

## 10. Integration & Migration Notes

1. 先合併 Boundary 1、2：只加型別與推導，沒有畫面。
2. 接著 3：補初始資料，之後畫面才有東西可錄。
3. 再 4、5、6：三塊互不依賴，各自合併。

每一塊合併後 `factory-checks` 都過：1 加的欄位都有預設值，既有測試補欄位；4 之前待派工的筆數不變。

## 11. Open Questions / Risks

| # | 風險 | 處理 |
|---|---|---|
| 1 | 派工的規則改了（腳手架 #155 合併就解除），控制台沒跟上 | 對照測試會紅。紅了的時候，另開任務跟著改 |
| 2 | 對照測試用正規表示式讀 `dispatch.py`，派工改寫法會讓它取不出來 | 取不出來就紅並指向原因，不默默通過 |
| 3 | 來源只分到站，「疑似指令」與「範圍」看不出差別 | 已核准，見 Non-Goals |
| 4 | 上線站停下的判斷用「上線站走過」，若任務在合併前被打回待裁決又被別的 PR 合併，會誤判為上線 | 少見；來源是提示不是判定。不處理 |
| 5 | 擋住者不在清單裡，當作還開著，可能多報在等 | 與派工「不知道就當作在等」同方向，寧可多報 |

沒有需要廠主答的事。

## 12. Requirements Traceability

| 條件 | 對到的塊 |
|---|---|
| R1 第 1 至 5 條 | Boundary 1，6.1 規則表 |
| R1 第 6、7 條 | Boundary 1，`Place.blocker_station` |
| R1 第 8 條 | Boundary 1，`unknown` |
| R1 第 9 條 | Boundary 1，對照測試 |
| R2 第 1 至 4、8 條 | Boundary 4，6.4 |
| R2 第 5 條 | Boundary 4，卡片連結 |
| R2 第 6 條 | Boundary 1（`blocked_by_unlisted`）、Boundary 4 |
| R2 第 7 條 | Boundary 1（`unknown`）、Boundary 4 |
| R2 第 9、10、11 條 | Boundary 4 |
| R3 第 1、2、7 條 | Boundary 2，6.2 |
| R3 第 3 至 6、8 條 | Boundary 4，`StationNote` |
| R4 第 1 至 8 條 | Boundary 5，6.5 |
| R5 第 1、2、5 條 | Boundary 6，6.6 |
| R5 第 3、4 條 | Boundary 6（不新增、不動既有） |
| R6 第 1 至 3、6 條 | Boundary 4，`classifyQueued` |
| R6 第 4、5 條 | Boundary 4，`blockHelp.ts`、`CONTEXT.md` |
| R7 第 1 至 3、5 條 | Boundary 1（`pending`、`unknown`）、Boundary 4、5 |
| R7 第 4 條 | Boundary 2 |
| R8 第 1 至 9 條 | 全部塊；第 7 條由每一塊的完成狀態檢查 |
| R9 第 1 至 8 條 | Boundary 3 |

塊對不到條件：沒有。
