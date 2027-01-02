# 英语星空开发说明

网站覆盖人教版小学三上至六下、初中七上至九上。小学和初中共享账号，分别保存学习记录和主题选择。公开仓库的页面示例和资源授权见 [项目首页](README.md) 和 [内容许可](CONTENT_LICENSE.md)。

## 本地运行

在仓库根目录用 Node.js 22.12 或更新版本执行 `npm ci`。用 `npm test` 运行测试，`npm run build` 检查类型并生成 `dist/`，`npm run dev` 启动前端开发服务，默认端口为 5191。缺少私有资源时，部分教材数据测试会跳过。

## 账号与同步

前端通过同源的 `/api/student` 访问学生服务。单独运行 Vite 不会启动 Cloudflare Worker。要测试账号和同步，请使用自己的数据库和测试账号。

1. 查看 `worker/index.js` 与 `worker/schema.sql`。在自己的 Cloudflare 账号下创建 D1 数据库，将 `wrangler.jsonc` 中的 DB 绑定改为对应的数据库名称和 ID。
2. 用 `npx wrangler d1 execute DB --local --file=worker/schema.sql` 初始化本地数据库，再运行 `npm run build` 和 `npx wrangler dev`，从 Wrangler 输出的地址打开网站。
3. 若需发布到自己的账号，先确认目标数据库，再用 `npx wrangler d1 execute DB --remote --file=worker/schema.sql` 初始化新库，最后运行 `npx wrangler deploy`。小学教材和视频需自行准备有权使用的资源并按配置文件中的服务绑定接入。

## 代码和数据

| 功能 | 入口 |
|---|---|
| 小学单词、课本点读、同步练、专项练、综合小测 | `src/primary/` |
| 初中单词听写、短句听写、中译英 | `src/pages/Practice.tsx`、`src/styles/practice.css` |
| 初中词库、插画和单词音频 | `public/atlas/`，七上使用根目录，其余分册使用 7b、8a、8b、9 子目录 |
| 初中课文点读 | `public/data/*-lessons.json` 和 `public/lessons/` |
| 初中考点与试题关联 | `public/data/*-points.json` 和 `public/data/*-exams.json` |
| 真题阅读馆 | `public/data/reading.json` |

## 内容制作环境

以下步骤供维护教材内容时参考。运行网站无需重新生成素材。公开仓库的 `pipeline/` 对应原制作环境的 `../app/scripts/`，仓库根目录对应原来的 `web/`。下文沿用制作环境路径，以七上为例。脚本依赖的原始教材、录音、插画源文件、模型和部分中间数据需自行准备并按脚本要求放置。

## 换插画和封面
1. 按 `../插画/插画生成清单.md` 生成图片，文件名用清单里的（如 `make-friends.png`），放进 `../插画/新图/`；
2. 运行 `python3 scripts/build_atlas.py <ffmpeg路径>`，新图会自动转成网页用的大小，优先于词光的插画；封面（hero、og、topic-key 等）也一样。

## 课文点读
1. 课本录音逐词识别（Python 3.12 + faster-whisper，很慢，可断点续跑）：`../app/scripts/transcribe_book_audio.py ffmpeg 模型目录 录音目录 ../app/scripts/build/book_audio_words.json`
2. `python3 scripts/build_lessons.py ../app/scripts/build/book_audio_words.json 课本全文.txt`：逐词对齐课本原文，生成 `public/data/7a-lessons.json`。听错的人名在脚本里的 `FIX` 表补。
3. 制作时将待人工复核的句子列在 `课文点读_待核对.md`。
4. 参考译文在 `scripts/lessons_zh.tsv`（每行「英文<Tab>中文」，老师可直接改中文），改完重跑第 2 步。点读页默认只显示英文，学生点「显示中文」才出现。

## 朗读
- 单词发音：课本原声。
- 单词卡例句（`scripts/examples7a.json`，课本与考试语境例句，老师可直接改文字）和考点朗读：微软神经网络英音（Sonia、Ryan、Libby 三个声音轮流，对话句每行换人），见 `scripts/neural_tts.py`。需要 Python 3.12 的 `edge-tts`，用环境变量 `EDGE_TTS` 指定它的路径。
- 改了例句后：`python3 scripts/build_example_audio.py <ffmpeg路径>`，再 `python3 scripts/build_atlas.py <ffmpeg路径>`；只会重录改过的句子。
- 改了考点题目后：`python3 scripts/build_points_audio.py <ffmpeg路径>`，只补录新句子；改过的句子要先删掉 `public/audio/points/` 里对应的 mp3。

## 环境音乐
- 列表在 `src/lib/ambience.ts`（`db` 是每首的音量微调）；能从宝箱开出的在 `src/store/gameState.ts` 的 `MUSIC` 里。
- 专注棕噪声、八音盒、古筝小调是程序合成的：`python3 scripts/make_ambience.py <ffmpeg路径> [只重做某几首]`。
- 部分曲目来自 Pixabay（Pixabay 许可，可免费使用、免署名），原始文件和来源清单在 `../音乐素材/pixabay/`。加新素材：把 mp3 放进那个文件夹，运行 `python3 scripts/import_ambience.py <ffmpeg路径> ../音乐素材/pixabay 名字…`，会自动截长度、做无缝循环、统一音量。

## 署名与版权
- 教材与试题版权归各自权利人，使用范围详见 CONTENT_LICENSE.md。
- 界面代码来自词光 Word Atlas（MIT 授权，见 LICENSE）；部分插画、美音、例句来自词光词库（CC BY 4.0，署名 Word Atlas contributors，见 CONTENT_LICENSE.md）。「关于」页面里写了署名，不要删掉。


## 新加一册（七下、八下就是这样做的，册号 7b / 8b）
在 `../app` 里：
1. `python3 scripts/parse_vocab.py 课本.pdf 词表首页 词表末页 scripts/build/vocab<册号>.json`（页码从 0 数）
2. `python3 scripts/build_book.py scripts/build/vocab<册号>.json public/data/<册号>.json`：人名、地名、书名的归类和词光词义对不上的词（`ATLAS_SKIP_BOOK`）都在这个脚本顶部。
3. 单词原声：`align_whisper.py`（低分项人工核对，写进 `OVERRIDES`）→ `cut_audio.py`；词光素材：`fetch_word_atlas.py`；再跑一次 build_book.py 带上对齐结果和词光对照。
4. 例句：`python3 scripts/build/ex_pick.py show <册号> 起始 个数` 看候选，挑好写进文本后 `ex_pick.py save <册号> 挑选.txt`，存到 `web/scripts/examples<册号>.json`。
5. 考点：`scripts/points/points<册号>.py` 生成 `public/data/<册号>-points.json`；真题提示：`build_exams.py`。
6. 课文点读：`transcribe_book_audio.py` 转文字。

在 `web` 里：
7. `build_example_audio.py ffmpeg <册号>`、`build_points_audio.py ffmpeg <册号>` 录朗读。
8. 没有插画的词：在 `scripts/fill_pics.tsv` 给每个词挑一两个表情，`python3 scripts/make_fill_pics.py ffmpeg` 画补位图（存 `../插画/补位图/`）。
9. `python3 scripts/build_atlas.py ffmpeg <册号>` 生成图鉴；`build_lessons.py` + `copy_lesson_audio.py` 做课文点读。
10. `src/lib/books.ts` 里把这一册标 `ready: true`，核对路由、资源路径和缓存更新。
