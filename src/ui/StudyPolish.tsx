import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import { useRef } from "react";
import "../styles/study-polish.css";

export interface StudyChoice<T extends string | number> { value: T; label: ReactNode; ariaLabel?: string }

/** An actual selected option, not decorative navigation. Selection and data
 *  remain owned by the caller (practice source, playback speed, etc.). */
export function StudySegmented<T extends string | number>({ choices, value, onChange, label, wrap = false }: {
  choices: StudyChoice<T>[]; value: T; onChange: (v: T) => void; label: string; wrap?: boolean;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(0, choices.findIndex(c => c.value === value));
  const handleKey = (event: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const key = event.key;
    let next = i;
    if (key === "Home") next = 0;
    else if (key === "End") next = choices.length - 1;
    else if (key === "ArrowRight" || key === "ArrowDown") next = (i + 1) % choices.length;
    else if (key === "ArrowLeft" || key === "ArrowUp") next = (i + choices.length - 1) % choices.length;
    else return;
    event.preventDefault();
    refs.current[next]?.focus();
    onChange(choices[next].value);
  };
  return <div className={"study-segmented" + (wrap ? " study-segmented-wrap" : "")} role="group" aria-label={label}
    style={{ "--study-count": choices.length, "--study-index": index, "--study-col": index % 2, "--study-row": Math.floor(index / 2) } as CSSProperties}>
    <span className="study-segment-thumb" aria-hidden="true" />
    {choices.map((c, i) => <button key={c.value} type="button" className={c.value === value ? "is-on" : ""} ref={el => { refs.current[i] = el; }}
      aria-pressed={value === c.value} aria-label={c.ariaLabel}
      onClick={() => onChange(c.value)} onKeyDown={event => handleKey(event, i)}>{c.label}</button>)}
  </div>;
}

export function StudyProgress({ value, total, label, caption }: { value: number; total: number; label: string; caption: ReactNode }) {
  const ratio = total > 0 ? Math.max(0, Math.min(1, value / total)) : 0;
  return <div className="study-progress">
    <div className="study-progress-caption"><span>{label}</span><strong>{caption}</strong></div>
    <div className="study-progress-rail" role="progressbar" aria-label={label}
      aria-valuemin={0} aria-valuemax={Math.max(1, total)} aria-valuenow={Math.max(0, Math.min(Math.max(1, total), value))}>
      <span style={{ transform: `scaleX(${ratio})` }} />
    </div>
  </div>;
}
