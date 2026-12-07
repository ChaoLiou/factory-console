# 設計文件 — task-severity

來源任務：#175。需求見 `requirements.md`，已核准。

## 1. Overview

任務多一個欄位 `severity`。它從任務上的四個自訂標籤讀出來，標籤由分辨站貼、廠主在 GitHub 上建。控制台不判等級。

改動分四塊：讀取與排序、初始資料與預覽情境、畫面標示、兩份清單。前兩塊沒有畫面。

「分辨站標等級」那一半要改 `fac-triage`，不在這份設計裡（requirements 範圍不包含）。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 四級，兩軸交叉，從標籤讀 | 判等級、建標籤、改等級的按鈕 |
| 還沒分級與矛盾都顯示成「還沒分級」，不當成一般 | 「只看重大」篩選、桌面通知、手機排版、擋合併 |
| 排序：等級高的在前，再依等待時間 | 補標舊任務 |
| 預覽看得到各級、沒有重大的情況 | 讓預覽依賴分辨站有沒有開始標 |

理由都在 requirements 的「不包含」，這裡不重寫。

## 3. Boundary Commitments

| Boundary | 一句話 | 依賴 |
|---|---|---|
| **B1 等級的讀取與排序** | 型別、從標籤推導、排序比較函式、名詞表 | 無 |
| **B2 初始資料與預覽情境** | `seed/` 補各級任務、`seed:verify` 檢查、「沒有任何重大」的預覽情境 | B1 |
| **B3 等級標示** | 產線圖任務卡、現況列「重大」格、詳細頁 | B1、B2 |
| **B4 兩份清單** | 「等你決定」清單與已完成清單上的等級與排序 | B1、B2、B3，而且要等 #170 與 #176 的清單做出來 |

B4 為什麼分開：「等你決定」清單是 `pipeline-standing`（#170）的、已完成清單是 `task-history`（#176）的。兩份現在都還沒有程式碼。把它們跟 B3 綁在一起，B3 就要等兩筆別的功能。

## 4. Architecture

```mermaid
flowchart LR
  A[任務的標籤] --> B[推導等級]
  B --> C[Task.severity]
  C --> D[產線圖與詳細頁]
  C --> E[排序]
  E --> D
```

| 圖上 | 說明 |
|---|---|
| 任務的標籤 | `IssueRef.labels`，GitHub 與 seed 兩種來源形狀一樣，現有欄位 |
| 推導等級 | 一個純函式。沒有輸入以外的東西 |
| 排序 | 一個比較函式，前端的兩處排序都呼叫它 |

**標籤名稱用 `sev-` 開頭，不用 `fac-`。** `fac-` 是工廠規定的標籤命名，廠主說「標籤是腳手架規定，但工廠建立完可以加自訂的」。自訂的就不要進 `fac-` 的名字空間。任務上原本提的 `fac-sev-major` 因此不用。

這也讓 Requirement 1 第 5 條自然成立：狀態標籤由 `DispatchTable.statusLabels` 篩、類型標籤由 `fac-kind-` 前綴篩，`sev-` 兩邊都不沾，時間線的標籤事件也只收狀態標籤（`derive.ts` 的 `labelEvents`），所以貼了等級標籤不會讓產線的「表外的標籤」或異常亮起來。

## 5. File Structure Plan

