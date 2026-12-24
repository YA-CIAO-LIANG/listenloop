# ListenLoop — 週循環英語聽力練習 App

線上網址：https://listenloop-three.vercel.app
GitHub：https://github.com/YA-CIAO-LIANG/listenloop

## 給 Claude 的工作規則

- 我是 vibe coding 初學者，但要求商業專案等級的品質。每個 PR 的說明用繁體中文寫清楚：做了什麼、為什麼這是業界做法、怎麼測試。
- **自主進行**（2026-10-30 起）：依 `docs/roadmap.md` 的順序（a → f）一項一項做，不需要等我說「開始」或「合併」。
  1. 在分支上開發。main 受保護，必須透過 PR 且 CI 通過。
  2. 每項開 PR；大的項目拆成幾個 PR，依序做。
  3. 本機五項檢查（lint、format:check、typecheck、test、build）都通過，並用 production 模式檢查後再推送。
  4. CI 全部通過後，用 squash 合併並刪除分支，合併時用 `--match-head-commit`。
     - main 有分支保護（2026-11-21 repo 改回公開後重新開啟，D186）：必須透過 PR、CI 的 `check` 通過才能合併；仍然不可以在 CI 失敗或還在執行時合併。
  5. 同步 main（切回 main、pull），刪除本機分支，更新 `docs/roadmap.md` 的進度，接著做下一項。
- 規格沒有定義的細節：自行選擇合理的業界預設，記在 `docs/decisions.md`，不要停下來問我。內容包括日期、決定、理由，以及要改時看哪裡。
- 只有需要我本人操作時才停下來，例如建立帳號或專案、申請憑證、提供 API 金鑰、同意需要信用卡的服務。需要我做的事要一次整理成清單、附上詳細步驟，並同步更新 `docs/roadmap.md` 的「需要 Joe 操作的事」。
- 每完成一個里程碑（roadmap 的一個字母），給我簡短摘要和正式網站的測試重點。同時更新 `docs/ai-dev-log.md` 的數據與里程碑表。
  - 同時更新 `docs/ai-dev-log.md` 的「開發效率」（`npm run dev:metrics`）和「夜間任務回顧」（D151）。
  - Joe 在正式站發現、但自動測試沒抓到的錯誤，要記進「逃脫的錯誤」：寫出原因、測試為什麼沒抓到、補上的測試。
- 內容工作（字幕記錄、時間點校正、NASA 影片）暫停，等 roadmap 的功能都完成後一次處理。
- 對話很長時，在里程碑之間開新對話。進度以 CLAUDE.md 和 `docs/roadmap.md` 為準。
- 不要自行新增付費服務或需要信用卡的服務，這類服務要經過我在清單中明確同意。新套件只在必要時加入，挑選官方或維護良好的套件，並把理由記在 `docs/decisions.md`。
- UI 一律遵守 `docs/design-system.md`，只使用其中定義的 tokens 與元件。規格未定義的部分自行決定，並補進 `docs/design-system.md`、記在 `docs/decisions.md`。
- 介面文字一律從翻譯檔讀取，元件內不可寫死任何中文或英文介面文字。
- 程式碼與註解用英文；跟我溝通用繁體中文。

## 產品目標

使用者選一份英文聽力素材，進行 7 天的循環練習，訓練「聽清楚每個字」的確定感。

- **內建內容庫**：公有領域或 CC BY 素材（Blender 開放電影、VOA Learning English、美國國務院 Everyday Conversations 等），一律標示出處；排除 AP、Reuters、AFP 等通訊社素材。
- **帳號與雲端進度**：Google 登入，進度存在雲端，可以刪除帳號。
- **同時練習多部影片**：每支影片各自有 7 天循環與起始日。
- **自建練習**：上傳中文或英文文字檔，用聲音 API 產生音檔；可以整理成 Collection，設為公開或私人。
- **公開分享**：瀏覽他人公開的練習，可以檢舉，管理員可以下架。
- **先專心做功能**：付費方案、金流、上架 Google Play 之後再做。網頁版先上線（Vercel），之後以 PWA 打包上架。

產品定位：不是工具，而是有節奏的課程；重點是「看得見的進步」。
目標使用者：台灣學生（含留學生）。

### 架構要求：方案限制與付費 API

