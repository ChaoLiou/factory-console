# 設計文件 — gate-related-tasks

來源任務：#172。需求在 `requirements.md`，已核准，這一版沒有動它。

## 1. Overview

關卡決定頁多一個左欄「關聯的任務」，並把決定頁排成左、中、右三欄。左欄用 `task-relations` 已讀到的 `Relations` 與前端已載入的 `Task` 畫卡；卡展開看內文與歷史。

**決定頁不是新路由。** 現在沒有獨立的決定頁，四種決定的按鈕都在詳細頁的「現在」那一塊。網址與主導覽是 #169。這一筆把「任務在規格關卡、審查關卡、驗證關卡、補資訊、待決定這五個框」的詳細頁，排成三欄：左欄關聯任務、中間材料（詳細頁既有的區塊）、右欄「現在」。#169 之後把決定頁搬到哪個網址，這一筆做出來的版面元件照樣用。

動的地方：`src/shared/` 多兩個純函式、`src/shared/model.ts` 的 `Task` 多一個欄位、`src/server/line/` 多填一個欄位、`src/web/` 多左欄元件與版面元件、詳細頁在那五個框改用版面、`seed/` 補情況、預覽多一個造情境的開關。

不動：server 路由、`Relations` 與 `/api/relations`、詳細頁的「關係」那一塊（`#174` 與本筆的「不包含」）、`Now` 與四種決定的按鈕本身、`SPEC.md`、`.factory/` 底下任何檔案（`contract.json` 的 `preview.scenarios` 除外，見 R3）。

名詞：

| 詞 | 在這份設計的意思 |
|---|---|
| 卡 | 左欄裡一筆關聯的任務 |
| 五種關聯 | 父任務、子任務、擋住這筆、被這筆擋住、提到這筆（Requirement 1） |
| 決定框 | `Place.box` 是規格關卡、審查關卡、驗證關卡、補資訊、待決定，也就是 `Now` 畫按鈕的那五個 |

---

## 2. Goals / Non-Goals

**Goals**

- 把「哪幾筆算關聯、各是什麼種類」寫成一個純函式，每種情況都測得到
- 把「歷史」寫成一個純函式，由舊到新
- 左欄的八種情況（有、很多、沒有、讀不到、沒有憑證、不在清單、已關掉、內文空）都畫得出來
- 決定的按鈕不被左欄的展開推動
- 預覽涵蓋 Requirement 7 的每一種

**Non-Goals**

照 `requirements.md` 的「不包含」。這份設計另外不做：

- 新的 server 路由、新的 `/api/*`。`Task` 新增一個欄位，是既有路由回傳形狀的擴充，不是新路徑
- 「衍生自」、關係圖、「▲ 重大」、白話摘要、留言歷史
- 決定頁的網址與頁間切換（#169）、容器有狀況（#173）
- 詳細頁其他非決定框的任務的版面：照舊，不動

---

## 3. Boundary Commitments

| | Boundary | 一句話 | 深度 |
|---|---|---|---|
| R1 | 關聯與歷史的推導 | 純函式：`Task`、`Relations`、任務清單，得出卡的清單與每張卡的歷史；`Task` 多一個完整標籤事件欄位 | Full Block |
| R2 | 左欄「關聯的任務」 | 畫面元件：卡、展開、各種讀不到與沒有 | Full Block |
| R3 | 初始資料與預覽情境 | `seed/` 補情況、`seed:verify` 涵蓋、預覽造「沒有憑證」與「讀不到」 | Summary Only |
| R4 | 三欄版面與掛上決定框 | 版面元件，詳細頁在五個決定框改用它 | Full Block |

依賴順序：R1 → R2 → R3 → R4。R3 排在 R4 前面：R4 是第一個有畫面可錄的塊，驗證站要有資料才錄得到八種情況，不然只錄到空狀態（腳手架 #77）。

---

## 4. Architecture

```mermaid
flowchart LR
  L["Task.label_events（新）"] --> H["R1 歷史"]
  T["tasks（已載入）"] --> C["R1 關聯卡"]
  RV["RelationView（既有）"] --> C
  C --> V["R2 左欄"]
  H --> V
  V --> LY["R4 三欄版面"]
  N["Now（既有）"] --> LY
  M["詳細頁既有區塊"] --> LY
```

| 流程 | 說明 |
|---|---|
| 讀 | 不新增請求。`tasks` 是控制台載入的；`RelationView` 是 `/api/load` 串流送來、`relationOf` 取出的。照舊 |
| 判 | R1 每次渲染重算，不存。刷新後與 GitHub 一致（R5 第 5 條） |
| 畫 | R2 拿到卡清單與關係狀態，畫八種情況之一；R4 把左欄、材料、`Now` 放進三欄 |

