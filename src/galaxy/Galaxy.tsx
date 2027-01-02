import { Crosshair, Minus, Plus, RotateCcw, Share2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAtlas } from "../atlas/context";
import type { WordRef } from "../atlas/types";
import { openWord } from "../lib/router";
import { cue, playFile } from "../lib/sound";
import { isMastered } from "../store/srs";
import { store } from "../store/store";
import { useLearningScope, useScopedStore as useStore } from "../ui/LearningScope";
import { Illustration } from "../ui/Illustration";
import { detectQuality, GalaxyEngine } from "./engine";
import { constellationStars, layoutGalaxy, pickFlyTarget, TOPIC_COLORS, type GalaxyLayout } from "./layout";
import { unitKey } from "../lib/unit";
import { shareGalaxy } from "./share";
import { GalaxyFx } from "./GalaxyFx";
import { toast } from "../ui/Toast";

const layouts = new WeakMap<object, GalaxyLayout>();
export function useGalaxyLayout() {
  const atlas = useAtlas();
  return useMemo(() => {
    let l = layouts.get(atlas);
    if (!l) {
      l = layoutGalaxy(atlas);
      layouts.set(atlas, l);
    }
    return l;
  }, [atlas]);
}

const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Brightness of every star from the learner's memory state. */
function starStates(layout: GalaxyLayout, cards: Record<string, { st: number; s: number } | undefined>, highlight?: Set<string>) {
  const out = new Float32Array(layout.n);
  layout.ids.forEach((id, i) => {
    if (highlight?.has(id)) out[i] = 3;
    else {
      const c = cards[id];
      out[i] = c ? (isMastered(c as never) ? 2 : 1) : 0;
    }
  });
  return out;
}