- **方案限制**（同時練習數、試用份數、每月建立數、每篇字數）寫成集中的權限設定（`lib/plans.ts`），程式只透過它判斷能不能做；改方案內容只改設定，不改功能程式碼。
  - 免費：所有官方教材與功能，加上每週 2 分鐘的自建教材（2 份 1 分鐘或 1 份 2 分鐘，每份 2,000 字；2026-11-12 Joe 指定，D143）；付費：每月 30 份、每份 2,000 字（2026-11-08 Joe 指定，D72）；管理員不限。
  - 方案存在 `profiles.plan`（free／paid），目前由管理員在後台手動設定；付費方案價格顯示「即將推出」，可加入等候名單。
- **聲音 API 與 AI 翻譯**：在伺服器端呼叫，API key 只放環境變數；設每日用量上限與費用警示。一般使用者只能在方案額度內使用（建立前的每個 AI 步驟都檢查，D72）。
- **相同文字＋相同聲音只產生一次**：用內容雜湊快取，重複建立時直接沿用。
- 外部服務：Supabase、Google 登入、聲音 API 和翻譯 API 已列入 `docs/roadmap.md`（2026-10-30）。翻譯、單字、文法用 Gemini API（付費方案 Tier 1、預付制，`GEMINI_API_KEY`）；聲音用 Cloud Text-to-Speech 的 Chirp 3 HD 語音（`GOOGLE_CLOUD_API_KEY`），試聽範例用 `npm run voices:samples` 產生，見 D28、D29。需要信用卡的服務（例如 Google Cloud 帳單），要我在清單中明確同意才導入。

## AI 供應者與測試（省額度；Joe 2026-11-04、11-05 指定，必須嚴格遵守）

- **開發和所有自動測試只用假的供應者或已錄製的 fixture，絕不呼叫真的 API**：單元測試、E2E、CI 都一樣。
  - `tests/setup-network.ts` 會擋掉 Azure、Google 的網址；
  - Playwright 啟動時強制 `AI_PROVIDERS=fake`，並清空金鑰。
- **呼叫真的 API 之前**：先告訴 Joe 預計呼叫幾次和預估花費，等 Joe 同意才執行。
  - 例外：Joe 已經預先核准的額度。2026-11-05 的任務合計 US$0.05，聲音只能用 F0 免費額度；
  - 超過額度，或需要重複呼叫時，先停下來問。
- **真實測試只用最短的內容**（1～2 句），而且只在最後實測時做。
- **第一次呼叫的結果存成 fixture**（`tests/fixtures/ai/`），之後的測試重複使用，不重複呼叫。錄製用 `npm run ai:record`：預設只印出預估，加 `--yes` 才真的呼叫。
- **每次實測完都要回報**：實際的 token 數、字元數和估算費用，以 `/admin/usage` 或腳本的輸出為準。
- **AI eval 是合併門檻**（D150，Joe 2026-11-13 指定）：
  - 改到提示詞（`lib/ai/prompts.ts`）、模型、AI 結果的後處理（`lib/custom-practice/` 的檢查與清理）的 PR，都要跑 `npm run eval`，並提交 `evals/baseline.json` 與 `evals/report.md`。CI 的 `npm run eval:check` 會檢查。
  - 新版總分要 ≥ main。低於 main 時不能合併；真的要合併，就在 `evals/exceptions.json` 記錄這個版本、理由與 D 編號，並寫進 `docs/decisions.md`。
  - 提示詞或模型改了，就要用 `npm run eval:record` 重新錄製。這會呼叫真的 API，**先告訴 Joe 次數與預估費用，等同意再錄**；每次執行上限 US$0.10（`lib/evals/config.ts`）。
  - Joe 在正式站回報 AI 內容的問題時，要在 `lib/evals/golden.ts` 加一個標上 `regression` 的案例。
  - **寫作 eval**（D188）：改到寫作提示詞（`lib/writing/prompts.ts`，要升 `WRITING_PROMPT_VERSION`）或寫作回饋的清理（`lib/writing/feedback.ts`）的 PR，要用 `npm run eval:writing:record` 重新錄製（真的 API，**先告訴 Joe 次數與預估費用**，每次上限 US$0.45），再跑 `npm run eval`，提交 `evals/writing-baseline.json` 與 `evals/writing-report.md`。`eval:check` 會檢查總分 ≥ main。
  - **聊天 eval**（D197）：改到聊天提示詞（`lib/writing/chat/prompts.ts`，要升 `CHAT_PROMPT_VERSION`）或聊天回覆的清理（`lib/writing/chat/clean.ts`）的 PR，要用 `npm run eval:chat:record` 重新錄製（真的 API，**先告訴 Joe 次數與預估費用**，32 次約 US$0.02，每次上限 US$0.15），再跑 `npm run eval`，提交 `evals/chat-baseline.json` 與 `evals/chat-report.md`。
  - **額外練習 AI 批改 eval**（D200）：改到 `lib/writing/back-check/prompts.ts`（要升 `BACK_CHECK_PROMPT_VERSION`）或 `lib/writing/back-check/clean.ts` 的 PR，要用 `npm run eval:back:record` 重新錄製（真的 API，**先告訴 Joe 次數與預估費用**，24 次約 US$0.01，每次上限 US$0.10），再跑 `npm run eval`，提交 `evals/back-baseline.json` 與 `evals/back-report.md`。
  - **AI 改寫文章 eval**（D218）：改到 `lib/writing/rewrite/prompts.ts`（要升 `REWRITE_PROMPT_VERSION`）或 `lib/writing/rewrite/clean.ts` 的 PR，要用 `npm run eval:rewrite:record` 重新錄製（真的 API，**先告訴 Joe 次數與預估費用**，38 次約 US$0.04，每次上限 US$0.20），再跑 `npm run eval`，提交 `evals/rewrite-baseline.json` 與 `evals/rewrite-report.md`。
  - 本機錄製時加 `NODE_OPTIONS=--tls-max-v1.2`（Node 26 的後量子 TLS 會被本機網路重設，D195）。
