# 技術設計 — subtask-of-parent

來源任務：#794。需求見 `requirements.md`（已核准）。畫面照 `docs/design/subtask-of-parent/` 的原稿，這一份不重畫。

## 1. Overview

控制台各處列出任務的地方，現在直接印 `task.title`。這一筆加一個**純函式**，把「這一筆任務是誰的子任務、拿掉英文代號之後的標題」算出來，再用一個 React context 讓每個畫面元件取用。

資料來源都已經在前端：任務清單（`Task[]`）與關係（`RelationsState`，`App.tsx` 的 `AppBody` 手上就有，輪詢也會重讀）。**不新增 API、不新增請求、不改 server。** 只有初始資料（`seed/`）與 `CONTEXT.md` 是資料與文件的改動。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 一個純函式算 `of #N` 與去代號的標題 | 改 server 或 `/api/*` |
| 一個 context，讓九處畫面不必逐層傳 props | 補讀清單外的主任務（見 Requirement 1 第 6 條） |
| 九處畫面照原稿寫法 | 改 GitHub 上的標題、關係、標籤 |
| 初始資料補子任務的各種情況 | 動 `ParentLink`、`Children`、「關聯」區 |

## 3. Boundary Commitments

| # | Boundary | 一句話 |
|---|---|---|
| 1 | 標題與關係的算法 | 純函式與 context，沒有畫面。其他塊都靠它 |
| 2 | 首頁各處 | 產線圖卡片、狀態卡、待決定列表、站的視窗與清單（含 CSS） |
| 3 | 任務頁與決定頁 | 標題行 |
| 4 | 手機版 | 手機首頁、產線頁、已完成頁、回答畫面 |
| 5 | 已完成頁與鈴鐺 | 電腦已完成頁、鈴鐺清單、`GateTip` |
| 6 | 初始資料與名詞 | `seed/issues.json`、`.factory/contract.json` 的容許清單、`CONTEXT.md` |

塊 1 排第一，塊 2 到 5 都 `blocked-by` 它。塊 6 的初始資料排在**第一個要錄畫面的塊之前**（5.3 第三關）：塊 2 到 5 `blocked-by` 塊 6 的初始資料部分。所以順序是 1、6、再 2 到 5。

## 4. Architecture

```mermaid
flowchart LR
  A[AppBody] --> P[SubtaskProvider]
  P --> V[各畫面元件]
  V --> H[useSubtask]
  H --> F[subtaskView 純函式]
  L[任務清單] --> A
  R[關係 RelationsState] --> A
```

| 方塊 | 說明 |
|---|---|
| AppBody | 已有。手上已經有 `tasks` 與 `relations`（`useRelationsFollowPoll`） |
| SubtaskProvider | 新。把「清單」與「關係」放進 context |
| 各畫面元件 | 已有。改成向 `useSubtask` 拿顯示用的標題與 `of` |
| useSubtask | 新。包 `subtaskView` |
| subtaskView | 新。純函式，不碰 React，好測 |

放 context 而不是逐層傳 props：用到的地方有十幾處，其中鈴鐺（`Bell`、`GateTip`）與手機首頁離 `AppBody` 很遠，逐層傳會改動很多不相干的簽名。context 的值就是 `AppBody` 本來就有的兩個東西，不新增資料。

## 5. File Structure Plan

| 檔案 | 動作 | 塊 |
|---|---|---|
| `src/shared/subtask.ts` | 新增：`subtaskView` | 1 |
| `src/shared/subtask.test.ts` | 新增 | 1 |
| `src/web/relations/SubtaskContext.tsx` | 新增：`SubtaskProvider`、`useSubtask` | 1 |
| `src/web/App.tsx` | 改：`AppBody` 回傳外面包 `SubtaskProvider` | 1 |
| `src/web/map/MapCard.tsx` | 改 | 2 |
| `src/web/standing/StatusCard.tsx`、`src/web/standing/WaitingList.tsx` | 改 | 2 |
| `src/web/map/StationDrawer.tsx`、`src/web/map/StationList.tsx` | 改 | 2 |
| `src/web/line/LineView.tsx`、`src/web/Waiting.tsx` | 改（若它們畫任務標題，見第 11 節） | 2 |
| `src/web/styles.css` | 改：`.of-parent`、卡片編號去灰底與留白、放不下時藏起 | 2 |
| `src/web/detail/DetailPage.tsx`、`src/web/decide/Header.tsx` | 改：標題行 | 3 |
| `src/web/mobile/MobileHome.tsx`、`MobileAnswer.tsx`、`MobileLine.tsx`、`MobileDone.tsx`、`mobile.css` | 改 | 4 |
| `src/web/history/History.tsx`、`ThreadTable.tsx`、`Context.tsx` | 改（只改顯示） | 5 |
| `src/web/notify/Bell.tsx`、`GateTip.tsx` | 改 | 5 |
| `seed/issues.json` | 改：補子任務各情況 | 6 |
| `.factory/contract.json` | 改：`allowance` 加 `.of-parent`；`preview.scenarios` 不動 | 6 |
| `CONTEXT.md` | 改：「這個產品」那一節加詞條 | 6 |
| 各 `*.test.tsx` | 改：既有測試若比對整行文字，跟著改 | 2 到 5 |

