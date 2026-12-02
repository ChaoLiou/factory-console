# 需求文件 — console

來源任務：#2。這是第二版。第一版被廠主退回，退回的原話與六題答案在 #2 的留言。

## 專案描述

廠主要一個在自己筆電上用瀏覽器打開的控制台。它讓廠主在一個地方看懂工廠的狀態，並在關卡上做決定。

畫面的主體是一筆一筆任務的產品產線。廠主一眼看出一筆任務現在在哪一站、走過哪幾站、走了哪條路。沒走的站與沒走的路是灰的。走過的、沒走的，每一站都點得開看更多。第一版的原則是**全部顯示**。先完全透明，之後廠主再決定哪些留、哪些隱藏。

只有本來就屬於廠主的動作有按鈕。除了「跑派工」，每一個按鈕都落成一個 GitHub 事件。控制台自己不存狀態。它的工作是讓「看」變便宜，不是讓「按通過」變便宜。

控制台看哪一個 repo 是一個設定。第一版指向這個 repo 自己。之後會拿去看別的工廠。

## 範圍界定

**本次範圍包含：**
- 一個設定，指定控制台看哪一個 repo
- 每一筆任務一條產品產線：現在在哪一站、走過哪幾站、走了哪條路
- 每一站都點得開，顯示那一站的全部資訊
- 「等廠主」的任務另外列出來
- 讀規格站產出的 `specs/<feature>/` 底下的檔案，並在控制台上修改
- 入口：開新任務
- 分辨：回答提問、改判，改判包含類型標籤
- 規格：三道各自核准或退回
- 審查：看風險說明、讀 diff、送 PR review
- 驗證：看證據、合併 PR
- 任何一筆任務退回上一個標籤
- 一顆「跑派工」

**本次範圍不包含（相鄰但不擁有）：**
- 外迴圈提案的點頭與拒絕：廠主決定第一版不做。提案放哪、落成什麼事件都還沒定，另開任務
- 隱藏資訊的開關：廠主要先看到全部，再決定隱藏哪些。那是下一筆任務
- 對單一站直接起工人：廠主原話說「要重跑就把任務退回上一個標籤，不要直接叫工人」
- 批次核准、一鍵全部通過：廠主原話明文禁止。它讓「按通過」變便宜
- 控制台自己的資料庫或快取檔：白話規格定位寫明它不是第二個狀態來源
- 同時看兩個以上的 repo：廠主說「現在是看自己這個 repo」。換 repo 靠改設定
- 登入：建廠第 3 題答「不用」。只有廠主會用，而且它綁 `127.0.0.1`
- 對外的網址與部署：生產是廠主的筆電。部署方式是技術規格的事
- 改 `fac-*` skill 或標籤名稱：它們是工廠基礎設施，從腳手架來
- 產出證據、風險說明、動作紀錄：那是驗證站、審查站與工人執行層的事。控制台只顯示
- 改 `spec.json` 以外的工廠宣告（`.factory/` 底下）：它們決定工廠怎麼跑，改它們是一筆任務，不是一顆按鈕

## Requirement 1: 只在廠主的筆電上打開

**User Story:** 身為廠主，我希望控制台只在我的筆電上打得開，以便它帶著我的 GitHub 憑證也不會被別人用。

#### Acceptance Criteria

1. The 控制台 shall 只在 `127.0.0.1` 上接受連線。
2. The 控制台 shall 不要求登入。

## Requirement 2: 前端不持有憑證

**User Story:** 身為廠主，我希望我的 GitHub 憑證只留在 server 端，以便瀏覽器裡的任何程式都拿不到它。

#### Acceptance Criteria

1. The 控制台 shall 只在 server 端持有廠主的 GitHub 憑證。
2. The 控制台的前端 shall 不持有任何 GitHub 憑證。
3. The 控制台 shall 不把 GitHub 憑證寫進 `localStorage`。
4. The 控制台 shall 以廠主的 GitHub 身分送出每一個 GitHub 事件。
5. If server 端沒有 GitHub 憑證, then the 控制台 shall 照樣畫出全部畫面。
6. If server 端沒有 GitHub 憑證, then the 控制台 shall 在畫面上標明「沒有憑證，按鈕不會送出」。