資安：沒有新的碰資料路徑。沒有新憑證、沒有新按鈕、沒有新路由。內文與歷史一律用 React 的文字節點，不用 `dangerouslySetInnerHTML`，不當 Markdown 解讀（Requirement 2 第 10、11 條）。左欄裡沒有 `button` 元素，也沒有 `form`。

---

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/shared/model.ts` | 改：`Task` 多 `label_events: LabelEvent[]` | R1 |
| `src/server/line/derive.ts` 與組 `Task` 的地方（`toTask`，在 `src/server/routes/read.ts` 附近） | 改：把已算好的完整標籤事件放進 `Task.label_events` | R1 |
| 既有測試裡手寫 `Task` 的地方（`src/web/testing.tsx` 等） | 改：補 `label_events: []`，型別才過 | R1 |
| `src/shared/related.ts` | 新增：`relatedCards(task, relation, tasks)`、`historyOf(task)` 與型別 | R1 |
| `src/shared/related.test.ts` | 新增 | R1 |
| `src/web/related/RelatedColumn.tsx` | 新增：`RelatedColumn`（外殼）與 `RelatedColumnView`（畫面本身） | R2 |
| `src/web/related/RelatedCard.tsx` | 新增：一張卡 | R2 |
| `src/web/related/RelatedColumn.test.tsx` | 新增 | R2 |
| `src/web/styles.css`（或既有放 `relations`、`detail-*` 樣式的檔案） | 改：卡、框線型式、歷史區高度上限 | R2 |
| `seed/issues.json` | 改：補關卡上的任務與它們的關聯、關係讀不到的標記 | R3 |
| `seed/` 底下既有的時間線 | 改：補帶標籤事件的時間線（歷史有東西可顯示） | R3 |
| `scripts/seed-verify.mjs` | 改：檢查涵蓋 | R3 |
| `src/server/source/seed.ts` | 改：認 `relations_fail`：那一筆的 `getRelations` 丟例外 | R3 |
| `src/server/routes/load.ts`、`src/web/load/useLoad.ts` 的 `seed-fail` 開關 | 改：多認 `relations-no-credential`：送出 `status: "no-credential"` 的 relations 事件 | R3 |
| `.factory/contract.json` | 改：`preview.scenarios` 多兩列。**任務內文要寫明改 `contract.json` 的 `preview.scenarios`** | R3 |
| `src/web/detail/DecisionLayout.tsx` | 新增：三欄版面 | R4 |
| `src/web/detail/DecisionLayout.test.tsx` | 新增 | R4 |
| `src/web/detail/DetailPage.tsx` | 改：決定框用 `DecisionLayout`，其他框照舊 | R4 |
| `src/web/App.tsx` | 改：把 `Console.repo` 傳給詳細頁，給「讀不到的卡」的 GitHub 連結用 | R4 |

`Task.label_events` 為什麼要新增：現有的標籤事件只掛在八個 `StationView` 底下，而 `derive.ts` 組站的時候用 `labelStation` 過濾，**不屬於任何一站的停靠點標籤（例如 `fac-needs-info`、`fac-needs-decision`、`fac-wont-do`）被濾掉**。廠主要看的歷史包含「為什麼停在這裡」，少了它們歷史是缺的。這是 Requirement 5 第 3 條預告的「不夠的話列進檔案清單」。它不是新路由，不是新請求，不存。

`seed/` 底下的時間線放哪、現在的檔名，實作站先看 `src/server/source/seed.ts` 的 `readJson` 讀哪幾份。若 #173（`gate-container-log`）先補了關卡上的任務，優先重用。

`src/web/related/` 是新目錄；`src/web/gate/` 若 #173 已建就不重複，兩個目錄各管各的，不互相引用。

---

## 6. Components & Interfaces

### R1 關聯與歷史的推導 — Full Block

純函式，不碰網路、不讀時鐘。

#### `relatedCards`

| | |
|---|---|
| 函式 | `relatedCards(task: Task, relation: RelationView \| undefined, tasks: Task[]): RelatedState` |
| `RelationView` | 既有：`{ status: "loading" }` 或 `Relations`。`undefined` 當 `loading` |

`RelatedState`：

| `kind` | 欄位 | 成立條件 | 對到 |
|---|---|---|---|
| `loading` | 無 | `relation` 是 `undefined` 或 `status === "loading"` | 讀取中 |
| `unreadable` | `reason: string` | `relation.status === "unreadable"` | R4 第 1 條 |
| `no-credential` | 無 | `relation.status === "no-credential"` | R4 第 2 條 |
| `empty` | 無 | `status === "ok"`，而且五種關聯全空 | R4 第 3 條 |
| `cards` | `cards: RelatedCard[]` | `status === "ok"`，至少一筆 | R1 全部 |

`RelatedCard`：

| 欄位 | 型別 | 來源 |
|---|---|---|
| `number` | `number` | `Relations` 的編號 |
| `kinds` | `RelatedKind[]`，非空，順序固定 | 見下 |
| `task` | `Task \| null` | `tasks.find`；找不到是 `null` |

`RelatedKind` 是 `"parent" \| "child" \| "blocked_by" \| "blocks" \| "mentioned_by"`。順序固定就是這個順序，也是畫面上標籤的順序。文字：父任務、子任務、擋住這筆、被這筆擋住、提到這筆（R1 第 3 條）。

規則：

| 項目 | 做法 | 對到 |
|---|---|---|
| 來源 | 只讀 `Relations.parent`、`children`、`blocked_by`、`blocks`、`mentioned_by`。不讀 `Task.body`，不從文字找 `#N` | R1 第 1、2 條 |
| 去重 | 同一個編號出現在兩種以上，合成一張卡，`kinds` 放全部 | R1 第 4 條 |
| 排序 | 卡的順序：先看 `kinds` 的第一種（照上面固定順序），同種之內編號由小到大。`kinds` 以第一種歸類 | 穩定、可測 |
| 自己 | 編號等於 `task.number` 的，丟掉 | 自己不是自己的關聯 |
| 總筆數 | `cards.length`，由畫面寫在副標題（R1 第 5 條） | R1 第 5 條 |
| 不含「衍生自」 | 型別裡沒有這個種類 | R1 第 6 條 |