- **程式記錄每次呼叫**（`api_calls`）：token、字元數、估算費用，管理員在 `/admin/usage` 查看。
  - 語言模型的每日上限用估算費用控制，依身分與工作類型分開（D77）：管理員手動 US$1.00、管理員批次 US$1.00、付費 US$0.20、免費 US$0.05；全站每月上限 US$8，超過時暫停一般使用者建立。預設在 `lib/usage.ts`，管理員在 `/admin/usage` 調整（`usage_settings`）。批次腳本一律用批次額度；聲音用字元數控制；
  - 價格集中在 `lib/ai/pricing.ts`，每次呼叫的輸出上限集中在 `lib/ai/budgets.ts`（D38）。

## 週循環規則

- **聽寫安排**（D260，每份練習在影片頁七天進度格下方選；存在進度的 `dictation`，規則在 `lib/dictation-plan.ts`）：
  - **只有最後一天聽寫**（`last`，新練習的預設）：Day 1～6 跟讀、Day 7 聽寫。
  - **第 1 天和最後一天都聽寫**（`both`，標「推薦」）：下面描述的原本做法。
  - **不聽寫**（`none`）：7 天都是跟讀。
  - 沒有聽寫的天數一律改成跟讀。這一週還沒完成任何一天時可以改，之後要等重來一週。沒有 `dictation` 的舊進度視為 `both`。
  - 進步卡、第 1 天對第 7 天的比較只在 `both` 顯示；講義在 Day 1 完成後開放（不論 Day 1 是聽寫或跟讀）。
- **Day 1 精聽聽寫**：逐句播放影片原音，使用者打字，逐字比對算正確率。完成後可查看雙語講義（英中對照＋單字＋文法），可輸出 PDF；講義在第 1 天完成前不開放，避免先看原文。支援單句重播。
- **Day 2～6 跟讀**：逐句播放後使用者跟念，語音辨識判斷是否念完、念對哪些字。每天需完成全部句子。通過的句子仍可「重播」與「再念一次」，也可從逐句紀錄回到前面念完的句子；再念只會讓紀錄變好（取最高涵蓋率），不會改回未完成，當天完成後紀錄不再變動（D273）。
- **Day 7 重新聽寫**：同一支影片完整聽寫一次，並與 Day 1 對比顯示進步。
- **通關條件**（D92，每份練習可在影片頁「通關條件」調整，付費方案功能；條件存在進度的 `rules`，預設與選項在 `lib/pass-rules.ts`）：
  - 聽寫（Day 1、7）：預設每句都作答即完成；可設最低正確率（加權），未達時這次不算完成、要重新聽寫。
  - 跟讀（Day 2～6）：每句涵蓋率預設 ≥ 60% 視為念完，可調 50%～90%。
  - 第 7 天：預設「加權正確率比第 1 天進步」即通過（第 1 天 100% 時第 7 天也要 100%）；也可改成「達到指定正確率」（原本的 80% 規則是其中一個選項）。
  - 依聽寫安排（D260）：只有第 7 天聽寫時，預設完成第 7 天就通過（設了「達到指定正確率」就要達到）；不聽寫時，7 天都完成就通過。
