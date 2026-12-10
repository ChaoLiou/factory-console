# 實作任務 — factory-settings

順序：1 → 2、3 → 4 → 5 → 6。第 4 塊另外等 #665 合併（設定的入口）。

- [x] 1. 設定的讀與解讀
- [x] 1.1 型別與解讀函式
  - `src/shared/model.ts` 加 `GateSettings`、`EffectiveGates`；`src/server/settings/gates.ts` 解讀 `gates.json` 與 `factory.json`，含舊 `dispatch.autopilot` 對照、套餐比對、`always_stop`
  - 可觀察完成狀態：單元測試涵蓋有 gates 等於套餐、有 gates 不等於、缺格、不認得的值、舊 autopilot（`all`、標籤清單、`enabled` 假）、都沒有、`parallel` 缺或非整數、兩個檔任一讀失敗；程式碼裡找不到五格 id 或套餐 id 的字面值
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9_
  - _Boundary: 設定的讀與解讀_
- [x] 1.2 讀取來源與路由
  - `ReadSource` 加讀預設分支的兩個檔（含 sha），掛進既有讀取快取；`GET /api/settings`
  - 可觀察完成狀態：請求預算測試在檔沒變時兩個檔各 0 次完整讀取，超過寫死的上限就紅；`seed` 模式回得出 `GateSettings`
  - _偏離原計畫：規格寫「掛進既有讀取快取」。實際是 `ReadSource.readDefaultBranchFile(path, variant?)` 一個可省略的方法，路徑只收兩個固定值；分類快取層原樣轉給底下，檔沒變時 0 次完整讀取靠請求層的條件式請求（304）。seed 模式的 `variant` 取自網址參數 `?seed-factory=`，預設 `legacy`_
  - _Requirements: 1.1, 1.2_
  - _Boundary: 設定的讀與解讀_
- [x] 1.3 初始資料與預覽情境
  - `seed/factory/` 放 `gates.json` 與三種 `factory.json`（舊 autopilot、等於某套餐、不等於任何套餐）；`seed/issues.json` 加審查那一格是「停」的任務、帶套餐標籤的主任務與沿用它的子任務；`seed-verify` 檢查涵蓋；`.factory/contract.json` 的 `preview.scenarios` 登記三種情境與切換方式（網址參數選檔）
  - 可觀察完成狀態：`npm run seed:verify` 通過且在缺任何一種時變紅；`contract.json` 的 `preview.scenarios` 有三種 `factory.json` 的 `name`、`how`、`from`
  - 驗證：沒有可操作的畫面
  - _Requirements: 10.1, 10.2, 10.4_
  - _Boundary: 設定的讀與解讀_

- [x] 2. 寫入設定
- [x] 2.1 只改兩個欄位的純函式
  - `src/server/events/factoryJson.ts` 的 `patch(text, cells, parallel)`
  - 可觀察完成狀態：用 seed 的三種檔，改前改後除 `dispatch.gates` 與 `dispatch.parallel` 之外深度相等；寫的是五格不是套餐名；原檔無法無損來回時回失敗與原因；`dispatch.autopilot` 原樣保留
  - _偏離原計畫：設計寫「解析、改兩個欄位、再序列化」。實際是在原文上做文字層級替換，序列化會把行內物件與空行重排，違反「其餘逐字保留」。換完之後照設計重新解析、與「原檔只改兩欄」深度比對，不相等回失敗_
  - _Requirements: 4.2, 4.4_
  - _Boundary: 寫入設定_
- [x] 2.2 `commitFactoryJson` 事件與路由
  - 驗值、重讀比 sha、PUT 預設分支；路徑與分支寫死；`writer.ts` 開頭事件數改成十個（含 3 塊的兩個）
  - 可觀察完成狀態：測試涵蓋值不合法不送、格名不在 `gates.json` 不送、工人數量 0 與 33 與小數不送、sha 變了回「別人先改了」不送、沒憑證回「沒有憑證」、失敗回 GitHub 原文；測試斷言呼叫的路徑只有 `.factory/factory.json`、分支是預設分支、沒有開 PR
  - 驗證：沒有可操作的畫面
  - _偏離原計畫：規格寫 `writer.ts` 開頭事件數改成十個。第 3 塊的兩個事件還沒加，現在實際匯出八個；開頭寫「一共十個」並註明現在八個，匯出數的測試先斷言八個，第 3 塊加完再改成十個_
  - _偏離原計畫：路由是 `POST /api/settings`，掛進既有的 `ACTION_ROUTES`，沒憑證時由既有的 `route()` 擋下並回「沒有憑證，按鈕不會送出」_
  - _Requirements: 2.1, 2.3, 4.1, 4.3, 4.6, 4.7, 4.9, 4.10_
  - _Boundary: 寫入設定_

- [ ] 3. 單一任務的套餐與看過了
- [ ] 3.1 標籤事件與建任務帶標籤
  - `setGateLabel`、`markReviewed`；`createTask` 加選填 `labels`，只收 `gates.json` 的四個套餐標籤
  - 可觀察完成狀態：測試涵蓋換套餐後任務同時只帶一個、照預設只撕不貼、已關掉的任務拒絕、`markReviewed` 只貼 `reviewed_label` 不動狀態標籤且已帶時不重貼、`createTask` 帶其他標籤被拒、不帶時不帶任何標籤
  - 驗證：沒有可操作的畫面
  - _Requirements: 6.2, 6.3, 6.4, 6.6, 6.7, 7.4, 7.5, 8.2, 8.5_
  - _Boundary: 單一任務的套餐與看過了_
