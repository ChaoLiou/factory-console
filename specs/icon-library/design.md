# 設計文件 — icon-library

## 1. Overview

控制台前端現在有三種圖示來源：手寫 SVG（`ThemeMenu.tsx`、`PipelineMap.tsx` 的 `ICON`、`StateIcon.tsx`）、文字符號（散在二十多個元件、`layout.ts` 的備註字串、`styles.css` 的兩處 `content`），以及兩者混用。

這次改動：加一套圖示庫 Tabler Icons（`@tabler/icons-react`），在 `src/web/icons/` 開一個唯一的入口，把全部圖示換過去。縮放按鈕（#372）的 ⇤ ⇥ 一併換成「展開」「縮回」的圖示。

只換長相。每個位置的意思、功能、位置、顏色 token、動畫都不變。

選 Tabler 是 requirements「要廠主回答」那一題的建議。廠主預先核准時沒有另外指定，照它寫。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 一個入口，全部圖示從那裡取 | favicon、行文標點（頓號、「＋N 筆」的「＋」、「—」） |
| 手寫 SVG 與文字符號都換掉 | 改圖示的意思、改配色、改版面 |
| 一個守門測試，之後有人再手寫一個就紅 | 新增動畫 |
| 建置輸出只含用到的圖示 | **React Flow 連線的線段與箭頭**：見第 11 節第 1 條 |

## 3. Boundary Commitments

| # | Boundary | 範圍 | 對到的 Requirement |
|---|---|---|---|
| 1 | 圖示入口與守門 | 加依賴、`src/web/icons/`、守門測試（帶一份尚未換完的檔案清單） | R1、R5.2、R5.3 |
| 2 | 產線圖框 | `PipelineMap.tsx` 的框圖示與縮放按鈕、`layout.ts` 的備註符號 | R2.3、R4、R5.4 |
| 3 | 主題選單與任務狀態圖示 | `ThemeMenu.tsx`、`StateIcon.tsx` | R2.2、R2.4 |
| 4 | 等級與警示 | `MapCard.tsx`、`SeverityBadge.tsx`、`StatusRow.tsx`、`LoadGapBanner.tsx`、`UpdatedAt.tsx`、`GateContainerAlert.tsx`、`RelatedCard.tsx`、`RelatedColumn.tsx` | R3.1、R3.2、R3.3 |
| 5 | 狀態與方向 | `TraceCard.tsx`、`ContainerCard.tsx`、`Tip.tsx`、`Details.tsx`、`SpecPage.tsx`、`ThreadTable.tsx`、`Walked.tsx`、`DetailPage.tsx`、`DecidePage.tsx`、`Header.tsx`、`DispatchButton.tsx`、`styles.css` 兩處 `content` | R3.1、R3.3、R3.4 |

第 1 塊先做，其他四塊各自只依賴它。第 2 到第 5 塊動的檔案不重疊。

## 4. Architecture

```mermaid
flowchart LR
  A[元件] --> B[icons/index.ts]
  B --> C[Tabler 具名匯出]
  D[守門測試] -. 掃 .-> A
```

| 形狀 | 說明 |
|---|---|
| 元件 → 入口 | 元件只從 `src/web/icons/` 匯入，不直接匯入 `@tabler/icons-react` |
| 入口 → Tabler | 入口只做具名重新匯出，一個意思一個名字。換庫只改這一個資料夾 |
| 守門測試 | 掃 `src/web/` 的原始碼，抓手寫 SVG、文字符號、直接匯入 |

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `package.json`、`package-lock.json` | 加 `@tabler/icons-react`，兩個一起改 | 1 |
| `src/web/icons/index.ts` | 新增。意思 → 圖示的對照 | 1 |
| `src/web/icons/Icon.tsx` | 新增。統一大小、線寬、無障礙屬性的小元件 | 1 |
| `src/web/icons/guard.test.ts` | 新增。守門測試 | 1 |
| `src/web/map/PipelineMap.tsx`、`src/web/map/layout.ts` | 改 | 2 |
| `src/web/nav/ThemeMenu.tsx`、`src/web/state/StateIcon.tsx` | 改 | 3 |
| 第 3 節第 4、5 塊列的元件 | 改 | 4、5 |
| `src/web/styles.css` | 改。`.details-toggle::before`、`.load-gap-toggle::after` 兩處 `content`，與圖示相關的尺寸規則 | 2、3、5 |
| 以上元件的測試檔 | 改。原本比對符號文字的，改比對圖示的存在與無障礙名稱 | 各自那一塊 |

