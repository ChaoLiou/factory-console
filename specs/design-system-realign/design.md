# 設計文件 — design-system-realign

來源任務：#496。需求見 `requirements.md`（已核准）。規範見 `docs/design-system.md`。

## 1. Overview

把 #469（`specs/status-cards-kpi/`）與 #474（`specs/pipeline-map-card-row/`）兩份 design 改成與規範一致。**只改文件，不寫 code，沒有畫面。**

廠主對 requirements 的三題都答「照建議」，結果定下來：

| 題 | 廠主答 | 這一道怎麼用 |
|---|---|---|
| 1 | 照建議：改 R11.2，讀取失敗時下段寫「讀取失敗」 | #469 的 R11.2 一句話改掉，design 與 tasks 跟著改（A6） |
| 2 | 照建議：不改 R2，外框走主題色階，design 寫明是規範的例外 | A7 只改 design 的寫法，R2 不動 |
| 3 | 照建議：不動 `approved`，改完在 #469、#474 各留一則留言寫改了哪幾處 | 兩份 `spec.json` 不動 |

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| A1 至 A8、B1 至 B5 每一列都落成 design 裡的一句具體寫法 | 改 #469、#474 的其他驗收條件、已定的事 |
| `tasks.md` 的完成狀態跟著改，仍然檢查得了 | 第 1 塊（#483、#479）的內容 |
| 還開著的子任務內文與 `tasks.md` 同字 | 規範本身、已上線的元件 |
| | 實作 #469、#474 後面的塊 |

## 3. Boundary Commitments

| # | Boundary | 一句話 | 合併後 CI |
|---|---|---|---|
| 1 | status-cards-kpi 對照 | 改 `specs/status-cards-kpi/` 的 `design.md`、`tasks.md`，與 `requirements.md` 的 R11.2 那一句 | 綠：只動 Markdown |
| 2 | pipeline-map-card-row 對照 | 改 `specs/pipeline-map-card-row/` 的 `design.md`、`tasks.md` | 綠：只動 Markdown |

兩塊互相沒有依賴，各自對應一組子任務（#484、#485、#486；#480、#481）。**這兩塊沒有畫面，驗證：沒有可操作的畫面，證據指向 diff 與文字比對。**

## 4. Architecture

```mermaid
flowchart LR
  D[docs/design-system.md] --> B1[塊 1]
  D --> B2[塊 2]
  B1 --> S1[status-cards-kpi]
  B2 --> S2[pipeline-map-card-row]
  S1 --> I1[#484 #485 #486]
  S2 --> I2[#480 #481]
```

規範是輸入，兩份功能規格是輸出，子任務內文跟著輸出。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `specs/status-cards-kpi/design.md` | 改 6.1 邊界、6.2、6.4、9、11 | 1 |
| `specs/status-cards-kpi/tasks.md` | 改 2.1、3.2 的完成狀態 | 1 |
| `specs/status-cards-kpi/requirements.md` | 只改 R11.2 一句（問題 1 的答案） | 1 |
| `specs/pipeline-map-card-row/design.md` | 改 6.1、6.2、9、11 | 2 |
| `specs/pipeline-map-card-row/tasks.md` | 改 2.2、2.3 的完成狀態 | 2 |

不動：兩份 `spec.json`、第 1 塊的內容、`docs/design-system.md`、`.factory/contract.json`、`src/`。

## 6. Components & Interfaces

### 6.1 塊 1：#469 要改的寫法（Full Block，碰已核准的檔案）

每一列：改哪一節、改成什麼。

| # | 改哪裡 | 改成 |
|---|---|---|
| A1 | design 6.2 下段結構「號碼（等寬、固定寬度）」 | 號碼用 Mantine `Code`，`fz="xs"`，固定寬度 |
| A2 | 6.2 標題「`title` 屬性是完整標題」 | 標題 `truncate`，外面包 Tooltip，內容是完整標題；標題是 `null` 時不包 |
| A3 | 6.2 新增一小張表：文字角色 | 標籤＝Field Label；大數字＝Primary Metric（`fz={24} fw={700}`，等寬數字，警示或超標 `c="red.6"`）；膠囊時間＝Secondary Metric（等寬數字）；「沒有」「讀取失敗」＝Secondary Text |
| A4 | 6.2 卡的結構 | 三段：Header（標籤、圖示、「可能少算」、問號）、Metric（大數字與「筆」，`align="baseline"`）、Footer（下段）。對外的分隔線與下段行為不變 |
| A5 | 6.4 樣式、5 的 `styles.css` 列 | 卡與下段用 Mantine 元件與 props，顏色走色階。樣式檔只留：等寬數字共用 class（`font-variant-numeric: tabular-nums`）、滑動動畫、`prefers-reduced-motion`、窄螢幕的容器查詢。9 的「`stat-` 區塊沒有寫死色碼」改成「卡的樣式沒有寫死色碼」 |
| A6 | 6.1 邊界條件前兩列、`Card` 型別、6.2「空」列 | 見下面 |
| A7 | 6.4 外框那一句 | 見下面 |
| A8 | 6.1 `shortSpan` | 不改。加一句：膠囊的 `2天`、`3時`、`45分` 是持續時間，不是時間戳，規範「時間寫絕對時間」不適用 |
| — | 11 第 5 條 | 改成：文字角色、排版、資料呈現、寫法以規範為準；版面、外框的顏色語意與 R2 以 requirements 為準；兩者版面也衝突時實作站在 `_偏離原計畫_` 寫出來 |

