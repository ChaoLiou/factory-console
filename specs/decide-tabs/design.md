# 技術設計 — decide-tabs

來源任務：#974。需求見 `requirements.md`，畫面見 `ui/decide-tabs.html`。承接 `specs/decide-three-groups/design.md`（#882）。

## 1. Overview

只改前端的字與版面，分段判法不動。

- 三段的名字換成「親自決定」「待開工」「自動決定」，`HANDLING_NAME`、`SECTIONS`、分頁標題、桌面通知、待決定卡上段與輪播標記、`CONTEXT.md` 都讀或照抄這一組。
- 待決定那一區與手機首頁：三個 `SectionHead` 疊起來，換成一條 tab 列，一次只畫選中那一段。
- 待決定那一區每張卡的框名前面加 icon，新增一張「框名 → 卡上 icon」的表，產線圖的 `BoxIcon` 不動。
- 卡上那一句（`waiting-what`）：`noteText` 改成照新字表。server 產的 `line.waiting` 不動，別處還在用。
- 關聯那一行：`relationLine` 只回「擋住 #A #B」、空字串或「擋誰未知」。

`src/server/`、`src/shared/model.ts`、`src/shared/handling.ts`（分段判法）不動。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 三段改名，一處定義，其他處讀它 | 改 `taskHandling`、`compareWaiting`、`countByHandling` 的判法與順序 |
| tab：待決定那一區與手機首頁 | 待決定卡輪播改成 tab |
| 框名前 icon | 改產線圖的 icon、手機卡片加框名 icon |
| `noteText` 換字、`PARKED_NOTE` 拿掉 | 改 `src/server/line/waiting.ts` 的字（詳細頁、手機類別行、歷史頁還在用） |
| `relationLine` 換字 | 改決定頁頭、歷史頁的「還沒有資料」 |
| `CONTEXT.md` 換字 | 待決定那一區的高度（#877） |

## 3. Boundary Commitments

| # | Boundary | 做什麼 | 碰到哪些驗收條件 |
|---|---|---|---|
| 1 | 名字與說明 | `HANDLING_NAME`、`SECTIONS` 換字；`noteText` 與 `HandlingNote` 換字、待開工不寫那一句；待決定卡上段與輪播標記、分頁標題、桌面通知、決定頁頭、`CONTEXT.md` | R2 全部，R4 全部，R1.1 的名字 |
| 2 | tab | 新增 `HandlingTabs`；`WaitingList` 與 `MobileHome` 改用它；樣式 | R1 全部 |
| 3 | 框名 icon | 新增卡上 icon 對照表；`WaitingList` 每張卡框名前畫 icon | R3 全部 |
| 4 | 關聯那一行 | `relationLine` 換字 | R5 全部 |

依賴：2 與 3 都改 `WaitingList.tsx`，3 等 2（改同一個檔，先後做免衝突）。2 讀 1 的 `SECTIONS` 新名字，2 等 1。4 只改 `relationLine.ts` 與它的測試，不用等。R6 靠第 8 節請求量為 0 與不新增按鈕，四塊都遵守。

## 4. Architecture

```mermaid
flowchart LR
  T[已載入的 Task 與 HandlingCtx] --> G[groupWaiting]
  G --> W[WaitingList]
  G --> M[MobileHome]
  S[SECTIONS 與 HANDLING_NAME] --> TB[HandlingTabs]
  TB --> W
  TB --> M
  N[noteText] --> HN[HandlingNote]
  HN --> W
  HN --> M
  HN --> H[決定頁頭]
  S --> TI[分頁標題 桌面通知 待決定卡]
  I[卡上 icon 表] --> W
  R[relationLine] --> W
```

