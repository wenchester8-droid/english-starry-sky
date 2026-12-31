import { HugeBookOpen } from "../../ui/HugeStudyIcons";
import { useState, type PointerEvent } from "react";
import type { PrimaryPage, PrimaryUnit } from "../types";

export function pageLabel([left, right]: PrimaryPage[]) {
  if (!left.pageNo) return right ? "目录与人物" : "目录";
  return right ? `第 ${left.pageNo}–${right.pageNo} 页` : `第 ${left.pageNo} 页`;
}

export function PageSlider({ spreads, current, units, onJump, onContents }: {
  spreads: PrimaryPage[][];
  current: number;
  units: PrimaryUnit[];
  onJump: (id: string) => void;
  onContents: () => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const last = spreads.length - 1;
  const value = drag ?? current;
  const preview = drag ?? hover;
  const percent = (i: number) => 100 * i / Math.max(1, last) + "%";
  const point = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left - 9) / (rect.width - 18);
    return Math.round(Math.max(0, Math.min(1, ratio)) * last);
  };
  const jump = (i: number) => {
    setHover(null);
    setDrag(null);
    if (i !== current && spreads[i]) onJump(spreads[i][0].id);
  };
  const label = (i: number) => {
    const unit = units.find(u => u.id === spreads[i][0].unitId);
    return [unit?.number ? "Unit " + unit.number : unit?.zh, pageLabel(spreads[i])].join(" · ");
  };

  return (
    <div className="pb-pager">
      <button className="pb-toc" onClick={onContents} aria-haspopup="dialog" title="打开全册目录">
        <HugeBookOpen size={16} />目录
      </button>
      <div className="pb-scrub"
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrag(point(e));
        }}
        onPointerMove={e => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) setDrag(point(e));
          else if (e.pointerType === "mouse") setHover(point(e));
        }}
        onPointerLeave={() => setHover(null)}
        onPointerCancel={() => { setDrag(null); setHover(null); }}
        onPointerUp={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) jump(point(e)); }}
      >
        <div className="pb-track" aria-hidden="true">
          <span style={{ width: percent(value) }} />
          {spreads.map(([page], i) => i > 0 && page.unitId !== spreads[i - 1][0].unitId
            ? <i key={page.id} style={{ left: percent(i) }} /> : null)}
          {preview !== null && <b style={{ left: percent(preview) }}>{label(preview)}</b>}
        </div>
        <input type="range" aria-label="全册跳页" min={0} max={last} value={value} aria-valuetext={label(value)}
          onChange={e => jump(e.currentTarget.valueAsNumber)}
        />
      </div>
      <button className="pb-page-number" onClick={onContents} aria-haspopup="dialog" title="打开全册目录">
        {pageLabel(spreads[value])}
      </button>
    </div>
  );
}