任務內文要寫明「改 `contract.json` 的 `allowance`」，實作站只在任務寫明時改那一份。

## 6. Components & Interfaces

### 6.1 `subtaskView`　**Full Block**

```
subtaskView(
  task: { number: number; title: string },
  tasks: readonly { number: number; title: string }[],
  relations: RelationsState,
): SubtaskView

SubtaskView =
  | { of: null; shown: string; full: string }
  | { of: { number: number; title: string | null }; shown: string; full: string }
```

| 規則 | 對到 |
|---|---|
| 關係 `loading`／`failed`／最上層 `no-credential`，或這一筆 `status !== "ok"`：`of` 是 `null`，`shown` 與 `full` 都是原標題 | Req 1.3、1.4 |
| `relationOf(...).parent` 是 `null`：同上 | Req 1.3 |
| `parent` 不在 `tasks` 裡：同上（當作不是子任務） | Req 1.6 |
| `parent` 在 `tasks` 裡：`of = { number, title: 主任務標題 }`；主任務標題是空字串就 `title: null` | Req 1.1、2.9、3.7 |
| 標題開頭符合 `/^[A-Za-z][\w-]*\s+第\s*\d+\s*塊\s*[：:]\s*/`：`shown` 是去掉那一段的標題 | Req 1.2 |
| 不符合：`shown` 是原標題（仍有 `of`） | Req 1.5 |
| 去掉之後是空字串（含只有空白）：`shown` 是原標題 | Req 1.8 |
| 只動開頭那一段，其餘一字不改；`full` 永遠是原標題 | Req 1.7、6.8 |

「英文代號」寫成以英文字母開頭、可含數字、底線、連字號的一段，因為規格站開子任務的格式是 `<feature> 第 <K> 塊：<Boundary 名稱>`，而 feature 名是 kebab-case（如 `subtask-of-parent`）。冒號全形半形都收。`第 N 塊` 的 N 只收阿拉伯數字，規格站寫的就是這樣。

回傳的字串**一律當純文字節點放**，不進 `dangerouslySetInnerHTML`（Req 1.9）。

### 6.2 `SubtaskProvider` 與 `useSubtask`　**Summary Only**

`SubtaskProvider` 收 `tasks` 與 `relations`，放進 context。`useSubtask(task)` 取 context 後呼叫 `subtaskView`。沒有 provider 的時候（單元測試、其他入口）取到預設值：空清單、`loading`，等於「原標題、不寫 of」，不丟錯。

`useSubtask` 另有一個只收編號與標題的形式，給鈴鐺用：通知項目只有 `number` 與 `title`，沒有整個 `Task`。

### 6.3 `OfParent` 元件　**Full Block**

一個小元件，畫 `of #N`，三處共用，只差兩個 prop。

| prop | 意思 |
|---|---|
| `of` | `SubtaskView["of"]` 非 null 的那一支 |
| `link` | `true` 時是 `<a href="#/task/N">` 並帶主任務標題；`false` 時是不能點的 `<span>` |
| `showTitle` | `true`（任務頁、決定頁）時 `of #M 主任務標題`，標題部分截斷；`false` 時只寫 `of #M` |

`className="of-parent"`：11px、灰色、細字、沒有底色（Req 2.2）。不能點的版本用在產線圖卡片、狀態卡、待決定列表，因為整張已是連結（Req 2.8）。

**畫面上每一個欄位從哪裡來**（4.4）：

| 畫在哪 | 欄位 | 來源 |
|---|---|---|
| 所有處 | 主任務編號 | `Relations.parent`，經 `relationOf`（既有） |
| 任務頁、決定頁 | 主任務標題 | `Task.title`，在 `tasks` 清單裡找 `parent`（既有） |
| 所有處的提示 | 原標題 | `Task.title`（既有） |
| 鈴鐺、`GateTip` | 通知的 `number`、`title` | `useGateWatch` 已提供（既有）；`of` 由 context 以 `number` 查 |
| 手機首頁、回答畫面 | 關係 | 同一個 context。**`AppBody` 本來就讀了關係**（`load.relations`），手機首頁沒有往下傳而已，不用另外請求 |

### 6.4 各畫面　**Summary Only**（逐處對照見第 12 節）

