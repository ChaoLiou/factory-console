# 設計文件 — console-ui

來源任務：#20。需求在 `requirements.md`，已核准，這一版沒有動它。

這是第一版。

## 廠主在 requirements 核准時的更正

廠主 2026-12-03T05:40:30Z 在 #20 的留言，照實引用：

> Requirement 6 第 12、13 條底下寫「是廠主明講的」，**不正確**。「不准為了避免閃爍插 inline script」是 Claude 寫退回留言時加的，廠主的原話只有「深色也要做」。
>
> 廠主現在看過之後**接受**：容許載入時短暫閃一下，不用 inline script、不放寬 CSP。design 那一道請把那句說明改成照實寫。

照實寫是這樣：

| | 事實 |
|---|---|
| 廠主的原話 | 「深色也要做」 |
| 「不用 inline script」從哪來 | 規格站寫退回留言時加的，不是廠主說的 |
| 廠主的決定 | 看過之後**接受**：載入時可以閃一下。不用 inline script，不放寬 CSP |

`requirements.md` 第 138 行仍寫著「是廠主明講的」。它是已核准的文件，這一站不動它。要不要改那一行，由廠主決定。這份設計以上表為準。

---

## 1. Overview

控制台現在沒有任何樣式。這一筆把畫面換成 Mantine，把一筆任務的產品產線那張圖換成 React Flow，並加上深色模式。

server、`src/shared/` 的型別與 API、每一顆按鈕送出的 GitHub 事件，都不動。只動 `src/web/`、`package.json`、`package-lock.json`，與 `docs/tech-spec.md` 的前端那一列。

最大的風險只有一個：B1 的安全標頭是 `default-src 'self'`，Mantine 與 React Flow 在這個標頭下跑不跑得起來，**還沒有實際跑過**。所以第一塊 U1 只做試跑。試跑不過就停下來回報，不放寬 CSP。

---

## 2. Goals / Non-Goals

**Goals**

- 每一頁同一套 Mantine 主題，同一個版面：側欄加內容區
- 沒有任何一個未套樣式的瀏覽器預設控件
- 安全標頭原樣，建置時產出全部樣式，執行時不插 `<style>`
- 產品產線圖用 React Flow，沒走的站與路線是灰的，亮暗兩種模式都是
- 深色模式：切換、預設跟著系統、記在 `localStorage`、不存憑證
- 改版前後，每一顆按鈕送出的 GitHub 事件相同

**Non-Goals**

照 `requirements.md` 的「不包含」。這份設計另外不做：

- 自己寫一套設計系統或自訂元件庫。用 Mantine 現成的元件，不包一層
- 把 `LineView` 的資料推導搬家。`Line` 的欄位不變，只換畫的方式
- 為深色模式改 server。偏好只存在瀏覽器
- 讓規格頁有入口。見第 11 節第 1 題

---

## 3. Boundary Commitments

切成八塊。每一塊可以獨立完成，一塊拆成一筆子任務。

| | Boundary | 一句話 | 深度 |
|---|---|---|---|
| U1 | 依賴與 CSP 試跑 | 裝兩個依賴，證明它們在 `default-src 'self'` 下跑得起來 | Full Block |
| U2 | 主題與色彩偏好 | 一套 Mantine 主題，亮、暗、跟著系統，選擇記在 `localStorage` | Full Block |
| U3 | 版面與側欄 | 側欄加內容區，側欄放導覽與切換 | Summary Only |
| U4 | 產品產線圖 | 用 React Flow 畫一筆任務的八站與全部路線 | Full Block |
| U5 | 首頁與任務卡換裝 | 頂端、等廠主、開著的、關掉的、任務卡、一站的資訊 | Summary Only |
| U6 | 按鈕與表單換裝 | 入口、分辨、審查、驗證、退回、跑派工的控件 | Summary Only |
| U7 | 規格頁換裝 | 三道核准表、核准列、文件編輯框 | Summary Only |
| U8 | 預覽與證據 | `seed/` 涵蓋新畫面，驗證站錄得到亮與暗 | Summary Only |

依賴順序：U1 → U2 → U3 → U4、U5、U6、U7 → U8。U4 到 U7 之間沒有依賴。

---

## 4. Architecture

```mermaid
flowchart TB
  A1[ ] --> A2[ ]
  A2 --> A3[ ]
  A3 --> A4[ ]
  A3 --> A5[ ]
  A4 --> A6[ ]
  A4 --> A7[ ]
  A2 --> A8[ ]
  A9[ ] --> A2
  A9 --> A3
```

