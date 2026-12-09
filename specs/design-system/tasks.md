# 實作任務 — design-system

三塊都是文件與測試，沒有畫面。每一塊的驗證都是「沒有可操作的畫面」，證據指向測試。

- [x] 1. 規範文件
- [x] 1.1 寫 `docs/design-system.md`
  - 開頭寫明基底是 IBM Carbon、授權是 Apache-2.0，並說明是改寫
  - 寫「優先順序」一節：與 `docs/design/ui-remap/`、`specs/console/design.md` 衝突以本規範為準；與 `SPEC.md` 的不變量衝突，本規範讓步
  - 寫七個文字角色的表，Mantine 寫法照 requirements 的角色對照表
  - 寫排版規則：截斷、Flex 子項目的 `miw={0}` 加 `truncate`、截斷時用 Tooltip、主數字與次要數字基線對齊
  - 寫 Status Card 的三段結構與四種外框狀態，各狀態對到一個主題色階
  - 寫六種資料各一條規則：數字、ID 與版本與時間戳、狀態、長文字、空狀態、讀取失敗
  - 全文用繁體中文、句子短，不出現 Tailwind class 與十六進位色碼
  - 可觀察完成狀態：`docs/design-system.md` 存在；含「IBM Carbon」與「Apache-2.0」；含七個角色名與 `running`、`warning`、`error`、`idle`；不含 `text-` 開頭的 Tailwind class 與 `#` 開頭的十六進位色碼；字元數不超過 2000；有一個 Vitest 測試檢查以上各項，`npm test` 綠
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 4.1, 4.2, 4.3, 4.4, 5.1, 5.3, 5.4_
  - _Boundary: 規範文件_
  - 驗證：沒有可操作的畫面。證據指向測試

- [ ] 2. 路徑宣告
- [ ] 2.1 在 `contract.json` 宣告規範路徑
  - 在 `.factory/contract.json` 最上層加 `"design": { "system": "docs/design-system.md" }`
  - 在 `src/server/contract.test.ts` 加一條測試：讀 `design.system`，斷言那個檔案存在
  - 不改 `CLAUDE.md`
  - 腳手架 #151 若已定別的欄位名，照它的名字寫，並在 PR 說明寫出來
  - 可觀察完成狀態：`contract.json` 是合法 JSON，`design.system` 的值是 `docs/design-system.md`；新測試在檔案存在時綠、把路徑改成不存在的檔案時紅；既有的 `preview` 與 `allowance` 測試仍綠；`CLAUDE.md` 沒有出現 `design-system`
  - _Requirements: 6.1, 6.2, 6.3_
  - _Boundary: 路徑宣告_
  - 驗證：沒有可操作的畫面。證據指向測試

- [x] 3. 既有文件對齊
- [x] 3.1 改掉既有文件裡與規範衝突的幾處
  - 先讀完 `docs/design-system.md`，再讀 `docs/design/ui-remap/README.md`、`specs/console/design.md`、`docs/tech-spec.md`，列出衝突
  - `docs/design/ui-remap/README.md` 第 8 到 9 行的「設計系統」連結，改成指向 `docs/design-system.md`
  - `docs/tech-spec.md` 前端那一列後面加一句指向規範
  - `specs/console/design.md` 只改衝突的句子。沒有衝突就不改
  - 不改 `docs/design/ui-remap/design/` 底下的 `.html` 與 `.png`。其中與規範不同的值，記在 PR 說明
  - 衝突超過五處就停下來，在任務上問廠主，不硬改
  - 可觀察完成狀態：PR 說明列出查過的三份文件與每一處改動，沒有衝突的寫「查過，沒有衝突」；`docs/design/ui-remap/README.md` 的「設計系統」那一段含 `docs/design-system.md`，不再把外部連結當唯一來源；`docs/tech-spec.md` 前端那一列含 `docs/design-system.md`；`SPEC.md` 與 `src/` 沒有任何變動；`npm test` 綠
  - _Requirements: 5.2, 5.3, 4.4_
  - _Boundary: 既有文件對齊_
  - _偏離原計畫：沒有加測試。任務寫明 `src/` 不能有任何變動，所以改動只用 grep 確認，沒有 Vitest 測試守著。_
  - 驗證：沒有可操作的畫面。證據指向測試與 PR 說明
