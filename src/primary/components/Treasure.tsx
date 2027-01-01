import { BookOpen, Headphones, Drama, Mic, Eraser, Check, Star, Award } from "lucide-react";
import { STICKER_TASK_THRESHOLD, getDayRecord, type PlayMode, type PrimaryBook, type PrimaryProgress } from "../types";

import { supportsTask } from "../study/vocabulary";

interface TreasureProps {
  skin?: string;
  book: PrimaryBook;
  currentUnit?: string;
  progress: PrimaryProgress;
  today: string;
  onStartUnit: (pageId: string, mode?: PlayMode) => void;
}

const icons = { read: BookOpen, find: Headphones, role: Drama, shadow: Mic, eraser: Eraser };
const stops = [
  ["read", 2, "课本点读"],
  ["find", 3, "听音找图"],
  ["role", 5, "角色扮演"],
  ["shadow", 6, "跟着读"],
  ["eraser", 7, "盖住背"],
] as const;

export function Treasure({ skin, book, currentUnit, progress, today, onStartUnit }: TreasureProps) {
  const themed = skin && skin !== "base";
  const rec = getDayRecord(progress, today);
  const unit = book.units.find(u => u.id === currentUnit && u.number) ?? book.units.find(u => u.ready && u.number)!;
  const pages = book.pages.filter(p => p.unitId === unit.id);
  const completed = progress.unitTasks[`${book.id}:${unit.id}`] ?? [];
  const unlocked = progress.stickers.includes(unit.sticker.id);
  return (
    <section className="pb-map">
      <div className="pb-land">
        <header>
          <div>
            <small>UNIT {unit.number}　·　{unit.title}</small>
            <h1>{unit.zh}</h1>
          </div>
          <strong><Star size={19} fill="#ffcf50" color="#fff0a6" /> 今日 {rec.stars} / 5</strong>
        </header>
        <svg viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">
          <path d="M115 190C210 180 198 300 305 300S405 160 500 160S600 260 685 260S744 374 867 374"/>
        </svg>
        <svg viewBox="0 0 350 500" preserveAspectRatio="none" aria-hidden="true">
          <path d={skin === "frozen" || skin === "mixue"
            ? "M82 140Q175 95 268 140C320 64 32 58 32 187Q32 255 82 270Q175 360 268 270Q315 367 175 400"
            : "M82 140Q175 95 268 140C340 240 40 160 82 270Q175 240 268 270Q315 367 175 400"}/>
        </svg>
        {stops.map(([mode, index, label], i) => {
          const Icon = icons[mode];
          const done = completed.includes(mode);
          const page = pages[index] && supportsTask(pages[index], mode) ? pages[index] : pages.find(p => supportsTask(p, mode));
          if (!page) return null;
          return <button key={mode} className={`pb-stop pb-stop-${mode} ${done ? "is-done" : ""}`}
            onClick={() => onStartUnit(page.id, mode)} aria-label={`第${page.pageNo}页 ${label}${done ? " 已完成" : ""}`}>
            {themed ? <span className="quest-icon" aria-hidden="true"><Icon size={35} /></span>
              : <img src={`/quest/${mode}.webp`} alt="" />}
            <b>{done ? <Check size={16} strokeWidth={3}/> : i + 1} {label}</b>
          </button>;
        })}
      </div>
      <footer>
        {themed ? <Award size={36} aria-hidden="true" /> : <img src="/quest/trophy.webp" alt="" />}
        <div><strong>{unit.sticker.name}</strong>
          <p>{unlocked ? "已解锁，继续挑战吧！" : `任选 ${STICKER_TASK_THRESHOLD} 项挑战，赢取单元贴纸`}</p>
        </div>
        <span>{Array.from({ length: STICKER_TASK_THRESHOLD }, (_, i) =>
          <Star key={i} fill={unlocked || i < completed.length ? "#ffc84d" : "none"} aria-hidden="true" />)}
          {unlocked ? "已获得" : `${completed.length} / ${STICKER_TASK_THRESHOLD}`}
        </span>
      </footer>
    </section>
  );
}