| 圖上 | 是什麼 | 在哪裡跑 |
|---|---|---|
| A1 | `main.tsx`。前端入口 | 瀏覽器 |
| A2 | 外殼：Mantine 主題、色彩偏好。U2 | 瀏覽器 |
| A3 | 版面：側欄加內容區。U3 | 瀏覽器 |
| A4 | 內容區：首頁與任務卡。U5 | 瀏覽器 |
| A5 | 規格頁。U7 | 瀏覽器 |
| A6 | 產品產線圖，React Flow。U4 | 瀏覽器 |
| A7 | 按鈕與表單。U6 | 瀏覽器 |
| A8 | 瀏覽器的 `localStorage`，只存一個值：亮、暗、跟著系統 | 瀏覽器 |
| A9 | 建置時產出的靜態 CSS：Mantine 的、React Flow 的、這個產品自己的一份 | `dist/web/assets/`，由同一個 server 送出 |

server 不在圖上，因為它不變。前端還是只拿算好的畫面資料。

### 4.1 畫面草圖

這些是形狀，不是設計稿。顏色是示意，實際色碼在實作時照 Mantine 的調色盤挑。每一張亮與暗各一。

現在有的頁面是**首頁**與**規格頁**兩張。審查與驗證不是獨立的頁面，是首頁上點開一站之後的內容，所以放在「首頁，點開一站」。

#### 首頁

亮：

```mermaid
flowchart LR
  subgraph APP[" "]
    direction LR
    subgraph SB[側欄]
      direction TB
      S1[工廠控制台]
      S2[等廠主　開著的　關掉的]
      S3[亮　暗　跟著系統]
      S1 ~~~ S2 ~~~ S3
    end
    subgraph MAIN[內容區]
      direction TB
      T1[repo　沒有憑證的標記]
      T2[新任務　跑派工]
      T3[等廠主：一筆一列]
      T4[一筆任務卡：標題、標籤、產品產線圖]
      T5[展開的一站]
      T1 ~~~ T2 ~~~ T3 ~~~ T4 ~~~ T5
    end
    SB ~~~ MAIN
  end
  classDef side fill:#f1f3f5,stroke:#ced4da,color:#212529
  classDef card fill:#ffffff,stroke:#ced4da,color:#212529
  classDef hot fill:#e7f5ff,stroke:#74c0fc,color:#212529
  class S1,S2,S3 side
  class T1,T2,T3,T5 card
  class T4 hot
  style APP fill:#f8f9fa,stroke:#adb5bd
  style SB fill:#f1f3f5,stroke:#ced4da,color:#212529
  style MAIN fill:#f8f9fa,stroke:#ced4da,color:#212529
```

暗：

```mermaid
flowchart LR
  subgraph APP[" "]
    direction LR
    subgraph SB[側欄]
      direction TB
      S1[工廠控制台]
      S2[等廠主　開著的　關掉的]
      S3[亮　暗　跟著系統]
      S1 ~~~ S2 ~~~ S3
    end
    subgraph MAIN[內容區]
      direction TB
      T1[repo　沒有憑證的標記]
      T2[新任務　跑派工]
      T3[等廠主：一筆一列]
      T4[一筆任務卡：標題、標籤、產品產線圖]
      T5[展開的一站]
      T1 ~~~ T2 ~~~ T3 ~~~ T4 ~~~ T5
    end
    SB ~~~ MAIN
  end
  classDef side fill:#25262b,stroke:#373a40,color:#c1c2c5
  classDef card fill:#2c2e33,stroke:#373a40,color:#c1c2c5
  classDef hot fill:#1c3a52,stroke:#339af0,color:#c1c2c5
  class S1,S2,S3 side
  class T1,T2,T3,T5 card
  class T4 hot
  style APP fill:#1a1b1e,stroke:#373a40
  style SB fill:#25262b,stroke:#373a40,color:#c1c2c5
  style MAIN fill:#1a1b1e,stroke:#373a40,color:#c1c2c5
```

| 區 | 內容 | 對到 |
|---|---|---|
| 側欄 | 標題、三個頁內連結、色彩切換 | R1.2、R6.1 |
| repo 與標記 | 現在看的 repo。沒有憑證時顯示「沒有憑證，按鈕不會送出」 | R4.7 |
| 新任務、跑派工 | 兩顆既有的按鈕，位置不變 | R4.5 |
| 等廠主 | 每一筆一列，連到下面那一筆任務卡 | R1.4 |
| 一筆任務卡 | 標題、標籤徽章、異常原因、等廠主的說明，下面是產品產線圖 | R1.4、R3 |
| 展開的一站 | 點圖上一站才出現，見下 | R3.8 |

#### 產品產線圖

這張圖示範一筆任務：入口、分辨、規格走過，現在在實作，其餘沒走過。分辨站有一條通往停靠點的路沒走，審查退回實作那條路也沒走。

亮：

```mermaid
flowchart LR
  subgraph APP[" "]
    direction LR
    L1([入口]) --> L2([分辨]) --> L3([規格]) --> L4([實作])
    L4 --> L5([審查]) --> L6([驗證]) --> L7([上線]) --> L8([監控])
    L2 -.-> L9[fac-needs-info]
    L5 -.-> L4
  end
  classDef visited fill:#2b8a3e,stroke:#2b8a3e,color:#ffffff
  classDef current fill:#1c7ed6,stroke:#0b3d6b,stroke-width:4px,color:#ffffff
  classDef gray fill:#e9ecef,stroke:#ced4da,color:#868e96
  class L1,L2,L3 visited
  class L4 current
  class L5,L6,L7,L8,L9 gray
  linkStyle 0,1,2 stroke:#343a40,stroke-width:3px
  linkStyle 3,4,5,6,7,8 stroke:#ced4da,stroke-width:1px
  style APP fill:#ffffff,stroke:#adb5bd
```

