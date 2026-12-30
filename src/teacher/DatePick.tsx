import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

/* 选考试日期：浏览器自带的日历弹窗太小、改不了大小（老师要求做大），自己画一个大格子日历。
   值和 <input type="date"> 一样是 "2026-10-30"。 */

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
/** 按北京时间算「今天」，往前推 back 天 */
const dayStr = (back = 0) =>
  new Date(Date.now() + 8 * 3600 * 1000 - back * 864e5)
    .toISOString()
    .slice(0, 10);

export function DatePick({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [y0, m0] = (value || dayStr()).split("-").map(Number);
  const [view, setView] = useState({ y: y0, m: m0 - 1 });
  const first = new Date(view.y, view.m, 1).getDay();
  const days = new Date(view.y, view.m + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array<null>(first).fill(null),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ];
  const shift = (k: number) =>
    setView(({ y, m }) => {
      const d = new Date(y, m + k, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  const [vy, vm, vd] = value.split("-").map(Number);
  const week = value ? WEEK[new Date(vy, vm - 1, vd).getDay()] : "";
  const today = dayStr();

  return (
    <div className="date-pick">
      <div className="date-pick-row">
        <button
          type="button"
          className="date-pick-value"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {value ? `${vy} 年 ${vm} 月 ${vd} 日 · 星期${week}` : "选日期"}
        </button>
        {[
          ["今天", dayStr()],
          ["昨天", dayStr(1)],
        ].map(([label, v]) => (
          <button
            key={label}
            type="button"
            className={`btn btn-sm ${value === v ? "btn-sage" : "btn-ghost"}`}
            onClick={() => {
              onChange(v);
              setOpen(false);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {open && (
        <div className="date-cal" role="dialog" aria-label="选考试日期">
          <div className="date-cal-head">
            <button type="button" onClick={() => shift(-1)} aria-label="上个月">
              <ChevronLeft size={24} />
            </button>
            <b>
              {view.y} 年 {view.m + 1} 月
            </b>
            <button type="button" onClick={() => shift(1)} aria-label="下个月">
              <ChevronRight size={24} />
            </button>
          </div>
          <div className="date-cal-grid">
            {WEEK.map((w) => (
              <span key={w} className="date-cal-week">
                {w}
              </span>
            ))}
            {cells.map((d, i) => {
              if (!d) return <span key={`e${i}`} />;
              const v = iso(view.y, view.m, d);
              return (
                <button
                  key={v}
                  type="button"
                  className={`${v === value ? "is-on" : ""} ${v === today ? "is-today" : ""}`}
                  onClick={() => {
                    onChange(v);
                    setOpen(false);
                  }}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
