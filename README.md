<div align="center">

<img src="docs/logo.svg" width="96" alt="英语星空" />

# 英语星空 · English Galaxy

**小学听读，初中练词练句。课本的词，一个一个点亮。**

面向中小学生的人教版英语学习网页：<br>
线上提供**小学八册电子课本点读与配套动画**（三年级上册至六年级下册全 8 册 · 715 页 · 288 个课文视频）与**初中五册系统学习**（七上至九年级上册），<br>
内置 **10 套主题皮肤**、**2,284 张单词插画**、**FSRS 遗忘曲线复习**、**「斩」词抽查**、**课文点读**、**语法考点**与**河南中考真题**。

[在线体验 gjenglish.com](https://gjenglish.com) · [小学点读](#小学八册电子课本点读与视频) · [十套主题皮肤](#十套主题皮肤全站插画换装) · [初中功能](#初中五册练词点读与中考真题) · [快速开始](#快速开始) · [授权与版权](#授权与版权)

<img src="docs/splash.gif" width="800" alt="开屏动画：星星聚成标志" />

</div>

---

## 这是什么

英语星空是一位河南的一线初中英语老师，为自己班上的学生和孩子做的英语学习网页，现已开源，供更多老师、家长和同学使用。

- **小学听读（全八册点读 + 配套视频）**：覆盖人教版小学英语三年级上册至六年级下册全 8 册（715 页），采用晨光配色与绘本风工具栏；三上至六上 7 册接入 288 个课文动画视频，支持双页/单页/全屏翻书、点句发声、连读点句续播、慢速调节、图音重试、跟读、听音找图、角色扮演、盖住背与按册陪学记录。
- **初中练词练句（五册同步）**：2,284 个课本词条配插画、课本原声、两句例句（课本原句 + 中考/模拟卷原句），配套课文点读、108 个语法句型考点、639 道练习题与 276 篇真题阅读；支持按册按需加载与单册失败重试。
- **按遗忘规律复习 + 一键「斩」词**：采用 [FSRS](https://github.com/open-spaced-repetition/ts-fsrs) 记忆算法在快忘时安排复习；早就会的词可一键「斩」掉，7 天后自动抽查确认。
- **十套高颜值主题皮肤**：除默认星空外，还内置幻想冒险、特工任务、三角洲、原神、像素世界、萌宠咖啡馆、山海经·神兽录、樱花校园、深海奇遇 9 套皮肤，攒够 50 碎片解锁，全站单词插画自动适配画框与配色。
- **一个账号，跨设备同步**：小学与初中共用同一账号，登录页支持 6 幅插画轮播与学段直选；基于 Cloudflare Workers + D1 云端同步进度，手机、平板、电脑打开网页就能接着学。

> 说明：教师端 AI 阅卷功能已从本站移除并拆分至独立开源仓库 [teacher-ai-grading](https://github.com/wenchester8-droid/teacher-ai-grading)。

## 内容一览

### 小学点读（线上站已开放全 8 册 · 合计 715 页 · 288 个配套视频）

| 册（人教版 · 吴欣主编） | 页数 | 配套视频 | 内容范围 |
|---|---:|---:|---|
| 三年级上册 | 92 页 | 60 个 | 6 个单元 + 复习 + 附录（含第 80 页分段拼读） |
| 三年级下册 | 91 页 | 51 个 | 6 个单元 + 校园集市复习 + 附录 |
| 四年级上册 | 88 页 | 37 个 | 6 个单元 + 复习 + 附录 |
| 四年级下册 | 90 页 | 47 个 | 6 个单元 + 复习 + 附录 |
| 五年级上册 | 89 页 | 33 个 | 6 个单元 + 复习 + 附录 |
| 五年级下册 | 93 页 | 28 个 | 6 个单元 + 复习 + 附录（教材原声 + 补读） |
| 六年级上册 | 93 页 | 32 个 | 6 个单元 + 复习 + 附录 |
| 六年级下册 | 79 页 | — | 4 个单元 + 毕业周复习 + 附录（补读，暂未接入视频） |
| **合计** | **715 页** | **288 个** | **三年级上册至六年级下册全 8 册** |

> **版权说明**：本仓库仅开源小学点读与视频的前端阅读器（`src/primary/`）与服务端鉴权接口代码（`worker/`），**不包含**未获公开授权的小学教材扫描页、配套原声及教学视频源文件。

### 初中五册（词库、插画、课文点读与考点已全部开源）

| 册 | 单词 | 例句 | 课文点读 | 语法与句型考点 | 练习题 |
|---|---:|---:|---:|---:|---:|
| 七年级上册 | 285 | 570 | 43 段 · 989 句 | 28 | 149 |
| 七年级下册 | 453 | 906 | 42 段 · 977 句 | 20 | 118 |
| 八年级上册 | 538 | 1,076 | 41 段 · 997 句 | 24 | 151 |
| 八年级下册 | 554 | 1,108 | 48 段 · 1,272 句 | 18 | 109 |
| 九年级上册 | 454 | 908 | 50 段 · 1,128 句 | 18 | 112 |
| **合计** | **2,284** | **4,568** | **224 段 · 5,363 句** | **108** | **639** |

另有：184 份河南中考与模拟卷的「考过」提示、真题阅读馆 276 篇文章、10 套主题皮肤（含 36+ 张主题专属插画）、100 枚成就徽章、999 张冷知识卡。

---

## 小学八册 · 电子课本点读与视频

采用晨光配色与绘本风底部工具栏，点左上角「英语星空」即可在小学 8 册与初中站之间切换并按册续读。支持双页/单页、缩放与全屏阅读，点任意对话或单词即可发声并弹出中英文对照；支持连读中点句续播、0.75× 慢速与加载时即时调速、图音失败重试、进度条跨单元跳页与缩略图全册目录。

底栏新增「视频」入口，红标提示当前书页的配套动画数量；三上至六上共接入 288 个课文视频，点书页上的橙色标记即可就地播放，关闭后留在原页。

<img src="docs/primary-reader.jpg" alt="小学电子课本点读界面" />

除了点读和视频，每单元还配有**听音找图**、**角色扮演**、**跟着读**、**盖住背（四关魔法橡皮擦）**和按当前课本统计的**今日陪学**页面，家长和孩子一眼看到已学页数、连续天数和待练任务：

<img src="docs/primary-features.jpg" alt="小学点读功能预览：对开课本、缩略图目录、听音找图与今日陪学" />

---

## 十套主题皮肤 · 全站插画换装

点击顶栏小衣服图标即可随时切换主题。除默认「星空」外，还内置 **9 套完整主题**：**幻想冒险**、**特工任务**、**三角洲**、**原神**、**像素世界**、**萌宠咖啡馆**、**山海经·神兽录**、**樱花校园**、**深海奇遇**（每套 50 碎片解锁）。

每一套都不是简单换背景，而是从顶栏图标、主视觉、按钮文案、宝箱样式、分类插画到全站 2,284 个单词的画框与配色整套适配：

<img src="docs/skins-wall.jpg" alt="九套解锁主题皮肤全景展示" />

---

## 初中五册 · 练词、点读与中考真题

### 今日：每天十分钟

打开就知道今天要做什么：几个要复习的、几个新词，大约几分钟。新词五个一组，按「初见 → 选义 → 看图选词 → 听音选词 → 拼写」逐步强化，学习路线按单元均匀分行排布。

<img src="docs/home.jpg" alt="今日学习首页" />

### 一键「斩」词与 7 天抽查

遇到早就会的熟词，在初见页或详情页一键点「斩」（各主题有专属文案如「已拿下」「已征服」），直接计入掌握、名额自动补新词，6 秒内可撤销，并在 **7 天后自动抽查一次**确认是否真掌握。

<img src="docs/word-cut.jpg" alt="单词初见页与斩词抽查提示" />

### 图鉴与单词卡

按单元和类型（课标重点词、一般词汇、短语、地名与专名）浏览全部词条；每张词卡包含插画、音标、课本原声 + 美音、两句例句（课本原句 + 中考/模拟卷原句），底部黄色提示条标明在真题里考过几次。

<img src="docs/atlas.jpg" alt="单词图鉴" />

<img src="docs/word.jpg" alt="单词卡" />

### 星图

每个词是一颗星，学会一个点亮一颗；一个单元全部点亮，就连成一个星座。

<img src="docs/galaxy.jpg" alt="星图" />

### 课本：课文点读与考点练习

每个单元先听课文和对话（课本原声，点一句读一句，可切换中文译文），再做语法和句型考点：讲解 + 例句 + 单选、填空、连词成句，每题带解析和朗读，错题一键重练。

<img src="docs/lessons.jpg" alt="课本点读与考点" />

### 挑战：真题阅读馆

读河南中考和各地模拟卷的阅读原文、做原题。网页会根据你学过的词，自动算出哪些文章「能读」、哪些「有点难」；答错的题标黄原文依据并给出解析。

<img src="docs/challenge.jpg" alt="真题阅读馆" />

### 宝箱、徽章与学习记录

每日任务开今日宝箱、单元过关开单元宝箱、连续 7 天开周宝箱；内含皮肤碎片、999 张冷知识卡、补签卡、环境音乐、星图特效，另有 100 枚五类成就徽章与学习热力图。

<img src="docs/me.jpg" alt="我的学习记录与成就" />

### 手机端与五册随时切换

左上角点册名可在初中五册与小学点读之间一键切换，各册共用同一份复习进度；手机、平板与电脑自适应排版。

<img src="docs/mobile.jpg" alt="手机界面" />

<img src="docs/books.jpg" alt="五册封面切换" />

---

## 快速开始

需要 [Node.js](https://nodejs.org/) 20 或更新版本。

```bash
git clone https://github.com/wenchester8-droid/english-starry-sky.git
cd english-starry-sky
npm install
npm run dev
```

运行单元测试与打包：

```bash
npm test
npm run build   # 输出到 dist/
```

### 部署与云端账号同步（Cloudflare Workers + D1）

线上学生登录和跨设备学习进度同步基于 Cloudflare Workers + D1 数据库（代码在 `worker/`）：

1. 在 Cloudflare 创建 D1 数据库并初始化表结构：
   ```bash
   npx wrangler d1 execute english-starry-sky-students --remote --file=worker/schema.sql
   ```
2. 修改 `wrangler.jsonc` 中的 `d1_databases[].database_id` 为你自己的 D1 数据库 ID（按需添加自定义域名 `routes`）。
3. 构建并部署：
   ```bash
   npm run build && npx wrangler deploy
   ```

如需在自部署环境中开启小学点读与配套视频，请使用自有或获授权的教材素材部署独立静态 Worker，并按 `wrangler.jsonc` 中的注释绑定对应的 `PRIMARY_3A`–`PRIMARY_6B` 与 `PRIMARY_VIDEOS` 服务。

## 导入自己的课本

`pipeline/`（Python）和 `scripts/` 里是把课本变成网页内容的全部工具：

| 步骤 | 工具 | 做什么 |
|---|---|---|
| 词表 | `pipeline/parse_vocab.py`、`build_book.py` | 从课本 PDF 的词表页抽出单词、音标、词性、释义、页码、是否重点词 |
| 单词原声 | `pipeline/align_whisper.py`、`cut_audio.py` | 用语音识别（faster-whisper）把整段单词录音对齐、切成每个词一段 |
| 例句 | `pipeline/build/ex_pick.py` | 从课本全文和卷子里找含这个词的原句做候选，存成 `scripts/examples<册号>.json` |
| 朗读 | `scripts/build_example_audio.py`、`build_points_audio.py` | 例句和考点用微软神经网络语音（edge-tts）朗读 |
| 插画 | `scripts/build_atlas.py`、`make_fill_pics.py` | 老师画的图优先，其次开源词库「词光」的图，都没有的用开源表情拼补位图 |
| 课文点读 | `pipeline/transcribe_book_audio.py`、`scripts/build_lessons.py` | 识别课文录音的每个词和时间，逐词对齐课本原文 |
| 真题提示 | `pipeline/build_exams.py`、`parse_papers.py` | 在卷子里查找每个词和考点出现的位置 |
| 考点练习 | `pipeline/points/points<册号>.py` | 考点讲解和练习题（直接改文字就行） |

完整的命令和顺序见 [开发与内容流水线说明](README_DEV.md)。

## 技术栈

- 前端：React 19 + TypeScript + Vite，Service Worker 离线缓存
- 记忆算法：[ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs)
- 账号与云端同步：Cloudflare Workers + D1（`worker/index.js`、`worker/schema.sql`）
- 界面基础：基于开源项目 [词光 Word Atlas](https://github.com/designfuchen/word-atlas) 改造

## 授权与版权

| 内容 | 授权 |
|---|---|
| 源代码（含小学点读前端阅读器与 Worker 接口） | [MIT](LICENSE) |
| 本项目原创内容：老师的插画与十套主题皮肤配图、例句挑选与翻译、考点讲解和练习题、真题答案和解析、补位图、封面与图标 | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hans)（署名、非商业） |
| 来自词光 Word Atlas 的插画、美音、部分例句 | CC BY 4.0，Word Atlas contributors |
| 人教版初中教材内容：单词表、音标、释义、课本单词和课文录音、课文原文、封面 | **版权归人民教育出版社所有**，经出版社同意用于非营利教学，**禁止商用** |
| 河南中考真题和各地模拟卷原文 | 版权归原作者和出题单位所有，经试题网站同意用于非营利教学，**禁止商用** |
| 补位图里的表情图标与部分学习界面图标 | [Google Noto Emoji](https://github.com/googlefonts/noto-emoji)（Apache 2.0）、[Hugeicons Free](https://github.com/hugeicons/hugeicons)（MIT，许可见 `public/licenses/hugeicons-free.txt`） |
| 环境音乐 | 部分来自 [Pixabay](https://pixabay.com/)（Pixabay Content License），部分由程序合成 |

详细说明见 [CONTENT_LICENSE.md](CONTENT_LICENSE.md)。教材和试题内容只能用于非营利的教学和学习；如果你是版权方，认为某些内容不应出现在这里，请[提 Issue](https://github.com/wenchester8-droid/english-starry-sky/issues)，我们会尽快处理。

## 致谢

- [词光 Word Atlas](https://github.com/designfuchen/word-atlas)：界面、交互和一部分插画、美音的来源
- [open-spaced-repetition / ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs)
- [faster-whisper](https://github.com/SYSTRAN/faster-whisper)、[edge-tts](https://github.com/rany2/edge-tts)、[Google Noto Emoji](https://github.com/googlefonts/noto-emoji)、[Hugeicons Free](https://github.com/hugeicons/hugeicons)
- 人民教育出版社
- 用这个网页学习、帮着找问题的同学们