暗：

```mermaid
flowchart LR
  subgraph APP[" "]
    direction LR
    L1([入口]) --> L2([分辨]) --> L3([規格]) --> L4([實作])
    L4 --> L5([審查]) --> L6([驗證]) --> L7([上線]) --> L8([監控])
    L2 -.-> L9[fac-needs-info]
    L5 -.-> L4
  end
  classDef visited fill:#37b24d,stroke:#37b24d,color:#ffffff
  classDef current fill:#339af0,stroke:#d0ebff,stroke-width:4px,color:#ffffff
  classDef gray fill:#2c2e33,stroke:#373a40,color:#5c5f66
  class L1,L2,L3 visited
  class L4 current
  class L5,L6,L7,L8,L9 gray
  linkStyle 0,1,2 stroke:#dee2e6,stroke-width:3px
  linkStyle 3,4,5,6,7,8 stroke:#373a40,stroke-width:1px
  style APP fill:#1a1b1e,stroke:#373a40
```

| 看什麼 | 對到 |
|---|---|
| 八站八個框，標站名 | R3.2 |
| 每一條路一個箭頭。走過的深、粗；沒走過的灰、細 | R3.3、R3.5、R6.9 |
| 沒走過的站是灰的，與走過的綠、現在的藍分得出 | R3.4、R3.6、R6.8、R6.10 |
| 現在那一站外框加粗 | R3.7 |
| 虛線的路是表外的路，標「表外的路」。走過兩次以上標次數。草圖沒畫這兩種 | R3.3 |

#### 首頁，點開一站

這是審查站，也是驗證站：同一個面板，內容隨站而異。

亮：

```mermaid
flowchart TB
  subgraph APP[" "]
    direction TB
    P1[站名與狀態：走過、現在、沒走過]
    P2[審查：風險說明與送評論的按鈕]
    P3[驗證：證據，一打開就展開；合併按鈕]
    P4[PR 資訊：編號、分支、狀態、CI]
    P5[標籤事件：表格]
    P6[留言]
    P7[派工紀錄、動作紀錄]
    P8[退回上一個標籤]
    P1 ~~~ P2 ~~~ P3 ~~~ P4 ~~~ P5 ~~~ P6 ~~~ P7 ~~~ P8
  end
  classDef card fill:#ffffff,stroke:#ced4da,color:#212529
  classDef key fill:#fff4e6,stroke:#ffa94d,color:#212529
  class P1,P4,P5,P6,P7,P8 card
  class P2,P3 key
  style APP fill:#f8f9fa,stroke:#adb5bd
```

暗：

```mermaid
flowchart TB
  subgraph APP[" "]
    direction TB
    P1[站名與狀態：走過、現在、沒走過]
    P2[審查：風險說明與送評論的按鈕]
    P3[驗證：證據，一打開就展開；合併按鈕]
    P4[PR 資訊：編號、分支、狀態、CI]
    P5[標籤事件：表格]
    P6[留言]
    P7[派工紀錄、動作紀錄]
    P8[退回上一個標籤]
    P1 ~~~ P2 ~~~ P3 ~~~ P4 ~~~ P5 ~~~ P6 ~~~ P7 ~~~ P8
  end
  classDef card fill:#2c2e33,stroke:#373a40,color:#c1c2c5
  classDef key fill:#4a3417,stroke:#f08c00,color:#c1c2c5
  class P1,P4,P5,P6,P7,P8 card
  class P2,P3 key
  style APP fill:#1a1b1e,stroke:#373a40
```

| 區 | 內容 | 對到 |
|---|---|---|
| 審查、驗證（橘色） | 這兩塊是關卡上要廠主看的。其他站沒有這兩塊 | R1.4、R4.1、R4.3 |
| 其他 | 內容與順序跟改版前一樣，只是換元件 | R4.6 |

#### 規格頁

這一頁現在沒有入口，見第 11 節第 1 題。草圖是它換裝之後的樣子。

亮：

```mermaid
flowchart TB
  subgraph APP[" "]
    direction TB
    G1[功能名稱與來源任務]
    G2[三道核准表：道、generated、approved]
    G3[核准與退回的按鈕]
    G4[requirements.md：全文與編輯框]
    G5[design.md：全文與編輯框]
    G6[tasks.md：全文與編輯框]
    G7[spec.json：唯讀]
    G1 ~~~ G2 ~~~ G3 ~~~ G4 ~~~ G5 ~~~ G6 ~~~ G7
  end
  classDef card fill:#ffffff,stroke:#ced4da,color:#212529
  classDef key fill:#fff4e6,stroke:#ffa94d,color:#212529
  class G1,G2,G4,G5,G6,G7 card
  class G3 key
  style APP fill:#f8f9fa,stroke:#adb5bd
```

