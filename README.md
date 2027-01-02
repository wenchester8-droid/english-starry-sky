<div align="center">

<img src="docs/logo.svg" width="76" alt="英语星空" />

# 英语星空 · English Galaxy

**跟着人教版课本学英语，从三年级上册到九年级上册。**

[打开英语星空](https://gjenglish.com) · [4.0.2 更新日志](更新日志.md) · [开发说明](README_DEV.md) · [内容授权](CONTENT_LICENSE.md)

</div>

![七年级上册的今日旅程和今日一词](docs/4.0.2/today.jpg)

一位河南初中英语老师为班上的学生和自己的孩子做了这个网站。每天打开「今日」，先复习，再学新词。点左上角的教材名称就能换册，小学和初中共用一个账号，学习进度可以在手机、平板和电脑之间同步。

## 在手机上练一轮

初中进入「练习」，先选课本单元，再选**单词听写、短句听写或中译英**。单元按钮简写为 U1、U2，支持多选和全册练习。也可以从最近学过的词、错词本或收藏中出题。

<p align="center">
  <img src="docs/4.0.2/m-select.jpg" width="29%" alt="选 U1 和单词听写，选择点选答案" />
  <img src="docs/4.0.2/m-choice.jpg" width="29%" alt="根据读音和释义选择 make friends" />
  <img src="docs/4.0.2/practice.gif" width="35%" alt="中译英打字练习演示，点不会查看答案，再直接进入下一题" />
</p>

想快速复习可以点选答案，想练拼写就切到打字输入。系统自动批改，答错或跳过的词可以再练。

**4.0.1 手机更新**　点「不会，查看答案」或提交答案后，「下一题」就固定在底部导航上方。最后一题可以在同一位置查看成绩，无需再往下滑。右侧动图展示了中译英练习中跳过一道题、看参考答案、进入下一题的过程。

## 小学八册

**4.0.2 更新**　小学「今日」移除了「课本小任务」，单词计划下方直接显示「今日一词」。课本互动仍可从「课本」进入。

<p align="center">
  <img src="docs/4.0.2/m-primary.jpg" width="31%" alt="樱花校园主题的今日单词计划" />
  <img src="docs/4.0.2/m-words.jpg" width="31%" alt="三年级上册的绘本词卡" />
  <img src="docs/4.0.2/m-primary-practice.jpg" width="31%" alt="小学练习保留 Unit 编号和中文单元名" />
</p>

- **单词**　从三上到六下，980 个词条配有绘本插画或数词卡片。可以按单元找词、听读、收藏，也能筛选正在学的词。
- **课本**　715 页点读内容，支持听音找图、角色扮演、跟读和盖住背。七册配有共 288 个视频，六下暂无配套视频。
- **练习**　保留「Unit 1 · 结交新朋友」这样的完整名称。同步练可以逐题看讲解，专项练可以选题型，综合小测交卷后看分。八册共 2,300 道题。

## 初中五册

七上、七下、八上、八下和九上共收录 **2,284 个词条**。在「图鉴」按单元或掌握程度选词，点开词卡听发音、看例句。「今日」用 FSRS 算法安排复习。

![七上图鉴，按单元、词汇类型和掌握程度筛选](docs/4.0.2/atlas.jpg)

「课本」支持逐句点读和整段播放，另有 **108 个语法与句型考点、639 道配套题**。考点错题可以在「练习」里重做。

打开「挑战模式」进入真题阅读馆。馆内有 **316 篇河南中考及各地模拟卷阅读材料**。网站根据当前教材和已经学过的词估算难度，还会列出学完哪些词就能解锁更多文章。

![真题阅读馆的难度筛选和推荐单词](docs/4.0.2/challenge.jpg)

## 十二套主题

小学可以直接切换全部主题。初中用学习获得的碎片兑换皮肤，其中「蜜雪冰城」和「冰雪奇缘」各需 50 个碎片。两个学段分别保存选择。「今日」的大图会动，练习标题和按钮文案也随主题变化。

![深海奇遇主题的今日潜航](docs/4.0.2/ocean.jpg)

截图和动图来自 4.0.1 和 4.0.2 的演示账号。内容数量按线上版统计。公开仓库不含学生数据、小学教材扫描页、配套原声、完整题库和教学视频源文件。

## 本地开发

使用 Node.js 22.12 或更新版本，在仓库根目录运行以下命令。

```bash
git clone https://github.com/wenchester8-droid/english-starry-sky.git
cd english-starry-sky
npm ci
npm test
npm run build
```

`npm run dev` 启动 [Vite 前端](http://localhost:5191)。登录和进度同步需要单独配置 Worker 与 D1。详见[开发与内容制作说明](README_DEV.md)。教师 AI 阅卷由独立项目 [teacher-ai-grading](https://github.com/wenchester8-droid/teacher-ai-grading) 维护。

## 技术栈

- 前端：React 19 + TypeScript + Vite，Service Worker 离线缓存
- 记忆算法：[ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs)
- 账号与云端同步：Cloudflare Workers + D1（`worker/index.js`、`worker/schema.sql`）
- 界面基础：基于开源项目 [词光 Word Atlas](https://github.com/designfuchen/word-atlas) 改造

## 授权与版权

| 内容 | 授权 |
|---|---|
| 源代码（含小学点读前端阅读器与 Worker 接口） | [MIT](LICENSE) |
| 本项目原创内容：中小学单词插画（含小学 980 个绘本词卡）、原创主题与海岛挑战地图配图（第三方素材除外）、例句挑选与拓展例句翻译及朗读、考点讲解和练习题、真题答案和解析、补位图、封面与图标 | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hans)（署名、非商业） |
| 来自词光 Word Atlas 的插画、美音、部分例句 | CC BY 4.0，Word Atlas contributors |
| 小学教材、原声及配套视频 | 版权归出版社及各权利人所有，未随本仓库分发 |
| 第三方主题中的名称、角色、商标和剧照 | 权利归各自权利人所有，未纳入项目原创授权。涉及《冰雪奇缘》的剧照授权情况见 [内容许可](CONTENT_LICENSE.md) |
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