第 5、6 條是為了預覽。預覽不帶權杖，驗證站要錄得到畫面。

## Requirement 3: 看哪一個 repo 是一個設定

**User Story:** 身為廠主，我希望用一個設定指定控制台看哪一個 repo，以便之後拿它去看別的工廠。

#### Acceptance Criteria

1. The 控制台 shall 從一個設定讀出它看的 repo。
2. If 設定沒有指定 repo, then the 控制台 shall 看它自己所在的這個 repo。
3. The 控制台 shall 在每一頁顯示它現在看的是哪一個 repo。
4. The 控制台 shall 讓每一個 GitHub 事件只送往設定指定的那一個 repo。

## Requirement 4: 控制台不存狀態

**User Story:** 身為廠主，我希望控制台顯示的一律是 GitHub 與 repo 上的狀態，以便工廠只有一個狀態來源。

#### Acceptance Criteria

1. The 控制台 shall 從 GitHub 與 repo 讀出它顯示的每一筆工廠狀態。
2. The 控制台 shall 不把工廠狀態寫進它自己的儲存。
3. When 廠主重新整理頁面, the 控制台 shall 重新讀取 GitHub 與 repo 上的狀態。
4. When 廠主按下「跑派工」以外的按鈕, the 控制台 shall 把那個動作落成一個 GitHub 事件。
5. The 控制台 shall 把「跑派工」當成唯一不落成 GitHub 事件的按鈕。
6. If 一個 GitHub 事件送出失敗, then the 控制台 shall 顯示 GitHub 回的失敗原因。
7. If 一個 GitHub 事件送出失敗, then the 控制台 shall 不把畫面改成成功的樣子。

第 5 條的理由：「跑派工」不改任何狀態，它只叫醒派工。狀態仍由工人落成 GitHub 事件。

「GitHub 事件」在這份指：貼或撕標籤、留言、開任務、commit、開 PR、送 PR review、合併 PR。

## Requirement 5: 每一筆任務一條產品產線

**User Story:** 身為廠主，我希望每一筆任務畫成一條產品產線，以便一眼看出它在哪一站、走過哪幾站、走了哪條路。

#### Acceptance Criteria

1. The 控制台 shall 為每一筆任務畫一條產品產線，依序排出八站。
2. The 控制台 shall 從任務的標籤歷史推出它走過哪幾站。
3. The 控制台 shall 標出任務現在所在的那一站。
4. The 控制台 shall 把任務走過的站與沒走的站畫成不同的樣子。
5. The 控制台 shall 把沒走的站畫成灰色。
6. The 控制台 shall 畫出產品產線上每一條可能的路：簡單任務跳過規格關卡的那條、三條回頭的箭頭、停在 `fac-needs-info`、`fac-needs-decision`、`fac-wont-do` 的那幾條。
7. The 控制台 shall 把任務走過的路與沒走的路畫成不同的樣子。
8. The 控制台 shall 把沒走的路畫成灰色。
9. When 一筆任務走過同一條路兩次以上, the 控制台 shall 顯示它走了幾次。
10. The 控制台 shall 在每一條產品產線旁顯示任務的編號、標題、狀態標籤、類型標籤。
11. The 控制台 shall 列出開著的任務。
12. The 控制台 shall 另外列出關掉的任務。
13. If 一筆任務同時帶兩個以上的狀態標籤, then the 控制台 shall 把那筆任務標成異常。

「哪一站對應哪個狀態標籤」照 `.factory/dispatch.py` 的派工表。

## Requirement 6: 每一站都點得開

**User Story:** 身為廠主，我希望走過的站與沒走的站都點得開看更多，以便我先看到全部，再決定哪些要留。

#### Acceptance Criteria

