# 設計文件 — get-origin-guard

## 1. Overview

`src/server/guard.ts` 的 `guard` 現在只在 POST 檢查 Origin。這一筆讓不是 POST 的請求也檢查：帶了 Origin 而且不在本機來源集合裡就回 403，沒帶就放行。POST 既有的三個檢查（沒帶 Origin 回 403、Origin 不對回 403、Content-Type 不對回 415）不動。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 不是 POST 的請求，Origin 不是本機就 403 | 改 `SPEC.md` 不變量 11 的寫法 |
| 不是 POST 的請求，沒帶 Origin 放行 | 另立一份本機來源集合（#182 決定集合） |
| 測試涵蓋新行為，並確認 POST 的檢查沒變 | 沒帶 Origin 的 GET 改成拒絕 |
| | 加 CORS 標頭、讓 GET 檢查 Content-Type |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| **A. Origin 檢查涵蓋所有方法** | 改 `guard`，加測試。只有這一塊 |

只有一塊：改動集中在一個函式，拆開會有一塊合併後測試與程式不一致。

這一塊要等 #182 合併（本機來源集合以修訂後為準），所以 `--blocked-by` #182。

## 4. Architecture

`guard` 是掛在最外層 `securityHeaders` 之後的 Hono 中介層（`src/server/app.ts` 的 `app.use("*", guard(opts.port))`）。順序不變：先 Host，再 Origin，最後只對 POST 的 Content-Type。

| 方法 | Host 不對 | Origin 沒帶 | Origin 不在集合 | Content-Type 不是 json |
|---|---|---|---|---|
| POST | 403 | 403 | 403 | 415 |
| 其他（GET、HEAD、OPTIONS…） | 403 | 放行 | **403（新）** | 不檢查 |

流程圖：

```mermaid
flowchart TD
  A[請求] --> B{Host 在集合裡}
  B -- 否 --> X1[403]
  B -- 是 --> C{是 POST}
  C -- 是 --> D{Origin 有帶且在集合裡}
  D -- 否 --> X2[403]
  D -- 是 --> E{Content-Type 是 json}
  E -- 否 --> X3[415]
  E -- 是 --> N[下一層]
  C -- 否 --> F{Origin 有帶}
  F -- 否 --> N
  F -- 是 --> G{Origin 在集合裡}
  G -- 否 --> X4[403]
  G -- 是 --> N
```

| 節點 | 對到 |
|---|---|
| X1、X2、X4 | 都由 `guard` 回，之後 `securityHeaders` 照樣加安全標頭 |
| 集合 | 同一個 `origins`，不另立 |

## 5. File Structure Plan

| 檔案 | 動作 |
|---|---|
| `src/server/guard.ts` | 改：Origin 檢查移到 POST 判斷之外，POST 專屬的是「沒帶就拒」與 Content-Type |
| `src/server/app.test.ts` | 改：加不是 POST 的 Origin 測試 |
| `SPEC.md`、`.factory/contract.json` | 不動 |

## 6. Components & Interfaces

### A. guard（**Full Block**）

碰授權邊界，所以寫到邊界條件。

簽名不變：`guard(port: number): MiddlewareHandler`。沒有新欄位、沒有畫面。

| 輸入 | 結果 |
|---|---|
| 任何方法，Host 不在集合 | 403（不變） |
| POST，Origin 缺 | 403（不變） |
| POST，Origin 不在 `origins` | 403（不變） |
| POST，Content-Type 不是 `application/json` | 415（不變） |
| 非 POST，Origin 缺 | 放行 |
| 非 POST，Origin 在 `origins` | 放行 |
| 非 POST，Origin 不在 `origins` | 403，內文與 POST 的 Origin 拒絕相同 |

邊界條件：

| 條件 | 決定 |
|---|---|
| `Origin: null`（字串） | 不在集合，拒絕。沙盒 iframe 與跨站導向會送它 |
| 空字串 Origin | 視為有帶但不在集合，拒絕。**不當成沒帶**，否則空字串成為繞過 |
| Origin 大小寫或結尾斜線不同 | 與 POST 一樣精確比對，不另做正規化 |
| OPTIONS | 屬於非 POST，Origin 不對一樣 403。既有「沒有 `Access-Control-Allow-*`」測試仍成立 |

判斷「有帶」用 header 是否存在（`!== undefined`），不用真值判斷，空字串才不會被放行。

### 其他

沒有別的塊。回應標頭由 `securityHeaders` 負責，不改。

## 7. Data Models

無。

## 8. System Flows

見第 4 節的流程圖。

## 9. Testing Strategy

放在 `src/server/app.test.ts`，沿用 `get`、`post` 輔助函式。

| 情境 | 預期 |
|---|---|
| GET，Origin `http://evil.example` | 403 |
| GET，Origin 是 `http://127.0.0.1:<埠>` 與 `http://localhost:<埠>` | 200 |
| GET，沒帶 Origin | 200 |
| GET，Origin 是空字串、是 `null` | 403 |
| OPTIONS，Origin 是 evil | 403 |
| GET Origin 被拒的 403 | 帶 CSP、nosniff、no-referrer，沒有 `Access-Control-Allow-*` |
| 既有 POST 與 Host 測試 | 全部不改、照過 |

驗證站：沒有畫面可操作。證據指向測試。

## 10. Integration & Migration Notes

- 先等 #182 合併，再做這一塊。集合以修訂後的為準。若 #182 讓 `guard` 取得集合的方式改變，這一塊跟著改，仍然是「同一個集合」。
- 不需要資料遷移。只有瀏覽器開頁面、同源 GET 的情況：它們不帶 Origin 或帶本機 Origin，行為不變。
- 要留意：同源的 `fetch` GET 有些瀏覽器會帶 Origin，值是本機，放行。

## 11. Open Questions / Risks

| | |
|---|---|
| 風險：本機來源集合在 #182 之後可能變多（例如手機排版要從區網位址連） | 那時 Host 與 Origin 兩邊一起放寬。那是 #182 的產品決定，這一筆不先做 |
| 已知選擇 | 驗收條件寫「不是 POST」。已在 requirements 說明，廠主核准 |
| 要廠主回答 | 無 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1 非 POST、Origin 不在集合回 403 | 6.A |
| R1.2 非 POST、Origin 在集合照常 | 6.A |
| R1.3 非 POST、沒帶 Origin 照常 | 6.A |
| R1.4 同一個集合 | 6.A（同一個 `origins`） |
| R1.5 403 帶安全標頭、沒有 `Access-Control-Allow-*` | 6.A（沿用 `securityHeaders`，測試涵蓋） |
| R2.1 Host 不對 403 | 6.A（不變） |
| R2.2 POST 沒帶 Origin 403 | 6.A（不變） |
| R2.3 POST Origin 不在集合 403 | 6.A（不變） |
| R2.4 POST Content-Type 不對 415 | 6.A（不變） |

塊對得到驗收條件：6.A 對到全部。沒有多出來的塊。
