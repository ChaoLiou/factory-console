# 設計文件 — design-system

## 1. Overview

新增一份短的設計規範 `docs/design-system.md`，以 IBM Carbon（Apache-2.0）為基底改寫，寫成 Mantine 的寫法。在 `.factory/contract.json` 宣告它的路徑。與規範衝突的既有文件跟著改。

不寫 code，不改任何畫面元件。產出全是文件與一個 JSON 欄位。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 一份約 800 tokens 的規範 | 引入 Carbon 的套件或樣式表 |
| 七個文字角色、Status Card、六種資料的呈現 | 改既有畫面的元件 |
| 路徑宣告在 `contract.json` | 讓 `fac-spec`、`fac-implement` 去讀它（腳手架 #151） |
| 改掉既有文件裡跟規範衝突的幾處 | 改 `src/web/theme.ts`、改 `SPEC.md` 的不變量 |
| | 趨勢膠囊（控制台不存狀態，見 #469） |

## 3. Boundary Commitments

| # | Boundary | 一句話 |
|---|---|---|
| 1 | 規範文件 | 寫出 `docs/design-system.md`，涵蓋 Requirement 1 到 4 |
| 2 | 路徑宣告 | `contract.json` 加 `design.system`，並讓測試守住它 |
| 3 | 既有文件對齊 | 找出既有文件與規範衝突的幾處，改成一致 |

依賴：Boundary 3 等 Boundary 1（要有規範才知道衝突在哪）。Boundary 2 也等 1（路徑指向的檔案要存在）。1 與 2 之間沒有別的耦合。

## 4. Architecture

文件層的改動，沒有執行時的元件。

| 檔案 | 讀它的是誰 |
|---|---|
| `docs/design-system.md` | 之後的畫面分支與實作畫面的工人，由腳手架 #151 接上 |
| `.factory/contract.json` 的 `design.system` | 腳手架的 skill。本產品的程式碼不讀它 |

規範只在做畫面時才讀。不寫進 `CLAUDE.md`（Requirement 6 第 2 條）。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `docs/design-system.md` | 新增 | Boundary 1 |
| `.factory/contract.json` | 加 `design` 一格，內含 `system` | Boundary 2 |
| `src/server/contract.test.ts` | 加一條：`design.system` 指到存在的檔案 | Boundary 2 |
| `docs/design/ui-remap/README.md` | 第 8 到 9 行「設計系統」那一段，改成指向規範 | Boundary 3 |
| `specs/console/design.md` | 只在有衝突時改。衝突的清單由 Boundary 3 的工人在實作時列出 | Boundary 3 |
| `docs/tech-spec.md` | 前端那一列後面加一句指向規範 | Boundary 3 |

`specs/console/design.md` 是已核准、已上線的規格。改它是廠主答過「跟著改」的範圍（任務留言：「好 照建議」），但只改衝突的句子。

## 6. Components & Interfaces

### 6.1 規範文件（Full Block）

這一塊的內容有多種寫法，而且之後每一個畫面都依它，所以寫到章節與每一節放什麼。

**章節（依序）：**

| 節 | 放什麼 | 對到 |
|---|---|---|
| 抬頭 | 基底 IBM Carbon、Apache-2.0、一句「改寫，不逐字複製」 | R1.3、R1.4 |
| 優先順序 | 與 `docs/design/ui-remap/`、`specs/console/design.md` 衝突，以本規範為準；與 `SPEC.md` 不變量衝突，本規範讓步 | R5.1、R5.4 |
| 文字角色 | 七列表：角色、Mantine 寫法、用在哪 | R2.1 |
| 排版規則 | 截斷、`min-w-0` 的等價、Tooltip、基線對齊 | R2.4–2.6 |
| Status Card | 三段結構、四種外框狀態 | R2.2、R2.3 |
| 資料呈現 | 六條，每種資料一條 | R3.1–3.7 |
| 寫法 | Mantine props 與主題變數、靜態 CSS | R4.1–4.4 |

**每個文字角色的 Mantine 寫法**，照 requirements 的角色對照表，不在這裡重抄。

**Mantine 寫法的幾個細節，實作時要定，這裡先給方向：**

| 項目 | 方向 | 理由 |
|---|---|---|
| `min-w-0` 的等價 | 在 Flex 子項目上寫 `miw={0}`，文字加 `truncate` | Mantine 的 style props 有 `miw` |
| 等寬數字 | 一個共用的 CSS class（例如 `.num`），內容 `font-variant-numeric: tabular-nums`，寫在 `src/web/styles.css` | Mantine 沒有這個 prop。它是樣式檔，不是執行時插入 |
| 外框狀態的顏色 | `running` 用 `blue`、`warning` 用 `yellow`、`error` 用 `red`、`idle` 用 `gray`，都吃主題色階 | R4.2，不寫死十六進位 |
| 狀態不只靠顏色 | `Badge` 一定有文字，圓點只是輔助 | R3.4 |