暗：

```mermaid
flowchart TB
  subgraph APP[" "]
    direction TB
    G1[功能名稱與來源任務]
    G2[三道核准表：道、generated、approved]
    G3[核准與退回的按鈕]
    G4[requirements.md：全文與編輯框]
    G5[design.md：全文與編輯框]
    G6[tasks.md：全文與編輯框]
    G7[spec.json：唯讀]
    G1 ~~~ G2 ~~~ G3 ~~~ G4 ~~~ G5 ~~~ G6 ~~~ G7
  end
  classDef card fill:#2c2e33,stroke:#373a40,color:#c1c2c5
  classDef key fill:#4a3417,stroke:#f08c00,color:#c1c2c5
  class G1,G2,G4,G5,G6,G7 card
  class G3 key
  style APP fill:#1a1b1e,stroke:#373a40
```

| 區 | 內容 | 對到 |
|---|---|---|
| 核准與退回（橘色） | 按鈕旁邊就是下面那一道文件的全文，不用切頁 | R4.2 |
| 三份文件 | 全文與編輯框，兩種模式下都套 Mantine 的控件 | R1.3、R6.7 |

---

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `package.json`、`package-lock.json` | 改。加 `@mantine/core`、`@mantine/hooks`、`@xyflow/react` | U1 |
| `src/web/main.tsx` | 改。包上外殼，匯入三份 CSS | U1、U2 |
| `src/web/theme.ts` | 新。主題物件 | U2 |
| `src/web/colorScheme.ts`、`colorScheme.test.ts` | 新。色彩偏好的讀寫 | U2 |
| `src/web/Shell.tsx` | 新。側欄加內容區 | U3 |
| `src/web/styles.css` | 新。這個產品自己的靜態 CSS：站與路線的顏色變數，亮暗各一組 | U4 |
| `src/web/line/graph.ts`、`graph.test.ts` | 新。`Line` 轉成圖的框與箭頭，純函式 | U4 |
| `src/web/line/StationBox.tsx` | 新。圖上一站的框 | U4 |
| `src/web/line/LineView.tsx` | 改。標籤與標題換 Mantine，SVG 換成 React Flow | U4、U5 |
| `src/web/line/StationPanel.tsx` | 改。換元件，內容與順序不變 | U5 |
| `src/web/Home.tsx`、`Waiting.tsx`、`Text.tsx` | 改 | U5 |
| `src/web/actions/*.tsx`、`dispatch/DispatchButton.tsx` | 改。只換控件，不動 `useSend` 與送出的路徑與內容 | U6 |
| `src/web/specs/SpecPage.tsx`、`ApprovalBar.tsx`、`SpecEditor.tsx` | 改 | U7 |
| `src/web/testing.tsx` | 新。測試共用外殼 | U2 |
| `src/web/*.test.tsx` | 改。包上外殼 | U5、U6、U7 |
| `seed/` | 視情況補。要有走過、沒走過、現在、異常、表外的路各一筆 | U8 |
| `docs/tech-spec.md` | 改。前端那一列加 Mantine 與 React Flow | U1 |

**不動：** `src/server/`、`src/shared/`、`SPEC.md`、`.factory/security.md`、`.claude/skills/fac-*`。

---

## 6. Components & Interfaces

### U1 依賴與 CSP 試跑 — Full Block

**要證明的三件事**

| | 要證明 | 怎麼證明 |
|---|---|---|
| 1 | `default-src 'self'` 原樣，頁面照樣畫得出來 | `npm run build`、`npm start`，瀏覽器開首頁，主控台沒有 CSP 違規 |
| 2 | 頁面上沒有任何執行時插進去的 `<style>` | 見第 9 節的 `style` 元素測試 |
| 3 | 全部樣式來自建置 | `dist/web/assets/` 底下有 CSS 檔，`index.html` 用 `<link>` 引用 |

**邊界條件**

| 條件 | 做什麼 |
|---|---|
| 沒有放寬 CSP | `src/server/guard.ts` 一個字都不改。`guard` 的既有測試照樣過 |
| Mantine 預設會在執行時插一個放 CSS 變數的 `<style>` | 這是這一塊要查的第一件事。見第 11 節第 3 題。查到就找 Mantine 不插它的設定，改由 `src/web/styles.css` 提供那些變數 |
| 找不到辦法讓 Mantine 不插 `<style>` | **停下來回報。** 不放寬 CSP，不加 nonce，不換成別的元件庫 |
| CSS 裡的 `url(data:…)` | `img-src` 是 `'self'`，`data:` 會被擋。主控台出現這類違規就是 U1 要回報的 |
| React 19 相容 | 兩個套件要裝得起來，不用 `--force` 或 `--legacy-peer-deps` |
| 版本 | 裝的時候選目前最新的主版本。版本號寫進 U1 的 PR，不在這裡先定 |