- **週結算**：依上面的第 7 天條件 → 通過；沒通過 → 同一支影片重新一週。完成 Day 7 時自動結算。沒通過時，新的一週在 Day 7 之後的日曆日才能開始（測試模式可略過）；通過後引導選下一支影片，各天仍可回看與重練（不影響成績）。
- **重練**：當天任務完成後可以再練一次。正式成績以第一次完成為準；重練只顯示該次分數，不儲存、不影響正式成績與週結算（避免 Day 7 重做刷過通關條件）。
- 每一天需完成前一天，且在不同日曆日才解鎖（`NEXT_PUBLIC_DEV_TEST_MODE=true` 時可略過日期限制）。已完成的天數可隨時回看與重練；直接打開未解鎖的天數會顯示原因。

## 多語系（介面語言）

- 支援繁體中文（zh-Hant，預設）與英文（en）介面。
- 使用 `next-intl`，不使用網址語言前綴；語言選擇存在 cookie。
- 第一次造訪依瀏覽器語言判斷，之後依使用者選擇。
- 翻譯檔：`messages/zh-Hant.json`、`messages/en.json`，以功能分組（例如 `common`、`home`、`dictation`、`shadowing`、`handout`、`settings`）。
- 必須有測試確認兩份翻譯檔的 key 完全一致。
- `<html lang>` 跟著介面語言切換；英文練習內容永遠標 `lang="en"`。
- 介面語言只影響 UI 文字。講義翻譯目前固定為繁體中文（目標使用者為台灣學生；英文介面視為沉浸模式）。

## 技術選擇

- Next.js（App Router）+ TypeScript（strict）+ Tailwind CSS
- 多語系：next-intl
- YouTube IFrame Player API，依 start/end 時間戳逐句播放。不下載音檔。YouTube 影片不提供速度切換（音檔教材可以，D73）。
  - 必須遵守 YouTube 條款：播放器至少 200×200 px、不可在播放器上加遮罩或任何覆蓋元素、不可隱藏畫面只播聲音、不可使用 API 文件沒有寫的功能（例如 `unloadModule`）。
  - 字幕：官方沒有可強制關閉的參數，字幕依使用者自己的偏好顯示。聽寫與跟讀頁面要提示使用者點播放器的 CC 按鈕關閉字幕（2026-10-26 決定，方案 A）。
- 跟讀：Web Speech API（en-US），建議 Chrome。
- 進度：一律透過 `lib/storage` 抽象層存取，元件用 `useStores()`（`components/StoresProvider.tsx`）取得，不直接建立儲存。
  - 未登入時只存在 localStorage。練習不用登入，但首頁的今日任務、「學習進度」頁（含練習日曆）只在登入後顯示；未登入時首頁顯示產品介紹，學習進度頁顯示登入卡片（`ProgressGate`，D2 於 2026-11-06 修訂、D70）。
  - 登入後，讀取仍從本機；每次存檔同時送到 Supabase 的 `progress`、`user_documents`（activity）。
  - 每次載入頁面都和雲端同步一次（`lib/sync/`），規則見 `docs/decisions.md` 的 D3、D14。
  - 本機的 `ll-account:v1` 格式是 `{ "userId", "synced": ["sintel"] }`：`userId` 記錄這台裝置的資料屬於哪個帳號；`synced` 是上次同步完成時兩邊都有的影片，用來分辨「別台裝置移除的練習」和「這台裝置新開始的練習」（D15）。
- PDF：列印專用 CSS ＋瀏覽器列印。
- 部署：Vercel（Hobby）；PWA：manifest ＋ service worker；Android：PWABuilder。

## 工程標準

- **專案結構**：`app/`（頁面）、`components/`（UI 元件）、`lib/`（純邏輯：評分、循環、儲存、語言偵測）、`i18n/`（next-intl 請求設定與切換語言的 Server Action；會讀寫 cookie，所以不放 `lib/`）、`auth/`（伺服器端的 Supabase 用戶端與登入相關程式；同樣會讀寫 cookie）、`lib/supabase/`（設定、瀏覽器端用戶端、資料庫型別，型別用 `npm run db:types` 產生）、`supabase/migrations/`（資料表與 RLS，用 `npm run db:push` 套用到雲端）、`messages/`（翻譯檔）、`data/videos/`（影片 JSON）、`scripts/`（預處理）、`docs/`（規格文件）、`tests/`。
- **品質工具**：ESLint ＋ Prettier；husky ＋ lint-staged 提交前自動檢查。
- **測試**：
  - Vitest 單元測試：`lib/` 的評分與循環邏輯必須有測試。
  - Playwright E2E 測試：放在 `e2e/`，對 production build 執行。先跑 `npm run build:e2e`，再跑 `npm run test:e2e`；CI 的 `check` job 也會執行。
  - E2E 測試時會擋掉 YouTube，日期用 `page.clock` 設定（D18）；Supabase 換成 `e2e/mock-supabase/` 的假伺服器（D32）。
  - 主要流程有改動時，要補上或更新 E2E 測試。
