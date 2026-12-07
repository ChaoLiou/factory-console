# 設計文件 — mobile-layout

## 1. Overview

在手機大小的畫面（寬度小於 640 像素）改用手機排版，只留三件事：等你決定的清單、核准或退回一道規格、回答分辨站的提問。寬度夠大時不動。

另外讓手機從區網連進來。這要動 server 的綁定、`guard.ts`，並新增配對碼與 session cookie。

前端的手機排版是現有資料與現有動作路由的另一種畫法。**不新增任何會送 GitHub 事件的路由。**

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 手機排版與電腦版共用同一份資料與同一組動作路由 | 審查、驗證、合併、退回標籤、跑派工、開新任務：requirements「範圍不包含」 |
| 區網模式預設關，開了之後要配對才進得來 | 對外網路、穿透、登入系統、多使用者 |
| 手機上每個動作的行為與電腦版一致 | 修改 `SPEC.md`：這一份不改，見第 3 節 A 塊與第 11 節 |

## 3. Boundary Commitments

| 塊 | 做什麼 | 對到的驗收條件 |
|---|---|---|
| A. 不變量修訂 | `SPEC.md` 的不變量 1、11 與「不做的事」的「不對外」改寫成容得下區網模式。這是文件，不是 code | Requirement 4 的前提 |
| B. 區網模式 | 設定、綁定、來源位址限制、Host 與 Origin、配對碼、session cookie、啟動畫面 | Requirement 4 |
| C. 手機外殼 | 寬度切換、「電腦版」連結、不橫向捲動、按鈕高度、底部導覽 | Requirement 1 |
| D. 等你決定清單 | 新欄位 `Line.waiting_items`、手機首頁、卡片 | Requirement 2 |
| E. 手機規格關卡 | 一道文件全文加核准與退回 | Requirement 3 |
| F. 手機回答畫面 | 看提問、送回答、改判 | Requirement 5 |

依賴順序：A 先合併（驗證站拿新的不變量判後面幾塊）。B、C 彼此獨立。D 在 C 之後。E、F 在 D 之後。初始資料要先有長標題那一筆，排在 D 前面。

## 4. Architecture

```mermaid
flowchart LR
  Phone[手機瀏覽器] -->|區網| Guard[guard.ts]
  Laptop[筆電瀏覽器] -->|127.0.0.1| Guard
  Guard --> Pair[配對]
  Guard --> Routes[既有路由]
  Routes --> GitHub[GitHub]
  App[前端 App] --> Shell[電腦版外殼]
  App --> MShell[手機外殼]
```

| 元素 | 說明 |
|---|---|
| guard.ts | 區網模式關著：行為與現在完全一樣。開著：多一道來源位址、較寬的 Host 與 Origin 集合、session cookie |
| 配對 | 一頁配對頁加一條 POST。其他路徑沒有 cookie 就 403 |
| 既有路由 | 動作路由不動。手機呼叫的就是電腦版呼叫的那幾條 |
| 手機外殼 | 與電腦版共用 `useLoad` 讀到的資料，只是畫成另一個外殼 |

憑證規則：session cookie 是 HttpOnly，GitHub 權杖仍只在 server。前端不持有憑證，符合第一條架構規則。配對碼不是憑證，它只換 cookie。

## 5. File Structure Plan

| 檔案 | 動作 | 塊 |
|---|---|---|
| `SPEC.md` | 改不變量 1、11 與「不對外」 | A |
| `src/server/config.ts` | 加 `lan` 設定：環境變數 `CONSOLE_LAN=1` 或設定檔 `lan: true` | B |
| `src/server/main.ts` | 區網模式時多綁區網位址，啟動畫面印「區網模式已開」與配對碼 | B |
| `src/server/guard.ts` | 區網模式的來源、Host、Origin、cookie 檢查 | B |
| `src/server/pairing.ts`（新） | 配對碼、失敗計數、session | B |
| `src/server/app.ts` | 掛配對路由與頁面，把區網設定傳給 guard | B |
| `src/web/useIsMobile.ts`（新） | 寬度與「電腦版」覆蓋 | C |
| `src/web/App.tsx` | 依 `useIsMobile` 選外殼 | C |
| `src/web/mobile/MobileShell.tsx`（新） | 手機外殼與底部導覽 | C |
| `src/web/mobile/mobile.css`（新） | 手機樣式，建置時產成靜態 CSS | C |
| `src/web/route.ts` | 加 `m` 開頭的三條路由 | C |
| `src/shared/model.ts` | 加 `WaitingItem`、`Line.waiting_items` | D |
| `src/server/line/waiting.ts` | 同時產出 `waiting_items` | D |
| `src/server/line/derive.ts` | 把 `waiting_items` 放進 `Line` | D |
| `src/web/mobile/MobileHome.tsx`（新） | 等你決定清單 | D |
| `seed/issues.json` | 補一筆標題很長、在等廠主的任務（已有就不補） | D 之前 |
| `src/web/mobile/MobileSpec.tsx`（新） | 規格關卡 | E |
| `src/web/mobile/MobileAnswer.tsx`（新） | 回答畫面 | F |