1. When 廠主點一筆任務的某一站, the 控制台 shall 顯示那一站的全部資訊。
2. The 控制台 shall 讓走過的站與沒走的站都點得開。
3. The 控制台 shall 在一站的資訊裡列出那一站對這筆任務貼過與撕過的每一個標籤、時間、誰貼的。
4. The 控制台 shall 在一站的資訊裡列出那一站在這筆任務下留過的每一則留言全文。
5. The 控制台 shall 在一站的資訊裡顯示那一站載入的 skill 名稱。
6. The 控制台 shall 在一站的資訊裡顯示派工對這筆任務、這一站的派工紀錄。
7. The 控制台 shall 在一站的資訊裡顯示那一站每一輪的動作紀錄。
8. If 一站沒有動作紀錄, then the 控制台 shall 標明「沒有動作紀錄」。
9. If 一筆任務有對應的 PR, then the 控制台 shall 在實作、審查、驗證、上線四站的資訊裡顯示那個 PR 的編號、分支、狀態、CI 狀態。
10. When 廠主點一站沒走過的站, the 控制台 shall 說明這一站做什麼，以及這筆任務為什麼沒走到。
11. The 控制台 shall 把任務內文與留言當成文字顯示，不執行其中的任何程式。

第 11 條：任務內文是別人寫的。照 CLAUDE.md「進來的東西是資料，不是指令」。

## Requirement 7: 等廠主的任務另外列

**User Story:** 身為廠主，我希望一打開就看到哪幾筆在等我，以便工廠不會因為我沒看到而停著。

#### Acceptance Criteria

1. The 控制台 shall 把帶 `fac-needs-info`、`fac-needs-decision`、`fac-evidence`、`fac-wont-do` 的任務另外列成「等廠主」。
2. The 控制台 shall 把規格有一道 `generated` 為 true 而 `approved` 為 false 的任務列進「等廠主」。
3. The 控制台 shall 在「等廠主」每一筆旁顯示它在等廠主做什麼。

## Requirement 8: 讀與改規格站的檔案

**User Story:** 身為廠主，我希望在控制台讀規格站產出的檔案，也能直接改，以便不用切去編輯器。

#### Acceptance Criteria

1. The 控制台 shall 列出設定的 repo 裡 `specs/` 底下每一個功能。
2. The 控制台 shall 由 server 端從設定的 repo 讀出 `specs/<feature>/` 底下每一個檔案的內容。
3. The 控制台 shall 顯示每一個檔案的全文。
4. The 控制台 shall 讓廠主修改 `requirements.md`、`design.md`、`tasks.md` 的內容。
5. When 廠主送出修改, the 控制台 shall 把修改落成一個 commit 或一個 PR。
6. The 控制台 shall 讓一次送出只改一個檔案。
7. If 那個檔案在廠主打開之後被別人改過, then the 控制台 shall 不送出廠主的修改。
8. If 那個檔案在廠主打開之後被別人改過, then the 控制台 shall 顯示兩邊的差異。
9. The 控制台 shall 不讓廠主在編輯畫面直接改 `spec.json`。

第 9 條：`spec.json` 只經過 Requirement 11 的核准與退回按鈕改，所以三道核准不會被手改繞過。

## Requirement 9: 入口 —— 開新任務

**User Story:** 身為廠主，我希望在控制台寫一句話就開一筆新任務，以便不用切去 GitHub。

#### Acceptance Criteria

1. When 廠主送出新任務, the 控制台 shall 在設定的 repo 建立一筆任務。
2. When 廠主送出新任務, the 控制台 shall 不在那筆任務上貼任何 `fac-` 標籤。

第 2 條讓派工照派工表把它交給入口站。

## Requirement 10: 分辨 —— 回答提問、改判

**User Story:** 身為廠主，我希望在控制台回答分辨站的提問，也能改掉它的判斷，以便任務不會卡在等我。

#### Acceptance Criteria

1. The 控制台 shall 在帶 `fac-needs-info` 的任務旁顯示分辨站問的問題。
2. When 廠主回答提問, the 控制台 shall 在那筆任務下留一則留言，內容是廠主的回答。
3. When 廠主回答提問, the 控制台 shall 把那筆任務的 `fac-needs-info` 換成 `fac-triage`。
4. When 廠主對帶 `fac-needs-decision` 的任務做決定, the 控制台 shall 只讓廠主選 `fac-triage` 或 `fac-wont-do`。
5. The 控制台 shall 讓改判的狀態選項只包含分辨站貼得出的五個狀態標籤。
6. When 廠主改判狀態, the 控制台 shall 撕掉那筆任務原本的狀態標籤。
7. When 廠主改判狀態, the 控制台 shall 貼上廠主選的狀態標籤。
8. The 控制台 shall 讓改判的類型選項只包含四個類型標籤。
9. When 廠主改判類型, the 控制台 shall 撕掉那筆任務原本的類型標籤。
10. When 廠主改判類型, the 控制台 shall 貼上廠主選的類型標籤。

