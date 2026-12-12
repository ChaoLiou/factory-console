# 需求文件 — load-slim-closed

## 專案描述

產線頁打開時讀 `/api/load`。廠主問：產線頁用的 API 有些很久、資料很大，是否有必要、可否優化（#1050）。

2026-12-12 在生產實例上量到：`/api/load` 17.6 MB、19.7 秒。其中 `tasks[].line` 佔 14.7 MB，`line.stations[].trace.rounds[].tools` 一項就佔 10.2 MB。496 筆任務只有 10 筆開著，這 10 筆的 `line` 加起來 147 KB。

`/api/poll` 在 #711（`specs/poll-slim`）已經對已關的任務送精簡版（`slimClosed`）。`/api/load` 還沒有。這一筆讓 `/api/load` 也對已關的任務送精簡版，並讓任務頁打開已關的任務時，動作紀錄照樣看得到。

廠主原話（#1050，2026-12-12）：

> 我要你評估一下 產線頁使用的API
> 有些有點久
> 資料有些很大 是否有必要?
> 可否優化

## 範圍界定

**本次範圍包含：**
- `/api/load` 對已關的任務送精簡版：拿掉 `line.stations` 與 `line.edges`，其餘欄位照舊。
- 精簡版沒有的部分，任務頁與決定頁打開已關的任務時，向 `/api/tasks/:n` 讀單筆補回來。
- 已完成頁、歷史頁、手機產線頁在已關的任務上讀到的內容，精簡前後相同。
- 一個寫死的大小上限，用測試擋住它退回去。

**本次範圍不包含（相鄰但不擁有）：**
- 開著的任務的 `line`：產線頁、待決定列表、關卡通知都在用它，只有 147 KB。這一筆沒有要動畫面。
- `/api/load` 的處理時間（19.7 秒中讀 GitHub 與組任務的部分）：廠主問「有些久」，但這一筆要的是不送沒人用的資料。大小降下來之後，時間降多少照實量、寫進 PR 內文，不在這一筆承諾數字。
- `/api/poll` 的精簡規則：#711 已做完，沿用不改。
- `/api/tasks/:n` 單筆回應的內容：任務頁要的完整版就是它現在回的，不動。
- 任務內文（`body`）與 `label_events` 的精簡：實測 `body`／留言內文合計 1.7 MB，只要 `stations` 拿掉就能達到門檻；要不要再拿，量完再說，這一筆不拿。

**沒有人答，照建議走：**

| 題 | 照哪個走 | 猜錯了要改哪裡 |
|---|---|---|
| 精簡到什麼程度 | 跟 `slimClosed` 一樣：拿掉 `stations` 與 `edges`，不動 `body` 與 `label_events` | Requirement 1 第 3 條，與設計的精簡規則 |
| 已完成頁、歷史頁、手機產線頁有沒有用到已關任務的 `line` | 查過了：歷史頁（`src/web/history/threads.ts`）用已關任務的 `line.stations` 算「走過幾站」、用 `line.edges` 算「退回幾次」，所以兩個數字要保留（Requirement 2）。其餘讀的是 `waiting`、`anomaly`、`current`、`unknown_labels`、`previous_state`，精簡版都留著 | Requirement 2，與設計裡精簡版多帶的欄位 |
| 任務頁怎麼補回完整版 | 打開已關的任務時讀 `/api/tasks/:n`，不靠 `/api/load` 帶 | Requirement 3 |

## Requirement 1: `/api/load` 對已關的任務送精簡版

**User Story:** 身為廠主，我希望打開控制台時不要下載用不到的動作紀錄，以便產線頁又小又快。

#### Acceptance Criteria

1. The `/api/load` 的 `ready` 與 `tasks` 事件 shall 對開著的任務照舊帶完整的 `line`。
2. The `/api/load` 的 `ready` 與 `tasks` 事件 shall 對已關的任務帶 `slim: true`。
3. The `/api/load` 對已關的任務 shall 不帶 `line.stations` 與 `line.edges` 的內容（兩者為空陣列）。
4. The `/api/load` 對每一筆任務 shall 保留 `number`、`title`、`state`、`status_labels`、`kind_labels`、`severity`、`place`、`pulls`、`closed_at`，欄位意思與現在相同。
5. The `/api/load` 對已關的任務 shall 保留 `line.waiting`、`waiting_items`、`anomaly`、`anomaly_reasons`、`current`、`unknown_labels`、`previous_state`，欄位意思與現在相同。
6. The `/api/load` 的回應 shall 在 496 筆任務（其中 10 筆開著）的夾具上不超過 2 MB。
7. When 回應大小超過上限, the 測試 shall 變紅，並印出實際的數字與上限。
8. The 這個上限 shall 跑在 `.factory/checks.json` 的 `commands.test` 裡，CI 擋得到。

## Requirement 2: 其他頁面在已關的任務上顯示的內容不變

**User Story:** 身為廠主，我希望歷史頁、已完成頁、手機產線頁精簡前後一樣，以便沒有東西悄悄變成空的。

#### Acceptance Criteria

1. The 歷史頁 shall 對每一筆已關的任務顯示與精簡前相同的「走過幾站」與「退回幾次」。
2. The 已完成頁與手機產線頁 shall 對已關的任務顯示與精簡前相同的內容。
3. If 某個畫面在已關的精簡任務上讀了被拿掉的 `stations` 或 `edges`, then the 測試 shall 變紅。
4. When `/api/poll` 的重讀回來, the 前端 shall 不把已關的任務的精簡版當成完整版存起來。

## Requirement 3: 任務頁打開已關的任務，動作紀錄照樣看得到

**User Story:** 身為廠主，我希望打開已關的任務時看到完整的動作紀錄，以便事後查它怎麼做到的。

#### Acceptance Criteria

1. When 任務頁或決定頁打開一筆已關的任務而手上只有精簡版, the 前端 shall 向 `/api/tasks/:n` 讀這一筆的完整版。
2. While 完整版還沒讀回來, the 任務頁 shall 顯示讀取中，不畫空的站與時間線。
3. If `/api/tasks/:n` 讀失敗, then the 任務頁 shall 顯示失敗原因的原文與重試的方式，不畫空的站與時間線。
4. When 完整版讀回來, the 任務頁 shall 顯示與精簡前相同的站、時間線與動作紀錄。
5. The 任務頁 shall 對同一筆任務在同一次打開期間最多讀一次完整版，重讀（`/api/poll`）不重複讀。
6. The 任務頁 shall 對開著的任務不多打 `/api/tasks/:n`。
