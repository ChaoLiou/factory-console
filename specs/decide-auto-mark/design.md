# 技術設計 — decide-auto-mark

來源任務：#811。需求見 `requirements.md`。

## 1. Overview

待決定的每一筆多一個屬性「處理方式」：`auto`（代處理）或 `owner`（要介入）。它由一個共用的純函式算出，前後端不各寫一份。排序、標記、筆數、通知都讀這個屬性。

不新增 API，不新增輪詢，不新增設定。判斷用的兩樣東西本來就在前端手上：生效的五格（`GateSettings`，設定頁已經讀了，`effective()` 已經存在），與任務的等待項目（`Task.line.waiting_items`，server 已經從 `spec.json` 算）。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 一個純函式判 `auto` 或 `owner` | 改派工怎麼判停或自動（`gates.json`、`factory.json`） |
| 待決定的所有清單用同一個比較函式 | 新按鈕、新的派工觸發 |
| 兩種筆數、兩種通知 | 重大卡、異常卡、進行中卡、待派工卡的筆數與順序 |
| `WaitingItem` 多帶兩個欄位 | 產線圖框內順序（#723） |

## 3. Boundary Commitments

| # | Boundary | 做什麼 | 碰到哪些驗收條件 |
|---|---|---|---|
| 1 | 初始資料 | `seed/` 補上代處理與要介入各幾筆，預覽讀得到 | 讓後面三塊錄得到畫面 |
| 2 | 判斷與排序 | `handlingOf`、`WaitingItem` 兩個新欄位、比較函式、四個清單改用它 | R1 第 1、4–7 條，R2 全部 |
| 3 | 標記與筆數 | 標記元件放進四處、待決定卡兩個數字、分頁標題 | R1 第 2、3、8、9 條，R3 全部 |
| 4 | 通知 | `PendingGate` 帶 `auto`、頁內提示與桌面通知標明 | R4 全部 |

Boundary 3 與 4 都依賴 2；2 依賴 1 只在驗證站要錄畫面這一點。

## 4. Architecture

```mermaid
flowchart LR
  A[waiting.ts 算 WaitingItem] --> B[Task.line.waiting_items]
  G[GateSettings 與 effective] --> H[handlingOf]
  B --> H
  H --> C[compareWaiting 比較函式]
  H --> D[AutoMark 標記]
  H --> E[兩種筆數]
  H --> F[PendingGate.auto]
  C --> L[輪播 區 手機 決定頁 導覽]
```

| 部分 | 說明 |
|---|---|
| `waiting.ts` | server 端，只多填兩個欄位 |
| `handlingOf` | 純函式，前端與測試共用 |
| 其他 | 前端既有元件，改成讀同一個屬性 |

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `seed/` 底下的任務與規格檔 | 新增或改 | 1 |
| `src/shared/model.ts` | `WaitingItem` 加 `cell`、`hold` | 2 |
| `src/server/line/waiting.ts` | 填 `cell`、`hold` | 2 |
| `src/shared/handling.ts` | 新增：`handlingOf`、`compareWaiting`、`countByHandling` | 2 |
| `src/web/decide/queue.ts` | 排序改用 `compareWaiting` | 2 |
| `src/web/mobile/MobileHome.tsx` | `waitingCards` 改用它 | 2、3 |
| `src/web/standing/cells.ts`、`WaitingList.tsx` | 輪播與待決定那一區改用它 | 2、3 |
| `src/web/nav/NavBar.tsx` | 導覽目標跟著新順序，筆數不動 | 2 |
| `src/web/state/AutoMark.tsx` | 新增：標記元件 | 3 |
| `src/web/standing/StatusCard.tsx`、`StatusRow.tsx`、`src/web/decide/Header.tsx`、`src/web/mobile/MobileHome.tsx`、`src/web/styles.css`、`src/web/mobile/mobile.css` | 放標記與兩個數字 | 3 |
| `src/web/notify/title.ts`、`src/web/App.tsx` | 分頁標題兩個數字 | 3 |
| `src/shared/gate-notify.ts`、`src/web/notify/useGateWatch.ts`、`GateTip.tsx`、`desktop.ts` | 通知帶 `auto` | 4 |
| `src/web/help/` 的區塊說明 | 待決定那一節補一句 | 3 |

## 6. Components & Interfaces

### 6.1 `handlingOf`（Full Block）

碰到「會不會替廠主過關」的判斷，寫清楚。

```
handlingOf(task, settings, parent, item) → "auto" | "owner"
```

| 輸入 | 從哪來 |
|---|---|
| `task` | `Task`（`status_labels`、`severity.level`、`place.box`、`gate_labels`） |
| `settings` | `GateSettings \| null`。設定頁已讀；`null` 是還沒讀到 |
| `parent` | 主任務，沒有就 `null`。與 `queue.ts` 現有的 `parentOf` 同一個來源 |
| `item` | 這一筆在等的那一條 `WaitingItem`，或由 `PendingGate` 對到的那一格 |

