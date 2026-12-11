# 實作任務 — subtask-of-parent

順序：標題與關係的算法 → 初始資料與名詞 → 首頁各處 → 任務頁與決定頁 → 手機版 → 已完成頁與鈴鐺。第一塊其他都等它；初始資料排在第一個要錄畫面的塊之前。

- [x] 1. 標題與關係的算法
- [x] 1.1 純函式 `subtaskView`
  - 新增 `src/shared/subtask.ts` 與 `subtask.test.ts`，介面照 `design.md` 6.1。
  - 可觀察完成狀態：單元測試涵蓋 6.1 那張表每一列：關係 loading、failed、no-credential、這一筆 unreadable、`parent` 為 null、`parent` 不在清單、`parent` 在清單；標題是 `foo-bar 第 12 塊：…`（全形與半形冒號各一）、不是這個格式、去掉後是空字串、只有代號沒有後文；`full` 永遠等於原標題；標題含 `<script>` 字樣時原樣回傳。
  - _偏離原計畫：design 6.1 的 `subtaskView` 第二參數只收陣列，但 8 節要求每秒重畫不掃清單。改成陣列或 `Map<number,string>` 都收，provider 傳 Map。`relations` 型別用 shared 已有的 `RelationsInput`（shared 不能 import 前端）。_
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9_
  - _Boundary: 標題與關係的算法_
- [x] 1.2 `SubtaskProvider`、`useSubtask`、`OfParent`
  - 新增 `src/web/relations/SubtaskContext.tsx`（provider 與兩種形式的 hook：整個 `Task`、只有編號與標題）與 `OfParent` 元件；`AppBody` 回傳外面包 provider。
  - provider 用 `useMemo` 建編號對標題的 Map，只在 `tasks` 或 `relations` 換了才重建。
  - 可觀察完成狀態：沒有 provider 時 `useSubtask` 回傳原標題、`of: null`，不丟錯；`OfParent` 的 `link={false}` 渲染 `<span class="of-parent">`、`link` 渲染連到 `#/task/N` 的 `<a>`，兩者都有字 `of #N`；測試證明清單與關係沒換時 Map 不重建，200 張卡重畫 10 次 `tasks.find` 呼叫 0 次。
  - _偏離原計畫：「兩種形式」的 hook 簽名都是 `{ number, title }`，整個 `Task` 與通知項目結構相同，所以只有一個 `useSubtask`。`AppBody` 用區域函式 `render` 包住原本各處的 return，外面包 provider，不重排縮排。_
  - _Requirements: 1.1, 1.9, 2.8, 6.7_
  - _Boundary: 標題與關係的算法_

- [x] 2. 初始資料與名詞
- [x] 2.1 `seed/issues.json` 補子任務各情況
  - 加合成的子任務與主任務：標題是 `<代號> 第 N 塊：…` 的、標題不是這個格式的、不是子任務的、標題只有代號沒有後文的。
  - 主任務標題很長；子任務標題很長且含沒有空格的長字串；主任務編號三位數與四位數各一。
  - 子任務散在產線圖各框、待決定（含一筆待決定的子任務）、已關掉（已完成頁）、有通知的關卡。
  - 可觀察完成狀態：`npm run seed:verify` 與 `seed-consistency.test.ts` 通過；一個測試從 `seed/issues.json` 數出上面每一種至少一筆；所有標題與編號都是合成的，沒有一筆與真實任務相同。
  - _偏離原計畫：`scripts/seed-verify.mjs` 要求每筆標題以「範例：」開頭，與子任務標題必須以英文代號開頭互斥。改成合成的子任務標題用 `demo-<名> 第 N 塊：` 也算合成，其餘照舊。新增的待決定與驗證關卡子任務（514、515、513）也補進 `seed/poll/clear.json`，並更新 `routes.tasks.test.ts` 的等廠主清單。_
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.7_
  - _Boundary: 初始資料與名詞_
