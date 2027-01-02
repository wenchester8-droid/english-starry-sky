import { PRIMARY_SKINS } from "../../store/gameState";
import { ArrowUpRight, Heart } from "lucide-react";
import { REPO_URL, SOURCE_URL } from "../../config";
import { AMBIENCE } from "../../lib/ambience";
import { APP_NAME } from "../../lib/unit";
import { FeedbackPanel } from "../../ui/AdminContact";
import wordMapJson from "../study/word-map.json";
import { PRIMARY_BOOKS } from "../types";

const BASE = import.meta.env.BASE_URL;
const WORD_MAP: Record<string, string[][]> = wordMapJson;

export function PrimaryAbout() {
  const ready = PRIMARY_BOOKS.filter((b) => b.ready);
  const readyNames = ready.map((b) => b.short).join("、");
  const totalWords = ready.reduce((sum, b) => sum + (WORD_MAP[b.id]?.length ?? 0), 0);
  return (
    <div className="page about">
      <header className="about-hero">
        <img src={`${BASE}brand/og.webp`} alt="" />
        <div>
          <p className="eyebrow">关于{APP_NAME} · 小学站</p>
          <h1 className="display">
            <span className="nowrap">翻开课本，</span>
            <span className="nowrap">记词也听读。</span>
          </h1>
          <p className="lede">
            小学站收录人教版小学《英语》（吴欣主编）{ready.length} 册课本（{readyNames}）和 {totalWords.toLocaleString()} 个课本单词。可以在「今日」按单元定好每天的新词目标并自动安排复习，在「单词」里看高清绘本插画、点词听读、逛词汇星图和跨册搜词；翻开「课本」即可点原图听朗读、看配套动画。在「练习」里可以选单元、多选或练全册。
          </p>
          <p className="lede">
            小学和初中共用一个账号。用昵称和密码登录，背词进度、翻到的页码、点读记录和小星星自动保存到云端，换手机也能接着学，升入初中随时切到初中站。
          </p>
          <dl className="mini-stats about-books">
            <div>
              <dt>已开放教材</dt>
              <dd>
                {ready.length}
                <small>册</small>
              </dd>
            </div>
            <div>
              <dt>课本单词</dt>
              <dd>
                {totalWords.toLocaleString()}
                <small>个</small>
              </dd>
            </div>
            <div>
              <dt>课本任务</dt>
              <dd>
                4<small>种</small>
              </dd>
            </div>
          </dl>
        </div>
      </header>

      <div className="about-grid">
        <section className="panel">
          <h3 className="eyebrow">本次更新</h3>
          <ul className="feature-list">
            <li>
              <b>认准单元名称。</b>在「练习」里看完整的单元编号和中文名称，可以选一个单元、跨单元多选或练全册。
            </li>
            <li>
              <b>选好题型再出发。</b>同步练逐题看解析，专项练可选听力、词句、交际或阅读，综合小测交卷后看分数。做完可以再练原题，也可以只订正错题。
            </li>
            <li>
              <b>换个主题练英语。</b>点右上角的「切换皮肤」按钮，{PRIMARY_SKINS.length} 套皮肤都能直接用，不用碎片。「今日」大图会飘雪、落花或冒气泡，练习按钮和完成提示也会随皮肤变化。
            </li>
          </ul>
        </section>

        <section className="panel">
          <h3 className="eyebrow">今日与单词 · 为什么记得住</h3>
          <ul className="feature-list">
            <li>
              <b>先定今日小目标。</b>在「今日」选好正在学的单元和每天新词量（3、6、10 或 15 个），系统先安排该复习的词，再认识新词，下方直接衔接课本小任务和单元学习路线。
            </li>
            <li>
              <b>每个词都有高清绘本画。</b>全部 {totalWords.toLocaleString()} 个课本单词都配有高清绘本插画或数词卡片，在「单词」页可按单元或学习状态筛选，点开词卡能听读、收藏、标为「早就会了」，也能一键跳回课本词表页。
            </li>
            <li>
              <b>多题型练扎实，复习不盲目。</b>选义、看图补句、听音辨词、拼写轮番巩固；只按第一次作答安排下次复习，答错的词会换个题型再见一面，并更早回来复习。
            </li>
            <li>
              <b>词汇星图与全小学搜词。</b>「单词」支持图片、列表和三维词汇星图三种视图，学完一个单元连成一片星座；顶部搜索框支持中英文搜遍全小学 {ready.length} 册词表。
            </li>
          </ul>
        </section>

        <section className="panel">
          <h3 className="eyebrow">怎么用课本</h3>
          <ul className="feature-list">
            <li>
              <b>点哪儿读哪儿。</b>直接点课本上的对话、单词或插图就能听朗读，点底部「提示」可亮出本页所有可点区域。
            </li>
            <li>
              <b>连读、慢速与动画。</b>点「连读」按课文顺序整页播放，中途停下可以接着「续读」；听不清可切到 0.75 倍慢速。三上至六上课本还配有同步单元动画，点底栏「视频」即可观看。
            </li>
            <li>
              <b>像真书一样翻。</b>宽屏自动双页对开，点书角或左右箭头翻页，也可以点「放大」看清细节，电脑上支持「全屏」沉浸阅读。
            </li>
            <li>
              <b>自动记书签。</b>每册课本单独记住上次读到哪一页，换册回来直接接着读。
            </li>
          </ul>
        </section>

        <section className="panel">
          <h3 className="eyebrow">练习与常用功能</h3>
          <ul className="feature-list">
            <li>
              <b>四种课本任务。</b>听音找图、角色扮演、跟着读（支持本机录音回放对比）、盖住背，帮孩子从听懂走到顺口背出来。
            </li>
            <li>
              <b>星星与海岛挑战地图。</b>每天点读、完成任务点亮今日小星星，右上角奖杯进入海岛挑战地图，每个单元任选 3 项任务完成即可解锁单元贴纸。
            </li>
            <li>
              <b>切换教材。</b>点左上角册名可切换小学各册，在「我的」中可以进入初中站。
            </li>
            <li>
              <b>专注环境音乐。</b>点右上角声波图标可播放背景音乐，小学站全部 {AMBIENCE.length} 首环境音乐均已解锁，朗读时自动压低音量。
            </li>
          </ul>
        </section>

        <section className="panel">
          <h3 className="eyebrow">快捷键</h3>
          <dl className="keys">
            <div>
              <dt>
                <kbd>⌘</kbd>
                <kbd>K</kbd> 或 <kbd>/</kbd>
              </dt>
              <dd>搜索全小学单词（中英文均可）</dd>
            </div>
            <div>
              <dt>
                <kbd>1</kbd>–<kbd>4</kbd>
              </dt>
              <dd>单词练习时选择答案</dd>
            </div>
            <div>
              <dt>
                <kbd>Enter</kbd>
              </dt>
              <dd>确认 / 继续</dd>
            </div>
            <div>
              <dt>
                <kbd>←</kbd> <kbd>→</kbd>
              </dt>
              <dd>词卡切换上下词 / 课本翻页</dd>
            </div>
            <div>
              <dt>
                <kbd>Esc</kbd>
              </dt>
              <dd>关闭弹窗或退出全屏</dd>
            </div>
          </dl>
        </section>

        <section className="panel">
          <h3 className="eyebrow">内容从哪里来</h3>
          <p className="muted">
            小学课本页面、单元词表、课文原文与配套原声录音均来自人教版《英语》（吴欣主编）教材，版权归人民教育出版社所有，经出版社同意用于非营利教学，禁止商用。五下使用教材原声和合成补读，六下全部为合成补读，缺失的听力和歌曲原声未补录。
          </p>
          <p className="muted">
            全部小学单词的高清绘本插画与数词卡片由老师借助 AI 绘图与高清重绘制作，用于辅助记忆词义；部分补充朗读由语音合成生成，跟读录音仅留在孩子本机浏览器，离开页面即清除，不上传服务器。
          </p>
          <p className="muted">
            环境音乐部分由程序合成，部分来自 Pixabay（Pixabay 许可，免署名）。界面架构与部分代码来自开源项目「词光 Word Atlas」（MIT 许可）。
          </p>
          <div className="about-actions" style={{ marginTop: 14, gap: "8px 18px" }}>
            <a className="link" href={REPO_URL} target="_blank" rel="noreferrer">
              词光 Word Atlas 开源项目 <ArrowUpRight size={14} />
            </a>
            <a className="link" href={SOURCE_URL} target="_blank" rel="noreferrer">
              英语星空的源代码（GitHub） <ArrowUpRight size={14} />
            </a>
          </div>
        </section>

        <FeedbackPanel />
      </div>
      <p className="colophon">
        <Heart size={14} /> 做给每一个想把课本英语学扎实的同学。
      </p>
      <p className="colophon about-version">版本 {__VERSION__}</p>
    </div>
  );
}
