# 實作任務 — severity-rarity-colors

- [ ] 1. 四色與重大卡
- [ ] 1.1 換四個等級變數、重大徽章字色、重大卡的色
  - 改 `src/web/styles.css`：`--sev-s3`、`--sev-s2` 的亮暗值照 design 6.1 的色值表；`.sev.s3` 的字色亮暗都用深色
  - `.status-card.is-major` 的底線與圖示色改讀 `--sev-s3`；`.is-anomaly` 不動
  - 改 `standing.test.tsx` 那一條比對，並加樣式測試比對四個變數
  - 可觀察完成狀態：`styles.css` 的亮暗兩組都有四個 `--sev-*`，`--sev-s3` 亮色是 `#f5a800`、深色是 `#ffd43b`，`--sev-s2` 亮色是 `#7048e8`、深色是 `#b197fc`；`.status-card.is-major` 的規則讀 `--sev-s3`、`.is-anomaly` 仍讀 `--card-red`；`--card-wait` 沒有變
  - 驗證站證據：首頁狀態列與產線圖的四色，亮暗各一張
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_
  - _Boundary: 四色與重大卡_

- [x] 2. 任務卡
- [x] 2.1 任務卡拿掉三角、hover 寫出等級名
  - `MapCard.tsx` 的 `MARK` 只留 `unrated`，刪掉用不到的 import
  - Tooltip 的 `label` 改成 `` `${full}，${levelName}` ``
  - 改 `MapCard.test.tsx`
  - 可觀察完成狀態：重大、重要、留意、一般的卡沒有 `.mc-sev`；還沒分級的卡有 `.mc-sev` 與問號；Tooltip 的 label 含「重大」「重要」「留意」「一般」「還沒分級」之一，與 `aria-label` 同字串；標題為空時 label 仍是 `#編號，等級名`
  - 驗證站證據：產線圖上四級加還沒分級各一張卡，hover 一張看跳出的字
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_
  - _Boundary: 任務卡_

- [ ] 3. 等級徽章
- [ ] 3.1 徽章拿掉三角、留名字
  - `SeverityBadge.tsx` 刪 `MARK` 與三角，`unrated` 不動
  - 改 `severity.test.tsx`
  - 可觀察完成狀態：重大與重要的徽章不含 `svg`，文字是等級名；留意、一般同前；還沒分級的徽章含問號 `svg` 與「還沒分級」
  - 驗證站證據：詳細頁與待決定頁的徽章與外框
  - _Requirements: 3.1, 3.2, 3.3_
  - _Boundary: 等級徽章_
