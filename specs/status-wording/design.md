# 設計文件 — status-wording

## 1. Overview

把控制台畫面與問號說明裡當狀態名用的舊詞，換成 `CONTEXT.md` 名詞表上的詞。只換字，不動資料流、排序、筆數、連結。

廠主對 requirements 的兩個待答題回了「照建議」：

> 照建議

照建議的意思：

- 程式碼註解的「等廠主」不換。
- 導覽、手機頁、讀取缺口提示的「等你決定」「等核准」「等你核准規格」換成待決定、待核准。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 換掉畫面可見文字與 `aria-label` 裡的「等廠主」 | 改程式碼註解 |
| 換掉問號說明（`CONTEXT.md`「這個產品」）裡當狀態名用的「等廠主」 | 改 `CONTEXT.md` 共用那一節 |
| 換掉三個畫面字串：「等你決定」「等核准」「等你核准規格」 | 改 `specs/*/`、`docs/factory-log.md`、`seed/`、`scripts/seed-verify.mjs` |
| 測試跟著新字改 | 改任何排序、篩選、路由、型別 |

## 3. Boundary Commitments

| # | Boundary | 內容 |
|---|---|---|
| 1 | 待決定區塊與狀態列 | `Waiting.tsx`、`StatusRow.tsx`、`LineView.tsx` 的字，加上它們的測試 |
| 2 | 導覽、手機頁、讀取缺口的字 | 「等你決定」「等核准」「等你核准規格」所在的畫面字串，加上它們的測試 |
| 3 | 問號說明 | `CONTEXT.md`「這個產品」裡當狀態名用的「等廠主」，加上 `blockHelp.test.ts` 的範例文字 |

三塊互不依賴，沒有排序要求。

## 4. Architecture

沒有架構改動。每一處都是 React 元件裡的字串常數或 `CONTEXT.md` 的一句話。`parseBlockHelp` 只認標題與小節名（`區塊說明`、`####`、`#####`），不認內文用詞，所以換內文不動解析。

## 5. File Structure Plan

| Boundary | 會改的檔案 |
|---|---|
| 1 | `src/web/Waiting.tsx`、`src/web/standing/StatusRow.tsx`、`src/web/line/LineView.tsx`；測試：`src/web/Home.test.tsx`、`src/web/standing/standing.test.tsx`，以及實作時掃到的其他斷言這幾處字的測試 |
| 2 | `src/web/decide/DecidePage.tsx`、`src/web/mobile/MobileSpec.tsx`、`src/web/load/gaps.ts`；測試：`src/web/decide/DecidePage.test.tsx`、`src/web/decide/decideRoute.test.tsx`、`src/web/mobile/MobileSpec.test.tsx`、`src/web/load/LoadGapBanner.test.tsx`、`src/web/load/gaps.test.ts` |
| 3 | `CONTEXT.md`（只動「這個產品」那一節）；測試：`src/server/glossary/blockHelp.test.ts` |

實作時再全掃一次 `src/web/`、`src/server/`、`CONTEXT.md`（requirements 範圍界定第六條）。掃到的算在範圍內，歸入字所在的那一塊。

## 6. Components & Interfaces

全部是 Summary Only。沒有碰資料、授權、金流，也沒有多種做法。

沒有畫面欄位的來源要列：每一處的資料來源都沒變（`t.line.waiting`、`place.state` 等），只有靜態字換掉，所以 4.4 沒有新欄位要加。

### 6.1 待決定區塊與狀態列（Summary Only）

| 處 | 現在 | 換成 |
|---|---|---|
| `Waiting.tsx` 區塊標題 | 等廠主 | 待決定 |
| `Waiting.tsx` `aria-label` | 等廠主 | 待決定 |
| `Waiting.tsx` 空狀態 | 沒有任務在等廠主 | 沒有任務待決定 |
| `StatusRow.tsx` `aria-label` | 等廠主 | 待決定 |
| `LineView.tsx` 前綴 | 等廠主：… | 待決定：… |

`id="waiting"` 與 `className` 不動，它們是程式用的，不顯示。

### 6.2 導覽、手機頁、讀取缺口的字（Summary Only）