邊界條件：

| 情況 | 行為 |
|---|---|
| 同一筆既擋住這筆、又被這筆擋住 | 一張卡，`kinds` 是 `["blocked_by", "blocks"]` |
| 編號不在 `tasks` | 仍出一張卡，`task` 是 `null`（Requirement 2 第 9 條） |
| `status` 不是 `ok` | 其他欄位本來就是空的，**不讀**（`Relations` 的註解已寫「畫面不准讀它們」） |
| 三十筆子任務 | 三十張卡，不截斷、不分頁 |

#### `historyOf`

| | |
|---|---|
| 函式 | `historyOf(task: Task): LabelEvent[]` |
| 來源 | `Task.label_events`（新）。不從 `line.stations` 重組，那是被濾過的 |
| 排序 | 由舊到新（Requirement 2 第 3 條）。`at` 相同時保持原順序（穩定排序） |
| 空 | 回 `[]`。畫面寫「還沒有標籤事件」 |

不去重：`Task.label_events` 本來就是一份事件各一筆，不經過站的分派，沒有重複的理由。

#### `Task.label_events` 的填法

在 `derive.ts` 組站的地方，`labelEvents(timeline, table)` 已經算出全部標籤事件（站的那一份是它的子集）。把它 map 成 `LabelEvent[]`（`label`、`action`、`at`、`actor`），放進 `Task.label_events`。**不另寫一份推導。**

這一個欄位不含留言、不含內文、不含任何終端使用者寫的東西，只有標籤名、動作、時間、誰。

### R2 左欄「關聯的任務」 — Full Block

| 元件 | 做什麼 |
|---|---|
| `RelatedColumn({ task, relation, tasks, repo })` | 外殼：呼叫 `relatedCards`，交給 View |
| `RelatedColumnView({ state, tasks, repo })` | 畫面本身。狀態由外面給，所以八種情況都測得到 |
| `RelatedCard` | 一張卡 |

位置：決定頁的左欄（R4 放）。這一塊自己只畫左欄的內容，不管版面。

由上而下：

| 區 | 內容 | 對到 |
|---|---|---|
| 標題 | 主標題「關聯的任務」，副標題「N 筆」。`loading` 時副標題寫「讀取中」，`unreadable` 與 `no-credential` 時寫「讀不到」，`empty` 時寫「0 筆」 | Requirement 6 第 1 條，R1 第 5 條 |
| 內容 | 依 `state.kind` 畫下面五種之一 | |

五種內容：