export function Galaxy({
  mode = "full",
  highlight,
  ignite,
  className = "",
  focus,
}: {
  mode?: "full" | "mini";
  /** Words to show as today's gold stars. */
  highlight?: string[];
  /** Light the highlighted stars one by one (session summary). */
  ignite?: boolean;
  className?: string;
  /** Fly to this word once ready. */
  focus?: string | null;
}) {
  const scope = useLearningScope();
  const open = scope?.openWord ?? openWord;
  const atlas = useAtlas();
  const layout = useGalaxyLayout();
  const cards = useStore((s) => s.progress.cards);
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<GalaxyEngine | null>(null);
  const labels = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ ref: WordRef; x: number; y: number } | null>(null);
  const [fallback, setFallback] = useState(false);
  const highlightSet = useMemo(() => new Set(highlight ?? []), [highlight]);
  // 连成了的星座：一个单元的词全部点亮后，挑几颗星连成线
  const formed = useStore((s) => s.progress.game.constellations);
  const cons = useMemo(
    () =>
      atlas.cefr
        .map((name, u) => ({ name, key: unitKey(atlas.book, name), u }))
        .filter((c) => formed.includes(c.key))
        .map((c) => ({ ...c, stars: constellationStars(layout, atlas.words.flatMap((w, i) => (w.cefr === c.u ? [i] : []))) })),
    [atlas, layout, formed],
  );
  const consRef = useRef(cons);
  consRef.current = cons;
  const consSvg = useRef<SVGSVGElement>(null);
  const flyStep = useRef(0);
  const hadFocus = useRef(false);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    flyStep.current = 0;
    const eng = new GalaxyEngine(cv, layout, {
      quality: detectQuality(),
      reducedMotion: reduced(),
      preserve: mode === "full",
      autoRotate: mode === "mini" ? 0.06 : 0.025,
    });
    engine.current = eng;
    setFallback(!eng.webgl);
    eng.resize();
    // 每次进入星图默认保持全景，避免遗留放大或空视野
    if (mode === "mini") eng.cam.dist = eng.baseDist() * 1.1;
    else eng.resetImmediate();
    const ro = new ResizeObserver(() => eng.resize());
    ro.observe(cv);
    // Only animate while visible.
    const io = new IntersectionObserver(([e]) => (e.isIntersecting && !document.hidden ? eng.start() : eng.stop()));
    io.observe(cv);
    const vis = () => (document.hidden ? eng.stop() : eng.start());
    document.addEventListener("visibilitychange", vis);
    if (mode === "full") {
      eng.onFrame = () => {
        const box = labels.current;
        if (!box) return;
        const kids = box.children as HTMLCollectionOf<HTMLElement>;
        const w = cv.clientWidth || 800;
        const h = cv.clientHeight || 460;
        layout.topicCenters.forEach(([x, y, z], t) => {
          const el = kids[t];
          const p = eng.toScreen(x, y, z);
          if (!el) return;
          if (!p) {
            el.style.opacity = "0";
            return;
          }
          const clipped = p.y > h - 42 || p.y < 18 || p.x < 16 || p.x > w - 16;
          el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
          el.style.opacity = clipped ? "0" : String(Math.max(0.62, Math.min(1, 4.0 - p.depth * 0.72)));
        });
        const svg = consSvg.current;
        if (!svg) return;
        const P = layout.positions;
        consRef.current.forEach((c, k) => {
          const g = svg.children[k] as SVGGElement | undefined;
          if (!g) return;
          const pts = c.stars.map((i) => eng.toScreen(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
          if (pts.some((p) => !p)) {
            g.style.opacity = "0";
            return;
          }
          const ok = pts as { x: number; y: number; depth: number }[];
          g.style.opacity = String(Math.max(0, Math.min(1, 3.6 - ok[0].depth)));
          g.children[0].setAttribute("points", ok.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" "));
          ok.forEach((p, j) => {
            const dot = g.children[1 + j];
            dot?.setAttribute("cx", p.x.toFixed(1));
            dot?.setAttribute("cy", p.y.toFixed(1));
          });
          const label = g.lastElementChild!;
          label.setAttribute("x", ok[0].x.toFixed(1));
          label.setAttribute("y", (ok[0].y - 12).toFixed(1));
        });
      };
    }
    return () => {
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", vis);
      eng.destroy();
      engine.current = null;
    };
  }, [layout, mode]);

  // Brightness follows memory state; in ignite mode today's stars start dark.
  useEffect(() => {
    const eng = engine.current;
    if (!eng) return;
    const states = starStates(layout, cards, ignite ? undefined : highlightSet);
    if (ignite) highlightSet.forEach((id) => {
      const i = layout.index.get(id);
      if (i !== undefined) states[i] = 0;
    });
    eng.setStates(states);
  }, [layout, cards, highlightSet, ignite]);

  // Session summary: stars light up one after another, then a soft voice line.
  useEffect(() => {
    const eng = engine.current;
    if (!eng || !ignite || !highlightSet.size) return;
    const ids = [...highlightSet].filter((id) => layout.index.has(id));
    eng.frameStars(ids.map((id) => layout.index.get(id)!));
    eng.autoRotate = 0.02;
    const sfx = store.get().settings.sfx;
    const timers = ids.map((id, k) =>
      window.setTimeout(() => {
        eng.setState(layout.index.get(id)!, 3);
        if (sfx && k < 12) void cue("ignite");
      }, 1400 + k * 180),
    );
    const voice = window.setTimeout(() => sfx && void playFile("voice-galaxy-lit.mp3", 0.9), 1600 + ids.length * 180);
    return () => {
      timers.forEach(clearTimeout);
      clearTimeout(voice);
    };
  }, [ignite, highlightSet, layout]);

  useEffect(() => {
    if (!focus) {
      if (hadFocus.current) {
        hadFocus.current = false;
        engine.current?.reset();
      }
      return;
    }
    const i = layout.index.get(focus);
    if (i !== undefined) {
      hadFocus.current = true;
      engine.current?.flyTo(i);
      if (store.get().settings.sfx) void cue("fly");
    }
  }, [focus, layout]);

  // First visit to the full galaxy: one quiet sentence explaining what it is.
  useEffect(() => {
    if (mode !== "full") return;
    try {
      if (localStorage.getItem("word-atlas:galaxy-hello")) return;
      localStorage.setItem("word-atlas:galaxy-hello", "1");
    } catch {
      return;
    }
    const t = window.setTimeout(() => store.get().settings.sfx && void playFile("voice-galaxy-hello.mp3", 0.9), 900);
    return () => clearTimeout(t);
  }, [mode]);

  /* ---------- interaction (full mode) ---------- */
  const drag = useRef<{ x: number; y: number; moved: number; pinch?: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const lastTwinkle = useRef(0);
  const dwell = useRef(0);
  useEffect(() => () => window.clearTimeout(dwell.current), []);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onMove = (e: React.PointerEvent) => {
    const eng = engine.current;
    if (!eng) return;
    const p = local(e);
    const ps = pointers.current;
    if (ps.has(e.pointerId)) {
      const prev = ps.get(e.pointerId)!;
      ps.set(e.pointerId, p);
      if (ps.size === 2) {
        const [a, b] = [...ps.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (drag.current?.pinch) eng.cam.dist = clampDist(eng.cam.dist * (drag.current.pinch / dist));
        if (drag.current) drag.current.pinch = dist;
        return;
      }
      if (drag.current) {
        const dx = p.x - prev.x;
        const dy = p.y - prev.y;
        drag.current.moved += Math.abs(dx) + Math.abs(dy);
        eng.cam.yaw -= dx * 0.006;
        eng.cam.pitch = Math.max(0.12, Math.min(1.45, eng.cam.pitch + dy * 0.005));
      }
      return;
    }
    if (e.pointerType !== "mouse") return;
    // Only reveal a star once the cursor rests on it, so sweeping across the
    // galaxy doesn't flicker through dozens of cards (and sounds).
    const i = eng.pick(p.x, p.y);
    eng.hover = i;
    window.clearTimeout(dwell.current);
    if (i < 0) {
      dwell.current = window.setTimeout(() => setHover(null), 260);
      return;
    }
    const ref = atlas.words[i];
    if (hover?.ref.id === ref.id) return;
    dwell.current = window.setTimeout(() => {
      setHover({ ref, x: p.x, y: p.y });
      const now = performance.now();
      if (store.get().settings.sfx && now - lastTwinkle.current > 400) {
        lastTwinkle.current = now;
        void cue("twinkle");
      }
    }, 120);
  };

  const onDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, local(e));
    drag.current = { ...local(e), moved: 0 };
  };

  const onUp = (e: React.PointerEvent) => {
    const eng = engine.current;
    const d = drag.current;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size) return;
    drag.current = null;
    if (!eng || !d || d.moved > 8) return;
    const p = local(e);
    const i = eng.pick(p.x, p.y, e.pointerType === "mouse" ? 16 : 26);
    if (i < 0) return;
    const ref = atlas.words[i];
    if (e.pointerType !== "mouse" && hover?.ref.id !== ref.id) {
      // First tap previews, second tap opens.
      eng.hover = i;
      setHover({ ref, x: p.x, y: p.y });
      if (store.get().settings.sfx) void cue("twinkle");
      return;
    }
    eng.hover = i;
    if (store.get().settings.sfx) void cue("fly");
    open(ref.id);
  };

  const onWheel = (e: React.WheelEvent) => {
    const eng = engine.current;
    if (!eng) return;
    eng.cam.dist = clampDist(eng.cam.dist * Math.exp(e.deltaY * 0.0012));
  };

  useEffect(() => {
    // Wheel zoom must not scroll the page while over the galaxy.
    const cv = canvas.current;
    if (!cv || mode !== "full") return;
    const stop = (e: WheelEvent) => e.preventDefault();
    cv.addEventListener("wheel", stop, { passive: false });
    return () => cv.removeEventListener("wheel", stop);
  }, [mode]);

  const lit = useMemo(() => layout.ids.reduce((n, id) => n + (cards[id] ? 1 : 0), 0), [layout, cards]);

  if (mode === "mini")
    return (
      <div className={`galaxy galaxy-mini ${className}`}>
        <canvas ref={canvas} aria-hidden="true" />
        {fallback && <span className="galaxy-fallback" />}
        <GalaxyFx />
      </div>
    );

  return (
    <div className={`galaxy galaxy-full ${className}`}>
      <canvas
        ref={canvas}
        onPointerMove={onMove}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={() => {
          if (engine.current) engine.current.hover = -1;
          setHover(null);
        }}
        onWheel={onWheel}
        role="img"
        aria-label={`词汇星图：${layout.n} 颗星，已点亮 ${lit} 颗。可拖动旋转、滚动缩放，点击星星打开词条。`}
        tabIndex={0}
        onKeyDown={(e) => {
          const eng = engine.current;
          if (!eng) return;
          if (e.key === "ArrowLeft") eng.cam.yaw -= 0.12;
          if (e.key === "ArrowRight") eng.cam.yaw += 0.12;
          if (e.key === "ArrowUp") eng.cam.pitch = Math.min(1.45, eng.cam.pitch + 0.08);
          if (e.key === "ArrowDown") eng.cam.pitch = Math.max(0.12, eng.cam.pitch - 0.08);
          if (e.key === "+" || e.key === "=") eng.cam.dist = clampDist(eng.cam.dist * 0.85);
          if (e.key === "-") eng.cam.dist = clampDist(eng.cam.dist * 1.18);
        }}
      />
      <GalaxyFx />
      <svg className="galaxy-cons" ref={consSvg} aria-hidden="true">
        {cons.map((c) => (
          <g key={c.key}>
            <polyline />
            {c.stars.map((i) => (
              <circle key={i} r={2.6} />
            ))}
            <text textAnchor="middle">{c.name}</text>
          </g>
        ))}
      </svg>
      <div className="galaxy-labels" ref={labels} aria-hidden="true">
        {atlas.topics.map(([key, name], t) => (
          <span key={key} style={{ "--c": TOPIC_COLORS[t % TOPIC_COLORS.length] } as React.CSSProperties}>
            {name}
          </span>
        ))}
      </div>
      {hover && (
        <button
          className="galaxy-tip"
          style={{ transform: `translate(${Math.min(hover.x + 18, (canvas.current?.clientWidth ?? 0) - 260)}px, ${Math.max(8, hover.y - 46)}px)` }}
          onClick={() => open(hover.ref.id)}
        >
          <Illustration src={atlas.img(hover.ref, "thumb")} word={hover.ref.word} topic={hover.ref.topic} />
          <span>
            <b lang="en">{hover.ref.word}</b>
            <small>{hover.ref.zh}</small>
          </span>
        </button>
      )}
      <div className="galaxy-hud">
        <p>
          <b>{lit.toLocaleString()}</b> / {layout.n.toLocaleString()} 颗星已点亮
        </p>
        <p className="galaxy-cons-count">
          星座 <b>{cons.length}</b> / {atlas.cefr.length} · 一个单元的词全部点亮，就连成一个星座
        </p>
        <ul className="galaxy-legend" aria-hidden="true">
          <li>
            <i className="lg-dust" />
            未学
          </li>
          <li>
            <i className="lg-learning" />
            学习中
          </li>
          <li>
            <i className="lg-mastered" />
            已掌握
          </li>
        </ul>
      </div>
      <div className="galaxy-controls">
        <button className="icon-btn" onClick={() => engine.current && (engine.current.cam.dist = clampDist(engine.current.cam.dist * 0.8))} aria-label="放大">
          <Plus size={18} />
        </button>
        <button className="icon-btn" onClick={() => engine.current && (engine.current.cam.dist = clampDist(engine.current.cam.dist * 1.25))} aria-label="缩小">
          <Minus size={18} />
        </button>
        <button
          className="icon-btn"
          onClick={() => {
            engine.current?.reset();
            engine.current?.replayIntro();
            if (store.get().settings.sfx) void cue("fly");
          }}
          aria-label="回到全景"
        >
          <RotateCcw size={17} />
        </button>
        <button
          className="icon-btn"
          onClick={() => {
            const eng = engine.current;
            if (!eng) return;
            const target = pickFlyTarget(layout, Object.keys(cards), flyStep.current++);
            if (!target) return;
            eng.flyToPoint(target.tx, target.ty, target.tz, target.dist);
            eng.hover = target.starIndex;
            const topicName = atlas.topics[target.topicIndex]?.[1] ?? "星簇";
            if (target.hasLit) {
              toast(`已对准「${topicName}」星簇（已点亮 ${target.litCount} 颗）`, "ok");
            } else {
              toast(`本册还没有点亮的星，先带你看看「${topicName}」星簇`, "info");
            }
            if (store.get().settings.sfx) void cue("fly");
          }}
          title="飞到已点亮的星簇"
          aria-label="飞到一颗已点亮的星"
        >
          <Crosshair size={17} />
        </button>
        <button className="icon-btn" onClick={() => canvas.current && shareGalaxy(canvas.current, lit, layout.n)} aria-label="分享我的星图">
          <Share2 size={17} />
        </button>
      </div>
      <p className="galaxy-hint">拖动旋转 · 滚动缩放 · 点击星星打开词条</p>
    </div>
  );
}

const clampDist = (d: number) => Math.max(0.35, Math.min(4.2, d));