- **Git**：分支命名 `feat/…`、`fix/…`、`chore/…`、`docs/…`、`content/…`（新增或修改影片內容）；commit 用 Conventional Commits。所有 PR 在 CI 通過後直接合併（2026-10-30 起，見工作規則）。
- **CI**：GitHub Actions job 名稱為 `check`（分支保護依此名稱，不可任意更改）。PR 改到程式時執行 format:check、lint、typecheck、test（後三項同時跑）、build:e2e、E2E；只改文件時只做 format:check；合併到 main 時跑 lint、typecheck、test（D134；repo 公開，Actions 分鐘數不限，D186）。程式碼安全掃描用 CodeQL（`.github/workflows/codeql.yml`）與 Semgrep（`.github/workflows/semgrep.yml`），金鑰用 gitleaks 與 GitHub Secret scanning。
- **秘密資訊**：API key 只放 `.env.local`，必須在 `.gitignore`；`.env.example` 提供範本。
- **無障礙與錯誤處理**：見 `docs/design-system.md`；麥克風權限被拒、瀏覽器不支援語音辨識、影片無法載入，都要有友善提示。

## 設計系統

完整規格見 `docs/design-system.md`（風格：沉靜、專業、黑白橘；支援深色模式）。

## 資料格式

影片：`/data/videos/<id>.json`，並在 `data/videos/index.ts` 登記（測試會檢查每個 JSON 都有登記；build 時驗證格式）。

```json
{
  "id": "sintel",
  "youtubeId": "xxxxxxxxxxx",
  "title": "...",
  "level": "beginner | intermediate | advanced",
  "category": "daily | campus | business | interview | story",
  "collection": "blender-open-movies",
  "source": "Blender Foundation",
  "attribution": {
    "credit": "© copyright Blender Foundation | durian.blender.org",
    "license": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0/",
    "sourceUrl": "https://durian.blender.org/sharing/",
    "transcriptUrl": "https://.../sintel_en.srt",
    "changes": "Excerpt (1:47–2:36); Chinese translation, vocabulary, and grammar notes added by ListenLoop"
  },
  "sentences": [{ "i": 0, "start": 1.2, "end": 4.8, "en": "...", "zh": "..." }],
  "vocab": [
    { "sentence": 0, "word": "...", "pos": "n.", "zh": "...", "example": "..." }
  ],
  "grammar": [
    { "sentence": 0, "point": "...", "explanation": "...", "example": "..." }
  ]
}
```

