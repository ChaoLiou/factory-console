# 設計文件 — overlay-float

來源任務：#370。需求見 `requirements.md`（已核准），畫面方案見 `ui/overlay.html`。

## 1. Overview

三個東西現在出現時會推開別的內容：頁內提示（`GateTip`）、頂端展開的面板（`Panel`）、專有名詞旁 `i` 展開的定義（`Definition`）。這一筆讓它們改成浮在內容上面，出現與收起都不改頁面其他元素的寬與高。

只動版面。內容、出現時機、開關規則、資料來源都不變。server 不改，不新增路由、出站連線、依賴，不動 CSP。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 頁內提示固定在視窗右上、頂端下面 | 頁內提示的內容、列數、取代規則（`specs/gate-notify/` 的事） |
| 頂端面板貼在頂端下緣、靠右 | 按面板外面收起面板（requirements 範圍不包含，理由是表單有未送出的字） |
| `i` 的定義浮在那一列旁邊，同時只開一個 | 對話框（現在沒有） |
| 四種浮層之間的上下順序固定 | 鈴鐺與它的下拉（#371） |
| | 讀不到的橫幅、送出失敗訊息、手機版行內訊息 |
| | repo 資訊與亮暗下拉的外觀與開關（只守不改） |

## 3. Boundary Commitments

三塊互相獨立，各自改不同的元件，各自合併之後 CI 都是綠的。

| 塊 | 內容 | 依賴 | 驗證時有畫面嗎 |
|---|---|---|---|
| A 頂端面板浮起來 | `TopBar` 把頂端一條與面板包進同一個定位容器；`.top-panel` 改成浮在下緣靠右，加測試 | 無 | 有。按「開新任務」「跑派工」 |
| B 頁內提示浮起來 | `Shell` 拿掉包它的那一層；`.gate-tip` 改成固定在視窗右上；頂端高度寫進一個 CSS 變數；加測試 | 無 | 有。用既有的 `seed-poll-script` 造出新到 |
| C 提示氣泡浮起來 | `FactoryPanel` 把「哪一個 `i` 開著」提到上一層；`.definition` 改成浮在那一列旁邊；加測試 | 無 | 有。任務詳情頁展開專有名詞再按 `i` |

浮層的上下順序是跨三塊的一份表（第 4 節）。每一塊只設自己的那一個值，不需要共用的第一塊。

## 4. Architecture

```mermaid
flowchart TB
  Shell --> TopWrap[頂端容器]
  TopWrap --> TopBar
  TopWrap --> Panel
  Shell --> GateTip
  Shell --> Main[內容區]
  Main --> FactoryPanel
  FactoryPanel --> Definition
  TopBar --> Var[頂端高度變數]
  Var --> GateTip
```

| 節點 | 說明 |
|---|---|
| 頂端容器 | 新的一層，只負責 `position: relative`。`TopBar` 現在用 Fragment 回傳頂端一條與 `Panel`，改成回傳這一層 |
| Panel | 絕對定位在頂端容器的下緣，靠右 |
| GateTip | 固定定位。它的 `top` 讀頂端高度變數，所以頂端換行變高時仍不蓋住頂端的控制項 |
| Definition | 絕對定位在它那一列的下方 |
| 頂端高度變數 | `TopBar` 用 `ResizeObserver` 量頂端一條，寫進 `--top-bar-h`。沒有 `ResizeObserver` 時（測試環境）不寫，CSS 用預設值 |

**為什麼頁內提示用固定定位、其他兩個用絕對定位。** 頁內提示要在捲動時留在視窗原位（Requirement 1 第 3 條）；面板與氣泡跟著它們的錨點走，錨點捲走它們也跟著走。

**浮層的上下順序。**

| 浮層 | `z-index` | 誰改 |
|---|---|---|
| 頁內提示 | 50 | B（現在沒有） |
| 頂端面板 | 60 | A（現在沒有） |
| 提示氣泡 | 70 | C（現在沒有） |
| repo 資訊 | 100 | 不改，已有 |
| 亮暗下拉 | 300 | 不改，已有 |

對到 Requirement 4：下拉與氣泡都高過頁內提示（第 2 條），面板高過頁內提示（第 3 條）。repo 資訊從頂端往下開，要蓋得過面板，所以 100 高過 60。#371 的鈴鐺下拉要高過 50，由 #371 自己定。