`.factory/contract.json` 不改：沒有新增預覽情境。

## 6. Components & Interfaces

### 6.1 圖示入口與守門 — Full Block

**`src/web/icons/index.ts`**

一個意思一個具名匯出。名字用意思，不用 Tabler 的名字，元件讀得出用途。下表的 Tabler 名是建議；名稱以安裝後的套件為準，找不到同義的，照 R1.5 該位置改用文字說明，並在 PR 寫明。型別檢查會在匯入不存在的名字時失敗。

| 意思 | 匯出名 | Tabler 圖示 | 原本 |
|---|---|---|---|
| 亮色、暗色、跟著系統 | `ThemeLight`、`ThemeDark`、`ThemeAuto` | `IconSun`、`IconMoon`、`IconDeviceDesktop` | 手寫 |
| 任務進行中、待決定、待派工 | `StateRunning`、`StateWaiting`、`StateQueued` | `IconPlayerPlayFilled`、`IconUser`、`IconClock` | 手寫 |
| 成功、完成 | `Done` | `IconCheck` | ✔ ✓ |
| 失敗 | `Failed` | `IconX` | ✖ ✕ ✗ |
| 被擋 | `Blocked` | `IconBan` | ⛔ |
| 警告 | `Warn` | `IconAlertCircle` | ⚠ ! |
| 重大 | `SeverityMajor` | `IconAlertTriangleFilled` | ▲ |
| 重要 | `SeverityImportant` | `IconAlertTriangle` | △ |
| 還沒分級 | `SeverityUnrated` | `IconHelpCircle` | ? |
| 重新整理 | `Refresh` | `IconRefresh` | ↻ |
| 跑中、停住（暫停鍵） | `Pause`、`Resume` | `IconPlayerPause`、`IconPlayerPlay` | ▮▮ ▶ |
| 進行中的容器 | `Running` | `IconPlayerPlay` | ▶ |
| 載入：等待、進行、完成、失敗 | `LoadWait`、`LoadRun`、`Done`、`Failed` | `IconCircleDashed`、`IconLoader2`、`IconCheck`、`IconX` | · ◐ ✓ ✗ |
| 往前、連到 | `GoTo` | `IconArrowRight` | → |
| 退回 | `GoBack` | `IconArrowBackUp` | ↩ |
| 父、子 | `Parent`、`Child` | `IconArrowUp`、`IconArrowDown` | ↑ ↓ |
| 展開、收合（清單） | `Expanded`、`Collapsed` | `IconChevronDown`、`IconChevronRight` | ▾ ▸ |
| 框的展開、縮回 | `BoxExpand`、`BoxCollapse` | `IconArrowsMaximize`、`IconArrowsMinimize` | ⇥ ⇤ |
| 十六個框各自的圖示 | `Box[框名]` | 見 6.2 | 手寫 |

**`Icon` 元件**

| 屬性 | 型別 | 行為 |
|---|---|---|
| `of` | 入口匯出的圖示元件 | 必填 |
| `size` | `number`，預設 16 | 固定 `width`、`height`，窄螢幕不被壓扁 |
| `label` | `string`，選填 | 有值：`role="img"` 加 `aria-label`。沒有：`aria-hidden="true"`，裝飾用 |

