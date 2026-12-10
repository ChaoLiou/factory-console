# 需求文件 — console-navbar

來源任務：#665。

廠主原話（2026-12-10，Claude Code 對話）：

> navbar我想改成這樣
> [Image #2]
> 左到右
>
> Console<找一個適合的特殊字體>
>
> navbar
>
> 小鈴鐺<有未讀得要有紅點>
> 設定<這裡可以設定一些工廠全域變數 例如最大worker數量 autopilot或其他模式>
> avatar<特別的是 這裡顯示的是這座工廠repo縮寫 例如factory-console就顯示 FC 點下去會有一些repo資訊>

> 亮暗切換放到設定下 改成三選項的switch
> 多一個按鈕 裡面是放action 找一個適合的icon 然後跑派工 新任務放裡面 都要有icon+文字 找適合的icon
> 跑派工按下去 不用改成派工進行中 而是 跳出一個置中視窗 然後這裡表示進行中 把派工回應顯示出來 可以關掉視窗

廠主對三題的回答（任務留言，2026-12-10）：「合併，#665 照建議」。照建議是：暗色一起改，手機版不在這一筆；主導覽的項目與文字維持現在的，只改外觀；「新任務」也用置中視窗。

## 專案描述

控制台桌面版的頂端現在是：標題「工廠控制台」、五格導覽、repo 元件、派工、新任務、亮暗下拉、鈴鐺，排成一列。廠主給了一張設計稿，要把它改成設計稿的樣子：左邊是 Console 字樣，中間是膠囊形的主導覽，右邊是圓形的鈴鐺、設定、縮寫。

另外要多一顆動作按鈕，把「跑派工」「新任務」收進去；兩個動作都改成置中視窗。亮暗切換搬進設定，改成三選項的 switch。

資料不改。不新增型別、欄位或 server 介面。

設計稿原稿是 `docs/design/console-navbar/navbar.png`，廠主標「照做」，所以版面（圓形圖示按鈕、膠囊導覽、現在這一頁是白色膠囊、筆數是黑底圓角標）照原稿，這一份不重畫。原稿沒畫的幾塊，畫在 `ui/navbar-extras.html`：動作選單、兩個置中視窗、鈴鐺紅點、設定浮層、縮寫浮層。

這一筆取代 `console-topbar-polish`（#305）桌面頂端的版面。它的行為保證（沒有憑證時的警示、亮暗記在 `localStorage`、Escape 與點外面收起）照樣成立，下面各條重述。

## 範圍界定

**本次範圍包含：**
- 桌面頂端依設計稿重排：Console 字樣、主導覽、動作按鈕、鈴鐺、設定、縮寫圓鈕
- Console 字樣用一個特殊字體
- 鈴鐺的未讀紅點
- 設定浮層，裡面只放亮暗的三選項 switch
- 縮寫圓鈕與點開的 repo 資訊浮層
- 動作按鈕與它的選單：跑派工、新任務，都是 icon 加文字
- 「跑派工」與「新任務」改成置中視窗
- 亮色與暗色都要看得清楚（廠主答：暗色一起改）

**本次範圍不包含（相鄰但不擁有）：**
- 設定裡的最大工人數量、autopilot、其他模式：廠主說「拆成兩筆，這一筆先做外觀」，那是 #666 的事。#666 已開著，這一份把它推給 #666（#666 上的留言見這一筆的任務留言）。這一筆的設定浮層只留一個放得進它們的位置
- 手機版頂端與導覽：廠主答「手機版有自己的導覽，另外做」。手機照現在的樣子，包括 `MobileShell` 的頂端與 `MobileMore` 的亮暗，不動。（另外做的那一筆還沒開，開的時候由入口站接，這一份不替它開）
- 主導覽的項目與文字：廠主答「維持現在的，只改外觀」。五格與連結仍照 `console-layout-remap`（#280）
- 鈴鐺裡列出哪些通知：「跳過的通知」那份清單與它的內容照 `bell-skipped` 已定的，這一筆只加紅點
- 資料、型別與 server 介面：外觀改動不需要，所以不碰
- 「新任務」表單的欄位與開任務的行為：照現在的標題加內文，只換放的地方
- 「跑派工」的行為與 `/api/dispatch` 的內容：只換回應顯示的地方

**沒有人答，照建議走：** 廠主把「需求與畫面」交給自動（`factory.json` 的 `dispatch.autopilot`，原話「整座工廠都開」）。下面這一題沒有人答過，**不是廠主的回答**，是這一份照建議寫的。

| 題 | 照哪個走 | 猜錯了要改哪裡 |
|---|---|---|
| 鈴鐺的「未讀」怎麼算、紅點什麼時候消失 | 未讀是比廠主上一次打開鈴鐺更新的通知筆數。上一次打開的時間記在瀏覽器的 `localStorage`，只影響畫面。打開鈴鐺紅點就消失；第一次使用時現有通知都算未讀 | Requirement 3 第 2、4、6 條。只動畫面的判斷，不動資料與 server。已讀記在這台瀏覽器，換一台就不同 |

不對的話在任務上說，會退回重做。

## 畫面

**方案：** 照廠主原稿 `docs/design/console-navbar/navbar.png`；原稿沒畫的幾塊在 `ui/navbar-extras.html`（可點：動作選單、兩個視窗的各種狀態、紅點有無、縮寫換不同 repo 名、亮暗 switch）。

**依據：**

| 版面決定 | 依據 |
|---|---|
| 左邊 Console 字樣、中間膠囊導覽、右邊三顆圓鈕，照原稿 | 廠主「照做」 |
| 現在這一頁是白色膠囊、「待決定」的筆數是黑底圓角標 | 原稿上 Overview 與 Recalls 12 的畫法 |
| 動作按鈕放在導覽右邊、鈴鐺左邊，是一顆有 icon 加字的膠囊 | 原稿沒畫它。放在右邊那一組的最前面，因為它是動作，鈴鐺、設定、縮寫是資訊與設定；這一題原話沒說，我自己定，廠主核准時看得到 |
| 動作選單兩項：跑派工、新任務，各有 icon 加字 | 廠主：「都要有icon+文字」 |
| 跑派工視窗置中，開了就顯示進行中，回應進來就換成回應 | 廠主：「跳出一個置中視窗 然後這裡表示進行中 把派工回應顯示出來」 |
| 設定浮層一列「色彩」，右邊是三顆 icon 的 switch：亮、暗、跟著系統 | 廠主：「改成三選項的switch」。icon 沿用 #305 已定的太陽、月亮、螢幕，沒有字 |
| 縮寫取 repo 名的第一個字母與第二段的第一個字母，大寫 | 原話舉例 factory-console 是 FC。其他情況的規則見 Requirement 6，這一題原話沒說，我自己定 |

**故意不照參考做的地方：** 無。原稿的 Dentra 圖示與頭像照片換成 Console 字樣與縮寫，是廠主原話明寫的，不算偏離。沒有違反 `SPEC.md` 的條目。

**已定的事：**

| # | 已定的事 | 來源 | 套用在哪些畫面 | 對到哪一條驗收條件 |
|---|---|---|---|---|
| 1 | 頂端依原稿重排，左到右：Console、導覽、鈴鐺、設定、縮寫 | 廠主：「左到右 Console…navbar…小鈴鐺…設定…avatar」 | 桌面每一頁的頂端 | Requirement 1 |
| 2 | Console 字樣用特殊字體，字體由工人找 | 廠主：「Console<找一個適合的特殊字體>」 | 桌面頂端 | Requirement 2 |
| 3 | 有未讀鈴鐺要有紅點 | 廠主：「小鈴鐺<有未讀得要有紅點>」 | 桌面頂端 | Requirement 3 |
| 4 | 設定放工廠全域變數；這一筆只放亮暗 | 廠主：「設定<這裡可以設定一些工廠全域變數…>」；「照建議」（拆成 #665、#666） | 桌面頂端 | Requirement 4 第 1、5 條 |
| 5 | 亮暗搬進設定，三選項的 switch | 廠主：「亮暗切換放到設定下 改成三選項的switch」 | 桌面頂端 | Requirement 4 第 2 至 4 條 |
| 6 | avatar 顯示 repo 縮寫，點下去有 repo 資訊 | 廠主：「這裡顯示的是這座工廠repo縮寫 例如factory-console就顯示 FC 點下去會有一些repo資訊」 | 桌面頂端 | Requirement 5、6 |
| 7 | 多一顆動作按鈕，放跑派工與新任務，icon 加文字 | 廠主：「多一個按鈕 裡面是放action…都要有icon+文字」 | 桌面頂端 | Requirement 7 |
| 8 | 跑派工不改成「派工進行中」，改跳置中視窗，視窗表示進行中並顯示回應，可關閉 | 廠主：「不用改成派工進行中 而是 跳出一個置中視窗…可以關掉視窗」 | 桌面頂端與視窗 | Requirement 8 |
| 9 | 新任務也用置中視窗 | 廠主：「照建議」 | 桌面頂端與視窗 | Requirement 9 |
| 10 | 暗色一起改 | 廠主：「照建議」 | 桌面頂端 | Requirement 10 第 1 條 |
| 11 | 手機版不在這一筆 | 廠主：「照建議」 | 手機 | Requirement 10 第 2 條 |
| 12 | 主導覽項目與文字不動 | 廠主：「照建議」 | 桌面頂端 | Requirement 1 第 3 條 |

十二條都套用在桌面頂端；第 11 條明寫手機不套用。每一條對到的驗收條件都在上表。

**要廠主回答：** 無。鈴鐺未讀那一題照建議走，見上方「沒有人答，照建議走」。

**不確定的地方，我自己定的（不改範圍，原話沒答）：**

| 題 | 怎麼定 |
|---|---|
| 動作按鈕的位置 | 導覽右邊、鈴鐺左邊 |
| 縮寫怎麼取 | 見 Requirement 6 |
| 縮寫浮層放哪幾項 | 沿用現在 repo 元件浮層已有的：repo 全名、憑證狀態、更新時間與重讀間隔。不新增資料 |
| 設計稿是英文介面，要不要動文字 | 廠主已答：不動 |


## Requirement 1: 頂端排列

**User Story:** 身為廠主，我希望頂端是設計稿的樣子，以便我在每一頁看到同一條整齊的頂端。

#### Acceptance Criteria

1. The 桌面頂端 shall 在每一頁畫同一條，包括讀取中。
2. The 桌面頂端 shall 由左到右排：Console 字樣、主導覽、動作按鈕、鈴鐺、設定、縮寫圓鈕。
3. The 主導覽 shall 維持現在的五格、文字與連結，只改成膠囊形的外觀。
4. The 主導覽 shall 把現在這一頁畫成白色（暗色下為卡片色）膠囊，並帶 `aria-current="page"`。
5. When 現在有任務等廠主決定, the 「待決定」 shall 帶筆數標；筆數是 0 時不畫，超過 99 時寫「99+」。
6. The 鈴鐺、設定、縮寫 shall 是同樣大小的圓形按鈕。
7. If 視窗窄到排不下, then the 桌面頂端 shall 換行，不橫向捲動，不讓任何一個項目被擠到看不見。

## Requirement 2: Console 字樣

**User Story:** 身為廠主，我希望左上角是有個性的 Console 字樣，以便一眼認得這是我的控制台。

#### Acceptance Criteria

1. The 頂端左邊 shall 顯示「Console」，不顯示「工廠控制台」。
2. The 「Console」字樣 shall 用一個專門挑選的特殊字體。
3. The 特殊字體 shall 隨控制台一起提供，不從外部網址載入。
4. If 特殊字體載入失敗, then the 「Console」字樣 shall 退回等寬系統字體，仍然完整顯示。

## Requirement 3: 鈴鐺與未讀紅點

**User Story:** 身為廠主，我希望有沒看過的通知時鈴鐺有紅點，以便不用打開就知道。

#### Acceptance Criteria

1. The 鈴鐺 shall 是頂端右邊的圓形按鈕，aria-label 寫「跳過的通知」。
2. If 有比廠主上一次打開鈴鐺更新的通知（照建議走，見範圍界定；第一次使用時現有通知都算）, then the 鈴鐺 shall 在按鈕右上角畫一顆紅點。
3. If 沒有未讀的通知, then the 鈴鐺 shall 不畫紅點。
4. When 廠主打開鈴鐺, the 紅點 shall 消失。
5. The 紅點 shall 用 `aria-label` 或隱藏文字讓螢幕閱讀器知道「有未讀」，不只靠顏色。
6. The 鈴鐺 shall 把已讀的時間記在瀏覽器的 `localStorage`，只影響畫面，不送出任何 GitHub 事件（`SPEC.md` 不變量 3 的例外）。
7. The 鈴鐺 shall 維持 `bell-skipped` 已定的清單內容。

## Requirement 4: 設定與亮暗

**User Story:** 身為廠主，我希望亮暗切換在設定裡，是三選項的 switch，以便設定集中在一個地方。

#### Acceptance Criteria

1. The 設定 shall 是頂端右邊的圓形按鈕，aria-label 寫「設定」，點下去展開浮層。
2. The 設定浮層 shall 有一列「色彩」，右邊是三選項的 switch：亮、暗、跟著系統。
3. The 三選項 switch shall 只用 icon 顯示（太陽、月亮、螢幕），每個選項各有 `aria-label`，目前選的那一個帶 `aria-checked`。
4. When 廠主選一個選項, the 設定 shall 立刻改色彩，浮層不收起。
5. The 設定浮層 shall 在這一筆只放色彩這一列。
6. The 亮暗設定 shall 記在 `localStorage`，只影響畫面，不送出任何 GitHub 事件。
7. When 重新整理頁面, the 亮暗設定 shall 還原上一次選的。
8. The 亮暗設定 shall 與手機版共用同一個 `localStorage` 設定。
9. When 廠主按 Escape 或點浮層外面, the 設定浮層 shall 收起。
10. The 設定浮層 shall 讓鍵盤可以開、可以在三個選項間移動、可以選。

## Requirement 5: 縮寫圓鈕

**User Story:** 身為廠主，我希望縮寫圓鈕一眼認得是哪座工廠，以便頂端不被長 repo 名撐壞。

#### Acceptance Criteria

1. The 縮寫圓鈕 shall 是頂端最右邊的圓形按鈕，顯示 repo 名的縮寫。
2. The 縮寫 shall 依 Requirement 6 的規則取。
3. The 縮寫圓鈕 shall 讓 repo 名的任何長度都不造成橫向捲動。
4. If 控制台沒有憑證, then the 縮寫圓鈕 shall 在不展開浮層時就顯示紅色警示點，讓沒有憑證的狀態不只藏在浮層裡。
5. If 還沒讀到 repo 資訊, then the 縮寫圓鈕 shall 顯示「？」，浮層寫「還沒有資料」。
6. When 廠主點縮寫圓鈕, the 縮寫圓鈕 shall 展開 repo 資訊浮層。
7. The 縮寫圓鈕 shall 帶 `aria-label`，內容是 repo 全名，讓螢幕閱讀器不只讀到縮寫。

## Requirement 6: 縮寫怎麼取與 repo 資訊

**User Story:** 身為廠主，我希望縮寫取得有規則，點開看得到完整資訊，以便縮寫不會讓我認錯。

#### Acceptance Criteria

1. When repo 名含 `-`、`_`、`.` 或空白且分成兩段以上, the 縮寫 shall 取前兩段各自的第一個字，轉大寫。
2. When repo 名只有一段, the 縮寫 shall 取前兩個字，轉大寫。
3. If repo 名只有一個字, then the 縮寫 shall 就是那一個字，轉大寫。
4. The repo 資訊浮層 shall 顯示 repo 全名、憑證狀態（「有憑證，按鈕會送出」或「沒有憑證，按鈕不會送出」）、更新時間與重讀間隔。
5. The repo 資訊浮層 shall 在首頁重讀時，顯示與現在 `UpdatedAt` 同樣的更新時間與過期提示。
6. When 廠主按 Escape 或點浮層外面, the repo 資訊浮層 shall 收起。
7. The repo 資訊浮層 shall 只顯示文字，不放會送出事件的按鈕。

## Requirement 7: 動作按鈕與選單

**User Story:** 身為廠主，我希望「跑派工」「新任務」收進一顆動作按鈕，以便頂端不被兩顆文字按鈕佔滿。

#### Acceptance Criteria

1. The 動作按鈕 shall 是一顆有 icon 加文字的膠囊，帶 `aria-haspopup="menu"` 與 `aria-expanded`。
2. When 廠主點動作按鈕, the 動作選單 shall 展開，兩項依序是「跑派工」「新任務」。
3. The 動作選單的每一項 shall 同時有 icon 與文字。
4. When 廠主按 Escape 或點選單外面, the 動作選單 shall 收起。
5. When 廠主選一項, the 動作選單 shall 收起並打開那一項的置中視窗。
6. The 動作選單 shall 讓鍵盤可以開、可以在兩項間移動、可以選。

## Requirement 8: 跑派工視窗

**User Story:** 身為廠主，我希望按「跑派工」就跳出置中視窗顯示進行與回應，以便我不用盯著按鈕變灰。

#### Acceptance Criteria

1. When 廠主選「跑派工」, the 控制台 shall 打開一個置中視窗並開始派工。
2. While 派工進行中, the 視窗 shall 表示進行中。
3. When 派工回應回來, the 視窗 shall 顯示派工的回應：這一輪派了哪些任務，沒有就寫「沒有派任何任務」，其他輸出原樣放下面。
4. If 派工失敗, then the 視窗 shall 顯示失敗的原因，不顯示成功。
5. The 動作按鈕與動作選單的「跑派工」 shall 在派工進行中照樣維持「跑派工」，不改成「派工進行中」。
6. When 廠主點關閉鈕、按 Escape 或點視窗外面, the 視窗 shall 關掉，派工繼續進行。
7. While 派工進行中而視窗已關掉, when 廠主再選「跑派工」, the 控制台 shall 重新打開視窗顯示進行中，不另外起一輪派工。
8. The 視窗 shall 帶 `role="dialog"` 與 `aria-modal="true"`，焦點移進視窗，關掉時焦點還給動作按鈕，視窗開著時焦點不跑到視窗外面。
9. The 控制台 shall 維持「跑派工」的行為：一次按一次只起一輪派工，視窗開著時每 3 秒重讀一次進度，跑完才停。

## Requirement 9: 新任務視窗

**User Story:** 身為廠主，我希望「新任務」也跳出置中視窗，以便兩個動作的長相一致。

#### Acceptance Criteria

1. When 廠主選「新任務」, the 控制台 shall 打開一個置中視窗，裡面是現在的標題加內文表單。
2. When 任務開成功, the 視窗 shall 關掉。
3. If 開任務失敗, then the 視窗 shall 顯示失敗的原因並保持開著，已填的內容不清掉。
4. If 表單已有填的內容, then the 視窗 shall 在點視窗外面時不關掉。
5. When 廠主點關閉鈕或按 Escape, the 視窗 shall 關掉。
6. The 視窗 shall 帶 `role="dialog"` 與 `aria-modal="true"`，焦點移進視窗，關掉時焦點還給動作按鈕。
7. The 表單 shall 維持現在的行為：開任務時不貼任何 `fac-` 標籤。

## Requirement 10: 不丟既有的保證

**User Story:** 身為廠主，我希望換外觀之後既有的保證照樣成立，以便我不用重新檢查。

#### Acceptance Criteria

1. The 頂端與兩個視窗 shall 在亮色與暗色下，字與底的對比都足以閱讀。
2. The 手機版 shall 維持現在的樣子，包括 `MobileShell` 的頂端與 `MobileMore` 的亮暗。
3. The 控制台 shall 不新增任何改 GitHub 狀態的按鈕；浮層、選單與視窗只改畫面，或呼叫現有的「跑派工」與「開任務」。
4. The 控制台 shall 不新增型別、欄位或 server 介面。
5. The 控制台 shall 不讓前端持有任何憑證；縮寫浮層只顯示「有憑證」或「沒有憑證」。
6. The 控制台 shall 讓 `npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` 照樣通過。
7. The 控制台 shall 不讓任何一顆按鈕一次作用在兩筆以上的任務（`SPEC.md` 不變量 5）。
