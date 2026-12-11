# 需求文件 — usage-graphql-rounds

來源任務：#835。接續 #733（`specs/usage-page/`）。

廠主原話（任務內文）：

> 那我需要一個頁面 可以協助我調整完設定後 可以一眼觀看查詢 我記得有單做這個 你幫我確定一下有嗎 以及裡面的需求足夠嗎

Claude 查了 #733，回報 GraphQL 額度在真實環境永遠是「還沒有資料」，建議改讀派工的紀錄。廠主回：

> 好

## 專案描述

用量頁（#733）的 GraphQL 額度，在真實環境（github 模式）永遠寫「還沒有資料」：控制台沒有任何 GraphQL 請求，追蹤器看不到回應標頭，而 `usage-page` 的 Requirement 4.8 又不准多打 GitHub。

派工從 2026-12-10 起（腳手架 #199）每一次排任務都在 `.factory/dispatch-rounds.jsonl` 記一行，每一行的 `github.graphql` 帶 `remaining`、`limit`、`reset`。這一筆讓 GraphQL 那一條改讀這個檔案的最後一行，不多打 GitHub。

數字是派工上一次排任務時的，不是當下的。所以畫面要寫出是幾點的，太久沒有新的一行就標「資料過舊」。

## 範圍界定

**本次範圍包含：**
- github 模式下，GraphQL 額度那一條的資料來源改成派工紀錄的最後一行
- GraphQL 那一條多寫一個時間標示：這一行紀錄的時間
- 太久沒有新的一行時，GraphQL 那一條標「資料過舊」
- 預覽與 seed 模式加情境，讓驗證站造得出「資料過舊」與「紀錄檔不存在」
- 登記進 `.factory/contract.json` 的 `preview.scenarios`

**本次範圍不包含（相鄰但不擁有）：**
- REST 那一條改讀這個檔：REST 維持控制台自己記的標頭。理由是控制台本來就有 REST 請求，標頭是當下的，比派工上一次排任務時的新，沒有理由換成較舊的來源。猜錯了要改的地方見下面「沒有人答」
- 控制台自己去打 GitHub 取 GraphQL 額度（例如 `GET /rate_limit`）：`usage-page` 的 Requirement 4.8 不准多打，這一筆不放寬它
- 用量的時間軸（額度怎麼隨時間變）：#734 的事，它也會讀這個檔，已開著（擱置）。這一筆只讀最後一行
- 改派工寫檔的格式、保留天數、寫檔頻率：派工是共用零件，不在這裡改
- 停派原因（`halt`）與 `running`、`started` 欄位的呈現：與額度無關，#734 的事
- 手機版的用量頁：`usage-page` 已定手機不加這一頁

**沒有人答，照建議走：** 廠主把「需求與畫面」交給自動（`factory.json` 的 `dispatch.autopilot`，原話「整座工廠都開」）。下面三題是任務內文的「不確定的地方」，沒有人答過，**不是廠主的回答**，是分辨站在任務留言裡建議、這一份照著寫的。

| 題 | 照哪個走 | 猜錯了要改哪裡 |
|---|---|---|
| 畫面要不要寫是幾點的數字 | 要。GraphQL 那一條旁邊寫「截至 HH:mm」，是最後一行紀錄的時間 | Requirement 1 第 2 條 |
| 多久沒有新的一行就不該再顯示 | 超過 10 分鐘。派工平常一分鐘一行，10 分鐘沒有新的一行表示派工停了或機器睡了。過了就在那一條標「資料過舊」，數字仍顯示但不當成現在的 | Requirement 2 的門檻，與設計裡的常數 |
| REST 那一條照舊還是也改讀這個檔 | 照舊，不改 | Requirement 3，與設計裡 REST 的資料來源 |

另外這一份自己定的（不改範圍，原話沒答）：

| 題 | 怎麼定 |
|---|---|
| 「最後一行」怎麼認 | 檔案裡最後一個非空白的行。只讀它，不往前找別行 |
| 最後一行沒有 `github.graphql`（派工當時拿不到額度） | 當作沒有資料，寫「還沒有資料」。不往前找較舊的一行，因為較舊的數字只會更過期 |
| 重置時間已過 | 與 `usage-page` 追蹤器同一個規則：額度已經恢復，當作沒有資料 |
| 重讀的時機 | 與用量頁同一條重讀走，不另起計時器 |

不對的話在任務上說，會退回重做。

## 畫面

只多一個文字標示，版面不動，所以不另出 `ui/` 方案。沿用 `specs/usage-page/ui/usage-now.html` 的額度卡。

**依據：**

| 版面決定 | 依據 |
|---|---|
| 時間標示寫在 GraphQL 那一條的重置時間旁，用 Code & Metadata、絕對時間 `HH:mm` | 設計規範：時間寫絕對時間。與同一條的重置時間放在一起，廠主一眼看到「這個數字什麼時候的、什麼時候重置」 |
| 「資料過舊」用文字加黃色，不只靠顏色 | 設計規範：狀態不只靠顏色。與額度低的黃色同一個語意（要注意） |
| REST 那一條不加時間標示 | REST 是當下的，加了會讓廠主以為兩條來源相同 |

**故意不照參考做的地方：** 無。

**已定的事：**

| # | 已定的事 | 來源 | 套用在哪些畫面 | 對到哪一條驗收條件 |
|---|---|---|---|---|
| 1 | GraphQL 額度改讀派工紀錄的最後一行，不多打 GitHub | 廠主：「好」（回答 Claude 的建議：改讀 `.factory/dispatch-rounds.jsonl`） | 額度卡 | Requirement 1 第 1、3 條 |
| 2 | 畫面寫是幾點的數字 | 照分辨站建議，廠主沒有答 | 額度卡 | Requirement 1 第 2 條 |
| 3 | 10 分鐘沒有新的一行就標「資料過舊」 | 照分辨站建議，廠主沒有答 | 額度卡 | Requirement 2 |
| 4 | REST 照舊 | 照分辨站建議，廠主沒有答 | 額度卡 | Requirement 3 |

