# 需求文件 — design-system-realign

來源任務：#496。#468 的設計規範（`docs/design-system.md`）合併之後，對照它修改 #469（`specs/status-cards-kpi/`）與 #474（`specs/pipeline-map-card-row/`）兩份 design。

## 專案描述

#469、#474 的功能規格在 #468 停住之前就寫完了。兩份 design 都是在沒有設計規範的情況下寫的。規範第一條寫明：與 `docs/design/ui-remap/`、`specs/console/design.md` 衝突以規範為準，與 `SPEC.md` 的不變量衝突規範讓步。

廠主原話（任務 #496，回應 Claude 的建議）：

> 好 照建議

建議的內容：#468 合併之後，先回頭對照 #469、#474 的 design，把和規範衝突的地方改掉，後面那幾塊再實作。

分辨站問的兩題，廠主答「照建議」：

| 問 | 建議 | 廠主原話 |
|---|---|---|
| 第 1 塊（#483、#479，初始資料）要不要跟著改 | 不要。初始資料沒有畫面，規範管不到 | 「照建議」 |
| 對照之後 tasks 的拆法需要變，可以直接改 tasks 嗎 | 可以 | 「照建議」 |

這一筆做的是**找出衝突並改 design**。已核准的 requirements 不在這一筆改。規範與已核准的 requirements 講法不一樣的地方，列在「要廠主回答」。

## 範圍界定

**本次範圍包含：**
- 逐條對照 `docs/design-system.md`，找出 #469 與 #474 的 design 與它衝突的地方
- 改 #469、#474 的 `design.md`，讓衝突處與規範一致，或寫明偏離規範的理由
- 兩份 `tasks.md` 的拆法與「可觀察完成狀態」跟著 design 改
- 兩份功能規格底下還開著的子任務（#484、#485、#486、#480、#481）內文跟著 `tasks.md` 改

**本次範圍不包含（相鄰但不擁有）：**
- #469、#474 的 requirements：已核准，驗收條件與已定的事不動。規範與它們不一樣的地方交給廠主答，見「要廠主回答」
- 第 1 塊（#483、#479）：已合併上線，初始資料沒有畫面，廠主答「照建議」
- 規範本身（`docs/design-system.md`）：#468 的產出，這一筆只讀它
- 既有畫面的元件：已上線的元件留給各筆畫面任務各自照規範做，與 #468 的範圍界定同一個理由
- 實作 #469、#474 後面的塊：它們等這一筆；改完之前不實作，是廠主的要求

## 畫面

不適用。這一筆只改文件，沒有新畫面，沒有 `ui/`。

## 對照結果

下面是我讀兩份 design 找到的衝突。每一列是這一筆要改的事，各自對到一條驗收條件。

**#469（`status-cards-kpi`）：**

| # | design 現在寫的 | 規範寫的 | 這一筆怎麼改 | 會不會動到 requirements |
|---|---|---|---|---|
| A1 | 6.2 號碼是「等寬、固定寬度」的一般字 | ID 用 Code & Metadata | 號碼用 `Code`，`fz="xs"`，仍固定寬度 | 不會 |
| A2 | 6.2 標題截斷靠 `title` 屬性 | 被截斷用 Tooltip 顯示全文 | 改成 Tooltip；滑過仍看得到完整標題 | 不會（R3.3 只寫「滑鼠停上去出現完整標題」） |
| A3 | 6.2 大數字、標籤、膠囊沒有指定文字角色 | 七個文字角色 | 標籤是 Field Label，大數字是 Primary Metric，膠囊的時間是 Secondary Metric，超標用 `c="red.6"` | 不會 |
| A4 | 6.2 上段、下段兩段 | Status Card 三段：Header、Metric、Footer | 標籤與圖示是 Header，大數字是 Metric，下段是 Footer；對外仍是上段加下段加分隔線 | 不會 |
| A5 | 6.4 樣式是 `stat-*` 手寫 class | Mantine props 與主題色階；只有等寬數字與動畫寫在樣式檔 | 卡與下段用 Mantine 元件與 props；色用色階；樣式檔只留等寬數字 class、滑動動畫、`prefers-reduced-motion` | 不會 |
| A6 | 6.2、6.1 邊界：讀取失敗時進行中卡下段「沒有任何字」 | 讀取失敗要寫出失敗，不畫成空狀態 | **與 R11.2 衝突**，見問題 1 | 會 |
| A7 | 6.4 待決定橘色條、重大紅色條、異常虛線框、進行中與待派工無框 | Status Card 四種外框狀態：`running` blue、`warning` yellow、`error` red、`idle` gray | **與 R2.2、R2.3 衝突**，見問題 2 | 會 |
| A8 | 6.1 膠囊的時間寫 `2天`、`3時`、`45分` | 時間寫絕對時間 | 見下面「自己定的事」第 1 條 | 不會 |

