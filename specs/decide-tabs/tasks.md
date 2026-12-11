# 實作任務 — decide-tabs

- [x] 1. 名字與說明
- [x] 1.1 三段改名，一處定義
  - `src/web/state/AutoMark.tsx` 的 `HANDLING_NAME`、`SECTIONS` 改成親自決定、待開工、自動決定
  - `StatusCard.tsx`、`cells.ts`：待決定卡上段與輪播標記換字
  - `src/web/notify/title.ts`、`desktop.ts`、`GateTip.tsx`：換字，GateTip 現在沒有標記就不新增
  - `CONTEXT.md` 待決定區塊與狀態卡說明換字；`scripts/seed-verify.mjs` 的舊字換字
  - 可觀察完成狀態：測試掃 `src/web`（非測試檔）、`CONTEXT.md`、`scripts/seed-verify.mjs`，找不到「要你介入」「代處理」「等你說開始」「不用管」；分頁標題是「(親自決定 N・待開工 M・自動決定 K) Fac Console」；桌面通知單筆標題與多筆內文標「（自動決定）」
  - _Requirements: 1.1, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_
  - _Boundary: 名字與說明_
- [x] 1.2 卡上那一句換字
  - `noteText` 照 design 6.1 的表；`PARKED_NOTE` 拿掉；待開工的卡不畫那一句，也不畫空的 `<p>`
  - 自動決定那一句寫「停在<關卡>，等派工」
  - 可觀察完成狀態：單元測試涵蓋 design 6.1 表的每一列與五種關卡；異常三句的鍵與 `src/server/line/waiting.ts` 的整句相同，server 改字時測試紅；待開工的卡沒有 `waiting-what` 內容；標題很長時那一句仍完整；決定頁頭與手機首頁用同一份字
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 2.6_
  - _Boundary: 名字與說明_
  - _偏離原計畫：design 6.1 寫「對照表以 `waiting.ts` 整句為鍵」，但 `statusHelp.test.ts` 不准前端原始碼出現縮寫的意思字。廠主裁決（#978）：前端不放意思的字，改成取 server 送來整句最外層全形括號裡的字（`anomalyNote`），開頭是「異常：」而形狀對不上時顯示整句。`ANOMALY_NOTE` 對照表拿掉；測試改成拿 `anomalyWaitingItems` 的整句驗證取出的字。_

- [x] 2. tab
- [x] 2.1 新增 `HandlingTabs`
  - `src/web/state/HandlingTabs.tsx`：tab 列、tabpanel、選中 state、鍵盤
  - 樣式放 `src/web/styles.css` 與 `src/web/mobile/mobile.css`
  - 可觀察完成狀態：元件測試——預設選中親自決定；0 筆的 tab 在而且筆數寫 0；點 tab 只列那一段、順序同 `groupWaiting`；選中 0 筆寫「0 筆」；重新給 groups 後選中不變；選中者 `aria-selected="true"`；左右鍵、Home、End 可切換
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.7_
  - _Boundary: tab_
- [x] 2.2 待決定那一區與手機首頁改用它
  - `WaitingList.tsx`、`MobileHome.tsx` 把三個 `SectionHead` 換成 `HandlingTabs`；沒有任何待決定時照現在寫「沒有」、不畫 tab
  - 沒有人用的 `SectionHead` 與 `.handling-sec` 樣式清掉；`data-handling-group`、`data-handling-of` 保留
  - 請求預算測試：渲染兩處、切換三個 tab、跑 3 輪輪詢，新增 `fetch` 次數為 0
  - 可觀察完成狀態：兩處測試都看到 tab 而不是三段標題；合計 0 筆時只有「沒有」、沒有 tablist；請求預算測試綠
  - _Requirements: 1.1, 1.6, 6.1, 6.2, 6.3, 6.4_
  - _Boundary: tab_
  - 驗證站證據：桌面首頁右欄切換三個 tab、手機首頁切換三個 tab

- [x] 3. 框名 icon
- [x] 3.1 卡上框名前加 icon
  - `src/web/icons/index.ts` 新增 `CardBoxIcon`：同 `BoxIcon`，三個關卡改用規格、審查、驗證的 icon
  - `WaitingList.tsx` 卡頭框名前畫 icon（`aria-hidden`）
  - 可觀察完成狀態：測試——每個 `Box` 在 `CardBoxIcon` 都有值；三個關卡的值等於 `BoxIcon` 的規格、審查、驗證；`BoxIcon` 三個關卡仍是旗子；卡頭 icon 之後框名文字還在
  - _Requirements: 3.1, 3.2, 3.3, 3.4_
  - _Boundary: 框名 icon_
  - 驗證站證據：桌面首頁右欄至少一張關卡卡與一張一般卡，icon 在框名前面

- [x] 4. 關聯那一行
- [x] 4.1 `relationLine` 換字
  - 只回「擋住 #A #B」、空字串或「擋誰未知」；`關聯 N 筆` 拿掉
  - 可觀察完成狀態：單元測試——擋住兩筆回「擋住 #A #B」；沒擋住回空字串；沒給關係、讀取中、讀不到、沒有憑證都回「擋誰未知」；任何情況輸出都不含「關聯」；沒擋住時卡上「決定」連結仍在右邊
  - _Requirements: 5.1, 5.2, 5.3, 5.4_
  - _Boundary: 關聯那一行_

## 跟別的規格重疊

| 規格 | 加的是同一個東西嗎 | 怎麼辦 |
|---|---|---|
| #734 usage-timeline | 不是，只是改同一個檔案：`src/web/styles.css`、`scripts/seed-verify.mjs` | 不用等 |
| #868 usage-monitor-report | 不是，只是改同一個檔案：`src/web/styles.css`、`scripts/seed-verify.mjs` | 不用等 |

子任務順序：第 2 塊等第 1 塊；第 3 塊等第 2 塊（同改 `WaitingList.tsx`）；第 4 塊不用等。
