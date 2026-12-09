# 設計文件 — bell-skipped

來源任務：#371。需求見 `requirements.md`，畫面方案見 `ui/bell.html`。

## 1. Overview

在頂端最右加一個鈴鐺，點開是下拉選單，列出被跳過的通知。

「跳過」只有兩種，都發生在 gate-notify 已有的頁內提示上：廠主按了「知道了」，或下一批新到取代了還沒被按掉的那一批。紀錄存在這個瀏覽器的 `localStorage`，一個 key，最多 50 筆。

資料來源不新增。紀錄由 `useGateWatch` 在那兩個時刻寫進去，鈴鐺只讀。server 不改、不新增路由、不新增出站連線、不送 GitHub 事件。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 一個純函式處理「加進紀錄」：去重、最新在前、上限 50 | 頁內提示的計時消失（requirements 範圍不包含，廠主 2026-12-09 答「Go」，照建議不加） |
| 一個封裝處理 `localStorage` 的讀與寫，壞了就當空的 | 鈴鐺上的未讀數字、清除按鈕 |
| 鈴鐺與下拉：開、收、空狀態、長標題、內部捲動 | 重載時還在畫面上的那一批 |
| 在 `useGateWatch` 記下兩種跳過的時刻 | 手機外殼上的鈴鐺（第 11 節第 1 條） |
| 預覽登記一個造出紀錄的做法 | 跨分頁即時同步（第 11 節第 3 條） |
| | 改 `SPEC.md`、改 gate-notify 提示出現與取代的規則 |

## 3. Boundary Commitments

| 塊 | 內容 | 依賴 | 驗證時有畫面嗎 |
|---|---|---|---|
| A 紀錄的邏輯與儲存 | 型別、加進紀錄的純函式、`localStorage` 的讀與寫，加測試 | 無 | 沒有。證據指向測試 |
| B 鈴鐺元件 | `Bell` 元件與樣式，加測試。還沒掛上去 | A（型別） | 沒有。元件在 C 才掛上去，證據指向測試 |
| C 接線 | `useGateWatch` 記兩種跳過、`GateTip` 回報按了「知道了」、`TopBar` 放鈴鐺、`App` 與 `Shell` 傳資料、合約宣告 | A、B | 有 |

A 與 B 不改任何畫面行為。C 之後鈴鐺才出現。

## 4. Architecture

```mermaid
flowchart LR
  W[useGateWatch] --> R[記下跳過]
  G[GateTip 知道了] --> R
  R --> L[addSkipped 純函式]
  L --> S[skipStore]
  S --> LS[(localStorage)]
  L --> B[Bell]
```

| 節點 | 說明 |
|---|---|
| W | 已有。新批次來的時候，檢查上一批有沒有被按掉；沒有，就是被取代 |
| G | 已有。按「知道了」多一個回呼，告訴 W 是哪一批 |
| R | W 內部的兩個動作：`dismiss(batch)`、取代時的記錄 |
| L | 純函式，沒有副作用 |
| S | 唯一碰 `localStorage` 的檔案 |
| B | 只讀 W 回傳的 `skipped`，自己的狀態只有「展開沒」 |

**為什麼寫在 `useGateWatch`。** 「這一批有沒有被按掉」原本只存在 `GateTip` 的元件狀態裡（`dismissed === batch`），hook 看不到。取代的那一刻在 hook 裡發生，所以按掉的記號要讓 hook 也知道。做法是 hook 多回傳一個 `dismiss`，`GateTip` 按下去時呼叫它；`GateTip` 自己的收起行為不變。

**資安與不變量。** 紀錄只含任務編號、標題、關卡、原因、時間，全是畫面上已經顯示過的字。不碰憑證，不新增請求目標，不動 CSP，不加依賴。`localStorage` 只有一個新 key，值不含憑證，跟亮暗偏好同一類（`SPEC.md` 不變量 3 的「畫面本身」）。

## 5. File Structure Plan

