import { Check, ChevronRight, Drama, Eraser, Headphones, LogOut, Mic, Pointer, Volume2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { clipStats, pageStatus, total } from "../progress";
import { primaryAudio } from "../audio";
import {
  DAILY_TASKS,
  getDayRecord,
  pageFindItems,
  pageRoles,
  pagePracticeLines,
  primaryStreak,
  type PlayMode,
  type PrimaryBook,
  type PrimaryClip,
  type PrimaryProgress,
} from "../types";

const icons = { read: Pointer, find: Headphones, role: Drama, shadow: Mic, eraser: Eraser };

interface ParentGuideProps {
  book: PrimaryBook;
  progress: PrimaryProgress;
  today: string;
  studentName: string;
  lastJuniorName: string;
  onStartTask: (pageId: string, mode: PlayMode, clip?: string) => void;
  onOpenBookPicker: () => void;
  onSwitchJunior: () => void;
  onLogout?: () => void;
}

export function ParentGuide({
  book,
  progress,
  today,
  studentName,
  lastJuniorName,
  onStartTask,
  onOpenBookPicker,
  onSwitchJunior,
  onLogout,
}: ParentGuideProps) {
  const sections = book.units.filter(u => u.ready);
  const rec = getDayRecord(progress, today);
  const streak = primaryStreak(progress, today);
  const doneToday = (id: string) => !!rec.bookTasks?.includes(book.id + ":" + id);
  const doneCount = DAILY_TASKS.filter(t => doneToday(t.id)).length;
  const remainMins = DAILY_TASKS.filter((t) => !doneToday(t.id)).reduce((s, t) => s + t.minutes, 0);

  useEffect(() => {
    return () => {
      primaryAudio.stop();
    };
  }, []);

  const clipMap = useMemo(() => {
    const map = new Map<string, { clip: PrimaryClip; pageNo: number; pageId: string }>();
    for (const p of book.pages) {
      for (const c of p.clips) {
        map.set(c.id, { clip: c, pageNo: p.pageNo, pageId: p.id });
      }
    }
    return map;
  }, [book]);

  const watchList = useMemo(() => {
    return Array.from(clipMap, ([id, meta]) => {
        const { errs, taps } = clipStats(progress, book.id, id);
        const score = errs * 4 + (taps >= 3 ? taps : 0);
        return score > 0 ? { ...meta, errs, taps, score } : null;
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  }, [clipMap, book.id, progress]);

  const count = (key: string) => total(progress, book.id + ":" + key);
  const seconds = count("time:" + today);
  const pagesToday = book.pages.filter(p => rec.pages.includes(book.id + ":" + p.id)).map(p => p.pageNo);
  const pageLabel = (n: number) => n ? `第 ${n} 页` : "目录";
  const lastPage = book.pages.find((p) => p.id === (progress.marks[book.id]?.page ?? (progress.lastBook === book.id ? progress.lastPage : undefined))) ?? book.pages.find(p => p.pageNo === 4) ?? book.pages[2] ?? book.pages[0];
  const unit = book.units.find(u => u.id === lastPage.unitId) ?? book.units[0];
  const [logUnit, setLogUnit] = useState(unit.id);
  const tasks = DAILY_TASKS.map(task => {
    const all = book.pages.filter(page => {
      if (task.id === "find") return new Set(pageFindItems(page).map(c => c.findAs ?? c.text)).size >= 2;
      if (task.id === "role") return pageRoles(page).length >= 2;
      if (task.id === "read") return true;
      return pagePracticeLines(page).length > 0;
    });
    const here = all.filter(p => p.unitId === lastPage.unitId);
    const available = here.length ? here : all;
    const savedAt = (id: string) => progress.steps[book.id + ":" + id + ":" + task.id]?.at ?? 0;
    const recent = available.filter(p => savedAt(p.id)).sort((a,b) => savedAt(b.id) - savedAt(a.id))[0];
    const page = recent ?? available.find(p => p.id === lastPage.id) ?? available[0];
    return { ...task, page, done: doneToday(task.id) };
  }).sort((a, b) => Number(a.done) - Number(b.done));
  const items = Array.from(clipMap.values()).filter(x => x.clip.kind === "item" && x.clip.box);
  const currentItems = items.filter(x => x.pageId.startsWith(unit.id + "-"));
  const review = watchList.length ? watchList : (currentItems.length ? currentItems : items)
    .sort((a, b) => Number(b.pageId === lastPage.id) - Number(a.pageId === lastPage.id))
    .slice(0, 3).map(item => ({ ...item, taps: 0, errs: 0 }));

  return (
    <div className="p-parent-grid">
      <header className="p-card p-today">
        <svg className="p-daylight" viewBox="0 0 128 104" aria-hidden="true">
          <g fill="none" stroke="#f5b755" strokeWidth="4" strokeLinecap="round">
            <path d="M63 5v8M24 27l7 5M101 27l-7 5M41 10l4 7M85 10l-4 7M17 49h7M110 49h-7"/>
          </g>
          <circle cx="63" cy="51" r="31" fill="#ffcd67"/>
          <path d="M51 43v4m24-4v4m-17 2q5 6 10 0" stroke="#724027" strokeLinecap="round" strokeWidth="3" fill="none"/>
          <path d="M42 51h5m32 0h5" stroke="#f68d52" strokeWidth="5" strokeLinecap="round"/>
          <path fill="#276e65" d="M6 60Q36 55 64 71Q94 55 122 60L116 93Q86 89 64 101Q42 89 12 93Z"/>
          <path fill="#90cdb7" d="M11 55Q42 52 64 67Q86 52 117 55L112 88Q85 85 64 97Q43 85 16 88Z"/>
          <path fill="#fffefa" stroke="#75bca7" strokeWidth="2" d="M18 49Q44 49 64 65Q84 49 110 49L106 83Q85 81 64 96Q43 81 22 83Z"/>
          <path fill="none" stroke="#95c7b5" strokeWidth="2" d="M64 65v30M29 61q14 1 25 9M30 70q14 1 23 7M98 61q-14 1-25 9M97 70q-14 1-23 7"/>
          <path fill="#ef7741" d="M92 57l9-2-3 17-4-4-5 5Z"/>
        </svg>
        <div>
          <h1>今日陪学</h1>
          <span>{pagesToday.length ? pagesToday.length > 6 ? `已学 ${pagesToday.length} 页` : "已学" + pagesToday.map(pageLabel).join("、") : unit.number ? `第${unit.number}单元 · ${unit.title}` : unit.zh}
            {streak > 0 && " · 连续学习 " + streak + " 天"}</span>
        </div>
        <div className="p-totals">
          <span><b>{count("listens:" + today)}</b> 段<span>听完</span></span>
          <span><b>{count("echoes:" + today)}</b> 次<span>跟读</span></span>
          <span title="按连续操作估算">{seconds > 0 && "约 "}<b>{seconds < 60 ? seconds : Math.round(seconds / 60)}</b> {seconds < 60 ? "秒" : "分钟"}<span>互动时长</span></span>
        </div>
      </header>

      <section className="p-card p-plan">
        <div className="p-section-head">
          <h2 className="p-section-title">{remainMins ? "一起练一练" : "今天都完成了"}</h2>
          <span className="p-badge-pill is-ok">已完成 {doneCount} / {tasks.length}</span>
        </div>
        <div className="p-track" aria-hidden="true">
          {tasks.map((task, i) => <i key={task.id} className={i < doneCount ? "filled" : ""} />)}
        </div>
        <div>
          {tasks.map(({ id, page, title, desc, done }, i) => {
            if (!page) return null;
            const Icon = done ? Check : icons[id];
            const next = !done && i === 0;
            return (
              <button key={id} data-task={id} className={`p-task-row ${done ? "is-done" : next ? "is-next" : ""}`}
                onClick={() => onStartTask(page.id, id)}>
                <span className="p-task-icon"><Icon size={20}/></span>
                <span className="p-task-text">
                  <strong>{title}</strong><small>{pageLabel(page.pageNo)}</small>
                  {!done && <span>{desc}</span>}
                </span>
                {next ? <b>开始</b> : done ? <small>再练一次</small> : <ChevronRight size={17}/>}
              </button>
            );
          })}
        </div>
        {remainMins > 0 && <small>每项约 2 分钟，今天还剩约 {remainMins} 分钟</small>}
      </section>

      <div className="p-home">
        <section className="p-card p-review">
          <h2 className="p-section-title">{watchList.length ? "值得再听一遍" : "一起听一听"}</h2>
          <small>点词句回到课本，点喇叭听慢速朗读</small>
          <div>
            {review.map(({ clip, pageId, pageNo, errs, taps }) => (
              <div key={clip.id} className="p-watch-row">
                <button className="p-watch-word" onClick={() => onStartTask(pageId, "read", clip.id)}>
                  <span className="p-line-en">{clip.text}</span>
                  <span className="p-line-zh">{clip.zh} · {pageLabel(pageNo)}</span>
                  {(errs > 0 || taps >= 3) && <small>
                    {[errs > 0 && "找图错 " + errs + " 次", taps >= 3 && "点读 " + taps + " 次"].filter(Boolean).join(" · ")}
                  </small>}
                </button>
                <button className="p-listen" aria-label={`慢速${clip.supplement ? "补读" : "原声"} ${clip.text}`}
                  onClick={() => void primaryAudio.playClip(clip, 0.85)}>
                  <Volume2 size={19} />
                </button>
              </div>
            ))}
          </div>
        </section>
        <section className="p-card p-study-log">
          <details>
            <summary>{sections.length > 1 ? "全册" : `第${unit.number}单元`}逐页记录</summary>
            {sections.length > 1 && (
              <select className="pb-section-picker" aria-label="查看单元记录" value={logUnit} onChange={e => setLogUnit(e.target.value)}>
                {sections.map(u => <option key={u.id} value={u.id}>{u.number ? `Unit ${u.number} · ${u.zh}` : u.zh}</option>)}
              </select>
            )}
            {book.pages.filter(page => page.unitId === logUnit).map(page => {
              const sum = (kind: string) => page.clips.reduce((n,c) => n + count(kind + ":" + c.id), 0);
              const roles = page.clips.filter(c => c.role && count("role:" + c.id))
                .map(c => c.role + " " + count("role:" + c.id) + " 次");
              const level = [4,3,2].find(n => count("level:" + page.id + "-" + n));
              const wrong = page.clips.reduce((n,c) => n + clipStats(progress, book.id, c.id).errs, 0);
              const right = sum("right");
              return <button key={page.id} onClick={() => onStartTask(page.id, "read")}>
                <b>{page.pageNo > 0 ? `第 ${page.pageNo} 页 · ` : ""}{page.title}</b> <span>{pageStatus(progress, book.id, [page])} ›</span>
                <small>{[
                  count("sequence:" + page.id) ? "整页连读 " + count("sequence:" + page.id) + " 次" : "",
                  right + wrong ? "找图答对 " + right + " 次，答错 " + wrong + " 次" : "",
                  ...roles, sum("shadow") ? "跟读 " + sum("shadow") + " 次" : "",
                  level ? "背诵完成第 " + level + " 关" : "",
                ].filter(Boolean).join(" · ")}</small>
              </button>;
            })}
          </details>
        </section>

        {onLogout && <details className="p-card p-study-log">
          <summary>账号与学段管理</summary>
          <p style={{ margin: 0, fontSize: 13.5, color: "var(--p-ink-2)" }}>
            当前账号：<b>{studentName}</b>。小学与初中共用同一个账号，学习记录自动保存；跟读录音仅留在本机，不产生额外费用。
          </p>
          <div className="p-chip-row">
            <button className="p-btn p-btn-soft p-btn-sm" onClick={onOpenBookPicker}>
              选择小学年级课本
            </button>
            <button className="p-btn p-btn-soft p-btn-sm" onClick={onSwitchJunior}>
              切换回初中（{lastJuniorName}）
            </button>
            <button className="p-btn p-btn-soft p-btn-sm" onClick={onLogout}>
              <LogOut size={14} /> 退出登录
            </button>
          </div>
        </details>}
      </div>
    </div>
  );
}
