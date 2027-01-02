import { useScopedStore as useStore, useLearningScope } from "../ui/LearningScope";
import { brandImg, fallbackBrandImg } from "../lib/brand";
import { routeCols, unitShort } from "../lib/unit";
import { ArrowRight, Flame, PenLine, Sparkles } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { prefetch, useAtlas, useEntry } from "../atlas/context";
import { useAccount } from "../lib/cloud";
import { go, openWord } from "../lib/router";
import { cue } from "../lib/sound";
import { greetingFor } from "../lib/greeting";
import { hashSeed } from "../lib/text";
import { buildSession, isSessionForBook, todayPlan } from "../store/session";
import { isMastered } from "../store/srs";
import { dayKey, store } from "../store/store";
import { Galaxy } from "../galaxy/Galaxy";
import { Highlight, Pronounce } from "../ui/EntryView";
import { Illustration } from "../ui/Illustration";
import { Ring } from "../ui/Ring";
import { StudyProgress } from "../ui/StudyPolish";
import { JourneyWeather } from "../ui/JourneyWeather";
import { UnitSheet } from "../ui/UnitPanel";

const worlds: Record<string, { greeting: string; sub: string; title: string; start: string; resume: string; end: string; route: string }> = {
  frozen: { greeting: "艾莎公主在冰宫等你", sub: "和艾莎一起找单词，点亮冰晶宫殿。", title: "冰雪奇缘 · 今日探雪", start: "出发去冰宫", resume: "继续探雪", end: "冰宫亮起来啦！", route: "极光小径" },
  mixue: { greeting: "雪王等你开店啦", sub: "今天的单词藏在甜筒小镇，来收集一枚新印章吧。", title: "蜜雪冰城 · 今日甜品单", start: "开始集章", resume: "继续集章", end: "今天的甜品单完成啦！", route: "甜筒小镇" },
  shanhai: { greeting: "且入山海", sub: "青龙穿云而来，白狐在山巅等你。", title: "山海经 · 今日一卷", start: "展开画卷", resume: "继续游历", end: "今日一卷，已读毕。", route: "山海舆图" },
  sakura: { greeting: "欢迎回到校园", sub: "窗边的樱花开了，翻开今天的单词手账吧。", title: "樱花校园 · 今日手账", start: "翻开手账", resume: "继续学习", end: "今天的手账写好啦！", route: "校园手账" },
  ocean: { greeting: "准备下潜", sub: "跟上蓝鲸，看看海底遗迹里藏着哪些单词。", title: "深海奇遇 · 今日潜航", start: "开始下潜", resume: "继续下潜", end: "潜航完成，顺利返航！", route: "深海航线" },
};
const BRAND = `${import.meta.env.BASE_URL}brand`;

// 开发版可用 ?greet=weekend|exam|examday|birthday 预览各种问候语
const PREVIEW = import.meta.env.DEV
  ? new URLSearchParams(location.search).get("greet")
  : null;