這一塊的產出是一個 PR：兩個依賴、`main.tsx` 匯入 CSS、一頁用到 Mantine 與 React Flow 各一個元件的最小畫面、與上面三件事的證據。畫面本身的換裝在後面。

### U2 主題與色彩偏好 — Full Block

**主題物件。** 一份。放顏色、字型、圓角、各元件的預設值。所有元件吃同一份，不在元件裡各自寫顏色。

**色彩偏好的介面**

| | |
|---|---|
| 值 | 三種：`light`、`dark`、`auto`。`auto` 就是「跟著系統」 |
| 預設 | 沒有記住的值，或記住的值不是這三種，一律是 `auto` |
| 存哪 | 瀏覽器的 `localStorage`，一個固定的 key |
| 存什麼 | 只存上面三個字串之一。不存憑證，不存別的 |
| 讀 | 載入時讀一次。讀到不合法的值就當沒有，不報錯 |
| 寫 | 只在廠主切換的時候寫 |
| 套用 | 切換立刻套用到每一頁。靠根元素上的屬性，由 Mantine 的色彩管理設定 |
| 呼叫 server | 不呼叫。不送任何 GitHub 事件 |

**邊界條件**

| 條件 | 做什麼 |
|---|---|
| `localStorage` 不能用（被關掉、滿了） | 這一次照選擇套用，不記住，不報錯 |
| 系統的亮暗中途改了 | 選擇是 `auto` 的時候跟著改。選擇是 `light` 或 `dark` 的時候不動 |
| 載入時閃一下 | 容許。**不加 inline script，不放寬 CSP。** 見開頭的更正 |
| 靠根元素屬性套用 | 設屬性是用 DOM 的 `setAttribute`，不是插 `<style>`，CSP 不擋。U1 要一併確認 |

**這一塊碰的架構規則。** `CLAUDE.md` 的第一條：前端不持有憑證，禁止 access token 進 `localStorage`。偏好不是憑證，但同一個 `localStorage` 上不該有第二種東西。所以測試要斷言：整個 `localStorage` 只有這一個 key，值只有三種。

### U3 版面與側欄 — Summary Only

一個版面：左邊側欄，右邊內容區。側欄放標題、三個頁內連結（等廠主、開著的、關掉的）與色彩切換。連結只是跳到同一頁的錨點，不是新頁面，不送事件。內容區頂端是 repo 與「沒有憑證，按鈕不會送出」的標記，每一頁都有。

側欄的連結要不要留，見第 11 節第 2 題。

### U4 產品產線圖 — Full Block

**輸入。** 一筆任務的 `Line`，型別不變。

**純函式 `graph`。** 把 `Line` 轉成圖的框與箭頭。不碰 DOM，所以單獨測得到。

| 輸出 | 規則 |
|---|---|
| 八個站的框 | 一站一個，標站名。橫排，位置照改版前：八站一列 |
| 停靠點的框 | `fac-needs-info`、`fac-needs-decision`、`fac-wont-do`，與資料裡出現的表外標籤。排在八站下面一列，位置照改版前 |
| 箭頭 | `Line` 的每一個 `PathEdge` 一條，沒有省略 |
| 框的樣子 | 四種：走過、現在、沒走、異常。判定照改版前：沒走過就是沒走；走過的裡面，異常優先，其次現在，其餘是走過 |
| 箭頭的樣子 | 走過幾次大於零就是走過，否則是沒走。不在一定畫的路上的，用虛線並標「表外的路」。走過兩次以上的標次數 |

**React Flow 的設定：圖只能看**

| 能力 | 設定 |
|---|---|
| 拖動框 | 關 |
| 拉出新連線 | 關 |
| 平移、縮放（滾輪、雙擊、手勢） | 關 |
| 滾輪 | 放行給頁面捲動 |
| 小地圖、縮放按鈕 | 不放 |
| 動畫的箭頭 | 不用 |
| 視窗 | 固定，框全部可見 |
| 色彩模式 | 跟 Mantine 目前算出的亮或暗同步 |

**圖是唯讀的原因：** 圖上任何改動都不會落成 GitHub 事件，違反 `SPEC.md` 不變量 3。所以任何能改圖的互動，一律關掉。

**點一站。** 框是一個可以聚焦的按鈕，滑鼠點或鍵盤 Enter／空白鍵都展開。再點一次收起。展開的內容是 `StationPanel`，跟改版前一樣。框保留 `data-station` 屬性，既有測試用它找。

**顏色。** 這個產品自己的 `styles.css` 定義變數，亮暗各一組：

| 變數 | 亮 | 暗 |
|---|---|---|
| 走過 | 綠 | 綠，較亮 |
| 現在 | 藍 | 藍，較亮 |
| 沒走過（灰） | 淺灰底、灰字 | 深灰底、灰字 |
| 異常 | 紅 | 紅，較亮 |
| 走過的箭頭 | 深色 | 淺色，較粗 |
| 沒走過的箭頭 | 淺灰、較細 | 深灰、較細 |

