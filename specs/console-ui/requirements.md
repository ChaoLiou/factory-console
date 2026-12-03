# 需求文件 — console-ui

來源任務：#20。廠主原話：「我覺得web ui有點醜 要針對這個控制台UI設計 可以找現成的來套 評估一下」「好，照這樣開任務，用 Mantine 加 React Flow」。

## 專案描述

控制台現在沒有任何樣式。`src/web` 底下沒有 CSS，畫面是瀏覽器預設樣式。廠主覺得醜。

這一筆只換畫面的長相：整體改用 Mantine 套版，一筆任務的產品產線那張圖改用 React Flow 畫。**除了廠主要的深色模式，不加功能、不減功能、不改按鈕會送出什麼事件。**

有一條硬限制。B1 的安全標頭是 `default-src 'self'`，執行時插進頁面的 `<style>` 會被擋。所以這一筆不放寬它，只用建置時產出靜態 CSS 的做法。

這一筆是 `console`（#2）之後的一筆：`console` 的八塊收齊之後才實作，規格可以先寫。它另開一份 `specs/console-ui/`，不改 `specs/console/`。

## 待廠主在這一道決定

任務內文列了四件沒說清楚的事。**要在這一道定，不然下一道沒有東西可以對。**

| | 還沒決定的事 | 這一版寫成什麼 | 廠主要做什麼 |
|---|---|---|---|
| 1 | 做到什麼樣子算「不醜」 | Requirement 1 用可以檢查的說法：每一頁同一套主題、沒有裸的瀏覽器預設控件。**這是我的猜測** | 同意，或改寫這一條 |
| 2 | 要不要深色模式 | **廠主已決定要做**（退回留言：「深色也要做」）。已從「不包含」移到範圍內，加 Requirement 6 | 已決定，不用再做 |
| 2a | 深色模式的細節 | Requirement 6 寫成：側欄一個切換、預設跟著系統、記住選擇、記在瀏覽器的 `localStorage`（只存「亮／暗／跟系統」，不是憑證）、不用 inline script 所以載入時可能閃一下。**這是我的猜測** | 同意，或改寫 Requirement 6 |
| 3 | Mantine 在 `default-src 'self'` 下能用 | Requirement 2 把它寫成驗收條件。**材料的判斷還沒實際跑過** | 同意。跑不起來時，design 那一道會停下來回報，不放寬 CSP |
| 4 | 與 #2 的關係 | 寫成 #2 之後的一筆、另一份規格 | 同意，或說它是 #2 的一塊 |

## 範圍界定

**本次範圍包含：**
- 整個畫面套上 Mantine：版面、側欄、卡片、表格、按鈕
- 一筆任務的產品產線那張圖改用 React Flow 畫
- 沒走的站與沒走的路在圖上是灰的
- 深色模式：側欄有切換，預設跟著系統，記住選擇，圖在深色下一樣看得出灰的
- 每一頁的畫面草圖，在 design 那一道附上
- 新增 Mantine 與 React Flow 兩個依賴，並讓 `npm run build` 與 `npm test` 照常過

**本次範圍不包含（相鄰但不擁有）：**
- 放寬 CSP：硬限制。放寬會削弱 B1 的安全標頭，只為了選一個元件庫不值得
- 新增按鈕或新增頁面（深色切換除外）：這一筆只換長相。新功能是另一筆任務
- 改任何一個按鈕送出的 GitHub 事件：不變量 3 與 9 由 `console` 守著，換畫面不該碰它
- 改 server、`src/shared/` 的型別與 API：畫面換元件庫，不需要它們變
- 隱藏資訊的開關：`console` 的第一版原則是全部顯示，廠主之後才決定隱藏哪些。那是另一筆任務
- 手機版與窄螢幕：控制台只在廠主的筆電上開，沒有人要在手機上看
- 動畫與轉場：沒人要。它還會讓證據的逐像素比對多出要登記的區域

## Requirement 1: 每一頁看起來是同一套

**User Story:** 身為廠主，我希望每一頁看起來是同一套東西，以便我不再覺得它醜。

#### Acceptance Criteria

1. The 控制台 shall 在每一頁使用同一套 Mantine 主題。
2. The 控制台 shall 在每一頁使用同一個版面：側欄加內容區。
3. The 控制台 shall 不顯示任何一個沒有套樣式的瀏覽器預設控件：按鈕、輸入框、表格、清單。
4. The 控制台 shall 用 Mantine 的元件畫出任務清單、等廠主的任務、規格頁、審查與驗證的畫面。

「不醜」是主觀的，第 1 到第 3 條是它能被檢查的版本。廠主不同意就改這一組。

## Requirement 2: 不放寬安全標頭

**User Story:** 身為廠主，我希望換了元件庫之後安全標頭還是原樣，以便畫面變漂亮不是拿安全換的。

#### Acceptance Criteria

1. The 控制台 shall 讓回應的 `Content-Security-Policy` 維持 `default-src 'self'`，不加任何放寬。
2. The 控制台 shall 在建置時產出全部樣式，成為 `dist/web` 底下的靜態 CSS 檔。
3. The 控制台 shall 不在執行時往頁面插入 `<style>`。
4. When 瀏覽器載入首頁, the 控制台 shall 在主控台不出現任何 CSP 違規訊息。
5. If 選定的元件庫在這個 CSP 下跑不起來, then 這一筆 shall 停下來回報，而不是放寬 CSP。

