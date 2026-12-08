# 設計稿截圖

`../*.dc.html` 要在設計畫布的執行環境才畫得出來（它載入 `./support.js`，repo 裡沒有）。工人在容器裡打不開，所以這裡放截圖，給實作站對照、給驗證站做「設計稿 vs 實際畫面」的並排截圖。

2026-12-08 從線上版（https://claude.ai/artifact/MEDW6qREgY7uWaMzQ5tyo2 ，版本 `1796689046-c7af`）播放模式截的。電腦版是「填滿」模式、100%，視窗寬約 1568 px，太長的分段截，段與段之間有重疊。右下角的「Tree」是畫布的按鈕，不是設計的一部分。

| 檔案 | 設計稿 |
|---|---|
| `Main-1.png`、`Main-2.png` | `Main.dc.html` 1 產線總覽 |
| `Decision-1.png`、`Decision-2.png` | `Decision.dc.html` 2 關卡決定 |
| `TaskDetail-1.png` 至 `TaskDetail-3.png` | `TaskDetail.dc.html` 3 任務詳細 |
| `History-1.png`、`History-2.png` | `History.dc.html` 4 已完成 |
| `MobileHome.png` | `MobileHome.dc.html` M1（縮放 65%） |
| `MobileSpec.png` | `MobileSpec.dc.html` M2（縮放 54%，底部被裁掉一段） |
| `MobileAnswer.png` | `MobileAnswer.dc.html` M3（縮放 85%） |

精確的數值（px、顏色、字級）以 `.dc.html` 原始碼為準，截圖看的是排版。