| 處 | 現在 | 換成 |
|---|---|---|
| `DecidePage.tsx` | #N 現在不在等你決定 | #N 現在不在待決定 |
| `MobileSpec.tsx` 連結 | 回等你決定 | 回待決定 |
| `MobileSpec.tsx` 閘狀態 | 等核准 | 待核准 |
| `gaps.ts` `specs` 的 `effect` | 可能少列「等你核准規格」的任務 | 可能少列「待核准規格」的任務 |

「現在不在待決定」讀起來不順，實作時由實作站改成同意思的短句（例如「#N 現在沒有要你決定的事」）。這句不能用 _避免_ 的詞。主導覽的標籤與 `TopBar` 已經是「待決定」，不用動。

### 6.3 問號說明（Summary Only）

`CONTEXT.md`「這個產品」裡，逐句看「等廠主」：

| 句子的用法 | 怎麼辦 |
|---|---|
| 當狀態名用（例如「所有在等廠主的任務」） | 改成名詞表上的詞，意思與定義相同 |
| 在描述一個動作（例如「`fac-wont-do` 等廠主關掉」） | 照舊 |

`CONTEXT.md` 第 303、304、319、342、358、703 行是目前的候選。判斷以上表為準，不是以行號為準。

## 7. Data Models

沒有改動。

## 8. System Flows

沒有改動。換字不改請求怎麼走。

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 |
|---|---|
| 畫面可見文字與 `aria-label` 不含「等廠主」 | 元件測試改斷言新字；加一條全掃：`src/web/` 非測試檔案的字串不含「等廠主」（註解不算） |
| 排序、筆數、連結不變 | 既有的測試不改斷言邏輯，只改字，要全部照舊綠 |
| 待決定區塊與狀態格同一批 | 既有的 `TopBar.test.tsx` 筆數對照那一條保留 |
| 問號說明仍解析出同樣的區塊 | `blockHelp.test.ts` 對照真實的 `CONTEXT.md`：區塊名單與換字之前相同 |

驗證站證據：沒有新畫面。首頁、決定頁、手機頁各錄一段，看得到新字。

## 10. Integration & Migration Notes

三塊可以任何順序合併。每一塊自己的測試與字一起改，合併之後 CI 都是綠的。

## 11. Open Questions / Risks

| # | 事 | 影響 |
|---|---|---|
| 1 | **requirements 與廠主的答案不一致。** 核准的 requirements 把「等你決定」那幾個字串寫在「不包含」，而廠主回「照建議」＝換。Boundary 2 照廠主的答案做，但沒有一條驗收條件管它 | Boundary 2 對不到驗收條件，見第 12 節。要補一條驗收條件，廠主要把 requirements 退回；不補的話，審查站看不到它是要做的 |
| 2 | 還有幾處帶「等你」的字沒列進廠主的答案：`PipelineMap.tsx`「N 筆等你」、`layout.ts`「等你補話或決定」、`desktop.ts`「筆任務在等你」、`WaitingList.tsx`「在…等你」 | 名詞表只把「等你決定」「等廠主」列為 _避免_，這幾處不在表上，所以不動。要換就由廠主說 |
| 3 | 「現在不在待決定」不通順 | 6.2 已寫明實作時換短句 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1 畫面可見文字不含「等廠主」 | 6.1 |
| R1.2 `aria-label` 不含「等廠主」 | 6.1 |
| R1.3 待決定區塊標題 | 6.1 |
| R1.4 空狀態「沒有任務待決定」 | 6.1 |
| R1.5 狀態列 `aria-label` | 6.1 |
| R1.6 產線檢視「待決定：」開頭 | 6.1 |
| R2.1 區塊說明改寫 | 6.3 |
| R2.2 只用名詞表的詞 | 6.3 |
| R2.3 `parseBlockHelp` 解析不變 | 6.3 |
| R3.1 排序、筆數、連結不變 | 6.1、6.2、6.3（不動邏輯） |
| R3.2 區塊與狀態格同一批 | 6.1（不動篩選） |
| R3.3 保留「待決定」格名稱 | 6.1（不動） |

| 塊 | 對到 |
|---|---|
| 6.1、6.3 | 上表 |
| 6.2 | **沒有。** 見第 11 節第 1 條 |
