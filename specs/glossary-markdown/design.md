# 設計文件 — glossary-markdown

來源任務：#126。需求在 `requirements.md`，已核准，這一版沒有動它。

這是第一版。

## 1. Overview

名詞定義有兩處會畫出來：讀取畫面的 `Tip`（`src/web/load/LoadingScreen.tsx`）與詳細頁的 `Definition`（`src/web/detail/InfoButton.tsx`）。兩處都把 `GlossaryEntry.definition` 當純文字畫，所以 `**` 與反引號原樣出現。

這一筆新增一個前端小元件，把定義字串切成「一般字、粗體、程式碼」三種片段，用 React 元素畫出來。兩處都改用它。

動的地方：`src/web/` 底下三個檔案加一個新檔，加測試與一小段樣式。不動：`/api/glossary` 與 `GlossaryEntry`（server 照舊回原文）、`CONTEXT.md`、`CLAUDE.md`、`SPEC.md`、`.factory/`、`fac-*`、兩處的位置與換行。

## 2. Goals / Non-Goals

**Goals**

- 兩處的定義，粗體與行內程式碼照樣式顯示
- 沒成對的標記照原樣，不吞字
- 不用任何把字串當 HTML 的做法

**Non-Goals**

照 `requirements.md` 的「不包含」。另外不做：

- 引入 Markdown 函式庫。需求只有兩種標記，手寫一個小解析器就夠，少一個依賴與它的 HTML 輸出面
- 新的 API 路由或 `GlossaryEntry` 的新欄位

---

## 3. Boundary Commitments

只有一塊。

| | Boundary | 一句話 | 深度 |
|---|---|---|---|
| G1 | 定義顯示 | 行內標記的解析與畫，兩處改用它 | Full Block |

**為什麼不切成兩塊：** 解析器沒有接上畫面就沒有東西可以驗，接一處留一處，會讓畫面同一份定義兩種長相，需求第 1 條與第 3 條也一起才完整。一塊合併之後 `npm test`、`npm run build`、`npm run check:secrets` 都是綠的，見第 10 節。

---

## 4. Architecture

```mermaid
flowchart LR
  G["/api/glossary<br/>definition 原文"] --> U["useGlossary"]
  U --> T["LoadingScreen 的 Tip"]
  U --> D["InfoButton 的 Definition"]
  T --> M["InlineText"]
  D --> M
  M --> P["parseInline"]
  P --> N["strong／code／一般字"]
```

| 流程 | 說明 |
|---|---|
| 讀 | 不變。server 回原文，`useGlossary` 照舊 |
| 解析 | `parseInline` 是純函式，字串進、片段清單出 |
| 畫 | `InlineText` 把片段轉成 React 元素。字一律當子節點，由 React 跳脫 |

資安：只處理一段文字，不碰憑證與 GitHub，不改 CSP。不使用 `dangerouslySetInnerHTML`、`innerHTML`、`insertAdjacentHTML`。

