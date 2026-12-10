# 設計文件 — unknown-wording

## 1. Overview

把「不知道在不在等」換成「關聯未知」。只換字，不動判斷規則。範圍是三處畫面字串、名詞表、`blocked-by-who` 規格、註解與測試。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 卡片、詳細頁、`CONTEXT.md`、`blocked-by-who`、測試與註解用同一個詞 | 改 `waitingOn` 的 `unknown` 判斷 |
| 沒有憑證時寫「關聯未知・沒有憑證」 | 改「關係讀不到」「沒有憑證，讀不到關係」「關係還沒讀」 |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| 改字 | 全部要改的字串、名詞表、規格、註解與測試，一塊做完 |

只有一塊。字串與測試期望、名詞表與讀名詞表的測試（`blockHelp.test.ts` 的 `b.terms` 來自 `CONTEXT.md`）互相咬住，拆開任何一塊合併後 CI 都會紅（`fac-spec` 5.3 第一關）。

## 4. Architecture

不變。卡片字串由 `src/web/map/classify.ts` 產生，詳細頁字串寫在 `src/web/detail/BlockedNow.tsx`。

## 5. File Structure Plan

| 檔案 | 改什麼 |
|---|---|
| `src/web/map/classify.ts` | 兩個字串：「關聯未知・沒有憑證」「關聯未知」 |
| `src/web/map/classify.test.ts` | 三處期望 |
| `src/web/map/blocked.test.tsx` | 兩處期望 |
| `src/web/map/PipelineMap.tsx` | 註解 |
| `src/web/detail/BlockedNow.tsx` | 字串「⚠ 讀不到擋住者，關聯未知」 |
| `src/web/detail/BlockedNow.test.tsx` | 測試名與期望 |
| `src/web/standing/cells.ts`、`cells.test.ts` | 註解與測試名 |
| `src/server/glossary/blockHelp.test.ts` | 測試名與 `terms` 期望 |
| `CONTEXT.md` | 第 292、368、417 行 |
| `specs/blocked-by-who/requirements.md`、`design.md`、`tasks.md`、`ui/blocked.html` | 指定畫面用字的地方 |

## 6. Components & Interfaces

全部 Summary Only：每一處把原字串換成新字串，不改型別與介面。

| 畫面字串 | 從哪來 |
|---|---|
| 卡片「關聯未知」「關聯未知・沒有憑證」 | `classify.ts` 的文字函式，依 `relations.phase` 與 `status`，既有 |
| 詳細頁「讀不到擋住者，關聯未知」 | `BlockedNow.tsx` 的 `view.kind === "unknown"`，既有 |

換字時：`CONTEXT.md` 的「不知道在不在等」只換這個詞，「關係還沒讀」等其他句子不動。`blocked-by-who` 的「關係讀不到」「沒有憑證，讀不到關係」不動。

## 7. Data Models

無變動。

## 8. System Flows

不變。這一塊沒有新增輪詢或計時器，每次渲染的成本與改字前相同。

## 9. Testing Strategy

- 既有測試的期望字串改成新字；`npm test`（`checks.json` 的 `commands.test`）要全綠。
- 全 repo 搜「不知道在不在等」，`specs/unknown-wording/` 與歷史紀錄以外沒有結果。
- 判斷規則的測試（讀不到不算在等、不算待派工）不改期望，只改字，仍要過，證明行為不變。

## 10. Integration & Migration Notes

一個 PR。`blocked-by-who` 是已核准規格，這裡只改字，不改它的意思。

## 11. Open Questions / Risks

- 「關聯未知・沒有憑證」的「・」是全形中點，與廠主對話一致。
- 卡片是否放得下由 #688 與驗證站證據看；這一筆只換字。

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| Requirement 1.1、1.2、1.3 | `classify.ts`、`classify.test.ts`、`blocked.test.tsx` |
| Requirement 1.4 | 不改的字串，`blocked.test.tsx` 既有期望 |
| Requirement 2.1、2.2 | `BlockedNow.tsx`、`BlockedNow.test.tsx` |
| Requirement 3.1、3.2 | `CONTEXT.md`、`specs/blocked-by-who/` |
| Requirement 3.3 | 全部測試檔 |
| Requirement 3.4 | 只換字串，判斷規則的既有測試不改期望 |

塊都對得到驗收條件，驗收條件都對得到塊。