**資安與不變量。** 只改版面。不碰憑證，不新增請求目標。`--top-bar-h` 用 `element.style.setProperty` 寫，是 CSSOM，不是 HTML 的 `style` 屬性，不受 CSP 的 `style-src` 擋；樣式本身仍然全部在建置時產出的靜態 CSS 裡。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於哪一塊 |
|---|---|---|
| `src/web/nav/TopBar.tsx` | 改。回傳頂端容器；B 在這裡量頂端高度 | A、B |
| `src/web/nav/Panel.tsx` | 不改。外面的 class 不變 | A |
| `src/web/Shell.tsx` | 改。拿掉 `.shell-tip` 那一層，`GateTip` 直接放在 `main` 裡 | B |
| `src/web/notify/GateTip.tsx` | 不改。外層 `div` 的 class 與 `role="status"` 不變 | B |
| `src/web/detail/FactoryPanel.tsx` | 改。`Row` 的開關狀態提到 `FactoryPanel`，同時只存一個 | C |
| `src/web/detail/InfoButton.tsx` | 不改 | C |
| `src/web/styles.css` | 改。`.top-wrap` 新增；`.top-panel`、`.shell-tip`、`.gate-tip`、`.definition` 改 | A、B、C |
| `src/web/nav/TopBar.test.tsx` | 改。加測試 | A、B |
| `src/web/Shell.test.tsx` | 改。加測試 | B |
| `src/web/notify/GateTip.test.tsx` | 視需要改。既有的檢查原始碼沒有動畫那一條要仍然過 | B |
| `src/web/detail/FactoryPanel.test.tsx` | 改。加測試 | C |

不改 `.factory/contract.json`：預覽造得出三種浮層用的都是既有的 seed 資料與既有的按鈕（Requirement 6 第 4 條），不新增 `preview.scenarios`。

## 6. Components & Interfaces

### 6.1 頂端面板（塊 A）— Full Block

不碰資料，但有多種做法（固定定位或絕對定位、要不要點外面收起），所以寫清楚。

| 項目 | 規定 |
|---|---|
| 容器 | `TopBar` 回傳 `<div className="top-wrap">`，裡面依序是 `<header className="top-bar">` 與 `<Panel>`。`top-wrap` 是 `position: relative`，不設 `z-index` |
| 面板位置 | `.top-panel`：`position: absolute; top: 100%; right: 0`，`z-index: 60` |
| 寬度 | `width: min(420px, calc(100vw - 24px))`，所以窄螢幕縮到螢幕寬以內（Requirement 2 第 6 條） |
| 高度 | `max-height: calc(100vh - 120px)`，`overflow: auto`（第 5 條） |
| 開關 | 不改。`open` 狀態、`toggle`、`onRun` 都不動，所以同時只開一個（第 4 條）、「跑派工」照樣打開結果（第 7 條）、面板開著時 `NewTask` 不卸載，表單的字不會被清掉（第 8 條） |
| 點外面 | 不加任何點外面收起的處理（第 3 條） |
| Tab 順序 | 面板在 DOM 裡仍然緊接在頂端一條後面，順序不變（Requirement 5 第 5 條） |

欄位來源：面板畫的是 `NewTask` 與 `DispatchResult`，兩者都已存在，不改它們的資料。

**邊界。** `.top-bar` 的 `flex-wrap` 讓頂端在窄螢幕變高；面板用 `top: 100%`，跟著頂端的實際高度走，不寫死。

### 6.2 頁內提示（塊 B）— Full Block

| 項目 | 規定 |
|---|---|
| 位置 | `.gate-tip`：`position: fixed; right: 12px; top: calc(var(--top-bar-h, 56px) + 8px)`，`z-index: 50` |
| 寬度 | `width: min(420px, calc(100vw - 24px))` |
| 高度 | `max-height: calc(100vh - var(--top-bar-h, 56px) - 24px)`，`overflow: auto`（第 4 條） |
| 長標題 | 已有 `overflow-wrap: anywhere`，保留（第 6 條） |
| 包它的那層 | `Shell` 拿掉 `.shell-tip`。固定定位的元素不佔版面，那一層留著是空的、多餘的，也違反 Requirement 4 第 4 條的精神 |
| 內容與行為 | `GateTip` 不改：列數上限 3、「知道了」、「允許桌面通知」、`role="status"` 都在 |
| `--top-bar-h` | `TopBar` 在 `useEffect` 裡對 `<header>` 建一個 `ResizeObserver`，每次變動把 `offsetHeight` 寫進 `document.documentElement` 的 `--top-bar-h`（單位 px）。卸載時 `disconnect`。`ResizeObserver` 不存在就什麼都不做 |

