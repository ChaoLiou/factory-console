# 需求文件 — design-system

## 專案描述

畫面分支與實作畫面的工人，現在沒有東西可以依：元件內怎麼排版、數字與 ID 與時間戳與狀態與長文字怎麼呈現，每一輪都憑感覺。結果是同一種資料在不同畫面長得不一樣。

廠主要一份設計規範，依賴某個開源的 UI 規範。廠主在對話裡同意的做法：以 IBM Carbon（Apache-2.0）為基底改寫，不照抄網站文字；寫成 `docs/design-system.md`，約 800 tokens；用 Mantine 的寫法，因為本產品沒有 Tailwind（見 `docs/tech-spec.md`）；路徑宣告在 `.factory/contract.json`。

廠主原話：「好 照這樣做」。

這一筆只產出規範本身與它的路徑宣告。讓規格站與實作站去讀它的那一半，在腳手架 chaols-factory-kit/factory-scaffold#151。

## 範圍界定

**本次範圍包含：**
- 新增 `docs/design-system.md`，約 800 tokens
- 規範涵蓋元件內的排版、文字層級、各類資料的呈現、狀態卡片的結構
- 規範的寫法是 Mantine 的 props 與主題變數，不出現 Tailwind class
- 在 `.factory/contract.json` 宣告規範的路徑
- 規範與既有文件衝突時以規範為準，並把既有文件裡衝突的幾處跟著改

**本次範圍不包含（相鄰但不擁有）：**
- 讓 `fac-spec` 畫面分支與 `fac-implement` 去讀規範：它們是共用層，產品這一側不能改。已記在 chaols-factory-kit/factory-scaffold#151，本筆的留言編號：待留言後補
- 引入 Carbon 的套件或樣式表：只借它的規則，不加依賴，因為本產品的元件庫是 Mantine，兩套並存會互相打架
- 把既有畫面一次改成符合規範：只改跟規範衝突的文件，既有畫面的元件留給之後各筆畫面任務各自照規範做，因為一次改全部畫面是大範圍的視覺變動，沒有人能逐張看
- 逐字複製 Carbon 網站的文字：廠主要的是改寫，授權與出處寫在規範裡就夠
- 新的色彩主題或字型：`src/web/theme.ts` 的主題維持現狀，規範只規定怎麼用它
- 趨勢膠囊（相較上期的漲跌）：控制台不存狀態，沒有上期可以比，見 #469

## 畫面

不適用。這一筆只產出文件，沒有畫面，所以沒有 `ui/`。

## 自己定的事（不會改範圍）

任務的「不確定的地方」有三條。第二條廠主已答，另外兩條不改範圍，由這一道定，廠主核准時看得到。

| # | 不確定的地方 | 這一道怎麼定 | 來源 |
|---|---|---|---|
| 1 | Tailwind class 要換成 Mantine 的什麼寫法、顏色對到哪一階 | 見下面的對照表 | 照工人建議，廠主核准時定案 |
| 2 | 規範與 `docs/design/ui-remap/`、`specs/console/design.md` 衝突時以哪一份為準 | 以規範為準，既有文件衝突的幾處跟著改 | 廠主：「好 照建議」 |
| 3 | `contract.json` 用什麼欄位名 | 暫用腳手架 #151 提案的 `design.system`。#151 定了別的名字，實作時照它 | 腳手架 #151 提案 |

第 3 條的風險：#151 還開著。欄位名定錯只是改一個字，不改範圍，所以不在這裡擋。

**角色對照。** 廠主貼的七個文字角色，對到 Mantine。顏色用 Mantine 的色階，不寫死十六進位，因為本產品有亮暗兩種主題。

| 角色 | Tailwind 原文 | Mantine 寫法 |
|---|---|---|
| Primary Title | `text-base font-semibold text-gray-900` | `fz="md" fw={600}`，顏色用主題文字色，加 `truncate` 與 Tooltip |
| Primary Metric | `text-2xl font-bold tabular-nums` | `fz={24} fw={700}`，等寬數字；超標用 `c="red.6"` |
| Secondary Metric | `text-sm font-medium text-gray-700 tabular-nums` | `fz="sm" fw={500}`，等寬數字，與主數字基線對齊 |
| Secondary Text | `text-[13px] text-gray-600` | `fz={13} c="dimmed"`，卡片內 `lineClamp={2}`，底部狀態列 `truncate` |
| Field Label | `text-xs font-medium text-gray-500` | `fz="xs" fw={500} c="dimmed"`，放在數字上方 |
| Code & Metadata | `text-xs font-mono text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded` | `Code` 元件，`fz="xs"` |
| Status Badge | `text-xs font-medium px-2.5 py-0.5 rounded-full` 加圓點 | `Badge` 元件，`variant="light"`，左邊 `leftSection` 放圓點 |