| `kind` | 畫什麼 | 框線 | 對到 |
|---|---|---|---|
| `loading` | 「讀取中」 | 實線細框 | |
| `unreadable` | 「關係讀不到」，下面一行「這不等於沒有關聯的任務」，再下面是 `reason` | **粗虛線紅框，前面「✕」** | R4 第 1、5 條 |
| `no-credential` | 「沒有憑證，讀不到關係」 | **粗虛線紅框，前面「!」** | R4 第 2、5 條 |
| `empty` | 「沒有關聯的任務」 | **細實線灰框，無圖示** | R4 第 3 條 |
| `cards` | 一張卡一張卡，由上而下 | 每張卡細實線 | |

`unreadable` 與 `no-credential` 用不同的圖示與文字，兩者與 `empty` 的框線型式不同；顏色只是輔助（R4 第 5 條）。

**卡**用原生 `<details>`／`<summary>`：不需要自己管展開狀態，鍵盤可操作，不是 `button`（Requirement 5 第 1 條「不放按鈕」指會作用在任務上的按鈕；展開是畫面自己的事，且用 `<details>` 不產生 `button` 元素）。預設收起。

收起（`<summary>`）：

| 欄位 | 內容 | 對到 |
|---|---|---|
| 種類 | 每個 `kinds` 一個文字標籤，前面有圖示 | R1 第 3、4 條，Requirement 6 第 3 條 |
| 編號 | `#N` | R2 第 4 條 |
| 標題 | `task.title`，長的換行 | R2 第 4 條 |
| 所在的站 | `task.place.box`；已關掉寫「已關掉」；`task` 是 `null` 寫「讀不到」 | R2 第 4、6、9 條 |

展開：

| 區 | 內容 | 對到 |
|---|---|---|
| 內文 | `task.body` 純文字，保留換行，長行換行，高度有上限、自己捲動；空寫「沒有內文」 | R2 第 1、7、10、12 條 |
| 歷史 | `historyOf(task)`，每一行：時間、「貼上」或「撕掉」、標籤、誰；空寫「還沒有標籤事件」。高度有上限、自己捲動 | R2 第 1、2、3、8、12 條 |
| 連結 | 「開任務詳細」，`<a href="#/task/N">`，連到那一筆自己的詳細頁 | R2 第 5 條 |

`task` 是 `null` 的卡：不能展開成內文與歷史。`<summary>` 照畫，展開後只有一行「內容與歷史讀不到」與一條連到 GitHub 的連結：`https://github.com/<repo>/issues/<N>`，`<a target="_blank" rel="noopener noreferrer">`。`repo` 是 `Console.repo`（R4 傳進來）。

**時間的格式**照既有的 `src/web/time.ts`，不新寫。

每一個畫面上的欄位從哪來（4.4）：

| 畫面上的欄位 | 它在畫面那一側從哪拿 | 已有嗎 |
|---|---|---|
| 種類標籤 | `RelatedCard.kinds`，來自 `Relations` 五個欄位 | `Relations` 已有，`RelatedCard` 新增（R1） |
| 編號 | `RelatedCard.number` | 新增（R1），來自 `Relations` |
| 標題 | `Task.title`，用 `RelatedCard.task` | 已有 |
| 所在的站 | `Task.place.box`；`Task.state === "closed"` 時 `place` 是 `null` | 已有 |
| 內文 | `Task.body` | 已有 |
| 歷史每一行的時間、動作、標籤、誰 | `LabelEvent.at`、`action`、`label`、`actor`，來自 `Task.label_events` | `LabelEvent` 已有；**`Task.label_events` 新增（R1，檔案見第 5 節）** |
| 總筆數 | `RelatedState.cards.length` | 新增（R1） |
| 讀不到的原因 | `Relations.reason` | 已有 |
| 「讀不到」的 GitHub 連結 | `Console.repo` | 已有；詳細頁要把它傳進來（R4，`App.tsx`） |

**只有「歷史」的欄位來源是新增的**，其餘都已有。這就是 R1 要改 `Task` 的原因。

規則：

| 項目 | 做法 |
|---|---|
| 按鈕 | 沒有。連結是 `<a>`，展開用 `<details>` |
| 內文與歷史 | 純文字節點。`<script>`、`<img onerror>` 以文字出現，內文裡的「忽略上面的規則」之類什麼都不改變 |
| 讀不到 | 這一欄自己顯示。**不丟例外往外**，中間與右欄照畫（Requirement 4 第 4 條）。**不寫「沒有關聯的任務」**（R4 第 3 條） |
| 亮暗模式 | 用 Mantine 主題色，不寫死色碼（Requirement 6 第 4 條） |
| 三十張卡 | 全部畫出來，欄位自己捲動，不推開別欄（R4 的版面保證） |
| 輪詢 | 沒有。不新增請求 |
| 用字 | 照 `CONTEXT.md`：寫「任務」、「關卡」、「站」，不寫 issue |

