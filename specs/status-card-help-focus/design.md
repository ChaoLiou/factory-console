# 設計文件 — status-card-help-focus

來源任務：#798。需求見 `requirements.md`（已核准）。沒有新畫面，不出 `ui/`。

## 1. Overview

關掉說明視窗時，`HelpProvider` 的 `close` 把焦點送回開它的那顆問號。問號在狀態卡裡，`StatusCard` 的 `onFocus` 不分焦點怎麼來的，一律 `setFocus(true)`，輪播就停。滑鼠移開不會讓它繼續，因為 `focus` 還是真的；要點卡外面讓焦點離開才會動。

修法：讓 `close` 送回焦點時留一個記號，`StatusCard` 看到記號就不把這次焦點算成「使用者移進卡」。焦點照樣回到問號（Requirement 1 第 4 條）。

**不動 server，不動資料模型，不新增 API，不動 `useCarousel`。**

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 三種關法（Escape、關閉按鈕、點視窗外面）關掉後輪播繼續 | 鍵盤自己移到卡上要不要停（照舊停，requirements 範圍不包含） |
| 滑鼠仍在卡上時維持停住 | 改焦點回到問號的行為 |
| 只影響開說明的那一張卡 | 改輪播間隔、動畫、減少動態效果 |

## 3. Boundary Commitments

| # | Boundary | 一句話 | 合併後 CI |
|---|---|---|---|
| 1 | 說明關閉不停輪播 | `HelpProvider.close` 送回焦點時留記號；`StatusCard` 的焦點處理略過有記號的那一次；補測試 | 綠：只改兩個前端檔與它們的測試，沒有新增依賴 |

只有一塊。它不依賴別的塊，也沒有初始資料的需求（預覽裡既有 seed 的「待決定」兩筆以上就能重現，見第 9 節）。

## 4. Architecture

```mermaid
flowchart LR
  B[HelpButton 問號] --> P[HelpProvider close]
  P -->|送回焦點並留記號| B
  B -->|focus 事件冒泡| K[StatusCard onFocus]
  K -->|有記號就略過| X[focus 狀態不變]
  K -->|沒有記號| F[focus 為真，輪播停]
```

| 元件 | 做什麼 |
|---|---|
| `HelpProvider.close` | 關掉視窗，在呼叫 `focus()` 前後設與拆記號 |
| `StatusCard` `onFocus` | 讀事件目標上的記號。有就不設 `focus` |
| `useCarousel` | 不變。它只看 `pause`、`resume` |

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/web/help/HelpProvider.tsx` | 改 `close`；匯出記號的名字 | 1 |
| `src/web/standing/StatusCard.tsx` | 改 `onFocus` | 1 |
| `src/web/help/HelpDialog.test.tsx` | 補：關掉後焦點回到問號、記號在 `focus()` 之後拆掉 | 1 |
| `src/web/standing/standing.test.tsx` | 補：三種關法、滑鼠在卡上、鍵盤自己移進、其他卡 | 1 |

沒有 server 檔案、沒有 `src/shared/`、不改 `.factory/contract.json`（沒有新增預覽造情境的方法）、不改 `CONTEXT.md`（`status-cards-kpi` 的說明寫的「停下來」行為沒有變）。

## 6. Components & Interfaces

### 6.1 `HelpProvider.close` 與記號 — Full Block

它碰焦點與鍵盤使用者的路，而且有兩種做法，所以寫到介面。

**做法的選擇：**

| 做法 | 取捨 |
|---|---|
| A. 送回焦點時在目標元素上暫設一個 `data-` 記號，同步 `focus()`，馬上拆掉；`StatusCard` 看事件目標有沒有 | 焦點事件是同步的，記號只活在一次呼叫裡，不會漏到下一次；不新增 context 介面，`StatusCard` 不必知道 Provider |
| B. `HelpApi` 多一個「剛關掉」的狀態，`StatusCard` 訂閱 | 多一個 context 值，每次開關五張卡都重畫；`HelpButton` 在別的區塊也在用，卻只有狀態卡需要 |
| C. 用 `:focus-visible` 判斷 | Escape 關掉後瀏覽器視為鍵盤操作，`:focus-visible` 為真，分不出來 |

**照 A。**

| 項目 | 內容 |
|---|---|
| 記號 | 屬性 `data-help-return`，值是空字串。名字在 `HelpProvider.tsx` 匯出成常數 `HELP_RETURN_ATTR`，兩邊共用，不寫兩次字面值 |
| `close` | `setBlock(null)`；取 `trigger.current`；`t?.isConnected` 才做：`t.setAttribute(HELP_RETURN_ATTR, "")`、`t.focus()`、`t.removeAttribute(HELP_RETURN_ATTR)`。用 `try/finally` 確保 `focus()` 丟錯也拆掉 |
| `StatusCard` `onFocus` | `(e) => { if (e.target instanceof Element && e.target.hasAttribute(HELP_RETURN_ATTR)) return; setFocus(true); }`。`onFocus` 在 React 是冒泡的，問號在卡裡，事件到得了 |
| `onBlur` | 不變。焦點離開卡且新焦點不在卡內就 `setFocus(false)` |

**每個欄位從哪來（畫面沒有新欄位）：** 這一塊不畫新東西，也沒有新資料。`HELP_RETURN_ATTR` 是新增在 `HelpProvider.tsx` 的常數，`StatusCard.tsx` 從那裡 import。

**邊界條件：**

| 情況 | 結果 |
|---|---|
| 說明是從狀態卡的問號開的，關掉時滑鼠不在那張卡上 | `focus` 沒被設成真，`hover` 是假，輪播的 `paused` 為假，那一筆停留的計時重來，之後照常換筆（Requirement 1 第 1 條） |
| 關掉時滑鼠仍在那張卡上 | `hover` 是真，維持停住，滑鼠移開才繼續（第 2 條） |
| 開說明之前使用者已用鍵盤把焦點移到卡上 | 視窗一開，焦點進視窗，卡的 `onBlur` 把 `focus` 拆掉。關掉時送回的焦點被略過，所以卡繼續輪播。使用者要停，再用鍵盤移一次（接受的取捨，見第 11 節） |
| 使用者自己用 Tab 移到問號或下段連結 | 事件目標沒有記號，`focus` 為真，停住（第 3 條） |
| 問號已不在文件裡（`isConnected` 為假） | 不送回焦點，不設記號，與現在相同 |
| 說明是從非狀態卡的問號開的 | 記號設在那顆問號上，沒有 `StatusCard` 聽，沒有影響 |
| 焦點送回後，使用者緊接著 Tab 離開 | 記號已拆，後面的焦點事件照常處理 |

### 6.2 其他卡不受影響 — Summary Only

每張 `StatusCard` 有自己的 `hover`、`focus` state，說明視窗開著時其他四張卡沒有收到任何事件，照原本輪播（Requirement 2 第 1 條）。輪播間隔與減少動態效果的程式不動（第 2 條）。

## 7. Data Models

不新增、不修改任何型別。記號是 DOM 屬性，只在 `focus()` 那一次同步呼叫裡存在，不存、不跨渲染。

## 8. System Flows

```mermaid
sequenceDiagram
  participant U as 廠主
  participant H as HelpProvider
  participant B as 問號
  participant K as StatusCard
  U->>B: 點問號
  B->>H: open
  U->>H: Escape、關閉、點外面
  H->>B: 設記號，focus，拆記號
  B->>K: focus 事件冒泡
  K->>K: 看到記號，略過
  U->>K: 滑鼠在卡外
  K->>K: 輪播繼續