- [x] 2.2 容許清單與名詞
  - 改 `.factory/contract.json` 的 `allowance`，加 `.of-parent` 並寫理由；`preview.scenarios` 不動（關係讀不到與沒有憑證用既有的）。改 `CONTEXT.md`「這個產品」那一節，加子任務編號旁 `of #N` 的詞條：是什麼、標題拿掉哪一段、什麼時候不寫。
  - 可觀察完成狀態：`contract.json` 的 `allowance` 多一條 `.of-parent` 且有 `why`；`contract.test.ts` 通過；`CONTEXT.md` 的「工廠運作」那一節與 `git diff origin/main` 相比沒有任何一行不同；新詞條只用「主任務」「子任務」，不用 `_避免_` 列的詞。
  - _Requirements: 7.6, 7.8, 8.1, 8.2, 8.3_
  - _Boundary: 初始資料與名詞_

- [x] 3. 首頁各處
- [x] 3.1 產線圖卡片、狀態卡、待決定列表、站的視窗與清單
  - 這幾處的編號那一行接不能點的 `OfParent`；標題單獨一行用 `shown`；`aria-label` 與 Tooltip 用原標題，並帶主任務編號與全名（讀不到全名只寫編號）。
  - `LineView.tsx`、`Waiting.tsx` 先確認它們是不是 Requirement 2 列的那四處；不是就不動，PR 內文「給其他任務」那一節寫出（`design.md` 第 11 節第 1 條）。
  - 可觀察完成狀態：元件測試：子任務卡片的編號那一行含 `of #M`、標題不含英文代號；非子任務與關係 loading 時照原標題；卡片的 `aria-label` 與提示含完整原標題；`of #M` 在卡片裡不是 `<a>`；`/api/relations` 與其他請求的次數與改之前相同（`home-request-budget.test.tsx` 通過）。
  - _偏離原計畫：站的視窗與清單的提示：視窗的卡原本沒有 title，只有子任務才加；清單的列原本就有。待決定列表的提示（`title`）原本只有等級名，子任務多帶原標題與主任務。`.mc-no` 仍是 Mantine `Code`，灰底與左右留白改由 `bg`、`px` prop 去掉，因為測試要求 `.mc-no` 規則裡沒有 `background` 與 `padding`，而既有測試要求它是 `Code`。_
  - _Requirements: 2.1, 2.3, 2.4, 2.8, 2.9, 6.1, 6.2, 6.3, 6.8, 6.9_
  - _Boundary: 首頁各處_
- [x] 3.2 小字樣式與卡片放不下
  - 改 `src/web/styles.css`：`.of-parent` 約 11px、灰色、細字、沒有底色；`.mc-no` 去灰底與左右留白；卡片放不下時藏起整個 `of #N`（寫法見 `design.md` 6.5）。
  - 可觀察完成狀態：`mapLayoutStyles.test.ts` 看得到 `.of-parent` 的 `font-size: 11px` 與無 `background`，`.mc-no` 沒有 `background` 與左右 padding；`.mc-age` 與 `.mc-no` 是 `flex: none`。
  - 驗證站證據：1440px 寬時審查關卡等 `2天` 的卡片放得下 `of #N`；1024px 寬時那一張藏起 `of #N`，編號與等待時間都在；停上去仍看得到主任務編號與全名；亮暗兩種色彩模式都看得清楚。
  - _Requirements: 2.2, 2.5, 2.6, 2.7, 6.7_
  - _Boundary: 首頁各處_