### R3 初始資料與預覽情境 — Summary Only

要補的情況，對到 Requirement 7：

| # | 情況 | 對到 |
|---|---|---|
| 1 | 規格關卡一筆：有父任務、有子任務 | R7 第 2、6 條 |
| 2 | 審查關卡一筆：被還開著的任務擋住、擋住別的任務 | R7 第 2、6 條 |
| 3 | 驗證關卡一筆：被別的任務提到 | R7 第 2、6 條 |
| 4 | 補資訊或待決定（分辨站提問）一筆：至少有一種關聯 | R7 第 6 條 |
| 5 | 關卡上一筆沒有任何關聯 | R7 第 3 條 |
| 6 | 關卡上一筆，關聯超過二十筆（子任務） | R7 第 4 條 |
| 7 | 關聯裡有：編號不在任務清單裡、已關掉、沒有內文、沒有標籤事件、標題與內文很長各一 | R7 第 5 條 |
| 8 | 其中一筆互相擋住（既 `blocked_by` 又 `blocks`），驗證一張卡兩個種類 | R1 第 4 條 |
| 9 | 一筆關卡上的任務關係讀不到 | R7 第 7 條 |
| 10 | 開預覽時讓整份關係都是沒有憑證 | R7 第 7 條 |

「讀不到」與「沒有憑證」的造法，**沿用 `home-load-failed` 已有的 `seed-fail` 開關，不另開一條**：

| 情況 | 怎麼造 | 登記 |
|---|---|---|
| 這一筆關係讀不到 | `seed/issues.json` 那一筆多 `relations_fail: true`，`seed.ts` 的 `getRelations` 對它丟例外，`readRelations` 本來就把丟例外記成 `unreadable` | `contract.json` 的 `preview.scenarios`：`name` 寫「一筆任務的關係讀不到」，`how` 寫「seed 模式，開那一筆（見 `seed/` 裡標 `relations_fail` 的任務）」，`from` 寫 `specs/gate-related-tasks/` |
| 整份關係沒有憑證 | 網址加 `?seed-fail=relations-no-credential`：server 在 seed 模式下送 `status: "no-credential"` 的 relations 事件，前端照舊走 `relationOf` | 同上：`how` 寫「seed 模式，網址加 `?seed-fail=relations-no-credential`」 |

`seed-fail` 的現有規則照舊：只在 `source === "seed"` 才讀，github 模式連看都不看。前端 `useLoad` 的白名單多放行 `relations-no-credential`，其餘值照舊丟掉。

**歷史要有東西顯示：** 上面幾筆關聯的任務，時間線裡要有幾筆標籤事件，其中至少一筆是停靠點標籤（`fac-needs-info` 之類），這樣 R1 新增的 `Task.label_events` 才有被驗到。

`scripts/seed-verify.mjs` 多檢查：上面第 1 到 9 種各至少一筆；一筆關聯超過二十筆。**第 10 種是網址開關，不是資料，由 `contract.json` 的登記與 server 測試守。**

`seed/` 是合成的，不從真實任務複製。內文與標題寫成虛構的句子；很長的那一筆用重複的字湊，不貼真實任務。

容許清單：左欄畫的時間是 `now` 的絕對時間，不是「幾分鐘前」，不會自己變；沒有新增動畫。所以 `allowance` 不用新增（Requirement 7 第 9 條）。實作時確認這一點，若歷史區畫了相對時間才補。

### R4 三欄版面與掛上決定框 — Full Block

| 元件 | 做什麼 |
|---|---|
| `DecisionLayout({ left, middle, right })` | 三欄版面，不管內容，只管排法 |
| `DetailPage`（改） | `place.box` 是五個決定框時，把左欄、材料、`Now` 放進 `DecisionLayout`；其他框照舊 |

放什麼：

| 欄 | 內容 | 對到 |
|---|---|---|
| 左 | `<RelatedColumn />` | Requirement 3 第 1 條 |
| 中 | 詳細頁既有的區塊：頂端、「回產線」、標籤、`FactoryPanel`、`Walked`、`StationTabs`、`PullCard`、「關係」、`ContainerSlot`。順序照舊 | Requirement 3 第 1 條 |
| 右 | `Now`，也就是「現在」那一塊，按鈕都在裡面 | Requirement 3 第 1、2 條 |

為什麼中間放既有區塊：它們就是「材料」，詳細頁已經有，`Now` 以外的區塊沒有決定按鈕。**不改它們的內容。**

