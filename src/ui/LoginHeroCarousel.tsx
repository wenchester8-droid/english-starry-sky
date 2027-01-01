import { Pause, Play } from "lucide-react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { LOGIN_HERO_DELAY, LOGIN_HERO_SLIDES, nextLoginHeroSlide } from "./loginHeroSlides";

type Request = { index: number; serial: number; automatic: boolean };
const formHasFocus = () => !!document.activeElement?.closest(".auth-landing-card");
const reduceMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Decorative login artwork, independent of all account and learning state.
 *  Only the original is fetched immediately. A subsequent image exists in the
 *  DOM only when its turn arrives or the visitor explicitly selects it. */
export const LoginHeroCarousel = memo(function LoginHeroCarousel({ busy }: { busy: boolean }) {
  const [frames, setFrames] = useState<{ current: number; previous: number | null }>({ current: 0, previous: null });
  const [pending, setPending] = useState<Request | null>(null);
  const [initialReady, setInitialReady] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [editing, setEditing] = useState(formHasFocus);
  const [hidden, setHidden] = useState(document.hidden);
  const [reduced, setReduced] = useState(reduceMotion);
  const [announcement, setAnnouncement] = useState("");
  const failed = useRef(new Set<number>());
  const serial = useRef(0);
  const awaiting = useRef<Request | null>(null);
  const current = useRef(0);
  const previousFrame = useRef<number | null>(null);
  const mounted = useRef(false);
  const paused = busy || userPaused || hovered || focused || editing || hidden || reduced;
  const interrupted = useRef(paused);
  interrupted.current = paused;
  const unableToAutoRotate = () => interrupted.current || document.hidden || formHasFocus() || reduceMotion();

  useEffect(() => {
    mounted.current = true;
    const focus = () => setEditing(formHasFocus());
    const visibility = () => setHidden(document.hidden);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const preference = () => setReduced(motion.matches);
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", focus);
    document.addEventListener("visibilitychange", visibility);
    if (motion.addEventListener) motion.addEventListener("change", preference);
    else motion.addListener?.(preference);
    // Read the live values in case the browser changed state before mount.
    focus();
    visibility();
    preference();
    return () => {
      mounted.current = false;
      awaiting.current = null;
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", focus);
      document.removeEventListener("visibilitychange", visibility);
      if (motion.removeEventListener) motion.removeEventListener("change", preference);
      else motion.removeListener?.(preference);
    };
  }, []);

  const clearPending = useCallback(() => {
    awaiting.current = null;
    setPending(null);
  }, []);

  const show = useCallback((index: number) => {
    const previous = current.current;
    current.current = index;
    clearPending();
    if (previous !== index) {
      previousFrame.current = previous === 0 ? null : previous;
      setFrames({ current: index, previous: previousFrame.current });
    }
  }, [clearPending]);

  const request = useCallback((index: number, automatic: boolean) => {
    if (automatic && (interrupted.current || document.hidden || formHasFocus() || reduceMotion())) return;
    if (!automatic) {
      // Deliberate navigation freezes the chosen picture until Play is pressed.
      setUserPaused(true);
      setAnnouncement("");
    }
    if (index === current.current || index === 0 || index === previousFrame.current) {
      show(index);
      if (!automatic) setAnnouncement(`插画 ${index + 1} / ${LOGIN_HERO_SLIDES.length}`);
      return;
    }
    // If a dot is clicked while that very frame is loading, reuse its
    // in-flight decode rather than expecting another load event from the
    // same img node. An explicit click upgrades an automatic request.
    if (awaiting.current?.index === index) {
      if (!automatic && awaiting.current.automatic) {
        awaiting.current = { ...awaiting.current, automatic: false };
        setPending(awaiting.current);
      }
      return;
    }
    const next = { index, serial: ++serial.current, automatic };
    awaiting.current = next;
    setPending(next);
  }, [show]);

  useEffect(() => {
    if (!initialReady || paused || pending) return;
    // One request at a time, triggered only after the visible slide has been
    // on screen for a full interval (no burst of catch-up requests on resume).
    const timer = window.setTimeout(() => {
      const next = nextLoginHeroSlide(current.current, failed.current);
      if (next !== current.current) request(next, true);
    }, LOGIN_HERO_DELAY);
    return () => window.clearTimeout(timer);
  }, [initialReady, paused, pending, frames.current, request]);

  useEffect(() => {
    if (paused && awaiting.current?.automatic) clearPending();
  }, [paused, clearPending]);

  const unavailable = useCallback((r: Request) => {
    const live = awaiting.current;
    if (live?.serial !== r.serial) return;
    failed.current.add(r.index);
    // If the visitor started typing or moved focus while a load was pending,
    // keep the visible frame still rather than changing it unexpectedly.
    if (live.automatic && (interrupted.current || document.hidden || formHasFocus() || reduceMotion())) {
      clearPending();
      return;
    }
    show(0);
    if (!live.automatic) setAnnouncement("这张插画暂时无法加载，已显示原图。");
  }, [clearPending, show]);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => unavailable(pending), 9000);
    return () => window.clearTimeout(timer);
  }, [pending, unavailable]);

  useEffect(() => {
    if (frames.previous === null) return;
    const timer = window.setTimeout(() => {
      previousFrame.current = null;
      setFrames(f => ({ ...f, previous: null }));
    }, reduced ? 0 : 620);
    return () => window.clearTimeout(timer);
  }, [frames.current, frames.previous, reduced]);

  const finish = async (image: HTMLImageElement, r: Request) => {
    // Wait for decoding, so the visible illustration never drops to a blank
    // placeholder while the next frame is arriving on a slow connection.
    try { if (typeof image.decode === "function") await image.decode(); }
    catch { if (mounted.current) unavailable(r); return; }
    const live = awaiting.current;
    if (!mounted.current || live?.serial !== r.serial) return;
    if (live.automatic && unableToAutoRotate()) { clearPending(); return; }
    // Materialize the invisible layer's starting opacity before the next
    // frame becomes visible (also important for a cached picture).
    void image.offsetWidth;
    failed.current.delete(r.index);
    show(r.index);
    if (!live.automatic) setAnnouncement(`插画 ${r.index + 1} / ${LOGIN_HERO_SLIDES.length}`);
  };

  const images = [...new Set([frames.previous, frames.current, pending?.index])].filter((i): i is number => !!i);

  return (
    <section className="auth-landing-art" aria-labelledby="auth-slogan"
      onPointerEnter={e => { if (e.pointerType !== "touch") setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={e => { if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}>
      <div className="auth-hero-slides" aria-hidden="true">
        <img className="auth-hero-original" src={LOGIN_HERO_SLIDES[0]} alt="" fetchPriority="high" loading="eager" width={1600} height={900}
          srcSet={`./brand/hero-960.webp 960w, ${LOGIN_HERO_SLIDES[0]} 1600w`} sizes="(max-width: 490px) 480px, 1600px"
          onLoad={() => setInitialReady(true)} onError={() => setInitialReady(true)} />
        {images.map(index => {
          const r = pending?.index === index ? pending : null;
          return <img key={index} src={LOGIN_HERO_SLIDES[index]} alt="" width={1600} height={900} decoding="async" fetchPriority="low"
            className={"auth-hero-slide" + (index === frames.current ? " is-current" : index === frames.previous ? (frames.current === 0 ? " is-fading-out" : " is-previous") : "")}
            onLoad={e => { if (r) void finish(e.currentTarget, r); }}
            onError={() => { if (r) unavailable(r); }} />;
        })}
      </div>
      <div className="auth-landing-art-copy">
        <p>ENGLISH STARRY SKY / 英语星空</p>
        <h1 id="auth-slogan">把每天学到的<br />一点英语，变成星光。</h1>
      </div>
      <div className="auth-hero-controls" role="group" aria-label="登录页插画">
        {LOGIN_HERO_SLIDES.map((_, index) =>
          <button key={index} type="button" className={"auth-hero-dot" + (frames.current === index ? " is-current" : "")}
            aria-label={`第 ${index + 1} 张插画`} aria-pressed={frames.current === index}
            onClick={() => request(index, false)}><span aria-hidden="true" /></button>
        )}
        <button type="button" className="auth-hero-play" disabled={reduced}
          aria-label={reduced ? "已按减少动态效果设置暂停轮播" : userPaused ? "播放插画轮播" : "暂停插画轮播"}
          onClick={() => setUserPaused(v => !v)}>
          {userPaused || reduced ? <Play size={13} aria-hidden="true" /> : <Pause size={13} aria-hidden="true" />}
        </button>
      </div>
      <span className="auth-hero-sr-only" role="status">{announcement}</span>
    </section>
  );
});