具體色碼在實作時照 Mantine 的調色盤挑，並在兩種模式下量過對比：

- 沒走過的灰要和走過的綠、現在的藍、異常的紅看得出差別（Requirement 3.6、6.10）
- 沒走過的灰要確實是灰，不是別的顏色（Requirement 3.4、3.5、6.8、6.9）
- 不能只靠顏色分：現在那一站加粗外框，異常加虛線外框，改版前就是這樣

**邊界條件**

| 條件 | 做什麼 |
|---|---|
| `Line` 裡有不在八站也不在三個停靠點的標籤 | 排在停靠點那一列，照改版前 |
| 一筆任務沒有任何走過的路 | 全部灰，第一站標為現在或沿用 `Line.current`，照 `Line` 給的 |
| 關掉的任務 | 照畫，不特別處理 |
| 一頁有很多筆任務 | 每一筆一張圖，各自獨立，不共用狀態 |
| React Flow 要求外層有高度 | 圖的外層給固定高度 |
| React Flow 在 jsdom 裡量不到尺寸 | 純函式 `graph` 的測試覆蓋推導。畫的測試用模擬的尺寸。見第 11 節第 4 題 |

### U5 首頁與任務卡換裝 — Summary Only

把 `Top`、`Home`、`Waiting`、`LineView` 的標題與標籤列、`StationPanel` 換成 Mantine 的元件：卡片、徽章、表格、清單、分隔。標籤的種類（狀態、類型、已關掉、異常、表外）用不同的徽章樣式分開。`Text`（讀 Markdown）套 Mantine 的排版樣式。內容、順序、文字都不變。證據區維持原生的 `<details open>`，包在卡片裡，一打開就展開。

### U6 按鈕與表單換裝 — Summary Only

`NewTask`、`Triage`、`Review`、`Merge`、`StepBack`、`DispatchButton`、`SendStatus` 換成 Mantine 的按鈕、輸入框、文字區、下拉。`useSend` 不動，送出的路徑與內容不動。「送出中」「送出失敗」「現在不能按」「沒有 CI」這些文字不動。合併按鈕的出現條件不動。

### U7 規格頁換裝 — Summary Only

三道核准表換 Mantine 的表格。核准列與文件編輯框換 Mantine 的控件。核准與退回按鈕旁仍顯示那一道文件的全文。`spec.json` 仍然唯讀。這一塊不新增路由。

### U8 預覽與證據 — Summary Only

`seed/` 要涵蓋第 5 節列的那幾種站與路線，`npm run seed:verify` 要過。驗證站在預覽裡錄亮與暗兩輪。`.factory/contract.json` 的 `allowance` 維持空的：Mantine 的轉場動畫在主題裡關掉，React Flow 不用動畫，畫面只顯示絕對時間。

---

## 7. Data Models

沒有新資料。`Line`、`StationView`、`PathEdge` 照 `src/shared/model.ts`，一個欄位都不動。

唯一新增的是瀏覽器端的一個值：

| | |
|---|---|
| key | 一個固定字串 |
| 值 | `light`、`dark`、`auto` 三選一 |
| 誰寫 | 色彩切換 |
| 誰讀 | 載入時的外殼 |

---

## 8. System Flows

### 載入

```mermaid
flowchart LR
  F1[ ] --> F2[ ]
  F2 --> F3[ ]
  F3 --> F4[ ]
  F4 --> F5[ ]
  F5 --> F6[ ]
```

| 圖上 | 發生什麼 |
|---|---|
| F1 | 瀏覽器要 `index.html`，server 回它，帶 `default-src 'self'` |
| F2 | 瀏覽器照 `<link>` 要靜態 CSS，照 `<script>` 要前端程式。兩者都是同源 |
| F3 | 前端程式跑起來，外殼讀 `localStorage` 的值 |
| F4 | 沒有值或不合法就是 `auto`，由系統的亮暗決定 |
| F5 | 外殼在根元素上設屬性。到這裡之前頁面是亮的，所以深色的人會閃一下。容許 |
| F6 | 前端照舊打 `/api/console` 與 `/api/tasks`，畫出頁面 |

### 切換

```mermaid
flowchart LR
  G1[ ] --> G2[ ]
  G2 --> G3[ ]
  G2 --> G4[ ]
```

| 圖上 | 發生什麼 |
|---|---|
| G1 | 廠主在側欄選「亮」「暗」或「跟著系統」 |
| G2 | 外殼更新目前的選擇 |
| G3 | 根元素的屬性改了，每一頁立刻換色。React Flow 的色彩模式跟著換 |
| G4 | 值寫進 `localStorage`。寫不進去就略過 |

整條沒有任何一步呼叫 server。

---

## 9. Testing Strategy

