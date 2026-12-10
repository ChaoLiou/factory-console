# 設計文件 — blocker-state

## 1. Overview

「在等 #N」的每個 #N 多帶一個狀態：進行中、待決定、待派工、在等、關聯未知。狀態在 `src/shared/waiting-on.ts` 算一次，產線圖卡片、詳細頁「目前」、詳細頁「相關」三處都讀同一個結果。卡片用小圖示，詳細頁用圖示加字，擋住者自己也在等時詳細頁多寫它在等哪幾筆。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 三處的每個 #N 都有狀態，且與卡片左上角同一套圖示與字 | 改圖示本身的樣子或顏色（#721） |
| 擋住者的狀態用已載入的清單與關係算，不新增請求 | 框內排序（#723） |
| 擋住者自己也在等時，詳細頁寫出它在等哪幾筆，只一層 | 多層展開 |
| 讀不到、還沒讀到都用「關聯未知」，不留白 | 改「在不在等」的規則（沿用 `blocked-by-who`） |
| 預覽的初始資料涵蓋各種情況 | 新增按鈕、新增 API、寫 GitHub 的關係 |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| 擋住者的狀態 | `shared/waiting-on.ts` 算每個擋住者的狀態與它在等的編號；`StateIcon` 多匯出狀態字；`cardState` 改用同一份判斷 |
| 預覽初始資料 | `seed/` 補上各種擋住者情況 |
| 產線圖卡片 | `MapCard` 的 `Waiting` 每個 #N 前面放圖示，「＋N」的 title 帶狀態 |
| 詳細頁 | `BlockedNow`（目前）與 `Blocked`（相關，`LineView` 共用）寫圖示、字與「也在等」 |

## 4. Architecture

```mermaid
flowchart LR
  A[任務清單 + 關係] --> B[classify 判斷在不在等]
  B --> C[waitingOn 每個擋住者帶狀態]
  B --> D[blockerState 單一編號的狀態]
  C --> E[MapCard 小圖示]
  C --> F[BlockedNow 圖示加字]
  D --> G[Blocked 相關]
```

| 圖上的 | 說明 |
|---|---|
| classify | 把現在 `waitingOn` 的判斷搬成不帶狀態的內部函式。它不遞迴 |
| waitingOn | 呼叫 classify，再替每個擋住者呼叫 `blockerState` 補上狀態 |
| blockerState | 對一個編號：找它的任務，排隊的就對它自己 classify 一次（只一層）。`Blocked` 直接用它 |

**不遞迴的原因：** 擋住者的擋住者只往下一層（Requirement 3 第 6 條）。`blockerState` 只用 classify，不用 waitingOn，所以先後成環時不會無限遞迴。

**一份判斷：** 「在等」的判斷本來就在這裡，與 `.factory/dispatch.py` 逐條對應。擋住者的狀態用同一份，不另寫一套（Requirement 1 第 6 條）。`cardState` 也改成呼叫共用的對照，卡片左上角與擋住者圖示不會分岔。

## 5. File Structure Plan

| 檔案 | 改什麼 |
|---|---|
| `src/shared/waiting-on.ts` | `Blocker` 加 `state`、`waitingFor`；內部 `classify`；匯出 `blockerState` 與 `BlockerState` 型別 |
| `src/shared/waiting-on.test.ts` | 擋住者各種狀態、成環、讀不到、還沒讀到 |
| `src/web/state/StateIcon.tsx` | 匯出 `stateText(state)`；`StateKind` 與 `BlockerState` 對得上 |
| `src/web/map/cardState.ts` | 改用共用對照 |
| `src/web/map/MapCard.tsx` | `Waiting` 每個 #N 前放 `StateIcon compact`；「＋N」的 title 帶狀態 |
| `src/web/map/MapCard.test.tsx` | 對應測試 |
| `src/web/detail/BlockedNow.tsx` | 每個擋住者圖示加字；`holding` 的多一行「也在等」 |
| `src/web/detail/BlockedNow.test.tsx` | 對應測試 |
| `src/web/relations/Blocked.tsx` | 多收 `relations?: RelationsState`，每個擋住者圖示加字與「也在等」 |
| `src/web/relations/Blocked.test.tsx` | 對應測試 |
| `src/web/detail/DetailPage.tsx`、`src/web/line/LineView.tsx` | 把 `relations` 傳給 `Blocked` |
| `src/web/styles.css` | 擋住者那一行的版面（圖示、換行、截斷） |
| `seed/issues.json`（與 `seed/` 裡必要的關係資料） | 補沒涵蓋的情況 |

