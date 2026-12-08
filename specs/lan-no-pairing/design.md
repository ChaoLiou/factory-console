# 設計文件 — lan-no-pairing

## 1. Overview

區網模式現在一定配對：`planLan` 一定建 `Pairing`，`guard` 對非本機的請求一定查 session cookie。

這一筆加一個啟動設定 `lan_pairing`。明確設成「關」，而且區網模式開著、不是 `seed` 模式，`planLan` 就不建 `Pairing`，`guard` 不查 cookie，`/pair` 不註冊，啟動輸出多一行提醒。其他一律照舊。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 啟動設定 `lan_pairing`，預設要配對 | 建置時的選項（需求「不包含」） |
| 關掉時只拿掉 session cookie 那一道 | 放寬對端位址、Host、Origin（需求 2） |
| 啟動輸出一行提醒 | 分裝置、限制按鈕（需求「不包含」） |
| 改 `SPEC.md` 與 `docs/tech-spec.md` 的說法 | 動 `SPEC.md` 其他不變量 |

## 3. Boundary Commitments

| # | Boundary | 範圍 |
|---|---|---|
| 1 | 配對開關 | `config.ts` 讀設定，`main.ts` 的 `planLan` 與 `startupLines`，`guard.ts`，`app.ts`。含測試 |
| 2 | 白話規格跟上 | `SPEC.md` 兩處、`docs/tech-spec.md` 一處 |

兩塊互不依賴。第 2 塊只改文字，CI 不受影響。

## 4. Architecture

設定一路往下走，每一層只多一個布林。

| 層 | 現在 | 之後 |
|---|---|---|
| `loadConfig` | 算出 `lan` | 另算出 `lan_pairing`，見第 6 節 |
| `planLan` | 回 `{ address, pairing }` | `pairing` 變選填。沒有就是不要配對 |
| `guard` | `lan` 有給就查 cookie | `lan.pairing` 有才查 cookie，其餘三道不動 |
| `app` | `lan` 有給就註冊 `/pair` | `lan.pairing` 有才註冊。沒註冊時 `/pair` 走一般路由，GET 與 POST 都拿不到配對碼的流程 |
| `startupLines` | 印區網網址 | 不要配對時，網址那一行之後多一行提醒 |

不要配對時沒有 `Pairing` 物件，所以「不產生配對碼、不印配對碼」是結構上成立，不靠條件判斷（需求 2.4）。

## 5. File Structure Plan

| 檔案 | 改什麼 |
|---|---|
| `src/server/config.ts` | `Config` 與 `RawConfig` 加 `lan_pairing`；`loadConfig` 算值 |
| `src/server/config.test.ts` | 補預設、明確關、非明確值、`lan` 關、`seed` 五種 |
| `src/server/main.ts` | `planLan` 收 `pairing` 旗標；`startupLines` 收 `lan.pairing` 並多印提醒；`main` 把設定傳下去 |
| `src/server/main.test.ts` | 補 `planLan`、`startupLines` 的兩種情況 |
| `src/server/guard.ts` | `LanGuard.pairing` 改選填；cookie 那一道多一個條件 |
| `src/server/app.ts` | `registerPairRoutes` 只在 `lan.pairing` 有時呼叫 |
| `src/server/guard.test.ts` 或既有守門測試 | 補不要配對時的四條（需求 2.1 至 2.3、2.5）。檔名以實作站讀到的為準 |
| `SPEC.md` | 「不做的事」最後一條、不變量第 11 條後補一句 |
| `docs/tech-spec.md` | 「後端」那一列的說法跟上（若提到配對）；加一句設定名稱 |

不改 `pairing.ts`。它沒有任何一行需要動。

## 6. Components & Interfaces

### 6.1 設定（Full Block，碰授權）

| 項目 | 定義 |
|---|---|
| 設定名稱 | `console.config.json` 的 `lan_pairing`，環境變數 `CONSOLE_LAN_PAIRING` |
| 「明確不要配對」 | 環境變數恰好是字串 `"0"`，或設定檔的值恰好是布林 `false`。其他一律是「要配對」（需求 1.3） |
| 兩處並存 | 任何一處明確關就關。跟既有的 `lan`（環境變數 `"1"` 或設定檔 `true`）同一個寫法，環境變數不能把設定檔的「關」改回「開」 |
| `Config.lan_pairing` | `boolean`。`false` 只在 `lan` 為真、`source` 不是 `seed`、且明確關時出現。其他情況一律 `true` |

`lan` 沒開或 `seed` 模式時，值一律算成 `true`，下游就不用再判斷（需求 1.4、1.5）。`lan` 沒開時下游本來就不建 `LanGuard`，所以這個值不會被讀到。

### 6.2 `planLan`（Full Block）

| 項目 | 定義 |
|---|---|
| 輸入 | 多一個 `pairing: boolean` |
| `lan` 為假 | 回 `undefined`，不變 |
| `pairing` 為真 | 回 `{ address, pairing: createPairing(...) }`，不變 |
| `pairing` 為假 | 回 `{ address }`。**不呼叫** `createPairing`，所以不產生也不印配對碼 |

### 6.3 `guard`（Full Block，碰授權）

| 項目 | 定義 |
|---|---|
| `LanGuard` | `address: string`；`pairing?: Pairing` |
| 對端位址檢查 | 不變。`lan` 有給就套（需求 2.1） |
| Host、Origin 檢查 | 不變（需求 2.2、2.3） |
| session cookie 檢查 | 條件從 `lan && 對端不是本機 && 路徑不是 /pair` 改成再加 `lan.pairing` 有。沒有就整道跳過 |

邊界條件：