| 要驗什麼 | 怎麼驗 | 對到 |
|---|---|---|
| 頁面上沒有執行時插進去的 `<style>` | 在 jsdom 裡把整個 App 畫出來，斷言 `document` 裡沒有任何 `<style>` 元素。亮、暗各畫一次 | R2.3、R6.11 |
| 建置產出 CSS 檔，`index.html` 用 `<link>` 引用，沒有 inline `<style>` 或 inline `<script>` | 建置後讀 `dist/web/`。放在 U1 的 PR 檢查或 `npm test` 裡 | R2.2、R6.12 |
| 安全標頭原樣 | 既有 `guard` 測試不動、照樣過 | R2.1、R6.11 |
| 主控台沒有 CSP 違規 | 驗證站在預覽裡開首頁，把主控台的訊息放進證據。亮、暗各一次。jsdom 不執行 CSP，所以這一項只能靠瀏覽器 | R2.4、R6.11 |
| 元件庫在 CSP 下跑不起來就停 | U1 的試跑。不過就回報，不進 U2 | R2.5 |
| 色彩偏好的讀寫 | 單元測試：預設 `auto`、不合法的值當沒有、切換立刻套用、`localStorage` 只有一個 key 且值是三種之一、`localStorage` 丟例外時不報錯、切換不呼叫 `fetch` | R6.1 到 R6.6 |
| 圖的推導 | 單元測試 `graph`：八個站、全部箭頭、沒走過的是灰、走過的不是灰、現在那一站與其他不同、異常、表外的路、次數標示 | R3.2 到 R3.7 |
| 圖唯讀 | 畫出圖，斷言拖動、連線、縮放的設定都是關的；模擬拖動後框的位置不變 | R3.9 |
| 點一站展開 | 模擬點擊與鍵盤，斷言展開的內容跟改版前的 `StationPanel` 一樣 | R3.8 |
| 沒有未套樣式的預設控件 | 見下 | R1.3、R6.7 |
| 既有保證 | 既有的 `Home`、`actions`、`specs`、`line` 測試包上測試共用外殼後照樣過。**測試的斷言不改**，只改畫出來的外殼 | R4.1 到 R4.7 |
| `npm test`、`npm run build`、`npm run check:secrets` 照常過 | CI | R4.8 |
| 預覽畫得出每一頁，圖有走過與沒走過 | 驗證站錄影與截圖，亮與暗各一份 | R5.1、R5.2 |
| 容許清單 | 維持空的。有一個區域會變就列進去，並寫理由 | R5.3 |

**「沒有未套樣式的預設控件」怎麼驗。** 靜態的做法：`src/web/` 底下不准直接寫 `<button>`、`<input>`、`<textarea>`、`<select>`、`<table>`、`<ul>`、`<ol>`，要用 Mantine 的元件。用一個測試掃原始碼。例外只有 `Text` 輸出的 Markdown 內文，它由 Mantine 的排版樣式管，與 `<details>`。

**驗證站只產證據。** 上面「主控台沒有 CSP 違規」那一項，驗證站產出的是證據，不是判定。判定由廠主在關卡上做。

---

## 10. Integration & Migration Notes

**上線順序**

1. U1 先合併。它沒有可見的改動，只有依賴與一頁試跑。**U1 不過就整筆停下來。**
2. U2、U3 接著。到這裡每一頁已經有主題與版面，但裡面的控件還是舊的。
3. U4 到 U7 各自合併，順序隨意。每一塊合併之後那一部分就是新的。
4. U8 最後，補初始資料並錄證據。

**中間狀態。** U2 到 U7 之間，畫面會是新舊混著。這是容許的，每一個 PR 都過審查與驗證。

**回退。** 每一塊是一個 PR。退一塊只影響那一塊。U1 退掉，後面全部連動退掉。

**依賴。** `package.json` 與 `package-lock.json` 必須一起變動，`check:lockfile` 不准 lockfile 單獨變動。`npm audit` 要過。

**`docs/tech-spec.md`。** U1 的 PR 把前端那一列補上 Mantine 與 React Flow。這是技術棧的改動，在「要改」那一欄裡。不動 `SPEC.md` 與 `fac-*`。

**這一筆的前提已滿足：** #2 的八塊都已合併。

---

## 11. Open Questions / Risks

### 要廠主回答

| | 題 | 這一版寫成什麼 | 廠主要做什麼 |
|---|---|---|---|
| 1 | **規格頁現在沒有入口。** `SpecPage` 只被測試匯入，`main.tsx` 只畫 `Home`，沒有任何地方連到它 | 這一筆只換它的長相，不新增路由（「不包含」寫了不新增頁面）。所以 Requirement 5.1「預覽裡畫出每一頁」對規格頁做不到，驗證站錄不到它，只有單元測試看得到 | 同意。要讓它有入口就另開一筆任務 |
| 2 | 側欄放什麼 | 標題、三個頁內錨點連結、色彩切換。錨點只是同一頁的跳轉 | 同意，或說側欄只放標題與切換 |

### 風險：沒有實際跑過的判斷

