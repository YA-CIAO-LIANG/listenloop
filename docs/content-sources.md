# 官方教材的來源與授權（D213）

每份官方教材的來源、授權依據與連結。規則：只用原創內容、在美國已進入公有領域的作品（1929 年以前發表）、美國聯邦政府著作（17 U.S.C. §105）。不使用托福、雅思、多益、全民英檢的官方題目與範文、教科書課文、TED 演講，以及仍受著作權保護的演講、新聞、歌詞、電影台詞。

教材檔案在 `data/official/<slug>.json`（聽力）與 `data/writing/prompts/<id>.json`（寫作），`source` 欄位記錄同樣的資訊；`tests/official-written.test.ts` 檢查經典名篇一定有來源。

## 經典名篇（公有領域與美國聯邦政府著作）

| 教材                                                             | 類別／情境                | 程度         | 口音 | 來源                                                                                                                                                   | 授權依據                                                                                                                                                       |
| ---------------------------------------------------------------- | ------------------------- | ------------ | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The Fox and the Grapes（狐狸與葡萄）                             | classics／fable           | beginner     | gb   | 改寫自：[Three Hundred Aesop's Fables (tr. George Fyler Townsend, 1867)](https://www.gutenberg.org/ebooks/21)                                          | Townsend's translation was published in 1867; public domain in the U.S. (pre-1929).                                                                            |
| The Grasshopper and the Ants（蚱蜢與螞蟻）                       | classics／fable           | beginner     | au   | 改寫自：[Three Hundred Aesop's Fables (tr. George Fyler Townsend, 1867)](https://www.gutenberg.org/ebooks/21)                                          | Townsend's translation was published in 1867; public domain in the U.S. (pre-1929).                                                                            |
| The Hare and the Tortoise（龜兔賽跑）                            | classics／fable           | beginner     | gb   | 改寫自：[Three Hundred Aesop's Fables (tr. George Fyler Townsend, 1867)](https://www.gutenberg.org/ebooks/21)                                          | Townsend's translation was published in 1867; public domain in the U.S. (pre-1929).                                                                            |
| A Mad Tea-Party（瘋狂的茶會）                                    | classics／classic-story   | intermediate | gb   | 改寫自：[Alice's Adventures in Wonderland by Lewis Carroll (1865)](https://www.gutenberg.org/ebooks/11)                                                | Published 1865; public domain in the U.S. (pre-1929).                                                                                                          |
| Holmes Reads Watson at a Glance（福爾摩斯一眼看穿華生）          | classics／classic-story   | intermediate | gb   | 改寫自：[The Adventures of Sherlock Holmes by Arthur Conan Doyle (1892; story first published 1891)](https://www.gutenberg.org/ebooks/1661)            | First published in The Strand Magazine in 1891; public domain in the U.S. (pre-1929).                                                                          |
| The Elves and the Shoemaker（小精靈與鞋匠）                      | classics／fairy-tale      | beginner     | au   | 改寫自：[Grimm's Household Tales (tr. Margaret Hunt, 1884)](https://www.gutenberg.org/ebooks/5314)                                                     | Margaret Hunt's translation was published in 1884; public domain in the U.S. (pre-1929).                                                                       |
| The Frog King（青蛙王子）                                        | classics／fairy-tale      | intermediate | in   | 改寫自：[Grimm's Household Tales (tr. Margaret Hunt, 1884)](https://www.gutenberg.org/ebooks/5314)                                                     | Margaret Hunt's translation was published in 1884; public domain in the U.S. (pre-1929).                                                                       |
| Ask Not What Your Country Can Do for You（別問國家能為你做什麼） | classics／historic-speech | advanced     | us   | 原文：[John F. Kennedy, Inaugural Address, January 20, 1961](https://www.archives.gov/milestone-documents/president-john-f-kennedys-inaugural-address) | Delivered by the President in his official capacity, a work of the U.S. federal government, 17 U.S.C. §105.                                                    |
| The Gettysburg Address（蓋茲堡演說）                             | classics／historic-speech | advanced     | us   | 原文：[Abraham Lincoln, Gettysburg Address (Bliss copy), November 19, 1863](https://www.loc.gov/exhibits/gettysburg-address/)                          | Delivered and published 1863; public domain.                                                                                                                   |
| Our Neighbor, the Moon（我們的鄰居：月球）                       | classics／public-article  | intermediate | us   | 改寫自：[NASA Science](https://science.nasa.gov/moon/facts/)                                                                                           | Work of the U.S. federal government (NASA), 17 U.S.C. §105; retold only from NASA's own text, not from third-party images or material on the page.             |
| Old Faithful（老忠實泉）                                         | classics／public-article  | intermediate | us   | 改寫自：[National Park Service, Yellowstone National Park](https://www.nps.gov/articles/old-faithful-geyser.htm)                                       | Work of the U.S. federal government (National Park Service), 17 U.S.C. §105; retold only from the NPS's own text, not from credited photos or partner content. |

## 各類別補充（原創）

| 教材                                                                   | 類別／情境                          | 程度         | 口音 | 來源            | 授權依據 |
| ---------------------------------------------------------------------- | ----------------------------------- | ------------ | ---- | --------------- | -------- |
| The Story in a Bowl of Beef Noodle Soup（一碗牛肉麵裡的故事）          | food／food-culture                  | advanced     | in   | ListenLoop 原創 | 原創     |
| Planning a Blue Mountains Hike（規劃藍山健行）                         | leisure／outdoor-activity           | intermediate | au   | ListenLoop 原創 | 原創     |
| Calling the Counseling Center（打電話到諮商中心）                      | health／counseling-booking          | advanced     | us   | ListenLoop 原創 | 原創     |
| Thirty Seconds at the Career Fair（徵才博覽會的三十秒）                | career／career-fair                 | intermediate | us   | ListenLoop 原創 | 原創     |
| One Minute to Introduce Myself（一分鐘自我推銷）                       | business／elevator-pitch            | intermediate | au   | ListenLoop 原創 | 原創     |
| My First Day in Sydney（在雪梨上班的第一天）                           | career／first-day                   | beginner     | au   | ListenLoop 原創 | 原創     |
| My First Pottery Class（第一堂陶藝課）                                 | leisure／hobby-class                | beginner     | in   | ListenLoop 原創 | 原創     |
| A Gift for a Diwali Dinner（排燈節晚餐該送什麼？）                     | culture／gift-giving                | intermediate | in   | ListenLoop 原創 | 原創     |
| Lunar New Year for My Flatmates（向室友介紹農曆新年）                  | culture／lunar-new-year             | beginner     | gb   | ListenLoop 原創 | 原創     |
| Office Hours After a Low Grade（拿到低分後去找教授）                   | campus／office-hours                | advanced     | in   | ListenLoop 原創 | 原創     |
| A Proposal on Translation Tools（翻譯工具研究計畫）                    | academic-writing／research-proposal | advanced     | gb   | ListenLoop 原創 | 原創     |
| A Sore Throat Before Exams（考試前的喉嚨痛）                           | health／symptoms                    | beginner     | gb   | ListenLoop 原創 | 原創     |
| Tomato and Egg in Ten Minutes（十分鐘番茄炒蛋）                        | food／recipe                        | beginner     | us   | ListenLoop 原創 | 原創     |
| Using AI for Essays: Help or Shortcut?（用 AI 寫報告：幫手還是捷徑？） | tech／ai-tools                      | advanced     | gb   | ListenLoop 原創 | 原創     |
| Buying Cold Medicine in Australia（在澳洲藥局買感冒藥）                | daily-life／pharmacy                | intermediate | au   | ListenLoop 原創 | 原創     |
| Saying No to a Birthday Night Out（婉拒同事的生日聚會）                | relationships／declining-invitation | intermediate | gb   | ListenLoop 原創 | 原創     |
| Filing Taxes for the First Time（第一次在美國報稅）                    | money-admin／tax-filing             | advanced     | us   | ListenLoop 原創 | 原創     |
| Making a Budget with My Flatmate（和室友一起做預算）                   | money-admin／budgeting              | beginner     | au   | ListenLoop 原創 | 原創     |
| My Account Got Hacked（帳號被盜了怎麼辦）                              | tech／account-security              | intermediate | in   | ListenLoop 原創 | 原創     |
| A Polite Complaint at the Hotel（在飯店客氣地抱怨）                    | travel／hotel                       | advanced     | au   | ListenLoop 原創 | 原創     |
| My First Presentation in English（我的第一次英文簡報）                 | talks-stories／personal-growth      | intermediate | us   | ListenLoop 原創 | 原創     |
| Why Sleep Helps You Remember（為什麼睡覺能幫你記憶）                   | science／psychology                 | advanced     | in   | ListenLoop 原創 | 原創     |
| Getting a SIM Card in the UK（在英國辦手機門號）                       | study-abroad／phone-plan            | beginner     | gb   | ListenLoop 原創 | 原創     |
| A Video Call with Dad（和爸爸視訊）                                    | relationships／family-video-call    | beginner     | in   | ListenLoop 原創 | 原創     |
| Weekend Plans: A Hike and Dumplings（週末計畫：健行和包水餃）          | casual-american／weekend-plans      | beginner     | us   | ListenLoop 原創 | 原創     |

## 考試系列（原創模擬，只模仿題型）

| 教材                                                  | 類別／情境                   | 程度         | 口音 | 來源            | 授權依據 |
| ----------------------------------------------------- | ---------------------------- | ------------ | ---- | --------------- | -------- |
| A Birthday Gift for Mom（送媽媽的生日禮物）           | gept／gept-conversation      | beginner     | us   | ListenLoop 原創 | 原創     |
| A Library That Lends Tools（借工具的圖書館）          | gept／gept-short-talk        | advanced     | gb   | ListenLoop 原創 | 原創     |
| Booking a Pottery Course（報名陶藝課）                | ielts／ielts-part1           | intermediate | gb   | ListenLoop 原創 | 原創     |
| Changing a Lab Section（更換實驗課時段）              | toefl／toefl-campus          | intermediate | us   | ListenLoop 原創 | 原創     |
| How Cave Pearls Form（洞穴珍珠是怎麼形成的）          | toefl／toefl-lecture-geology | advanced     | us   | ListenLoop 原創 | 原創     |
| Lift Repairs This Weekend（本週末電梯維修）           | toeic／toeic-announcement    | beginner     | au   | ListenLoop 原創 | 原創     |
| Medicine or Veterinary Science?（醫學系還是獸醫系？） | gsat／gsat-dialogue          | advanced     | us   | ListenLoop 原創 | 原創     |
| A Packaging Delay Before Launch（上市前包裝延誤）     | toeic／toeic-conversation    | advanced     | in   | ListenLoop 原創 | 原創     |
| Signing Up for the Relay（報名大隊接力）              | gsat／gsat-dialogue          | beginner     | us   | ListenLoop 原創 | 原創     |
| The Used Book Exchange（二手書交換活動）              | gsat／gsat-short-talk        | intermediate | us   | ListenLoop 原創 | 原創     |
| When Shipwrecks Become Reefs（當沉船變成珊瑚礁）      | ielts／ielts-part4           | advanced     | au   | ListenLoop 原創 | 原創     |

## 國高中程度（原創，依課綱常見主題）

| 教材                                                    | 類別／情境              | 程度         | 口音 | 來源            | 授權依據 |
| ------------------------------------------------------- | ----------------------- | ------------ | ---- | --------------- | -------- |
| What I Found on the Beach（我在海灘上發現的東西）       | school／senior-passage  | intermediate | au   | ListenLoop 原創 | 原創     |
| What I Learned on Career Day（職涯探索日的收穫）        | school／senior-passage  | advanced     | us   | ListenLoop 原創 | 原創     |
| Choosing a University Department（選擇大學科系）        | school／senior-dialogue | intermediate | us   | ListenLoop 原創 | 原創     |
| Our Exchange Student from Germany（來自德國的交換學生） | school／senior-passage  | advanced     | gb   | ListenLoop 原創 | 原創     |
| Getting Ready for the Field Trip（校外教學行前準備）    | school／junior-dialogue | beginner     | au   | ListenLoop 原創 | 原創     |
| A Letter to My Pen Pal（寫給筆友的信）                  | school／junior-passage  | beginner     | gb   | ListenLoop 原創 | 原創     |
| Recycling Duty at School（資源回收值日）                | school／junior-dialogue | beginner     | us   | ListenLoop 原創 | 原創     |
| Choosing a School Club（選社團）                        | school／junior-dialogue | beginner     | us   | ListenLoop 原創 | 原創     |
| Too Much Time on My Phone（滑手機的時間太多了）         | school／senior-dialogue | intermediate | us   | ListenLoop 原創 | 原創     |
| A Typhoon Day Off（颱風假）                             | school／junior-passage  | beginner     | us   | ListenLoop 原創 | 原創     |

## 2026-12-21 補充（D243，代理人 E）

考試系列全部原創，只模仿題型；類別補充除了新聞一份改寫自美國疾管署，其他都是原創。

| 教材                                                              | 類別／情境                             | 程度         | 口音 | 來源                                                                                                                  | 授權依據                                                                                                                                   |
| ----------------------------------------------------------------- | -------------------------------------- | ------------ | ---- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| A Gap Year Before University?（上大學前先休學一年？）             | hs-listening／hs-discourse-dialogue    | advanced     | au   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| Everyday Questions and Answers（日常問答）                        | cap／cap-response                      | beginner     | us   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| Cycling Around Sun Moon Lake（環日月潭騎單車）                    | hs-listening／hs-discourse-dialogue    | intermediate | gb   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| A Tour of the Riverside Community Garden（河畔社區花園導覽）      | ielts／ielts-part2                     | intermediate | gb   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| Your Dental Appointment Has Moved（你的牙醫預約改時間了）         | toeic／toeic-voicemail                 | beginner     | au   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| How Tardigrades Survive Almost Anything（水熊蟲為什麼幾乎殺不死） | toefl／toefl-lecture-biology           | advanced     | us   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| What Would You Say Next?（下一句該怎麼回？）                      | hs-listening／hs-response              | beginner     | us   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| Lost and Found Week（失物招領週）                                 | cap／cap-discourse-talk                | intermediate | us   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| Quick Answers at the Office（辦公室裡的快速應答）                 | toeic／toeic-responses                 | intermediate | in   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| Returning a Jacket（退換一件外套）                                | gept／gept-conversation                | intermediate | us   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| Why Cramming Doesn't Work（為什麼臨時抱佛腳沒有用）               | toefl／toefl-lecture-psychology        | intermediate | us   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| Does Tourism Help Small Towns?（觀光對小鎮是好事嗎？）            | ielts／ielts-part3                     | advanced     | au   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| Why Taiwan Shakes So Often（台灣為什麼這麼常地震）                | hs-listening／hs-discourse-talk        | advanced     | us   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| An Announcement at the Zoo（動物園的廣播）                        | gept／gept-short-talk                  | beginner     | us   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| After a Bad Exam Result（考試考砸之後）                           | relationships／comforting-friend       | intermediate | au   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| Booking a Study Room（預約討論室）                                | campus／library                        | beginner     | in   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| Feedback on My Literature Review（文獻回顧的回饋）                | academic-writing／peer-review-feedback | advanced     | gb   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| How Much Sleep Do Teens Need?（青少年需要睡多久？）               | news／news-health                      | advanced     | us   | 改寫自：[Centers for Disease Control and Prevention (CDC)〈About Sleep〉](https://www.cdc.gov/sleep/about/index.html) | Work of the U.S. federal government (CDC), 17 U.S.C. §105; retold only from the CDC's own text on the page, not from third-party material. |
| Lost in Kyoto Without a Phone（手機沒電，在京都迷路）             | talks-stories／travel-story            | advanced     | gb   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| Negotiating a Bulk Order of Tea（大量訂購茶葉的議價）             | business／negotiation                  | advanced     | in   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| What Does "Lowkey" Mean?（Lowkey 是什麼意思？）                   | casual-american／slang                 | intermediate | us   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| Which Platform for Oxford?（去牛津在幾號月台？）                  | travel／train-station                  | beginner     | gb   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| Why Mars Is Red（火星為什麼是紅色的）                             | science／space                         | intermediate | in   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |
| Can I Work on a Student Visa?（拿學生簽證可以打工嗎？）           | study-abroad／international-office     | intermediate | us   | ListenLoop 原創                                                                                                       | 原創                                                                                                                                       |

## 2026-12-25 補充：考試類聽力各加 2 份（D285，代理人 E2）

全部原創，只模仿托福、雅思、多益、全民英檢的題型，沒有使用任何官方題目。燈塔透鏡那份的史實（1822 年菲涅耳提出環狀稜鏡透鏡、之後數十年各國燈塔改用）是一般歷史常識，內容為自行撰寫。

| 教材                                                                   | 類別／情境                   | 程度         | 口音 | 來源            | 授權 |
| ---------------------------------------------------------------------- | ---------------------------- | ------------ | ---- | --------------- | ---- |
| Withdrawing from a Course After the Deadline（過了退選期限還能停修嗎） | toefl／toefl-campus          | intermediate | in   | ListenLoop 原創 | 原創 |
| The Lens That Made Lighthouses Brighter（讓燈塔變亮的透鏡）            | toefl／toefl-lecture-history | advanced     | gb   | ListenLoop 原創 | 原創 |
| Getting a Library Card（申請借書證）                                   | ielts／ielts-part1           | intermediate | au   | ListenLoop 原創 | 原創 |
| Why Cities Are Warmer at Night（為什麼城市的夜晚比較熱）               | ielts／ielts-part4           | advanced     | us   | ListenLoop 原創 | 原創 |
| Fire Drill This Thursday（本週四消防演習）                             | toeic／toeic-announcement    | intermediate | us   | ListenLoop 原創 | 原創 |
| Booking a Room for the Training（幫培訓課程訂會議室）                  | toeic／toeic-conversation    | beginner     | gb   | ListenLoop 原創 | 原創 |
| Work Hours or Exam Time?（打工時數還是考試時間？）                     | gept／gept-conversation      | advanced     | au   | ListenLoop 原創 | 原創 |
| Sports Day Announcement（運動會宣布事項）                              | gept／gept-short-talk        | beginner     | in   | ListenLoop 原創 | 原創 |

## 2026-12-23 補充：審過後發布的 D99 批次草稿（D244、D251）

這 8 份只存在資料庫（沒有 `data/official/` 檔案），英文由 D99 批次用語言模型撰寫，內容是原創情境，沒有引用外部文章；2026-12-23 由代理人 E 審過後發布，代理人 H 再逐句校對（D251）。要修改時在後台 `/admin/official` 改。

| 教材                                                                | 類別／情境                   | 程度         | 口音 | 來源                        | 授權依據 |
| ------------------------------------------------------------------- | ---------------------------- | ------------ | ---- | --------------------------- | -------- |
| After a Fake Login Email（收到假登入信後的處理）                    | tech／account-security       | intermediate | au   | ListenLoop 原創（D99 批次） | 原創     |
| Summer Internship Interview（暑期實習面試）                         | career／internship-interview | intermediate | us   | ListenLoop 原創（D99 批次） | 原創     |
| Weekend Train Trip（週末火車旅行）                                  | leisure／trip-planning       | intermediate | gb   | ListenLoop 原創（D99 批次） | 原創     |
| Ordering with a Peanut Allergy（點餐時說明花生過敏）                | food／dietary-needs          | intermediate | gb   | ListenLoop 原創（D99 批次） | 原創     |
| Small Surprises in My First Month（第一個月的小驚喜）               | culture／culture-shock       | intermediate | in   | ListenLoop 原創（D99 批次） | 原創     |
| Questions About the Lease（詢問租約細節）                           | money-admin／lease-terms     | intermediate | au   | ListenLoop 原創（D99 批次） | 原創     |
| First-Year Advice from a Mentor（職場第一年導師的建議）             | career／career-advice        | advanced     | in   | ListenLoop 原創（D99 批次） | 原創     |
| How to Make Taiwanese Scallion Pancakes at Home（在家做台式蔥油餅） | food／recipe                 | beginner     | au   | ListenLoop 原創（D99 批次） | 原創     |

## 寫作題目

2026-11-25 新增的 22 份寫作題目（多益 3、國中程度 3、托福 1、雅思 Task 1 與 Task 2 各 1、全民英檢 1、學測 2、日記 5、生活寫作 5）全部是 ListenLoop 原創，只模仿考試的題型格式；範文與翻譯也是原創。

### 2026-12-17 第一批（D248，13 份，全部 ListenLoop 原創）

| 題目 id                           | 題型／考試                | 程度         | 來源            | 授權依據 |
| --------------------------------- | ------------------------- | ------------ | --------------- | -------- |
| toeic-email-hotel-group-booking   | 多益寫作：回覆 email      | intermediate | ListenLoop 原創 | 原創     |
| toeic-email-late-delivery         | 多益寫作：回覆 email      | advanced     | ListenLoop 原創 | 原創     |
| toeic-opinion-meet-in-person      | 多益寫作：意見論述        | advanced     | ListenLoop 原創 | 原創     |
| toeic-opinion-flexible-hours      | 多益寫作：意見論述        | advanced     | ListenLoop 原創 | 原創     |
| gsat-chart-sleep-on-school-nights | 學測風格：圖表寫作        | advanced     | ListenLoop 原創 | 原創     |
| gsat-chart-allowance-spending     | 學測風格：圖表寫作        | intermediate | ListenLoop 原創 | 原創     |
| gsat-picture-puppy-in-the-rain    | 學測風格：看圖寫作        | intermediate | ListenLoop 原創 | 原創     |
| gsat-essay-teaching-grandma-tech  | 學測風格：主題作文        | advanced     | ListenLoop 原創 | 原創     |
| toefl-quiet-or-social-library     | 托福 Academic Discussion  | intermediate | ListenLoop 原創 | 原創     |
| toefl-required-internships        | 托福 Academic Discussion  | intermediate | ListenLoop 原創 | 原創     |
| toefl-car-free-city-centers       | 托福 Academic Discussion  | advanced     | ListenLoop 原創 | 原創     |
| ielts-task1-cafe-drinks-by-time   | 雅思 Task 1：表格         | intermediate | ListenLoop 原創 | 原創     |
| ielts-task1-campus-then-and-now   | 雅思 Task 1：地圖（表格） | intermediate | ListenLoop 原創 | 原創     |

圖表與表格的數字都是虛構資料，題目中已標示；沒有使用任何官方題目、考古題、教科書課文或他人範文。

### 2026-12-21 第二批（D249，13 份，全部 ListenLoop 原創）

| 題目 id                            | 題型／考試                      | 程度         | 來源            | 授權依據 |
| ---------------------------------- | ------------------------------- | ------------ | --------------- | -------- |
| ielts-task2-paying-kids-for-chores | 雅思 Task 2：Discuss both views | intermediate | ListenLoop 原創 | 原創     |
| ielts-task2-free-university        | 雅思 Task 2：優缺點             | intermediate | ListenLoop 原創 | 原創     |
| gept-pic-birthday-surprise         | 全民英檢初級風格：看圖寫作      | beginner     | ListenLoop 原創 | 原創     |
| gept-essay-how-i-relax             | 全民英檢中級風格：短文          | intermediate | ListenLoop 原創 | 原創     |
| gept-hi-essay-online-reviews       | 全民英檢中高級風格：短文        | advanced     | ListenLoop 原創 | 原創     |
| cap-my-best-friend                 | 國中程度引導式短文              | beginner     | ListenLoop 原創 | 原創     |
| cap-favorite-place-at-school       | 國中程度引導式短文              | beginner     | ListenLoop 原創 | 原創     |
| cap-a-gift-i-will-never-forget     | 國中程度引導式短文              | beginner     | ListenLoop 原創 | 原創     |
| diary-homesick-night-abroad        | 日記（留學）                    | advanced     | ListenLoop 原創 | 原創     |
| diary-lost-in-a-new-city           | 日記                            | intermediate | ListenLoop 原創 | 原創     |
| daily-neighborhood-garden          | 日常短文                        | advanced     | ListenLoop 原創 | 原創     |
| email-formal-enrollment-letter     | 正式 email（留學）              | intermediate | ListenLoop 原創 | 原創     |
| campus-professor-group-member      | 問教授問題（留學）              | intermediate | ListenLoop 原創 | 原創     |

國中程度的題目不宣稱是會考題（會考英語沒有寫作，D213）；沒有使用任何官方題目、考古題、教科書課文或他人範文。

## 影片教材（YouTube 嵌入播放，D245～D247）

只用 YouTube 官方上傳嵌入播放，不下載影片或音檔。句子與時間點取自官方字幕檔，YouTube 片長和字幕對得上才上架。

| 教材                                                                       | 片段                                            | 來源（YouTube）                                                               | 授權依據                                                                                | 字幕來源                                                                                                                         | 狀態                                        |
| -------------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Sintel（`sintel`）                                                         | 1:47–3:52                                       | [eRsGyueVLvQ](https://www.youtube.com/watch?v=eRsGyueVLvQ)（Blender）         | CC BY 3.0，[durian.blender.org/sharing](https://durian.blender.org/sharing/)            | 官方 [sintel_en.srt](https://durian.blender.org/wp-content/content/subtitles/sintel_en.srt)                                      | 已上架                                      |
| Tears of Steel · Part 1～3、完整對白版（`tears-of-steel-1`～`3`、`-full`） | 0:23–2:18、3:11–5:28、5:39–9:27；完整 0:23–9:27 | [R6MlUcmOul8](https://www.youtube.com/watch?v=R6MlUcmOul8)（Blender）         | CC BY 3.0，[mango.blender.org/sharing](https://mango.blender.org/sharing/)              | 官方 [TOS-en.srt](https://download.blender.org/demo/movies/ToS/subtitles/TOS-en.srt)                                             | 已上架（D246）                              |
| Elephants Dream（1）（2）（3）（資料庫官方教材）                           | 0:15–3:14、4:26–6:20、6:40–9:00                 | [TLkA0RELQ1g](https://www.youtube.com/watch?v=TLkA0RELQ1g)（Blender）         | CC BY 2.5，[orange.blender.org](https://orange.blender.org/)                            | [Wikimedia Commons 字幕](https://commons.wikimedia.org/wiki/TimedText:Elephants_Dream.ogv.en.srt)（CC BY-SA 4.0）                | 已發布（D246）                              |
| Sprite Fright（2）（資料庫官方草稿）                                       | 2:36–4:09                                       | [\_cMxraX_5RE](https://www.youtube.com/watch?v=_cMxraX_5RE)（Blender Studio） | CC BY，[studio.blender.org](https://studio.blender.org/films/sprite-fright/pages/about) | [Wikimedia Commons 字幕](https://commons.wikimedia.org/wiki/TimedText:Sprite_Fright_-_Blender_Open_Movie-full_movie.webm.en.srt) | 草稿：粗話與性暗示俚語，等 Joe 決定（D246） |

### NASA 科學（D247）

| 教材                                                                                                                           | 程度         | 片段             | 來源（YouTube）                                                            | 授權依據                                                                                                                                     | 字幕來源                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------ | ---------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NASA Spacecraft Uncover Mystery Behind Auroral Beads（NASA 太空船解開極光珠串之謎，`nasa-auroral-beads`）                      | advanced     | 0:00–2:18，19 句 | [fwE02OBWoKQ](https://www.youtube.com/watch?v=fwE02OBWoKQ)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/nasa-spacecraft-uncover-mystery-behind-auroral-beads/)         | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a013600/a013687/13687_AuroralBeads-en_US.srt)                          |
| A Box of Treasure from Asteroid Ryugu（來自小行星「龍宮」的寶盒，`nasa-box-of-treasure-from-ryugu`）                           | intermediate | 0:01–1:56，14 句 | [P6eNCo72FUQ](https://www.youtube.com/watch?v=P6eNCo72FUQ)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/a-box-of-treasure-from-asteroid-ryugu/)                        | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014000/a014089/14089_Ryugu_Sample_V2_Captions-en_US.srt)              |
| How to Make a Box Pinhole Projector（動手做紙箱針孔投影器，`nasa-box-pinhole-projector`）                                      | beginner     | 0:01–1:59，18 句 | [PI1ttQxXt5s](https://www.youtube.com/watch?v=PI1ttQxXt5s)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/how-to-make-a-box-pinhole-projector/)                          | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/a014391/14391DIYPinholeProjectorCaptionsCaptions-en_US.srt)    |
| Chasing an Asteroid's Shadow（追逐小行星的影子，`nasa-chasing-an-asteroids-shadow`）                                           | advanced     | 0:02–2:09，16 句 | [rmTotw5zpnQ](https://www.youtube.com/watch?v=rmTotw5zpnQ)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/chasing-an-asteroids-shadow-3/)                                | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014000/a014054/14054_caption-en_US.srt)                               |
| Exploring Planet Uranus（探索天王星，`nasa-exploring-uranus`）                                                                 | intermediate | 0:01–2:06，18 句 | [6dcfxVydbQY](https://www.youtube.com/watch?v=6dcfxVydbQY)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/exploring-planet-uranus/)                                      | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014500/a014580/14580_ExploringPlanetUranus_4K16x9_CAPTIONS-en_US.srt) |
| NASA's Field Guide to Black Holes（NASA 黑洞觀察指南，`nasa-field-guide-to-black-holes`）                                      | intermediate | 0:00–1:09，12 句 | [9G5hE_tJIpA](https://www.youtube.com/watch?v=9G5hE_tJIpA)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/nasas-field-guide-to-black-holes-3/)                           | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a013800/a013834/field_guide_Ep1_prores-mov-en_US.srt)                  |
| NASA's Guide to Visiting a Gamma-Ray Burst（NASA 伽瑪射線暴旅遊指南，`nasa-guide-to-a-gamma-ray-burst`）                       | advanced     | 0:24–2:15，20 句 | [rktZWV1h24E](https://www.youtube.com/watch?v=rktZWV1h24E)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/nasas-guide-to-visiting-a-gamma-ray-burst/)                    | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/a014355/14355_Traveler_GRB_Captions_SRT-en_US.srt)             |
| OSIRIS-REx Sheds Light on Hazardous Asteroid Bennu（OSIRIS-REx 揭開危險小行星貝努的軌道之謎，`nasa-hazardous-asteroid-bennu`） | advanced     | 0:00–2:16，19 句 | [Cb9IL8AqrGA](https://www.youtube.com/watch?v=Cb9IL8AqrGA)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/osiris-rex-sheds-light-on-hazardous-asteroid-bennu/)           | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a013800/a013896/13896_Bennu_Impact_Hazard_Captions-en_US.srt)          |
| Introducing the Heliophysics Big Year（太陽物理大年：認識我們「平凡又不凡」的恆星，`nasa-heliophysics-big-year`）              | intermediate | 0:00–2:32，18 句 | [G3BFbB5FyBc](https://www.youtube.com/watch?v=G3BFbB5FyBc)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/introducing-the-heliophysics-big-year/)                        | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/a014392/14392HBYPromoCaptions-en_US.srt)                       |
| How NASA Unlocks the Moon's Mysteries（NASA 怎麼解開月球的祕密，`nasa-lro-moon-mysteries`）                                    | advanced     | 0:01–2:13，15 句 | [vUQAc0RYjzc](https://www.youtube.com/watch?v=vUQAc0RYjzc)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/how-nasa-unlocks-the-moons-mysteries/)                         | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/a014383/LRODiscoveries_CAPTIONS-en_US.srt)                     |
| Roadmap to the Moon: LRO to Artemis（前往月球的路線圖：從月球偵察軌道器到阿提米絲，`nasa-lro-roadmap-to-the-moon`）            | advanced     | 0:03–2:48，16 句 | [eigL8om7ulM](https://www.youtube.com/watch?v=eigL8om7ulM)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/roadmap-to-the-moon-lro-to-artemis/)                           | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014500/a014595/14595_RoadmaptoTheMoon_Captions-en_US.srt)             |
| Lucy Goes to Space: Driving a Spacecraft（Lucy 上太空：怎麼駕駛太空船，`nasa-lucy-driving-a-spacecraft`）                      | advanced     | 0:19–2:28，18 句 | [21Xh24lnWds](https://www.youtube.com/watch?v=21Xh24lnWds)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/driving-a-spacecraft-lucy-goes-to-space/)                      | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a013900/a013949/13949_Caption-en_US.srt)                               |
| Lucy Goes to Space: Lagrange Points（Lucy 上太空：拉格朗日點，`nasa-lucy-lagrange-points`）                                    | advanced     | 0:19–2:15，15 句 | [gsY_RWphrXM](https://www.youtube.com/watch?v=gsY_RWphrXM)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/lagrange-points-lucy-goes-to-space/)                           | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a013900/a013936/13936_caption-en_US.srt)                               |
| Lucy Goes to Space: Planning for a Spacecraft Launch（Lucy 上太空：規劃太空船發射，`nasa-lucy-planning-a-launch`）             | intermediate | 0:19–2:33，21 句 | [mwr4d3QZJhM](https://www.youtube.com/watch?v=mwr4d3QZJhM)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/planning-for-a-spacecraft-launch-lucy-goes-to-space/)          | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a013900/a013940/13940_caption_spacecraft-en_US.srt)                    |
| Lucy Goes to Space: Exploring the Solar System（Lucy 上太空：探索太陽系，`nasa-lucy-trojan-asteroids`）                        | intermediate | 0:19–2:38，30 句 | [ul5K74CladU](https://www.youtube.com/watch?v=ul5K74CladU)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/exploring-the-solar-system-lucy-goes-to-space/)                | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a013900/a013930/episode1_caption-en_US.srt)                            |
| The Moon and the 2024 Total Solar Eclipse（月亮與 2024 年日全食，`nasa-moon-and-total-solar-eclipse`）                         | intermediate | 0:00–2:35，23 句 | [zXaA5Pg0MrM](https://www.youtube.com/watch?v=zXaA5Pg0MrM)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/the-moon-and-the-2024-total-solar-eclipse/)                    | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014500/a014527/14527_Moonand2024TSE_CAPTIONS-en_US.srt)               |
| Mysteries of Venus（金星之謎，`nasa-mysteries-of-venus`）                                                                      | advanced     | 0:01–2:02，19 句 | [MAwtM_aq-1U](https://www.youtube.com/watch?v=MAwtM_aq-1U)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/ten-mysteries-of-venus/)                                       | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a013900/a013972/13972_venusmysteries_caption-en_US.srt)                |
| Different Ways to Safely View a Solar Eclipse（安全觀賞日食的幾種方法，`nasa-safely-view-a-solar-eclipse`）                    | intermediate | 0:06–2:51，26 句 | [S3wKzsbCw8M](https://www.youtube.com/watch?v=S3wKzsbCw8M)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/different-ways-to-safely-view-a-solar-eclipse/)                | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014500/a014532/DifferentWays-en_US.srt)                               |
| How NASA Will Study the Asteroid Bennu Samples（NASA 要怎麼研究小行星貝努的樣本，`nasa-studying-bennu-samples`）               | advanced     | 0:47–2:46，16 句 | [WuL6_KO8OU4](https://www.youtube.com/watch?v=WuL6_KO8OU4)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/how-nasa-will-study-the-asteroid-bennu-samples/)               | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014400/a014412/OsirisRexScienceGoals_Captions-en_US.srt)              |
| Volunteers Help Discover 5,000 Comets（志工幫忙發現 5,000 顆彗星，`nasa-sungrazer-5000-comets`）                               | intermediate | 0:00–2:32，24 句 | [K8yUa8_EAUc](https://www.youtube.com/watch?v=K8yUa8_EAUc)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/volunteers-help-esa-and-nasa-mission-to-discover-5000-comets/) | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014500/a014552/Sungrazer5000-en_US.srt)                               |
| To Bennu and Back: Journey's End（往返貝努：旅程的終點，`nasa-to-bennu-and-back`）                                             | advanced     | 0:00–2:32，19 句 | [O8R2hsoIgTc](https://www.youtube.com/watch?v=O8R2hsoIgTc)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/to-bennu-and-back-journeys-end-2/)                             | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014400/a014406/BennuJourneysEnd_Captions-en_US.srt)                   |
| Why Did NASA Choose Asteroid Bennu?（NASA 為什麼選小行星貝努？，`nasa-why-asteroid-bennu`）                                    | intermediate | 0:01–2:08，19 句 | [Q3qiPXP57SE](https://www.youtube.com/watch?v=Q3qiPXP57SE)（NASA Goddard） | 美國聯邦政府著作（17 U.S.C. §105），[SVS 官方頁](https://science.nasa.gov/svs/why-did-nasa-choose-asteroid-bennu/)                           | [NASA 官方字幕 .srt](https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/a014398/WhyChooseBennuCaptions-en_US.srt)                      |

## 台灣考試試題（學測、分科測驗、國中會考）的查證

- 著作權法第 9 條第 1 項第 5 款：「依法令舉行之各類考試試題及其備用試題」不得為著作權之標的。學測、分科測驗（大學入學考試中心依大學法及大學多元入學方案辦理）、國中教育會考（依國民教育法及高級中等教育法相關規定辦理）屬於依法令舉行的考試，試題本身原則上不受著作權保護。
- **但**試題中引用的文章、圖片、對話如果取自他人的著作（例如報章雜誌、書籍、網站文章），那些被引用的著作**仍然受原著作權人保護**，不因被放進試題而變成公有領域。英文科的閱讀測驗與聽力題常改寫或引用外部文章，個別題目的出處通常沒有標示，無法逐題確認。
- 錄音（聽力測驗的音檔）是另外的錄音著作，是否屬於「試題」的一部分有爭議。
- **結論**：依規則「不確定的一律不用」，這次**沒有使用任何真實的學測、分科測驗或會考試題**；學測風格的 3 份聽力與 2 份寫作都是原創，只模仿題型與難度。日後若要收錄真實試題，只考慮大考中心公布、確定沒有引用外部文章的題目（例如自行撰寫的短對話），並逐題記錄在這份文件。

## 2026-12-25 補充（D286，考試聽力補到每種 8 份）

全部原創，只模仿各考試的題型（托福藝術史講課、雅思 Part 2 獨白、多益 Part 4 語音留言、全民英檢短講、高中英聽對答、會考基本問答與言談理解），沒有使用任何官方題目、教科書課文或其他受著作權保護的內容。英文、中文、講解都由 Claude Code 直接撰寫。高中英聽與國中會考 7 份等資料庫套用 `20261205000000_exam_tracks.sql` 後才發布。

| 教材                                                        | 考試／題型                       | 程度         | 口音 | 長度   | 來源            | 授權依據 |
| ----------------------------------------------------------- | -------------------------------- | ------------ | ---- | ------ | --------------- | -------- |
| Buying School Supplies（買文具）                            | cap／cap-discourse-dialogue      | beginner     | gb   | 88 字  | ListenLoop 原創 | 原創     |
| A Message About the Class Trip（導師的校外教學通知）        | cap／cap-discourse-talk          | intermediate | gb   | 126 字 | ListenLoop 原創 | 原創     |
| I Forgot My Gym Clothes（我忘了帶體育服）                   | cap／cap-discourse-dialogue      | beginner     | us   | 77 字  | ListenLoop 原創 | 原創     |
| Quick Questions After School（放學後的問與答）              | cap／cap-response                | intermediate | gb   | 99 字  | ListenLoop 原創 | 原創     |
| A Rainy Day Announcement（下雨天的廣播）                    | cap／cap-discourse-talk          | beginner     | in   | 82 字  | ListenLoop 原創 | 原創     |
| My Science Project Partner Is Sick（我的專題組員生病了）    | cap／cap-discourse-dialogue      | intermediate | au   | 132 字 | ListenLoop 原創 | 原創     |
| Changes to Our Conference Catering（研討會餐點變更）        | toeic／toeic-voicemail           | advanced     | gb   | 168 字 | ListenLoop 原創 | 原創     |
| Cutting Food Waste at Home（在家減少食物浪費）              | gept／gept-short-talk            | advanced     | in   | 173 字 | ListenLoop 原創 | 原創     |
| From Egg Tempera to Oil Paint（從蛋彩到油畫）               | toefl／toefl-lecture-art-history | advanced     | us   | 222 字 | ListenLoop 原創 | 原創     |
| Volunteer Briefing at the Food Festival（美食節志工說明會） | ielts／ielts-part2               | intermediate | au   | 204 字 | ListenLoop 原創 | 原創     |
| Quick Replies at School（學校裡的快速回應）                 | hs-listening／hs-response        | intermediate | gb   | 110 字 | ListenLoop 原創 | 原創     |
