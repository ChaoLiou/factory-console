# 實作任務 — glossary-markdown

只有一塊。照 `design.md` 第 3 節，G1 合併之後 `npm test`、`npm run build`、`npm run check:secrets` 都是綠的。

- [x] 1. G1 定義顯示
- [x] 1.1 `parseInline` 與 `InlineText`
  - 新增 `src/web/detail/inline-text.tsx`：純函式 `parseInline` 與元件 `InlineText`
  - 片段只有三種：一般字、粗體（可含子片段）、程式碼。程式碼裡不再解析
  - 沒成對的標記、中間沒有字的標記，當一般字，掃描從標記後面那個字元繼續
  - `InlineText` 不用 HTML 插入，不帶 `style`，字一律當子節點
  - 新增 `src/web/detail/inline-text.test.tsx`
  - 可觀察完成狀態：單元測試涵蓋單組粗體、單組程式碼、多組混合、粗體裡有程式碼、程式碼裡有 `**`、沒成對的 `**`、沒成對的反引號、`****`、空字串、無標記、`<script>`、`<b>`，全部通過
  - 可觀察完成狀態：測試證明非標記的字一個都不少、順序不變。空字串回空清單，無標記回一個與原字串逐字相同的一般字片段
  - 可觀察完成狀態：元件測試畫出 `<strong>` 與 `<code>`，畫面文字不含 `**` 與反引號，`<script>` 的文字出現在畫面而且 DOM 裡沒有 `script` 元素
  - 可觀察完成狀態：一個測試掃 `src/web/` 的原始碼，找到 `dangerouslySetInnerHTML` 或 `innerHTML` 就失敗，目前不失敗
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.3, 3.1, 3.2, 3.3_
  - _Boundary: G1 定義顯示_
- [x] 1.2 兩處接上 `InlineText`
  - `src/web/load/LoadingScreen.tsx`：`Tip` 畫定義處改用 `InlineText`。詞照舊 `<b>`，`mergePairs` 仍用原文的 `definition` 判斷
  - `src/web/detail/InfoButton.tsx`：`Definition` 畫定義處改用 `InlineText`
  - `src/web/styles.css`：加 `.tip code`、`.definition code`，等寬字體、略小的字、主題色淡底，不寫死色碼
  - `src/web/load/LoadingScreen.test.tsx`、`src/web/detail/FactoryPanel.test.tsx` 各加一個含標記的定義的測試
  - 可觀察完成狀態：`LoadingScreen.test.tsx` 新測試，定義 `**它不是人。** 其餘` 的名詞提示有 `<strong>`，文字不含星號
  - 可觀察完成狀態：`FactoryPanel.test.tsx` 新測試，展開含粗體與反引號的名詞說明，有 `<strong>` 與 `<code>`，文字不含星號與反引號
  - 可觀察完成狀態：既有測試的期望一個都沒改，全部照常通過
  - 可觀察完成狀態：`src/web/styles.css` 新增的規則沒有任何色碼字面值（`#` 開頭或 `rgb(`），只用主題色變數
  - 驗證站的證據項目（實作站不做，要真瀏覽器）：讀取畫面輪到「工人」那一筆時的提示，粗體「它不是人。」；詳細頁展開一個含反引號的名詞說明；亮暗兩種模式各一張
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.3_
  - _Boundary: G1 定義顯示_
