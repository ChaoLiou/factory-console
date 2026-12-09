# 實作任務 — status-wording

三塊互不依賴，任何順序都可以合併。每一塊自己的測試與字一起改。

- [ ] 1. 待決定區塊與狀態列
- [ ] 1.1 換掉 `Waiting.tsx`、`StatusRow.tsx`、`LineView.tsx` 的舊詞
  - `Waiting.tsx`：區塊標題與 `aria-label` 改成「待決定」，空狀態改成「沒有任務待決定」
  - `StatusRow.tsx`：`aria-label` 改成「待決定」
  - `LineView.tsx`：前綴改成「待決定：」
  - `id="waiting"`、`className`、排序、篩選、連結不動
  - 測試跟著新字改（`src/web/Home.test.tsx`、`src/web/standing/standing.test.tsx`，以及掃到的其他斷言這幾處字的測試）
  - 可觀察完成狀態：沒有任務待決定時，區塊顯示「沒有任務待決定」；有任務時標題與 `aria-label` 都是「待決定」；狀態列的待決定區段 `aria-label` 是「待決定」；產線檢視有要廠主做的事時以「待決定：」開頭；`TopBar.test.tsx` 的筆數對照照舊綠
  - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.6, 3.1, 3.2, 3.3_
  - _Boundary: 待決定區塊與狀態列_
- [ ] 1.2 全掃畫面程式碼，確認沒有漏網的「等廠主」
  - 掃 `src/web/` 與 `src/server/` 的非測試檔案；掃到的畫面字串歸入這一塊或字所在的那一塊
  - 加一條測試：`src/web/` 非測試檔案的字串不含「等廠主」（註解不算）
  - 例外只有一句：`src/web/detail/factoryRows.ts` 的「待決定：不處理，等廠主關掉任務」。它描述動作，不是當狀態名用（CONTEXT.md「待決定」只避免當狀態名用），而且要與共用的 `.factory/dispatch.py` 一字不差。全掃測試排除這一句，只排除這一句
  - 可觀察完成狀態：那條全掃測試存在，而且通過；刻意在 `src/web/` 任一元件字串裡放回「等廠主」它會紅
  - _Requirements: 1.1, 1.2_
  - _Boundary: 待決定區塊與狀態列_
  - 驗證站證據：首頁錄一段，看得到「待決定」區塊與狀態列的新字

- [x] 2. 導覽、手機頁、讀取缺口的字
- [x] 2.1 換掉「等你決定」「等核准」「等你核准規格」
  - `DecidePage.tsx`：「#N 現在不在等你決定」改成不含 _避免_ 的詞的短句，例如「#N 現在沒有要你決定的事」
  - `MobileSpec.tsx`：連結「回等你決定」改成「回待決定」，閘狀態「等核准」改成「待核准」
  - `gaps.ts`：`specs` 的 `effect` 改成「可能少列「待核准規格」的任務」
  - 主導覽的標籤與 `TopBar` 已經是「待決定」，不動
  - 測試跟著新字改（`DecidePage.test.tsx`、`decideRoute.test.tsx`、`MobileSpec.test.tsx`、`LoadGapBanner.test.tsx`、`gaps.test.ts`）
  - 可觀察完成狀態：`src/web/decide/`、`src/web/mobile/`、`src/web/load/` 的非測試檔案字串不含「等你決定」「等核准」「等你核准規格」；上述測試改斷言新字並通過；排序、筆數、連結的斷言照舊
  - _Requirements: 無。這一塊沒有驗收條件管它，依據是廠主對 #448 的回答「照建議」，見 design 第 11 節第 1 條_
  - _Boundary: 導覽、手機頁、讀取缺口的字_
  - 驗證站證據：決定頁、手機頁各錄一段，看得到新字

- [x] 3. 問號說明
- [x] 3.1 改寫 `CONTEXT.md`「這個產品」裡當狀態名用的「等廠主」
  - 逐句看：當狀態名用的，改成名詞表上的詞，意思與定義相同；描述動作的（例如「`fac-wont-do` 等廠主關掉」）照舊
  - 只動「這個產品」那一節，不動「工廠運作」
  - `blockHelp.test.ts` 的範例文字跟著改
  - 可觀察完成狀態：`CONTEXT.md`「這個產品」那一節沒有把「等廠主」當狀態名用的句子；`blockHelp.test.ts` 對照真實的 `CONTEXT.md`，解析出的區塊名單與換字之前相同；「工廠運作」那一節沒有任何改動
  - _Requirements: 2.1, 2.2, 2.3_
  - _Boundary: 問號說明_
  - 驗證站證據：開首頁區塊的問號，看得到改寫後的說明