| 情況 | 結果 |
|---|---|
| 不要配對，對端是私有網段，Host 與 Origin 對 | 放行，不看 cookie |
| 不要配對，對端是公網位址 | 403「來源位址不對」 |
| 不要配對，Host 是別的網域 | 403「Host 不對」 |
| 不要配對，POST 的 Origin 是別的網頁 | 403「Origin 不對」 |
| 不要配對，請求帶了舊的 session cookie | 照常放行，cookie 被忽略 |

### 6.4 `/pair` 路由（Summary Only）

不要配對時 `app.ts` 不註冊它。GET 與 POST `/pair` 落到一般路由，沒有任何一條接受配對碼（需求 2.5）。

### 6.5 `startupLines`（Full Block，需求 3 的字句在這裡定）

| 項目 | 定義 |
|---|---|
| 輸入 | `lan` 多一個 `pairing: boolean` |
| 要配對 | 輸出跟現在完全一樣 |
| 不要配對 | 區網網址那一行之後，多一行：`區網模式沒有配對：同一個區網上的任何裝置都能在關卡上操作，用的是你的 GitHub 權限` |

提醒固定放在最後一行，所以「在區網網址那一行之後」成立（需求 3.3）。`lan` 沒給時不印。

### 6.6 啟動輸出沒有畫面欄位

這一筆沒有前端畫面，第 4.4 節的欄位來源表不適用。前端沒有任何地方讀 `lan_pairing`，所以沒有新增 `src/shared/model.ts` 的欄位。

### 6.7 文件（Summary Only）

`SPEC.md` 的字句見需求 4。`docs/tech-spec.md` 只補一句設定名稱與預設。

## 7. Data Models

`Config` 多一個欄位：

| 欄位 | 型別 | 預設 |
|---|---|---|
| `lan_pairing` | `boolean` | `true` |

`RawConfig` 多 `lan_pairing?: unknown`，跟 `lan` 一樣收 `unknown`，由 `loadConfig` 判斷。沒有持久化的資料。

## 8. System Flows

要配對，請求不變。不要配對的一筆來自手機的請求：

| 步 | 發生什麼 |
|---|---|
| 1 | 手機打區網網址，對端是私有網段位址 |
| 2 | `guard` 查對端、Host、Origin，都過 |
| 3 | `lan.pairing` 沒有，跳過 cookie 檢查 |
| 4 | 走到一般路由，跟本機的請求一樣 |

## 9. Testing Strategy

| 要驗的 | 怎麼驗 |
|---|---|
| 需求 1.1、1.3 | `loadConfig`：沒設、設成 `true`、設成字串 `"false"`、數字 `0`、環境變數 `"false"` 都得 `true` |
| 需求 1.2 | `loadConfig`：設定檔 `false` 或環境變數 `"0"` 得 `false`。`guard`：不帶 cookie 的私有網段請求得 200 |
| 需求 1.4 | `loadConfig`：`lan` 關而 `lan_pairing` 為 `false`，得 `true` |
| 需求 1.5 | `loadConfig`：`CONSOLE_SOURCE=seed` 而 `lan_pairing` 為 `false`，得 `true` |
| 需求 2.1 至 2.3 | `guard`：不要配對時，公網對端、別的 Host、別的 Origin 各得 403 |
| 需求 2.4 | `planLan`：不要配對時回傳沒有 `pairing`，`print` 一次都沒被叫 |
| 需求 2.5 | `app`：不要配對時 GET 與 POST `/pair` 都沒有配對流程。POST 帶任何碼都不會設 `Set-Cookie` |
| 需求 3 | `startupLines`：不要配對有提醒且在最後；要配對沒有提醒 |
| 需求 4 | 驗證站讀 `SPEC.md` 三處說法。沒有可操作的畫面 |

測試的筆數與清單不寫死，照 `docs/tech-spec.md` 的測試慣例。

## 10. Integration & Migration Notes

不用 migration。沒設 `lan_pairing` 的現有設定行為不變。

兩塊沒有順序。第 2 塊的文字描述的是第 1 塊做的事，合併順序不影響 CI。

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| 風險 | 不要配對時，同一個區網上任何裝置都能動關卡。廠主已接受，條件是啟動提醒（需求 3） |
| 風險 | 帶舊 cookie 的請求在不要配對時被忽略。再切回要配對，舊 session 因為 `Pairing` 是啟動時建的記憶體物件而已失效，手機要重新配對。這是現有行為，不是新的 |
| 不確定 | 無 |

這一筆不新增 `preview.scenarios`：預覽不開區網模式，造不出這個情境。所以不改 `.factory/contract.json`。

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1 預設維持配對 | 6.1、6.2 |
| 1.2 明確不要配對時不查 cookie | 6.1、6.3 |
| 1.3 非明確值當要配對 | 6.1 |
| 1.4 區網沒開就忽略 | 6.1 |
| 1.5 `seed` 忽略 | 6.1 |
| 2.1 對端位址 | 6.3 |
| 2.2 Host | 6.3 |
| 2.3 Origin | 6.3 |
| 2.4 不產生、不印配對碼 | 6.2 |
| 2.5 `/pair` 不接受 | 6.4 |
| 3.1 印提醒 | 6.5 |
| 3.2 要配對不印 | 6.5 |
| 3.3 在網址那一行之後 | 6.5 |
| 4.1 `SPEC.md` 最後一條 | 6.7 |
| 4.2 第 11 條不放寬 | 6.7 |
| 4.3 `SPEC.md` 寫明任何裝置都能操作 | 6.7 |

第 6.1 至 6.7 每一塊都對到至少一條驗收條件。