| 檔案 | 動作 | 塊 |
|---|---|---|
| `src/shared/severity.ts` | 新增：級別、標籤對照、兩軸對照、推導、比較 | B1 |
| `src/shared/severity.test.ts` | 新增 | B1 |
| `src/shared/model.ts` | 改：`Task` 加 `severity` | B1 |
| `src/server/routes/read.ts` | 改：`toTask` 填 `severity` | B1 |
| `src/server/routes/read.test.ts` | 改：加案例 | B1 |
| `CONTEXT.md` | 改，**只改「這個產品」那一節**：加「等級」 | B1 |
| `docs/tech-spec.md` | 改：資料模型表的 `Task` 那一列 | B1 |
| `seed/issues.json` | 改：補各級的任務 | B2 |
| `scripts/seed-verify.mjs` | 改：檢查 Requirement 6 第 2 到 5 條 | B2 |
| `src/server/routes/load.ts` | 改：預覽情境 `seed-severity=no-major` | B2 |
| `src/web/load/useLoad.ts` | 改：網址的 `seed-severity` 帶到 `/api/load` | B2 |
| `.factory/contract.json` | 改：`preview.scenarios` 加一條 | B2 |
| `src/web/severity/SeverityBadge.tsx` | 新增：等級標示元件 | B3 |
| `src/web/map/StationList.tsx` | 改：`TaskLink` 帶等級標示 | B3 |
| `src/web/map/PipelineMap.tsx` | 改：`sortInBox` 呼叫比較函式；任務卡的外框 | B3 |
| `src/web/Home.tsx` | 改：現況列加「重大」格；「最久」改用只看時間的比較 | B3 |
| `src/web/detail/DetailPage.tsx` | 改：`Top` 加等級與兩軸說明、矛盾時列出標籤 | B3 |
| `src/web/styles.css` | 改：每一級的外框、虛線、粗細 | B3 |
| 「等你決定」清單的元件 | 改：加等級、排序。**檔名等 #170 做出來才知道** | B4 |
| 已完成清單的元件 | 改：每一列加等級。**檔名等 #176 做出來才知道** | B4 |

## 6. Components & Interfaces

### B1 等級的讀取與排序 — **Full Block**

碰資料的讀取，而且錯了會讓最重大的任務安靜地變成一般。

```
type SeverityLevel = "normal" | "notice" | "important" | "major"

interface SeverityView {
  level: SeverityLevel | null   // null：還沒分級，含沒有標籤與互相矛盾
  labels: string[]              // 任務上屬於這四個的標籤，原樣。矛盾時畫面用它列出來
  conflict: boolean             // labels 有兩個以上
}
```

`Task.severity: SeverityView`，每一筆任務都有，不是可選。

**標籤與兩軸的對照**（寫死在 `src/shared/severity.ts`，server 與前端共用）：

| 級 | 名字 | 標籤 | 影響範圍 | 可復原性 |
|---|---|---|---|---|
| `normal` | 一般 | `sev-normal` | 小範圍 | 好撤銷 |
| `notice` | 留意 | `sev-notice` | 大範圍 | 好撤銷 |
| `important` | 重要 | `sev-important` | 小範圍 | 難撤銷 |
| `major` | 重大 | `sev-major` | 大範圍 | 難撤銷 |

名字是 requirements 的提案，廠主還沒回；改名字只改這一張表。

**`deriveSeverity(labels: string[]): SeverityView`**

| 輸入 | 輸出 |
|---|---|
| 沒有四個標籤任何一個 | `level: null`，`labels: []`，`conflict: false` |
| 剛好一個 | 那一級，`labels` 是那一個 |
| 兩個以上（含兩個不同級） | `level: null`，`conflict: true`，`labels` 是全部 |
| 只有 `sev-foo` 這種不在表上的 | 當沒有。**只認表上四個名字，打錯的不猜** |

純函式，不讀任務內文、留言、標題（Requirement 1 第 4 條）。每一次請求重算，不快取（Requirement 3 第 5、6 條：標籤貼上或拿掉，下一次讀取就變）。

**讀不到標籤怎麼辦（Requirement 4 第 7 條）：** 標籤是 `reader.listTasks()` 跟著任務一起回的，沒有另外一次讀取。讀不到就是整個任務清單讀不到，畫面沿用 `console-loading` 與 `home-partial-load` 已有的失敗畫面，不會畫出任何任務，也就不會有「讀不到卻畫成一般」。這一條不需要新程式碼，要有一個測試守著它：`listTasks` 丟例外時，`/api/tasks` 回 502，不回任何帶 `severity` 的任務。

**`compareSeverity(a: SeverityView, b: SeverityView): number`**

| | 規則 |
|---|---|
| 順序 | `major` 在前，然後 `important`、`notice`、`normal`，`level: null` 最後 |
| 回傳 | 負數表示 a 排前面。同級回 0，由呼叫的人接著比 |

排序用的那一個完整比較在前端 `sortInBox`（B3 接），規則是**先等級，再現有的順序**（跑中、等廠主、排隊，等廠主照等待時間由久到短，最後編號）。等級放在狀態之前，是因為 Requirement 2 第 4 條寫「框內的任務依等級由高到低排」。