| 路徑 | 動作 | 塊 |
|---|---|---|
| `src/shared/skipped.ts` | 新增。`SkippedEntry`、`SKIP_LIMIT`、`addSkipped`、`parseSkipped` | A |
| `src/shared/skipped.test.ts` | 新增 | A |
| `src/web/notify/skipStore.ts` | 新增。`readSkipped`、`writeSkipped`、`SKIPPED_KEY` | A |
| `src/web/notify/skipStore.test.ts` | 新增 | A |
| `src/web/notify/Bell.tsx` | 新增。鈴鐺與下拉 | B |
| `src/web/notify/Bell.test.tsx` | 新增 | B |
| `src/web/icons/index.ts` | 改。加一個鈴鐺 icon，照這個檔案既有的匯出方式 | B |
| `src/web/styles.css` | 改。`.bell-*` 的樣式 | B |
| `src/web/notify/useGateWatch.ts` | 改。記兩種跳過、回傳 `skipped` 與 `dismiss` | C |
| `src/web/notify/useGateWatch.test.tsx` | 改。加案例 | C |
| `src/web/notify/GateTip.tsx` | 改。多一個選填的 `onDismiss` | C |
| `src/web/notify/GateTip.test.tsx` | 改。加案例 | C |
| `src/web/nav/TopBar.tsx` | 改。最右放 `Bell` | C |
| `src/web/Shell.tsx` | 改。多收 `skipped`、`onDismiss`，轉給 `TopBar` 與 `GateTip` | C |
| `src/web/App.tsx` | 改。把 hook 回傳的兩個值傳給每一個 `Shell` | C |
| `.factory/contract.json` | 改。`preview.scenarios` 加一列，`allowance` 加一項 | C |

`GateTip.test.tsx` 的邊界測試只檢查 `title.ts`、`desktop.ts`、`GateTip.tsx` 沒有 `localStorage`。`GateTip.tsx` 只多一個回呼，不碰儲存，這條照樣成立。

## 6. Components & Interfaces

### 6.1 A 紀錄的邏輯與儲存 — Full Block

```ts
export type SkipReason = "按了知道了" | "被新的取代";

export interface SkippedEntry {
  number: number;
  title: string;
  gate: GateName;      // 取自 gate-notify.ts 既有的型別
  reason: SkipReason;
  at: string;          // ISO 8601
}

export const SKIP_LIMIT = 50;

export function addSkipped(
  list: readonly SkippedEntry[],
  batch: readonly PendingGate[],
  reason: SkipReason,
  at: string,
): SkippedEntry[];

export function parseSkipped(raw: unknown): SkippedEntry[];
```

`addSkipped` 的規則：

| 規則 | 行為 |
|---|---|
| 新的在前 | 結果是這一批（照 `batch` 的順序）接上舊的 |
| 去重（Requirement 2 第 4 條） | 舊的裡面，編號與關卡都相同的那一筆拿掉，只留新的。去重的 `key` 同 `PendingGate.key`：`${number}:${gate}` |
| 同一批裡有重複的 | 後出現的丟掉。`pendingGates` 本來不會產生，但函式自己守 |
| 上限 | 結果超過 `SKIP_LIMIT` 就從尾端切掉 |
| 空批次 | 回一份跟 `list` 相同內容的新陣列 |
| 不改輸入 | 輸入的陣列不變 |

`parseSkipped` 吃 `JSON.parse` 的結果：

| 輸入 | 回傳 |
|---|---|
| 不是陣列 | `[]` |
| 任何一筆缺欄位、型別不對、`gate` 不在五種之內、`reason` 不在兩種之內 | `[]`。整份當不合法，不留一半（Requirement 3 第 3 條） |
| 合法但超過 50 筆 | 只留前 50 筆 |
| 多出來的欄位 | 丟掉。回傳只含上面五個欄位，不把不認得的東西原樣帶進畫面 |

`src/web/notify/skipStore.ts`：

```ts
export const SKIPPED_KEY = "console-skipped-gates";
export function readSkipped(): SkippedEntry[];
export function writeSkipped(list: readonly SkippedEntry[]): void;
```

| 情況 | 行為 |
|---|---|
| 讀：沒有值、`JSON.parse` 丟錯、`localStorage` 本身丟錯 | 回 `[]`，不丟出去 |
| 讀：有值 | 交給 `parseSkipped` |
| 寫：`localStorage` 丟錯（滿了、被關掉） | 吞掉。記憶體裡的紀錄照樣更新，這個分頁還看得到，只是重載後沒有 |
| key | 只有 `SKIPPED_KEY` 一個。值是 `JSON.stringify` 的陣列 |
| 內容 | 只有 `SkippedEntry` 的五個欄位，不含憑證（Requirement 3 第 4 條） |