| 塊 | 寫法 |
|---|---|
| 2 首頁各處 | 編號那一行：`#107` 後面接 `<OfParent link={false}>`；標題單獨一行，用 `shown`；整張卡的 `aria-label` 與 Tooltip 用 `full`，並多寫「是 #M 主任務名稱的子任務」 |
| 2 產線圖卡片 | 編號去灰底與左右留白、`of` 字距縮；放不下藏起整個 `of #N`，見 6.5 |
| 3 任務頁、決定頁 | `Heading` 的 `title` 已是 `ReactNode`：`#110 圖例` 後面接 `<OfParent link showTitle>`；`title` 屬性（停上去）放 `full`。標題行不換行、主任務標題截斷 |
| 4 手機版 | 編號後接 `<OfParent link={false}>`，字會在窄螢幕換行，不撐開版面 |
| 5 已完成頁、鈴鐺 | 編號後緊接 `<OfParent link={false}>`，同一行 |

### 6.5 產線圖卡片放不下　**Full Block**

這是唯一有「放不下」規則的地方（Req 2.5 到 2.7），而且是版面行為，不是資料行為。

| 決定 | 做法 | 依據 |
|---|---|---|
| 放不下就整個藏起，不截斷、不折行 | `.mc-head` 是單行 flex；`.of-parent` 在卡片裡設 `flex: 0 1 auto; min-width: 0; overflow: hidden`，並用容器查詢（`container-type: inline-size` 設在 `.map-card`）在 `.mc-head` 剩餘寬度不足時 `display: none` | Req 2.5、原稿 `README.md` |
| 不擠掉編號與等待時間 | 編號與 `.mc-age` 設 `flex: none` | Req 2.5 |
| 藏起來還是看得到 | Tooltip 與 `aria-label` 不論有沒有藏都帶主任務編號與全名 | Req 2.6 |
| 1440px 放得下審查關卡等 `2天` | `.mc-no` 去掉背景與左右 padding；`of` 的 `letter-spacing` 縮 | Req 2.7 |

容器查詢的門檻寫死一個值，由實作站用 1440px 與 1024px 兩個寬度對著原稿調。這是版面細節，不是需求，所以不寫進 requirements。

## 7. Data Models

沒有新的持久資料。`SubtaskView`（6.1）是前端算出來、不存的值。

`seed/issues.json` 的子任務已經是 `relations: { parent: N }` 的形狀（`SeedIssue.relations`，見 `src/server/source/seed.ts`）；這一筆只加資料列，不改形狀。

## 8. System Flows

```mermaid
sequenceDiagram
  participant B as 瀏覽器
  participant S as server
  B->>S: 任務（既有）
  S-->>B: 任務清單
  Note over B: 先畫，全部原標題
  B->>S: 關係（既有，分批）
  S-->>B: 關係
  Note over B: 換成 of 與去代號的標題
```

這一筆沒有新的流程：關係晚到不擋進入（Req 6.9），晚到之後同一個 context 值換了，各處重畫。

**多久被叫一次 × 一次多貴**（4.6）：

| | 多久一次 | 一次做多少事 |
|---|---|---|
| 新增的請求 | 0 | 0。沿用既有的 `/api/relations`，它本來就在每次輪詢成功後重讀一次 |
| `subtaskView` | 每次重畫每張卡一次；畫面開著時每秒一次（`useClock` 帶動「等了多久」重畫） | 一個 regex 比對、一次 `tasks.find`。清單是幾十到一兩百筆，約一百張卡就是約一萬次比較，每秒 |

每秒一次的重畫是既有的。為免每次重畫都掃清單，`SubtaskProvider` 用 `useMemo` 建一個 `Map<number, string>`（編號對標題），`subtaskView` 查 Map 而不是 `find`。Map 只在 `tasks` 或 `relations` 換了才重建。**所以每秒的成本是每張卡一次 regex，沒有掃清單。**

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| 單元（`subtask.test.ts`） | 6.1 那張表每一列一個案例，加：英文代號含連字號與數字、全形與半形冒號、`第 12 塊`、只有代號沒有後文、標題含 `<script>` 字樣原樣回傳、空標題 |
| 元件 | 九處各一個：子任務寫 `of #M`、非子任務不寫、關係 loading 不寫；提示與 `aria-label` 含原標題（Req 6.8） |
| 已完成頁 | 搜尋用原標題比對：搜「第 3 塊」仍命中（Req 5.6）；分組不變（Req 5.5） |
| 請求預算 | `home-request-budget.test.tsx` 照舊通過，並加一個斷言：多渲染一輪子任務卡片，`/api/relations` 請求數不變、不多任何新路由（Req 6.2、6.3） |
| 渲染成本 | 一個測試：200 張子任務卡片重畫 10 次，`tasks.find` 的呼叫次數為 0（用 spy 包 `Array.prototype.find` 於清單，或直接測 Map 只建一次）。上限寫死，超過就紅（4.6） |
| 版面 | `mapLayoutStyles.test.ts` 已有 CSS 規則字串檢查的做法，照它加：`.mc-no` 沒有 `background`、`.of-parent` 有 `font-size: 11px` |
| 既有 | `npm test`、`build`、`check:secrets`、`seed:verify` 全過（Req 6.6） |