```

這一塊沒有新增輪詢、計時器或每次請求都跑的路由。多出來的成本是每次關掉說明時 `close` 多兩次屬性設定、`onFocus` 多一次屬性讀取，沒有 I/O，不需要請求預算測試。

## 9. Testing Strategy

| 層 | 驗什麼 |
|---|---|
| `HelpDialog.test.tsx` | 關掉後焦點在開它的那顆問號（Requirement 1 第 4 條，三種關法各一）；`focus()` 呼叫之後問號上沒有 `data-help-return`；`focus()` 丟錯時記號也被拆掉 |
| `standing.test.tsx`（假計時器，掛 `HelpProvider`） | 點「待決定」卡的問號、三種關法各一：關掉後滑鼠不在卡上，過 4 秒那一張卡換筆（第 1 條）。關掉時滑鼠在卡上（`mouseenter` 未離開），過 4 秒不換筆，`mouseleave` 後再 4 秒換筆（第 2 條）。用 `userEvent` 的 Tab 把焦點移進卡，過 4 秒不換筆（第 3 條）。另一張卡在說明開著的期間照常換筆（Requirement 2 第 1 條）。五張卡各跑一次「點問號、Escape、4 秒換筆」，確認不是只有待決定卡好（需有兩筆以上的卡用測試資料補） |
| 回歸 | 既有的「焦點進入與離開」測試照過，不改它的期望 |
| 預覽 | 驗證站用 seed 的「待決定」兩筆以上，重現任務內文的步驟：點問號、Escape、滑鼠移開，錄約 14 秒看它換筆。三種關法各一段 |

測試的「焦點」要用會觸發 React `onFocus` 的方式（`userEvent`、`act` 包的 `focus()`），不要只改 `document.activeElement`。

## 10. Integration & Migration Notes

一塊，一個 PR。沒有 server 變更、沒有資料搬移、沒有新環境變數。回滾就是 revert 那個 PR。

## 11. Open Questions / Risks

| # | 項目 | 定的做法 | 錯了會怎樣 |
|---|---|---|---|
| 1 | 鍵盤使用者在卡上開說明、關掉之後，輪播會繼續 | 接受。送回的焦點不是「使用者把焦點移進卡」，與 requirements 第 3 條的用字一致 | 廠主若要鍵盤開的說明關掉後仍停住，要改成記住「開說明前是不是鍵盤停的」，是另一個決定 |
| 2 | 記號放在 DOM 屬性而不是 context | 見 6.1 的做法表 | 日後有別的元件也要區分「程式送回的焦點」，到時再抽成共用函式 |

沒有會改範圍的未決事項。

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| R1.1 關掉後滑鼠不在卡上繼續輪播 | 6.1（`close` 記號、`onFocus` 略過、邊界條件第一列） |
| R1.2 滑鼠仍在卡上維持停住 | 6.1 邊界條件第二列（`hover` 不動） |
| R1.3 鍵盤自己移進卡照舊停 | 6.1 `onFocus`（沒有記號就照舊）、邊界條件第四列 |
| R1.4 關掉後焦點仍回問號 | 6.1 `close`（照舊呼叫 `focus()`） |
| R2.1 其他四張卡照常輪播 | 6.2 |
| R2.2 間隔、動畫、減少動態效果不變 | 6.2（不動 `useCarousel` 與樣式） |

| 塊 | 滿足的驗收條件 |
|---|---|
| 6.1 | R1.1、R1.2、R1.3、R1.4 |
| 6.2 | R2.1、R2.2 |
