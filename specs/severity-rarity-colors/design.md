# 技術設計 — severity-rarity-colors

## 1. Overview

等級的顏色集中在 `src/web/styles.css` 的四個變數 `--sev-s3`、`--sev-s2`、`--sev-s1`、`--sev-sub`（亮暗各一組）。這次改三件事：換這四個變數的值；任務卡（`MapCard`）與等級徽章（`SeverityBadge`）不再畫重大與重要的三角；任務卡 hover 的跳出文字加上等級名。狀態列的重大卡改用 `--sev-s3`。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 四個變數換成稀有度四色，亮暗各一組 | 動「等你」的色（`--card-wait`、`.age-*`） |
| `MapCard` 的 `MARK` 只留問號 | 動 `severity` 的判定（`src/shared/severity.ts`） |
| `SeverityBadge` 拿掉三角，留名字 | 動 `TraceCard` 的「偏高」三角 |
| `MapCard` 的 Tooltip 寫出等級名 | 動 `docs/design-system.md` |
| 重大卡的底線與圖示色改用 `--sev-s3` | 拿掉重大卡的卡片圖示 |

## 3. Boundary Commitments

| # | Boundary | 內容 |
|---|---|---|
| 1 | 四色與重大卡 | `styles.css` 的 `:root` 與深色那兩組變數；`.status-card.is-major` 與其圖示改用 `--sev-s3`；`.sev.s3` 的字色 |
| 2 | 任務卡 | `MapCard.tsx`：拿掉三角、Tooltip 加等級名 |
| 3 | 等級徽章 | `SeverityBadge.tsx`：拿掉三角、留名字與問號 |

三塊互不依賴，各自合併後 CI 都是綠的：第 2、3 塊只刪圖示、不碰顏色；第 1 塊只換值。

## 4. Architecture

等級的顏色只有一個來源：CSS 變數。任務卡色條、圖例色條、徽章底與字、詳細頁等外框、重大卡都讀它，所以換值就是換全站。圖示常數 `SeverityMajor` 還有 `StatusCard`（重大卡圖示）與 `TraceCard`（偏高）在用，不能刪。`SeverityImportant` 這次之後沒有使用者，仍留在 `icons/index.ts`，不在本次刪（見第 11 節）。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/web/styles.css` | 改 `--sev-*` 的值；`.sev.s3`、`.sev.s2` 的字色；`.status-card.is-major` 與 `.status-card.is-major .status-icon` 的色 | 1 |
| `src/web/standing/standing.test.tsx` | 第 688 行那條比對 `--card-red` 的測試改成 `--sev-s3` | 1 |
| `src/web/map/MapCard.tsx` | `MARK` 的 major、important 改 `null`；Tooltip 的 `label` 加等級名 | 2 |
| `src/web/map/MapCard.test.tsx` | 對應的斷言 | 2 |
| `src/web/severity/SeverityBadge.tsx` | `MARK` 拿掉，名字文字留著；`unrated` 不動 | 3 |
| `src/web/severity/severity.test.tsx` | 對應的斷言 | 3 |

## 6. Components & Interfaces

### 6.1 四色與重大卡（Full Block）

這一塊碰到對比，值要寫死。

| 變數 | 亮色 | 深色 | 稀有度 |
|---|---|---|---|
| `--sev-s3` | `#f5a800` | `#ffd43b` | 傳說，金橘 |
| `--sev-s2` | `#7048e8` | `#b197fc` | 史詩，紫 |
| `--sev-s1` | `#1971c2` | `#74c0fc` | 精良，藍（不變） |
| `--sev-sub` | `#59636e` | `#a5adb5` | 一般，灰（不變） |

| 項目 | 規則 |
|---|---|
| `--sev-on` | 重大與重要的徽章字色各自要對比夠：`.sev.s3` 亮暗都用深色字（`#2b1d00`），`.sev.s2` 亮色用白、深色用 `#141517`。所以 `.sev.s3` 不再讀 `--sev-on` |
| 與「等你」分開 | `--card-wait` 與 `.age-*` 不動。亮色 `#f5a800` 色相約 41°，「等你」的 `#f76707` 約 24° |
| 重大卡 | `.status-card.is-major` 的 `border-bottom` 與 `.status-icon` 的 `color` 由 `--card-red` 改 `--sev-s3`。`.status-card.is-anomaly` 仍用 `--card-red`（異常不是等級） |
| 色條與外框 | `.map-card.bar-*`、`.legend-bar.bar-*`、`.task-link:has(.sev.*)` 本來就讀 `--sev-*`，不改 |

