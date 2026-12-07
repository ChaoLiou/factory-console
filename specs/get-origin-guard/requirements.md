# 需求文件 — get-origin-guard

## 專案描述

`SPEC.md` 不變量 11 寫「控制台只接受 Host 與 Origin 都是本機的請求」。`src/server/guard.ts` 只在 POST 檢查 Origin，GET 只檢查 Host。PR #214 的證據：`GET /api/poll` 帶 `Origin: http://evil.example` 回 200，所有 GET 都一樣。

程式比不變量鬆。這一筆讓程式追上不變量：GET 也檢查 Origin。這是收緊，不放寬邊界。

server 不回 CORS，別的網頁讀不到 GET 的回應，所以實際風險可能小。但不變量是驗證站的判準來源，判準與程式不一致，證據就不可信。

廠主原話（Claude 代答，廠主不在位子上，照他的交代「開始解issue 有重大問題再通知我 不然都用你建議的選項」），見 #222 的留言：

> 1. **是。** 保留不變量 11 的寫法，讓 GET 也檢查 Origin：帶了 Origin 而且不是本機就 403；沒帶 Origin 照樣放行（瀏覽器開頁面、同源 GET 不帶 Origin，全拒會讓控制台打不開）。這是收緊，不放寬邊界。
> 2. **是。** 等 #182 的不變量 1、11 修訂合併再做，本機來源的集合以修訂後的為準。

## 範圍界定

**本次範圍包含：**
- 不是 POST 的請求，帶了不是本機的 Origin 時拒絕
- 不是 POST 的請求，沒帶 Origin 時放行
- 測試涵蓋上面兩條，並確認 POST 既有的檢查沒變

**本次範圍不包含（相鄰但不擁有）：**
- 修改不變量 11 的寫法：廠主已決定保留現在的寫法，改程式去對齊。而且規格站不能改 `SPEC.md`
- 決定「本機來源」的集合：#182 在修訂不變量 1、11，集合以它合併後的為準。這一筆只讓 GET 用 POST 已經在用的同一個集合，不另立一份
- 沒帶 Origin 的 GET 改成拒絕：瀏覽器開頁面與同源 GET 不帶 Origin，全拒會讓控制台打不開
- 讓 GET 也檢查 Content-Type：GET 沒有內容，檢查沒有意義
- 加 CORS 標頭：server 刻意不回任何 `Access-Control-Allow-*`，這是擋別的網頁讀回應的那一層
- Host 檢查：已經對所有方法生效，不動

## Requirement 1: 不是 POST 的請求也檢查 Origin

**User Story:** 身為廠主，我希望筆電上其他網頁送來的任何請求都被擋下來，以便不變量 11 的說法與程式一致。

#### Acceptance Criteria

1. If 不是 POST 的請求帶了 Origin，而且那個 Origin 不在本機來源的集合裡，then the 控制台 shall 回 403。
2. When 不是 POST 的請求帶了在本機來源集合裡的 Origin，the 控制台 shall 照常處理。
3. When 不是 POST 的請求沒有帶 Origin，the 控制台 shall 照常處理。
4. The 控制台 shall 讓不是 POST 的請求與 POST 用同一個本機來源集合。
5. The 控制台 shall 在 Origin 被拒的 403 回應上帶與其他回應相同的安全標頭，並且不帶任何 `Access-Control-Allow-*`。

## Requirement 2: 既有的檢查不變

**User Story:** 身為廠主，我希望這次收緊不動到已經擋得住的東西，以便不用重新確認它們。

#### Acceptance Criteria

1. If 任何請求的 Host 不是本機，then the 控制台 shall 回 403。
2. If POST 沒有帶 Origin，then the 控制台 shall 回 403。
3. If POST 的 Origin 不在本機來源集合裡，then the 控制台 shall 回 403。
4. If POST 的 Content-Type 不是 `application/json`，then the 控制台 shall 回 415。

## 畫面

無。這一筆沒有畫面改動。