線寬統一用 Tabler 預設的 2（跟現有手寫 SVG 同一種）。顏色一律 `currentColor`，沿用現有 token。

**守門測試** `guard.test.ts`

掃 `src/web/**/*.{ts,tsx,css}`，排除 `*.test.*` 與 `src/web/icons/`：

| 檢查 | 失敗條件 |
|---|---|
| 手寫 SVG | 出現 `<svg`、`<path`。例外：`LineView.tsx`、`BlockedGraph.tsx`（第 11 節第 1 條） |
| 文字符號 | 出現 requirements 範圍清單列出的那幾個符號。例外：註解行（`//`、`/* */`）與字串內「說明用」的引號不算 —— 實際判法是只掃會被渲染的字串字面值與 JSX 文字，不掃註解 |
| 直接匯入 | `@tabler/icons-react` 出現在 `src/web/icons/` 之外 |
| 整包匯入 | 出現 `import * as` 或預設匯入 tabler |

守門測試帶一份**尚未換完的檔案清單**，一行一個檔案。第 2 到第 5 塊各自把它那一塊的檔案從清單拿掉。最後一塊合併後清單必須是空的。這讓每一塊合併時 CI 都是綠的（見第 10 節）。

### 6.2 產線圖框 — Full Block

| 畫面上的欄位 | 從哪來 |
|---|---|
| 框圖示 | `Box` 型別（`src/shared/model.ts`，已有）。`PipelineMap.tsx` 的 `ICON: Record<Box, string>` 改成 `Record<Box, 圖示元件>` |
| 縮放按鈕圖示 | `expanded`（`BoxView` 已有的 prop） |
| 備註的符號 | `Cell.note`（`layout.ts` 已有）。符號從字串拿掉，新增選填欄位 `noteIcon: "back"`；渲染時圖示加字 |

框圖示建議對照（意思沿用現有手寫圖形）：

| 框 | 建議 | 框 | 建議 |
|---|---|---|---|
| 異常 | `IconCircleX` | 待補充 | `IconHelpCircle` |
| 入口 | `IconInbox` | 待裁決 | `IconSignpost` |
| 分辨 | `IconGitFork` | 不處理 | `IconCircleOff` |
| 規格 | `IconFileText` | 畫面稿 | `IconLayoutDashboard` |
| 實作 | `IconCode` | 規格關卡、審查關卡、驗證關卡 | `IconFlag`（三個相同，與現在一致） |
| 審查 | `IconSearch` | | |
| 驗證 | `IconVideo` | | |
| 上線 | `IconUpload` | | |
| 監控 | `IconActivity` | | |

縮放按鈕：

| 狀態 | 圖示 | 無障礙名稱 |
|---|---|---|
| `expanded === false` | `BoxExpand` | `展開<框名>`（不變） |
| `expanded === true` | `BoxCollapse` | `縮回<框名>`（不變） |

`aria-expanded`、`data-nav`、`onClick`、`.box-toggle` 的點擊範圍都不動。圖示加在按鈕裡原本放 ⇤ ⇥ 的 `<span aria-hidden>` 位置。

### 6.3 主題選單與任務狀態圖示 — Summary Only

`ThemeMenu.tsx` 的 `Icon` 內部換成 `ThemeLight`、`ThemeDark`、`ThemeAuto`，按鈕與選項的 `aria-label` 不動。`StateIcon.tsx` 的 `LOOK` 去掉 `path`、`stroke`，改放圖示元件；`running` 原本是實心、`waiting` 實心、`queued` 線條，沿用 Tabler 的 Filled 或線條版，三個形狀彼此仍分得出來。文字（進行中、待決定、待派工）與 `compact` 時的 `aria-label` 不動。

### 6.4 等級與警示 — Summary Only