**#474（`pipeline-map-card-row`）：**

| # | design 現在寫的 | 規範寫的 | 這一筆怎麼改 | 會不會動到 requirements |
|---|---|---|---|---|
| B1 | 6.1 `#編號` 沿用 `MapCard` 既有的樣子 | ID 用 Code & Metadata | `#編號` 用 `Code`，`fz="xs"` | 不會 |
| B2 | 6.1 完整標題是 `title` 屬性 | 被截斷用 Tooltip | 改成 Tooltip | 不會（R2.3 寫的是「滑過時顯示 `#編號` 加完整標題」） |
| B3 | 6.1 等待時間、「＋N 筆」的 N 沒有指定等寬數字 | 變動的數字一律等寬數字 | 加共用的等寬數字 class | 不會 |
| B4 | 6.1 卡片標題第二行，沒有指定文字角色 | 卡片標題是 Primary Title（`fz="md"`） | 標題用 Secondary Text（`fz={13}`），偏離 Primary Title，理由是 R2.4：130px 寬要放得下 8 個中文字。見下面「自己定的事」第 2 條 | 不會 |
| B5 | 6.2 `.box-cards`、`.mc-title` 手寫 CSS，顏色沒有指定 | 用 Mantine props；Flex 子項目 `miw={0}`；顏色用色階 | 格線仍是樣式檔（Mantine 沒有 `auto-fill` 加 `min()` 的 prop），其餘用 props；顏色一律走色階；卡片的 Flex 子項目 `miw={0}` | 不會 |

**對得上、不用改的：** #469 的空狀態寫「沒有」（R2.4，規範要的是寫出沒有什麼，標籤就在同一張卡上）。#474 的色條、狀態圖示、等級符號（R2.5 不動）。

## 自己定的事（不會改範圍）

| # | 我定的 | 理由 | 定錯了會怎樣 |
|---|---|---|---|
| 1 | A8：膠囊的 `2天`、`3時`、`45分` 是持續時間，不是時間戳，規範「時間寫絕對時間」管時間戳，所以不改 | 改成絕對時間會取代 R4.7，也沒有位置放得下 | 廠主若要絕對時間，R4.7 要退回改 |
| 2 | B4：#474 卡片標題用 Secondary Text，不用 Primary Title | 16px 的字在 130px 寬放不下 8 個中文字，違反 R2.4 | 廠主若要 Primary Title，R2.4 的 8 個字要改成約 6 個 |

## Requirement 1: 找出衝突

**User Story:** 身為廠主，我希望兩份 design 逐條對照過規範，以便後面的畫面塊照同一套規則做。

#### Acceptance Criteria

1. The 對照 shall 涵蓋規範的全部章節：文字角色、排版規則、Status Card、資料呈現、寫法。
2. The 對照 shall 在「對照結果」兩張表裡，每一個衝突各寫一列：design 現在寫的、規範寫的、怎麼改。
3. If 衝突要靠改已核准的 requirements 才解得開, then the 對照 shall 把它列進「要廠主回答」，不自己改 requirements。

## Requirement 2: 改 #469 的 design

**User Story:** 身為實作 #469 的工人，我希望 design 寫的畫面規則與規範一致，以便不用在實作時自己判斷誰贏。

#### Acceptance Criteria

