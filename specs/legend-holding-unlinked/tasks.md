# 實作任務 — legend-holding-unlinked

- [ ] 1. 圖例與沙漏換色
- [ ] 1.1 圖例補上「在等」與「關聯未知」
  - `MapLegend.tsx` 第一組在待派工之後加 `holding`、`unlinked` 兩個 `StateIcon`
  - 可觀察完成狀態：渲染 `MapLegend`，第一個 `.legend-group` 依序有進行中、待決定、待派工、在等、關聯未知五個 `.state-icon`，文字各自可見；元件測試看得到
  - _Requirements: 1.1, 1.2, 1.3, 3.1_
  - _Boundary: 圖例與沙漏換色_
- [ ] 1.2 沙漏改成待派工的顏色
  - `styles.css` 的 `.state-icon.holding .state-glyph` 亮色改 `#868e96`、深色改 `#adb5bd`，與 `.queued` 同值
  - 不動 `.state-icon.unlinked`
  - 可觀察完成狀態：測試讀 `styles.css`，`holding` 與 `queued` 的亮色、深色底色相同；`unlinked` 仍是 `#0b7285`／`#66d9e8`；卡片上在等的 `.map-card.holding` 虛線框與「在等」文字的既有測試仍綠
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 3.2_
  - _Boundary: 圖例與沙漏換色_
- 驗證站證據：手機寬度與 1024 寬的圖例各錄一次，沒有水平捲動；亮色與深色各有一張，看得到在等卡片與圖例的沙漏同為灰色；站別抽屜裡的沙漏同色。_Requirements: 1.4, 2.2, 4.1_