**邊界條件：**
- 全部都是 `null` 時，排序結果與今天一樣。測試要鎖這一條，它是 Requirement 2 的備註。
- 矛盾（`conflict: true`）與沒標籤，排序上同為 `null`，不分先後。畫面上它們的標示不同（B3）。

名詞：`CONTEXT.md` 的「防線」那一條把「等級」列在 `_避免_`。那是避免用它稱呼防線，不是禁止這個字。但表上沒有「等級」這個產品名詞，所以 B1 在「這個產品」那一節加一條，寫明它是影響範圍與可復原性的交叉，並寫明與防線無關。不動「工廠運作」那一節。

### B2 初始資料與預覽情境 — **Full Block**

動 `contract.json`，而且改預覽讀取的路徑。

**初始資料（Summary）：** `seed/issues.json` 補任務，標題都以「範例：」開頭，合成的。涵蓋 Requirement 6 第 2 到 5 條：

| 情況 | 筆數 | 備註 |
|---|---|---|
| 四級各一筆以上 | ≥4 | 其中 `sev-major` 有在等廠主的與沒在等的各一筆 |
| 沒有等級標籤 | ≥1 | |
| 同時帶兩個等級標籤 | 1 | 例如 `sev-normal` 與 `sev-major` |
| 很長的標題，含沒有空格的長字串 | 1 | 這一筆帶 `sev-major` |

**`seed:verify` 檢查它們**，寫在 `scripts/seed-verify.mjs`，跟其他情況同一個風格。標籤名稱在腳本裡再寫一份（腳本是 `.mjs`，不 import TypeScript），這是已有的做法（`STATUS_LABELS` 就是）。

**預覽情境：「沒有任何重大」（Full）**

| | |
|---|---|
| 怎麼造 | seed 模式，網址加 `?seed-severity=no-major` |
| 做什麼 | `/api/load` 在 seed 模式下，把帶 `sev-major` 的任務從任務清單拿掉再往下組 |
| github 模式 | 連看都不看這個參數，與 `seed-fail` 同一個做法 |
| 值 | 只認 `no-major`，其他值丟掉，與沒帶一樣 |
| 為什麼拿掉而不是換標籤 | 換成別的標籤就多出一筆不在初始資料裡的任務。拿掉，其他任務完全照舊 |
| 登記 | `contract.json` 的 `preview.scenarios` 加 `{"name": "沒有任何重大的任務", "how": "seed 模式，網址加 ?seed-severity=no-major", "from": "specs/task-severity/"}` |

`useLoad.ts` 現在只放行 `seed-fail` 的 `specs`、`traces`。多放行一個參數，同樣只認白名單。

**Requirement 6 第 1、7、8 條：** `seed` 模式本來就不呼叫 GitHub、初始資料本來就是合成的；標籤在初始資料裡，不經分辨站。這三條由 `seed:verify` 與現有的測試維持，不另外寫程式。

### B3 等級標示 — **Summary Only**，加欄位來源表

一個元件 `SeverityBadge`：吃一個 `SeverityView`，畫「圖示 + 名字」。每一級的外框不同，`null` 與 `normal` 長得不同（文字與外框都不同）。細節照 `ui/severity.html`。

標示不改變框的大小與位置（Requirement 2 第 8 條）：標示在任務卡裡佔固定的一格，窄時標題縮、標示不縮（第 9 條）。

**畫面上每一個欄位從哪裡來（4.4）：**

| 畫面 | 欄位 | 從哪裡拿 |
|---|---|---|
| 任務卡、清單、詳細頁 | 級別與名字 | `Task.severity.level`（**新欄位**，B1），名字查 `SEVERITY` 表（新，B1） |
| 詳細頁 | 影響範圍、可復原性 | 同一張 `SEVERITY` 表的兩軸欄，由 `level` 查。不另存 |
| 詳細頁 | 矛盾的標籤 | `Task.severity.labels`（**新欄位**，B1），只在 `conflict` 為真時畫 |
| 現況列「重大」格 | 重大的筆數 | 前端算：`tasks` 裡 `state === "open"` 且 `severity.level === "major"`。`Task.state`、`Task.severity` |
| 現況列「重大」格 | 其中等廠主的筆數 | 同上再加 `Task.place?.state === "waiting"`（現有） |
| 產線圖任務卡外框 | 粗細與線型 | `Task.severity.level`，樣式在 `styles.css` |