1. The `specs/status-cards-kpi/design.md` shall 在第 6、9 節改成 A1 至 A5 的寫法。
2. The `specs/status-cards-kpi/design.md` 第 11 節第 5 條「與 `ui/cards.html` 衝突時以設計系統的 token 為準」 shall 改成對照後的結論：哪些以規範為準，哪些以 requirements 為準。
3. The `specs/status-cards-kpi/design.md` 第 12 節 shall 仍然每條驗收條件對到某一塊。
4. When 廠主對問題 1 或問題 2 答了與建議不同的答案, the `specs/status-cards-kpi/design.md` shall 依他的答案改 A6、A7 那一處。
5. The 第 1 塊（#483）的內容 shall 不動。

## Requirement 3: 改 #474 的 design

**User Story:** 身為實作 #474 的工人，我希望 design 寫的畫面規則與規範一致。

#### Acceptance Criteria

1. The `specs/pipeline-map-card-row/design.md` shall 在第 6、9 節改成 B1 至 B5 的寫法。
2. The `specs/pipeline-map-card-row/design.md` shall 寫明 B4 偏離規範的理由與對到的驗收條件 R2.4。
3. The `specs/pipeline-map-card-row/design.md` 第 12 節 shall 仍然每條驗收條件對到某一塊。
4. The 第 1 塊（#479）的內容 shall 不動。

## Requirement 4: tasks 與子任務跟著改

**User Story:** 身為派工，我希望 `tasks.md` 與子任務內文和 design 一致，以便工人讀到的是改過的那一版。

#### Acceptance Criteria

1. When design 的一個決定改了, the 對應的 `tasks.md` 完成狀態 shall 跟著改，每一條仍是從外面看得到的狀態。
2. The `tasks.md` 的拆法 shall 保持每一塊合併後 CI 是綠的，且每一塊到了驗證站預覽裡有東西可錄（`fac-spec` 5.3）。
3. When `tasks.md` 的一塊改了, the 那一塊對應、還開著的子任務內文 shall 改成同樣的字。
4. The 已關掉的子任務（#483、#479） shall 不動。
5. The `spec.json` 的 `phase` 與 `approvals` shall 不因為這一筆而改。

## Requirement 5: 改完之前不實作

**User Story:** 身為廠主，我希望改完之前後面的塊不開工，以便不做白工。

#### Acceptance Criteria

1. The 這一筆 shall 掛在 #468 後面，#469、#474 掛在這一筆後面（任務上已掛）。
2. While 這一筆還沒關, the #484、#485、#486、#480、#481 shall 不被派去實作。

## 要廠主回答

下面三題都會改到已核准的東西。我先照建議寫了，**這一道停在這裡，不設 `approved`**。跟建議一樣就核准 requirements；不一樣就在這裡回答，照 6.1 退回。

| # | 問題 | 我的建議 | 定錯了會怎樣 |
|---|---|---|---|
| 1 | 進行中卡讀取失敗時，R11.2 寫「下段沒有任何字」，規範要「寫出失敗，不畫成空狀態」。要不要改 R11.2，讓下段寫「讀取失敗」 | 改。大數字照舊，下段寫「讀取失敗」。這會動 #469 的 R11.2、design 6.1 邊界與一條測試，第 2 塊（#484）要多回一個失敗旗標 | 不改的話，進行中卡讀不到時看起來像沒有任務在跑，這正是規範要避免的。改的話 #469 的 requirements 動一條已核准的 |
| 2 | #469 的外框：R2.2、R2.3 寫待決定橘、重大紅、異常虛線、進行中與待派工無框；規範的四種外框狀態是 running blue、warning yellow、error red、idle gray。要不要改 R2 照規範 | 不改。保留 R2 與廠主在 #469 說「好」的版面；顏色用主題色階（橘走 `orange`，不寫死色碼），design 寫明這是規範的例外 | 不改的話兩個畫面的卡長得不一樣；改的話廠主已看過、說「好」的草圖要重畫，#469 的 R2 整組退回 |
| 3 | 改另一個功能規格的 `design.md` 與 `tasks.md`，而它們的三道都已核准，`approved` 怎麼處理 | 不動 `approved`。這一筆的 design 核准就是對那份差異的核准；改完 `push-spec.sh` 各推一次，並在 #469、#474 上各留一則留言，寫改了哪幾處 | 照建議的話，已核准的檔案內容變了而旗標沒變，要靠這一筆的核准補上。要重新核准的話，#469、#474 各退回 design 一輪，後面的塊多等一輪 |