等級三種各自一個不同的圖示（`SeverityMajor` 實心三角、`SeverityImportant` 空心三角、`SeverityUnrated` 問號圈），黑白下靠實心、空心、形狀分得出來。`MapCard.tsx` 的 `MARK` 與 `SeverityBadge.tsx` 的 `MARK` 都對 `SeverityLevel | "unrated"`（`shared/severity.ts`，已有），`notice`、`normal` 仍然沒有圖示。`mc-sev` 的 `data-severity` 不動。

警示類（`Warn`、`Blocked`、`Failed`、`Refresh`）換掉 `StatusRow`、`LoadGapBanner`、`UpdatedAt`、`GateContainerAlert`、`RelatedCard`、`RelatedColumn` 裡的 ⚠ ⛔ ✕ ↻ !。這幾處原本旁邊有字的圖示是裝飾，加 `aria-hidden`；沒有字的帶 `label`，內容沿用原本的語意。

`staleText()`（`UpdatedAt.tsx`）現在回傳含 ⚠ 的字串。改成只回傳文字「讀不到，顯示的是 … 的資料」，圖示由呼叫端畫。`LoadGapBanner` 的模板字串同理。

### 6.5 狀態與方向 — Summary Only

`TraceCard.tsx` 的 `{ icon: "✔" … }` 結構，`icon` 欄位型別從字串改成圖示元件，文字（成功、失敗、完成、被擋）不動。`Details.tsx` 的 `ICON: Record<LoadLine["state"], string>` 同理。`Tip.tsx` 的暫停鍵：跑的時候 `Pause`、停住的時候 `Resume`，`aria-label` 沿用現有。`SpecPage.tsx` 的 ✓ 換 `Done` 並帶 `label`；「—」是「沒有」的標點，保持原樣。

「→」的連結（`任務詳情 →`、`決定 →`、`已完成 N 筆 →`、派工清單的 `→`）改成文字加 `GoTo`。`ThreadTable` 的 `↩N` 改成 `GoBack` 加數字。`Walked.tsx` 的「→」同理。CSS 的兩個 `content: "▸"` 改成元件內畫 `Collapsed`，轉 90 度的規則（`[aria-expanded="true"]`）搬到圖示上。

## 7. Data Models

不新增資料、不改 `src/shared/model.ts`。

只有前端內部的型別變：`TraceCard`、`Details` 的 `icon` 欄位從字串變圖示元件；`Cell` 多一個選填的 `noteIcon`；`staleText` 的回傳字串少一個前綴符號。

## 8. System Flows

沒有請求流程的改動。圖示是純畫面：元件拿到的 prop（狀態、等級、框名、`expanded`）原本就有，只是對照表的右邊從字串或 path 變成圖示元件。

## 9. Testing Strategy

| 層 | 怎麼驗 |
|---|---|
| 守門測試 | 見 6.1。三個檢查加一份未換完的清單 |
| 元件測試 | 原本斷言符號文字的（`Home.test.tsx`、`container.test.tsx`、`Tip.test.tsx`、`RelatedColumn.test.tsx` 等），改成斷言圖示存在（查 `.tabler-icon`）與無障礙名稱 |
| 縮放按鈕 | 縮回時渲染 `BoxExpand`，展開時渲染 `BoxCollapse`；`aria-label`、`aria-expanded` 不變 |
| 等級 | 三種等級渲染出三個不同的圖示，`notice`、`normal` 沒有 |
| 靜態 CSS | 既有的「執行時不插 `<style>`」檢查繼續過（圖示庫只出 SVG 屬性） |
| 建置輸出 | `npm run build` 之後，抽樣一個沒用到的圖示名，不在 `dist/web` 裡；PR 描述附前後的 js 大小 |
| 驗證站 | 亮暗兩個主題、手機寬度，各錄一次，看圖示一致、沒被截掉 |

## 10. Integration & Migration Notes

上線順序：第 1 塊 → 第 2 到第 5 塊（彼此不依賴，可並行）。

