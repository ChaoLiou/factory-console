# 需求文件 — relations-speed

## 專案描述

廠主實測：`/api/relations` 要 12–13 秒，而它在每次 poll 成功之後都會再打一次（`useRelationsFollowPoll`）。慢在兩處：

- 每一筆開著的任務要打 4 個請求（issue、sub_issues、blocked_by、timeline），一個等一個（`github.ts` 的 `getRelations`）。
- 它先把全部任務翻一次（`listTasks`，每頁 100 筆，一頁等一頁）。

這一筆只讓同樣的讀取跑得快：請求改成同時發、頁數改成同時讀。**讀什麼、讀幾次、回什麼都不變。** 目標是同一份資料上降到 3 秒以內。

## 範圍界定

**本次範圍包含：**
- `getRelations` 的 4 個請求改成同時發
- 任務清單第一頁之後的頁數改成同時讀
- `/api/relations` 同時在飛的請求有上限
- 一條請求預算的測試，守住「每一筆開著的任務 4 個請求、關掉且已快取的 0 個」

**本次範圍不包含（相鄰但不擁有）：**
- 只重讀 `updated_at` 有變的任務：廠主原話「查不清楚就不能這樣做」。加子任務、加「被擋住」、被別的任務提到，會不會更新那一筆的 `updated_at`，這一筆沒有辦法查清楚（要在 GitHub 上實際改資料才驗得出來，工人沒有這個權限），所以不做。要做就另開一筆，先查再說
- 用 poll 讀到的任務清單，不再讀一次：清單只在 server 這一邊讀。瀏覽器送來的清單不能信，server 自己留著前一次的清單又會讓畫面跟 GitHub 不一致（不變量 4）。改成讓清單讀得快，見 Requirement 2
- 改前端 `useRelations.ts` 的重讀時機：這一筆只動 server 讀取的速度，畫面看到的東西不變
- 關掉的任務的關係快取（`cached.ts`）：它已經讓關掉的任務不打請求，不動
- 其他 API 的速度（`/api/tasks`、`/api/load`）：除了共用的清單讀取會一起變快，這一筆不為它們另外改

## 沒有人答，照建議走

| 題目 | 建議 | 猜錯了要改哪裡 |
|---|---|---|
| 能不能用 poll 讀到的任務清單，不要自己再讀一次 | 不重用。改成讓清單的讀取變快（Requirement 2）。理由見上面「不包含」 | 要重用就改 `read.ts` 的 `/api/relations`，加一個有時效的清單暫存；代價是畫面最多晚於 GitHub 一個時效 |
| 只重讀 `updated_at` 有變的 | 不做，理由見上面「不包含」 | 之後查清楚了，另開一筆加在 `cached.ts` |
| 4 個請求同時發，前端看到的會不會有差別 | 沒有差別：欄位、值、失敗的標法都一樣（Requirement 3） | 無 |

## Requirement 1: 一筆任務的 4 個請求同時發

**User Story:** 身為廠主，我希望一筆任務的關係不用排隊讀 4 次，以便控制台在 poll 之後很快就更新「被誰擋住」。

#### Acceptance Criteria

1. When `getRelations` 讀一筆任務，the server shall 在任何一個請求回來之前就發出 issue、sub_issues、blocked_by、timeline 這 4 個請求。
2. If 4 個請求有任何一個失敗，then the server shall 讓這一筆整筆失敗，與現在一樣。
3. If 一筆任務失敗，then the server shall 只標那一筆為讀不到，別筆照常。

## Requirement 2: 任務清單的頁數同時讀

**User Story:** 身為廠主，我希望 5 頁的任務清單不用一頁等一頁，以便 `/api/relations` 的第一步不佔掉大半時間。

#### Acceptance Criteria

1. When 任務清單有一頁以上，the server shall 讀完第一頁、知道總頁數之後，把其餘的頁數同時發出。
2. If 第一頁的回應沒有給總頁數，then the server shall 照現在的做法一頁一頁讀。
3. The server shall 回傳與一頁一頁讀同樣順序、同樣內容的清單。
4. If 任何一頁失敗，then the server shall 讓整份清單失敗，與現在一樣。
5. The server shall 對 `listTasks` 的每一個呼叫端用同一套讀法，包括 `/api/tasks` 與 poll。

## Requirement 3: 回應不變

**User Story:** 身為廠主，我希望速度變快之後畫面顯示的仍然跟 GitHub 上一樣，以便我不用懷疑它。

#### Acceptance Criteria

1. The server shall 對同一份 GitHub 資料回傳與改動之前同樣的 `/api/relations` 回應。
2. The server shall 讓關掉且已快取的任務不打任何請求，與現在一樣。
3. The server shall 對開著的任務每次都重讀，不用 `updated_at` 判斷要不要讀。

## Requirement 4: 同時在飛的請求有上限

**User Story:** 身為廠主，我希望加速不會讓 GitHub 因為同時請求太多而擋掉我，以便控制台不會因為變快反而讀失敗。

#### Acceptance Criteria

1. The server shall 讓 `/api/relations` 同時在飛的 GitHub 請求不超過 50 個。
2. When 開著的任務多到超過上限，the server shall 讓多出來的任務等前面的做完再開始。
3. The server shall 在上限之內讓不同任務的讀取彼此同時進行。

## Requirement 5: 速度與請求數有測試守著

**User Story:** 身為廠主，我希望速度不會悄悄退回去，以便下一次有人改這一塊時 CI 會紅。

#### Acceptance Criteria

1. The test suite shall 在 `commands.test` 裡數一次 `/api/relations` 讀了幾個請求，開著的任務每筆 4 個、關掉且已快取的 0 個，超過寫死的上限就紅。
2. The test suite shall 用一個每個請求固定延遲的假來源驗證：一筆任務的 4 個請求同時在飛，且清單第一頁之後的頁數同時在飛。
3. The test suite shall 驗證同時在飛的請求數沒有超過 Requirement 4 的上限。
4. When 廠主在自己的機器上、同一份資料上量，the `/api/relations` shall 在 3 秒以內回應。這一條預覽量不到（預覽沒有權杖，見 `SPEC.md` 定位），靠廠主自己量。