---

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/web/detail/inline-text.tsx` | 新增：`parseInline` 與 `InlineText` | G1 |
| `src/web/detail/inline-text.test.tsx` | 新增 | G1 |
| `src/web/load/LoadingScreen.tsx` | 改：`Tip` 畫定義處改用 `InlineText` | G1 |
| `src/web/detail/InfoButton.tsx` | 改：`Definition` 畫定義處改用 `InlineText` | G1 |
| `src/web/load/LoadingScreen.test.tsx` | 改：加一個含標記的定義的測試 | G1 |
| `src/web/detail/FactoryPanel.test.tsx` | 改：加一個展開後含標記的定義的測試 | G1 |
| `src/web/styles.css` | 改：`.tip code`、`.definition code` 的字體與底色，只用主題色 | G1 |

`inline-text.tsx` 放在 `detail/`，因為 `LoadingScreen.tsx` 已經從那裡取用 `useGlossary`。

---

## 6. Components & Interfaces

### G1 定義顯示 — Full Block

**片段型別**（只在 `inline-text.tsx` 內使用，不進 `src/shared/`）

| 片段 | 欄位 | 畫成 |
|---|---|---|
| 一般字 | `kind: "text"`、`text` | 文字節點 |
| 粗體 | `kind: "bold"`、`children`（片段清單） | `<strong>` |
| 程式碼 | `kind: "code"`、`text` | `<code>` |

**`parseInline(source: string)`：回片段清單。純函式，不丟錯，任何字串都回得出結果。**

規則，由左到右掃一遍：

| 情況 | 結果 |
|---|---|
| 遇到反引號，往後找得到下一個反引號，而且中間至少一個字 | 中間的字是程式碼片段。**程式碼裡面不再解析**，`**` 在裡面就是字 |
| 遇到 `**`，往後找得到下一個 `**`，而且中間至少一個字 | 中間的字遞迴解析成粗體的子片段，所以粗體裡可以有程式碼 |
| 找不到對應的結尾 | 那一個標記當一般字，掃描從標記後面那個字元繼續 |
| 中間沒有字（`****`、兩個連著的反引號） | 當一般字，同上 |
| 其他字元 | 一般字。相鄰的一般字合成一段 |

邊界條件：

| 情況 | 結果 |
|---|---|
| 空字串 | 空清單，畫出來什麼都沒有 |
| 不含任何標記 | 一個一般字片段，內容與原字串逐字相同 |
| 一筆定義有多組標記 | 全部都轉，不是只有第一組 |
| 粗體的結尾 `**` 前面有一個沒成對的反引號 | 反引號當一般字，粗體照成立 |
| `<script>`、`<b>`、`&amp;` | 一般字，原樣顯示。React 把它們當文字 |
| 標記跨過換行 | 照一般規則找結尾。`CONTEXT.md` 的定義是同一段合起來的，實際不會有換行 |

不變的性質（測試要證明）：把片段裡所有 `text` 依序接起來，再把成功轉換的那些標記補回去，等於原字串。換句話說：**非標記的字一個都不少，順序不變**。

**`InlineText({ text }): ReactNode`**：呼叫 `parseInline`，一般字直接當子節點，粗體用 `<strong>`，程式碼用 `<code>`。沒有其他屬性、沒有 `style`、不接受 HTML。

**兩處接上去**（4.4 要求的欄位來源）：

| 欄位 | 從哪裡來 |
|---|---|
| `Tip` 的詞 | `mergePairs` 合出來的 `term`，已有，不動，照舊 `<b>` |
| `Tip` 的定義 | `GlossaryEntry.definition`，已有（`src/shared/model.ts`），經 `mergePairs` 的 `definition`，改交給 `InlineText` |
| `Definition` 的定義 | `GlossaryEntry.definition`，已有，改交給 `InlineText` |
| `Definition` 的來源 | `GlossaryEntry.source`，已有，不動 |

沒有新欄位、沒有新介面，不需要改 server。

`Tip` 的 `mergePairs` 用 `definition` 相等判斷兩筆是不是同一條，這一步仍然看原文，解析在畫的時候才做。

**樣式**：`<strong>` 用瀏覽器預設的粗體。`<code>` 用等寬字體、略小的字、一層主題色的淡底，亮暗兩種模式都跟主題走，不寫死色碼。`<code>` 不換行規則照周圍的字，不撐破 `.tip` 與 `.definition` 現有的寬度。

---

## 7. Data Models

沒有新的資料。`GlossaryEntry` 不動。控制台不存狀態。

---

## 8. System Flows

```mermaid
sequenceDiagram
  participant B as 瀏覽器
  participant S as server
  B->>S: GET /api/glossary
  S-->>B: definition 原文
  B->>B: parseInline 切片段
  B->>B: InlineText 畫 strong／code／字