## Requirement 3: 產品產線那張圖用 React Flow 畫

**User Story:** 身為廠主，我希望一筆任務的產品產線是一張圖，以便我一眼看出它在哪一站、走過哪幾站、走了哪條路。

#### Acceptance Criteria

1. The 控制台 shall 用 React Flow 畫一筆任務的產品產線。
2. The 控制台 shall 在圖上畫出八個站，每一站一個框，標出站名。
3. The 控制台 shall 在圖上畫出全部路線，每一條是一個箭頭。
4. The 控制台 shall 把沒走過的站畫成灰色。
5. The 控制台 shall 把沒走過的路線畫成灰色。
6. The 控制台 shall 讓走過的站與路線的顏色跟灰色明顯不同。
7. The 控制台 shall 把這筆任務現在所在的那一站標示得跟其他站不同。
8. When 廠主點圖上的一站, the 控制台 shall 展開那一站的全部資訊，跟改版前展開的內容一樣。
9. The 控制台 shall 讓圖不能被拖動、縮放或改連線。

第 4、5 條是 #2 requirements 退回時廠主要的：「分支也要秀出來 但沒走的是灰的」。第 9 條是因為圖只用來看，改動不落成任何 GitHub 事件，違反不變量 3。

## Requirement 4: 換長相不丟既有的保證

**User Story:** 身為廠主，我希望換了畫面之後 `console` 的不變量照樣成立，以便我不用重新檢查一次。

#### Acceptance Criteria

1. The 控制台 shall 讓 PR 的證據一打開就是展開的。
2. The 控制台 shall 在規格的核准與退回按鈕旁顯示那一道文件的全文。
3. If PR 上沒有證據, then the 控制台 shall 不顯示那個 PR 的合併按鈕。
4. If GitHub 事件送出失敗, then the 控制台 shall 不顯示成功。
5. The 控制台 shall 不新增任何一次作用在兩筆以上任務、兩道以上核准、兩個以上檔案或兩個以上 PR 的按鈕。
6. The 控制台 shall 讓每一個按鈕送出的 GitHub 事件與改版前相同。
7. If server 端沒有 GitHub 憑證, then the 控制台 shall 照樣畫出全部畫面，並標明「沒有憑證，按鈕不會送出」。
8. The 控制台 shall 讓 `npm test`、`npm run build`、`npm run check:secrets` 在改版後照樣通過。

這一條重述的是 `SPEC.md` 的不變量 3、5、6、7、8、9 與 `console` 的 Requirement 2。**這一筆不改不變量。**

## Requirement 5: 預覽裡看得到新畫面

**User Story:** 身為廠主，我希望驗證站錄得到新畫面，以便我在合併之前看得到它長什麼樣。

#### Acceptance Criteria

1. The 控制台 shall 在 `CONSOLE_SOURCE=seed` 的預覽裡畫出每一頁。
2. The 控制台 shall 在預覽裡畫出一筆任務的產品產線圖，包含走過與沒走過的站。
3. When 證據逐像素比對, the 控制台 shall 讓畫面上本來就會變的區域列在容許清單。

## Requirement 6: 深色模式

**User Story:** 身為廠主，我希望控制台有深色模式，以便我在暗的地方看它不刺眼。

廠主原話：「深色也要做」。

#### Acceptance Criteria

1. The 控制台 shall 在側欄提供一個切換，可選「亮」「暗」「跟著系統」。
2. The 控制台 shall 在沒有記住的選擇時預設為「跟著系統」。
3. When 廠主切換選擇, the 控制台 shall 立刻套用到每一頁。
4. When 廠主切換選擇, the 控制台 shall 把選擇記在這個瀏覽器的 `localStorage`。
5. The 控制台 shall 只在 `localStorage` 存「亮」「暗」「跟著系統」三種值之一，不存任何憑證。
6. The 控制台 shall 讓切換不送出任何 GitHub 事件，也不呼叫 server。
7. The 控制台 shall 在深色下讓每一頁照樣使用同一套 Mantine 主題，沒有未套樣式的瀏覽器預設控件。
8. The 控制台 shall 在深色下把產品產線圖沒走過的站畫成灰色。
9. The 控制台 shall 在深色下把產品產線圖沒走過的路線畫成灰色。
10. The 控制台 shall 在深色下讓走過的站與路線的顏色跟灰色明顯不同。
11. The 控制台 shall 在深色下讓回應的 `Content-Security-Policy` 維持 `default-src 'self'`，並讓 Requirement 2 的每一條照樣成立。
12. The 控制台 shall 不用 inline script 來避免載入時的閃爍。
13. If 載入時還沒套上記住的選擇, then the 控制台 shall 容許畫面短暫閃一下，而不是放寬 CSP。

第 5 條：`localStorage` 禁的是憑證（`CLAUDE.md` 第一條架構規則）。畫面偏好不是憑證。第 12、13 條是廠主明講的：不准為了避免閃爍插 inline script。