**A6 讀取失敗（廠主答：改）：**

| 項目 | 改成 |
|---|---|
| `Card` 型別 | 新增欄位 `failed`（`boolean`）。只有進行中卡可能是 `true`，其餘卡永遠 `false` |
| `failed` 的值 | `runs` 是 `null` 或 `ok` 是 `false` 時 `true`；否則 `false` |
| 進行中有 `count` 但沒有任何一筆有開始時間 | `failed` 是 `false`、`items` 空。這不是讀取失敗，是沒有可輪播的筆，下段寫「沒有可顯示的時間」，Secondary Text |
| 畫面 | `failed` 為 `true` 時下段寫「讀取失敗」（Secondary Text，狀態顏色加文字，不只靠顏色）；大數字照舊顯示原本讀得到的筆數 |
| 6.2「空」列 | `count` 為 0 寫「沒有」；`failed` 為 `true` 寫「讀取失敗」；`count` 大於 0 而 `items` 空且不是失敗，寫「沒有可顯示的時間」 |
| 畫面靠什麼區分 | 靠 `failed`，不再靠 `count` 與 `items` 的組合猜 |
| requirements | R11.2 改成：`If 讀取任務或動作紀錄失敗, then the 進行中卡 shall 顯示原本讀得到的筆數，下段寫「讀取失敗」，不顯示猜測的時間。` |

廠主原話（#496，回答三題）：「照建議」。

**A7 外框（廠主答：不改 R2）：**

| 項目 | 改成 |
|---|---|
| 顏色 | 一律走主題色階：待決定的橘用 `orange`，異常用 `red`，重大用等級的紫色 `--sev-s3`，不另寫死色碼 |
| 寫明例外 | 6.4 加一句：R2 的外框（待決定橘、重大紫、異常虛線、進行中與待派工無框）是 requirements 已定的版面，不照規範 Status Card 的四種外框狀態（running blue、warning yellow、error red、idle gray）。理由：廠主在 #469 看過草圖說「好」，兩個畫面的卡長得不一樣是已知的代價 |
| 其他 | 規範只管顏色吃色階，這一點照做 |

欄位從哪來（4.4）：`failed` 由 `computeCards` 的 `runs` 參數算出，`runs` 已是現有參數，不新增介面，也不改 server。#484 的限定介面不變，仍只動 `cells.ts`。

### 6.2 塊 2：#474 要改的寫法（Full Block，碰已核准的檔案）

| # | 改哪裡 | 改成 |
|---|---|---|
| B1 | design 6.1 欄位表「`#編號`」 | `#編號` 用 Mantine `Code`，`fz="xs"`。`MapCard` 的結構不動，只換元件 |
| B2 | 6.1「完整標題」 | 標題一行截斷，外面包 Tooltip，內容 `#編號 標題`。取代 `title` 屬性 |
| B3 | 6.1 欄位表，等待時間與「＋N 筆」的 N | 兩者用共用的等寬數字 class（`font-variant-numeric: tabular-nums`） |
| B4 | 6.2 標題 | 標題用 Secondary Text（`fz={13}`），**不用 Primary Title**。偏離理由寫進 design：130px 寬要放得下 8 個中文字（R2.4），16px 放不下。這一條對到 R2.4 |
| B5 | 6.2、5 的 `styles.css` 列 | `.box-cards` 格線仍在樣式檔（Mantine 沒有 `auto-fill` 加 `min()` 的 prop）；其餘用 props；顏色走色階；卡片是 Flex 子項目的地方，子項目 `miw={0}`，標題 `truncate` |