每一塊合併時 CI 都要是綠的：守門測試在第 1 塊就帶著「未換完」清單進來，清單包含第 2 到第 5 塊的全部檔案；每一塊只拿掉自己的。第 5 塊（或最後合併的那一塊）要確認清單是空的。

`package.json` 與 `package-lock.json` 要在同一個 commit 改，否則 `check:lockfile` 會停。加依賴後 `npm audit --audit-level=high` 要過。

## 11. Open Questions / Risks

1. **React Flow 連線的線段與箭頭不算圖示。** `LineView.tsx`、`BlockedGraph.tsx` 的 `<path className="edge-line" … />` 與 `edge-head` 是圖的幾何（路徑由節點座標算出來），不是圖示。requirements R2.1 寫的是「手寫的圖示 SVG」，這兩處不屬於。守門測試因此對這兩個檔案開例外。若廠主認為連線箭頭也要換，要另開一筆。
2. **Vitest 匯入整個 Tabler 入口會慢。** `@tabler/icons-react` 的入口有五千個匯出，測試環境不做 tree-shaking，第一次載入可能多幾秒。對策：所有元件都經 `src/web/icons/index.ts` 匯入，測試只載入那一個檔案；若仍然太慢，在 `vitest.config.ts` 設別名到各圖示的子路徑。這一項由第 1 塊的實作站量並決定，寫進 PR。
3. **圖示名稱是建議，不是保證。** 第 6.1、6.2 的 Tabler 名字是依記憶寫的。匯入不存在的名字，`tsc` 會擋；找不到同義的，照 R1.5 改用文字說明，並在 PR 列出。
4. **窄螢幕。** `Icon` 固定 `width`、`height`。`.box-toggle`、`.mc-head`、`.mc-sev` 的 CSS 若依賴文字寬度，要跟著調，由各塊的驗證站在手機寬度確認。

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| R1.1 只從一套圖示庫取得 | 6.1 入口與守門（直接匯入檢查） |
| R1.2 持續維護、授權自由、套件形式 | 6.1（Tabler，MIT，npm 套件） |
| R1.3 涵蓋每一種意思 | 6.1 對照表、6.2 框圖示表 |
| R1.4 SVG 內嵌，不載入外部資源 | 6.1（Tabler 元件輸出行內 SVG） |
| R1.5 沒有就用文字 | 6.1 說明、第 11 節第 3 條 |
| R2.1 不含手寫 SVG | 6.1 守門測試、6.2、6.3 |
| R2.2 主題選單 | 6.3 |
| R2.3 產線圖框標題圖示 | 6.2 |
| R2.4 任務狀態圖示 | 6.3 |
| R3.1 不再用文字符號 | 6.1 守門測試、6.4、6.5 |
| R3.2 三種等級不同圖示 | 6.4 |
| R3.3 沒有文字的圖示帶文字替代 | 6.1 `Icon.label`、6.4、6.5 |
| R3.4 標點與修辭符號保持原樣 | 6.1 守門測試（只掃圖示符號清單）、6.5（「—」不動） |
| R4.1 縮回時顯示展開圖示 | 6.2 縮放按鈕 |
| R4.2 展開時顯示縮回圖示 | 6.2 縮放按鈕 |
| R4.3 保留無障礙名稱與 `aria-expanded` | 6.2 縮放按鈕 |
| R4.4 不再用 ⇤ ⇥ | 6.2、6.1 守門測試 |
| R5.1 功能與位置不變 | 6.2 到 6.5（只換圖示）、第 9 節驗證站 |
| R5.2 靜態 CSS | 第 9 節靜態 CSS |
| R5.3 只含用到的圖示 | 6.1 整包匯入檢查、第 9 節建置輸出 |
| R5.4 窄螢幕可點 | 6.1 `Icon.size`、第 11 節第 4 條 |

每一塊都對得到驗收條件；沒有驗收條件對不到的塊。