### 6.2 B 鈴鐺元件 — Full Block

`Bell({ skipped }: { skipped: readonly SkippedEntry[] })`。自己的狀態只有「展開沒」，沒有事件送出去，不改任何任務（Requirement 4 第 3 條）。

畫面上每個欄位從哪裡來：

| 欄位 | 從哪裡拿到 |
|---|---|
| 清單 | props `skipped`，型別 `SkippedEntry[]`（新增，6.1）。由 `useGateWatch` 回傳（6.3） |
| 編號與連結 | `SkippedEntry.number`；連結寫法同 `GateTip`：`#/task/<編號>` |
| 標題 | `SkippedEntry.title`。空字串寫「（沒有標題）」，同 `GateTip` |
| 關卡 | `SkippedEntry.gate`，型別已有（`GateName`） |
| 原因 | `SkippedEntry.reason` |
| 時間 | `SkippedEntry.at`，畫成 `MM/DD HH:mm`，取 ISO 字串的 UTC 欄位，不經過瀏覽器的時區，預覽才穩定。時間那一格加 `className="bell-time"`，供容許清單選取 |
| 鈴鐺 icon | 新增一個 icon，加進 `src/web/icons/index.ts`，用既有的 `Icon` 元件畫 |
| 展開沒 | 元件內的 `useState` |

| 規則 | 做法 |
|---|---|
| 按鈕 | `aria-label="跳過的通知"`、`aria-haspopup="true"`、`aria-expanded`。沒有數字、沒有紅點（requirements 範圍不包含） |
| 收起 | 再按一次鈴鐺、按元件以外的地方（`mousedown` 與 `touchstart`，同 `ThemeMenu`）、按 Esc（焦點回按鈕） |
| 浮著 | `position: absolute`、靠右、`z-index` 不低於 `.theme-menu-list` 的 300。不改頁面其他元素的寬與高（Requirement 1 第 4 條） |
| 空的 | 下拉寫「沒有跳過的通知」（第 5 條） |
| 長標題 | `overflow-wrap: anywhere`，寬度 `min(380px, calc(100vw - 32px))`（第 7、10 條） |
| 很多筆 | 下拉有最大高度，`overflow-y: auto`（第 9 條） |
| 每一筆 | 第一行：編號連結、標題、關卡；第二行：原因與時間（第 6 條） |
| 順序 | 照 `skipped` 給的順序畫，不自己排。排序是 6.1 的事 |
| 聲音、動畫 | 沒有，與提示一致 |
| 順序與焦點 | 下拉是一般清單加連結，Tab 走得到每個編號連結。不做方向鍵選單，因為裡面沒有「選一個」的動作 |

### 6.3 C 接線 — Full Block

動到 `useGateWatch` 的行為，所以寫到邊界條件。

`GateWatch` 多兩個欄位：

```ts
export interface GateWatch {
  pendingCount: number;
  batch: PendingGate[];
  skipped: SkippedEntry[];
  dismiss: (batch: PendingGate[]) => void;
}
```

hook 內部多的東西：

| 項目 | 說明 |
|---|---|
| `skipped` | `useState` 的初值是 `readSkipped()`（只在第一次算，用 lazy initializer）。重載後就是上次的紀錄（Requirement 3 第 2 條） |
| `listRef` | 最新那份紀錄的 `useRef` 鏡射。更新時先用它算下一份，再寫儲存，再 `setState`；不在 `setState` 的更新函式裡寫儲存，StrictMode 會呼叫它兩次 |
| `batchRef` | 目前顯示的那一批 |
| `ackedRef` | 被按掉的那一批（陣列本身，用 `===` 比） |
| 時鐘 | hook 內用 `createClock(speed)`，`info.now` 對齊，`performance.now()` 往前走。不讀 `Date.now()`、不讀 `new Date()`，沿用 `model.ts` 的規則。`speed` 在 `seed` 模式讀網址的 `seed-speed`，否則是 1，做法同 `App.tsx` |

兩個時刻：

| 時刻 | 做什麼 |
|---|---|
| `dismiss(b)` | 若 `ackedRef.current === b` 或 `b.length === 0` 就什麼都不做。否則 `ackedRef.current = b`，`addSkipped(list, b, "按了知道了", now)` |
| 新到的 `fresh` 非空，取代 `batchRef.current` | 若上一批非空，而且 `ackedRef.current !== 上一批`，`addSkipped(list, 上一批, "被新的取代", now)`。然後才 `setBatch(fresh)`、`batchRef.current = fresh`。順序不能反 |