- [ ] 3.2 實際生效的五格、改鬆判斷、待決定判法
  - `src/server/settings/effective.ts`、`src/shared/` 的 `isLoosening`、`src/web/decide/queue.ts`
  - 可觀察完成狀態：測試涵蓋來源三種（自己、沿用主任務、預設）與同時帶兩個套餐標籤；`isLoosening` 表格測試含只改嚴、只改工人數、單一任務與新任務以實際生效為準；待決定在 review 停／自動 × clean／flagged × 有無 `reviewed_label` 的每一種組合都符合 R8.1、8.3、8.4
  - 驗證：沒有可操作的畫面
  - _Requirements: 5.1, 5.6, 5.8, 6.1, 6.5, 8.1, 8.3, 8.4_
  - _Boundary: 單一任務的套餐與看過了_

- [x] 4. 設定畫面與嚴重性提醒
- [x] 4.1 嚴重性提醒元件
  - `LoosenDialog`：只列被放掉的格，每格代價文字，照樣停的項目取自 `always_stop`
  - 可觀察完成狀態：元件測試涵蓋只列放掉的格、規格三格同一句、審查與證據各一句、按「我了解」才呼叫送出、取消與 Esc 不送出、改嚴時不出現
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7_
  - _Boundary: 設定畫面與嚴重性提醒_
- [x] 4.2 設定內容
  - 放進 #665 留的位置；最大工人數量欄、套餐按鈕、五格各一列、舊 autopilot 提示、「下一次排任務起生效」、沒有改動與讀不懂時儲存灰掉
  - _偏離原計畫：規格寫「三種預覽情境都畫得出來」靠元件測試涵蓋。實際元件測試用注入的 `GateSettings` 涵蓋 legacy、等於套餐、自訂，沒有逐一讀 seed 的三種檔；seed 的三種檔由 1.3 的 `seed:verify` 守。設定列放在 `SettingsMenu` 浮層的第二列「工廠」，所以 `SettingsMenu.test` 與 `TopBar.test` 各改了一處（列數、打開設定會讀一次 `/api/settings`）_
  - 可觀察完成狀態：元件測試涵蓋選套餐只填格不送出、改一格後重新判斷套餐或變自訂、`parallel` 為 null 寫「沒有設定」且不填數字、讀失敗寫原因且不開放儲存、讀不懂的格不開放儲存、工人數量非法時欄位旁有原因、成功文字不含「馬上生效」、失敗不顯示成功、「別人先改了」時重讀顯示；三種預覽情境都畫得出來；驗證站證據：錄到三種 `factory.json` 情境、改鬆跳提醒、`seed` 模式按儲存寫明沒有憑證
  - _Requirements: 2.2, 2.4, 3.1, 3.2, 3.3, 3.4, 4.3, 4.5, 4.6, 4.7, 4.8, 10.3_
  - _Boundary: 設定畫面與嚴重性提醒_

- [ ] 5. 任務頁、新任務視窗、決定頁
- [ ] 5.1 任務頁套餐卡
  - `GateCard`：顯示實際生效的五格與來源，四顆套餐加「照預設」；子任務沿用時與已關任務不給改
  - 可觀察完成狀態：元件測試涵蓋三種來源的文字、子任務沿用時沒有可按的鈕、已關的任務沒有可按的鈕、選比現在鬆的套餐先跳提醒、失敗不顯示成功；驗證站證據：錄到主任務與沿用它的子任務兩頁
  - _Requirements: 5.8, 6.1, 6.2, 6.3, 6.5, 6.6, 6.7_
  - _Boundary: 任務頁、新任務視窗、決定頁_
- [ ] 5.2 新任務視窗
  - 加「照預設／這筆另外設」與「會原樣送出，之後由工人整理」
  - 可觀察完成狀態：元件測試涵蓋預設選「照預設」並寫出預設的名字、另外設時只能選四個套餐、送出時另外設帶套餐標籤且不帶狀態標籤、照預設不帶任何標籤、比預設鬆時先跳提醒
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_
  - _Boundary: 任務頁、新任務視窗、決定頁_
- [ ] 5.3 決定頁「看過了」
  - 風險說明下面一顆鈕與說明
  - 可觀察完成狀態：元件測試涵蓋 review 停且沒有 `reviewed_label` 時出現、已帶時不出現、自動時不出現、說明文字寫出貼什麼與「派工下一次排任務時派驗證站」、一次按只作用一筆、失敗不顯示成功；驗證站證據：預覽裡那筆審查停的任務出現在待決定並錄到「看過了」
  - _Requirements: 8.1, 8.2, 8.3, 8.5, 8.6, 8.7_
  - _Boundary: 任務頁、新任務視窗、決定頁_

- [ ] 6. 白話規格
- [ ] 6.1 `SPEC.md` 與 `docs/tech-spec.md`
  - `SPEC.md`「不做的事」那一條改成 R9.1 的字，核心能力加一條；`docs/tech-spec.md` 資料模型表加 `GateSettings`
  - 可觀察完成狀態：`SPEC.md` 的不變量表與改之前逐字相同；「不做的事」與核心能力的文字等於 R9.1、9.2
  - 驗證：沒有可操作的畫面
  - _Requirements: 9.1, 9.2, 9.3_
  - _Boundary: 白話規格_
