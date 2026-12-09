# 實作任務 — ship-monitor-container

只有一個 Boundary，所以只開一筆子任務。它只改 `.factory/factory.json`。

任務內文要寫明：「廠主確認改工廠零件：『好』（廠主在 Claude Code 對話回答，2026-12-09，見 #441 留言『廠主確認』）」。實作站只在內文寫明時才動 `factory.json`（`fac-spec` 5.3）。

- [ ] 1. 宣告：兩站進 container
- [ ] 1.1 把 `fac-ship`、`fac-monitor` 加進 `worker.container.skills`
  - 在 `.factory/factory.json` 的 `worker.container.skills` 原有六項之後接上 `fac-ship`、`fac-monitor`
  - 原有六項的順序與拼法不動
  - 可觀察完成狀態：讀 `.factory/factory.json`，`worker.container.skills` 剛好八項，前六項依序是 `fac-intake`、`fac-triage`、`fac-spec`、`fac-implement`、`fac-review`、`fac-verify`，後兩項是 `fac-ship`、`fac-monitor`；兩個名字與 `.factory/tools.json` 的 `stations` 鍵逐字相同
  - _Requirements: 1.1, 1.2_
  - _Boundary: 宣告：兩站進 container_
- [ ] 1.2 改寫 `worker.container.note`
  - 去掉「其他照舊在本機」這一句與它暗示的「上線站、監控站在本機」
  - 不在 note 裡再寫一份站名清單，清單只留在 `skills`
  - 保留 `base_image`、CI 合併前檢查、瀏覽器與驗證站的那幾句
  - 可觀察完成狀態：`note` 裡沒有「其他照舊在本機」，也沒有任何一個 `fac-` 站名與 `skills` 清單對不上；`note` 仍提到 `base_image` 與 `fac-verify`
  - _Requirements: 1.5_
  - _Boundary: 宣告：兩站進 container_
- [ ] 1.3 確認改動只在那兩格
  - 不動 `factory.json` 的 `image`、`build`、`base_image`、`worker.command`、`isolation`、`dispatch`、`browser`、`monitor`、`trace`
  - 不新增 `{{…}}` 佔位字
  - 可觀察完成狀態：`git diff` 對 `.factory/factory.json` 只有 `worker.container.skills` 與 `worker.container.note` 的行；`factory.json` 仍是合法 JSON；搜 `{{` 沒有結果
  - _Requirements: 1.3, 3.4_
  - _Boundary: 宣告：兩站進 container_
- [ ] 1.4 不動起 container 的邏輯與憑證
  - 不改 `.factory/run-worker.sh`、`.factory/worker/`、`.factory/tools.json`
  - 不新增任何部署密鑰或權杖
  - 可觀察完成狀態：PR 的檔案清單只有 `.factory/factory.json`（與實作站自己的 `tasks.md` 勾選）；`run-worker.sh` 的 `mounts` 與 `docker run` 那一段沒有出現在 diff 裡
  - _Requirements: 1.4, 3.1, 3.2, 3.3_
  - _Boundary: 宣告：兩站進 container_
- 驗證站證據：沒有畫面可以錄。證據指向測試與動作紀錄（`fac-verify` 3.4）。能在驗證站的 container 裡看到的那一半：`node dist/server/monitor-log/cli.js errors` 與 `traffic` 各輸出一份 JSON；`.factory/traces/` 讀得到。**驗證站的 container 沒有權杖**（設計 9.1），所以 `.factory/gh-events.py` 與 `.factory/push-log.sh` 在它那裡跑不了。那兩件在證據裡標明「缺」，讓廠主在驗證關卡上決定：退回，或接受用合併後第一輪實際派工的動作紀錄補（設計 11 第 1 列）。對 Requirement 2.1、2.2、2.3、4.1、4.2。

## 工廠零件的確認

這一塊改 `factory.json`，廠主已確認：「好」（廠主在 Claude Code 對話回答，2026-12-09，回答「#441 建議確認，要改 `factory.json`；它的價值是補上架構層那一層，不急」）。改錯的後果：兩站拿到的權限與可讀的東西變了，而且不會叫。回滾是把兩項從 `skills` 拿掉。
