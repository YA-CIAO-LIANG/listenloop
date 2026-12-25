# ListenLoop 瀏覽器擴充功能（D280）

在 YouTube 影片和任何英文文章旁邊直接練習。擴充功能是一個「側邊欄」，裡面就是 ListenLoop 網站本身（聽寫、跟讀、講義、7 天循環、帳號同步都和網站相同）。設計理由見 `docs/decisions.md` 的 D280。

## 使用者怎麼用

1. **YouTube**：打開一支影片 → 按工具列的 ListenLoop 圖示（或頁面右下角「用 ListenLoop 練習」）→ 側邊欄打開這支影片的練習。按「播放」時，左邊的 YouTube 分頁逐句播放。
   - 官方教材的影片：直接練習。
   - 其他影片：登入後建立練習（付費方案功能，D97）。按「從 YouTube 分頁讀取字幕記錄」自動帶入字幕。
2. **文章**：選取一段英文 → 按右鍵「用 ListenLoop 練習選取的文字」→ 側邊欄帶入文字，照建立練習的流程產生聲音。
   - **影片上的字幕**（D305，像沉浸式翻譯）：側邊欄「影片上的字幕」選雙語、只有英文、只有中文、單字翻譯（中文標在單字上方）、單字解釋（下面一行列出這句的單字與詞性）或關閉，也可以調大小。單字來自練習的講義，還沒建立練習的影片沒有單字。
   - **在 YouTube 自己按暫停**（D305）：句子不會中斷，側邊欄顯示「已暫停」；在 YouTube 按播放會播到這句結尾再停，也可以在側邊欄按「重播這句」。把影片拖到別的地方再播放，就當作這句結束，可以重新播放。
   - **跟讀時影片上也有字幕**（D306）：跟讀頁下方的「影片上的字幕」可以選雙語、只有英文等；聽寫時一律不顯示。
   - **文章的螢光筆**（D306）：用右鍵選取文字建立練習後，聆聽或跟讀時，原文章那一頁會用螢光筆標出正在念的句子並捲過去（只限你按右鍵的那一頁，換頁後就不能標）。
3. **跟讀**：第一次跟讀前，按側邊欄上方的「允許麥克風」，在打開的分頁允許一次。
4. **登入**：側邊欄的「在新分頁登入」→ 登入完回到側邊欄，會自動更新。進度存在帳號，網站、手機和擴充功能共用。

## 開發者：本機安裝

```bash
npm run extension:build -- --site http://localhost:3000
```

1. Chrome 打開 `chrome://extensions`，右上角打開「開發人員模式」。
2. 「載入未封裝項目」→ 選 `extension-dist/localhost-3000`。
3. 另一個終端機 `npm run dev`。

正式站版本：`npm run extension:build`，資料夾是 `extension-dist/listenloop-three-vercel-app`（名稱不能以 `.app` 結尾，macOS 會把它當成應用程式，Chrome 選不到）。

擴充功能的 id 固定是 `ebnaoggkjalgdocgdpebcphihnnckgcd`（manifest 的 `key`），網站的 CSP 只允許這個 id 嵌入。

## Safari（Mac，D304）

Safari 沒有側邊欄，所以點工具列的 ListenLoop 圖示時，會在瀏覽器視窗右邊開一個窄視窗，內容和 Chrome 的側邊欄一樣（練習、雙語字幕、建立）。

**不用 Xcode 的暫時安裝（Safari 18 以上）**：

1. `npm run extension:build`。
2. Safari →「設定」→「進階」→ 勾選「顯示網頁開發者功能」。
3. 選單列「開發」→ 勾選「允許未簽署的延伸功能」（每次重新打開 Safari 都要再勾一次）。
4. 「開發」→「加入暫時延伸功能…」→ 選 `extension-dist/listenloop-three-vercel-app` 資料夾。
5. Safari →「設定」→「延伸功能」→ 勾選 ListenLoop，並允許它在 `www.youtube.com` 與 `listenloop-three.vercel.app` 上執行（「一律允許」）。

暫時安裝的延伸功能在關掉 Safari 後（或 24 小時後）會被移除，要再載入一次。要一直保留，需要安裝 Xcode（免費）把它包成 Mac App；要讓別人安裝，需要 Apple 開發者帳號（每年 US$99），列在 roadmap 等 Joe 決定。

## 上架 Chrome 線上應用程式商店（需要 Joe）

上架需要 Chrome Web Store 開發者帳號，**一次性註冊費 US$5，需要信用卡**，所以要 Joe 同意才做。不上架也可以用「載入未封裝項目」安裝（例如 Beta 測試者）。

1. `npm run extension:build -- --store` → 產生 `extension-dist/listenloop-three-vercel-app.zip`（沒有 `key`）。
2. 到 <https://chrome.google.com/webstore/devconsole> 註冊開發者帳號（US$5）。
3. 「新增項目」→ 上傳 zip。
4. 商店資訊：
   - 說明、截圖（1280×800）、宣傳圖（440×280）。
   - 隱私權政策網址：`https://listenloop-three.vercel.app/privacy`。
   - 權限說明：`sidePanel`（顯示練習）、`contextMenus`（右鍵練習選取的文字）、`storage`（暫存選取的文字）、`activeTab` 與 `scripting`（讀取使用者按右鍵那一頁選取的文字）、YouTube 網站權限（控制影片播放、讀取字幕記錄）、ListenLoop 網站權限（顯示練習與登入）。
   - 資料使用：會傳送「使用者選取的文字」到 ListenLoop（建立練習），練習紀錄存在帳號；不販售資料。
5. 送審後商店會給一個新的 id。到 Vercel → Settings → Environment Variables 新增 `NEXT_PUBLIC_EXTENSION_IDS`＝那個 id（Production），Redeploy，網站才允許商店版嵌入。

## 測試

- 單元測試：`tests/extension.test.ts`。
- E2E：`e2e/extension.spec.ts` 會自動建置本機版並載入 Chromium（`npm run build:e2e` 後 `npm run test:e2e`）。

## 已知限制

- 只支援 Chrome 116 以上與 Edge（Chromium）。Firefox 和 Safari 還沒做。
- YouTube 改版時，「讀取字幕記錄」可能讀不到，可以手動複製貼上。
- YouTube 正在播廣告時不能逐句播放，側邊欄會提示播完再按。