判法，由上往下，第一條成立就回：

| 順序 | 條件 | 回 |
|---|---|---|
| 1 | `settings` 是 `null`，或 `status` 不是 `ok` | `owner`（R1.7） |
| 2 | 帶 `fac-needs-info`、`fac-needs-decision`、`fac-wont-do` | `owner`（R1.5） |
| 3 | `place.box` 是「異常」 | `owner`（R1.5） |
| 4 | `severity.level` 是 `major` | `owner`（R1.5） |
| 5 | `item.hold` 為真 | `owner`（R1.5） |
| 6 | `item.cell` 沒有 | `owner`（不認得是哪一格，不猜） |
| 7 | `effective(task, settings, parent).cells[item.cell]` 是 `auto` | `auto`（R1.4） |
| 8 | 其他（`stop` 或 `unreadable`） | `owner`（R1.6、R1.7） |

**一筆任務有多條在等**：只要有一條是 `owner`，整筆就是 `owner`。全部是 `auto` 才是 `auto`。沒有等待項目（只靠審查那一格加進來的）用 `cell: "review"`。

邊界條件：`gate_labels` 沒有欄位（舊資料）當 `[]`，`effective()` 已處理。

### 6.2 `WaitingItem` 兩個新欄位（Full Block）

| 欄位 | 型別 | 填什麼 | 從哪來 |
|---|---|---|---|
| `cell` | `"requirements" \| "design" \| "tasks" \| "review" \| "verify"`，選填 | `spec-gate` 填它的 `gate`；`fac-evidence` 填 `verify`；審查的由前端補 `review`；其他不填 | `waiting.ts` 已經手上有 |
| `hold` | `true`，選填 | 該筆 `spec.json` 有 `hold` 字串且非空，只填在 `spec-gate` | `waiting.ts` 已經 `JSON.parse` 了 `spec.json` |

讀不到或格式不對的 `spec.json`：現有程式就是跳過那一份；這時沒有 `spec-gate` 項目，任務不會在待決定的規格那一格出現，與現況相同，不新增失敗路徑。

### 6.3 `compareWaiting`（Summary Only）

比較兩筆：先 `owner` 在前，再等級高的在前，再等最久的在前（沒有 `since` 的排最後），最後編號小的在前。等級與時間的比較沿用 `PipelineMap.tsx` 的 `compareSeverity`、`compareSince`，不另寫。

### 6.4 四個清單（Summary Only）

| 清單 | 現在 | 改成 |
|---|---|---|
| 決定頁與導覽（`queue.ts`） | `sortInBox` | `compareWaiting`。`oldestWaiting` 回新順序第一筆，函式名可不改 |
| 手機首頁（`waitingCards`） | `sortInBox` | `compareWaiting` |
| 待決定那一區（`WaitingList.tsx`） | `sortInBox` | `compareWaiting` |
| 待決定卡的輪播（`cells.ts` 的 `waitingItems`） | `bySince` | `compareWaiting` |

### 6.5 `AutoMark`（Full Block，有畫面）

灰色標記，內容是 auto 圖示加文字「代處理」。`handling === "owner"` 時不畫任何東西。圖示用 `icon-library` 現有圖示庫裡最接近的；沒有「A 加循環箭頭」就選最接近的並在 PR 內文寫選了哪一個。文字用文字節點，不靠顏色表達。標記不可被縮：標題截斷用 flex，標記 `flex-shrink: 0`。草圖見 `ui/auto-mark.html`。

畫面上每個欄位從哪來：

| 畫面欄位 | 從哪來 |
|---|---|
| 標記有沒有、哪一種 | `handlingOf` 的回傳，新增 |
| 待決定卡上段「要介入 N」「代處理 M」 | `countByHandling(tasks)`，新增，吃的是已經載入的 `Task[]` |
| 卡的「k/N」 | 輪播清單的長度，既有 |
| 決定頁頭的標記 | 該頁的 `Task` 與同一個 `handlingOf`，既有 `Header.tsx` 已拿到 `Task` |
| 手機卡的標記 | `waitingCards` 的每一筆，既有 |
| 分頁標題兩個數字 | `pendingGates` 的結果經 `handlingOf` 分兩堆，新增 |
| 等待時間、標題、等級 | 全部是既有欄位，不變 |

沒有欄位需要新的 API；`WaitingItem` 的兩個欄位在 `/api/load` 與 `/api/poll` 已經帶的 `Task.line` 裡。

### 6.6 通知（Full Block）