`.factory/contract.json` 不改：手機排版用既有的預覽起法，驗證站把視窗設成手機寬度就看得到。

## 6. Components & Interfaces

### B. 區網模式 — Full Block

| 項目 | 規則 |
|---|---|
| 開啟 | 只有明確開才開：環境變數 `CONSOLE_LAN=1`，或設定檔 `lan: true`。其他值一律當關。`seed` 模式不開，預覽仍只在 `127.0.0.1` |
| 綁定 | 關：只綁 `127.0.0.1`（`BIND_HOSTNAME` 不變）。開：另外綁筆電的私有網段位址，不綁 `0.0.0.0` |
| 區網位址 | 從網路介面挑第一個在私有網段的 IPv4。挑不到就啟動失敗並說原因，不退回 `0.0.0.0` |
| 來源位址 | 開著時，連線的對端位址必須在 `192.168.0.0/16`、`10.0.0.0/8`、`172.16.0.0/12`，或是 `127.0.0.1`。其他回 403 |
| Host | 開著時，`127.0.0.1:<埠>`、`localhost:<埠>`、`<區網位址>:<埠>` |
| Origin | 只套在 POST。開著時是上面三個 Host 對應的 `http://` 位址 |
| 無 cookie | 對端不是 `127.0.0.1` 時，沒有有效 session cookie 的請求，除了 `GET /pair` 與 `POST /pair` 一律 403。對端是 `127.0.0.1` 照舊不需要 cookie |
| 配對碼 | 6 位數字，啟動時用 `crypto.randomInt` 產生，印在筆電的啟動畫面。只在記憶體 |
| 換 cookie | `POST /pair`，內容 `{"code": "..."}`。對了就設 session cookie 並讓這組碼失效；錯了計數加一 |
| 失敗 5 次 | 這組碼失效，產一組新的印在啟動畫面。計數歸零 |
| session | 32 位元組隨機值，只在記憶體；server 重啟就全部失效。cookie 屬性 `HttpOnly; SameSite=Strict; Path=/`，沒有 `Secure`（區網是 http）。`Max-Age=2592000`（30 天） |
| 一次一支手機 | 不限制。一組碼只換一個 session；要第二支手機就重啟再印新碼 |
| 啟動畫面 | 開著時多印「區網模式已開」、區網網址、配對碼 |

邊界條件：

| 情況 | 行為 |
|---|---|
| 配對碼過一次就失效，同一組碼第二次送 | 當錯誤，計數加一 |
| `POST /pair` 沒帶 Origin 或不在集合內 | 403，不算一次錯誤 |
| 對端位址讀不到 | 當不在私有網段，403 |
| 比對配對碼 | 用 `timingSafeEqual` |

JS 讀不到 session cookie 與權杖：cookie 帶 `HttpOnly`，`/api/console` 與其他回應不含 session 值。`npm run check:secrets` 掃 `dist/` 的範圍不變。

### C. 手機外殼 — Summary Only

寬度小於 640 像素用手機外殼，大於等於用電腦版外殼。切換用 `matchMedia`，視窗改大小時跟著換。每一頁底部有「電腦版」連結，按了在這個分頁記下「要電腦版」，回到電腦外殼；記在 `sessionStorage`，不是憑證。樣式寫在靜態 CSS 裡：可以按的東西 `min-height: 44px`，內容 `overflow-wrap: anywhere`，頁面不出現橫向捲軸。

### D. 等你決定清單 — Full Block（碰到新欄位）

新欄位 `Line.waiting_items: WaitingItem[]`，與現有 `Line.waiting: string[]` 並存，數量與順序相同。電腦版不改。

