# 技術設計 — settings-menu

## 1. Overview

只動前端的設定浮層與提醒視窗。設定的讀寫、儲存判斷、樂觀鎖、`GateSettings` 的形狀都不動（#666）。改四件事：

- 浮層外框：寬 400px、高度跟著內容、中間捲、色彩列與儲存列固定。
- 浮層內容：換元件（數字框、四選一、開關）、五格按站分組、拿掉多餘的字、儲存那一列有事才出現。
- 提醒視窗：代價相同的格合成一條。
- 舊規格 `specs/factory-settings/` 裡寫出已拿掉的字的條文跟著改。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 照 `docs/design/settings-menu/` 做，不重畫 | 改 `GateSettings`、`/api/settings`、`commitFactoryJson` |
| 儲存按鈕在任何視窗高度都按得到 | 改色彩三選項的功能（#665） |
| 站名與圖示從既有來源來，不另抄一份 | 改頂端右側按鈕順序（#753） |
| 舊規格不再要求已拿掉的字 | 任務頁、新任務視窗、決定頁的畫面 |

`LoosenDialog` 也被新任務視窗與任務頁的套餐卡用。合併代價是改這個元件本身，所以那兩處跟著變。它們沒有自己的文字，不另改。

## 3. Boundary Commitments

| # | Boundary | 做完之後是一個可以獨立完成的單位 |
|---|---|---|
| 1 | 浮層外框 | `SettingsMenu` 與 `.settings-popover` 的樣式：寬、高、捲動、色彩列固定、儲存列固定的位置 |
| 2 | 浮層內容 | `SettingsContent` 換元件、站分組、拿字、儲存列的出現時機、「關卡」標題與「自訂」標記 |
| 3 | 提醒視窗合併 | `LoosenDialog` 代價相同的格合成一條 |
| 4 | 舊規格跟著改 | `specs/factory-settings/requirements.md` 與 `ui/settings.html` |

依賴：2 在 1 之後（儲存列要放進 1 留的固定位置）。3 與 4 各自獨立，4 排最後，好對照 2、3 的最終用字。

## 4. Architecture

```mermaid
flowchart TB
  M[SettingsMenu 外框] --> T[色彩列 固定]
  M --> B[中間 可捲]
  M --> F[儲存列 固定]
  B --> C[SettingsContent]
  C --> G[gates.json 站名與格]
  C --> I[BoxIcon 站圖示]
  C --> L[LoosenDialog]
```