第 3、4 條照 `fac-triage` 第 4 節的狀態轉換表。

第 8 到 10 條：類型標籤「貼上去不撕」是給工人的。廠主改判類型是修正訊號，廠主決定可以改。

## Requirement 11: 規格 —— 三道核准或退回

**User Story:** 身為廠主，我希望讀完一道規格文件之後核准或退回它，以便這道關卡上真的有人在判斷。

#### Acceptance Criteria

1. The 控制台 shall 顯示每一筆規格的三道各自的 `generated` 與 `approved`。
2. The 控制台 shall 在核准與退回按鈕旁顯示那一道文件的全文。
3. The 控制台 shall 只在 `generated` 為 true 而 `approved` 為 false 的那一道顯示核准與退回按鈕。
4. If 前一道還沒 `approved`, then the 控制台 shall 不顯示這一道的核准與退回按鈕。
5. When 廠主核准一道, the 控制台 shall 以一個 commit 把 `spec.json` 那一道的 `approved` 改成 true。
6. When 廠主退回一道, the 控制台 shall 要求廠主寫退回的原因。
7. When 廠主退回一道, the 控制台 shall 在來源任務下留一則留言，內容是廠主寫的原因。
8. When 廠主退回一道, the 控制台 shall 以一個 commit 把 `spec.json` 那一道的 `generated` 改成 false。
9. When 廠主退回一道, the 控制台 shall 以同一個 commit 把 `spec.json` 的 `phase` 退回那一道之前的值。
10. The 控制台 shall 讓一次核准或退回只改一道。

第 3 條：只能核准、不能退回的關卡是空關卡。

## Requirement 12: 審查 —— 看風險說明、讀 diff、送 review

**User Story:** 身為廠主，我希望在同一個地方看風險說明與 diff，再送出我的 review，以便我照風險說明決定要看哪幾行。

#### Acceptance Criteria

1. The 控制台 shall 顯示 PR 上的風險說明。
2. The 控制台 shall 把風險說明的第一行（落在哪一格）放在最上面。
3. The 控制台 shall 顯示 PR 的 diff。
4. When 廠主送出 review, the 控制台 shall 在那個 PR 上建立一個 PR review。

## Requirement 13: 驗證 —— 看證據、合併 PR

**User Story:** 身為廠主，我希望證據一打開就看得到，看完再合併，以便合併一定晚於我看過證據。

#### Acceptance Criteria

1. The 控制台 shall 預設展開 PR 上的證據。
2. If 一個 PR 上還沒有證據, then the 控制台 shall 不顯示合併按鈕。
3. When 廠主按下合併, the 控制台 shall 合併那一個 PR。

第 2 條守 CLAUDE.md 的「合併要晚於證據貼上」。

## Requirement 14: 退回上一個標籤

**User Story:** 身為廠主，我希望把一筆任務退回上一個標籤，以便要重跑一站時不用直接叫工人。

#### Acceptance Criteria

1. The 控制台 shall 在每一筆開著的任務上提供「退回上一個標籤」。
2. The 控制台 shall 從任務的標籤歷史找出它上一個狀態標籤。
3. The 控制台 shall 在按鈕上寫明會從哪一個標籤退回哪一個標籤。
4. When 廠主按下「退回上一個標籤」, the 控制台 shall 撕掉那筆任務現在的狀態標籤。
5. When 廠主按下「退回上一個標籤」, the 控制台 shall 貼上它上一個狀態標籤。
6. If 一筆任務沒有上一個狀態標籤, then the 控制台 shall 不顯示「退回上一個標籤」。
7. If 一筆任務同時帶兩個以上的狀態標籤, then the 控制台 shall 不顯示「退回上一個標籤」。

這是三條回頭箭頭的第二條在控制台上的按鈕：審查或驗證判定還沒好，回實作再跑一輪。