**現況列沒有重大時（Requirement 2 第 7 條）：** 寫「0 筆」，格子還在。沒有任務（`tasks` 空）時也是 0。

**「最久等多久」不變。** `Home.tsx` 現在用 `sortInBox` 取 `oldest`，那是「等最久」。等級放進 `sortInBox` 之後它會變成「最高級的那一筆」，意思就變了。所以 `oldest` 改用一個只看 `since` 的比較（從 `PipelineMap.tsx` 匯出），行為與今天一樣。

標題的主副標題照現有的 `Heading`（Requirement 5 第 1 條）。

### B4 兩份清單 — **Summary Only**

在 #170 做出來的「等你決定」清單，與 #176 做出來的已完成清單上，加等級標示並依 B1 的比較排序。清單本身不是這一筆做的，這一塊只做「加上等級」。

`pipeline-standing` 的排序規則「只依等待時間」被 Requirement 2 第 4 條取代。B4 動手時，那份清單用的排序要改成跟 `sortInBox` 同一個比較，不要另寫一份。

已完成清單的每一列要顯示等級，但不排序（`task-history` 現有的順序照舊，Requirement 5 第 5 條）。

## 7. Data Models

只加一個：

| 模型 | 欄位 |
|---|---|
| `SeverityView` | `level`（四級或 `null`）、`labels`、`conflict` |
| `Task`（改） | 加 `severity: SeverityView` |

`docs/tech-spec.md` 的資料模型表 `Task` 那一列加「等級」。**不存任何東西**，每一次請求重算。

## 8. System Flows

```mermaid
sequenceDiagram
  participant W as 瀏覽器
  participant S as server
  participant G as GitHub 或 seed
  W->>S: 讀任務清單
  S->>G: listTasks
  G-->>S: 任務與標籤
  S->>S: 每一筆推導等級
  S-->>W: 任務，各帶 severity
  W->>W: 排序並畫標示
```

| 步驟 | 說明 |
|---|---|
| 讀任務清單 | 現有的 `/api/load` 與 `/api/tasks`，沒有新路由 |
| listTasks | 現有，標籤跟著回 |
| 推導等級 | `toTask` 裡呼叫 `deriveSeverity`，在現有的 `labels` 上 |
| 排序並畫 | 前端，`sortInBox` |

沒有任何寫入。沒有新的按鈕（Requirement 4 第 3 條）。

## 9. Testing Strategy

| 層 | 測什麼 |
|---|---|
| 單元，`severity.test.ts` | `deriveSeverity` 的四種輸入；`compareSeverity` 的順序；全部 `null` 時排序等於原來的 |
| 單元，`read.test.ts` | `toTask` 帶 `severity`；`listTasks` 丟例外時 `/api/tasks` 回 502；貼上標籤後重讀變級、拿掉後回 `null`（用兩次不同的輸入，不快取） |
| 單元，標籤不互相污染 | 貼了 `sev-major` 的任務，`status_labels`、`kind_labels` 都不含它，`line.unknown_labels` 不含它，`line.anomaly` 不變 |
| 前端 | `sortInBox`：等級優先、同級照現有順序；`oldest` 仍是等最久的；`SeverityBadge` 五種輸入各有不同的文字；標籤名稱含 `<script>` 時當純文字（Requirement 4 第 4 條） |
| `seed:verify` | Requirement 6 第 2 到 5 條 |
| 預覽 | 驗證站錄一般、有還沒分級、沒有任何重大三種畫面，兩種色彩模式 |

**比對初始資料的筆數與清單，從 `seed/` 讀，不寫死**（`docs/tech-spec.md` 測試慣例）。測「重大有幾筆」時，從 `seed/issues.json` 數 `sev-major`。