邊界：

| 情況 | 行為 |
|---|---|
| 第一次載入、`fresh` 是空的 | 不記（沒有被取代的東西） |
| 第一批新到，沒有上一批 | 不記 |
| 上一批已被按掉，下一批新到 | 不再記一次（`ackedRef` 擋掉），Requirement 2 第 1 條已記過 |
| 上一批沒被按、連續兩批取代 | 各記各的一次，每次記的是被取代的那一批 |
| 一批超過 3 筆 | 整批都記，包括「另外 N 筆」那幾筆（第 3 條）。`addSkipped` 吃整個 `batch`，不是 `slice(0, 3)` |
| 同一筆任務、同一關卡再次被記 | 去重，留最新的（第 4 條） |
| 重載時還在畫面上的那一批 | 不記（requirements 範圍不包含）。重載清掉 `batchRef` |
| 手機外殼 | hook 照樣跑，取代照樣記；手機上沒有「知道了」，所以只會有「被新的取代」 |
| 讀取失敗 | 不產生 `fresh`，不記 |
| 桌面通知、分頁標題、`batch`、`known` 的規則 | 一個字不動（Requirement 2 第 5、6 條） |

`GateTip` 多一個選填 `onDismiss?: (batch: PendingGate[]) => void`。按「知道了」時，先呼叫它，再 `setDismissed(batch)`。沒給就跟現在一樣。

`Shell` 多兩個選填的 props：`skipped?: SkippedEntry[]`、`onDismiss?: (batch: PendingGate[]) => void`。前者交給 `TopBar`，後者交給 `GateTip`。`TopBar` 多收 `skipped`，在 `data-top="color"` 那一格後面多一格 `data-top="bell"`，放 `Bell`。沒給 `skipped` 就當 `[]`，鈴鐺照樣畫（Requirement 1 第 1 條，包括讀取中的頁面）。

`App` 的每一個 `Shell` 都多傳這兩個。

**合約宣告。** 這一塊讓預覽多了一個「造出紀錄」的做法，但用的是既有的 `seed-poll-script`，沒有新造情境的參數。因為驗證站讀 `preview.scenarios` 才知道這條路存在，登記一列：

| `name` | `how` | `from` |
|---|---|---|
| 鈴鐺：紀錄有幾筆 | `seed` 模式，網址加 `?seed-poll-ms=2000&seed-poll-script=change:change,arrivals`。等提示出現後先不按，等下一批取代它，再按鈴鐺：列出「被新的取代」。另外在提示出現時按「知道了」，再按鈴鐺：列出「按了知道了」。紀錄是空的就直接開預覽，不加參數 | `specs/bell-skipped/` |

`change:change,arrivals` 的第一次重讀套 `change`、第二次套 `arrivals`，兩批的 `key` 不同，所以第二批會取代第一批（`src/server/poll/overlay.ts` 讀第 1 到 step 項裡最後一個 `change`）。實作時用測試確認這個序列真的產生兩批。

`allowance` 加一項：`selector` `.bell-time`，理由「鈴鐺紀錄的時間由前端時鐘算，預覽的秒數隨驗證站操作的快慢而不同」（Requirement 5 第 3 條）。

## 7. Data Models

沒有新的資料模型寫進 `src/shared/model.ts`。`SkippedEntry` 只在 `src/shared/skipped.ts`，它不是 server 算出來的形狀。

瀏覽器裡多一個 `localStorage` key：`console-skipped-gates`，值是 `SkippedEntry[]` 的 JSON。沒有版本欄位；形狀改了，舊的值通不過 `parseSkipped`，整份當空的。

## 8. System Flows

```mermaid
sequenceDiagram
  participant W as useGateWatch
  participant T as GateTip
  participant L as addSkipped
  participant S as localStorage
  participant B as Bell
  W->>W: 第 1 批新到
  W->>T: batch 1
  alt 廠主按知道了
    T->>W: dismiss(batch 1)
    W->>L: batch 1，按了知道了
  else 沒人按，第 2 批新到
    W->>L: batch 1，被新的取代
    W->>T: batch 2
  end
  L->>S: writeSkipped
  L->>B: skipped
```