export function streakOf(days: Record<string, { r: number }>) {
  let n = 0;
  const d = new Date();
  if (!(days[dayKey(d)]?.r > 0)) d.setDate(d.getDate() - 1);
  while (days[dayKey(d)]?.r > 0) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function Today({ children }: { children?: React.ReactNode }) {
  const scope=useLearningScope();
  const routeGo=scope?.go??go;
  const atlas = useAtlas();
  const progress = useStore((s) => s.progress);
  const settings = useStore((s) => s.settings);
  const plan = useMemo(
    () => scope?.plan ?? todayPlan(atlas, progress, settings),
    [atlas, progress, settings, scope?.plan],
  );
  // Warm the first cards of today's journey so the session opens instantly.
  const firstIds = [...plan.due.slice(0, 4), ...plan.fresh.slice(0, 6)].join(
    ",",
  );
  useEffect(() => {
    const ids = firstIds.split(",").filter(Boolean);
    const t = window.setTimeout(() => {
      void import("./Learn").catch(() => {});
      void prefetch(atlas, ids);
    }, 100);
    return () => window.clearTimeout(t);
  }, [atlas, firstIds]);
  const now = new Date();
  const name = useAccount()?.name;
  const world = worlds[progress.game.skin];
  const pixel = progress.game.skin === "pixel";
  const cafe = progress.game.skin === "cafe";
  const delta = progress.game.skin === "delta";
  const fantasy = progress.game.skin === "fantasy";
  const genshin = progress.game.skin === "genshin";
  const agent = progress.game.skin === "agent";
  const hello = greetingFor(now, name, PREVIEW);
  const today = progress.days[dayKey()];
  const streak = streakOf(progress.days);
  const active =
    progress.session && !progress.session.finished && (scope || isSessionForBook(progress.session, atlas)) ? progress.session : null;
  const total = plan.due.length + plan.fresh.length;
  const extraCount = Math.min(5, scope?.plan.remaining ?? 5);
  const dailyTarget = scope ? Math.min(settings.dailyNew, (today?.n ?? 0) + scope.plan.remaining) : settings.dailyNew;
  const goal = scope ? (today?.r ?? 0) + total : settings.dailyNew + Math.min(plan.due.length, 60);
  const doneToday = today?.r ?? 0;

  const start = (opts?: { reviewOnly?: boolean; extra?: number }) => {
    if(scope){scope.start(opts);return;}
    if (!active) {
      const s = buildSession(
        atlas,
        progress,
        opts?.extra
          ? { ...settings, dailyNew: (today?.n ?? 0) + opts.extra }
          : settings,
        { reviewOnly: opts?.reviewOnly },
      );
      if (!s.steps.length) return;
      store.progress((p) => ({ ...p, session: s }));
    }
    if (settings.sfx) void cue("start");
    routeGo({ page: "learn" });
  };

  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const k = dayKey(d);
    return {
      k,
      label: "日一二三四五六"[d.getDay()],
      v: progress.days[k]?.r ?? 0,
      today: i === 6,
    };
  });

  // 进度各册共用，这里只数当前这一册的词，和星图上的点亮数对得上
  const learned = atlas.words.filter((w) => progress.cards[w.id]).length;
  const mastered = atlas.words.filter((w) => progress.cards[w.id] && isMastered(progress.cards[w.id])).length;
  const teaser = (active ? active.newIds : plan.fresh)
    .slice(0, 5)
    .map((id) => atlas.byId.get(id)!)
    .filter(Boolean);

  return (
    <div className="page today">
      <header className="greet">
        <p className="eyebrow">
          {now.getMonth() + 1}月{now.getDate()}日 · 星期
          {"日一二三四五六"[now.getDay()]}
        </p>
        <h1 className="display">{world ? `${name || "小星"}，${world.greeting}` : pixel ? `你好，${name || "探险家"}！` : cafe ? `${name || "小店长"}，欢迎光临！` : agent ? `特工${name || ""}，请接收简报` : delta ? `欢迎归队，${name || "队员"}` : genshin ? `欢迎回来，${name || "旅行者"}` : fantasy ? `欢迎登岛，${name || "冒险家"}` : hello.title}</h1>
        {delta && <span className="delta-signal"><i /> 通讯在线</span>}
        {!delta && !agent && <p className="greet-sub">{world ? world.sub : pixel ? "小狐狸收好了行囊，出发去水晶山谷吧！" : cafe ? "小花留好了靠窗的座位，今天也一起学几个词吧。" : genshin ? "旅行者，今天想学哪些新词？" : fantasy ? "小龙在云端等你，一起去探索天空城吧！" : hello.sub}</p>}
      </header>

      <section
        className={`journey ${total === 0 && !active ? "is-clear" : ""}`}
      >
        <img
          className="journey-art"
          srcSet={progress.game.skin === "base" ? `${BRAND}/hero-960.webp 960w, ${BRAND}/hero.webp 1600w` : undefined}
          sizes="(max-width: 490px) 480px, 1600px"
          src={`${BRAND}/${world ? progress.game.skin + ".webp" : pixel ? "pixel.webp" : cafe ? "cafe.webp" : agent ? "agent.webp" : delta ? "delta-lobby.webp" : genshin ? "genshin.webp" : fantasy ? "fantasy.webp" : "hero.webp"}`}
          alt=""
          fetchPriority="high"
        />
        <JourneyWeather skin={progress.game.skin} />
        {delta && (
          <button className="delta-atlas" onClick={() => routeGo({ page: "atlas" })}>
            <img src={`${BRAND}/delta-dam.webp`} alt="" />
            <span>{scope ? "单词" : "单词图鉴"} <ArrowRight size={16} /></span>
          </button>
        )}
        <div className="journey-body">
          {agent && <div className="agent-code">OPERATION &nbsp; / &nbsp; NIGHT TRAIN</div>}
          {delta && (
            <button className="delta-practice" onClick={() => routeGo({ page: "practice" })}>
              <PenLine size={16} /> 专项练习 <ArrowRight size={16} />
            </button>
          )}
          {active ? (
            <>
              <p className="eyebrow eyebrow-light">{world ? world.resume : pixel ? "水晶山谷 · 探险中" : cafe ? "今日菜单 · 学习中" : agent ? "夜车追踪 · 任务进行中" : delta ? "行动进行中" : genshin ? "委托进行中" : fantasy ? "天空城 · 探险进行中" : "旅程进行中"}</p>
              <h2>
                还剩 <b>{active.steps.length - active.index}</b> 步
              </h2>
              <p className="journey-lede">{agent ? "进度已保存，随时可以继续任务。" : "进度已保存，随时接着走。"}</p>
            </>
          ) : total > 0 ? (
            <>
              <p className="eyebrow eyebrow-light">{world ? world.title : pixel ? "水晶山谷 · 今日探险" : cafe ? "猫咪店长的今日菜单" : agent ? "今日任务 · 夜车追踪" : delta ? "每日行动" : genshin ? "每日委托" : fantasy ? "天空城 · 今日冒险" : "今日旅程"}</p>
              <h2>
                {plan.due.length > 0 && (
                  <>
                    复习 <b>{plan.due.length}</b>
                  </>
                )}
                {plan.due.length > 0 && plan.fresh.length > 0 && <i> · </i>}
                {plan.fresh.length > 0 && (
                  <>
                    新词 <b>{plan.fresh.length}</b>
                  </>
                )}
              </h2>
              <p className="journey-lede">
                约 {plan.minutes} 分钟。先温故，再知新。
              </p>
            </>
          ) : (
            <>
              <p className="eyebrow eyebrow-light">今日已完成</p>
              <h2>{world ? world.end : pixel ? "今天的关卡都通过了！" : cafe ? "今天的学习菜单完成啦！" : agent ? "任务完成，情报已归档。" : "今天的星，都亮了。"}</h2>
              <p className="journey-lede">
                {scope && !extraCount ? "本单元没有新词了，可以调整计划，选择其他单元。" : agent ? "可以收队休息，也可以再挑战 5 个新词。" : "记忆需要一点留白。想多走一段，也可以。"}
              </p>
            </>
          )}
          {active ? (
            <StudyProgress label="本轮进度" value={active.index} total={active.steps.length}
              caption={`${active.index} / ${active.steps.length} 步`} />
          ) : (
            <StudyProgress label="今日新词目标" value={today?.n ?? 0} total={dailyTarget}
              caption={<>{today?.n ?? 0} / {dailyTarget} 词{plan.due.length > 0 ? ` · 待复习 ${plan.due.length} 词` : ""}</>} />
          )}
          {progress.game.skin === "base" && teaser.length > 0 && (
            <div className="teaser" aria-label="今天将遇见的新词">
              {teaser.map((w, i) => (
                <Illustration
                  key={w.id}
                  src={atlas.img(w, "thumb")}
                  word={w.word}
                  topic={w.topic}
                  className={`teaser-${i}`}
                />
              ))}
              <span>今日新词</span>
            </div>
          )}
          <div className="journey-actions">
            {active || total > 0 ? (
              <button
                className="btn btn-primary btn-xl"
                onClick={() => start()}
              >
                {world ? (active ? world.resume : world.start) : pixel ? (active ? "继续探险" : "开始探险") : cafe ? (active ? "继续学习" : "开始学习") : agent ? (active ? "继续任务" : "接受任务") : delta ? (active ? "继续行动" : "开始行动") : genshin ? (active ? "继续委托" : "接受委托") : fantasy ? (active ? "继续冒险" : "开始冒险") : active ? "继续旅程" : "开始今天的旅程"}{" "}
                <ArrowRight size={20} />
              </button>
            ) : (
              <button
                className="btn btn-primary btn-xl"
                onClick={() => extraCount ? start({ extra: extraCount }) : routeGo({ page: "atlas" })}
              >
                {extraCount ? `再认识 ${extraCount} 个新词` : "查看本册单词"} <Sparkles size={18} />
              </button>
            )}
            {!active && plan.due.length > 0 && plan.fresh.length > 0 && (
              <button
                className="btn btn-glass"
                onClick={() => start({ reviewOnly: true })}
              >
                只复习
              </button>
            )}
            {!delta && !active && total === 0 && (
              <button
                className="btn btn-glass"
                onClick={() => routeGo({ page: "practice" })}
              >
                <PenLine size={18} /> {scope ? "课本练习" : "听写练习"}
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="today-grid">
        {children}
        <WordOfDay />

        <section className="panel streak-panel">
          <div className="panel-head">
            <h3 className="eyebrow">这一周</h3>
            <span className={`streak ${streak ? "is-on" : ""}`}>
              <Flame size={16} /> 连续 {streak} 天
            </span>
          </div>
          <div className="streak-body">
            <Ring
              value={goal ? doneToday / goal : 0}
              size={112}
              stroke={8}
              tone="terra"
            >
              <b>{doneToday}</b>
              <small>今日答题</small>
            </Ring>
            <ol className="week">
              {week.map((d) => (
                <li
                  key={d.k}
                  className={`${d.v ? "is-on" : ""} ${d.today ? "is-today" : ""}`}
                  title={`${d.k}：${d.v} 题`}
                >
                  <span
                    style={
                      { "--h": Math.min(1, d.v / 40) } as React.CSSProperties
                    }
                  />
                  <small>{d.label}</small>
                </li>
              ))}
            </ol>
          </div>
          <dl className="mini-stats">
            <div>
              <dt>已点亮</dt>
              <dd>{learned.toLocaleString()}</dd>
            </div>
            <div>
              <dt>已掌握</dt>
              <dd>{mastered.toLocaleString()}</dd>
            </div>
            <div>
              <dt>全部词汇</dt>
              <dd>{atlas.count.toLocaleString()}</dd>
            </div>
          </dl>
        </section>

        <LevelPath />
        <GalaxyPanel learned={learned} total={atlas.count} />
        {!scope && <Topics />}
      </div>
    </div>
  );
}

function GalaxyPanel({ learned, total }: { learned: number; total: number }) {
  const scope=useLearningScope();const routeGo=scope?.go??go;
  const today = useStore((s) => s.progress.days[dayKey()]);
  const ids = useStore((s) => s.progress.cards);
  const todayIds = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return Object.entries(ids)
      .filter(([, c]) => c.seen >= start.getTime())
      .map(([id]) => id);
  }, [ids]);
  void today;
  return (
    <section
      className="galaxy-panel"
      onClick={() => routeGo({ page: "atlas", view: "galaxy" })}
      role="link"
      tabIndex={0}
      onKeyDown={(e) =>
        e.key === "Enter" && routeGo({ page: "atlas", view: "galaxy" })
      }
    >
      <Galaxy mode="mini" highlight={todayIds} />
      <div className="galaxy-panel-copy">
        <p className="eyebrow eyebrow-light">你的词汇星图</p>
        <h3>
          已点亮 <b>{learned.toLocaleString()}</b> 颗星
        </h3>
        <p>
          {learned
            ? `还有 ${(total - learned).toLocaleString()} 颗在等你。金色是今天新点亮的。`
            : `${total.toLocaleString()} 个词是 ${total.toLocaleString()} 颗星。学会一个，就点亮一颗。`}
        </p>
        <span className="btn btn-glass">
          进入星图 <ArrowRight size={18} />
        </span>
      </div>
    </section>
  );
}