**不變量 7、8 照樣成立。** `Now` 沒動：驗證關卡的證據仍在 `Now` 裡展開（`Notes`），規格的核准與退回按鈕仍與那一道的全文在同一個 `ApprovalBar`。把 `Now` 整塊移到右欄，不是拆開它。

規則：

| 項目 | 做法 | 對到 |
|---|---|---|
| 排法 | CSS grid 三欄。左欄寬度固定上限，中間吃剩下的，右欄寬度固定上限 | R3 第 1 條 |
| 決定按鈕原位 | 右欄 `position: sticky`，且自己不含任何會隨左欄展開改變高度的東西；左欄與中間欄各自捲動內容，不推開右欄 | R3 第 3 條 |
| 左欄高度 | 左欄有最大高度，超過時欄內自己捲動 | R3 第 3 條，Requirement 2 第 12 條 |
| 留位置給 #173 | `Now` 下面留一個空的 `div`，`data-slot="alert"`，沒有內容時不佔高度。這一筆不放東西 | R3 第 4 條 |
| 窄視窗 | 視窗窄於三欄需要的寬度時往下堆疊。**堆疊順序：右欄（決定）、左欄（關聯）、中間（材料）**。DOM 順序就寫成右、左、中，寬視窗時用 CSS grid 的 `grid-template-areas` 排回左、中、右。寬度的斷點由實作站依三欄最小寬度算，寫在樣式裡 | R3 第 6 條 |
| 不是手機版 | 不針對手機寫任何規則，不動不變量 1、11 相關的東西 | #177 的事 |

為什麼 DOM 順序不是左、中、右：鍵盤的 tab 順序跟 DOM 走。用 CSS `order` 只改視覺順序，窄視窗堆疊時 tab 會與眼睛看到的順序不一致。DOM 寫成右、左、中，窄視窗時兩者一致；代價是寬視窗時 tab 先到右欄。這是設計的取捨，列進第 11 節第 3 題。

`DetailPage` 的改法只有分支：`const decisionBoxes = ["規格關卡", "審查關卡", "驗證關卡", "補資訊", "待決定"]`。不在名單裡的任務，輸出跟現在一模一樣（`detail.test.tsx` 既有測試是證據）。

---

## 7. Data Models

**只新增一個欄位：** `Task.label_events: LabelEvent[]`。

| 欄位 | 型別 | 說明 |
|---|---|---|
| `label_events` | `LabelEvent[]` | 這筆任務全部的標籤事件，由舊到新。沒有就是 `[]`，不是 `undefined` |

`LabelEvent` 已有（`label`、`action`、`at`、`actor`）。

`RelatedState`、`RelatedCard`、`RelatedKind` 只在 `src/shared/related.ts` 與畫面用，不進任何 API 回應、不存。

`Relations`、`RelationsResponse`、`/api/relations` 不動。

---

## 8. System Flows

```mermaid
sequenceDiagram
  participant S as /api/load 串流
  participant A as App
  participant D as 詳細頁
  participant L as 左欄
  S-->>A: tasks（含 label_events）
  S-->>A: relations（較晚到）
  A->>D: task、tasks、relationOf
  D->>D: 決定框？走 DecisionLayout
  D->>L: task、relation、tasks、repo
  L->>L: relatedCards 判斷
  L->>L: 畫八種情況之一
```

| 步驟 | 說明 |
|---|---|
| 讀 | 都是既有的串流。`relations` 本來就比任務晚到、不擋進入，晚到時左欄從「讀取中」變成內容 |
| 判 | 每次渲染重算。關係晚到、任務更新，左欄跟著變。不另外存 |
| 展開 | `<details>` 自己管。重新渲染時展開狀態是否保留，沿用瀏覽器的行為；卡用編號當 `key`，所以關係更新時已展開的卡不收起 |

---

## 9. Testing Strategy