欄位來源：`GateTip` 畫的每個欄位都已存在，這一塊不新增。

| 欄位 | 來源 |
|---|---|
| 編號、標題、關卡 | `PendingGate`（`src/shared/gate-notify.ts`），`g.number`、`g.title`、`g.gate` |
| 另外 N 筆 | `batch.length - MAX_SHOWN`，在 `GateTip` 內算 |
| 權限提示 | `desktopState()`（`./desktop.ts`） |

**邊界。** 頂端高度還沒量到（第一次繪製前）用 56px，那是 `.top-bar` 的 `min-height`，所以最多差一次換行的高度，一幀之後就對。頁面捲到頂端已經捲出視窗，提示仍然停在原位，下面是空的，這是 Requirement 1 第 3 條要的。

### 6.3 提示氣泡（塊 C）— Full Block

| 項目 | 規定 |
|---|---|
| 狀態 | `FactoryPanel` 存 `openTerm: string \| null`。`Row` 改成收 `open` 與 `onToggle`，不自己存。按另一顆 `i` 時 `openTerm` 換成那一個，前一個收起（Requirement 3 第 2 條）；按同一顆時設成 `null`（第 3 條） |
| 收起專有名詞 | 「收起專有名詞」時把 `openTerm` 設回 `null`，下次展開不會有氣泡自己開著 |
| 位置 | `Row` 的外層 `position: relative`。`.definition`：`position: absolute; top: 100%; left: 0`，`z-index: 70` |
| 寬度與高度 | `width: min(360px, calc(100vw - 48px))`；`max-height: 240px; overflow: auto`（第 4、5 條） |
| 外觀 | 加上背景、框線、陰影，浮著才看得出邊界；內容與來源不變（第 6 條） |
| 裁切 | Mantine 的 `Card` 預設 `overflow: hidden`，會把浮出去的氣泡切掉。`.factory-panel` 底下那張卡改成 `overflow: visible` |

欄位來源：`Definition` 畫的欄位都已存在，這一塊不新增。

| 欄位 | 來源 |
|---|---|
| 定義文字 | `GlossaryEntry.definition`（`src/shared/model.ts`），經 `useGlossary()` 取得，用 `InlineText` 畫 |
| 來源 | `GlossaryEntry.source` |
| 讀取中、讀不到、沒有定義 | `GlossaryState.phase` 與 `missing` |

**邊界。** 最後一列的氣泡往下開，可能超出卡片下緣；它是浮著的，所以只是蓋住卡片下面的空白或下一個區塊，不推內容。視窗底部放不下時內部捲動，不翻到上方（那會多一組定位邏輯，不值得）。

### 6.4 已經浮著的（不改）— Summary Only

repo 資訊（`.repo-popover`，100）與亮暗下拉（`.theme-menu-list`，300）本來就是絕對定位。這一筆不改它們的樣式，只用一條測試守住「它們仍是絕對定位、`z-index` 高過頁內提示」（Requirement 4 第 1 條）。

## 7. Data Models

沒有新的資料模型。`--top-bar-h` 是畫面上的一個數字，不存、不送 server。

## 8. System Flows

```mermaid
sequenceDiagram
  participant W as useGateWatch
  participant S as Shell
  participant T as TopBar
  participant G as GateTip
  T->>T: ResizeObserver 量頂端高度
  T->>S: 寫入 --top-bar-h
  W->>S: 新到一批
  S->>G: 畫出，固定在視窗右上
  Note over G: 不改變其他元素的寬與高
```

| 步驟 | 說明 |
|---|---|
| 量高度 | 頂端換行變高，變數跟著變，提示往下讓 |
| 新到一批 | 提示出現。內容區沒有任何東西動 |
| 面板與氣泡 | 開關只改自己那一塊的 state，沒有跨元件的流程 |

## 9. Testing Strategy

jsdom 沒有版面，量不出「有沒有推開別的元素」。所以分兩層驗：