等寬數字那個 class 的實際加入，不在本筆範圍：規範只**寫**它，加進 `styles.css` 是之後畫面任務的事。這一筆不動 `src/web/`。

**邊界條件：**
- 約 800 tokens，上限 1000。超過就刪最次要的一節，不是縮小字。
- 規範不寫畫面專屬的東西（哪一頁用哪一種卡）。它只管元件內部。

### 6.2 路徑宣告（Full Block）

碰合約宣告，而且欄位名還沒定案，所以寫清楚。

| | |
|---|---|
| 欄位 | `design.system`，值是 `"docs/design-system.md"` |
| 位置 | `contract.json` 最上層，與 `preview`、`seed`、`login` 同級，新增 `design` 物件 |
| 型別 | `design: { system: string }`，路徑相對 repo 根目錄 |
| 欄位名風險 | 腳手架 #151 還沒定。定了別的名字就改一個字（R6.3），不改範圍 |
| 現有測試 | `src/server/contract.test.ts` 只讀 `preview` 與 `allowance`，多一個欄位不會讓它變紅 |

新增的測試：讀 `contract.design.system`，斷言那個檔案存在。欄位名改了，測試跟著改。

### 6.3 既有文件對齊（Summary Only）

實作時先讀完規範，再去讀三份既有文件找衝突，列出清單，一處一處改成與規範一致。已知至少一處：`docs/design/ui-remap/README.md` 第 8 到 9 行把另一份「設計系統」連結列為顏色、字級、元件的來源，與本規範並存。找不到其他衝突就只改這一處，並在 PR 說明寫「查過 X、Y，沒有衝突」。

這一塊不改 `docs/design/ui-remap/design/` 底下的 `.html` 與 `.png`：那是廠主給的設計稿原件。如果其中有與規範不同的值，記在 PR 說明，不改原稿。

## 7. Data Models

沒有。

## 8. System Flows

沒有執行時的流程。人讀文件的流程：

1. 工人要做一個畫面，要知道元件內怎麼排。
2. 腳手架的 skill 讀 `contract.json` 的 `design.system`，找到 `docs/design-system.md`。這一步是 #151 的事。
3. 工人照規範的角色表與資料呈現規則寫元件。

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 |
|---|---|
| 規範存在、有抬頭、無 Tailwind class | Vitest：讀檔，斷言含「IBM Carbon」與「Apache-2.0」，且不含 `text-` 開頭的 Tailwind class 與 `#` 開頭的十六進位色碼 |
| 長度 | Vitest：以字元數估算上限。800 tokens 約 1500 個中文字，斷言不超過 2000 字 |
| 七個角色、四種狀態都寫了 | Vitest：斷言檔案含七個角色名與 `running`、`warning`、`error`、`idle` |
| 路徑宣告 | Vitest：`design.system` 指到存在的檔案 |
| 既有文件對齊 | 不寫測試。PR 說明列出查過的文件與改動，審查站讀 |

token 數沒有精確的測試。字元數上限是代用的量，在測試註解寫明。

## 10. Integration & Migration Notes

上線順序：Boundary 1 → 2 → 3。1 合併後 CI 綠（它只加文件與它自己的測試）。2 依賴 1 才有檔案可指。3 最後。

沒有資料遷移，沒有部署步驟。

## 11. Open Questions / Risks

| 項目 | 風險 | 怎麼辦 |
|---|---|---|
| `design.system` 欄位名 | #151 可能定別的名字 | 改一個字。R6.3 已寫 |
| 本筆不能通知 #151 | 權杖不能在腳手架 repo 留言，requirements 的「不包含」那一條沒有留言編號 | 已在任務上回報，請廠主在 #151 補一句。不擋這一道 |
| 800 tokens 放得下七角色加六種資料 | 可能擠 | 表格寫，一列一句。超過就刪次要的 |
| 與 `specs/console/design.md` 衝突的清單到實作才知道 | 範圍可能比預期大 | Boundary 3 只改衝突的句子；衝突超過五處就停下來在任務上問，不硬改 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1–1.5 | 6.1 規範文件（抬頭、章節、長度上限、中文） |
| R2.1 | 6.1 文字角色 |
| R2.2、2.3 | 6.1 Status Card |
| R2.4–2.6 | 6.1 排版規則 |
| R3.1–3.7 | 6.1 資料呈現 |
| R4.1–4.4 | 6.1 寫法與 Mantine 細節 |
| R5.1、5.3、5.4 | 6.1 優先順序 |
| R5.2 | 6.3 既有文件對齊 |
| R6.1、6.3 | 6.2 路徑宣告 |
| R6.2 | 第 4 節：不寫進 `CLAUDE.md`。6.2 不動 `CLAUDE.md` |

反向：6.1、6.2、6.3 各自至少對到一條驗收條件。沒有塊對不到驗收條件。

**自檢：** 衝突處理有兩個方向，已分開寫。對 `specs/console/design.md`、`ui-remap`，規範贏。對 `SPEC.md` 的不變量，規範讓步（R5.4）。
