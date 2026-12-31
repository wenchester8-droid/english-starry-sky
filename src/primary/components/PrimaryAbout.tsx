import { ArrowUpRight, Heart } from "lucide-react";
import { REPO_URL, SOURCE_URL } from "../../config";
import { AMBIENCE } from "../../lib/ambience";
import { APP_NAME } from "../../lib/unit";
import { FeedbackPanel } from "../../ui/AdminContact";
import { PRIMARY_BOOKS } from "../types";

const BASE = import.meta.env.BASE_URL;

export function PrimaryAbout() {
  const ready = PRIMARY_BOOKS.filter((b) => b.ready);
  const readyNames = ready.map((b) => b.short).join("、");
  return (
    <div className="page about">
      <header className="about-hero">
        <img src={`${BASE}brand/og.webp`} alt="" />
        <div>
          <p className="eyebrow">关于{APP_NAME} · 小学站</p>
          <h1 className="display">
            <span className="nowrap">翻开课本，</span>
            <span className="nowrap">点哪儿读哪儿。</span>
          </h1>
          <p className="lede">
            小学站收录人教版小学《英语》（吴欣主编）目前已开放的 {ready.length} 册课本（{readyNames}）。保留实体书翻页与双页对开排版，点课本原图即可听朗读、整页连读或 0.75 倍慢速跟读，还配有听音找图、角色扮演、跟着读、盖住背 4 种互动练习和家长陪学清单。
          </p>
          <p className="lede">
            小学和初中共用一个账号。用昵称和密码登录，翻到的页码、点读记录和小星星自动保存到云端，换手机也能接着读，升入初中还能随时切到初中站。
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
              <dt>互动小游戏</dt>
              <dd>
                4<small>种</small>
              </dd>
            </div>
            <div>
              <dt>专注环境音乐</dt>
              <dd>
                {AMBIENCE.length}
                <small>首</small>
              </dd>
            </div>
          </dl>
        </div>
      </header>

      <div className="about-grid">
        <section className="panel">
          <h3 className="eyebrow">怎么用课本</h3>
          <ul className="feature-list">
            <li>
              <b>点哪儿读哪儿。</b>直接点课本上的对话、单词或插图就能听朗读，点底部「提示」可亮出本页所有可点区域。
            </li>
            <li>
              <b>连读与慢速。</b>点「连读」按课文顺序整页播放，中途停下可以接着「续读」；听不清就点「慢速」切到 0.75 倍速。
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
          <h3 className="eyebrow">玩一玩与每天打卡</h3>
          <ul className="feature-list">
            <li>
              <b>听音找图。</b>听一句英语，在课本插图里找出对应的画面，边听边认。
            </li>
            <li>
              <b>角色扮演。</b>选定课本里的一个角色，和示范角色轮流说对话，还可以调台词提示难度。
            </li>
            <li>
              <b>跟着读。</b>听示范读一句、自己跟读一句，支持本机录音回放对比。
            </li>
            <li>
              <b>盖住背。</b>逐级遮住句子里的关键词，帮孩子从看着读走到顺口背出来。
            </li>
            <li>
              <b>星星与寻宝贴纸。</b>每天完成点读或小游戏点亮今日小星星，每个单元集齐 3 项不同任务解锁一枚单元贴纸。
            </li>
          </ul>
        </section>

        <section className="panel">
          <h3 className="eyebrow">陪学与常用功能</h3>
          <ul className="feature-list">
            <li>
              <b>切换册数与学段。</b>点左上角的册名，可以在小学各册之间切换，也可以选「进入初中站」打开初中背词与考点练习。
            </li>
            <li>
              <b>家长陪学页。</b>进入「陪学」，按 2 分钟小任务带孩子练，点词句直接跳回课本对应页。
            </li>
            <li>
              <b>专注环境音乐。</b>点右上角的声波图标即可播放背景音乐，小学站全部 {AMBIENCE.length} 首环境音乐均已解锁，点读时会自动压低背景音量。
            </li>
          </ul>
        </section>

        <section className="panel">
          <h3 className="eyebrow">快捷键</h3>
          <dl className="keys">
            <div>
              <dt>
                <kbd>←</kbd> <kbd>↑</kbd>
              </dt>
              <dd>翻到上一页</dd>
            </div>
            <div>
              <dt>
                <kbd>→</kbd> <kbd>↓</kbd>
              </dt>
              <dd>翻到下一页</dd>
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
            五下使用教材原声和合成补读，六下全部为合成补读。缺失的听力和歌曲原声未补录。小学课本页面、课文原文与配套原声录音均来自人教版《英语》（吴欣主编）教材，版权归人民教育出版社所有，经出版社同意用于非营利教学，禁止商用。
          </p>
          <p className="muted">
            部分课本外的补充朗读由语音合成生成，供跟读对照参考；跟读录音仅保存在孩子本机浏览器内存，离开页面即清除，不上传服务器。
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