欄位來源：這一塊不畫新欄位。

### 6.2 任務卡（Full Block）

| 畫面上的東西 | 從哪來 |
|---|---|
| 色條顏色 | `task.severity.level`（`Task`，既有）→ `BAR[level]` |
| 問號圖示 | `task.severity.level === null` → `SeverityUnrated`（既有） |
| Tooltip 的等級名 | `levelName`（`MapCard` 內已算好：`SEVERITY[level].name` 或「還沒分級」） |
| `aria-label` | 既有的 `` `${full}，${levelName}` `` |

介面：`MapCard` 的 props 不變。

| 規則 | 內容 |
|---|---|
| `MARK` | `major`、`important`、`notice`、`normal` 都是 `null`，`unrated` 是 `SeverityUnrated` |
| Tooltip | `label` 由 `full` 改為 `` `${full}，${levelName}` ``，與 `aria-label` 同一個字串 |
| 邊界 | 標題為空字串時，Tooltip 仍顯示 `#編號，等級名`；還沒分級顯示「還沒分級」 |

`MARK` 裡不再用 `SeverityMajor`、`SeverityImportant`，import 一併刪掉。

### 6.3 等級徽章（Summary Only）

`SeverityBadge` 拿掉 `MARK` 與三角，輸出只剩名字文字；`level === null` 照舊畫問號加「還沒分級」。資料來源不變：`SeverityView.level` 與 `SEVERITY[level].name`。

## 7. Data Models

沒有新資料、沒有新欄位。

## 8. System Flows

純呈現。沒有新請求、沒有輪詢、沒有計時器：Tooltip 是既有的 Mantine 元件，只換字串。多久被叫一次：與原本一樣（卡片重畫時）；一次做多少事：多組一個字串。

## 9. Testing Strategy

| 測什麼 | 怎麼測 |
|---|---|
| 任務卡不再有三角 | `MapCard.test.tsx`：重大、重要的卡片沒有 `.mc-sev`；還沒分級的有 |
| Hover 揭露等級 | `MapCard.test.tsx`：Tooltip label 含等級名，五種（重大、重要、留意、一般、還沒分級） |
| 徽章拿掉三角 | `severity.test.tsx`：重大、重要的徽章沒有 `svg`，有名字文字；還沒分級有 `svg` |
| 四色值 | 樣式測試：讀 `styles.css`，亮暗兩組都有四個 `--sev-*`，且 `--sev-s3` 與 `--card-wait` 的值不同 |
| 重大卡 | `standing.test.tsx`：`is-major` 用 `--sev-s3`；`is-anomaly` 仍用 `--card-red` |
| 其他 | 既有的圖例測試（`MapCard.test.tsx` 第 173 行）照舊要過 |

沒有輪詢或每次請求都跑的新路由，不排請求預算測試。

## 10. Integration & Migration Notes

三塊可以任意順序合併。#668 也改重大卡的顏色：兩筆誰先合併，後合併的那一筆跟著新的顏色（見 requirements「不包含」）。

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| #668 重疊 | PR #672 把重大卡寫成「紫色」。這一筆合併後，那幾句規格對不上；後合併的那一筆要順手改 |
| `SeverityImportant` 沒有使用者 | 留在 `icons/index.ts`，若靜態分析擋未使用的匯出再刪，不在本次判斷 |
| 亮色金橘上的白字 | 已用深字處理；若廠主覺得徽章還不夠亮，只改 `--sev-s3` 一處 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1、R1.2、R1.3、R1.5 | 6.2 任務卡 |
| R1.4 | 6.2 任務卡（Tooltip） |
| R2.1 | 6.1（變數一處，各畫面都讀它；重大卡改讀它） |
| R2.2、R2.3、R2.5 | 6.1 的色值表 |
| R2.4 | 6.1「與『等你』分開」 |
| R3.1、R3.2、R3.3 | 6.3 等級徽章 |