- 片段長度：第一句 `start` 到最後一句 `end`（四捨五入到秒，不含播放緩衝），由 `lib/excerpt-length.ts` 的 `excerptSeconds` 自動計算，不手動填寫。正式影片至少 1 分鐘（驗證會擋；草稿不檢查）。教材庫的長度篩選依聲音長度（`practices.duration_sec`；內建影片用 `excerptSeconds`）分成全部、3 分鐘以下、3–5、5–10、10 分鐘以上，區間集中在 `lib/library-config.ts` 的 `LIBRARY_LENGTHS`（D104）。
- `collection` 必填：用來整理內建影片與出處（教材庫不再依合集分組，D70）。合集 id 與顯示順序在 `lib/videos.ts` 的 `videoCollections`，名稱與說明放在翻譯檔 `collections.<id>.title`、`.intro`（測試檢查兩種語言都有）。目前只有 `blender-open-movies`（「Blender 開放電影」／「Blender Open Movies」）。
- `subtitle`（選填，60 字以內）：教材卡片上的一句簡介（D71）；`accent`（選填，`us`、`gb`、`au`、`in`）：教材庫的口音篩選。
- `attribution` 必填，播放頁一律顯示出處。`license` 只能是 `Public Domain`、`CC BY x.x` 或 `CC BY-SA x.x`（NC、ND 會被驗證擋下）。授權規則與候選影片見 `docs/video-candidates.md`。
- 內建內容庫：英文句子與時間點取自官方逐字稿或字幕；中文翻譯、單字、文法手寫（不接付費 API），App 執行時不呼叫 AI。使用者自建練習（M6）只在建立時呼叫翻譯與聲音 API，練習時不呼叫。
- `vocab`、`grammar` 每一筆的 `sentence` 是出處句子的索引（對應 `sentences[].i`，必填）。聽寫每句答完後，顯示這句的中文與對應的單字、文法。
- 製作流程（查證 → 句子 → 草稿 → 翻譯講解 → 校正時間點 → 上架）見 `docs/content-workflow.md`。草稿用 `npm run video:new -- meta.json sentences.txt` 產生。
- `excerptOf`（選填）：`{ "video": "tears-of-steel-full", "from": 11 }`，表示這支是另一支影片從第 `from` 句（從 0 起）開始的一段。一部片切成多段時，完整版是唯一的時間來源：句子（英文、中文、時間）必須和完整版那一段相同，用 `npm run video:sync` 複製，build 與測試會檢查；單字與文法各自寫。這種影片的 `/timing` 頁只連到完整版。合併字幕時中間停頓超過 2 秒就拆成兩句（`video:new` 會報錯）。見 `docs/content-workflow.md`。
- `draft: true`（選填）：製作中的影片，不出現在影片庫，影片頁與練習頁回 404，只有 `/videos/<id>/timing` 打得開；草稿的中文可以是「（待翻譯）」、單字與文法可以是空的，正式影片不行（驗證會擋）。
- 時間點用 `/videos/<id>/timing`（不列入導覽、不被搜尋）：先用「點按模式」邊播邊按空白鍵標出每句開頭，再逐句播放微調，最後複製 JSON 回填。
- 播放時自動加前後緩衝：開始提早 0.15 秒、結束延後 0.25 秒，但不越過前一句的結束或下一句的開始（`lib/player/padding.ts`）。JSON 裡存的是原始時間點，不含緩衝。

進度（localStorage key：`ll-progress:v1:<videoId>`；型別與驗證見 `lib/progress.ts`）：

```json
{
  "videoId": "voa-001",
  "week": 2,
  "startedAt": "2026-10-24",
  "days": {
    "1": {
      "done": true,
      "score": 0.72,
      "date": "2026-10-24",
      "weightedScore": 0.72,
      "answers": ["we moved to the city", null],
      "speeds": [1, null]
    },
    "2": {
      "done": false,
      "sentences": [
        { "done": true, "coverage": 0.9 },
        { "done": true, "coverage": null }
      ]
    }
  },
  "status": "in-progress | passed | repeat",
  "history": [
    {
      "week": 1,
      "startedAt": "2026-10-01",
      "day1Score": 0.6,
      "day7Score": 0.75,
      "passed": false
    }
  ]
}
```

- `date`：該天完成的當地日期（使用者裝置時區）。
- `answers`：聽寫（Day 1、7）每句第一次送出的答案，`null` 表示尚未作答；用於中途續做與 Day 1 / 7 逐句比較。
- `speeds`：每句作答時的播放速度（0.75、1、1.25；影片一律 1）；`weightedScore`：依速度加權的正確率，週結算用它。舊資料沒有這兩個欄位，視為 1×、等於 `score`。`history` 每週另記 `day1Weighted`、`day7Weighted`（D73）。
- `sentences`：跟讀（Day 2～6）每句狀態；`coverage: null` 表示無法使用語音辨識（瀏覽器不支援、麥克風被拒或找不到），使用者按「我念完了」自行標記完成。
- `history`：已結束的每一週成績；重來一週時保留。
- 自建練習（M6）的 `videoId` 是 `p-<uuid>`，和內建影片共用網址、進度格式與同步（D23）；內建影片的 id 不可以用 `p-` 開頭。

獎勵（M2.5；規則見 `docs/aquarium.md`，數字集中在 `lib/rewards.ts`）：

