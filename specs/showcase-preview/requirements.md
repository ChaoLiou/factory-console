# 需求文件 — showcase-preview

## 專案描述

#1024（PR #1039）做了展示版：`VITE_SHOWCASE=1` 建出 `dist/showcase`，是純靜態檔。它的證據缺了兩條不變量：頂端列每個畫面有快照時間；產線地圖、站的抽屜、任務頁、動作紀錄頁沒有動作控制項。原因是驗證站只能照 `contract.json` 的 `preview.up_command` 起預覽，而那一條只起一般預覽（4870），展示版沒有人起，所以一張都沒錄到。

這一筆讓同一條 `preview.up_command` 也把展示版起在另一個位址，並在 `preview.scenarios` 登記怎麼打開它。驗證站讀的是 checkout 的 `contract.json`（`.factory/preview.sh` 從工作目錄讀），而驗證站停在 PR 的 head commit，所以 #1039 要把這一筆合併進來才讀得到。

## 範圍界定

**本次範圍包含：**
- `.factory/contract.json` 的 `preview.up_command`：建展示版，並用靜態伺服器把 `dist/showcase` 起在另一個位址
- `.factory/contract.json` 的 `preview.scenarios`：加一條展示版的情境
- 一支起靜態伺服器的小腳本，放在 `scripts/showcase/`
- 在 #1039 與 #1024 上留言，說明合併之後要怎麼重跑

**本次範圍不包含（相鄰但不擁有）：**
- `build:showcase` 這個指令本身與展示版前端：那是 #1024（PR #1039）的事，這一筆只呼叫它
- 改 `.factory/preview.sh` 或 `fac-verify`：共用零件，雜湊守它。這一筆的做法不需要改它們
- 重跑 #1024 的驗證：那是派工在 #1039 合併 main 之後的事
- 展示版的資料來源與快照格式：#1018 `showcase-snapshot` 已定
- 展示版上線到 GitHub Pages：預覽裡的展示版只給驗證站錄影用

### 沒有人答，照建議走

派工把「需求與畫面」交給工人，下面三題沒有人答，照建議走。

| # | 題目 | 照建議走 | 猜錯了要改哪裡 |
|---|---|---|---|
| 1 | 驗證站讀 main 還是 PR commit 的合約宣告？ | 讀 PR commit 的（`preview.sh` 讀工作目錄，驗證站停在 PR head）。所以這一筆合併進 main，再讓 #1039 合併 main，不併進 #1039 | 若其實讀 main：不用改規格，#1039 少一步合併 |
| 2 | 用什麼伺服器、什麼位址？ | 用已有的依賴 `@hono/node-server` 寫一支 `scripts/showcase/serve.mjs`，位址 `127.0.0.1:4871`。不新增依賴 | 要換位址或換伺服器：改 `contract.json` 與那支腳本 |
| 3 | main 上還沒有 `build:showcase`，起預覽會不會壞？ | 不會壞：沒有那個指令就只起一般預覽，行為跟現在一樣。這樣這一筆可以先於 #1039 合併 | 若要等 #1039：這一筆改成 `--blocked-by` #1024，其餘不變 |

## Requirement 1: 預覽把展示版起在另一個位址

**User Story:** 身為驗證站，我希望照 `preview.up_command` 起預覽時，展示版也跟著起來，以便錄得到展示版的畫面。

#### Acceptance Criteria

1. When `preview.up_command` 執行且 `build:showcase` 存在, the 預覽 shall 建出 `dist/showcase` 並在 `127.0.0.1:4871` 供應它。
2. The 展示版伺服器 shall 只綁 `127.0.0.1`，只回 `dist/showcase` 底下的靜態檔，不接受寫入的請求方法。
3. If `build:showcase` 不存在, then the `preview.up_command` shall 只起一般預覽，並照樣在 4870 回應。
4. If 展示版建置失敗, then the `preview.up_command` shall 照樣起一般預覽，並把失敗寫進 `.factory/tmp/preview.log`。
5. The 展示版伺服器 shall 不使用 4870。
6. The 展示版的 `dist/showcase` shall 用 seed 快照建出，不碰生產控制台，不帶任何憑證。

## Requirement 2: 登記展示版情境

**User Story:** 身為驗證站，我希望在 `preview.scenarios` 讀得到展示版怎麼打開，以便不判「預覽操作不到」。

#### Acceptance Criteria

1. The `contract.json` 的 `preview.scenarios` shall 有一條展示版的情境，寫明位址 `http://127.0.0.1:4871/` 與 `from` 指向 `specs/showcase-preview/`。
2. The 那一條情境 shall 寫明可以錄到的畫面：產線地圖、站的抽屜、任務頁、動作紀錄頁，與每個畫面頂端列的快照時間。
3. The `contract.json` shall 維持 `preview.address` 為 `http://127.0.0.1:4870`。

## Requirement 3: 兩條不變量錄得到

**User Story:** 身為廠主，我希望 #1024 重跑驗證時展示版的畫面有錄影與截圖，以便看到兩條不變量成立。

#### Acceptance Criteria

1. When 驗證站在合併過這一筆的 PR commit 上起預覽, the 展示版 shall 在 4871 回應首頁。
2. When 驗證站打開展示版的每個畫面, the 頂端列 shall 顯示快照時間。
3. When 驗證站打開展示版的產線地圖、站的抽屜、任務頁、動作紀錄頁, the 畫面 shall 不渲染任何動作控制項。

## Requirement 4: 一般預覽不受影響

**User Story:** 身為驗證站，我希望加了展示版之後一般預覽照舊，以便其他任務的證據不變。

#### Acceptance Criteria

1. The 一般預覽 shall 照舊在 4870 回應，`seed.ready_check` 照舊通過。
2. When 展示版伺服器起不來, the 一般預覽 shall 照樣起來。
3. When `preview.sh down` 執行, the 展示版伺服器 shall 與一般預覽一起收掉。