不改 `.factory/contract.json`：沒有新的預覽情境。初始資料是既有的 `seed/`。

## 6. Components & Interfaces

### 6.1 擋住者的狀態（Full Block）

碰「在不在等」的判斷，而且三處共用，所以寫清楚。

**型別：**

| 名字 | 內容 |
|---|---|
| `BlockerState` | `"running" \| "waiting" \| "queued" \| "holding" \| "unlinked"`，與 `StateKind` 同一組字串 |
| `Blocker`（加兩欄） | `state: BlockerState`；`waitingFor: number[]`，只有 `state === "holding"` 時非空，由小到大 |
| `blockerState(n, relations, all)` | 回 `{ state, waitingFor, box }`，`box` 與現有 `Blocker.box` 同義 |

**每一欄從哪來：**

| 畫面欄位 | 從哪拿 |
|---|---|
| 擋住者編號 | 既有 `Blocker.number` |
| 狀態圖示與字 | 新增 `Blocker.state`，圖示與字用既有 `StateIcon` 的 `LOOK` |
| 所在的框 | 既有 `Blocker.box` |
| 「主任務掛的」 | 既有 `Blocker.via` |
| 也在等哪幾筆 | 新增 `Blocker.waitingFor` |
| 「相關」那一行的狀態 | `blockerState(n, relations, tasks)`，`n` 來自既有 `RelationView.blocked_by` 經 `openBlockers` |

**判斷表**（對一個擋住者編號 `n`）：

| 條件 | `state` | `waitingFor` |
|---|---|---|
| `n` 不在已載入的清單 | `unlinked` | 空 |
| 在清單，但 `place` 是 `null` | `unlinked` | 空 |
| `place.state` 是 `running` | `running` | 空 |
| `place.state` 是 `waiting` | `waiting` | 空 |
| `place.state` 是 `queued`，classify 得 `waiting` | `holding` | 它的擋住者編號 |
| `place.state` 是 `queued`，classify 得 `unknown` 或 `pending` | `unlinked` | 空 |
| `place.state` 是 `queued`，classify 得 `free` | `queued` | 空 |

**邊界：**
- `pending`（關係還沒讀到）在這裡算 `unlinked`，因為擋住者圖示不能留白（Requirement 5 第 1 條）。卡片左上角照舊把 `pending` 畫成時鐘，不動它。
- 擋住者自己的關係讀不到時是 `unlinked`，所以 Requirement 3 第 4 條「它在等的那幾筆讀不到」就是這一格：圖示與字寫「關聯未知」，不寫「也在等」。
- 已關掉的擋住者在 classify 就被濾掉，不進來。
- 擋住者是自己時不列，沿用現有規則。

### 6.2 StateIcon 與 cardState（Summary Only）

`StateIcon` 多匯出 `stateText`，讓「＋N」的 title 與詳細頁的字用同一份。`cardState` 的對照抽到共用處，`blockerState` 與它用同一張表，唯一差別是上面寫的 `pending`。

### 6.3 產線圖卡片 Waiting（Full Block）

| 畫面欄位 | 從哪拿 |
|---|---|
| 每個 #N 前的圖示 | `Blocker.state` → `StateIcon compact`（已有 `role="img"`、`aria-label`、`title`） |
| 編號連結 | 既有 `Blocker.number` |
| 「＋N」的 title | 每一筆 `#N 狀態字`，狀態字從 `stateText(Blocker.state)` |

- 圖示放在連結前面，同一行，不另起一行（Requirement 2 第 7 條）。
- 長編號與很多擋住者：既有的 `BLOCKERS_SHOWN` 收成「＋N」，容器照 `mc-block` 現有的換行與截斷。
- 點 #N 照舊開那一筆的畫面；圖示不是連結。

### 6.4 詳細頁（Full Block）

`BlockedNow`：每個擋住者一行：`StateIcon`（圖示加字）、編號連結、`（所在的框）`、「主任務掛的」。`state === "holding"` 時，那一行底下縮排一行「也在等 #M #K」，每個編號是連結。只一層。`unlinked` 時字是「關聯未知」，仍列編號。不新增按鈕。