- `ll-activity:v1`：`{ "days": { "2026-10-27": { "official": true, "retries": ["sintel"], "tasks": [{ "videoId": "sintel", "week": 1, "day": 3 }] } }, "review": { "station": { "en", "zh", "videoId", "i", "audio", "stage", "due", "at" } } }`。`review` 是「我的錯字」（D108，`lib/review.ts`），每個字一筆，同步時取最後一次變更。重練不寫進正式進度，所以在這裡記錄，用於重練點數與連續天數。`tasks` 是每天完成的正式任務（較晚加入，舊資料可能沒有），首頁練習日曆用它與進度裡的完成日期合併；重來一週清掉的各天紀錄仍保留在這裡。它是練習資料，正式任務完成時一律記錄，不受遊戲化開關影響。`time`（D74）：`{ "<裝置 id>": { "<videoId>": 秒數 } }`，只在練習頁、畫面在前景、2 分鐘內有操作或正在播放時計時；裝置 id 存在 `ll-device:v1`。同步時每台裝置、每份教材取較大值，再把裝置加總。
- `ll-wallet:v1`：`{ "points": { "earned": [], "spent": [] }, "feed": { "earned": [], "used": [] } }`，每筆 `{ "id", "amount", "date" }`，只新增不修改。獎勵一律由紀錄推算、以唯一 ID 領取（例如 `day:sintel:w1:d3`、`feed:2026-10-27`），重複領取不會重複發；飼料最多存 7 份，存滿時那份記為 0、之後不補。`fish`（商店加入，舊帳本沒有）：`{ "owned": [{ "id": "clownfish:1", "species": "clownfish", "date" }], "inTank": ["clownfish:1"] }`；第一次使用送一隻水蝸牛（`snail:starter`），魚缸最多 12 隻；購買記在 `points.spent`（`buy:clownfish:1`），點數不退。

魚：`/data/fish/<id>.json`，並在 `data/fish/index.ts` 登記（測試檢查登記、格式、兩種語言都有魚名與介紹）。欄位：`id`、`price`（點數）。魚的外觀是程式繪製的像素畫（`lib/pixel-fish/`），沒有外部素材；魚名與介紹放在翻譯檔 `fish.<id>`。

## 評分邏輯

- 正規化：小寫、去標點、展開常見縮寫（don't → do not）。所有格與 'd 因有歧義不展開。
- 數字的各種寫法視為相同（D126，`lib/scoring/normalize.ts`）：每個數字不論怎麼寫都變成同一個記號、算一個字。600 = six hundred；6 million = 6,000,000 = six million；1.5 = one point five；1st = first、21st = twenty-first；$5 = five dollars = 5 dollars、$3.50 = three dollars fifty；90% = ninety percent；9:30 = nine thirty；7 a.m. = seven am = 7 am；2025 = twenty twenty-five = two thousand twenty-five。字幕保留原本的寫法，螢光筆只標真正寫錯的數字（多字的數字整組標示）。
- 對齊：逐字對齊，優先讓對到的字最多（依序寫對的每個字都得分），平手時才選編輯次數最少。
- 聽寫：正確率 = 對到字數 ÷ max(原句字數, 使用者輸入字數)。多寫的字會降低分數，避免亂打一長串常見字矇分；什麼都沒寫是 0。對錯字以顏色＋底線/刪除線標示。每句第一次送出即算分，不能重答（答完後與結果頁仍可重播每一句，D273）。一天的正確率依字數加權：所有句子對到的字數 ÷ 每句 max(原句字數, 輸入字數) 的總和。
- **播放速度與加權**（只有音檔教材，D73）：0.75×／1×／1.25×，不改變音調。每句對到的字數乘上權重（0.75× → 90%、1× → 100%、1.25× → 105%）再除以同樣的分母，最高 100%；數字集中在 `lib/speed.ts`。結果顯示加權分數，並標示「慢速完成」或「快速完成」與原始正確率。
- 跟讀：涵蓋率 = 對到字數 ÷ 原句字數，達到這份練習的門檻（預設 60%，D92）視為念完，標示漏念的字。多出的字不扣分，因為語音辨識常會多出雜字。

## 里程碑

