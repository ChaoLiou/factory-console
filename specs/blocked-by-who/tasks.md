# 實作任務 — blocked-by-who

來源任務：#506。requirements 與 design 已核准。

六個 Boundary，各自一筆子任務。順序：1、2 先（互不依賴），3 在 1、2 之後，4、5、6 在 3 之後。

**每一塊共通的完成狀態**（Requirement 8，不另開一塊）：合併前 `npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 都通過；不新增 API 路由與按鈕；不寫 GitHub 的關係與標籤；回應的 `Content-Security-Policy` 仍是 `default-src 'self'`。_Requirements: 8.1 至 8.7_

沒有二進位檔、沒有改 `.factory/` 與 `fac-*`、沒有改工廠自己的零件。有畫面的三塊（4、5、6）的真瀏覽器完成狀態寫成驗證站證據。

- [x] 1. 在等的判斷
- [x] 1.1 型別與 `relate` 保留不在清單的擋住者
  - `src/shared/model.ts`：`Relations` 加 `blocked_by_unlisted: number[]`；`Place` 加 `blocker_station: boolean`、`stopped_from`（型別先加，預設 `false` 與 `null`，Boundary 2 才算值）
  - `src/server/relations/relate.ts`：同 repo 的擋住者不在已載入清單時，放進 `blocked_by_unlisted`；`status` 不是 `ok` 時一律空陣列
  - `src/web/relations/useRelations.ts`：`empty` 補新欄位；既有測試補欄位
  - 可觀察完成狀態：`relate` 的測試有一筆「擋住者不在清單」，結果的 `blocked_by_unlisted` 含它的編號，而 `blocked_by` 不含；`status` 為 `failed` 或 `no-credential` 時該欄是空陣列；`npm test` 與 `npm run build` 通過
  - _Requirements: 2.6, 1.8_
  - _Boundary: 在等的判斷_
- [x] 1.2 `Place.blocker_station`
  - `src/server/line/place.ts`：實作站為真；規格站看 `spec.json` 的 `phase`，與派工的 `spec_reads_code` 同一張表；其他站為假
  - 可觀察完成狀態：`derivePlace` 的測試涵蓋實作、規格 requirements、規格 implementing、非實作站四種輸入，`blocker_station` 依序為真、假、真、假（規格各 `phase` 對照 `spec_reads_code` 的三條判斷）
  - _偏離原計畫：完成狀態寫「規格 requirements 假、規格 implementing 真」，與同一行括號的「對照 `spec_reads_code`」互相矛盾。`dispatch.py` 的 `spec_reads_code` 是 `implementing`、`done` 為假，`initialized` 或空看 `preapproved`，其餘（design 起）為真。照 `dispatch.py` 做；測試涵蓋 initialized、預先核准、design-generated、implementing、done、沒有 spec.json 六種_
  - _Requirements: 1.6, 1.7_
  - _Boundary: 在等的判斷_
- [x] 1.3 `waitingOn` 與情況表
  - 新增 `src/shared/waiting-on.ts`：輸出 `free`、`waiting`、`unknown`、`pending`，規則照 design 6.1
  - 新增 `src/shared/waiting-on.test.ts`：情況表含自己擋、主任務擋、擋住者已關、兩者重疊、擋住者不在清單、讀不到、規格 requirements、規格 implementing、非實作站、擋住者是自己、擋住者重複、主任務自己是擋住者、關係還沒讀到、沒有憑證
  - 可觀察完成狀態：上述每一種情況各有一個測試；只有 `place.state === "queued"` 的任務會被分類；擋住者重複時 `blockers` 只有一筆；`blocker_station` 為假時永遠 `free`；`phase` 為 `loading` 時是 `pending`，`failed` 或 `no-credential` 時是 `unknown`
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.7, 1.8, 2.7, 7.1, 7.2, 7.3_
  - _Boundary: 在等的判斷_
- [x] 1.4 對照派工的測試
  - 新增 `src/shared/waiting-on.dispatch.test.ts`：讀 `.factory/dispatch.py` 的 `WAIT_FOR_BLOCKERS` 與 `spec_reads_code`，與 `place.ts` 用的常數比對
  - 可觀察完成狀態：測試通過；把比對的一側改掉（測試裡用一份改過的假內容）就紅；`dispatch.py` 的寫法取不出來時，測試紅並寫明「派工的規則改了，要對照更新」，不默默通過
  - _Requirements: 1.9_
  - _Boundary: 在等的判斷_
  - 驗證：沒有可操作的畫面。證據指向測試

- [x] 2. 待裁決的來源
- [x] 2.1 `Place.stopped_from`
  - `src/server/line/place.ts` 的 `derivePlace`：照 design 6.2 的四條順序，用 `PlaceInput` 已有的 `line`、`table`，不新增輸入
  - _偏離原計畫：第 3 條用 `table.nodeOf` 只認站，不用 `labelStation`。`labelStation` 把待補充等停靠點歸到分辨，與同一條「待補充得來源不明」互相矛盾，照完成狀態的字做。_
  - _型別 `Place.stopped_from` 由這一塊補上（第 1 塊還沒合併），`blocker_station` 不在這一塊。_
  - 可觀察完成狀態：測試涵蓋四種：`box` 不是待裁決得 `null`；「上線」站走過得上線；`line.previous_state` 對得到一站得那一站；沒有上一個標籤、上一個標籤是狀態表外的、或屬於不屬任何站的（如待補充）得「來源不明」。上線站停下、上一個標籤是 `fac-evidence` 的那一筆，結果是上線，不是驗證。來源的字不含任務標題、內文、留言
  - _Requirements: 3.1, 3.2, 3.7, 7.4_
  - _Boundary: 待裁決的來源_
  - 驗證：沒有可操作的畫面。證據指向測試

- [x] 3. 初始資料
- [x] 3.1 `seed/` 補情況，`seed:verify` 檢查
  - `seed/issues.json`：補合成任務，涵蓋在等（自己擋、主任務擋、多個擋住者、很多個擋住者、擋住者不在清單裡）、待派工（擋住者已關、沒有擋住者）、待裁決（來源上線、來源分辨、讀不出來源）、標題很長含沒有空格的長字串、一筆 `relations_fail`；在等的任務多到一個框出現「＋N」
  - `seed/pulls.json`：補一筆已合併的 PR，給上線來源
  - `scripts/seed-verify.mjs`：加檢查，上面每一種情況都有
  - 全部合成，不從真實任務複製。既有測試從 `seed/` 讀，不寫死筆數；補了資料之後既有測試仍通過
  - 可觀察完成狀態：`npm run seed:verify` 通過，而且把任一種情況從 `seed/` 拿掉它就失敗並指出缺哪一種；`npm test` 通過；`CONSOLE_SOURCE=seed` 時不呼叫 GitHub
  - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7_
  - _Boundary: 初始資料_
  - _偏離原計畫：「一筆 `relations_fail`」沒有新增。`seed/` 已有一筆（#167，在審查關卡），而既有的 `seed.test.ts` 要求恰好一筆、`seed-verify` 要求它只能在關卡上，新增一筆放在實作框要放寬這兩條。`seed:verify` 只檢查那一筆還在。_
  - _偏離原計畫：#308（驗證後停在待裁決）、#310（沒有上一個標籤）本身是表外的路，既有的 `seed-verify.test.mjs`「沒有走過表外的路」測試改成一併拿掉它們；`seed/poll/clear.json` 補 #308、#309、#310，套用後待決定才是 0 筆；`routes.tasks.test.ts` 的等廠主編號清單補這三筆。_
  - 驗證：沒有可操作的畫面。新資料在 Boundary 4、5、6 才看得到，證據指向 `seed:verify`
- [x] 3.2 預覽的證據比對容許清單
  - 畫面上本來就會變的區域（筆數、時間）列進容許清單，沿用現有的清單檔
  - 可觀察完成狀態：容許清單含新增的筆數區域；沒有為了通過而放寬既有項目
  - _Requirements: 9.8_
  - _Boundary: 初始資料_

- [x] 4. 產線圖與數字
- [x] 4.1 `classifyQueued` 與狀態五格、區塊說明、名詞
  - 新增前端 `classifyQueued(tasks, relationsState)`，回每一筆的種類；`PipelineMap.tsx` 與 `src/web/standing/cells.ts` 都呼叫它，不各自過濾
  - `cells.ts`、`StatusRow.tsx`：待派工只算 `free`；副標只在 `free` 的任務取等最久；沒有待派工而有在等時寫 0 筆、副標留空
  - `src/server/glossary/blockHelp.ts`、`CONTEXT.md`「這個產品」那一節：補「在等」「來源」「停在這裡」，寫明待派工不含在等、在等與來源怎麼判；不改「工廠運作」那一節
  - 可觀察完成狀態：測試：五格待派工等於產線圖各框待派工筆數總和，且不含在等與不知道在不在等；沒有待派工而有在等時為 0 筆且副標空；`blockHelp` 的文字提到「待派工不含在等」，而畫面沒有的東西不出現在說明裡；關係重讀成功後各處筆數一起更新
  - _偏離原計畫：`App.tsx` 沒改。它本來就把 `relations` 傳給 `Home`，`Home` 再交給 `PipelineMap` 與 `StatusRow`。_
  - _偏離原計畫：區塊說明的文字來自 `CONTEXT.md`（`blockHelp.ts` 只負責讀它），所以 `blockHelp.ts` 沒改，改的是 `CONTEXT.md` 的「狀態」「產線圖」兩段與三個名詞。_
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_
  - _Boundary: 產線圖與數字_
- [x] 4.2 產線圖：在等與待派工分開
  - `PipelineMap.tsx`、`MapCard.tsx`、`layout.ts`：待派工在前、在等在後，各自依編號；框標題寫「待派工 N ・在等 M」，M 為 0 不寫圖示與筆數
  - `src/web/icons/index.ts`、`StateIcon.tsx`：新增在等的圖示
  - 卡片寫「在等 #N」，全部擋住者列出，編號是連結，點了開那一筆任務的畫面；擋住者不在清單照樣寫編號；太多或太長時卡片內換行或收成「＋N」；「不知道在不在等」「關係還沒讀」「關係讀不到」「沒有憑證，讀不到關係」各有文字；標題當純文字；圖示與文字都有，不只靠顏色；新增的標題由主標題與副標題兩行組成
  - `src/web/styles.css` 補樣式，亮暗兩色
  - 可觀察完成狀態：元件測試：標題為「待派工 2 ・在等 3」的框；在等卡片含圖示與「在等 #N」文字；沒有在等的框沒有圖示與筆數；擋住者六個時出現「＋N」；含 `<b>` 的標題顯示為字面；不知道、還沒讀、失敗、沒有憑證四種各有對應文字；空的、一筆、很多筆三種都能畫
  - 驗證站證據：產線圖錄到一般、很多在等、很長的標題、關係讀不到四種情況，亮暗兩色
  - _偏離原計畫：框內順序寫「待派工在前、在等在後，各自依編號」。照做會改掉既有的框內順序（等級先、再編號），既有測試與換框閃動的比對都依它。改成只把在等的往後放，其他維持原順序。_
  - _偏離原計畫：在等的卡片外層是 `div`，不是 `<a>`。擋住者的編號是連結，連結不能套連結；主體（編號、標題）仍是連到這一筆的連結。_
  - _偏離原計畫：沒有任務的框不畫展開鈕（原本有任務才有，這一塊讓「只有停在這裡的框」也畫成完整的框，所以要明講）。`useMoveFlash`、`moves.ts` 多收一個 `kinds`，換框閃動的「看不看得到」才會與畫的順序一致。_
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11, 7.1, 7.2, 7.3, 7.5, 8.8, 8.9_
  - _Boundary: 產線圖與數字_
- [x] 4.3 產線圖：待裁決標來源、「N 筆停在這裡」
  - 待裁決卡片多一行來源，只用固定站名與「來源不明」；卡片只畫一次，仍在待裁決框
  - 新增 `src/web/map/StationNote.tsx`：來源站的框寫「N 筆停在這裡」，點開列出是哪幾筆（編號與標題，純文字）並連到各自的畫面；N 為 0 不顯示
  - `App.tsx`、`Home.tsx`：把關係交給產線圖與五格
  - 可觀察完成狀態：元件測試：來源上線的待裁決任務，上線框寫「1 筆停在這裡」而待裁決框有它的卡片，其他框沒有重複的卡；來源不明的卡片寫「來源不明」；點「N 筆停在這裡」列出對應編號與連結；N 為 0 時不顯示；關係讀不到時來源照樣顯示
  - 驗證站證據：產線圖錄到「N 筆停在這裡」點開，與八筆停在上線的情況
  - _偏離原計畫：有「N 筆停在這裡」的框，即使沒有任務也不縮成 40px 直欄（放不下那一行），畫成完整的框、標題寫「0 筆」。既有 `Home.test.tsx` 兩條「上線是空的」的假設跟著改：上線有 seed 的待裁決任務以它為來源。_
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 7.4, 8.2, 8.3_
  - _Boundary: 產線圖與數字_

- [x] 5. 詳細頁
- [x] 5.1 「目前」區的擋住者與來源
  - `src/web/detail/Now.tsx`：在 `data-block="now"` 區句子之後多一段；在等時寫每一個擋住者的編號（連到 `#/task/<N>`）與現在所在的站，主任務掛的標明；所在站讀不到寫「所在站讀不到」；待裁決時寫來源；不知道在不在等寫「讀不到擋住者，不知道在不在等」；沒有在等也不在待裁決整段不畫
  - `DetailPage.tsx`、`App.tsx`：把關係交給「目前」區，不新增請求；不新增按鈕
  - 可觀察完成狀態：元件測試：自己擋、主任務擋（標「主任務掛的」）、擋住者所在站讀不到、待裁決有來源、不知道在不在等、什麼都沒有（整段不存在）六種情況；頁面上按鈕數與改動前相同；擋住者編號的連結指向 `#/task/<N>`
  - 驗證站證據：詳細頁錄到在等（含主任務掛的）與待裁決兩種，亮暗兩色
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 7.2, 7.3, 7.5_
  - _Boundary: 詳細頁_
  - _偏離原計畫：`Now` 只在決定頁、只對待決定的任務畫，詳細頁沒有「目前」區，`detail.test.tsx` 也斷言詳細頁不含 `data-block="now"`。廠主選 A（#522 留言）：詳細頁新增唯讀的 `BlockedNow`（`data-block="blocked"`，標題「目前」），含在等與來源，不用 `Now`、不加按鈕。待裁決的來源另補在決定頁 `Now` 的待裁決那一框。_

- [x] 6. 手機首頁
- [x] 6.1 待裁決卡片多一行來源
  - _偏離原計畫：電腦版來源的字串對照（4.3）還沒進 main，所以把對照放進共用的 `src/web/stoppedFrom.ts`，手機先用；4.3 要改用同一個函式，不要另寫_
  - `src/web/mobile/MobileHome.tsx`、`mobile.css`：待裁決卡片多一行來源，與電腦版同一個字串對照；讀不出來源寫「來源不明」；標題與來源在窄螢幕換行，不撐開版面
  - 不新增列出在等任務的區塊；卡片種類、順序、「決定」「回電腦做」不動
  - 可觀察完成狀態：元件測試：待裁決卡片含來源那一行，字與電腦版一致；來源不明時寫「來源不明」；沒有「在等」的區塊；`waitingCards` 的種類與順序與改動前相同；很長的標題與來源在窄寬度不產生橫向捲動
  - 驗證站證據：手機寬度的首頁錄到來源上線、來源分辨、來源不明三種卡片
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_
  - _Boundary: 手機首頁_
