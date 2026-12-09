# 需求文件 — auto-update

## 專案描述

現在 main 合併之後，廠主要自己跑 `~/.local/bin/console-update`，本機的控制台（生產）才會換成新版。忘了跑，廠主看到的就是舊版。

這一筆要讓 main 前進之後，本機的控制台自己更新。廠主在 #425 的對話裡定了四個條件：合併在一起只更新一兩次、只動 `specs/` 與 `docs/` 的合併不更新、lockfile 沒變就跳過 `npm ci`、先建在旁邊成功了再換上去，失敗就保留舊版繼續跑。

對話裡的實測：`npm ci` 約 21 秒，build 約 6.5 秒，換上去重啟時連不上 1～2 秒。尖峰一小時有 24 次合併。

## 範圍界定

**本次範圍包含：**
- 每分鐘檢查一次 main 有沒有前進，有前進才可能更新
- 這一輪前進的檔案只在 `specs/`、`docs/` 底下，就不更新
- lockfile 沒變就跳過 `npm ci`
- 新版先建在旁邊，成功了才換上去並重啟控制台
- 建置失敗時保留舊版繼續跑，並留下紀錄
- 把 `docs/tech-spec.md`「部署」那一節改成實際的樣子：systemd user 服務 `factory-console` 加更新程序

**本次範圍不包含（相鄰但不擁有）：**
- 派工的 cron 與上線站：觸發點選了它們，就要改 `factory.json` 或 `fac-ship`，那是工廠自己的零件與共用層，改動要廠主先確認。更新是產品在本機的事，不是產品產線的一站
- 更新失敗時通知廠主：原話沒說要，通知是新的對外行為，下面「待廠主答」
- 開著的分頁提示重新整理：它要改前端畫面，原話沒說，下面「待廠主答」
- 回滾到更早的版本：失敗時保留的是還在跑的那一版，不是歷史版本。回滾要有版本清單，原話沒要
- 預覽的更新：預覽是每個 PR 一個一次性容器，跟著 PR 的 commit 建，不存在「更新」

## 待廠主答

三題原話都沒說，而且會改範圍。照我的建議寫，跟建議一樣就核准。

| # | 問題 | 建議 | 定錯了會怎樣 |
|---|---|---|---|
| 1 | 誰觸發更新 | 一個獨立的 systemd user 排程（timer），每分鐘跑一次更新程序。不放進派工的 cron，也不放進上線站 | 放進派工或上線站，就要改工廠零件，實作站要等廠主另外確認；派工沒在跑時控制台也不更新 |
| 2 | 失敗要不要通知廠主 | 只寫紀錄，不通知。紀錄寫進 systemd 的 journal，內容只含時間、哪一步、錯誤種類 | 要通知就多一個對外的動作，整個設計要加一塊；不通知則廠主可能很久沒發現卡在舊版 |
| 3 | 重啟後開著的分頁要不要提示重新整理 | 不提示。這一筆不改前端 | 要提示就要新增一個畫面元素與一條版本比對，範圍變大 |

跟建議一樣就核准 requirements；不一樣就在任務上回答，照退回走。

## Requirement 1: main 前進就更新

**User Story:** 身為廠主，我希望 main 合併之後控制台自己換成新版，以便我不用記得手動跑更新。

#### Acceptance Criteria

1. The 更新程序 shall 每分鐘檢查一次 main 有沒有比目前跑的版本更新。
2. When main 比目前跑的版本更新，the 更新程序 shall 開始一輪更新。
3. If main 沒有前進，then the 更新程序 shall 不建置也不重啟。
4. When 一陣連續合併發生在兩次檢查之間，the 更新程序 shall 只對檢查當下的 main 更新一次。

## Requirement 2: 只動文件的合併不更新

**User Story:** 身為廠主，我希望只改規格與文件的合併不讓控制台重啟，以便它不會為了跟畫面無關的變動連不上。

#### Acceptance Criteria

1. If 目前跑的版本與 main 之間改到的檔案全部在 `specs/` 或 `docs/` 底下，then the 更新程序 shall 不建置也不重啟。
2. If 改到的檔案有任何一個不在 `specs/` 或 `docs/` 底下，then the 更新程序 shall 開始一輪更新。
3. When 一輪因為只動 `specs/`、`docs/` 而不更新，the 更新程序 shall 記下這一輪看到的 main，下一輪不重複比對同一段變動。

## Requirement 3: lockfile 沒變就跳過 npm ci

**User Story:** 身為廠主，我希望依賴沒變的時候不重裝，以便每一輪更新少花約 21 秒。

#### Acceptance Criteria

1. If 目前跑的版本與 main 之間 lockfile 沒有變，then the 更新程序 shall 不跑 `npm ci`。
2. If lockfile 有變，then the 更新程序 shall 在建置之前跑 `npm ci`。

## Requirement 4: 先建在旁邊，成功了再換

**User Story:** 身為廠主，我希望新版建好了才換上去，以便建置壞掉的時候控制台還是活著。

#### Acceptance Criteria

1. The 更新程序 shall 把新版建在不是目前執行中的那份旁邊的目錄。
2. When 新版建置成功，the 更新程序 shall 把它換成執行中的那一份，並重啟控制台。
3. If 新版建置失敗，then the 更新程序 shall 不換、不重啟，控制台繼續用舊版跑。
4. If 新版建置失敗，then the 更新程序 shall 留下一筆紀錄，內容含時間、失敗的步驟與錯誤種類。
5. When 上一輪建置失敗而 main 沒有再前進，the 更新程序 shall 不重複建置同一個 commit。
6. If 換上去之後控制台沒有起來，then the 更新程序 shall 換回舊的那一份並重啟，並留下一筆紀錄。

## Requirement 5: 同時只有一輪

**User Story:** 身為廠主，我希望更新不會自己撞自己，以便慢的一輪不會被下一次檢查踩壞。

#### Acceptance Criteria

1. While 一輪更新還在跑，the 更新程序 shall 不開始另一輪。
2. When 一輪更新被中途打斷，the 更新程序 shall 在下一輪開始前，讓執行中的那一份仍然是完整可用的舊版。

## Requirement 6: 更新程序不洩漏憑證

**User Story:** 身為廠主，我希望更新程序不多留我的憑證，以便不變量 12 與前端不持有憑證的規則不被繞過。

#### Acceptance Criteria

1. The 更新程序 shall 只在紀錄裡寫時間、步驟與錯誤種類。
2. The 更新程序 shall 只用 main 上已合併的內容建置，不讀任何 PR 的內容。

## Requirement 7: 技術規格寫成實際的樣子

**User Story:** 身為廠主，我希望技術規格的「部署」寫的是現在真的在跑的做法，以便下一筆任務不會照舊的寫法做。

#### Acceptance Criteria

1. The `docs/tech-spec.md`「部署」那一節 shall 寫出生產是 systemd user 服務 `factory-console`，並寫出更新由哪個排程、哪支程序負責。
2. The `docs/tech-spec.md`「部署」那一節 shall 不再寫「廠主自己 `npm run build && npm start`」。
