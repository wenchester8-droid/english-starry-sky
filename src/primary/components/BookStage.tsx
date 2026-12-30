import {
  ChevronLeft,
  ChevronRight,
  Mic,
  Play,
  RotateCcw,
  Gamepad2,
  Headphones,
  Drama,
  Pointer,
  Eraser,
  Turtle,
  Square,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { StudyEvent } from "../progress";
import { usePageTurn } from "./PageTurn";
import { ReadingSky } from "./ReadingSky";
import { toast } from "../../ui/Toast";
import { LocalVoiceRecorder, playDing, primaryAudio, type LocalRecording } from "../audio";
import {
  maskSentence,
  pageFindItems,
  pagePlayAllClips,
  readingSequence,
  pagePracticeLines,
  pageRoles,
  type PlayMode,
  type PrimaryBook,
  type PrimaryClip,
  type PrimaryPage,
  type PrimaryProgress,
} from "../types";

interface BookStageProps {
  book: PrimaryBook;
  pageId: string;
  spreadMode: boolean;
  mode: PlayMode;
  onChangePage: (pageId: string) => void;
  onChangeMode: (mode: PlayMode) => void;
  progress: PrimaryProgress;
  onStudy: (event: StudyEvent) => void;
}

interface FindState {
  key: string;
  order: string[];
  pos: number;
  locked: boolean;
  wrongCount: number;
  solved: string[];
  wrongId: string | null;
  msg: string;
}

const SINGLE_RATIO = 522 / 737;
const SPREAD_RATIO = 1044 / 737;

const findAnswer = (c: PrimaryClip) => c.findAs ?? c.text;

function makeFind(key: string, items: PrimaryClip[], solved: string[] = []): FindState {
  if (solved.length >= items.length) solved = [];
  return {
    key,
    order: [...solved, ...items.map(i => i.id).filter(id => !solved.includes(id)).sort(() => Math.random() - 0.5)],
    pos: solved.length,
    locked: false,
    wrongCount: 0,
    solved: items.filter(i => solved.includes(i.id)).map(findAnswer),
    wrongId: null,
    msg: "",
  };
}

/** 计算当前视野呈现的 1 页（单页）或 2 页（左偶右奇实体书对开） */
export function resolveVisiblePages(pages: PrimaryPage[], pageId: string, spread: boolean): PrimaryPage[] {
  if (!pages.length) return [];
  const idx = Math.max(
    0,
    pages.findIndex((p) => p.id === pageId),
  );
  if (!spread || pages.length < 2) return [pages[idx]];
  const cur = pages[idx];
  if (cur.pageNo % 2 === 0) {
    const right = pages[idx + 1];
    return right && right.pageNo === cur.pageNo + 1 ? [cur, right] : [cur];
  }
  const left = pages[idx - 1];
  return left && left.pageNo === cur.pageNo - 1 ? [left, cur] : [cur];
}

export function BookStage({
  book,
  pageId,
  spreadMode,
  mode,
  onChangePage,
  onChangeMode,
  progress,
  onStudy,
}: BookStageProps) {
  const visiblePages = useMemo(
    () => resolveVisiblePages(book.pages, pageId, spreadMode),
    [book.pages, pageId, spreadMode],
  );
  const isSpread = visiblePages.length === 2;
  const viewKey = visiblePages.map((p) => p.id).join("+");
  const primaryPage = visiblePages[0] ?? book.pages[0];
  const mark = progress.marks[book.id];
  const stepFor = (p: PrimaryPage, kind: PlayMode) => progress.steps[book.id + ":" + p.id + ":" + kind];
  const [justTapped, setJustTapped] = useState(false);
  const [hint] = useState(mark?.clip);
  const [untouched, setUntouched] = useState(true);

  // 只预读相邻两组书页，避免整册在平板上同时解码。
  useEffect(() => {
    const i = book.pages.indexOf(primaryPage);
    book.pages.slice(Math.max(0, i - 2), i + 4).forEach((p) => {
      const img = new Image();
      img.src = p.image;
    });
  }, [book.pages, primaryPage]);

  // 精确铺满屏幕可用区域的书本像素尺寸（适配电脑、iPad 横竖屏与手机，零裁切零黑边）
  const stageRef = useRef<HTMLDivElement>(null);
  const [boxSize, setBoxSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const style = getComputedStyle(el);
      const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      const availW = Math.max(1, el.clientWidth - padX);
      const availH = Math.max(1, el.clientHeight - padY);
      const ratio = isSpread ? SPREAD_RATIO : SINGLE_RATIO;
      let h = availH;
      let w = h * ratio;
      if (w > availW) {
        w = availW;
        h = w / ratio;
      }
      setBoxSize({ w: Math.floor(w), h: Math.floor(h) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("orientationchange", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("orientationchange", measure);
    };
  }, [isSpread, mode]);

  // 异步会话控制 & 定时器回收
  const asyncTokenRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const recorderRef = useRef<LocalVoiceRecorder | null>(null);
  const createdUrlsRef = useRef<Set<string>>(new Set());

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  }, []);

  const later = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((x) => x !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const stopRecording = useCallback(() => {
    recorderRef.current?.cleanup();
    recorderRef.current = null;
    setRecording(false);
  }, []);

  const cancelFlows = useCallback(() => {
    asyncTokenRef.current++;
    clearTimers();
    primaryAudio.stop();
    stopRecording();
    setSeqPlaying(false);
    setActiveClipId(null);
    setCaptionClip(null);
    window.clearTimeout(capTimerRef.current);
  }, [clearTimers, stopRecording]);

  const [slow, setSlow] = useState(false);
  const [showHints, setShowHints] = useState(false);
  const [playMenuOpen, setPlayMenuOpen] = useState(false);
  useEffect(() => {
    if (!playMenuOpen) return;
    const dismiss = (e: KeyboardEvent) => { if (e.key === "Escape") setPlayMenuOpen(false); };
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [playMenuOpen]);
  const rate = slow ? 0.8 : 1;

  const [activeClipId, setActiveClipId] = useState<string | null>(null);
  const [captionClip, setCaptionClip] = useState<PrimaryClip | null>(null);
  const [seqPlaying, setSeqPlaying] = useState(false);

  const capTimerRef = useRef<number | undefined>(undefined);

  const allClipsWithPage = useMemo(
    () => visiblePages.flatMap((p) => p.clips.map((c) => ({ clip: c, page: p }))),
    [visiblePages],
  );
  const visibleFindItems = useMemo(
    () => {
      const items = visiblePages.flatMap(pageFindItems);
      return items.filter((item, idx) => items.findIndex((c) => findAnswer(c) === findAnswer(item)) === idx);
    },
    [visiblePages],
  );
  const rolePageInView = useMemo(
    () => visiblePages.find((p) => pageRoles(p).length >= 2) ?? null,
    [visiblePages],
  );
  const visibleLines = useMemo(
    () => visiblePages.flatMap((p) => pagePracticeLines(p)),
    [visiblePages],
  );

  const restoredFind = () => {
    const ids = visiblePages.flatMap(p => stepFor(p, "find")?.solved ?? []);
    return makeFind(viewKey, visibleFindItems, visibleFindItems.filter(i => ids.includes(i.id)).map(i => i.id));
  };
  const [findState, setFindState] = useState<FindState>(restoredFind);

  const roles = useMemo(() => (rolePageInView ? pageRoles(rolePageInView) : []), [rolePageInView]);
  const roleLines = useMemo(
    () => (rolePageInView ? rolePageInView.clips.filter((c) => c.kind === "line" && c.role) : []),
    [rolePageInView],
  );
  const savedRole = rolePageInView && stepFor(rolePageInView, "role");
  const latestStep = (mode: PlayMode) => visiblePages.map(p => stepFor(p, mode))
    .sort((a,b) => (b?.at ?? 0) - (a?.at ?? 0))[0];
  const savedShadow = latestStep("shadow");
  const erasePage = visiblePages.find(p => pagePracticeLines(p).length) ?? primaryPage;
  const [myRole, setMyRole] = useState("");
  const [roleLevel, setRoleLevel] = useState<1 | 2 | 3>(1);
  const [roleIdx, setRoleIdx] = useState(-1);
  const [rolePaused, setRolePaused] = useState(false);
  const [roleDone, setRoleDone] = useState(false);
  const [roleRecs, setRoleRecs] = useState<Record<string, LocalRecording>>({});

  const [shadowClipId, setShadowClipId] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recError, setRecError] = useState("");
  const [shadowRecs, setShadowRecs] = useState<Record<string, LocalRecording>>({});

  const [eraseLevel, setEraseLevel] = useState<1 | 2 | 3 | 4>(2);
  const [peekedBoxes, setPeekedBoxes] = useState<Record<string, boolean>>({});

  useEffect(() => {
    cancelFlows();
    setZoomed(false);
    setPlayMenuOpen(false);
    setJustTapped(false);

    setFindState(restoredFind());
    setMyRole("");
    if ((mode === "find" && visibleFindItems.length < 2) || (mode === "role" && !rolePageInView) ||
      ((mode === "shadow" || mode === "eraser") && !visibleLines.length)) onChangeMode("read");
    setRoleIdx(-1);
    setRolePaused(false);
    setRoleDone(false);
    setShadowClipId(visibleLines.find(c => c.id === savedShadow?.clip)?.id ?? visibleLines[0]?.id ?? null);
    setRoleLevel(Math.min(savedRole?.level ?? 1, 3) as 1|2|3);
    setEraseLevel((latestStep("eraser")?.level ?? 2) as 1|2|3|4);
    setRecError("");
    setPeekedBoxes({});
  }, [viewKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    cancelFlows();
    setPlayMenuOpen(false);
    setRolePaused(false);
    setRoleIdx(-1);
    setRoleDone(false);
    setPeekedBoxes({});
    setRecError("");
    if (mode === "find") {
      setFindState(restoredFind());
    }
    if (mode === "shadow" && !shadowClipId && visibleLines[0]) {
      setShadowClipId(visibleLines[0].id);
    }
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const pause = () => {
      if (!document.hidden) return;
      cancelFlows();
      if (mode !== "read") onChangeMode("read");
    };
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, [cancelFlows, mode, onChangeMode]);

  useEffect(() => {
    const urls = createdUrlsRef.current;
    return () => {
      asyncTokenRef.current++;
      clearTimers();
      window.clearTimeout(capTimerRef.current);

      primaryAudio.stop();
      recorderRef.current?.cleanup();
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
    };
  }, [clearTimers]);

  // 触发带 3D 翻页特效和翻页纸声的翻页
  const firstIdx = book.pages.findIndex((p) => p.id === visiblePages[0]?.id);
  const lastIdx = book.pages.findIndex((p) => p.id === visiblePages[visiblePages.length - 1]?.id);
  const canPrev = firstIdx > 0;
  const canNext = lastIdx >= 0 && lastIdx < book.pages.length - 1;

  const { layer, handlers, flipPrev, flipNext } = usePageTurn(
    visiblePages,
    canPrev ? resolveVisiblePages(book.pages, book.pages[firstIdx - 1].id, spreadMode) : [],
    canNext ? resolveVisiblePages(book.pages, book.pages[lastIdx + 1].id, spreadMode) : [],
    () => { cancelFlows(); setPlayMenuOpen(false); if (mode !== "read") onChangeMode("read"); },
    onChangePage,
    !zoomed,
  );
  const flip = !!layer;

  const showFloatingCaption = useCallback((clip: PrimaryClip) => {
    setCaptionClip(clip);
    window.clearTimeout(capTimerRef.current);
    capTimerRef.current = window.setTimeout(() => {
      setCaptionClip((cur) => (cur?.id === clip.id ? null : cur));
      setActiveClipId((id) => id === clip.id ? null : id);
    }, Math.max(3100, ((clip.end ?? 0) - (clip.start ?? 0)) * 1250));
  }, []);

  const effectiveFind = findState.key === viewKey ? findState : makeFind(viewKey, visibleFindItems);
  const findTarget = visibleFindItems.find((i) => i.id === effectiveFind.order[effectiveFind.pos]);
  const findFinished =
    visibleFindItems.length >= 2 &&
    effectiveFind.pos >= effectiveFind.order.length &&
    effectiveFind.order.length > 0;

  useEffect(() => {
    if (mode !== "find" || flip || visibleFindItems.length < 2 || findFinished || !findTarget) return;
    if (findState.key !== viewKey) return;
    const myToken = asyncTokenRef.current;
    const t = later(() => {
      if (myToken !== asyncTokenRef.current) return;
      void primaryAudio.playClip(findTarget, rate);
    }, 260);
    return () => window.clearTimeout(t);
  }, [mode, flip, viewKey, findState.key, findState.pos, findState.order, findFinished, findTarget?.id, visibleFindItems.length, later]); // eslint-disable-line react-hooks/exhaustive-deps

  const speakClip = async (clip: PrimaryClip, p: PrimaryPage, customRate = rate) => {
    cancelFlows();
    const token = asyncTokenRef.current;
    setJustTapped(true);
    setActiveClipId(clip.id);
    showFloatingCaption(clip);
    onStudy({ page: p.id, clip: clip.id });
    const ok = await primaryAudio.playClip(clip, customRate);
    if (token !== asyncTokenRef.current) return;
    setActiveClipId(null);
    if (!ok) {
      toast("未能播放，请再点一次", "warn");
      return;
    }
    onStudy({ page: p.id, clip: clip.id, tap: true, cue: clip.kind === "cue" });
  };

  const selected = allClipsWithPage.find(x => x.clip.id === mark?.clip);
  const canResume = selected && selected.clip !== pagePlayAllClips(primaryPage)[0];
  const togglePlayAll = async (restart = false) => {
    cancelFlows();
    if (seqPlaying || flip) return;
    const list = readingSequence(visiblePages, restart ? undefined : selected?.clip.id);
    if (!list.length) return;
    const token = asyncTokenRef.current;
    setPlayMenuOpen(false);
    setJustTapped(false);
    setSeqPlaying(true);
    const fromTop = list[0].clip === pagePlayAllClips(list[0].page)[0] || !!mark?.full;
    const full = (i: number) => list[i].page !== list[0].page || fromTop;
    const ok = await primaryAudio.playSequence(list.map(x => x.clip), rate, (i) => {
      const hit = list[i];
      setActiveClipId(hit.clip.id);
      showFloatingCaption(hit.clip);
      if (!i || hit.page !== list[i-1].page) onStudy({ page: hit.page.id, clip: hit.clip.id, full: full(i) });
    }, (i) => {
      if (token !== asyncTokenRef.current) return;
      const hit = list[i];
      const counts = ["heard:" + hit.clip.id];
      if (full(i) && list[i + 1]?.page !== hit.page) counts.push("sequence:" + hit.page.id);
      const next = list[i + 1];
      if (next && next.page.id === hit.page.id) {
        onStudy({ page: hit.page.id, counts, clip: next.clip.id, full: full(i) });
      } else {
        onStudy({ page: hit.page.id, counts });
      }
    });
    if (token !== asyncTokenRef.current) return;
    setSeqPlaying(false);
    setActiveClipId(null);
    setCaptionClip(null);
    if (ok) {
      const last = list.length - 1;
      if (full(last)) onStudy({ page: list[last].page.id, task: "read", keep: true });
    } else toast("播放中断，请重新点连读", "warn");
  };

  const handleFindTap = (clip: PrimaryClip) => {
    if (!findTarget || findFinished || effectiveFind.locked) return;
    const myToken = asyncTokenRef.current;
    clearTimers();
    const targetPage = visiblePages.find(p => p.clips.includes(findTarget))!;
    if (findAnswer(clip) === findAnswer(findTarget)) {
      playDing("ok");
      const nextPos = effectiveFind.pos + 1;
      const isLast = nextPos >= effectiveFind.order.length;
      const solved = effectiveFind.order.slice(0, nextPos);
      for (const page of visiblePages) {
        if (page !== targetPage && (!isLast || !stepFor(page, "find"))) continue;
        onStudy({ page: page.id, keep: page !== targetPage,
          counts: page === targetPage ? ["right:" + findTarget.id] : [],
          task: isLast && page === targetPage ? "find" : undefined,
          step: { mode: "find", solved: isLast ? [] : solved.filter(id => page.clips.some(c => c.id === id)) },
        });
      }
      setFindState((prev) => ({
        ...prev,
        locked: true,
        wrongId: null,
        wrongCount: 0,
        solved: [...prev.solved, findAnswer(clip)],
        msg: `答对啦！${clip.text}`,
      }));
      void primaryAudio.playClip(clip, 1);
      later(() => {
        if (myToken !== asyncTokenRef.current) return;
        setFindState((prev) => ({ ...prev, pos: nextPos, msg: "", locked: false, wrongId: null, wrongCount: 0 }));
        if (isLast) {
          playDing("star");
        }
      }, 880);
    } else {
      playDing("try");
      onStudy({ page: targetPage.id, counts: ["error:" + findTarget.id] });
      setFindState((prev) => ({
        ...prev,
        wrongId: clip.id,
        wrongCount: prev.wrongCount + 1,
        msg: `找找「${findTarget.zh.split("（")[0]}」`,
      }));
      later(() => {
        if (myToken !== asyncTokenRef.current) return;
        void primaryAudio.playClip(findTarget, Math.min(rate, 0.8));
      }, 420);
    }
  };

  const advanceRole = useCallback(
    (index: number, chosen = myRole, tokenOverride?: number) => {
      if (!rolePageInView) return;
      const myToken = tokenOverride ?? ++asyncTokenRef.current;
      clearTimers();
      stopRecording();
      setRolePaused(false);
      if (index >= roleLines.length) {
        setRoleIdx(roleLines.length);
        setRoleDone(true);
        playDing("star");
        const first = roleLines.find(c => c.role === chosen)!;
        onStudy({ page: rolePageInView.id, task: "role", counts: ["role:" + first.id],
          step: { mode: "role", level: roleLevel } });
        return;
      }
      setRoleDone(false);
      setRoleIdx(index);
      const line = roleLines[index];
      onStudy({ page: rolePageInView.id, step: { mode: "role", clip: line.id, level: roleLevel,
        solved: [roleLines.find(c => c.role === chosen)!.id] } });
      setActiveClipId(line.id);
      if (line.role === chosen) {
        primaryAudio.stop();
        setCaptionClip(null);
      }
      if (line.role !== chosen) {
        showFloatingCaption(line);
        void primaryAudio.playClip(line, rate).then((ok) => {
          if (myToken !== asyncTokenRef.current) return;
          if (!ok) {
            setRolePaused(true);
            return;
          }
          later(() => {
            if (myToken !== asyncTokenRef.current) return;
            advanceRole(index + 1, chosen, myToken);
          }, 420);
        });
      }
    },
    [myRole, rolePageInView, roleLines, rate, clearTimers, stopRecording, later, showFloatingCaption, onStudy, roleLevel],
  );

  const saveRec = (
    setter: React.Dispatch<React.SetStateAction<Record<string, LocalRecording>>>,
    clipId: string,
    rec: LocalRecording,
  ) => {
    createdUrlsRef.current.add(rec.url);
    setter((prev) => {
      if (prev[clipId]) {
        URL.revokeObjectURL(prev[clipId].url);
        createdUrlsRef.current.delete(prev[clipId].url);
      }
      return { ...prev, [clipId]: rec };
    });
  };

  const toggleRec = async (clipId: string, kind: "shadow" | "role", p: PrimaryPage) => {
    setRecError("");
    if (recording) {
      const current = recorderRef.current;
      const rec = await current?.stop();
      if (current !== recorderRef.current) {
        if (rec) URL.revokeObjectURL(rec.url);
        return;
      }
      recorderRef.current = null;
      setRecording(false);
      if (rec) {
        if (kind === "shadow") {
          saveRec(setShadowRecs, clipId, rec);
          finishShadow(p, clipId);
          playDing("ok");
        } else {
          saveRec(setRoleRecs, clipId, rec);
          playDing("ok");
        }
      }
      return;
    }
    primaryAudio.stop();
    setSeqPlaying(false);
    if (recorderRef.current) return;
    const rec = new LocalVoiceRecorder();
    try {
      recorderRef.current = rec;
      await rec.start();
      if (recorderRef.current !== rec) return rec.cleanup();
      setRecording(true);
    } catch (e) {
      rec.cleanup();
      if (recorderRef.current !== rec) return;
      recorderRef.current = null;
      if (kind === "role") toast("无法录音，也可以直接说完后点下一句", "warn");
      setRecError(e instanceof Error ? e.message : "暂时无法录音，可直接大声跟读后点完成。");
      setRecording(false);
    }
  };

  const replayDialogue = async () => {
    const myToken = ++asyncTokenRef.current;
    clearTimers();
    stopRecording();
    primaryAudio.stop();
    for (const line of roleLines) {
      if (myToken !== asyncTokenRef.current) return;
      setActiveClipId(line.id);
      showFloatingCaption(line);
      const ok =
        line.role === myRole && roleRecs[line.id]
          ? await primaryAudio.playUrl(roleRecs[line.id].url)
          : await primaryAudio.playClip(line, rate);
      if (!ok || myToken !== asyncTokenRef.current) return;
      await new Promise((r) => later(() => r(undefined), 240));
    }
  };

  const currentShadow =
    allClipsWithPage.find((x) => x.clip.id === shadowClipId) ??
    (visibleLines[0] ? { clip: visibleLines[0], page: primaryPage } : null);

  const compareShadow = async () => {
    if (!currentShadow) return;
    const myToken = ++asyncTokenRef.current;
    clearTimers();
    const ok = await primaryAudio.playClip(currentShadow.clip, rate);
    if (!ok || myToken !== asyncTokenRef.current) return;
    const mine = shadowRecs[currentShadow.clip.id];
    if (mine) {
      await new Promise((r) => later(() => r(undefined), 300));
      if (myToken !== asyncTokenRef.current) return;
      await primaryAudio.playUrl(mine.url);
    }
  };

  const startGame = (nextMode: PlayMode) => {
    cancelFlows();
    setZoomed(false);
    setPlayMenuOpen(false);
    const here = book.pages.filter(p => p.unitId === primaryPage.unitId);
    const choices = [...here, ...book.pages];
    if (nextMode === "find" && visibleFindItems.length < 2) {
      const target =
        choices.find((p) => pageFindItems(p).length >= 3 && !p.findLabel) ??
        choices.find((p) => pageFindItems(p).length >= 2);
      if (target) onChangePage(target.id);
    } else if (nextMode === "role" && !rolePageInView) {
      const target = choices.find((p) => pageRoles(p).length >= 2);
      if (target) onChangePage(target.id);
    } else if ((nextMode === "shadow" || nextMode === "eraser") && visibleLines.length === 0) {
      const target = choices.find((p) => pagePracticeLines(p).length >= 2);
      if (target) onChangePage(target.id);
    }
    onChangeMode(nextMode);
  };

  const shouldCoverBox = (c: PrimaryClip): boolean => {
    if (!c.box || c.kind !== "line") return false;
    if (mode === "eraser") return eraseLevel !== 1;
    if (mode === "role" && roleIdx >= 0 && roleLevel >= 2 && c.role === myRole) return true;
    return false;
  };

  const coverLabel = (c: PrimaryClip): string => {
    const level = mode === "role" ? 2 : eraseLevel;
    if (level === 4 || (mode === "role" && roleLevel === 3)) return "•••";
    const tokens = maskSentence(c.text, level, c.keywords);
    return tokens.some((t) => t.hidden) ? tokens.map((t) => t.hidden ? (level === 3 ? t.hint : "___") : t.raw).join("") : "___";
  };

  const activeRoleLine = roleIdx >= 0 && roleIdx < roleLines.length ? roleLines[roleIdx] : null;
  const isMyRoleTurn = !!activeRoleLine && activeRoleLine.role === myRole;

  const scale = zoomed ? 1.5 : 1;
  const sceneStyle =
    boxSize.w > 0 ? { width: Math.round(boxSize.w * scale), height: Math.round(boxSize.h * scale) } : undefined;


  const finishShadow = (p: PrimaryPage, clip: string) => {
    onStudy({ page: p.id, clip, task: "shadow", counts: ["shadow:" + clip], step: { mode: "shadow", clip } });
  };
  return (
    <>
      {/* 绝对主角：带 3D 真实翻页特效的大书舞台 */}
      <div
        ref={stageRef}
        style={{ "--book-half": `${boxSize.w / 2}px` } as React.CSSProperties}
        onPointerDownCapture={() => setUntouched(false)}
        className={`pb-stage ${zoomed ? "is-zoomed" : ""}`}
        onClick={(e) => {
          if (e.target === stageRef.current) setPlayMenuOpen(false);
        }}
      >
        {!zoomed && <ReadingSky />}
        <div className="pb-book-scene" style={sceneStyle}>
          <div className={`pb-book ${isSpread ? "is-spread" : ""}`} {...handlers}>
            {visiblePages.map((p, pagePos) => (
              <div key={`${p.id}-${pagePos}`} className="pb-page">
                <img src={p.image} alt={`${book.title} 第 ${p.pageNo} 页`} />

                {p.clips.flatMap((c) => {
                  if (!c.box) return [];
                  const isFind = mode === "find";
                  if (isFind && c.kind !== "item") return [];
                  if (mode === "eraser" && c.kind !== "line") return [];
                  if (mode === "role" && (!activeRoleLine || c.id !== activeRoleLine.id) && !shouldCoverBox(c)) return [];
                  const boxes = [c.box, ...((mode === "read" || isFind) ? c.spots ?? [] : [])];
                  return boxes.map(([x, y, w, h], boxIndex) => {
                    const covered = shouldCoverBox(c) && !peekedBoxes[c.id];
                    const isActive =
                      !isFind &&
                      (activeClipId === c.id || (mode === "shadow" && currentShadow?.clip.id === c.id));
                    const isSolved = isFind && effectiveFind.solved.includes(findAnswer(c));
                    const isWrong = isFind && effectiveFind.wrongId === c.id;
                    const isGlow = isFind && !!findTarget && findAnswer(findTarget) === findAnswer(c) && effectiveFind.wrongCount >= 2;


                    return (
                      <button
                        key={c.id + "-" + boxIndex}
                        data-clip={c.id}
                        disabled={flip || isSolved || (mode === "role" && !!activeRoleLine && !isMyRoleTurn)}
                        type="button"
                        aria-label={covered ? `点我偷看 ${c.role ?? "课文"}` : isFind ? `选项 ${p.pageNo}-${p.clips.indexOf(c) + 1}` : `${boxIndex ? "点图" : "点读"} ${c.text}`}
                        className={[
                          "pb-hot",
                          c.kind === "item" ? "is-item" : "",
                          boxIndex > 0 ? "is-spot" : "",
                          showHints && mode === "read" && !isActive ? "is-hint-show" : "",
                          isFind ? "is-find-item" : "",
                          covered ? "is-covered" : "",
                          isActive ? "is-active" : "",
                          untouched && !isActive && mode === "read" && hint === c.id && !boxIndex ? "is-bookmark" : "",
                          isSolved ? "is-correct" : "",
                          isWrong ? "is-wrong" : "",
                          isGlow ? "is-glow" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }}
                        onClick={(event) => {
                          if (flip) return;
                          setPlayMenuOpen(false);
                          if (isFind) {
                            handleFindTap(c);
                          } else if (shouldCoverBox(c)) {
                            setPeekedBoxes((prev) => ({ ...prev, [c.id]: !prev[c.id] }));
                            if (!peekedBoxes[c.id]) {
                              void primaryAudio.playClip(c, rate);
                            }
                          } else if (mode === "shadow") {
                            cancelFlows();
                            setShadowClipId(c.id);
                            onStudy({ page: p.id, clip: c.id, step: { mode: "shadow", clip: c.id } });
                            setActiveClipId(c.id);
                            showFloatingCaption(c);
                            void primaryAudio.playClip(c, rate);
                          } else if (mode === "role") {
                            setActiveClipId(c.id);
                            void primaryAudio.playClip(c, rate);
                          } else if (mode === "eraser") {
                            void primaryAudio.playClip(c, rate);
                          } else {
                            void speakClip(c, p, event.detail === 2 ? 0.72 : rate);
                          }
                        }}

                      >
                        {c.playLabel && mode === "read" && (
                          <span className="pb-verse"><Play size={12} fill="currentColor" />{c.playLabel}</span>
                        )}
                        {covered && <span className="pb-cover-txt">{coverLabel(c)}</span>}
                        {isActive && !covered && !boxIndex && !c.playLabel && <span className="pb-pip"><Volume2 size={14} /></span>}
                        {isSolved && <span className="pb-pip">⭐</span>}
                      </button>
                    );
                  });
                })}

                {/* 拟真书页折角触发区：点左下/右下折角直接 3D 翻页 */}
                {!flip && !zoomed && mode === "read" && pagePos === 0 && canPrev && (
                  <button
                    type="button"
                    className="pb-corner pb-corner-prev"
                    onClick={flipPrev}
                    aria-label="点书角翻到上一页"
                    aria-keyshortcuts="ArrowLeft ArrowUp"
                    title="上一页（← 或 ↑）"
                  />
                )}
                {!flip && !zoomed && mode === "read" && pagePos === visiblePages.length - 1 && canNext && (
                  <button
                    type="button"
                    className="pb-corner pb-corner-next"
                    onClick={flipNext}
                    aria-label="点书角翻到下一页"
                    aria-keyshortcuts="ArrowRight ArrowDown"
                    title="下一页（→ 或 ↓）"
                  />
                )}
              </div>
            ))}

            {layer}
          </div>
        </div>
        {/* 书两侧轻盈翻页大箭头 */}
        {!zoomed && (
          <>
            <button
              className="pb-nav-arrow pb-nav-prev"
              disabled={!canPrev || !!flip}
              onClick={flipPrev}
              aria-label="上一页"
              title="上一页（←）"
            >
              <ChevronLeft size={24} />
            </button>
            <button
              className="pb-nav-arrow pb-nav-next"
              disabled={!canNext || !!flip}
              onClick={flipNext}
              aria-label="下一页"
              title="下一页（→）"
            >
              <ChevronRight size={24} />
            </button>
          </>
        )}
      </div>

      {captionClip && (mode === "read" || mode === "shadow" || mode === "role") && (
        <div className={`pb-caption ${(captionClip.box?.[1] ?? 0) > 74 ? "is-high" : ""}`} role="status">
          <div className="pb-cap-en">{captionClip.text} {captionClip.phonetic && <small>{captionClip.phonetic}</small>}</div>
          <div className="pb-cap-zh">{captionClip.supplement && <b>补充朗读 · </b>}{captionClip.zh}</div>
          <button aria-label="收起字幕" onClick={() => setCaptionClip(null)}><X size={16} /></button>
        </div>
      )}
      {/* 底部极简悬浮胶囊 */}
      <div className="pb-dock-wrap">
        {playMenuOpen && mode === "read" && (
          <div className="pb-play-pop" role="group" aria-label="选择互动玩法">
            {([
              ["find", "听音找图", Headphones, "听声音找图片"],
              ["role", "角色扮演", Drama, "选角色对话"],
              ["shadow", "跟着读", Mic, "听完跟着读"],
              ["eraser", "盖住背", Eraser, "遮词练背诵"],
            ] as const).map(([key, label, Icon, note]) => (
              <button key={key} className="pb-play-item" onClick={() => startGame(key)}>
                <Icon size={24} />
                <div><strong>{label}</strong><span>{note}</span></div>
              </button>
            ))}
            {canResume && <button className="pb-dock-btn" style={{ gridColumn: "1/-1" }}
              onClick={() => void togglePlayAll(true)}><RotateCcw size={16}/>从头连读</button>}
          </div>
        )}
        <div onClickCapture={() => setUntouched(false)} className={`pb-dock ${mode !== "read" ? "is-practice" : ""}`}>
          {mode === "read" && (
            <>
              <button className="pb-dock-btn is-primary" onClick={() => void togglePlayAll()} disabled={flip}
                title={seqPlaying ? "停止" : canResume ? `从 ${selected.clip.text} 开始连读` : "从头连读"}>
                {seqPlaying ? <Square size={15} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                {seqPlaying ? "停止" : canResume && !justTapped ? "续读" : "连读"}
              </button>
              <button className="pb-dock-btn" aria-pressed={slow} onClick={() => {
                primaryAudio.setSpeed(slow ? 1 : 0.8);
                setSlow(!slow);
              }}>
                <Turtle size={21} />{slow ? "0.8×" : "慢速"}
              </button>
              <button className="pb-dock-btn" aria-pressed={showHints} aria-label="提示" onClick={() => setShowHints(!showHints)}>
                <Pointer size={19} /><span>提示</span>
              </button>
              <button className="pb-dock-btn" aria-pressed={zoomed} onClick={() => setZoomed(!zoomed)} aria-label={zoomed ? "还原书本大小" : "放大课本"}>
                {zoomed ? <ZoomOut size={19} /> : <ZoomIn size={19} />}<span>{zoomed ? "还原" : "放大"}</span>
              </button>
              <button className="pb-dock-btn is-play" aria-expanded={playMenuOpen} disabled={flip}
                onClick={() => {cancelFlows(); setPlayMenuOpen(!playMenuOpen);}}>
                {playMenuOpen ? <X size={21}/> : <Gamepad2 size={22} />}玩一玩
              </button>
            </>
          )}
          {mode === "find" && (findFinished ? (
            <>
              <strong>找齐了！共 {effectiveFind.order.length} 个</strong>
              <button className="pb-dock-btn is-sec" onClick={() => setFindState(makeFind(viewKey, visibleFindItems))}>
                <RotateCcw size={16} />再玩一次
              </button>
            </>
          ) : findTarget && (
            <>
              <strong role="status">{effectiveFind.msg || `听一听，找一找  ${effectiveFind.pos + 1} / ${effectiveFind.order.length}`}</strong>
              <button className="pb-dock-btn is-primary" onClick={() => void primaryAudio.playClip(findTarget, rate)}>
                <Volume2 size={18} />再听
              </button>
            </>
          ))}
          {mode === "role" && rolePageInView && (
            roleDone ? (
              <>
                <strong>对话完成！</strong>
                <button className="pb-dock-btn is-sec" onClick={() => void replayDialogue()}><Volume2 size={17} />回听整段</button>
                <button className="pb-dock-btn" onClick={() => {cancelFlows(); setRoleDone(false); setRoleIdx(-1);}}>换角色</button>
              </>
            ) : !activeRoleLine ? (
              <>
                <strong>我来演</strong>
                {roles.map((r) => (
                  <button key={r} className="pb-dock-btn is-primary" onClick={() => {
                    for (const rec of Object.values(roleRecs)) {
                      URL.revokeObjectURL(rec.url);
                      createdUrlsRef.current.delete(rec.url);
                    }
                    setMyRole(r);
                    setRoleRecs({});
                    setPeekedBoxes({});
                    const saved = roleLines.find(c => c.id === savedRole?.solved?.[0]);
                    const index = saved?.role === r ? roleLines.findIndex(c => c.id === savedRole?.clip) : 0;
                    advanceRole(Math.max(0, index), r);
                  }}>{r}{roleLines.some(c => c.id === savedRole?.solved?.[0] && c.role === r) ? " · 继续" : ""}</button>
                ))}
                <select aria-label="台词提示" value={roleLevel} onChange={(e) => setRoleLevel(Number(e.target.value) as 1|2|3)}>
                  <option value="1">照着读</option><option value="2">遮关键词</option><option value="3">全隐藏</option>
                </select>
              </>
            ) : isMyRoleTurn ? (
              <>
                <strong>轮到你了 · {myRole}</strong>
                {LocalVoiceRecorder.supported() && <button className="pb-dock-btn" onClick={() => void toggleRec(activeRoleLine.id, "role", rolePageInView)}>
                  <Mic size={16} />{recording ? "停录" : roleRecs[activeRoleLine.id] ? "重录" : "录音"}
                </button>}
                <button className="pb-dock-btn is-sec" disabled={recording} onClick={() => advanceRole(roleIdx + 1)}>说好了</button>
              </>
            ) : (
              <>
                <strong>{activeRoleLine.role} · {roleIdx + 1} / {roleLines.length}</strong>
                {rolePaused && <button className="pb-dock-btn is-primary" onClick={() => advanceRole(roleIdx)}>继续</button>}
              </>
            )
          )}
          {mode === "shadow" && currentShadow && (
            <>
              <button className="pb-dock-btn" disabled={recording} onClick={() => {
                showFloatingCaption(currentShadow.clip);
                void primaryAudio.playClip(currentShadow.clip, rate);
              }}><Volume2 size={18} />{currentShadow.clip.supplement ? "听补读" : "听原声"}</button>
              {LocalVoiceRecorder.supported() && <button className="pb-dock-btn is-primary" onClick={() => void toggleRec(currentShadow.clip.id, "shadow", currentShadow.page)}>
                <Mic size={16} />{recording ? "停录" : shadowRecs[currentShadow.clip.id] ? "重录" : "录音跟读"}
              </button>}
              {shadowRecs[currentShadow.clip.id] ? (
                <button className="pb-dock-btn is-sec" disabled={recording} onClick={() => void compareShadow()}>对比听</button>
              ) : (
                <button className="pb-dock-btn is-sec" disabled={recording} onClick={() => { finishShadow(currentShadow.page, currentShadow.clip.id); startGame("read"); }}>读熟打卡</button>
              )}
            </>
          )}
          {mode === "eraser" && (
            <>
              <select aria-label="遮词难度" value={eraseLevel} onChange={(e) => {
                onStudy({ page: erasePage.id, step: { mode: "eraser", level: Number(e.target.value) } });
                setEraseLevel(Number(e.target.value) as 1|2|3|4); setPeekedBoxes({});
              }}>
                <option value="1">1 照着读</option><option value="2">2 遮关键词</option>
                <option value="3">3 留首字母</option><option value="4">4 全遮住</option>
              </select>
              <button className="pb-dock-btn is-sec" disabled={eraseLevel === 1 || !visibleLines.some((c) => !peekedBoxes[c.id])}
                onClick={() => {
                  for (const page of visiblePages.filter(p => pagePracticeLines(p).some(c => !peekedBoxes[c.id]))) {
                    onStudy({ page: page.id, task: "eraser", counts: ["level:" + page.id + "-" + eraseLevel],
                      step: { mode: "eraser", level: eraseLevel } });
                  }
                  startGame("read");
                }}>背出来了</button>
            </>
          )}
          {mode !== "read" && <button className="pb-dock-btn pb-exit" onClick={() => startGame("read")}><X size={16} />退出</button>}
        </div>
      </div>
      {mode !== "read" && mode !== "find" && (
        <div className="pb-guidance">
          {mode === "shadow" ? recError || (LocalVoiceRecorder.supported() ? "点一句跟读，录音只留在本机" : "点一句，大声跟读后打卡") :
           mode === "eraser" ? (eraseLevel === 1 ? "先照着读，再试试遮关键词" : "点遮住的地方听一听，再点盖回去") :
           activeRoleLine && !activeRoleLine.box && isMyRoleTurn ?
             (roleLevel === 3 ? "凭记忆说出你的台词" : roleLevel === 2 ? coverLabel(activeRoleLine) : activeRoleLine.text) :
           isMyRoleTurn ? "看高亮的气泡，说出你的台词" : null}
        </div>
      )}
    </>
  );
}