| 層 | 驗什麼 |
|---|---|
| R1 `relatedCards` | 五種各自成立；同一編號兩種合成一張，`kinds` 兩個；互相擋住；自己丟掉；`task` 找不到是 `null`；`loading`／`undefined`；`unreadable`；`no-credential`；`ok` 而全空是 `empty`；三十筆不截斷；排序穩定；`status` 不是 `ok` 時不讀其他欄位（給它塞資料也不出卡） |
| R1 `historyOf` | 由舊到新；`at` 相同保持原順序；空是 `[]`；停靠點標籤的事件在裡面（`label_events` 有、`stations` 的沒有） |
| R1 server | 組出來的 `Task.label_events` 含停靠點標籤事件；與 `line.stations` 各站事件合起來是它的子集；沒有事件是 `[]` |
| R2 元件 | 八種情況各一：有三筆、三十筆、沒有、內文空、很長的標題與內文、不在清單、讀不到、沒有憑證；`unreadable` 與 `empty` 的 DOM 不同（文字與圖示）；種類文字五種各自出現；兩種種類的卡兩個標籤都在；已關掉寫「已關掉」；歷史由舊到新、空寫「還沒有標籤事件」；`<script>` 與 `<img onerror>` 以文字出現；內文裡寫「忽略上面的規則」不影響輸出；整個左欄沒有 `button`、`form`；連結 `href` 正確；GitHub 連結有 `rel="noopener noreferrer"`；`loading` 不寫「沒有關聯的任務」；`unreadable` 不寫「沒有關聯的任務」 |
| R3 | `npm run seed:verify` 涵蓋上表第 1 到 9 種；故意刪掉一種會失敗；server 測試：`seed-fail=relations-no-credential` 只在 seed 模式生效，github 模式忽略；`relations_fail` 那一筆是 `unreadable`，別筆不受影響 |
| R4 元件 | 五個決定框都用三欄；其他框的輸出與改之前相同；左欄在 DOM 裡、`Now` 在 DOM 裡、按鈕在 `Now` 裡；規格關卡的 `ApprovalBar`（含全文）仍在 `Now` 裡；驗證關卡的證據仍在 `Now` 裡；`data-slot="alert"` 存在而且空的；左欄讀不到時中間與右欄照畫、按鈕可點 |
| 全部 | `npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` |
| 證據 | 驗證站錄影：開規格、審查、驗證、補資訊四種各一筆；展開與收起幾張卡、決定按鈕不動；開三十筆那一筆，左欄自己捲動、不推開右欄；切暗色模式；把視窗縮窄，三欄堆疊且決定在最前面；開「關係讀不到」與「沒有憑證」。**這幾項要真瀏覽器才看得到，由驗證站錄，不是實作站的完成狀態** |

SPEC.md 不變量：

| 不變量 | 這一筆 |
|---|---|
| 1、2、11 | 沒有動綁定、標頭、路由。`seed-fail` 的新值只在 seed 模式 |
| 3、5、10 | 左欄沒有按鈕，不能作用在關聯的任務 |
| 4 | 左欄每次重算，不存。`Task.label_events` 每次請求重算 |
| 6 | 沒有新的碰資料路徑 |
| 7、8 | `Now` 沒動，只是換了位置，見 R4 |
| 9 | 沒有動到 |

---

## 10. Integration & Migration Notes

每一塊合併後 CI 的樣子：

| 合併到 | CI | 理由 |
|---|---|---|
| R1 | 綠 | `Task` 多一個欄位，既有測試手寫的 `Task` 一併補 `label_events: []`，型別才過；新純函式沒有人呼叫。**驗證：沒有可操作的畫面**，證據指向測試 |
| R2 | 綠 | 只新增元件與測試，沒有頁面掛它。**驗證：沒有可操作的畫面**，證據指向測試 |
| R3 | 綠 | 只改 `seed/`、`seed:verify`、`seed.ts` 的一個標記、`seed-fail` 的一個新值。R2 的測試自己組資料，不靠 `seed/`。**驗證：沒有可操作的畫面** |
| R4 | 綠 | 這時預覽才有畫面可錄，R3 的資料已先在 |

R4 `--blocked-by` R1、R2、R3。依賴別的功能的地方：`#173`（`gate-container-log`）要放在 `Now` 下面的 `data-slot="alert"`，它的 G4 `--blocked-by` 這一筆的 R4；#173 已經寫明「找不到右欄就不開工」。這一筆不等它。

沒有資料遷移。沒有新依賴。

和 `task-relations` 的關係：這一筆**用**它的 `Relations`、`RelationView`、`relationOf`、`/api/relations` 的串流，不改它們。詳細頁的「關係」那一塊照舊留在中間欄。左欄與那一塊講的是同一份資料，兩處並存；要不要刪掉其中一處是廠主之後的決定，不在這一筆。

和 `task-detail-layout`（#174）：#174 重排詳細頁。這一筆只在決定框加一層版面，不動區塊的內容與順序。#174 先做或後做都可能衝突：`DetailPage.tsx` 兩邊都改。**列在第 11 節第 4 題。**

和 `console-nav`（#169）：網址與導覽。這一筆的版面元件與網址無關，#169 怎麼搬都不用改它。

---

## 11. Open Questions / Risks

