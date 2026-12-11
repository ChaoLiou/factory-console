# 實作任務 — status-card-lines

- [ ] 1. 改名等待中
- [ ] 1.1 這個狀態的顯示字與常數換成「等待中」
  - 改 `PipelineMap.tsx` 框標題、`MapCard.tsx` 卡片與無障礙尾綴、`StateIcon.tsx` 與 `icons/index.ts` 的 holding 文字與無障礙名稱、`BlockedNow.tsx`、`relations/graph.ts` 的 `WAITING`、`relations/Blocked.tsx`、`StationDrawer.tsx`、`cardState.ts`、`classify.ts` 的顯示字與註解
  - 「在等 #N」改「等待中 #N」，「也在等 #N」改「也等待中 #N」，框標題改「待派工 N ・等待中 M」
  - 一般句子不改：`3 筆在等你`、`有工作在等 CPU`、`在等廠主`、`這筆現在不在等回答`
  - 可觀察完成狀態：範圍內的檔案用字面搜尋「在等」，剩下的每一處都是一般句子，PR 內文列出保留的幾處；相關元件測試與 `blockHelp.test.ts`、`statusHelp.test.ts` 的期待字都換成新字並通過
  - _Requirements: 2.1, 2.2, 2.3, 2.5, 2.6_
  - _Boundary: 改名等待中_
- [ ] 1.2 `CONTEXT.md` 與合約說明換字
  - `CONTEXT.md`「這個產品」那一節：名詞「在等」改「等待中」（含 `### 在等 (blocked)` 標題）、待派工卡與產線圖與關係圖的區塊說明跟著改
  - `.factory/contract.json` 的 `allowance` 裡 `.box-count` 的 `why` 文字換字，selector 與其他欄位不動
  - 可觀察完成狀態：`CONTEXT.md` 沒有當作狀態名的「在等」；`blockHelp.test.ts` 讀到的名詞是「等待中」且通過；`contract.json` 的 `.box-count` 一條只有 `why` 變了
  - _Requirements: 2.4_
  - _Boundary: 改名等待中_

- [ ] 2. 補充行
- [ ] 2.1 `computeCards` 算出補充行要的數字
  - `Card` 加 `severity`、`slow`、`blockedUnknown`、`anomalyReasons`，來源與邊界照 design 6.1
  - 異常原因的判法抽成共用函式，`anomalyReasons(task)` 與新計數用同一份
  - 可觀察完成狀態：`cells.test.ts` 證明重大＋重要＝`count`；進行中 `failed` 時 `slow` 是 `null`、沒有任務時是 0；一筆有兩個原因時兩個都計，總和大於 `count`；`blockedUnknown` 等於 `countsOf(...).unknown`
  - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.7, 1.10, 1.12_
  - _Boundary: 補充行_
- [ ] 2.2 `StatusCard` 在筆數下方畫補充行
  - 五張卡一致的一行，只寫數字不寫「筆」；筆數右邊的「・在等」「・關係還沒讀」拿掉；待決定卡的 `handling` 區塊不動
  - 異常卡沒有任務時不寫；進行中讀取失敗不寫；待派工關係還沒讀只寫「關係還沒讀」
  - `styles.css` 加補充行樣式
  - 可觀察完成狀態：元件測試看到「重大 N・重要 M」「比平常久 K」「等待中 M」（有未知時「等待中 M・關聯未知 U」）「多狀態 A・多PR B・例外 C」；0 也寫（異常除外）；筆數右邊沒有等待中；待決定卡的那一行與改前相同；驗證站證據：首頁五張卡一般量與極端量各一張截圖
  - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 1.13_
  - _Boundary: 補充行_

- [x] 3. 輪播兩筆
- [x] 3.1 `useCarousel` 一次進兩格
  - `step` 加 2，超過回 0；回傳 `span`；三筆以上才輪播；位置跟著第一筆的編號走
  - 可觀察完成狀態：單元測試七筆時第一筆位置依序是 0、2、4、6 再回 0，`span` 最後是 1；兩筆時不輪播；資料更新後第一筆編號還在就不跳回第一組；`reduced` 時不自動輪播
  - _Requirements: 3.1, 3.4, 3.5, 3.6, 3.7_
  - _Boundary: 輪播兩筆_
- [x] 3.2 `StatusCard` 下段畫兩列
  - 下段固定兩列高，最後一組只有一筆時第二列留空；位置寫「1–2/7」、最後一組寫「7/7」、不到三筆不寫；`reduced` 時位置與「›」是換下一組的按鈕；群組的無障礙名稱寫範圍
  - 可觀察完成狀態：元件測試七筆依序看到「1–2/7」「3–4/7」「5–6/7」「7/7」；最後一組第二列存在且是空的；請求預算測試：三張卡輪播 20 秒，`fetch` 與檔案讀取次數是 0；驗證站證據：七筆那張卡輪播兩組的錄影，與單筆、兩筆的截圖，卡片高度不變
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_
  - _Boundary: 輪播兩筆_

## 跟別的規格重疊

| 規格 | 加的是同一個東西嗎 | 怎麼辦 |
|---|---|---|
| #974 | 不是，只是改同一個檔案：`StatusCard.tsx`、`cells.ts`、`CONTEXT.md` | 不用等 |
| #734 | 不是，只是改同一個檔案：`styles.css`、`contract.json` | 不用等 |
| #868 | 不是，只是改同一個檔案：`styles.css`、`contract.json` | 不用等 |
| #925 | 不是，只是改同一個檔案：`contract.json` | 不用等 |
