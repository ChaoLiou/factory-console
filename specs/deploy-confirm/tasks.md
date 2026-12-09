# 實作任務 — deploy-confirm

- [ ] 1. 部署確認
- [ ] 1.1 在 `docs/tech-spec.md` 的「部署」那一節加「確認上線」小節
  - 位置在「部署」那一節的表格之後、「換的時候守一條」之前
  - 寫回應得了：指令 `curl -fsS http://127.0.0.1:4870/api/health`，回 `ok` 只證明服務活著，不證明版本
  - 寫跑著的 commit：`~/.local/share/factory-console/current` 這個 symlink 指向的目錄名；確認某個 commit 上線了沒有，就拿該目錄名與該 commit 比對
  - 寫兩者不同時：看該 commit 與跑著的 commit 之間改到的檔案。全部在 `specs/` 或 `docs/` 底下，落後是正常的，該 commit 算已上線；有任何一個不在，該 commit 還沒上線，要看更新程序的紀錄
  - 寫更新程序的紀錄在 systemd 的 journal，單元是 `factory-console-update`
  - 只改 `docs/tech-spec.md`，不動產品程式碼、`scripts/auto-update/run.mjs`、`.factory/contract.json`
  - 可觀察完成狀態：`docs/tech-spec.md` 的「部署」那一節在表格之後、「換的時候守一條」之前，有「確認上線」小節；小節內同時含 `curl -fsS http://127.0.0.1:4870/api/health`、`~/.local/share/factory-console/current`、`specs/`、`docs/`、`factory-console-update` 這幾個字串；這次變更的 diff 只有 `docs/tech-spec.md` 一個檔案
  - 驗證：沒有可操作的畫面。證據指向 diff 與 `docs/tech-spec.md` 那一節的內文
  - _Requirements: 1.1, 1.2, 2.1, 2.2, 2.3, 3.1, 3.2, 3.3_
  - _Boundary: 部署確認_