`Content-Security-Policy` 與憑證（Requirement 4 第 5、6 條）：這一筆不動 `guard.ts`、不加前端的資料讀取。現有的 `check:secrets` 與標頭測試照跑，不另寫。

## 10. Integration & Migration Notes

| 順序 | 說明 |
|---|---|
| 1 | B1，沒有畫面，合併後所有任務都是「還沒分級」，畫面沒有變化 |
| 2 | B2，預覽裡有各級的任務。生產沒有 |
| 3 | B3，畫面開始標示。生產上全部是「還沒分級」，直到廠主在 GitHub 建標籤、分辨站開始標 |
| 4 | B4，等 #170、#176 |

**廠主要在 GitHub 上建四個標籤**：`sev-normal`、`sev-notice`、`sev-important`、`sev-major`。不建也不會壞，只是一直是「還沒分級」。

**不用遷移。** 舊任務不補標（requirements 範圍不包含）。

## 11. Open Questions / Risks

| | 事項 | 這一版 |
|---|---|---|
| 1 | 標籤名稱 `sev-*` 與四級的名字是我的提案 | 改只改 B1 的一張表。廠主還沒回 requirements 裡的第 1、3 題 |
| 2 | 分辨站那一半沒做，生產上畫面全部是「還沒分級」 | requirements 已寫明。**風險是廠主合併 B3 後看到一片「還沒分級」以為壞了。** 緩解：詳細頁與現況列沒有重大時的寫法要讓人看得出是「還沒有人標」，不是「沒有重大」。這在 B3 的標示文字上要做到 |
| 3 | 等級排在狀態之前，會讓一筆「重大但在排隊」的排在「一般但等你決定」之前 | 這是 Requirement 2 第 4 條字面的結果。現況列的「等你決定」筆數不受影響。如果廠主看了覺得不對，改的是 `sortInBox` 一處 |
| 4 | B4 依賴兩筆還沒做的功能 | `--blocked-by` 掛 #170 與 #176 本身。兩者的設計若改了清單的元件名，B4 的檔案清單要跟著對 |
| 5 | `seed-severity` 是第二個預覽用的網址參數 | 同樣只在 seed 模式讀、白名單。已登記在 `contract.json`，驗證站讀得到 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1、1.2 | B1 對照表、`deriveSeverity` |
| 1.3、1.4 | B1 `deriveSeverity` 只吃 `labels` |
| 1.5 | B1 第 4 節的標籤名字空間；「標籤不互相污染」測試 |
| 1.6 | B1 矛盾輸入；B3 詳細頁列出 `labels` |
| 2.1 | B3 `SeverityBadge` 與任務卡外框 |
| 2.2 | B4 |
| 2.3、2.7 | B3 現況列「重大」格 |
| 2.4 | B1 `compareSeverity`；B3 `sortInBox`；B4 清單 |
| 2.5 | B3 詳細頁，兩軸欄 |
| 2.6 | B4 已完成清單 |
| 2.8、2.9 | B3 標示佔固定一格 |
| 3.1、3.2 | B1 `level: null`；B3 `SeverityBadge` 的 `null` 與 `normal` 不同 |
| 3.3 | B1 `compareSeverity` |
| 3.4 | B3 現況列只數 `major` |
| 3.5、3.6 | B1 每一次請求重算，不快取 |
| 4.1、4.3 | 第 8 節沒有寫入、沒有新按鈕 |
| 4.2 | 全部。沒有塊動不變量涉及的東西 |
| 4.4 | B3 前端的測試；React 預設當文字 |
| 4.5、4.6 | B1。不動 `guard.ts` 與憑證路徑 |
| 4.7 | B1「讀不到標籤怎麼辦」 |
| 5.1 | B3 `Heading` |
| 5.2、5.3、5.4 | B3 `SeverityBadge`（文字、外框、兩種色彩模式） |
| 5.5 | B3、B4 只改排序 |
| 6.1、6.7、6.8 | B2「Requirement 6 第 1、7、8 條」 |
| 6.2、6.3、6.4、6.5 | B2 初始資料與 `seed:verify` |
| 6.6 | B2 預覽情境 `seed-severity=no-major` |

反向檢查：B1 到 B4 每一塊都至少對到一條。第 6 節沒有塊對不到驗收條件。