瀏覽器看得到的部分（放不下藏起來、1440 與 1024 兩個寬度）寫成**驗證站證據**，不是實作站的完成狀態，因為實作站沒有真瀏覽器（5.3 第二關）。

## 10. Integration & Migration Notes

沒有資料遷移、沒有新路由、沒有環境變數。順序見第 3 節：塊 1、塊 6 的初始資料、再塊 2 到 5。每一塊合併之後 CI 仍是綠的：塊 1 只加沒人用的函式與 provider，塊 6 只加資料，塊 2 到 5 各自改自己的畫面。

#741（「在等 #N」加狀態）也動產線圖卡片。實作塊 2 之前先看它合併了沒；合併了，兩邊在卡片上要放得下，由驗證站的 1440px 證據看。

## 11. Open Questions / Risks

| # | 什麼 | 怎麼辦 |
|---|---|---|
| 1 | `LineView.tsx`、`Waiting.tsx` 也印 `task.title`，需求列的「產線圖卡片、狀態卡、待決定列表、站的視窗」是否包含它們 | 它們是這四處的內部元件還是別的畫面，實作站先確認。若是別的畫面，且 Requirement 2 沒列，就**不動**，在 PR 內文「給其他任務」那一節寫出。不擴範圍 |
| 2 | 容器查詢（`container-type`）會讓 `.map-card` 變成容器，可能影響它的 intrinsic 寬度 | 實作站用 1440、1024 兩個寬度看卡片寬度有沒有變；有就改用 `ResizeObserver` 或固定斷點，由驗證站證據判斷 |
| 3 | 驗證站逐像素比對時，關係到達前後標題會變（原標題與去代號的標題） | 容許清單加 `.of-parent`。標題文字本身不列容許，驗證站要等關係讀完再截圖；`preview.scenarios` 已有「整份關係沒有憑證」等情況可以另錄 |
| 4 | `ThreadTable` 的 `<Mark>` 把搜尋字在顯示的標題裡標亮，標題被去掉開頭後，搜尋命中被去掉的那一段時列會留著、但沒有任何字被標亮 | 接受。Req 5.6 要的是不漏列；標亮只是輔助 |
| 5 | `Relations.parent` 只認清單裡的主任務（Req 1.6） | 已核准的取捨。已關而不在清單的主任務，子任務沒有 `of` |

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| Req 1.1 到 1.9 | 6.1 `subtaskView`（1.9 另靠 6.4：一律文字節點） |
| Req 2.1、2.3 | 6.4 塊 2 |
| Req 2.2 | 6.3 `OfParent` 的 `.of-parent` 樣式 |
| Req 2.4、2.6、2.9 | 6.3（提示內容）、6.4 |
| Req 2.5、2.7 | 6.5 |
| Req 2.8 | 6.3 `link={false}` |
| Req 3.1 到 3.7 | 6.3 `OfParent` 的 `link` 與 `showTitle`、6.4 塊 3 |
| Req 4.1 到 4.5 | 6.2（context 讓手機首頁拿得到關係）、6.4 塊 4 |
| Req 5.1 到 5.4 | 6.2（`useSubtask` 的編號與標題形式）、6.4 塊 5 |
| Req 5.5、5.6 | 6.4 塊 5：只改顯示，過濾與搜尋仍讀 `task.title` |
| Req 6.1 到 6.4 | 第 1 節與第 8 節：不新增路由與請求，只讀前端已有的資料 |
| Req 6.5、6.6 | 第 9 節 |
| Req 6.7 | 6.3：`of` 有字，不只靠顏色 |
| Req 6.8 | 6.1 `full`、6.4 |
| Req 6.9 | 第 8 節 |
| Req 7.1 到 7.5、7.7 | 塊 6 的 `seed/issues.json` |
| Req 7.6 | 塊 6：沿用既有 `preview.scenarios`，不新增 |
| Req 7.8 | 塊 6：`contract.json` 的 `allowance` |
| Req 8.1、8.3 | 塊 6 的 `CONTEXT.md`（只改「這個產品」那一節） |
| Req 8.2 | 6.4：畫面上的說明文字與詞條一致 |

塊對不到驗收條件：無。驗收條件對不到塊：無。