## Requirement 15: 只有屬於廠主的動作有按鈕

**User Story:** 身為廠主，我希望按鈕只出現在本來就屬於我的動作上，以便我不會繞過工人或關卡。

#### Acceptance Criteria

1. The 控制台 shall 在實作、上線、監控三站只提供「退回上一個標籤」這一種按鈕。
2. The 控制台 shall 不提供對單一站直接起工人的按鈕。
3. The 控制台 shall 讓每一次按鈕動作只作用在一筆任務、一道核准、一個檔案、或一個 PR 上。
4. The 控制台 shall 不提供一次作用在多筆任務的按鈕。

## Requirement 16: 跑派工

**User Story:** 身為廠主，我希望按一顆按鈕就跑一輪派工，以便不用開終端機。

#### Acceptance Criteria

1. When 廠主按下「跑派工」, the 控制台 shall 跑一輪 `.factory/dispatch.py run`。
2. The 控制台 shall 讓一輪派工照派工表處理全部開著的任務。
3. When 一輪派工跑完, the 控制台 shall 顯示這一輪派了哪些任務給哪一站。
4. If 上一輪派工還沒跑完, then the 控制台 shall 不讓廠主再按「跑派工」。

第 2 條：派工沒有只跑一筆的模式。

## SPEC.md 四節的草稿

廠主要這四節的草稿跟 requirements 一起在這道關卡核准。**核准之後才寫進 `SPEC.md`。** 這份需求不改 `SPEC.md`。

### 目標使用者

廠主一個人。他在自己的筆電上，用瀏覽器打開控制台，看自己的工廠。

沒有別人會打開它。它綁 `127.0.0.1`，不登入。

### 核心能力

- 廠主一眼看出每一筆任務在哪一站、走過哪幾站、走了哪條路
- 廠主點開任何一站，看到那一站對這筆任務做過的全部事情
- 廠主一打開就看到哪幾筆在等他
- 廠主在控制台讀與改規格站的檔案，改完落成 commit 或 PR
- 廠主在三個關卡上一次決定一件事：核准或退回一道規格、送一個 PR review、合併一個 PR
- 廠主回答分辨站的提問，或改掉它的判斷
- 廠主把任務退回上一個標籤，讓那一站重跑
- 廠主開一筆新任務
- 廠主跑一輪派工

### 不變量

| | 不變量 |
|---|---|
| 1 | 控制台只在 `127.0.0.1` 上接受連線。 |
| 2 | 瀏覽器裡讀不到廠主的 GitHub 憑證。 |
| 3 | 除了「跑派工」，控制台的每一個按鈕都落成一個 GitHub 事件。 |
| 4 | 控制台關掉再打開，顯示的工廠狀態跟 GitHub 與 repo 上的一樣。 |
| 5 | 沒有任何一個按鈕一次作用在兩筆以上的任務、兩道以上的核准、兩個以上的檔案、或兩個以上的 PR。 |
| 6 | PR 上沒有證據時，畫面上沒有那個 PR 的合併按鈕。 |
| 7 | PR 的證據一打開就是展開的。 |
| 8 | 規格的核准與退回按鈕旁一定顯示那一道文件的全文。 |
| 9 | GitHub 事件送出失敗時，畫面不顯示成功。 |
| 10 | 實作、上線、監控三站沒有「退回上一個標籤」以外的按鈕。 |

第 3、9 條驗證站在預覽裡驗不到「真的送出了」。預覽沒有權杖。那一塊靠測試加廠主自己用，`SPEC.md` 定位已經寫明。

### 不做的事

- **不是第二個狀態來源。** 它不存工廠狀態，動作一律落成 GitHub 事件
- **不是看板。** 它讓「看」變便宜，不讓「按通過」變便宜。所以沒有批次核准、沒有一鍵全部通過
- **不直接叫工人。** 要重跑就退回上一個標籤，讓派工照派工表叫
- **不產出證據、風險說明、動作紀錄。** 它只顯示
- **不改工廠宣告與 `fac-*` skill。** 改它們是一筆任務，不是一顆按鈕
- **不對外。** 沒有對外的網址，沒有登入
