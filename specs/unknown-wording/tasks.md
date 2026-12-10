# 實作任務 — unknown-wording

- [x] 1. 改字
- [x] 1.1 畫面字串與測試
  - `src/web/map/classify.ts`：兩個字串換成「關聯未知・沒有憑證」「關聯未知」
  - `src/web/detail/BlockedNow.tsx`：換成「⚠ 讀不到擋住者，關聯未知」
  - 同步改 `classify.test.ts`、`blocked.test.tsx`、`BlockedNow.test.tsx`、`blockHelp.test.ts`、`cells.test.ts` 的期望與測試名，以及 `PipelineMap.tsx`、`cells.ts` 的註解
  - 可觀察完成狀態：測試期望新字串且全綠；卡片文字測試涵蓋讀取失敗、沒有憑證兩種，「關係還沒讀」的期望不變；「讀不到就不算在等、不算待派工」的既有測試期望沒改
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 3.3, 3.4_
  - _Boundary: 改字_
- [x] 1.2 名詞表與已核准規格
  - `CONTEXT.md` 第 292、368、417 行的「不知道在不在等」改成「關聯未知」
  - `specs/blocked-by-who/` 的 `requirements.md`、`design.md`、`tasks.md`、`ui/blocked.html` 指定畫面用字的地方改成「關聯未知」；「關係讀不到」「沒有憑證，讀不到關係」不動
  - 可觀察完成狀態：全 repo 搜「不知道在不在等」，`specs/unknown-wording/` 以外沒有結果；`blockHelp.test.ts` 的 `terms` 期望仍過
  - _Requirements: 3.1, 3.2_
  - _Boundary: 改字_
