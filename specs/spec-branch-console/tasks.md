# 實作任務 — spec-branch-console

三塊依序做：B-A、B-B、B-C。每一塊都沒有可操作的畫面，驗證站照 `fac-verify` 3.4 不錄影，證據指向測試。每一塊合併之後 CI 都是綠的：B-A 只加沒人用的模組，B-B 只改讀，`commitFile` 的簽名到 B-C 才換。

- [ ] 1. B-A 分支判定
- [ ] 1.1 新增 `src/server/source/spec-branch.ts`
  - 實作 `locateSpecBranch(request, issue)` 與 `isSpecBranchName(name)`，介面照 design 第 6 節
  - `branches/spec/<n>` 回 404 是 `absent`；其他錯誤丟出去；存在則用 `compare` 的 `ahead_by` 判 `merged` 或 `unmerged`
  - 回傳帶預設分支名與兩邊的 head sha
  - 可觀察完成狀態：`spec-branch.test.ts` 用假 `OctokitLike` 驗到三種判定各一條、`branches` 回 404 以外的錯誤時函式丟出例外、`isSpecBranchName("spec/12")` 回 12 而 `"spec/x"`、`"spec/12/a"` 回 null；`checks.json` 裡 `red_blocks_merge: true` 的檢查全過
  - 驗證：沒有可操作的畫面
  - _Requirements: 1.1, 1.2, 1.3, 1.6, 2.2_
  - _Boundary: B-A 分支判定_

- [ ] 2. B-B 讀
- [ ] 2.1 `listSpecFiles` 與 `listSpecFilesLight` 疊上未合併的 spec 分支
  - `types.ts`：`SpecFile` 加 `ref?: string`，改 `listSpecFiles` 的註解
  - `github.ts`：照 design 第 6 節 B-B 的七步；`compare` 結果以兩個 sha 為鍵記憶；檔頭補上這個模組層級快取的例外說明
  - 同一功能在兩條以上未合併分支時，只放一個內容為空字串、sha 為 `conflict:<功能名>` 的 `spec.json`
  - 可觀察完成狀態：`github.test.ts` 驗到：預設分支與未合併分支都有同一功能時回分支那一版且 `ref` 是 `spec/<n>`；分支上 `issue` 不符的舊副本不蓋掉預設分支；兩條分支指向同一功能時只回一個 `conflict:` 的 `spec.json`；`branches` 失敗時兩個函式都丟例外而不是回預設分支那一版；沒有任何未合併分支時回傳與改動前相同
  - 可觀察完成狀態：請求預算測試在「兩條未合併分支、sha 都沒變、`known` 滿」時，`listSpecFilesLight` 的請求數不超過 5，`compare` 與 `blobs` 為 0，超過就紅
  - 驗證：沒有可操作的畫面
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_
  - _Boundary: B-B 讀_

- [ ] 3. B-C 寫
- [ ] 3.1 `commitFile` 改落在 `spec/<n>`
  - `writer.ts`：簽名改成 `{ path, content, sha, message, issue, ref }`，步驟照 design 第 6 節 B-C 的 1 到 7
  - `issue` 不是正整數就不送；`merged` 不送並回明確訊息；`absent` 先 `POST git/refs` 再 `PUT`
  - 程式裡沒有任何一條路徑把 `branch` 設成預設分支
  - 可觀察完成狀態：`writer.test.ts` 掃全部請求，沒有任何一次 `PUT` 的 `branch` 是預設分支；分支不存在時 `POST git/refs` 在 `PUT` 之前，`POST` 失敗時沒有 `PUT`；分支已合併時零次寫入；分支上的檔 sha 與呼叫端給的不同時回 `STALE` 且零次 `PUT`；`issue` 缺或不是正整數時零個請求
  - 驗證：沒有可操作的畫面
  - _Requirements: 2.1, 2.2, 2.3, 2.7, 2.8, 3.1, 3.2, 3.3_
  - _Boundary: B-C 寫_
- [ ] 3.2 `specs.ts` 的 `editSpecFile`、`recheck`、`approveGate`、`returnGate` 傳 `issue` 與 `ref`
  - `editSpecFile` 與 `recheck` 讀不到 `issue` 就不送
  - 核准與退回的 commit 內容只改那一道與 `updated_at`，訊息維持「控制台核准 …」
  - 退回先 commit 成功才留言
  - 可觀察完成狀態：`specs.test.ts` 驗到：核准與退回的 commit 內容與原檔相比只有那一道的狀態欄位與 `updated_at` 不同；前一道沒核准、這一道不在等核准、sha 對不上時零次寫入；沒有 `issue` 時零個請求；退回的 commit 失敗時沒有留言，成功時有留言；送出失敗時回傳不是成功
  - 驗證：沒有可操作的畫面
  - _Requirements: 2.1, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 3.1, 3.3_
  - _Boundary: B-C 寫_