```
WaitingItem = {
  kind: "spec-gate" | "triage-question" | "other"
  text: string            // 同一位置 Line.waiting 的那一句
  gate?: "requirements" | "design" | "tasks"   // 只有 spec-gate 有
}
```

分類規則寫在 `waiting.ts`，跟產生 `Line.waiting` 的同一個地方：

| 來源 | kind |
|---|---|
| `fac-needs-info` | `triage-question` |
| 規格有一道 generated 為 true、approved 為 false | `spec-gate`，帶 `gate` |
| 其他（`fac-needs-decision`、`fac-evidence`、`fac-wont-do`，以及以後新增的） | `other` |

不認得的一律是 `other`：卡片顯示「回電腦做」，沒有按鈕。這是預設安全的一邊。

卡片的每個欄位從哪來（4.4）：

| 欄位 | 從哪來 |
|---|---|
| 關卡或提問的種類 | `WaitingItem.kind`（新），顯示字：`spec-gate` 寫「規格關卡：<gate>」，`triage-question` 寫「分辨站的提問」，`other` 寫 `WaitingItem.text` |
| 等待時間 | `Task.place` 的等待起點加 `Console.now`，與電腦版首頁同一個算法（`src/web/time.ts`） |
| 任務編號與標題 | `Task.number`、`Task.title` |
| 一句要做什麼 | `WaitingItem.text` |
| 連到哪裡 | `spec-gate` → `#/m/spec/<功能名稱>`；`triage-question` → `#/m/answer/<任務編號>`；`other` 不連結 |

「一句要做什麼」直接用 `text`，不另寫一份字串，所以不會與電腦版說得不一樣。

排序：直接用 `PipelineMap.tsx` 的 `sortInBox`，不另寫。清單的來源是電腦版首頁用的同一個 `tasks`，過濾條件也相同（`line.waiting.length > 0`），所以數量一致。

`spec-gate` 要連到「功能名稱」：`SpecFeature.issue` 等於 `Task.number` 的那個 `SpecFeature.name`。找不到時卡片當 `other` 處理，寫「回電腦做」。

空與失敗：沒有任何一筆寫「沒有等你決定的」；`useLoad` 的 `tasks` 那一類讀取失敗，寫失敗與原因（沿用 `loadGaps` 的原文），不畫成空清單。標題用 `overflow-wrap: anywhere` 折行。

### E. 手機規格關卡 — Full Block

不另寫送出邏輯。直接使用 `src/web/specs/ApprovalBar.tsx` 匯出的 `approvableGate`、`gateStates`、`gateRequest`、`isDocStale`、`GATES`，與 `sendAction`。這樣核准與退回走的是 `POST /api/specs/:feature/approve` 與 `return`，server 的檢查（`sha`、`doc_sha`、只作用一道）原樣生效。

| 欄位 | 從哪來 |
|---|---|
| 任務編號與標題 | `SpecFeature.issue` 對到的 `Task.number`、`Task.title` |
| 這一道是哪一道 | `approvableGate(feature)` |
| 三道各自的狀態 | `gateStates(feature)` |
| 文件全文 | `SpecFeature.files["<gate>.md"].content`，純文字，不開 HTML |
| 字數 | 同一份全文的長度 |
| 關聯（預設收起） | `Relations.parent`、`children`、`blocked_by`、`blocks`，從 `useRelations` 來 |

| 情況 | 行為 |
|---|---|
| 全文讀不到 | 寫「讀不到」，不畫核准與退回 |
| 沒有任何一道可核准 | 寫「這一筆現在沒有要核准的」，附回等你決定的連結 |
| 退回原因是空的 | 退回按鈕停用，並提示要填原因；不送出 |
| 送出進行中 | 兩顆按鈕都停用 |
| 失敗 | 顯示 GitHub 回的原文，不顯示成功 |
| 成功 | 顯示成功與回等你決定的連結 |
| 文件在畫面打開後被改過 | 沿用 `isDocStale` 的做法，重新載入那一道並請廠主重讀 |
| 關聯 `status` 不是 `ok` | 照 `Relations.status` 寫沒有憑證或讀不到，不顯示關聯清單 |

全文在按鈕上方，同一頁（不變量 8）。

### F. 手機回答畫面 — Full Block