欄位從哪來：這一塊沒有新欄位。Tooltip 的內容 `#編號 標題` 來自 `Task.number`、`Task.title`，都是既有型別。

### 6.3 兩塊共同的做法（Summary Only）

每一列改完，在 design 裡原處改寫，不另開附錄。不照規範的地方（A7、B4、A8）各寫一句「不照規範，理由」，讓審查站看得到。改完在 #469、#474 各留一則留言，寫改了哪幾處（廠主答問題 3）。

### 6.4 還開著的子任務（Summary Only）

#484、#485、#486、#480、#481 的內文要跟著 `tasks.md` 改成同字。誰來改見第 11 節第 1 條。

## 7. Data Models

不新增、不修改任何型別。A6 的 `failed` 是 #469 design 裡 `Card` 的欄位，只在 `cells.ts` 內部，由第 2 塊（#484）實作。

## 8. System Flows

不適用。沒有請求，沒有輪詢，沒有計時器，不排請求預算的測試。

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 |
|---|---|
| A1 至 A8、B1 至 B5 每一列都落成文字 | 對 diff 逐列比對 requirements 的「對照結果」兩張表 |
| #469 的 R11.2 與 design 6.1、6.2、`tasks.md` 2.1、3.2 說同一件事 | 在這四處搜尋「下段沒有任何字」，要 0 筆 |
| 第 12 節的對照表仍然完整 | 兩份 design 的第 12 節各條驗收條件仍對到某一塊 |
| `tasks.md` 仍可檢查 | 每一條完成狀態是從外面看得到的狀態，標籤 `_Requirements_`、`_Boundary_` 都在 |
| 第 1 塊沒被動到 | 兩份 `tasks.md` 的第 1 塊、`[x]` 勾選與 `_偏離原計畫_` 與改前逐字相同 |
| 兩份 `spec.json` 沒被動到 | diff 不含 `spec.json` |

CI 沒有針對規格文字的測試，靠審查站讀 diff。

## 10. Integration & Migration Notes

兩塊各一個 PR，互相不等。合併順序無所謂。每一塊合併後 `factory-checks` 都過（只動 Markdown）。#469、#474 後面的塊在這一筆關掉之前不開工（任務上已掛）。回滾就是 revert 該 PR。

## 11. Open Questions / Risks

| # | 項目 | 定的做法 | 錯了會怎樣 |
|---|---|---|---|
| 1 | 規格站只能改自己那一筆的 `specs/<feature>/`，改不了 #469、#474 的檔案，也不編輯既有子任務。所以改檔與改子任務內文排給實作站 | 兩塊的子任務明寫要改的檔案；內文改寫由同一塊的工人用 `gh issue edit` 做 | 實作站若沒有改 issue 的權限，工人會在 PR 裡寫「子任務內文待改」並停下來；那時請廠主或規格站補。這是已知的缺口，列進工廠回饋 |
| 2 | 改已核准的檔案而不動 `approved` | 廠主答「不動」 | 審查站要讀 diff，靠這一筆 design 的核准補上 |
| 3 | 實作站被限定「只做任務寫明的事」，而這兩塊要改別的功能的規格 | 子任務內文逐列寫 6.1、6.2 的表，不讓它自己判斷 | 工人改多或改少，審查站會標出 |
| 4 | #484 若已開工 | 它還沒開（blocked-by 這一筆）。若已開，塊 1 的 PR 要先與它對齊 | 衝突在 PR 上才發現 |

沒有會改範圍的未決事項。

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| R1.1–1.3 找出衝突 | requirements 的「對照結果」；6.1、6.2 逐列落成寫法 |
| R2.1–2.4 改 #469 的 design | 6.1（A1–A5、A6、A7、11 第 5 條） |
| R2.5 第 1 塊不動 | 5 不動清單、9 |
| R3.1–3.3 改 #474 的 design | 6.2（B1–B5，B4 寫明理由） |
| R3.4 第 1 塊不動 | 5 不動清單、9 |
| R4.1–4.2 tasks 跟著改 | 6.1、6.2，見 `tasks.md` |
| R4.3 子任務內文 | 6.4、11 第 1 條 |
| R4.4–4.5 已關的子任務與 `spec.json` 不動 | 5 不動清單、9 |
| R5.1–5.2 改完之前不實作 | 10（任務上已掛 blocked-by） |

| 塊 | 滿足的驗收條件 |
|---|---|
| 6.1 塊 1 | R2、R4.1–4.3 |
| 6.2 塊 2 | R3、R4.1–4.3 |
| 6.3、6.4 | R4.3 |

每一條驗收條件都對到某一塊，每一塊都有驗收條件。