| 部分 | 說明 |
|---|---|
| `groupWaiting` | 既有，回三組已排好的任務，不改 |
| `HandlingTabs` | 新。收三組與筆數，自己管選中哪一個，畫 tab 列與選中那一段的內容 |
| 其他 | 既有元件，改字 |

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/web/state/AutoMark.tsx` | `HANDLING_NAME`、`SECTIONS` 換字；`noteText` 換字；`PARKED_NOTE` 拿掉；`HandlingNote` 待開工回 `null`；`SectionHead` 不再被首頁用，保留給測試或刪掉由實作站判 | 1 |
| `src/web/standing/StatusCard.tsx`、`src/web/standing/cells.ts` | 上段「親自決定 N・待開工 M・自動決定 K」；輪播標記 `label` 換字 | 1 |
| `src/web/notify/title.ts` | 分頁標題換名 | 1 |
| `src/web/notify/desktop.ts`、`src/web/notify/GateTip.tsx` | 「（代處理）」換成「（自動決定）」；GateTip 現在沒有這個標記，不新增 | 1 |
| `src/web/decide/Header.tsx` | 讀 `HANDLING_NAME`，名字隨它換；說明用新的 `noteText` | 1 |
| `CONTEXT.md` | 待決定區塊說明、狀態卡說明換字 | 1 |
| `src/web/state/HandlingTabs.tsx` | 新增 | 2 |
| `src/web/standing/WaitingList.tsx`、`src/web/mobile/MobileHome.tsx` | 三段疊起來改成 `HandlingTabs` | 2 |
| `src/web/styles.css`、`src/web/mobile/mobile.css` | tab 列、選中底線、0 筆空段 | 2 |
| `src/web/icons/index.ts` | 新增 `CardBoxIcon`（框名 → icon） | 3 |
| `src/web/standing/WaitingList.tsx` | 卡頭框名前畫 icon | 3 |
| `src/web/standing/relationLine.ts` | 換字；`NO_DATA` 不再被這裡用 | 4 |
| 各自的測試檔 | 跟著改字 | 1–4 |
| `scripts/seed-verify.mjs` | 第 1075 行與 1217 行的「代處理」跟著換成「自動決定」 | 1 |

`src/server/` 與 `src/shared/` 不動。

## 6. Components & Interfaces

### 6.1 名字與說明（Full Block，字表要逐條對）

名字一處定義：

| 種類 | `HANDLING_NAME` 與 `SECTIONS.title` |
|---|---|
| `owner` | 親自決定 |
| `parked` | 待開工 |
| `auto` | 自動決定 |

`noteText(task)` 的 `what`（owner 那一句），由上往下第一條成立就回：

| 條件 | 寫 | 資料從哪來 |
|---|---|---|
| 帶 `fac-needs-info` | 回答分辨站的提問 | `Task.status_labels`，既有 |
| 帶 `fac-needs-decision` | 決定要做還是不做 | 同上 |
| 帶 `fac-wont-do` | 確認不做，關掉任務 | 同上 |
| 帶 `fac-evidence` | 看證據，合併或退回 | 同上 |
| `waiting_items` 第一條有 `gate`（需求、設計、拆任務） | 看<需求｜設計｜拆任務>，核准或退回 | `Task.line.waiting_items[].gate`，既有 |
| 帶 `fac-review-flagged` | 看風險說明，決定要不要往下走 | `Task.status_labels` |
| `line.waiting` 第一條是三種異常原因之一 | 同時帶兩個以上狀態標籤／對到兩個以上的 PR／狀態標籤不在派工表裡 | `Task.line.waiting`，既有。對照表以 `src/server/line/waiting.ts` 的整句為鍵，去掉前綴與括號 |
| 其他 | 保底，沿用現有的「要你處理」與「在<框名>等你」，不改 | `Task.place.box` |

最後一行是保底，需求沒有指定字，不改它。

順序與現有 `noteText` 一致（待補充、待裁決在前），只是字換了；`fac-wont-do`、`fac-evidence`、`fac-review-flagged` 在現有程式裡是靠 `line.waiting` 或 box 落到最後兩行，這裡改成直接看標籤，結果更可預測。

`auto` 那一句：`停在<關卡>，等派工`，`<關卡>` 沿用現有 `gate` 欄位（`CELL_NAME`，五種）。

`parked`：`HandlingNote` 回 `null`，`PARKED_NOTE` 拿掉，卡上不留空字、不留空的 `<p>`（R4.2）；`waiting-what` 那一行在 `parked` 時整個不畫，不佔高度。

長標題：說明用 `flex-shrink: 0`、不截斷，標題才截斷，沿用 #882 的樣式（R4.5）。

不靠顏色表達：整句是文字節點。

決定頁頭：`Header.tsx` 已經用 `HANDLING_NAME[handling]` 與 `TaskHandlingNote`，改字之後自然同一份（R4.4）。

### 6.2 `HandlingTabs`（Full Block，有畫面）

```
HandlingTabs({
  groups: Record<Handling, Task[]>,
  label: string,
  render: (t: Task, handling: Handling) => ReactNode,
}) → ReactNode
```

| 項目 | 規則 |
|---|---|
| 選中 | 元件內的 `useState<Handling>("owner")`，頁面第一次打開預設 `owner`（R1.3）。重新讀取只換 `groups`，不重設狀態，所以保持（R1.3） |
| 三段合計 0 筆 | 呼叫端照現在寫「沒有」，不畫 `HandlingTabs`（R1.6）。元件不處理這種情況 |
| tab 列 | `role="tablist"`，三個 `role="tab"` 依序 owner、parked、auto；文字是「<名字> <筆數>」，0 也寫（R1.1、R1.2） |
| 選中標示 | `aria-selected="true"` 加底線，不只靠顏色（R1.7） |
| 內容 | `role="tabpanel"`，只畫選中那一組，順序就是 `groups` 的順序（R1.4）；選中那組是 0 筆，寫「0 筆」（R1.5） |
| 鍵盤 | 左右鍵在三個 tab 之間移動並選中，Home、End 到頭尾；選中的 `tabIndex=0`，其餘 `-1` |
| 手機 | 同一個元件，同一份 css，窄版 tab 列可以橫向塞進，名字加筆數不換行 |

畫面上每個欄位從哪來：

| 畫面欄位 | 從哪來 |
|---|---|
| tab 名稱 | `SECTIONS[].title`，既有，6.1 換字 |
| tab 上的筆數 | `groups[handling].length`，`groupWaiting` 的回傳，既有 |
| 選中那一段的每張卡 | 呼叫端傳進來的 `render`，內容與現在的 `card()`、手機 `m-card` 相同 |
| 選中哪一個 | 元件自己的 state，不進網址、不存檔 |

`SectionHead` 與 `.handling-sec` 樣式：首頁不再用，實作站清掉沒有人用的部分；`data-handling-group` 與 `data-handling-of` 屬性保留，現有測試靠它們。

### 6.3 框名 icon（Summary Only）

`CardBoxIcon` 與 `BoxIcon` 同型，鍵一樣是 `Box`，值照抄 `BoxIcon`，只把 `規格關卡`、`審查關卡`、`驗證關卡` 三個換成 `規格`、`審查`、`驗證` 的 icon（文件、放大鏡、攝影機）。寫成 `{ ...BoxIcon, 規格關卡: BoxIcon.規格, ... }`，產線圖的 `BoxIcon` 不動，所以規格關卡仍是旗子（R3.3）。卡頭 `<span className="waiting-box">` 前面放 `<Icon of={CardBoxIcon[place.box]} />`，圖標用 `aria-hidden`，文字照樣在（R3.4）。`place.box` 是既有欄位，型別是 `Box`。

### 6.4 `relationLine`（Summary Only）

回傳 `string`，空字串表示不寫字：

| 情況 | 回 |
|---|---|
| `relations` 沒給、讀取中、讀不到、沒有憑證 | 擋誰未知 |
| 有擋住別人 | 擋住 #A #B |
| 沒有擋住別人 | 空字串，`waiting-rel` 不畫字，左右位置不變（「決定」仍在右邊） |

資料還是 `relationOf(relations, number).blocks` 與 `relatedCards` 的狀態，既有。`關聯 N 筆` 的計數拿掉，`relatedCards` 仍被詳細頁用，不動。

## 7. Data Models

沒有型別變動。`Handling`、`Task`、`PendingGate`、`countByHandling` 的回傳都不變。新增：`HandlingTabs` 的 props（6.2）、`CardBoxIcon`（6.3）。

## 8. System Flows

一次渲染：任務已在記憶體 → `groupWaiting` 排好分三組 → `HandlingTabs` 只畫選中那一組。

| 部分 | 多久被叫一次 | 一次做多少事 |
|---|---|---|
| `HandlingTabs` | 跟著首頁現有的輪詢重畫，沒有新計時器；點 tab 才多一次 render | 三組已排好，只畫選中那一組，比現在畫三組少；不讀檔、不發請求 |
| `noteText` | 每張畫出來的卡一次 | 查幾次標籤陣列，記憶體內 |
| 新增請求 | 0 | 0 |

tab 選中是元件內 state，不寫 `localStorage`、不進網址，沒有憑證問題（R6.3）。

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| `noteText` 單元 | 第 6.1 兩張表每一列一個案例；`parked` 不寫；`auto` 五種關卡名；異常三種整句對照表，並釘住 `src/server/line/waiting.ts` 的整句，server 改字時這裡紅 |
| `HandlingTabs` 元件 | 預設 `owner`；0 筆的 tab 在、筆數寫 0；點 tab 只列那一段、順序同 `groupWaiting`；選中 0 筆寫「0 筆」；重新給 `groups` 後選中不變；`aria-selected`；左右鍵、Home、End；三段合計 0 筆時待決定那一區寫「沒有」且沒有 tab |
| `WaitingList`、`MobileHome` | 兩處都用 tab；`data-handling-of` 屬性還在；長標題下說明完整 |
| icon | 每個 `Box` 都有 icon；三個關卡用的是規格、審查、驗證的 icon；`BoxIcon` 三個關卡仍是旗子；icon 帶 `aria-hidden`、框名文字在 |
| `relationLine` 單元 | 擋住兩筆；沒擋住回空字串；讀取中、讀不到、沒有憑證、沒給關係都回「擋誰未知」；任何情況都不含「關聯」 |
| 舊字掃描 | 一條測試掃 `src/web`、`CONTEXT.md` 的非測試檔，不得出現「要你介入」「代處理」「等你說開始」「不用管」。`scripts/seed-verify.mjs` 也跟著換。這一條是 R2.1 的守門 |
| 其他字 | 待決定卡上段、輪播標記、分頁標題、桌面通知（單筆與多筆）、決定頁頭各一條 |
| 請求預算 | 在測試裡數 `fetch` 次數：渲染待決定那一區與手機首頁、切換三個 tab、跑 3 輪輪詢，新增的請求數必須是 0，超過就紅。跑在 `commands.test` 裡（R6.2） |
| 不變量 | 沒有新增會改 GitHub 狀態的按鈕或派工觸發（R6.1）；分段判法的既有測試全部不改仍綠（R6.4） |

## 10. Integration & Migration Notes

上線順序 1 → 2 → 3，4 隨時。每一塊合併之後 CI 都綠：1 只換字，測試一起換；2 只換版面；3 加 icon；4 換字。沒有資料搬移，沒有新設定。

`scripts/seed-verify.mjs` 寫死舊字，1 一起改，否則種子驗證會紅。

## 11. Open Questions / Risks

| 項目 | 處理 |
|---|---|
| 頁內提示 `GateTip` 現在沒有「（代處理）」標記，R2.5 說頁內提示也標 | 只換現有的字，不新增標記。沒有人要這個標記時，這條對頁內提示是空的。若廠主要加，另一筆 |
| `noteText` 保底那一行（沒有標籤也沒有 `line.waiting`）需求沒指定字 | 沿用現有，不改。實際上只有異常之外的少數舊資料會走到 |
| 異常三句靠 server 整句對照 | 測試釘住整句；server 改字時測試紅，不會悄悄落到保底 |
| 選中的 tab 在任務變少、選中那一組變 0 筆時 | 照 R1.5 寫「0 筆」，不自動跳走，廠主自己切 |
| 選中的 tab 不跨頁 | 離開首頁再回來重設成「親自決定」。廠主沒說要記，不存 |
| 和別的規格重疊 | 見下一節 |

## 跟別的規格重疊

| 規格 | 加的是同一個東西嗎 | 怎麼辦 |
|---|---|---|
| #734 usage-timeline | 不是，只是改同一個檔案：它在 `src/web/styles.css` 加第二區樣式，在 `scripts/seed-verify.mjs` 加第二區初始資料的檢查；這一份加 tab 樣式，並把 `seed-verify.mjs` 裡的舊字換掉 | 不用等 |
| #868 usage-monitor-report | 不是，只是改同一個檔案：它在 `src/web/styles.css` 加報告區樣式，在 `scripts/seed-verify.mjs` 加檢查；這一份加 tab 樣式與換字 | 不用等 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1、R1.2 | 6.2 tab 列 |
| R1.3 | 6.2 選中的 state |
| R1.4、R1.5 | 6.2 內容 |
| R1.6 | 6.2 三段合計 0 筆 |
| R1.7 | 6.2 選中標示與鍵盤 |
| R2.1 | 6.1 名字一處定義，第 9 節舊字掃描 |
| R2.2、R2.3 | 6.1 `HANDLING_NAME`，`StatusCard.tsx`、`cells.ts` |
| R2.4 | `title.ts` |
| R2.5 | `desktop.ts`、`GateTip.tsx`（見第 11 節） |
| R2.6 | 6.1 決定頁頭 |
| R2.7 | `CONTEXT.md` |
| R3.1–R3.4 | 6.3 |
| R4.1–R4.5 | 6.1 |
| R5.1–R5.4 | 6.4 |
| R6.1–R6.4 | 第 2 節 Non-Goals、第 8 節、第 9 節請求預算與不變量 |
