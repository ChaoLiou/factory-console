# 設計文件 — ui-wording

## 1. Overview

照 #355 的對照表改控制台畫面上的字。不改版面，不改資料，不改識別字。

字散在三種地方：

| 種類 | 例子 | 怎麼改 |
|---|---|---|
| 畫面上直接寫的字 | 按鈕、標題、副標 | 就地換字串 |
| 當作識別字用的字 | `Box` 型別的值「畫面分支」「補資訊」「待決定」「不做」，同時是畫面上框的名字 | 一起改，見第 3 節 Block 1 |
| 測試裡寫死的字 | 斷言裡的舊字 | 跟著改，不動斷言結構 |

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 畫面上的字與對照表「改成」欄一字不差 | 改版面、改資料欄位、改路由 |
| 「待決定」是「待核准」的超集合，畫面與名詞表一致 | 改 `fac-*` 標籤、`spec.json` 欄位名、檔名 |
| 手機版與讀取畫面同一張表 | 改 `SPEC.md`、`docs/design/ui-remap/`、`CONTEXT.md` 共用那一節 |
| `CONTEXT.md`「這個產品」補六個新詞 | 改表上沒列的字 |

## 3. Boundary Commitments

| Block | 名稱 | 管哪些檔案 | 為什麼獨立 |
|---|---|---|---|
| 1 | 共用詞彙 | `src/shared/model.ts`、`src/shared/gate-notify.ts`、`src/server/line/place.ts`、`src/web/map/layout.ts`、`src/web/map/PipelineMap.tsx`（圖示對照）、`src/web/state/*`、`src/web/detail/Now.tsx` 的 `STATE_TEXT`、`CONTEXT.md`「這個產品」，以及測試裡用到上述詞的斷言 | `Box` 的值被每一頁用。它先改，後面的塊才有穩定的詞可用 |
| 2 | 產線頁與手機版 | `src/web/nav/*`、`src/web/dispatch/*`、`src/web/standing/*`、`src/web/map/*` 的其餘字串、`src/web/line/*`、`src/web/mobile/MobileHome.tsx`、`MobileShell.tsx`、`MobileAnswer.tsx`、`src/web/actions/NewTask.tsx`、`Triage.tsx` 的「等你決定」 | 首頁與手機首頁 |
| 3 | 已完成頁 | `src/web/history/*` | 一頁一塊 |
| 4 | 規格書頁 | `src/web/specs/*`、`src/web/mobile/MobileSpec.tsx` | 一頁一塊，含手機規格頁 |
| 5 | 任務頁 | `src/web/detail/*`（`Now.tsx` 的 `STATE_TEXT` 除外）、`src/web/relations/*`、`src/web/related/*` | 一頁一塊 |
| 6 | 決定頁與讀取畫面 | `src/web/decide/*`、`src/web/load/*` | 兩處都小 |

**Block 1 排第一。** 其他五塊都 blocked-by 它。2 到 6 彼此不相依。

## 4. Architecture

沒有新架構。改的是字串常數與 JSX 裡的文字。

兩個要注意的形狀：

1. **`Box` 的值就是畫面上的字。** 任務在圖上的位置是 `Place.box`，server 的 `place.ts` 算出來，前端直接當標籤畫。要改畫面，就是改這幾個值。
2. **類型的中文是顯示，不是資料。** `fac-kind-bug` 等標籤與篩選用的值不動，只改畫面上的對照。

## 5. File Structure Plan

不新增檔案。改的檔案按第 3 節的塊列。找該改的字串：拿 #355 內文表格的「原本」欄去 `src/` grep，一處一處對。

## 6. Components & Interfaces

### Block 1：共用詞彙（Full Block）

**深度：Full Block。** 它碰共用型別，且有一個會出事的順序。

| 改什麼 | 從 | 到 |
|---|---|---|
| `Box` 的值 | 畫面分支 | 畫面稿 |
| | 補資訊 | 待補充 |
| | 待決定 | 待裁決 |
| | 不做 | 不處理 |
| `GateName`（`gate-notify.ts`） | 「補資訊」「待決定」 | 「待補充」「待裁決」 |
| 狀態圖示文字 | 工人跑中、等廠主、排隊 | 進行中、待決定、待派工 |
| `Now.tsx` 的 `STATE_TEXT` | 同上 | 同上 |

**順序（邊界條件）：舊的「待決定」要先改成「待裁決」，才能把別的詞改成「待決定」。** 舊的「待決定」是 `fac-needs-decision` 那一框；新的「待決定」是超集合（Requirement 2）。兩個意思用同一個字串，漏改一處就會讓框與狀態圖示混在一起，測試還可能照樣過。

驗：改完之後在 `src/` 裡 grep「待決定」，每一處都要說得出它是超集合的意思，不是 `fac-needs-decision` 那一框。

`GateName` 是通知用的，內容也跟著改，通知字樣才與畫面一致。

名詞表（Requirement 8）：