- [x] 4. 任務頁與決定頁
- [x] 4.1 標題行
  - `DetailPage.tsx` 的 `Top` 與 `decide/Header.tsx`：標題行寫 `#N 標題`，後面接 `<OfParent link showTitle>`；`title` 屬性放完整原標題；標題行不換行，主任務標題截斷。不動 `ParentLink` 與「關聯」區。
  - 可觀察完成狀態：元件測試：子任務的標題行含連到 `#/task/M` 的 `of #M 主任務標題`、標題不含英文代號、`title` 屬性是完整原標題；主任務全名讀不到時只寫 `of #M` 且仍是連結；非子任務與關係讀不到時標題行與改之前逐字相同；`ParentLink` 的既有測試不改就通過。
  - 驗證站證據：主任務標題很長時標題行不換行、不撐開；亮暗兩種色彩模式。
  - _偏離原計畫：標題行抽成 `src/web/relations/TitleLine.tsx`，任務頁與決定頁共用。`.of-parent` 本身的 11px 灰字樣式屬第 3 塊，這一塊只加 `.title-line` 的不換行與截斷規則。_
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_
  - _Boundary: 任務頁與決定頁_

- [x] 5. 手機版
- [x] 5.1 手機首頁、產線頁、已完成頁、回答畫面
  - `MobileHome`、`MobileAnswer`、`MobileLine`、`MobileDone`：編號後接不能點的 `OfParent`，標題用 `shown`；`mobile.css` 補 `.of-parent` 在窄螢幕換行不撐開。關係靠 context，不新增請求。
  - 可觀察完成狀態：元件測試：四處子任務都是 `#N of #M`、標題不含英文代號；關係 loading 時照原標題，卡片的種類、順序、「決定」與「回電腦做」與改之前相同；`mobile.test.tsx` 既有測試通過。
  - 驗證站證據：手機寬度下四處的子任務，標題與 `of #M` 換行不撐開版面。
  - _偏離原計畫：`MobileLine` 與 `MobileDone` 本身不渲染標題，它們放的是 `PipelineMap`／`StationList` 與 `History`，那幾處由第 3 塊與第 6 塊改。這一塊只改 `MobileHome`、`MobileAnswer` 與 `mobile.css`，另兩個檔案不動；產線頁與已完成頁的子任務要等第 3、6 塊合併才會顯示 `of #M`。_
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
  - _Boundary: 手機版_

- [x] 6. 已完成頁與鈴鐺
- [x] 6.1 已完成頁
  - `History.tsx`、`ThreadTable.tsx`、`Context.tsx`：編號後緊接 `OfParent`，標題用 `shown`。過濾、搜尋、分組、排序仍讀原標題。
  - 可觀察完成狀態：元件測試：已完成頁的子任務列含 `#N of #M` 與去代號的標題；搜尋「第 3 塊」仍命中那一列；分組與排序的既有測試（`threads.test.ts`、`filter.test.ts`、`history.test.tsx`）不改就通過；關係讀不到時照原標題。
  - _偏離原計畫：`History.tsx` 本身沒有改。它只有「關係讀不到」的平面清單會印標題，那時沒有 `of`、`shown` 等於原標題，改了也不變；有關係的路徑標題都在 `ThreadTable`、`Context`。`ThreadTable` 另匯出 `NumberOf`（編號加 `of`）給 `Context` 共用。_
  - _Requirements: 5.1, 5.3, 5.4, 5.5, 5.6_
  - _Boundary: 已完成頁與鈴鐺_
- [x] 6.2 鈴鐺清單與 `GateTip`
  - `Bell.tsx`、`GateTip.tsx`：用 `useSubtask` 的編號與標題形式，編號後緊接 `OfParent`，標題用 `shown`。`useGateWatch` 與 `desktop.ts`（桌面通知文字）不動。
  - 可觀察完成狀態：元件測試：鈴鐺清單與 `GateTip` 的子任務項目含 `#N of #M`、標題不含英文代號；標題是空字串仍寫「（沒有標題）」；關係 loading 時照原標題；`useGateWatch.test.tsx`、`Bell.test.tsx`、`GateTip.test.tsx` 既有測試通過。
  - _Requirements: 5.2, 5.3, 5.4_
  - _Boundary: 已完成頁與鈴鐺_
