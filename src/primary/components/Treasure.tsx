import { Drama, Eraser, Headphones, Mic, Pointer, Star } from "lucide-react";
import { STICKER_TASK_THRESHOLD, getDayRecord, type PlayMode, type PrimaryBook, type PrimaryProgress } from "../types";

interface TreasureProps {
  book: PrimaryBook;
  currentUnit?: string;
  progress: PrimaryProgress;
  today: string;
  onStartUnit: (pageId: string, mode?: PlayMode) => void;
}

const stops = [
  ["read", 2, "打个招呼", Pointer],
  ["find", 3, "听音找图", Headphones],
  ["role", 5, "一起演", Drama],
  ["shadow", 6, "跟着读", Mic],
  ["eraser", 7, "盖住背", Eraser],
] as const;

export function Treasure({ book, currentUnit, progress, today, onStartUnit }: TreasureProps) {
  const rec = getDayRecord(progress, today);
  const unit = book.units.find(u => u.id === currentUnit && u.number) ?? book.units.find(u => u.ready && u.number)!;
  const pages = book.pages.filter(p => p.unitId === unit.id);
  const count = progress.unitTasks[`${book.id}:${unit.id}`]?.length ?? 0;
  const unlocked = progress.stickers.includes(unit.sticker.id);
  return (
    <section className="pb-map">
      <header>
        <div>
          <small>UNIT {unit.number}　/　{unit.title}</small>
          <h1>{unit.number === 1 ? "交朋友" : unit.zh}，集星星</h1>
        </div>
        <strong><Star size={18} fill="#ffc343" color="#bc6d00" /> 今天 {rec.stars} / 5</strong>
      </header>
      <div className="pb-land">
        <svg viewBox="0 0 1000 400" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <g id="pb-tree"><path d="M0 0v-46" stroke="#83614a" strokeWidth="7"/><path d="M-21-21Q-15-76 0-80Q15-76 21-21Z" fill="#479274"/><path d="M0-80Q14-76 21-21H0Z" fill="#308268"/></g>
            <path id="pb-cloud" d="M0 0q-18-24 14-29q20-55 62-8q25-9 30 13q25 3 14 24Z" fill="#fffdf4"/>
          </defs>
          <circle cx="850" cy="76" r="43" fill="#ffca65" stroke="#fff8d9" strokeWidth="9"/>
          <use href="#pb-cloud" x="90" y="75"/><use href="#pb-cloud" x="735" y="108"/>
          <path d="M0 150Q146 54 342 130T685 142T1000 92V400H0" fill="#a0d2b6"/>
          <path d="M0 129Q194 213 444 127T1000 210V400H0" fill="#cfe2a3"/>
          <path d="M0 262Q236 118 509 225T1000 242V400H0" fill="#b4d38e"/>
          <path d="M0 288Q236 171 492 255T1000 255V400H0" fill="#a3c983"/>
          <path d="M1000 325Q700 263 611 329T224 334T0 359" stroke="#88cccf" strokeWidth="49" fill="none"/>
          <path d="M0 375Q210 329 357 380T778 357T1000 369V400H0" fill="#79ae75"/>
          <use href="#pb-tree" x="38" y="211"/><use href="#pb-tree" x="194" y="328"/>
          <use href="#pb-tree" x="231" y="342"/><use href="#pb-tree" x="592" y="317"/>
          <use href="#pb-tree" x="816" y="270"/><use href="#pb-tree" x="959" y="322"/>
          <g className="pb-trail" fill="none" strokeLinecap="round">
            <path id="pb-way" d="M115 238C208 238 180 112 306 112S390 238 500 238S588 112 694 112S784 238 885 238"/>
            <use href="#pb-way" stroke="#fff0ca" strokeWidth="30"/>
            <use href="#pb-way" stroke="#d4a057" strokeWidth="4" strokeDasharray="6 12"/>
          </g>
        </svg>
        {stops.map(([mode, index, title, Icon], i) => {
          const done = progress.unitTasks[`${book.id}:${unit.id}`]?.includes(mode);
          const page = pages[index];
          const label = mode === "read" && unit.number > 1 ? "点读课文" : title;
          return <button key={mode} className={`pb-stop ${done ? "is-done" : ""}`}
            onClick={() => onStartUnit(page.id, mode)} aria-label={`第${page.pageNo}页 ${label}${done ? " 已完成" : ""}`}>
            <span>{done ? <Star size={30} fill="#fff5c5" /> : <Icon size={29} />}</span>
            <b>{i + 1} · {label}</b>
          </button>;
        })}
      </div>
      <footer>
        <span className={unlocked ? "is-earned" : ""}>{unit.sticker.emoji}</span>
        <div><strong>{unit.sticker.name}</strong>
          <p>{unlocked ? "贴纸已解锁！点地图上的图标可以再玩一次。" :
            `任选 ${STICKER_TASK_THRESHOLD} 个不同的挑战就能拿到贴纸，还差 ${STICKER_TASK_THRESHOLD - count} 个。`}</p>
        </div>
      </footer>
    </section>
  );
}
