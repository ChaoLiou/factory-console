# 設計文件 — multi-pr-closed

## 1. Overview

異常的判法在 `src/server/line/derive.ts` 的 `deriveLine`（步驟 6）。要改兩處：

1. 「對到幾個 PR」只數狀態是 `open` 或 `merged` 的 PR。
2. 任務 `state === "closed"` 時，`anomaly` 是 `false`、`anomaly_reasons` 是空陣列，三種原因都不判。

其他地方（異常框、狀態列筆數、卡片與任務頁的標記）都從 `line.anomaly` 讀，不另外判，所以不用改。只有 `CONTEXT.md` 的句子要跟著改。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 多PR 不算已關閉沒合併的 PR | 改 PR 區塊的列表。已關閉的 PR 照樣列出 |
| 已關掉的任務不判異常 | 改開著的任務的多狀態、例外判法 |
| 改 `CONTEXT.md` 的判法句子 | 改 `SPEC.md` 的不變量 |
| 補測試 | 動已關掉任務的 `current`、步驟與所在框 |

## 3. Boundary Commitments

只有一塊：

- **B1 異常判法**：`deriveLine` 的判法、`CONTEXT.md` 的句子、對應的測試。三者互相對照，拆開會讓任一邊單獨合併後與另一邊不符，所以放同一塊。

## 4. Architecture

判法只在伺服器端的 `deriveLine` 一處。`derivePlace` 對已關掉的任務本來就回 `null`（`place.ts` 的 `task.state !== "open"`），所以已關掉的任務不會落進異常框；它被當成異常，只是 `line.anomaly` 為 `true`，卡片與任務頁讀它顯示標記。

改成在 `deriveLine` 一處收斂，前端各處讀 `line.anomaly`，自然跟著走。

## 5. File Structure Plan

| 檔案 | 改什麼 |
|---|---|
| `src/server/line/derive.ts` | 步驟 6：數 PR 時過濾狀態；已關掉時不列原因 |
| `src/server/line/derive.test.ts` | 補測試 |
| `CONTEXT.md` | 「這個產品」那一節的多PR、多狀態、例外與狀態格的異常那一條 |

## 6. Components & Interfaces

### B1 異常判法 — Full Block

介面不變：`deriveLine(input: LineInput): Line`，`Line.anomaly`、`Line.anomaly_reasons` 欄位不變，前端沒有新欄位要接。

| 規則 | 說明 |
|---|---|
| 算進去的 PR | `pulls.filter((p) => p.state === "open" || p.state === "merged")`，記為 `counted` |
| 多PR | `counted.length >= 2` 才加原因；原因文字的個數與編號都只用 `counted` |
| 已關掉 | `task.state === "closed"` 時不加任何原因，`anomaly` 為 `false` |
| 開著的任務 | 多狀態、例外照舊 |
| 不動的東西 | `merged` 與「上線」節點照舊用全部 `pulls`；`comments` 仍收全部 PR 的留言；`current` 的算法不動 |

邊界條件：

- 沒有 PR：`counted` 是空的，不判多PR。
- PR 全是 `closed`：不判（驗收 1.4）。
- 一個 `merged` 加一個 `closed`，任務已關掉（#511）：不異常，`current` 仍是「上線」。
- 任務開著、兩個 `closed` 加一個 `open`：不判多PR。

畫面欄位來源（沒有新增畫面，只列受影響的）：

| 畫面欄位 | 來源 |
|---|---|
| 卡片與任務頁的異常標記 | 既有的 `Line.anomaly` |
| 異常原因文字 | 既有的 `Line.anomaly_reasons` |
| 狀態列的異常筆數 | 既有的 `tasksInBox(tasks, "異常")`，已關掉的任務 `place` 是 `null`，本來就不在內 |

### CONTEXT.md — Summary Only

把多PR 的判法改成「`pulls` 之中狀態是未合併或已合併的，長度大於等於 2」；多狀態、多PR、例外三條與狀態格的說明各補一句「任務已關掉不判」。只改與新判法不符的句子，不重寫整節。

## 7. Data Models

沒有新增。`PullInfo.state` 已有 `open`、`closed`、`merged` 三種。

## 8. System Flows

`listPulls` → `matchPulls` 對好這筆任務的 PR → `deriveLine` 過濾並判異常 → `derivePlace` 用 `line.anomaly` 決定所在框 → 前端讀 `line` 顯示。只有第三步改。

## 9. Testing Strategy

在 `derive.test.ts` 加案例：

- 一個 `merged` 加一個 `closed`、任務已關掉：不異常，原因空。
- 一個 `open` 加一個 `closed`、任務開著：不判多PR。
- 一個 `open` 加一個 `merged`、任務開著：判多PR，原因文字只列這兩個。
- 兩個 `closed`、任務開著：不判多PR。
- 已關掉、同時帶兩個狀態標籤：不異常。
- 已關掉、狀態標籤不在派工表：不異常。
- 開著、同時帶兩個狀態標籤：照舊異常（驗收 2.4）。

## 10. Integration & Migration Notes

單一 PR，沒有上線順序問題。控制台不存狀態，下一次請求就用新判法。

## 11. Open Questions / Risks

- `Line.unknown_labels` 在已關掉的任務上仍可能非空。它是事實清單，不是「異常原因」，本設計不動它；實作站要順手確認前端沒有拿它單獨當異常標記，有的話列進回報。
- `anomalySub` 用 `unknown_labels` 在異常框裡分「例外」，已關掉的任務不在框內，不受影響。

## 12. Requirements Traceability

| 驗收條件 | 對到的塊 |
|---|---|
| 1.1、1.2、1.3、1.4、1.5 | B1 異常判法（算進去的 PR、多PR） |
| 2.1、2.2、2.3 | B1 異常判法（已關掉） |
| 2.4 | B1 異常判法（開著的任務） |
| 2.5 | B1 異常判法：`derivePlace` 已關掉回 `null`，不再被 `line.anomaly` 影響 |
| 3.1、3.2 | B1 異常判法：畫面欄位來源 |
| 3.3 | B1 邊界條件（#511） |
| 範圍：`CONTEXT.md`、測試 | B1 CONTEXT.md、Testing Strategy |