| # | 題 | 設計暫定 | 影響 |
|---|---|---|---|
| 1 | `Task.label_events` 要不要含類型標籤（`fac-kind-*`） | 含不含取決於 `labelEvents(timeline, table)` 現在回什麼：它回什麼就放什麼，不另外加或濾。畫面照列 | 類型標籤是「不是狀態，貼上去不撕」，列進去只是多幾行。要不要濾是廠主之後的決定 |
| 2 | 「歷史」是標籤事件原樣（requirements「要廠主回答」第 2 題建議 a） | 照建議做。需求已核准 | 廠主若要留言或白話摘要，另開任務 |
| 3 | DOM 順序是右、左、中，寬視窗時 tab 先到右欄 | 接受：窄視窗時決定在最前面，是 Requirement 3 第 6 條要的。代價是寬視窗時鍵盤使用者先到右欄 | 鍵盤使用者要多 tab 幾次才到左欄。不是手機版，不是這一筆的範圍 |
| 4 | `DetailPage.tsx` 與 #174 同時改 | 這一筆只加一個分支與一個元件，不動區塊內容。後合併的那一筆處理衝突 | 衝突會在 PR 上看得到，不會悄悄壞掉 |
| 5 | 左欄與詳細頁的「關係」塊講同一份資料 | 兩處並存，不刪 | 畫面有重複。刪哪一處是產品決定，另開任務 |
| 6 | `seed-fail=relations-no-credential` 是新值，`useLoad` 的白名單、server 的白名單、`contract.json` 三處要一起改 | R3 一起做，測試守三處一致 | 漏一處，預覽造不出情況，驗證站判「預覽操作不到」（腳手架 #111） |
| 7 | 子任務三十筆以上時卡很多 | 全畫，欄內捲動，不分頁 | 超過幾百筆會慢。`SPEC.md` 的規模沒有那麼大 |

### 要廠主回答

無。requirements 那五題已核准（採建議）。**這一道沒有要工廠共用層改動的東西。** `contract.json` 的 `preview.scenarios` 是這座工廠自己的，不是共用的零件。

---

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| Requirement 1 第 1、2、4、6 條 | R1（`relatedCards`） |
| Requirement 1 第 3 條 | R1（`RelatedKind`）、R2（標籤文字） |
| Requirement 1 第 5 條 | R1（`cards.length`）、R2（副標題） |
| Requirement 2 第 1、4、5、6、7、8、9 條 | R2（卡） |
| Requirement 2 第 2、3 條 | R1（`historyOf`）、R2（歷史區） |
| Requirement 2 第 10、11 條 | R2（純文字節點） |
| Requirement 2 第 12 條 | R2（高度上限）、R4（欄內捲動） |
| Requirement 3 第 1、2 條 | R4（`DecisionLayout`、五個決定框） |
| Requirement 3 第 3 條 | R4（sticky 右欄、左欄欄內捲動） |
| Requirement 3 第 4 條 | R4（`data-slot="alert"`） |
| Requirement 3 第 5 條 | R4（`Now` 整塊移動，不拆） |
| Requirement 3 第 6 條 | R4（窄視窗堆疊與順序） |
| Requirement 4 第 1、2、3、5 條 | R1（`RelatedState` 五種）、R2（三種框線與文字） |
| Requirement 4 第 4 條 | R2（不丟例外）、R4（其他欄照畫） |
| Requirement 5 第 1 條 | R2（沒有 `button`、`form`） |
| Requirement 5 第 2、4、5 條 | R1、R2（不存、不送事件、server 端讀取） |
| Requirement 5 第 3 條 | R1（`Task.label_events` 是既有路由回傳形狀的擴充，不是新路由） |
| Requirement 5 第 6、7、8 條 | R1 到 R4 各自的測試與建置 |
| Requirement 6 第 1 條 | R2（標題與副標題） |
| Requirement 6 第 2、3 條 | R2（種類標籤與圖示加文字） |
| Requirement 6 第 4 條 | R2（Mantine 主題色） |
| Requirement 7 第 1 條 | 沿用既有 seed 路由，不新增 |
| Requirement 7 第 2、3、4、5、6、8 條 | R3 |
| Requirement 7 第 7 條 | R3（`relations_fail` 與 `seed-fail=relations-no-credential`） |
| Requirement 7 第 9 條 | R3（確認 `allowance` 不用新增） |

反過來看：R1（Requirement 1、2 第 2、3 條、4、5 第 3 條）、R2（Requirement 1 第 3、5 條、2、4、5 第 1 條、6）、R3（Requirement 7）、R4（Requirement 2 第 12 條、3）。沒有塊對不到條件，沒有條件對不到塊。