| | 風險 | 怎麼處理 |
|---|---|---|
| 3 | **Mantine 預設在執行時插一個放 CSS 變數的 `<style>`。** 這是規格站憑記憶寫的，沒有實際查過。若是真的，它在 `default-src 'self'` 下會被擋，頁面會沒有顏色。任務內文「Mantine 在這個 CSP 下能用」的判斷也還沒跑過 | U1 第一件事就是查。有辦法讓它不插，就由 `styles.css` 提供變數。沒辦法就停下來回報，**不放寬 CSP、不加 nonce** |
| 4 | React Flow 在 jsdom 裡量不到尺寸，畫的測試可能很脆 | 推導放純函式測，畫的測試只測少數幾件事。不夠就回報，不換掉 React Flow |
| 5 | Mantine 的 CSS 可能含 `url(data:…)`，而 `img-src` 是 `'self'` | U1 開首頁看主控台。出現違規就回報是哪個元件，換掉那個元件 |
| 6 | 兩個依賴帶進很多間接依賴，`npm audit` 或 `check:secrets` 可能出現誤判或真的警告 | U1 的 PR 附結果。`check:secrets` 誤判就回報，不改掃描規則 |
| 7 | 圖上 `onNodeClick` 與「不可選取」可能互相影響 | 點擊由框自己處理，不靠 React Flow 的選取 |
| 8 | 閃一下 | 廠主已接受。見開頭的更正 |

### 已決定的

| | |
|---|---|
| 「不醜」的定義 | 照 Requirement 1，廠主已同意 |
| 深色模式 | 要做，廠主已決定 |
| 與 #2 的關係 | #2 之後的一筆，另一份規格，廠主已同意 |
| 載入時閃一下 | 廠主接受 |

---

## 12. Requirements Traceability

| 驗收條件 | 對到 | 說明 |
|---|---|---|
| R1.1 | U2 | 一份主題物件 |
| R1.2 | U3 | 側欄加內容區 |
| R1.3 | U5、U6、U7 | 每一個控件換 Mantine；第 9 節的原始碼掃描 |
| R1.4 | U5、U6、U7 | 任務清單、等廠主在 U5；審查與驗證的畫面在 U5（一站的資訊）與 U6（按鈕）；規格頁在 U7 |
| R2.1 | U1 | `guard.ts` 不動 |
| R2.2 | U1 | 建置產出 `dist/web/assets/*.css` |
| R2.3 | U1 | `style` 元素測試 |
| R2.4 | U1 | 驗證站看主控台 |
| R2.5 | U1 | 試跑不過就停 |
| R3.1 | U4 | React Flow |
| R3.2 | U4 | 八站，每站一個框 |
| R3.3 | U4 | 全部 `PathEdge` 一條箭頭 |
| R3.4、R3.5 | U4 | 沒走過的站與路線是灰的 |
| R3.6 | U4 | 走過與灰要分得出 |
| R3.7 | U4 | 現在那一站加粗外框 |
| R3.8 | U4、U5 | 框的點擊在 U4，展開的內容 `StationPanel` 在 U5 |
| R3.9 | U4 | 圖唯讀 |
| R4.1 | U5 | 證據 `<details open>` |
| R4.2 | U7 | 核准列旁的全文 |
| R4.3 | U6 | `Merge` 的出現條件不動 |
| R4.4 | U6 | `useSend` 不動 |
| R4.5 | U6 | 不新增按鈕 |
| R4.6 | U6 | 送出的路徑與內容不動 |
| R4.7 | U3、U5 | 頂端的標記在 U3 的版面裡，文字在 U5 的 `Top` |
| R4.8 | U8 | 每一塊都要過；U8 最後確認 |
| R5.1 | U8 | 規格頁除外，見第 11 節第 1 題 |
| R5.2 | U8 | `seed/` 涵蓋走過與沒走過 |
| R5.3 | U8 | 容許清單維持空，或逐條列理由 |
| R6.1 | U2、U3 | 切換的值與套用在 U2，放在側欄在 U3 |
| R6.2 | U2 | 預設 `auto` |
| R6.3 | U2 | 立刻套用 |
| R6.4 | U2 | 寫進 `localStorage` |
| R6.5 | U2 | 只存三種值 |
| R6.6 | U2 | 不呼叫 server |
| R6.7 | U5、U6、U7 | 同 R1.3，亮暗都要 |
| R6.8、R6.9 | U4 | 深色下沒走過的站與路線是灰的 |
| R6.10 | U4 | 深色下走過的與灰要分得出 |
| R6.11 | U1、U2 | CSP 原樣；`style` 元素測試亮暗各一次 |
| R6.12 | U2 | 不用 inline script |
| R6.13 | U2 | 容許閃一下 |

**反過來看：** 每一塊都對到至少一條驗收條件。U1 對到 R2、R6.11。U2 對到 R1.1、R6。U3 對到 R1.2、R4.7、R6.1。U4 對到 R3、R6.8 到 R6.10。U5 對到 R1.3、R1.4、R4.1、R4.7。U6 對到 R4.3 到 R4.6。U7 對到 R4.2。U8 對到 R4.8、R5。沒有塊在做沒人要的東西，也沒有驗收條件沒有塊接。