function WordOfDay() {
  const scope=useLearningScope();const open=scope?.openWord??openWord;
  const atlas = useAtlas();
  const pick = useMemo(() => {
    const pool = atlas.words.filter((w) => w.cefr >= 2 && w.media & 1);
    const list = pool.length ? pool : atlas.words;
    return list[hashSeed(dayKey()) % list.length];
  }, [atlas]);
  const { entry } = useEntry(pick?.id);
  if (!pick) return null;
  return (
    <section
      className={/\S{9}/.test(pick.word) ? "panel wotd wotd-long" : "panel wotd"}
      onClick={() => open(pick.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && open(pick.id)}
      aria-label={`今日一词：${pick.word}`}
    >
      <Illustration
        src={atlas.img(pick)}
        word={pick.word}
        topic={pick.topic}
        className="wotd-art"
      />
      <div className="wotd-body">
        <h3 className="eyebrow">今日一词</h3>
        <p className="wotd-word" lang="en">
          {pick.word}
        </p>
        {entry && (
          <div onClick={(e) => e.stopPropagation()}>
            <Pronounce entry={entry} refw={pick} />
          </div>
        )}
        <p className="wotd-zh">{pick.zh}</p>
        {entry?.ex[0] && (
          <p className="wotd-ex" lang="en">
            <Highlight text={entry.ex[0].en} word={entry.w} />
          </p>
        )}
      </div>
    </section>
  );
}

function LevelPath() {
  const skin = useStore((s) => s.progress.game.skin);
  const atlas = useAtlas();
  const cards = useStore((s) => s.progress.cards);
  const start = useStore((s) => s.settings.startLevel);
  const [openUnit, setOpenUnit] = useState<number | null>(null);
  const route = useRef<HTMLOListElement>(null);
  const [cols, setCols] = useState(6);
  const [road, setRoad] = useState<RoadGeo | null>(null);
  const levels = useMemo(() => {
    const out = atlas.cefr.map((name) => ({
      name,
      total: 0,
      seen: 0,
      mastered: 0,
    }));
    for (const w of atlas.words) {
      const l = out[w.cefr];
      l.total++;
      const c = cards[w.id];
      if (c) {
        l.seen++;
        if (isMastered(c)) l.mastered++;
      }
    }
    return out;
  }, [atlas, cards]);
  // 量出每个单元圆圈的位置，画连接它们的小路；宽度变了（转屏、缩放窗口）重新量
  useLayoutEffect(() => {
    const el = route.current;
    if (!el) return;
    const measure = () => {
      const c = routeCols(el.clientWidth, levels.length);
      if (c !== cols) return setCols(c);
      const box = (el.parentElement ?? el).getBoundingClientRect(); // 以外框为准，小路画在外框里
      const pts = [...el.querySelectorAll<HTMLElement>(".station")].map(
        (st) => {
          const r = st.getBoundingClientRect();
          return {
            x: r.left - box.left + r.width / 2,
            y: r.top - box.top + r.height / 2,
            r: r.width / 2,
          };
        },
      );
      setRoad({ w: box.width, h: box.height, pts });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [cols, levels.length]);
  return (
    <section className="panel path-panel">
      <div className="panel-head">
        <h3 className="eyebrow">{worlds[skin] ? worlds[skin].route + " · 课本单元" : skin === "pixel" ? "山谷地图 · 课本单元" : skin === "cafe" ? "集章小径 · 课本单元" : skin === "agent" ? "任务路线 · 课本单元" : skin === "delta" ? "战术地图 · 课本单元" : skin === "genshin" ? "冒险地图 · 课本单元" : skin === "fantasy" ? "浮岛航线 · 课本单元" : "学习路线 · 课本单元"}</h3>
        <span className="legend">
          <i className="lg-seen" /> 已学 <i className="lg-done" /> 已掌握
        </span>
      </div>
      <div className="route-wrap">
        {road && (
          <RouteRoad
            {...road}
            cols={cols}
            walked={levels.map((l) => l.seen > 0)}
          />
        )}
        <ol
          className="route"
          ref={route}
          style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}
        >
          {levels.map((l, i) => {
            const seen = l.seen / Math.max(1, l.total);
            const done = l.mastered / Math.max(1, l.total);
            // 蛇形排列：单数行从左往右，双数行从右往左，换行处正好在上一个单元的正下方
            const row = Math.floor(i / cols);
            const col = row % 2 ? cols - (i % cols) : (i % cols) + 1;
            return (
              <li
                key={l.name}
                className={`${i === start ? "is-start" : ""} ${l.seen ? "is-on" : ""}`}
                style={{ gridRow: row + 1, gridColumn: col }}
              >
                <button
                  onClick={() => setOpenUnit(i)}
                  aria-label={`${l.name}，已学 ${l.seen} / ${l.total}`}
                >
                  <span
                    className="station"
                    style={
                      { "--seen": seen, "--done": done } as React.CSSProperties
                    }
                  >
                    <b>{unitShort(l.name)}</b>
                  </span>
                  <span className="station-name">{l.name}</span>
                  <span className="station-count">
                    {l.seen}
                    <small>/{l.total}</small>
                  </span>
                  {i === start && <span className="station-flag">起点</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <UnitSheet index={openUnit} onClose={() => setOpenUnit(null)} />
    </section>
  );
}

interface RoadGeo {
  w: number;
  h: number;
  pts: { x: number; y: number; r: number }[];
}

/**
 * 单元之间的小路：圆点虚线、微微下垂，中间一个小箭头指向下一个单元；行尾从外侧绕一道弯折到下一行。
 * 只是装饰，点不了（点在路上什么也不会发生）；走过的路段（下一个单元已经开始学）用暖黄色。
 */
function RouteRoad({
  w,
  h,
  pts,
  cols,
  walked,
}: RoadGeo & { cols: number; walked: boolean[] }) {
  const cell = w / cols;
  const segs = pts.slice(1).map((b, k) => {
    const a = pts[k];
    let d: string;
    let arrow: string;
    if (Math.abs(a.y - b.y) < 4) {
      // 同一行：从左圆边到右圆边，中间往下垂一点
      const dir = Math.sign(b.x - a.x) || 1;
      const x1 = a.x + dir * (a.r + 10);
      const x2 = b.x - dir * (b.r + 10);
      const mx = (x1 + x2) / 2;
      d = `M ${x1} ${a.y} Q ${mx} ${a.y + 12} ${x2} ${b.y}`;
      const my = a.y + 6;
      arrow = `M ${mx - dir * 4} ${my - 5} L ${mx + dir * 3} ${my} L ${mx - dir * 4} ${my + 5}`;
    } else {
      // 换行：在行尾外侧画一道弯，从上一个单元绕到正下方的下一个单元
      const side = a.x > w / 2 ? 1 : -1;
      const room = Math.max(10, Math.min(44, cell / 2 - a.r - 4));
      const ax = a.x + side * (a.r + 6);
      const bx = b.x + side * (b.r + 6);
      const k1 = side * room * 1.35;
      d = `M ${ax} ${a.y} C ${ax + k1} ${a.y}, ${bx + k1} ${b.y}, ${bx} ${b.y}`;
      const tx = ax + side * room;
      const ty = (a.y + b.y) / 2;
      arrow = `M ${tx - 5} ${ty - 4} L ${tx} ${ty + 3} L ${tx + 5} ${ty - 4}`;
    }
    return { d, arrow, on: walked[k + 1] };
  });
  return (
    <svg
      className="route-road"
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
    >
      {segs.map((s, i) => (
        <g key={i} className={s.on ? "is-walked" : ""}>
          <path className="road-hit" d={s.d} />
          <path className="road-dots" d={s.d} />
          <path className="road-arrow" d={s.arrow} />
        </g>
      ))}
    </svg>
  );
}

function Topics() {
  const atlas = useAtlas();
  const skin = useStore((s) => s.progress.game.skin);
  const counts = useMemo(() => {
    const c = new Array(atlas.topics.length).fill(0);
    atlas.words.forEach((w) => c[w.topic]++);
    return c;
  }, [atlas]);
  return (
    <section className="topics-panel">
      <div className="panel-head">
        <h3 className="eyebrow">按词的类型浏览</h3>
        <button className="link" onClick={() => go({ page: "atlas" })}>
          打开图鉴
        </button>
      </div>
      <ul className="topic-tiles">
        {atlas.topics.map(([key, name], i) => (
          <li key={key}>
            <button
              onClick={() => go({ page: "atlas", topic: key, view: "grid" })}
            >
              <img
                key={`${skin}-${key}`}
                src={brandImg(skin, `topic-${key}`)}
                alt=""
                loading="lazy"
                onError={(e) => fallbackBrandImg(e, `topic-${key}`)}
              />
              <span>
                <b>{name}</b>
                <small>{counts[i]} 个词</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