```

流程跟現在一樣，只多一步在瀏覽器裡切片段。

---

## 9. Testing Strategy

| 測什麼 | 怎麼測 |
|---|---|
| `parseInline` | 單元測試：單組粗體、單組程式碼、多組混合、粗體裡有程式碼、程式碼裡有 `**`、沒成對的 `**`、沒成對的反引號、`****`、空字串、無標記、`<script>` 與 `<b>`；非標記的字不少、順序不變 |
| `InlineText` | 元件測試：畫出 `<strong>` 與 `<code>`、畫面文字沒有 `**` 與反引號、`<script>` 的文字出現在畫面而且 DOM 裡沒有 `script` 元素 |
| 讀取畫面 | `LoadingScreen.test.tsx`：定義 `**它不是人。** 其餘` 的名詞提示，有 `<strong>`，文字不含星號 |
| 詳細頁 | `FactoryPanel.test.tsx`：展開含兩種標記的名詞說明，有 `<strong>` 與 `<code>`，文字不含星號與反引號 |
| 不含標記的定義 | 既有測試照跑，期望不改，證明顯示跟現在一樣 |
| 不用 HTML 插入 | 一個測試掃 `src/web/` 的原始碼，找不到 `dangerouslySetInnerHTML`、`innerHTML` |
| 不變量 | 既有的整套測試照跑 |

驗證站要錄的畫面：讀取畫面輪到「工人」那一筆時的提示（粗體「它不是人。」），詳細頁展開一個含反引號的名詞說明。這是真瀏覽器才看得到的，寫進驗證站的證據項目，不是實作站的完成狀態。亮暗兩種模式各一張。

---

## 10. Integration & Migration Notes

**順序：只有 G1 一塊。**

| 合併到 | CI 與 `npm test` | 理由 |
|---|---|---|
| G1 | 綠 | 新檔加三處小改，沒有型別變動，沒有刪除。既有測試的定義沒有標記，顯示跟現在一樣 |

不需要資料搬移，不需要新的初始資料：預覽讀的 `CONTEXT.md` 本來就有 `**它不是人。**`。

---

## 11. Open Questions / Risks

**沒有要廠主回答的事。**

**需要提醒的事：**

| | 事 | 這份設計怎麼處理 |
|---|---|---|
| 1 | Requirement 2 寫「沒成對照原樣」，沒說粗體裡面有沒有成對的反引號要不要轉 | 轉。粗體裡的程式碼照樣式顯示，因為 `CONTEXT.md` 實際會這樣寫。程式碼裡面的 `**` 不轉 |
| 2 | 手寫解析器對少見的寫法（`***三個星號***`）會當作 `**` 加一個字元的情況處理 | 結果是不丟字、不丟錯；三個星號不是需求的範圍，出現了再開任務 |

**風險：**

| | 風險 | 緩解 |
|---|---|---|
| 1 | 手寫解析器可能吞字 | 「非標記的字一個都不少」是一條要測的性質，單元測試用多組輸入驗它 |
| 2 | 以後有人為了方便改用 HTML 插入 | 測試掃原始碼，找到就失敗。這是 CI 層，比 rules 強 |

---

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| Requirement 1 第 1 條 | G1：`parseInline` 粗體規則；`Tip` 接 `InlineText` |
| Requirement 1 第 2 條 | G1：`parseInline` 程式碼規則；`Tip` 接 `InlineText`；樣式 |
| Requirement 1 第 3 條 | G1：`parseInline` 粗體規則；`Definition` 接 `InlineText` |
| Requirement 1 第 4 條 | G1：`parseInline` 程式碼規則；`Definition` 接 `InlineText`；樣式 |
| Requirement 1 第 5 條 | G1：由左到右掃一遍，多組全轉 |
| Requirement 2 第 1 條 | G1：找不到結尾當一般字 |
| Requirement 2 第 2 條 | G1：不變的性質，非標記的字不少、順序不變 |
| Requirement 2 第 3 條 | G1：不含標記回單一一般字片段；既有測試期望不改 |
| Requirement 3 第 1 條 | G1：只有三種片段，其餘一律一般字 |
| Requirement 3 第 2 條 | G1：`<script>`、`<b>` 當一般字，React 跳脫 |
| Requirement 3 第 3 條 | G1：`InlineText` 不用 HTML 插入；原始碼掃描測試 |

每一條驗收條件都對到一塊，這一塊對到全部驗收條件。