四條都只套用在額度卡的 GraphQL 那一條。狀態卡、工人卡、Claude 卡沒有套用，因為它們不讀額度。`usage-page` 已定的九條維持，其中第 5 條（兩條進度條、低於 500 變色）照樣適用於這一條。

**要廠主回答：** 無。三題照建議走，見上方。

## 與 `usage-page` 的關係

`usage-page` 已核准並在實作，這一份**不改那一份的檔案**，只在 github 模式下取代下面兩處：

| `usage-page` 的哪裡 | 這一份怎麼處理 |
|---|---|
| Requirement 4 第 5 條：還沒有讀到某一條額度時寫「還沒有資料」 | GraphQL 那一條在 github 模式照這一份的 Requirement 1、2、4。REST 與預覽、seed 模式照舊 |
| `design.md` 第 11 節第 1 題：GraphQL 在 github 模式一直寫「還沒有資料」 | 解決了：來源改成派工紀錄 |

Requirement 4 第 8 條（不增加任何打 GitHub 的請求）**不變**，這一份靠讀本機檔案滿足它。

## Requirement 1: GraphQL 額度讀派工紀錄

**User Story:** 身為廠主，我希望用量頁的 GraphQL 額度在真實環境有數字，以便知道它剩多少、什麼時候重置。

#### Acceptance Criteria

1. When 控制台在 github 模式回應用量, the 額度卡 shall 以 `.factory/dispatch-rounds.jsonl` 最後一行的 `github.graphql` 作為 GraphQL 那一條的剩餘量、上限與重置時間。
2. The 額度卡 shall 在 GraphQL 那一條旁寫「截至 HH:mm」，HH:mm 是那一行的 `at`，用絕對時間。
3. The 控制台 shall 讀這個檔案時不增加任何打 GitHub 的請求。
4. The 控制台 shall 只讀那個檔案的最後一行，不解析整個檔案。
5. The 控制台 shall 把那一行的 `reset`（Unix 秒）轉成與 REST 那一條相同格式的重置時間。
6. If 最後一行沒有 `github.graphql`，或缺 `remaining`、`limit`、`reset` 其中一個、不是數字, then the 額度卡 shall 在 GraphQL 那一條寫「還沒有資料」。
7. If 重置時間已過, then the 額度卡 shall 在 GraphQL 那一條寫「還沒有資料」，不顯示過期的數字。
8. If 檔案不存在, then the 額度卡 shall 在 GraphQL 那一條寫「還沒有資料」，不畫成讀取失敗。
9. If 檔案存在但讀不了, then the 額度卡 shall 在 GraphQL 那一條寫出失敗，不畫成「還沒有資料」。
10. If 最後一行不是合法的 JSON, then the 額度卡 shall 在 GraphQL 那一條寫出失敗。

## Requirement 2: 資料過舊

**User Story:** 身為廠主，我希望知道 GraphQL 的數字是不是還新，以便不被一個很久以前的數字誤導。

#### Acceptance Criteria

1. If 最後一行的 `at` 距現在超過 10 分鐘, then the 額度卡 shall 在 GraphQL 那一條標「資料過舊」，數字與「截至 HH:mm」仍顯示。
2. The 「資料過舊」標示 shall 用文字加黃色，不只靠顏色。
3. If 最後一行的 `at` 讀不出時間, then the 額度卡 shall 把 GraphQL 那一條當成讀取失敗。
4. While 「資料過舊」成立, the 額度卡 shall 照樣套用低於 500 變黃、0 變紅的規則。

## Requirement 3: REST 與其他三塊不受影響

**User Story:** 身為廠主，我希望這個改動只動 GraphQL 那一條，以便其他數字維持我已經看過的樣子。

#### Acceptance Criteria

1. The 額度卡 shall 讓 REST 那一條維持控制台自己記的標頭作為來源。
2. If 派工紀錄讀不到, then the REST 那一條 shall 照常顯示。
3. If REST 讀不到, then the GraphQL 那一條 shall 照常顯示。
4. The 狀態卡、工人卡與 Claude 卡 shall 不因這個改動而改變。
5. The 控制台 shall 讓 `current()` 與橫幅的既有行為不變（`usage-page` Requirement 4 第 10 條）。

## Requirement 4: 沒有新的動作與資料

**User Story:** 身為廠主，我希望這個改動仍然只讀，以便不新增風險。

#### Acceptance Criteria

1. The 控制台 shall 不新增寫入本機或 GitHub 的路徑。
2. The 控制台 shall 不讓前端持有任何憑證，也不讓前端讀到檔案路徑。
3. The 控制台寫的本機日誌 shall 維持只含時間、路徑樣板、狀態碼、錯誤種類（`SPEC.md` 不變量 12），不記檔案內容。
4. The 回應 shall 只帶數字與時間，不帶派工紀錄裡的其他欄位。

## Requirement 5: 預覽的情境

**User Story:** 身為廠主，我希望預覽裡造得出這幾種情況，以便證據看得到每一種。

#### Acceptance Criteria

1. The 預覽 shall 讓預設打開時 GraphQL 那一條有數字，並寫「截至 HH:mm」。
2. The 預覽 shall 提供情境，讓驗證站造得出：資料過舊、紀錄檔不存在、紀錄檔讀不了。
3. The 預覽的情境 shall 登記進 `.factory/contract.json` 的 `preview.scenarios`。
4. The 初始資料 shall 讓 `npm run seed:verify` 照樣通過。