| 項目 | 規則 |
|---|---|
| `PendingGate` | 新增 `auto: boolean`。`key` 不變，仍是 `${number}:${gate}`（R4.4、R4.5） |
| 判斷 | `待補充`、`待裁決` 一律 `auto: false`。三個關卡用 `handlingOf` |
| 頁內提示（`GateTip`） | `auto` 的那一行帶 `AutoMark` |
| 桌面通知 | 單筆：標題 `#N 到了<關卡>（代處理）`。多筆：內文每筆 `auto` 的後面加「（代處理）」，標題不變。`tag` 不變 |
| 已通知過的不重通知 | `known` 只存 `key`，之後改成要介入也不重發（R4.5） |

邊界：`useGateWatch` 要拿得到 `GateSettings`。它在 `GateSettingsProvider` 裡，直接用 `useGateSettingsContext()`；讀不到就全部當 `owner`，通知不標「代處理」，與 R1.7 一致。

## 7. Data Models

| 型別 | 變動 |
|---|---|
| `WaitingItem` | 加 `cell?`、`hold?` |
| `PendingGate` | 加 `auto: boolean` |
| `Handling` | 新增 `"auto" \| "owner"` |
| `Task`、`GateSettings`、`EffectiveGates` | 不變 |

## 8. System Flows

一次渲染：任務與設定已在記憶體 → 對待決定的每一筆呼叫一次 `handlingOf` → 排序、標記、筆數共用那份結果。

| 部分 | 多久被叫一次 | 一次做多少事 |
|---|---|---|
| `handlingOf` 與 `compareWaiting` | 跟著現有的畫面重算：首頁每次輪詢一輪、其他頁每 10 秒一次（`useGateWatch`）、決定頁每次 render | 對待決定那幾筆（個位數到上百）各做一次標籤與五格查表，記憶體內，不讀檔、不發請求 |
| 新增的網路請求 | 0 | 0 |

分頁標題與通知用同一份 `pendingGates` 的結果，不另外掃一次任務。

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| `handlingOf` 單元 | 第 6.1 表每一條各一個案例；設定讀不到；一筆有兩條等待項目其中一條要介入；`gate_labels` 缺欄位 |
| `compareWaiting` 單元 | 要介入先於代處理；同種內等級再等待；沒有 `since` 排最後；同編號穩定；只有代處理（R2.6）；0 筆、128 筆 |
| `waiting.ts` | `spec.json` 有 `hold` 與沒有；`fac-evidence` 的 `cell` |
| 元件 | `AutoMark` 的有與沒有；長標題下標記仍完整；待決定卡兩個數字含 0（R3.2）與全 0（R3.3）；手機、決定頁頭、區都帶標記 |
| 順序一致 | 同一份任務丟進四個清單，順序完全相同（R2.3–2.5） |
| 通知 | 代處理與要介入各發一次；同 key 改成要介入不重發；桌面通知文字含「代處理」；設定讀不到不標 |
| 請求預算 | 在測試裡數 `fetch` 次數：渲染待決定那幾處並跑 3 輪輪詢，新增的請求數必須是 0，超過就紅。跑在 `npm test` 裡 |
| 不變量 | 沒有新的會改 GitHub 狀態的按鈕；日誌不多出欄位（R5） |

## 10. Integration & Migration Notes

上線順序 1 → 2 → 3、4。`WaitingItem` 的兩個欄位是選填，舊的快取或 seed 沒有它們也跑得起來（`cell` 沒有就是 `owner`）。沒有資料搬移。

## 11. Open Questions / Risks

| 項目 | 處理 |
|---|---|
| 主導覽「等你決定」的筆數是否也分兩種 | R3 沒寫，這一筆不改，維持總數。要改就另開一筆 |
| 審查那一格的項目沒有 `WaitingItem` | `queue.ts` 現有 `waitingOnOwner` 在算；`handlingOf` 的 `item` 由它傳 `{ cell: "review" }` |
| 圖示確切是哪一個 | 照 requirements 的建議，實作站選並寫進 PR |
| seed 現在可能沒有「自動格」的設定 | 第 1 塊要先確認預覽讀到的 `GateSettings` 有一格是 `auto`，沒有就在 seed 補 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1、R1.4–R1.7 | 6.1 `handlingOf`、6.2 |
| R1.2、R1.3、R1.8、R1.9 | 6.5 `AutoMark` |
| R2.1、R2.2、R2.6 | 6.3 `compareWaiting` |
| R2.3–R2.5 | 6.4 四個清單 |
| R3.1–R3.3 | 6.5 `countByHandling` |
| R3.4 | 6.5 分頁標題 |
| R4.1–R4.5 | 6.6 通知 |
| R5.1–R5.4 | 第 2 節 Non-Goals、第 8 節請求數為 0、`handlingOf` 在前端用既有的設定 |
