# 實作任務 — seed-traces-consistency

來源任務：#95。對應 `requirements.md` 與 `design.md`（都已核准）。

兩塊有先後：Boundary 2 等 Boundary 1。

- [x] 1. 動作紀錄搬家
- [x] 1.1 搬動 `seed/traces/` 並更新引用它的測試
  - `seed/traces/t101-implement-many-rounds.json` 改名為 `t112-implement-many-rounds.json`，13 個 span 的 `fac.task` 改 112
  - `seed/traces/t102-high-tokens-and-cost.json` 的三個 `fac-review` span，`fac.task` 改 109。四個 `fac-implement` span 不動
  - `seed/traces/t103-blocked-round.json` 的 `fac.skill` 與 span 的 `name` 改 `fac-spec`
  - `seed/traces/t101-triage-one-round.json` 與 `t107-not-a-station-skill.json` 不動
  - `src/server/seed-traces.test.ts` 的前四個 `it`，任務編號與站改成新位置
  - `scripts/seed-verify.test.mjs` 第 242、243 行的檔名改 `t112-implement-many-rounds.json`
  - 不改 `seed/issues.json`、`scripts/seed-verify.mjs`、`src/` 底下除測試以外的檔案
  - 可觀察完成狀態：`/api/tasks` 回的 #101 只有分辨站有動作紀錄（1 輪），實作站 `visited` 為假而且 `trace` 為空；#112 實作站有 13 輪；#109 審查站有 3 輪；#102 實作站 4 輪、審查站沒有動作紀錄；#103 規格站有 1 輪被擋的紀錄、實作站沒有。`seed/traces/` 裡沒有 `t101-implement-many-rounds.json`。`seed/issues.json` 與合併前逐字相同。`npm test`、`npm run build`、`npm run check:secrets` 都通過
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.3, 2.4, 4.1, 4.2, 4.3, 4.4_
  - _Boundary: 動作紀錄搬家_

- [x] 2. 一致性測試
- [x] 2.1 新增 `src/server/seed-consistency.test.ts`
  - 照 `seed-traces.test.ts` 的寫法，走真的 `createApp`、`createLineContext`、`createSeedSource`，打 `/api/tasks`
  - 比對寫成一個可以獨立呼叫的函式，不綁 `/api/tasks`：對每一筆任務、每一站，`trace` 有值而 `visited` 為假就回報不一致。不重算 `visited`
  - 另外掃 `seed/traces/*.json`，能 `JSON.parse` 的才收，建 `spanId → 檔名` 對照。壞檔略過。找不到檔名時，訊息的檔名寫「找不到」，仍然失敗
  - 正向 `it`：對真的初始資料跑比對，先斷言至少檢查到一輪動作紀錄，再斷言沒有不一致。`seed/traces/` 讀不到時失敗並指出目錄
  - 負向 `it`：用記憶體裡合成的任務與動作紀錄（#101 實作有紀錄、時間線只有分辨）餵進同一個比對函式，斷言它回報不一致，而且訊息含任務編號、站名、檔名
  - 不另寫八站以外 skill 與壞檔的過濾，那由 `readTraceIndex` 負責
  - 可觀察完成狀態：`npm test` 多出這個檔案的兩個 `it` 且都通過；把 `seed/traces/t112-implement-many-rounds.json` 暫時改回 `fac.task` 101，正向 `it` 失敗，訊息含「#101」、「實作」與該檔名；只有這一個新檔案被新增，`src/` 底下其餘檔案與 Boundary 1 之後逐字相同
  - _Requirements: 1.1, 1.2, 2.2, 3.1, 3.2, 3.3, 3.4, 3.5, 4.2, 4.3_
  - _Boundary: 一致性測試_
