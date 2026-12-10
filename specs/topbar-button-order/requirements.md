# 需求文件 — topbar-button-order

## 專案描述

廠主要調整桌面頂端右側那一組按鈕的順序，並改 avatar 在沒有資料時的樣子。

廠主原話：「navbar 右側的button 順序調整　小鈴鐺 動作 亮暗切 avatar　另外avatar一開始載入全灰就好了 不用文字 也不能點」。廠主補充：「對 我講錯 就是齒輪」「對」。「亮暗切」指的是現在的齒輪（設定按鈕）。

現在的順序是 avatar、動作、鈴鐺、設定。載入時 avatar 顯示「？」，點得開，浮層寫「還沒有資料」。

## 範圍界定

**本次範圍包含：**
- 桌面頂端右側由左到右改成：鈴鐺、動作、齒輪（設定按鈕）、avatar
- 資料還在載入、或一直讀不到時，avatar 是一顆全灰的圓：沒有字、不能點、不跳浮層
- 資料讀到之後，avatar 照舊顯示縮寫、可點

**本次範圍不包含（相鄰但不擁有）：**
- 把設定按鈕換成直接切換亮暗的按鈕：廠主說「就是齒輪」，只搬位置，不改它做什麼
- 主導覽置中與頂端加高：那是 #746 的事。兩筆都改 `TopBar.tsx` 與 `.top-bar` 樣式，合併衝突由後合併的那一筆解。已在 #746 留言（見下方「待辦」）
- 手機版頂端：這一筆只講桌面頂端
- 改 `specs/console-navbar/` 的檔案：規格站只動自己這一份的資料夾。這一份的順序取代它 Requirement 1 第 2 條的順序，見下方

**已通知 #746：** 已在 #746 留言（https://github.com/chaols-factory-kit/factory-console/issues/746#issuecomment-7593669045）。

## 沒有人答，照建議走

以下幾題廠主沒有答，照分辨站的建議寫：

| 題 | 照哪個走 | 猜錯了要改哪裡 |
|---|---|---|
| 「亮暗切」是否換成直接切換的按鈕 | 只調順序，沿用設定按鈕 | Requirement 1 的按鈕形式 |
| 載入時滑鼠移上去與鍵盤聚焦是否打開浮層 | 一併不開 | Requirement 2 第 3 條 |
| 載入失敗、一直沒有資料時 avatar 是否全灰 | 維持全灰 | Requirement 2 第 2 條 |
| 與 #746 都改 `TopBar.tsx` | 各自走，後合併的解衝突 | design 排先後 |
| 與 `specs/console-navbar/requirements.md` 順序不同 | 以這一筆原話為準 | Requirement 1 |

**與既有規格的差異：** `specs/console-navbar/requirements.md` Requirement 1 第 2 條寫「動作按鈕、鈴鐺、設定、縮寫圓鈕」。這一份核准後，右側順序以這一份為準。那一份的文字不在這一筆動，由廠主決定要不要另開一筆去對齊。

## 畫面

**方案：** `ui/topbar-order.html` —— 只有一個方案，因為廠主已經指定順序與載入樣式。可點：avatar 載入完那一列可以點開浮層；載入中那一列點不動。

**依據：**

| 版面決定 | 依據 |
|---|---|
| 右側由左到右：鈴鐺、動作、齒輪、avatar | 廠主：「小鈴鐺 動作 亮暗切 avatar」，「亮暗切」確認是齒輪 |
| 全灰的圓與其他圓鈕同大 | 現有 `.round-btn` 是共用的圓鈕大小，不另設尺寸 |
| 全灰、沒有字、沒有紅點 | 廠主：「全灰就好了 不用文字」；沒有資料就沒有憑證狀態可標 |

**故意不照參考做的地方：** 無。

**已定的事：**

| # | 已定的事 | 來源 | 套用在哪些畫面 | 對到哪一條驗收條件 |
|---|---|---|---|---|
| 1 | 右側順序：鈴鐺、動作、齒輪、avatar | 廠主：「小鈴鐺 動作 亮暗切 avatar」「對 我講錯 就是齒輪」 | 桌面每一頁的頂端 | Requirement 1 第 1 條 |
| 2 | 載入時 avatar 全灰、沒有字、不能點 | 廠主：「avatar一開始載入全灰就好了 不用文字 也不能點」 | 桌面每一頁的頂端 | Requirement 2 第 1、3 條 |
| 3 | 一直讀不到資料時，avatar 跟載入時一樣 | 照工人建議，廠主回「對」 | 桌面每一頁的頂端 | Requirement 2 第 2 條 |
| 4 | 設定按鈕只搬位置 | 照工人建議，廠主回「對」 | 桌面每一頁的頂端 | Requirement 1 第 2 條 |

**要廠主回答：** 無

## Requirement 1: 右側按鈕順序

**User Story:** 身為廠主，我希望頂端右側的按鈕照我習慣的順序排，以便手不用找。

#### Acceptance Criteria

1. The 桌面頂端右側 shall 由左到右排：鈴鐺、動作、設定按鈕、avatar。
2. The 設定按鈕 shall 維持現在的外觀與開啟的內容，只改位置。
3. The 桌面頂端 shall 在每一頁同一個順序，包括讀取中。
4. If 視窗窄到排不下, then the 桌面頂端 shall 維持現有的換行行為，不橫向捲動，順序不變。

## Requirement 2: avatar 沒有資料時

**User Story:** 身為廠主，我希望資料還沒來時 avatar 只是一顆灰圓，以便畫面不出現「？」與「還沒有資料」的假內容。

#### Acceptance Criteria

1. While 資料還在載入, the avatar shall 是一顆全灰的圓，沒有文字。
2. If 資料讀不到而沒有 repo 資訊, then the avatar shall 跟載入時一樣：全灰、沒有文字。
3. While avatar 是全灰, the avatar shall 不能點，滑鼠移上去與鍵盤聚焦都不打開浮層。
4. While avatar 是全灰, the avatar shall 不畫沒憑證的紅點。
5. When 資料讀到, the avatar shall 顯示 repo 縮寫並可點，點開的浮層與縮寫規則照 `specs/console-navbar/` 現有的樣子。
6. While avatar 是全灰, the avatar shall 讓螢幕閱讀器讀到它是停用的，而不是讀出「還沒有資料」的浮層。