- [x] **M0 專案地基**：Next.js 骨架、品質工具、測試、CI、分支保護、Vercel 部署
- [x] **M1 設計系統與多語系**：tokens、深色模式、字體、核心元件、next-intl、/styleguide
- [x] **M2 核心功能**：逐句播放 → 聽寫 → 講義＋PDF → 跟讀 → 7 天循環
- [ ] **M2.5 魚缸激勵系統**（**暫停，以功能開關關閉**：2026-10-28 使用者決定不走遊戲化方向。程式碼保留，`lib/features.ts` 的 `AQUARIUM_ENABLED = false` 關閉頁首點數與飼料、完成畫面的獲得提示、魚店與我的魚（`/shop` 回 404）、`/styleguide` 的像素魚區塊，也不再領取獎勵。日後要恢復時改成 `true`，詳見 `docs/aquarium.md`）：首頁背景是像素風魚缸，由程式用 Canvas 2D 繪製（魚種例如小丑魚、水蝸牛、大白鯊、鯨鯊）。魚的風格是「寫實配色＋大眼萌系」：花紋、配色、光影寫實；眼睛超大（約頭高 1/3）、一大一小兩個反光點、身體稍圓稍短；會隨機眨眼、看向游標或飼料、吃飽時 ^ ^、飢餓時眼皮半閉（reduced motion 時只保留靜態表情）；尾巴 2～4 格擺動加身體起伏與轉身。所有魚種都照 `docs/aquarium.md` 第 1a 節的規則畫。只用點數與飼料，不涉及真錢。設計與規則見 `docs/aquarium.md`。
  - **點數**：練習獲得，只用來在購魚商店買魚；頁首顯示目前點數。
  - **飼料**（和點數分開計算）：每天完成任務獲得 1 份。在首頁點魚缸水面撒飼料，飼料緩慢下沉，魚游過去吃；另有「餵魚」按鈕給鍵盤與螢幕閱讀器使用。首頁日曆的魚飼料圖示代表那天有餵魚。
  - **飢餓（溫和、不懲罰）**：超過 1 天沒餵，魚游得較慢、偏向缸底；餵食後立即恢復。魚不會死亡或消失。
  - **互動**：點魚會轉身、吐泡泡並顯示名字；點玻璃附近的魚會散開；游標或手指移動時魚會好奇靠近。reduced motion 時只顯示名字、不播動畫。
  - **PR 拆法**：a 點數與飼料的獲得、帳本；b 商店、我的魚、素材出處頁（影片）；b2 像素小丑魚樣板（`/styleguide`，確認風格後才做其他魚種）；b3 其他魚種與商店像素縮圖；c 像素風魚缸、餵魚、飢餓、日曆、互動。
  - 魚、魚缸、飼料都由程式繪製，不使用第三方素材；若日後使用外部素材，只能用 CC0、CC BY，授權在官方頁面確認並在 `/credits` 標示出處。
- [ ] **M3 內容庫**：先只做「Blender 開放電影」合集（只收 CC BY；Sintel、Tears of Steel、Elephants Dream、Cosmos Laundromat、Sprite Fright，一部切成多段，預估 13 支），標示出處。VOA Learning English、美國國務院 Everyday Conversations **暫停**（資料保留在 `docs/video-candidates.md`）。句子一律取自和影片同一來源的字幕（VOA 2016 年舊版逐字稿曾與 YouTube 影片對不上，2026-10-28，PR #28 關閉）。已完成：內容工具、讀取 `.srt`。全片清單、段落與難度見 `docs/video-candidates.md`。
      剩下的里程碑（roadmap a～f）的順序、PR 拆法和進度見 `docs/roadmap.md`；內容工作（M3 剩下的部分）暫停，等功能完成後再做。

- [x] **M4 帳號**（roadmap b，2026-11-03 完成）：Supabase、Google 登入、localStorage 進度同步到雲端、刪除帳號功能（`/account`）、隱私權政策（`/privacy`）。Google OAuth 目前是「測試」狀態，發布前的待辦見 `docs/roadmap.md`。
- [x] **M5 同時練習多部影片**（roadmap c，2026-11-03 完成）：每支影片各自的 7 天循環與起始日；「學習進度」頁 `/practices`（原名「我的練習」） 可以分組查看和移除練習，移除會同步到其他裝置；E2E 測試。
- [x] **M6 建立練習**（roadmap d，2026-11-03 程式完成；正式站要等 Joe 完成 roadmap 清單 5、接上真正的聲音和翻譯供應者才會開放；2026-11-08 起免費方案可試做 1 份，D72）：上傳中文或英文文字檔建立練習（中文先翻成英文）；聲音 API 可選男聲、女聲與美、英、澳、印口音；Collection（筆記本已於 2026-11-07 移除，D53）；可設公開或私人；相同文字加相同聲音只產生一次。頁面：「我的教材」`/materials`（建立在 `/materials/new`）；規則見 D19～D26。
- [ ] **M7 公開分享**（roadmap e）：瀏覽他人公開的練習、檢舉與下架。
- [x] **WritingLoop 英文寫作 7 天循環**（2026-11-21，D187～D191）：`/writing`，和聽力共用帳號、方案、額度、AI 供應者；日曆、今日任務、週報、學習分析各自分開（首頁只有聽力，寫作的在 `/writing`、`/writing/stats`，D214、D271）；規格見 `docs/writingloop/`。
- [ ] **之後**：品質打磨（E2E 測試、無障礙、效能、錯誤處理）與 Beta 試用；付費方案、金流；PWA → PWABuilder → Google Play 上架。