Mantine 沒有「等寬數字」的 prop，那一條要寫在 CSS 裡。本產品的樣式在建置時產成靜態 CSS，所以它寫進樣式檔，不寫成執行時的內嵌樣式。

## Requirement 1: 規範的檔案

**User Story:** 身為畫面分支與實作畫面的工人，我希望有一份短的設計規範可以讀，以便元件內的排版與資料呈現有依據。

#### Acceptance Criteria

1. The 規範 shall 存在 `docs/design-system.md`。
2. The 規範 shall 控制在約 800 tokens，上限 1000。
3. The 規範 shall 在檔案開頭寫明基底是 IBM Carbon、授權是 Apache-2.0。
4. The 規範 shall 以改寫的文字寫成，不逐字複製 Carbon 網站的句子。
5. The 規範 shall 以繁體中文寫成，句子短。

## Requirement 2: 元件內的排版

**User Story:** 身為實作畫面的工人，我希望知道一個元件內部怎麼分段、對齊、截斷，以便不同畫面的同類元件長得一樣。

#### Acceptance Criteria

1. The 規範 shall 列出文字的七個角色：Primary Title、Primary Metric、Secondary Metric、Secondary Text、Field Label、Code & Metadata、Status Badge，各自的 Mantine 寫法依上面的角色對照。
2. The 規範 shall 定義 Status Card 的三段結構：Header、Metric、Footer。
3. The 規範 shall 定義 Status Card 的四種外框狀態：`running`、`warning`、`error`、`idle`。
4. The 規範 shall 要求 Flex 容器內會變長的文字帶 `min-w-0` 的等價寫法與 `truncate`。
5. When 文字被截斷, the 規範 shall 要求用 Tooltip 顯示全文。
6. The 規範 shall 要求主數字與次要數字以基線對齊。

## Requirement 3: 各類資料的呈現

**User Story:** 身為實作畫面的工人，我希望每一種資料有固定的呈現方式，以便我不用每次重新決定。

#### Acceptance Criteria

1. The 規範 shall 為每一種資料各寫一條規則：數字、ID 與版本與時間戳、狀態、長文字、空狀態、讀取失敗。
2. The 規範 shall 要求所有會變動的數字使用等寬數字。
3. The 規範 shall 要求任務編號、commit、時間戳用 Code & Metadata 的樣式。
4. The 規範 shall 要求狀態用「顏色加文字」呈現，不只靠顏色。
5. When 一個區塊沒有資料, the 規範 shall 要求畫面寫出「沒有什麼」，不留空白。
6. When 一個區塊讀取失敗, the 規範 shall 要求畫面寫出失敗，不畫成空狀態。
7. When 時間要顯示, the 規範 shall 要求用絕對時間，與 `specs/console/design.md` 一致。

## Requirement 4: 寫法依本產品的技術棧

**User Story:** 身為實作畫面的工人，我希望規範直接寫成 Mantine 的寫法，以便照著做就能用。

#### Acceptance Criteria

1. The 規範 shall 以 Mantine 的 props 與主題變數寫成，不出現 Tailwind class。
2. The 規範 shall 要求顏色用 Mantine 的色階或主題變數，不寫死十六進位。
3. The 規範 shall 要求樣式寫在建置時產出的靜態 CSS，不在執行時插 `<style>`。
4. The 規範 shall 與 `docs/tech-spec.md` 的前端那一列一致。

## Requirement 5: 衝突時以規範為準

**User Story:** 身為廠主，我希望規範與既有設計文件講法不一樣時，有一個明確的贏家，以便畫面不會兩套並存。

#### Acceptance Criteria

1. The 規範 shall 寫明：與 `docs/design/ui-remap/` 或 `specs/console/design.md` 衝突時，以規範為準。
2. When 這一筆實作完成, the 既有文件裡與規範衝突的幾處 shall 已改成與規範一致。
3. The 規範 shall 不改 `SPEC.md` 的不變量。
4. If 規範與 `SPEC.md` 的不變量衝突, then the 規範 shall 讓步。

## Requirement 6: 路徑宣告

**User Story:** 身為腳手架的 skill，我希望從合約宣告找到規範的路徑，以便只在做畫面時才讀它。

#### Acceptance Criteria

1. The `.factory/contract.json` shall 宣告設計規範的路徑，指向 `docs/design-system.md`。
2. The 規範 shall 不寫進 `CLAUDE.md`，因為只有做畫面時才需要它，每次都載入浪費 token。
3. If 腳手架 #151 定的欄位名與 `design.system` 不同, then the 宣告 shall 用 #151 定的名字。

## 要廠主回答

無。