送出走既有路由：回答 `POST /api/tasks/:number/answer`（`body`、`seen`），改判 `POST /api/tasks/:number/status`（`to`、`seen`）。不新增路由。

| 欄位 | 從哪來 |
|---|---|
| 任務編號與標題 | `Task.number`、`Task.title` |
| 廠主原本寫的話 | `Task.body` |
| 分辨站問的問題與問的時間 | `Task.line.stations` 中分辨站那一站的 `StationView.comments` 最後一則（`Comment.body`、`Comment.at`） |
| `seen` | `Task.status_labels` |
| 改判的選項 | `RETRIAGE_LABELS` 去掉現在的那一個。這份清單在 server（`routes/actions.ts`），前端不重寫，由 `src/shared/` 匯出同一份 |

`Task.body` 是廠主寫的話，要全文放在這一頁。requirements 5.6 說「不顯示任務內文全文」指的是不顯示**分辨站以外的**內文，與 5.1 的「廠主原本寫的話」衝突 —— 見第 11 節。

| 情況 | 行為 |
|---|---|
| 回答是空的 | 不送，提示要填回答 |
| 失敗 | 顯示 GitHub 回的原文，不顯示成功 |
| 任務現在不是 `fac-needs-info` | 畫面顯示「這筆現在不在等回答」，不畫送出按鈕 |
| 讀不到分辨站的問題 | 寫「讀不到提問」，仍可改判 |

## 7. Data Models

只新增 `WaitingItem` 與 `Line.waiting_items`（第 6 節 D）。沒有新的持久化資料：配對碼與 session 只在 server 的記憶體，重啟就沒有。

## 8. System Flows

```mermaid
sequenceDiagram
  participant P as 手機
  participant G as guard
  participant S as 路由
  P->>G: GET /（沒有 cookie）
  G-->>P: 403
  P->>G: GET /pair
  G-->>P: 配對頁
  P->>G: POST /pair 配對碼
  G-->>P: Set-Cookie HttpOnly
  P->>G: GET /（帶 cookie）
  G->>S: 通過
  P->>G: POST approve（帶 cookie）
  G->>S: 通過
  S-->>P: EventResult
```

| 步驟 | 說明 |
|---|---|
| 配對 | 手機輸入筆電畫面上的碼，換 cookie |
| 之後的每個請求 | guard 先查來源位址，再查 Host 與 Origin，再查 cookie，才到既有路由 |
| 動作 | 與電腦版完全同一條路由，server 的檢查不分來源 |

## 9. Testing Strategy

| 要驗 | 怎麼驗 |
|---|---|
| 區網模式關著，行為與現在一致 | 現有 `guard` 測試全部照舊通過，另加：沒開時區網位址的 Host 仍是 403 |
| 來源位址 | 單元測試：私有網段邊界（`172.15.x`、`172.16.x`、`172.31.x`、`172.32.x`）、公網位址、讀不到 |
| Host 與 Origin | 單元測試：三個 Host、不在集合的 Host、POST 沒有 Origin |
| 配對 | 單元測試：對、錯、錯 5 次後換新碼、同一組碼第二次、無 cookie 的請求 403、`/pair` 例外 |
| cookie 屬性 | 單元測試：`HttpOnly`、`SameSite=Strict`；回應內文不含 session 值 |
| 預設只綁 `127.0.0.1` | 單元測試：沒設 `CONSOLE_LAN` 時只有一個綁定位址 |
| `waiting_items` | 單元測試：與 `waiting` 同長同序，三種 kind，不認得的是 `other` |
| 手機畫面 | 元件測試：卡片欄位、`other` 無按鈕、空清單、讀取失敗、長標題 |
| 規格關卡 | 元件測試：全文在按鈕之前、原因空時退回停用、送出中停用、失敗顯示原文、全文讀不到無按鈕 |
| 回答畫面 | 元件測試：空回答不送、失敗顯示原文、改判只列允許的選項 |
| 看得到的畫面 | 驗證站證據：視窗設成手機寬度，操作三個畫面並錄影。預覽沒有權杖，證明不了真的送出，那一塊靠測試加廠主自己用 |
| 真的區網連線 | 驗證站驗不到（預覽不開區網模式）。靠單元測試加廠主用手機試一次 |

## 10. Integration & Migration Notes

1. A 先合併。
2. B、C 可以平行。
3. 初始資料補長標題那一筆，在 D 之前。
4. D → E、F。