| 步驟 | 說明 |
|---|---|
| 1 | 頁面載入：`readSkipped` 讀出舊紀錄，鈴鐺列出來 |
| 2 | 兩種跳過各記一次，寫進儲存，鈴鐺重畫 |
| 3 | 儲存寫失敗：只有這個分頁的記憶體有，重載後沒有 |

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| A 單元 | `addSkipped`：最新在前、批內順序、去重（同編號同關卡、同編號不同關卡不去重）、超過 50 筆被切、空批次、不改輸入。`parseSkipped`：非陣列、缺欄位、`gate` 與 `reason` 不合法、超過 50、多出來的欄位被丟掉。`skipStore`：沒有值、壞 JSON、`getItem` 丟錯、`setItem` 丟錯、寫了讀得回來、整個 `localStorage` 只多一個 key、值裡沒有 `token` 之類的字 |
| B 單元 | 空的寫「沒有跳過的通知」；一筆的欄位；長標題有 `overflow-wrap`；50 筆時下拉有最大高度與內捲；按鈴鐺開、再按收、按外面收、Esc 收；空標題寫「（沒有標題）」；沒有數字、沒有 `fetch`、沒有 `localStorage`；樣式裡 `.bell-*` 沒有 `animation`、`transition`；時間畫成 `MM/DD HH:mm` 且有 `bell-time` |
| C 單元 | 用假的任務序列驅動 `useGateWatch`：按「知道了」記一次、原因對；沒按、下一批新到取代，記上一批、原因對；按掉之後下一批不重記；一批 5 筆整批都記；連續兩批取代各記一次；第一次載入不記；重載（重新掛上）後紀錄還在；儲存壞了不丟錯；`batch`、桌面通知、`pendingCount` 的既有測試全部照過。`GateTip`：給了 `onDismiss` 按下去呼叫一次且帶那一批；沒給行為不變。`Shell` 與 `TopBar`：沒給 `skipped` 也有鈴鐺；讀取中的頁面有鈴鐺 |
| 不變量 | `npm run check:secrets`、`npm run build`、`npm run seed:verify` 照樣過。新檔案的原始碼沒有 `fetch`、`document.cookie`、`sessionStorage`；`localStorage` 只出現在 `skipStore.ts` |
| 驗證站 | 預覽不加參數：鈴鐺在最右，下拉寫「沒有跳過的通知」。用 `change:change,arrivals`：先出提示，被取代後下拉有「被新的取代」；另一輪按「知道了」，下拉有「按了知道了」；展開時頁面其他東西沒有位移 |

## 10. Integration & Migration Notes

| 順序 | 說明 |
|---|---|
| 1 | A 先。B 在 A 之後（只要 A 的型別）。兩塊合併後畫面都不變，CI 照綠 |
| 2 | C 最後。它掛上 B，並改 `useGateWatch` |
| 3 | 沒有資料遷移、沒有 server 改動、沒有新依賴 |
| 4 | 撤回：拿掉 `TopBar` 的那一格與 `Shell`、`App` 多傳的兩個 props 即可。`localStorage` 裡的 key 留在使用者瀏覽器，沒人讀，無害 |

## 11. Open Questions / Risks

| # | 問題 | 這份設計的做法 | 影響 |
|---|---|---|---|
| 1 | Requirement 1 第 1 條寫「每一頁都有」。手機外殼（`MobileShell`）有自己的頂端，gate-notify 也沒有放提示在上面 | 這一筆只放在電腦外殼的 `TopBar`。手機上 hook 照記，但看不到鈴鐺 | 手機上看不到紀錄。要放進手機外殼是另一筆（它的畫面要重新設計）。請廠主看一下這個解讀 |
| 2 | 時間用前端時鐘（`info.now` 加經過的時間），不是瀏覽器的真實時間 | 沿用 `model.ts` 的規則：前端不讀 `Date.now()`。github 模式下 `info.now` 是 server 處理請求的時間，所以時間是對的；分頁放很久之後的誤差是 `performance.now()` 的漂移 | 休眠過的筆電，分頁醒來後算出的時間可能偏早，直到下一次 `info.now` 對齊。只影響下拉裡那一欄 |
| 3 | 兩個分頁同時開，各記各的，後寫的蓋掉先寫的 | 不處理，不監聽 `storage` 事件 | 兩分頁的紀錄會互相遺漏幾筆。控制台是廠主一個人用，通常開一個分頁 |
| 4 | 時間顯示用 UTC 欄位，台灣時間差 8 小時 | 為了預覽與測試穩定，不經過時區。下拉的時間標示不寫時區 | 廠主讀到的時間可能比牆上時鐘早 8 小時。要改成本地時間，預覽的時間就要靠容許清單吸收（已列）。**請廠主看一眼要不要改成本地時間** |
| 5 | 重載時還在畫面上、沒被按掉的那一批不記（requirements 已定） | 照做 | 廠主在提示還沒按時重載，那一批從此不在任何地方 |