| 元素 | 說明 |
|---|---|
| 外框 | 一個直向 flex。上：色彩列。中：可捲。下：儲存列 |
| 中間 | `SettingsContent` 的最大工人數量、關卡標題、套餐、五格 |
| 儲存列 | 狀態與動作由 `SettingsContent` 持有，位置由外框提供。做法見 6.1 |

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/web/nav/SettingsMenu.tsx` | 拿掉「工廠」標籤；外框改成三段；留給儲存列的位置 | 1 |
| `src/web/styles.css` | `.settings-popover` 寬與高；三段的捲動與固定；開關、四選一、站分組的樣式 | 1、2 |
| `src/web/settings/SettingsContent.tsx` | 換元件；站分組；拿字；儲存列出現時機 | 2 |
| `src/web/settings/stationOf.ts` | 新增。把 `gates.json` 的格名拆成站名與格名，站名對到 `BoxIcon` | 2 |
| `src/web/settings/SettingsContent.test.tsx`、`src/web/nav/SettingsMenu.test.tsx` | 改成新的畫面與新的字 | 1、2 |
| `src/web/settings/LoosenDialog.tsx` | 合併代價相同的格 | 3 |
| `src/web/settings/LoosenDialog.test.tsx` | 加合併的測試 | 3 |
| `specs/factory-settings/requirements.md`、`specs/factory-settings/ui/settings.html` | 改寫或拿掉 R1.4、R3.4、R4.5、R5.2、5.3、5.7 與畫面那幾列 | 4 |

## 6. Components & Interfaces

### 6.1 浮層外框 — Full Block

| 項目 | 規則 | 對到 |
|---|---|---|
| 寬 | `width: 400px; max-width: calc(100vw - 32px)`，取代 `min-width: 220px` | R1.1 |
| 高 | `max-height` 到視窗底（`100dvh` 減浮層上緣與邊距），內容少時跟著內容 | R1.2 |
| 三段 | 外框 `display: flex; flex-direction: column`。色彩列與儲存列 `flex: none`，中間 `flex: 1 1 auto; min-height: 0; overflow-y: auto` | R1.3 |
| 儲存列的位置 | `SettingsMenu` 提供一個放儲存列的節點，`SettingsContent` 用 portal 把儲存列畫進去。這樣狀態留在 `SettingsContent`，列卻在中間那段的外面 | R1.3、1.4 |

邊界條件：

- 視窗很矮（例如 320px 高）時，色彩列加儲存列加最小的中間仍要放得下；放不下時中間至少留一列高，整個浮層再縮。儲存按鈕一定在畫面內。
- 手機寬度走 `max-width` 縮寬。設定本身手機上不改（#666），浮層不另處理。
- 儲存列不出現時，外框只有兩段。

### 6.2 浮層內容 — Full Block

畫面每一個欄位從哪來：

| 畫面欄位 | 從哪來 |
|---|---|
| 最大工人數量的值 | 既有 `GateSettings.parallel`；`null` 時數字框 placeholder 寫「沒有設定」 |
| 數字框範圍 1 到 32 | 既有 `parseParallel` 的範圍；上下鍵用 `min=1 max=32`，不新增來源 |
| 「關卡」標題 | 固定字串 |
| 「自訂」小標記 | 既有判斷：五格不等於任何 `GateSettings.presets`（現有 `currentPreset === "custom"`） |
| 套餐名稱與順序 | 既有 `GateSettings.presets` |
| 套餐名下的步數 | 既有 `presets[].gates` 的 `stop` 數；0 寫「不停」，否則「停 N 步」 |
| 五格的名字與順序 | 既有 `GateSettings.gates`；`name` 拆成站名與格名（見下） |
| 五格現在的值 | 既有 `cells`；`unreadable` 照舊顯示「讀不懂」 |
| 站圖示 | 既有 `BoxIcon[站名]`（`src/web/icons/index.ts`） |
| 儲存列的狀態字 | 既有 `pending`、`error`、`done` 三個元件狀態 |

沒有要新增的欄位或介面。

規則：

| 規則 | 對到 |
|---|---|
| 最大工人數量：左邊標題，右邊 `NumberInput`（`min=1 max=32`）。`parallel` 為 `null` 時只在 placeholder 寫「沒有設定」，拿掉另外一行 `settings-hint` | R2.1–2.3、4.5 |
| 「關卡」標題一行，「自訂」標記放同一行右側，是 `Badge`，不是 `Button`，不可點 | R3.1、3.3 |
| 套餐：`SegmentedControl` 四選一，每項兩行：名字、小字步數。五格不等於任何套餐時，沒有任何一項被選中 | R3.2 |
| 五格：每格一個 `Switch`，打開是停；左邊寫「停」或「自動」。`unreadable` 的格不畫開關 | R3.4 |
| 站分組：`stationOf(name)` 以 `：` 切開，前半是站名，後半是格名。依 `gates` 的順序把相鄰同站的格歸一組，組標題是站圖示加站名 | R3.5、3.6 |
| 站名不在 `BoxIcon` 裡時不放圖示，仍然分組 | R3.6 |
| 名字沒有 `：` 時，整個名字當格名，站名為空，不分組標題 | R3.5 |
| 拿掉：「工廠」標籤、`settings.legacy` 提示、`settings-always` 那一段、`NOT_EFFECTIVE_NOW` 兩處、第二處「沒有設定」 | R4.1–4.3、4.5 |
| 儲存成功寫「已儲存」 | R4.4 |
| 儲存列：`dirty` 或 `pending` 或有 `error` 或 `done` 才畫。左邊狀態，右邊「還原」與「儲存」 | R6.1、6.2 |
| 「還原」把 `cells` 與 `parallelText` 設回 `settings` 的值，並清掉結果 | R6.2 |

`GateSettings.legacy` 與 `always_stop` 這兩個欄位 server 照給，浮層不再讀 `legacy`。`always_stop` 仍給 `LoosenDialog`。舊的 `dispatch.autopilot` 仍照 #666 對到五格，這一筆沒有動。

「儲存列有結果時才出現」：結果在廠主下一次改動、或「還原」之後清掉，列就收起來。沒有計時器。

### 6.3 提醒視窗合併 — Full Block

`LoosenDialog` 的介面不變：`{ released, alwaysStop, onConfirm, onCancel }`。

| 規則 | 對到 |
|---|---|
| 把 `released` 依 `costOf(id)` 的字串分組，保留第一次出現的順序 | R5.1 |
| 一組一條：格名用「、」接起來，後面「：」接那一句代價。格名取完整名，不拆站名 | R5.1 |
| 只放被放掉的格，沒有被放掉的不列 | R5.2 |
| 「照樣停的」整段保留，內容仍是 `alwaysStop` | R5.3 |
| 「我了解」送出，取消與 Esc 不送出 | R5.4 |

邊界條件：

- 一格就是一條，跟現在一樣。
- 沒有 key 的格走 `GENERIC_COST`，它們彼此代價相同，也會合成一條。
- 不同代價的格各自一條，不合併。

### 6.4 舊規格跟著改 — Summary Only

照 requirements 的「取代的條文」那張表，逐處改 `specs/factory-settings/requirements.md`，並把 `ui/settings.html` 裡已拿掉的字拿掉。只改那幾處，其他條文不動。這是規格檔，不是 code。

## 7. Data Models

不新增資料模型。`stationOf` 回 `{ station: string; label: string }`，是函式回傳值，不存任何狀態。

## 8. System Flows

```mermaid
sequenceDiagram
  participant W as 廠主
  participant C as SettingsContent
  participant D as LoosenDialog
  participant S as server
  W->>C: 改開關或數字
  C->>C: 儲存列出現
  W->>C: 按儲存
  C->>D: 有放掉的格就先跳提醒
  W->>D: 我了解
  D->>S: 儲存 cells、parallel、sha
  S-->>C: 成功或原文
  C->>C: 狀態寫已儲存或原文