`Blocked`：多收 `relations?: RelationsState`。每個 #N 的狀態用 `blockerState`；沒給 `relations` 時 `phase: "loading"`，所以每個 #N 是「關聯未知」，不留白。`DetailPage` 與 `LineView` 各把手上的 `relations` 傳進去（`LineView` 沒有時省略）。`openBlockers` 不改，全部已關掉照舊不畫。

任務標題不進這幾處；就算進來，React 的文字節點不當 HTML 解讀（Requirement 6 第 4 條）。

## 7. Data Models

沒有新的儲存。`Blocker` 多兩個欄位，只在記憶體裡，每次畫面用已載入的清單與關係重算。

## 8. System Flows

一次畫面更新：任務清單與關係已經在前端（首頁輪詢已有的那一份），`waitingOn` 對每一張排隊的卡算一次，每個擋住者多一次 `blockerState`。

| 量 | 多久 | 一次做多少事 |
|---|---|---|
| 新增的請求 | 0 | 0。不新增請求，不讀檔 |
| 每張在等的卡多算的 | 隨現有輪詢與重畫，沒有新的計時器 | 每個擋住者一次 classify（查一張 Map 與它自己的關係），一層，不遞迴 |

classify 在一次呼叫裡只建一次 `byNumber` 的 Map，擋住者數量乘上清單長度不會變成平方。

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| `waiting-on.test.ts` | 判斷表每一列各一個測試；成環（A 擋 B、B 擋 A）不無限遞迴；`pending`、`failed`、`no-credential` 的擋住者是 `unlinked`；`waitingFor` 由小到大 |
| `MapCard.test.tsx` | 每個 #N 前有圖示，`aria-label` 是狀態字；超過 3 個收成「＋N」，title 列出每一筆編號與狀態；卡片行數不增加；點 #N 的連結不變 |
| `BlockedNow.test.tsx` | 圖示加字；`holding` 的寫「也在等」與連結；`unlinked` 寫「關聯未知」仍列編號；不寫第二層 |
| `Blocked.test.tsx` | 與 `BlockedNow` 同一組狀態字；沒給 `relations` 時是「關聯未知」；全部已關掉不畫 |
| 請求預算 | 渲染這三處時 `fetch` 呼叫 0 次、不讀檔，超過就紅。跑在 `npm test` |
| 既有 | `blocked-by-who`、`task-relations`、`waiting-card-icon`、`pipeline-map-card-row` 的測試照樣過；`npm run seed:verify` 過 |

真瀏覽器才看得到的（亮暗兩色下圖示有文字可讀、窄框不被撐開）寫成驗證站證據，不寫成實作站的核取方塊。

## 10. Integration & Migration Notes

上線順序：先判斷，再初始資料，再兩個畫面。判斷那一塊不改任何畫面。初始資料那一塊要在畫面之前，驗證站才錄得到各種狀態。

## 11. Open Questions / Risks

| 風險 | 說明 |
|---|---|
| 圖示放在窄卡片的編號前面 | 三個擋住者加一個「＋N」在最窄的框可能換行。照 Requirement 2 第 6 條讓它換行，不增加卡片行數的條件由 `.mc-block` 的現有樣式承擔。驗證站要錄最窄的框 |
| 沒有未決的題 | 廠主的兩題都已答 |

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| 1.1 至 1.6 | 6.1 擋住者的狀態、6.2 |
| 1.7 | 6.2（圖示形狀與字都來自 `StateIcon`） |
| 2.1、2.2、2.3 | 6.3 |
| 2.4 | 6.3（「＋N」的 title） |
| 2.5、2.6、2.7 | 6.3 |
| 3.1 至 3.3、3.5 | 6.4 `BlockedNow`、6.1 |
| 3.4 | 6.1 邊界（自己的關係讀不到就是 `unlinked`） |
| 3.6、3.7 | 6.4（只一層，不新增按鈕） |
| 4.1、4.2、4.4 | 6.4 `Blocked`、6.1 |
| 4.3 | 6.4（`Blocked` 同一個元件，`LineView` 也傳 `relations`） |
| 4.5 | 6.4（`openBlockers` 不改） |
| 5.1、5.2、5.3 | 6.1 邊界 |
| 6.1 至 6.8 | 第 8、9 節；第 5 節沒有新路由、沒有新按鈕 |
| 7.1 至 7.6 | 預覽初始資料（第 3、5 節） |