| 層 | 驗什麼 | 怎麼驗 |
|---|---|---|
| 單元測試 | 結構：`TopBar` 回傳 `.top-wrap`，`Panel` 在 `header` 後面；`Shell` 裡 `GateTip` 的外面沒有 `.shell-tip`；`FactoryPanel` 同時只有一個定義 | Vitest + Testing Library |
| 單元測試 | 樣式規則：讀 `styles.css`，斷言 `.gate-tip` 是 `fixed`、`.top-panel` 與 `.definition` 是 `absolute`、`z-index` 的大小順序符合第 4 節的表 | 讀檔比對，跟 `GateTip.test.tsx` 讀原始碼的既有做法同一類 |
| 單元測試 | 行為沒退化：既有的 `GateTip`、`Panel`、`FactoryPanel` 測試照樣過；面板開著、重畫之後表單的字還在 | 既有測試加一條 |
| 單元測試 | `--top-bar-h`：模擬 `ResizeObserver`，高度變了變數跟著變；沒有 `ResizeObserver` 時不丟錯 | Vitest |
| 驗證站證據 | 真的疊在上面、真的沒有推開：錄頁內提示出現、面板開關、`i` 展開，內容位置不跳 | Playwright 錄影，見 Requirement 6 |

不用新增預覽情境：`seed-poll-script` 造新到、「開新任務」「跑派工」、任務詳情頁的專有名詞都是既有的。

## 10. Integration & Migration Notes

三塊可以任何順序合併。沒有資料遷移、沒有設定變動。

與 #371 同時進行的注意：#371 的 C 塊也改 `TopBar.tsx`、`Shell.tsx`、`GateTip.tsx`。兩邊都動 `TopBar` 回傳的結構。後合併的那一筆要重新對一次；本設計的 A 塊只改 `TopBar` 最外層的包法，不碰頂端裡面的順序。

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| `Card` 的 `overflow` | 塊 C 要覆寫 Mantine 的樣式。如果覆寫的選擇器權重不夠，氣泡會被切掉。實作站用測試讀 `styles.css` 守，驗證站錄影再確認一次 |
| 頂端高度的一幀延遲 | 第一次繪製時 `--top-bar-h` 還沒寫，提示用 56px。窄螢幕頂端換行時，那一幀提示可能蓋到頂端的控制項。可接受，不加同步量測 |
| 頁內提示蓋住內容 | 它浮著就會蓋住它下面的字，這是「疊在上面」的本質。靠「知道了」收起，靠最多 3 筆與最大高度限制它的大小 |
| 與 #371 的檔案重疊 | 見第 10 節 |

沒有要廠主回答的事。

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊／哪一節 |
|---|---|
| Requirement 1 第 1、2、3 條 | 塊 B 6.2（固定定位、`top` 讀 `--top-bar-h`、不佔版面） |
| Requirement 1 第 4、5、6 條 | 塊 B 6.2（`max-height`、`min()` 寬度、`overflow-wrap`） |
| Requirement 1 第 7、8 條 | 塊 B 6.2（`GateTip` 不改） |
| Requirement 2 第 1、2 條 | 塊 A 6.1（絕對定位在頂端容器下緣、靠右） |
| Requirement 2 第 3 條 | 塊 A 6.1（不加點外面收起） |
| Requirement 2 第 4、7、8 條 | 塊 A 6.1（開關不改） |
| Requirement 2 第 5、6 條 | 塊 A 6.1（`max-height`、`min()` 寬度） |
| Requirement 3 第 1、6 條 | 塊 C 6.3（絕對定位、內容不變） |
| Requirement 3 第 2、3 條 | 塊 C 6.3（`openTerm` 提到 `FactoryPanel`） |
| Requirement 3 第 4、5 條 | 塊 C 6.3（`max-height`、`min()` 寬度） |
| Requirement 4 第 1 條 | 6.4（只守不改，加測試） |
| Requirement 4 第 2、3 條 | 第 4 節的 `z-index` 表 |
| Requirement 4 第 4 條 | 塊 B 6.2（拿掉 `.shell-tip`）、塊 A 6.1（容器不佔高度） |
| Requirement 5 第 1、2、3、4 條 | 第 1 節。不新增請求、憑證、按鈕；測試與建置照跑 |
| Requirement 5 第 5 條 | 塊 A 6.1（DOM 順序不變）、塊 B 6.2（`GateTip` 在 DOM 的位置不變）、塊 C 6.3（原生按鈕不變） |
| Requirement 6 第 1、2、3 條 | 第 9 節的驗證站證據，三塊各有畫面 |
| Requirement 6 第 4 條 | 第 5 節（不改 `contract.json`） |

對不到驗收條件的塊：沒有。對不到塊的驗收條件：沒有。
