import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { playFile } from "../../lib/sound";
import { store } from "../../store/store";
import type { PrimaryPage } from "../types";

type Direction = 1 | -1;
interface Turn {
  direction: Direction;
  target: PrimaryPage;
  front: string;
  back?: string;
  underneath: string;
}

/** 以右页为坐标系，沿斜折线反射纸背。上一页只需镜像同一套几何。 */
function fold(sheet: HTMLElement, progress: number) {
  const w = sheet.clientWidth;
  const h = sheet.clientHeight;
  if (!w || !h) return;
  const lift = Math.sin(Math.PI * progress);
  const top = w * (1 - progress + lift * 0.125);
  const bottom = w * (1 - progress - lift * 0.18);
  const slope = (top - bottom) / h;
  const a = 2 * Math.atan(slope);
  const x = 2 * top / (1 + slope * slope) - w * Math.cos(a);
  const y = (top - w) * Math.sin(a);
  const style = sheet.style;
  style.setProperty("--fold-top", top + "px");
  style.setProperty("--fold-bottom", bottom + "px");
  style.setProperty("--fold-back", `translate(${x}px,${y}px) rotate(${a}rad)`);
  style.setProperty("--fold-angle", Math.atan(slope) + "rad");
  style.setProperty("--lift", String(lift));
}

export function usePageTurn(
  current: PrimaryPage[],
  previous: PrimaryPage[],
  next: PrimaryPage[],
  beforeTurn: () => void,
  onPage: (id: string) => void,
  enabled: boolean,
) {
  const [turn, setTurn] = useState<Turn | null>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const progress = useRef(0);
  const drag = useRef<{ id: number; x: number; y: number; width: number; time: number } | null>(null);
  const moved = useRef(false);
  const active = useRef<Turn | null>(null);
  const key = current.map((p) => p.id).join("+");
  useLayoutEffect(() => {
    if (sheet.current) fold(sheet.current, progress.current);
  }, [turn]);
  useLayoutEffect(() => {
    setTurn(null);
    active.current = drag.current = null;
    frame.current = 0;
    return () => cancelAnimationFrame(frame.current);
  }, [key, enabled]);

  function begin(direction: Direction) {
    const pages = direction === 1 ? next : previous;
    if (!enabled || !pages.length || active.current) return;
    beforeTurn();
    const t = {
      direction,
      target: pages[0],
      front: current[direction === 1 ? current.length - 1 : 0].image,
      back: pages.length === 2 ? pages[direction === 1 ? 0 : 1].image : undefined,
      underneath: pages[direction === 1 ? pages.length - 1 : 0].image,
    };
    progress.current = 0;
    active.current = t;
    setTurn(t);
    return t;
  }

  function settle(commit: boolean) {
    const t = active.current;
    if (!t || frame.current) return;
    if (commit && store.get().settings.sfx) void playFile("page.mp3", 0.55);
    const start = performance.now();
    const from = progress.current;
    const distance = Number(commit) - from;
    const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 520 * Math.sqrt(Math.abs(distance));
    const animate = (now: number) => {
      const f = duration ? Math.max(0, Math.min(1, (now - start) / duration)) : 1;
      const ease = from ? 1 - (1 - f) ** 3 : f * f * (3 - 2 * f);
      if (sheet.current) fold(sheet.current, from + distance * ease);
      if (f < 1) {
        frame.current = requestAnimationFrame(animate);
        return;
      }
      frame.current = 0;
      active.current = null;
      setTurn(null);
      if (commit) onPage(t.target.id);
    };
    frame.current = requestAnimationFrame(animate);
  }

  const step = (d: Direction) => {
    if (begin(d)) settle(true);
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!enabled || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (document.querySelector("dialog[open], .pb-sheet-mask, .book-switch-pop, .pb-play-pop")) return;
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest("input, textarea, select, [role=slider]"))) return;
      const back = event.key === "ArrowLeft" || event.key === "ArrowUp";
      if (!back && event.key !== "ArrowRight" && event.key !== "ArrowDown") return;
      event.preventDefault();
      if (!event.repeat) step(back ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const handlers = {
    onPointerDown(e: PointerEvent<HTMLDivElement>) {
      if (!enabled || !e.isPrimary || e.button !== 0 || active.current) return;
      moved.current = false;
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, width: e.currentTarget.clientWidth / current.length };
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>) {
      const start = drag.current;
      if (!start || start.id !== e.pointerId) return;
      const dx = start.x - e.clientX;
      if (!active.current) {
        if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(start.y - e.clientY)) return;
        moved.current = true;
        if (!begin(dx > 0 ? 1 : -1)) return;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      const distance = dx * active.current!.direction;
      progress.current = Math.max(0, Math.min(1, distance / (start.width * 1.35)));
      if (sheet.current) fold(sheet.current, progress.current);
    },
    onPointerUp(e: PointerEvent<HTMLDivElement>) {
      const start = drag.current;
      if (start?.id !== e.pointerId) return;
      drag.current = null;
      if (!active.current) return;
      const dx = (start.x - e.clientX) * active.current.direction;
      settle(dx > start.width * 0.29 || (dx > 38 && e.timeStamp - start.time < 370));
    },
    onPointerCancel() {
      drag.current = null;
      settle(false);
    },
    onClickCapture(e: React.MouseEvent) {
      if (e.detail && moved.current) e.stopPropagation();
    },
  };
  const layer = turn && (
    <div ref={sheet} className={`pb-turn ${turn.direction < 0 ? "is-prev" : ""}`} aria-hidden="true">
      <img src={turn.underneath} alt="" />
      <div className="pb-fold-front"><img src={turn.front} alt="" /></div>
      <div className="pb-fold-back"><img src={turn.back ?? turn.front} alt="" /></div>
      <div className="pb-fold-light" />
    </div>
  );
  return { layer, handlers, flipNext: () => step(1), flipPrev: () => step(-1) };
}
