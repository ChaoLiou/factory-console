# 設計文件 — deploy-confirm

## 1. Overview

只改一份文件：`docs/tech-spec.md` 的「部署」那一節。補上三件事：怎麼確認生產回應得了、怎麼確認跑著的 commit、落後 main 時怎麼判斷。不改產品程式碼，不改更新程序。

廠主已答「待廠主答」那一題：照建議，用 `current` symlink 的目錄名確認 commit（#471 留言，「照建議」）。

## 2. Goals / Non-Goals

| | |
|---|---|
| Goals | 上線站讀完那一節，不用猜就知道三件事怎麼確認 |
| Non-Goals | 讓 `/api/health` 回 commit、改 `scripts/auto-update/run.mjs`、更新失敗通知、上線站在容器裡碰不到筆電（腳手架 #150）。理由見 requirements 的「不包含」 |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| 部署確認 | `docs/tech-spec.md`「部署」那一節多一小節，寫三件事。只有這一塊 |

## 4. Architecture

沒有新元件。確認方法只讀更新程序已經留下的東西：

| 東西 | 位置 |
|---|---|
| 回應得了 | `http://127.0.0.1:4870/api/health` |
| 跑著的 commit | `~/.local/share/factory-console/current` 這個 symlink 指向的目錄名 |
| 更新紀錄 | systemd journal，單元 `factory-console-update` |

## 5. File Structure Plan

| 檔案 | 動作 |
|---|---|
| `docs/tech-spec.md` | 改。「部署」那一節多一小節「確認上線」 |

## 6. Components & Interfaces

### 6.1 部署確認（Summary Only）

在「部署」那一節的表格之後、「換的時候守一條」之前，加一小節「確認上線」。內容依序：

1. 回應得了：`curl -fsS http://127.0.0.1:4870/api/health`，回 `ok` 只證明服務活著，不證明版本。
2. 跑著的 commit：`current` symlink 指向的目錄名。要確認某個 commit 上線了沒有，就拿該目錄名與該 commit 比對。
3. 兩者不同時：看該 commit 與跑著的 commit 之間改到的檔案。全部在 `specs/` 或 `docs/` 底下，落後是正常的，該 commit 算已上線；有任何一個不在，該 commit 還沒上線，去看 journal（單元 `factory-console-update`）。

沒有畫面，沒有資料欄位。

## 7. Data Models

不適用。

## 8. System Flows

```mermaid
flowchart TD
  A[要確認某個 commit] --> B[讀 current 的目錄名]
  B --> C{與該 commit 相同}
  C -->|是| D[已上線]
  C -->|否| E{改到的檔案都在 specs 或 docs}
  E -->|是| D
  E -->|否| F[還沒上線，看 journal]
```

| 節點 | 意思 |
|---|---|
| A | 上線站的輸入 |
| D | 已上線 |
| F | 沒更新成功，要看 `factory-console-update` 的紀錄 |

## 9. Testing Strategy

純文件。檢查方式是讀那一節，逐條對照 requirements 的驗收條件。沒有自動測試。

## 10. Integration & Migration Notes

只動一個檔案，合併即生效。不影響更新程序，也不觸發重新部署（只動 `docs/`）。

## 11. Open Questions / Risks

| | |
|---|---|
| 風險 | `current` 只在筆電本機讀得到。容器裡的上線站讀不到，那是腳手架 #150，不在這一筆 |
| 未決 | 無 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| Requirement 1.1、1.2 | 6.1 第 1 點 |
| Requirement 2.1、2.2 | 6.1 第 2 點 |
| Requirement 2.3 | 6.1 第 3 點 |
| Requirement 3.1、3.2 | 6.1 第 3 點 |
| Requirement 3.3 | 6.1 第 3 點（journal） |