```

**會被反覆叫的東西：** 這一筆沒有新增輪詢、計時器或每次請求都跑的路由。設定打開時讀一次 `GET /api/settings`，儲存時一次 `POST`，跟 #666 一樣。`stationOf` 與合併是每次畫面更新時對五格各算一次的純函式。不新增請求預算測試，原有的那一條不變。

## 9. Testing Strategy

| 測什麼 | 怎麼測 |
|---|---|
| 外框 | `SettingsMenu.test.tsx`：浮層有三段、色彩列在固定段、沒有「工廠」。寬與捲動是樣式，jsdom 量不到，列為驗證站證據 |
| 數字框與沒有設定 | `parallel` 為 `null` 時「沒有設定」只出現一次，且在數字框裡 |
| 套餐與自訂 | 四項、步數小字（全自動寫「不停」）；五格不等於套餐時有「自訂」標記且它不是按鈕 |
| 五格與分組 | 每格一個開關，文字是「停」或「自動」；三組、站名與 `gates.json` 一致；站名不在 `BoxIcon` 與沒有 `：` 的情況；用 `gateTestKit` 的資料，不寫死筆數 |
| 拿字 | 不出現「現在用的是舊的」「照樣停：」「下一次排任務起生效」「工廠」；成功只寫「已儲存」 |
| 儲存列 | 沒改動時沒有儲存與還原；改動、送出中、有結果時有；還原回原值 |
| 提醒視窗 | `LoosenDialog.test.tsx`：三格規格同時放掉合成一條、格名用「、」；規格加審查是兩條；一格一條；沒有 key 的格合成一條；「照樣停的」在；Esc 與取消不送出 |
| 不變 | 既有的儲存、樂觀鎖、改鬆確認測試照跑，不改斷言 |
| 驗證站證據 | 預覽裡打開浮層：400px 寬；縮矮視窗後儲存按鈕仍在畫面內；改動後儲存列出現 |

## 10. Integration & Migration Notes

順序 1 → 2，3 與 4 隨時。每一塊合併時 `commands.test` 要是綠的：1 只動外框與樣式，現有內容元件照舊放在中間；儲存列在 1 還沒搬走，由 2 一起搬。1 的測試只改外框那幾個斷言。

沒有 migration。沒有新的預覽情境，不改 `contract.json`。舊設定（只有 `dispatch.autopilot`）的預覽情境仍在，只是浮層不再寫提示。

## 11. Open Questions / Risks

| # | 風險 | 處理 |
|---|---|---|
| 1 | 儲存列用 portal 畫進外框，測試與焦點順序要小心 | 儲存列在 DOM 裡仍在中間之後；Tab 順序是色彩、中間、儲存列 |
| 2 | 視窗極矮時三段放不下 | 6.1 邊界條件；驗證站用矮視窗截圖 |
| 3 | 站名拆字依賴格名裡的全形冒號 | 沒有冒號時退回不分組，不壞；`gates.json` 是共用檔，之後換格式時測試會紅 |
| 4 | 舊設定只對某些標籤自動的例外，儲存後不再先講 | 廠主已知道（requirements）。照辦 |
| 5 | 規格三格合併後，提醒的句子長度 | 合併只會變短 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1–1.4 | 6.1 |
| R2.1–2.3 | 6.2 最大工人數量 |
| R3.1、3.3 | 6.2 「關卡」標題與「自訂」 |
| R3.2 | 6.2 套餐 |
| R3.4 | 6.2 五格開關 |
| R3.5、3.6 | 6.2 站分組、`stationOf` |
| R4.1–4.5 | 6.2 拿掉那一列 |
| R5.1–5.4 | 6.3 |
| R6.1–6.2 | 6.2 儲存列 |
| R7.1–7.3 | 全部：只改畫面與字，不動讀寫（第 2 節 Non-Goals、第 9 節「不變」） |
| R8.1–8.2 | 6.4 |

塊對不到驗收條件：無。