區網模式預設關，所以 B 合併後對現有的使用沒有影響。

## 11. Open Questions / Risks

| # | 事 | 我怎麼處理 | 風險 |
|---|---|---|---|
| 1 | requirements 5.1 要顯示「廠主原本寫的話」，5.6 說不顯示「任務內文全文」。兩條說同一個東西 | 這份設計以 5.1 為準：`Task.body` 全文顯示，不顯示歷史與關係。5.6 照字面讀成「不顯示內文以外的任務資料」 | 廠主若指的是 5.6，要退回 requirements 改一句 |
| 2 | 2.6 只列審查、驗證、合併三種「回電腦做」。實際上 `fac-needs-decision` 與 `fac-wont-do` 也在等廠主，而它們不在三件事裡 | 一律當 `other`：顯示「回電腦做」，沒有按鈕 | 廠主若要在手機上做這兩種決定，是第四件事，要另寫進範圍 |
| 3 | 桌面的「等廠主」清單目前沒有審查關卡那一類。2.6 提到的審查卡片，現在不會出現 | 不為它新增項目。以後電腦版有了就會是 `other` | 無 |
| 4 | 區網上沒有 TLS，cookie 與配對碼在區網裡是明文 | 接受：廠主說區網而已。配對碼只用一次，cookie 只在區網有效 | 同一個區網上有人嗅探，可以拿到 cookie。要擋要走 TLS，不在這一筆 |
| 5 | A 塊要改的 `SPEC.md` 是白話規格，改不變量是產品決定 | 廠主回答「2>呈1」接受修改，並用預先核准通過這一份。A 塊的內文照實引用，改寫的句子寫在子任務裡 | 實作站只改那三處，不動其他不變量 |
| 6 | `CONSOLE_LAN` 開著時筆電要有私有網段的位址 | 挑不到就啟動失敗並說原因 | 無 |

## 12. Requirements Traceability

| 驗收條件 | 對到的塊 |
|---|---|
| R1.1 寬度小於 640 用手機排版 | C |
| R1.2 寬度大於等於 640 維持現有 | C |
| R1.3 只提供三件事 | D、E、F（C 的導覽只有一項） |
| R1.4 按鈕不低於 44 像素 | C |
| R1.5 每一頁有回電腦版連結 | C |
| R1.6 不出現橫向捲軸 | C |
| R2.1 與電腦版相同的任務、數量一致 | D |
| R2.2 卡片欄位 | D |
| R2.3 相同的順序 | D |
| R2.4 規格關卡連到決定畫面 | D、E |
| R2.5 提問連到回答畫面 | D、F |
| R2.6 其他種類「回電腦做」且無按鈕 | D |
| R2.7 空清單 | D |
| R2.8 讀取失敗 | D |
| R2.9 長標題折行 | D、C |
| R3.1 全文在按鈕上方 | E |
| R3.2 編號、標題、哪一道、三道狀態 | E |
| R3.3 關聯預設收起 | E |
| R3.4 核准只對這一道 | E |
| R3.5 退回只對這一道、原因落成留言 | E |
| R3.6 原因空不送 | E |
| R3.7 失敗顯示原文 | E |
| R3.8 全文讀不到無按鈕 | E |
| R3.9 送出中停用 | E |
| R3.10 成功顯示與連結 | E |
| R4.1 預設只在 `127.0.0.1` | B |
| R4.2 明確開啟才綁區網位址 | B |
| R4.3 只收私有網段 | B |
| R4.4 Host 與 Origin | B |
| R4.5 無 cookie 回 403，配對頁除外 | B |
| R4.6 配對碼換 HttpOnly cookie 並失效 | B |
| R4.7 錯 5 次換新碼 | B |
| R4.8 JS 讀不到 cookie 與權杖 | B |
| R4.9 啟動畫面顯示「區網模式已開」 | B |
| R5.1 回答畫面的欄位 | F |
| R5.2 回答落成留言並送回分辨 | F |
| R5.3 空回答不送 | F |
| R5.4 改判只改這一筆、撕掉舊的 | F |
| R5.5 失敗顯示原文 | F |
| R5.6 不顯示歷史與關係，提示在電腦版看 | F |

塊對不到驗收條件的：A（它是 R4 的前提，不是驗收條件）。其餘每一塊都至少對到一條。