## 12. Requirements Traceability

| 驗收條件 | 塊 | 第 6 節哪裡 |
|---|---|---|
| 1.1 最右邊有鈴鐺，每一頁，含讀取中 | B、C | 6.2 按鈕；6.3 `TopBar`、`Shell` 沒給 `skipped` 也畫 |
| 1.2 按鈴鐺展開，最新在最上面 | A、B | 6.1 `addSkipped` 新的在前；6.2 順序 |
| 1.3 再按或按外面收起 | B | 6.2 收起 |
| 1.4 浮在內容上面，不改寬高 | B | 6.2 浮著 |
| 1.5 空的寫「沒有跳過的通知」 | B | 6.2 空的 |
| 1.6 每一筆寫編號、標題、關卡、原因、時間，編號連到詳細頁 | B | 6.2 欄位表 |
| 1.7 長標題換行 | B | 6.2 長標題 |
| 1.8 超過 50 筆只留最新 50 | A | 6.1 上限 |
| 1.9 高度超過就內捲 | B | 6.2 很多筆 |
| 1.10 比螢幕窄就縮進螢幕 | B | 6.2 長標題 一列的寬度 |
| 2.1 按「知道了」整批記，原因「按了知道了」 | C | 6.3 `dismiss` |
| 2.2 被下一批取代，整批記，原因「被新的取代」 | C | 6.3 新到取代 |
| 2.3 整批都記，含「另外 N 筆」 | C | 6.3 邊界表第 5 列 |
| 2.4 同一任務同一關卡只留最新 | A | 6.1 去重 |
| 2.5 不改提示出現、留多久與取代的規則 | C | 6.3 邊界表末列 |
| 2.6 不影響分頁標題與桌面通知 | C | 6.3 邊界表末列 |
| 3.1 只存在 `localStorage`，一個 key | A | 6.1 `skipStore`；第 7 節 |
| 3.2 重載後列出 | A、C | 6.3 `skipped` 初值是 `readSkipped()` |
| 3.3 不能用、沒值、不合法就當空 | A | 6.1 `parseSkipped`、`skipStore` |
| 3.4 只含編號、標題、關卡、原因、時間 | A | 6.1 `SkippedEntry`；`parseSkipped` 丟掉多的欄位 |
| 3.5 不送伺服器、不落成 GitHub 事件、不改任務 | B、C | 第 1 節；6.2 開頭；第 4 節 |
| 4.1 不持有憑證、token 不進 `localStorage` | A | 6.1 內容；第 4 節資安 |
| 4.2 不新增出站連線與請求目標 | B、C | 第 9 節不變量一列 |
| 4.3 不新增改 GitHub 狀態的按鈕 | B | 6.2 開頭 |
| 4.4 四個指令照樣通過 | A、B、C | 第 9 節不變量一列 |
| 5.1 預覽走得到「空的」與「有幾筆」 | C | 6.3 合約宣告 |
| 5.2 用 `seed-poll-script` 造新到、按「知道了」，列出那幾筆 | C | 6.3 合約宣告、`dismiss` |
| 5.3 逐像素比對時，時間列在容許清單 | C | 6.3 合約宣告 `allowance`；6.2 `bell-time` |

| 塊 | 對到的驗收條件 |
|---|---|
| A | 1.2、1.8、2.4、3.1 至 3.4、4.1、4.4 |
| B | 1.1 至 1.7、1.9、1.10、3.5、4.2 至 4.4 |
| C | 1.1、2.1 至 2.6、3.2、3.5、4.2、4.4、5.1 至 5.3 |

每一塊都對得到驗收條件，每一條驗收條件都對得到一塊。
