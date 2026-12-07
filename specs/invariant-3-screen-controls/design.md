# 設計文件 — invariant-3-screen-controls

## 1. Overview

只改 `SPEC.md` 的不變量 3 一句話，加上「畫面控制項」的例外，並在表後的說明舉兩個例子。不動程式碼，不動其他不變量。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 不變量 3 用「不改 GitHub 狀態」當條件寫出例外 | 改不變量 5、10 與其他編號 |
| 舉「允許桌面通知」「知道了」當例子 | 改 `specs/gate-notify/` |
| 保留「跑派工」的例外 | 改控制台程式碼 |
| 確認亮暗切換屬於例外 | 為亮暗切換新增 GitHub 事件 |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| B1. 不變量 3 改寫 | 只改 `SPEC.md` 表格第 3 列與表後說明段 |

只有一塊。它合併後 CI 不受影響，因為不碰程式碼。

## 4. Architecture

沒有架構改動。`SPEC.md` 是驗證站的判準來源，這次改的是判準的字面。

## 5. File Structure Plan

| 檔案 | 改什麼 |
|---|---|
| `SPEC.md` | 表格第 3 列的字句。表後說明（現有「第 3、9 條驗證站在預覽裡驗不到…」那一段）旁補例子 |

不新增檔案。`.factory/contract.json` 不動，沒有新的預覽情境。

## 6. Components & Interfaces

### 6.1 不變量 3 字句（Full Block）

這一塊是驗證站的判準，字面要精確，所以標 Full Block。

| 項目 | 規定 |
|---|---|
| 主句 | 保留「控制台每一個會改 GitHub 狀態的按鈕，都落成一個 GitHub 事件」的語意 |
| 例外一 | 「跑派工」，照舊 |
| 例外二 | 只影響畫面本身、不改 GitHub 狀態的控制項，不落成事件 |
| 「改 GitHub 狀態」的範圍 | 任務的標籤、`spec.json`、PR、repo 的檔案。出自 Requirement 2 第 3 條 |
| 例子 | 「允許桌面通知」「知道了」。放在表後說明，不放進表格那一格，讓那一格仍是一句斷言 |
| 瀏覽器偏好 | 亮暗選擇存在 `localStorage`，屬於畫面本身。不是憑證，不衝突不變量 2 |
| 不含 | 「應」「盡量」之類的願望詞 |

邊界條件：

- 一顆控制項同時改畫面又改 GitHub 狀態：它改了 GitHub 狀態，所以必須落成事件，不適用例外。
- 控制項不改 GitHub 狀態但作用在任務：不變量 5 照樣管它。例外不免除不變量 5。

### 6.2 亮暗切換（Summary Only）

`src/web/Shell.tsx` 的 `SegmentedControl` 只呼叫 Mantine 的 `useMantineColorScheme`，不呼叫 GitHub。套用例外，不需要改它。

## 7. Data Models

無。

## 8. System Flows

無。這次改動沒有請求流程。

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 |
|---|---|
| 不變量 3 字句含兩個例外與「改 GitHub 狀態」的條件 | 審查站讀 `SPEC.md` 的 diff |
| 其他不變量的內容與編號沒變 | 審查站對照 diff，只有第 3 列與說明段有改動 |
| 沒有程式碼改動 | diff 只有 `SPEC.md` |
| 驗證站沒有畫面可錄 | 驗證：沒有可操作的畫面，證據指向 diff |

## 10. Integration & Migration Notes

單一 PR。合併後驗證站讀到新字面。`specs/gate-notify/design.md` 6.2 不需要改。

## 11. Open Questions / Risks

| # | 事項 |
|---|---|
| 1 | 不變量 10（三站「沒有退回以外的按鈕」）是否涵蓋畫面控制項：不處理，建議另開一筆任務（requirements 第 2 題）。廠主已預先核准整份規格，視為接受這個建議 |
| 2 | 風險：「改 GitHub 狀態」邊界模糊時驗證站要猜。用 6.1 的四種範圍與兩個例子降低 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1 例外寫明 | 6.1 例外二 |
| R1.2 保留跑派工 | 6.1 例外一 |
| R1.3 仍是可驗證的斷言 | 6.1 不含願望詞；例子放表後 |
| R1.4 其他不變量不變 | 5（只改第 3 列與說明段）、9 |
| R1.5 主句原意不被稀釋 | 6.1 主句、邊界條件 |
| R2.1 條件而非列舉 | 6.1 例外二 |
| R2.2 舉兩個例子 | 6.1 例子 |
| R2.3 改任務標籤、`spec.json`、PR、檔案要落成事件 | 6.1「改 GitHub 狀態的範圍」 |
| R3.1 亮暗切換屬例外 | 6.2 |
| R3.2 不新增事件 | 6.2 |
