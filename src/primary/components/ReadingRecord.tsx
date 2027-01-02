import { ProgressRail } from "../../ui/ProgressRail";
import { pageStatus } from "../progress";
import { pagePlayAllClips, primaryStreak, type PrimaryBook, type PrimaryProgress } from "../types";

export function ReadingRecord({ book, progress, today, pageId, onRead, onStickers }: {
  book: PrimaryBook;
  progress: PrimaryProgress;
  today: string;
  pageId: string;
  onRead: (id: string) => void;
  onStickers: () => void;
}) {
  const current = book.pages.find(p => p.id === pageId) ?? book.pages[0];
  const pages = book.pages.filter(p => pagePlayAllClips(p).length);
  const status = new Map(pages.map(p => [p, pageStatus(progress, book.id, [p])]));
  const finished = pages.filter(p => status.get(p) === "已听完").length;
  const sum = (kind: string) => Object.values(progress.counts).reduce((n, device) =>
    n + Object.entries(device).reduce((t, [key, value]) => key.startsWith(book.id + ":" + kind + ":") ? t + value : t, 0), 0);
  return (
    <>
      <dl className="stat-strip">
        <div><dt>连续学习</dt><dd>{primaryStreak(progress, today)}<small>天</small></dd></div>
        <div><dt>已听完</dt><dd>{finished}<small>页</small></dd></div>
        <div><dt>听读词句</dt><dd>{sum("listens")}<small>次</small></dd></div>
        <div><dt>跟读练习</dt><dd>{sum("echoes")}<small>次</small></dd></div>
        <div><dt>学习时长</dt><dd>{Math.round(sum("time") / 60)}<small>分钟</small></dd></div>
      </dl>
      <section className="p-card">
        <div className="p-section-head">
          <h2 className="p-section-title">课文进度</h2>
          <span className="p-badge-pill is-ok">已听完 {finished} / {pages.length} 页</span>
        </div>
        <div className="p-section-head">
          <b>{current.pageNo ? `第 ${current.pageNo} 页 · ` : ""}{current.title}</b>
          <button className="btn btn-primary btn-sm" onClick={() => onRead(current.id)}>继续点读</button>
        </div>
        <div className="p-progress-grid">
          {book.units.filter(u => u.ready).map(u => {
            const part = pages.filter(p => p.unitId === u.id);
            if (!part.length) return null;
            const done = part.filter(p => status.get(p) === "已听完").length;
            const next = part.find(p => status.get(p) !== "已听完") ?? part[0];
            const started = part.some(p => status.get(p) === "学习中");
            const name = u.number ? `Unit ${u.number} · ${u.zh}` : u.zh;
            return (
              <button key={u.id} className={`p-unit-progress${current.unitId === u.id ? " is-current" : ""}`}
                onClick={() => onRead(next.id)}>
                <span>{name}</span>
                <small>{started ? "学习中 · " : ""}{done} / {part.length} 页 ›</small>
                <ProgressRail className="reading-rail" label={name} value={done} total={part.length} />
              </button>
            );
          })}
        </div>
        <small className="muted">每页的词句都听过才算听完。点单元可跳到第一张没听完的书页。</small>
      </section>
      <section className="p-card p-section-head">
        <b>累计点亮 {progress.totalStars} 颗星星</b>
        <button className="btn btn-ghost btn-sm" onClick={onStickers}>单元贴纸 · {progress.stickers.length} 张 ›</button>
      </section>
    </>
  );
}