| 條目 | 內容 |
|---|---|
| 待決定 | 所有需要廠主介入的任務。是待核准的超集合。_避免_：等你決定、等廠主 |
| 待核准 | 落在規格、審查、驗證三個關卡與畫面稿的任務。_避免_：等核准 |
| 待派工 | 狀態圖示 queued：已在隊列，等派工起工人。_避免_：排隊 |
| 待補充 | `fac-needs-info`：任務講不清楚，等廠主補。_避免_：補資訊 |
| 待裁決 | `fac-needs-decision`：要廠主決定，或內文有疑似指令。_避免_：待決定（太寬，與超集合撞名） |
| 任務串 | 一筆主任務與它的子任務與前後關係串成的一條。_避免_：脈絡、主單串 |

另加一段說明：畫面上的「產線」「步驟」是廠主選的標籤。共用那一節的 _避免_ 管文件與程式碼的行文，不管畫面標籤。

### Block 2：產線頁與手機版（Summary Only）

照 #355「產線頁（首頁）」那張表逐條換。手機首頁、手機外殼、回答頁用同一組詞。等待時間寫「已等 N 天…」（`AgeBadge.tsx`）。

「待決定」的筆數：主導覽與右欄都從 `waitingTasks()` 來，是同一個函式，本來就相等。這一塊不改函式，只在測試裡確認（Requirement 2 第 4 條）。

### Block 3：已完成頁（Full Block）

**深度：Full Block。** 類型有顯示與資料兩個面。

| 欄位 | 在畫面那一側從哪裡拿 |
|---|---|
| 類型的中文 | 現有的類型值（`feature`、`bug`、`copy`、`chore`）。加一個顯示用的對照：功能、修錯、文案、雜務 |
| 篩選用的值 | 不變，仍是原本的值 |
| 任務串、N 筆主任務、M 筆子任務 | 現有的 `threads.ts` 算出的數字，只換字 |
| 「來自 #N」 | 現有的衍生關係，只換畫面上的字 |

邊界：下拉的選項值與表格欄的資料不變。對照只在畫出來那一刻套。

### Block 4：規格書頁（Summary Only）

三道顯示成需求、設計、拆單。檔名與 `GATES` 的值不動，只加畫面上的對照。true／false 畫成 ✓／—。表格欄、核准區標題照表。手機規格頁同組詞。

### Block 5：任務頁（Summary Only）

區塊標題與副標照表。「容器」改成「container」（廠主選的英文）。PR 狀態與 CI 狀態的對照換字。快取提示寫「N 分鐘前更新」，按鈕寫「更新」；失敗訊息「重新讀取失敗」不在表上，不動。

### Block 6：決定頁與讀取畫面（Summary Only）

決定頁三處照表。空頁寫「無」並保留「回產線」。讀取畫面表上沒有的字不動。

## 7. Data Models

不動。沒有新欄位，沒有型別形狀的改變。`Box` 只是字面值換了。

## 8. System Flows

不變。一筆請求怎麼走與這一筆無關。

## 9. Testing Strategy

| 層 | 怎麼驗 |
|---|---|
| 單元與元件測試 | 斷言裡的舊字換成新字，斷言結構不動（Requirement 9） |
| 舊字掃描 | 每一塊做完，拿那一塊對照表的「原本」欄 grep 該塊管的檔案，非測試檔案不該再有。表上標「不變」的字除外 |
| 兩處一致 | 手機版與桌面版用同一個詞（Requirement 7 第 3 條）。同一個詞在兩邊的測試各有一條斷言 |
| 驗證站 | 錄各頁畫面，廠主一眼對照表 |
| 全部 | `npm test` 與型別檢查全過 |

## 10. Integration & Migration Notes

Block 1 先合併，其他五塊依序或並行。每一塊合併後 CI 都要綠：測試裡的字跟著那一塊的程式碼一起改，不留到後面。

Block 1 動到 `Box` 的值，其他頁的測試若引用它也在 Block 1 裡改。

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| 讀取畫面「可能少列『等你核准規格』的任務」（`load/gaps.ts`） | 這句不在對照表上，也不是表上任何一條的原字。照「表上沒有的字不動」不動。廠主若要改，另開一筆 |
| `Triage.tsx` 的「等你決定」是面板標題 | 它是廠主在分辨站要做決定的那一塊，歸在 Block 2 照「待決定」改。若廠主覺得該是「待裁決」，核准時說 |
| 資訊性文字裡的舊詞 | 註解與 `factoryRows.ts` 的「等廠主補資訊」是描述標籤的說明，不在表上，不動 |
| 「待決定」撞名 | 見 Block 1 的順序。這是這一筆最容易出事的地方 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1–R1.4 | Block 2（用到的詞來自 Block 1） |
| R2.1、R2.2 | Block 1（`Box` 與名詞表） |
| R2.3 | Block 1（狀態圖示文字） |
| R2.4 | Block 2（沿用 `waitingTasks()`，測試確認） |
| R3.1–R3.6 | Block 3 |
| R4.1–R4.6 | Block 4 |
| R5.1–R5.7 | Block 5 |
| R6.1–R6.4 | Block 6 |
| R7.1 | Block 2（首頁、回答頁）、Block 4（規格頁） |
| R7.2 | Block 6 |
| R7.3 | Block 1、2、4（共用詞、測試斷言） |
| R8.1–R8.5 | Block 1 |
| R9.1–R9.3 | 每一塊 |
