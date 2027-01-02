import { ProgressRail } from "../ui/ProgressRail";
import {
  ArrowRight,
  Snowflake, Castle, BookMarked, IceCreamCone, Store, CupSoda, Cookie,
  Blocks, NotebookTabs, PencilRuler, Backpack, BookHeart, NotebookPen, Cat,
  ScrollText, Map as MapIcon, Swords, Crown, FolderSearch, Files, Radio, Fingerprint, Feather, Compass, Gem,
  BookOpen,
  BookText,
  Sparkles,
  Search,
  Trophy,
  Check,
  ChevronDown,
  Download,
  ClipboardCheck,
  Bookmark,
  CircleCheck,
  User,
  Volume2,
  X,
} from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { skinArt } from "../lib/brand";
import { BOOKS, bookById } from "../lib/books";
import { queuePrimaryEdit, save, resolveConflict, useAccount, useSync } from "../lib/cloud";
import { cue } from "../lib/sound";
import { ContactButton, FeedbackPanel } from "../ui/AdminContact";
import { dayKey, exportBackup, store, useStore, type ActiveSession, type QuizKind, type Step } from "../store/store";
import { AccountBar } from "../ui/AccountBar";
import { AmbiencePicker } from "../ui/Ambience";
import { PageSlider, pageLabel } from "./components/PageSlider";
import { PrimaryAbout } from "./components/PrimaryAbout";
import { ReadingRecord } from "./components/ReadingRecord";
import { DeltaTabIcon } from "../ui/DeltaTabIcon";
import { Logo, Mark } from "../ui/Logo";
import { BookSkeleton, PageSkeleton } from "../ui/Skeleton";
import { Toasts, achievementToast, toast } from "../ui/Toast";
import { primaryAudio } from "./audio";
import { BookStage, resolveVisiblePages } from "./components/BookStage";

import { Treasure } from "./components/Treasure";
import { loadPrimaryBook, primaryAssetRoot } from "./loader";
import { START_PAGE, bookmarkPage, deviceId, pageStatus, study, type StudyEvent } from "./progress";
import { PrimarySkins } from "./PrimarySkins";
import "./styles.css";
import "./picturebook.css";
import "./study/learning.css";
import "./skins.css";
import "./winter.css";
const PrimaryPractice = lazy(() => import("./PrimaryPractice"));
const Today = lazy(() => import("../pages/Today").then(m => ({ default: m.Today })));
const AtlasPage = lazy(() => import("../pages/Atlas").then(m => ({ default: m.AtlasPage })));
const Learn = lazy(() => import("../pages/Learn").then(m => ({ default: m.Learn })));
import { PrimarySearch } from "./study/PrimarySearch";
import { AtlasContext } from "../atlas/context";
import { LearningScopeContext, type LearningScope } from "../ui/LearningScope";
import { PrimaryLearningExtras, PrimaryWordSheet } from "./study/PrimarySharedViews";
import { makePrimaryAtlas } from "./study/primaryAtlas";
import { primaryVocabulary, primaryWordPlan } from "./study/vocabulary";
import { answerWord, EMPTY_WORD_STUDY, setWordGoal, setFavorite, markKnown, restoreKnown, type WordStudy } from "./study/wordStudy";
import { createPrimarySession, projectProgress, primarySessionAnswer, primaryAdvance, loadSession, saveSession } from "./study/primarySession";
import type { Route } from "../lib/router";
import type { Atlas } from "../atlas/types";
import type { Grade } from "../store/srs";
import { holdUpdate } from "../lib/updateGuard";
import { stopAudio } from "../lib/audio";
import { buildPrimaryHash, parsePrimaryHash, type AtlasRoute, type PrimaryRoute } from "./route";
import {
  EMPTY_PRIMARY,
  PRIMARY_BOOKS,
  isPrimaryBookId,
  primaryBookMeta,
  type PlayMode,
  type PrimaryBook,
} from "./types";

function canAutoSpread(): boolean {
  if (typeof window === "undefined") return false;
  return window.innerWidth >= 860 && window.innerWidth > window.innerHeight;
}

const navIcons: Record<string, Record<string, typeof BookOpen>> = {
  frozen: { words: Gem, book: BookMarked, parent: Castle, me: Snowflake },
  mixue: { words: Cookie, book: Store, parent: CupSoda, me: IceCreamCone },
  pixel: { words: Blocks, book: NotebookTabs, parent: PencilRuler, me: Backpack },
  cafe: { words: BookHeart, book: BookOpen, parent: NotebookPen, me: Cat },
  fantasy: { words: ScrollText, book: MapIcon, parent: Swords, me: Crown },
  agent: { words: FolderSearch, book: Files, parent: Radio, me: Fingerprint },
  genshin: { words: Feather, book: ScrollText, parent: Compass, me: Gem },
};
const deltaPages: Record<string, string> = { words: "atlas", book: "points", parent: "practice" };

const NAV_ITEMS: { id: PrimaryRoute; href: string; label: string; icon: typeof BookOpen }[] = [
  { id: "today", href: "#/", label: "今日", icon: Sparkles },
  { id: "words", href: "#/words", label: "单词", icon: BookOpen },
  { id: "book", href: "#/book", label: "课本", icon: BookText },
  { id: "parent", href: "#/practice", label: "练习", icon: ClipboardCheck },
  { id: "me", href: "#/me", label: "我的", icon: User },
];

const PRIMARY_COVERS: Record<string, string> = {
  "3b": "cover-7b",
  "4a": "cover-8a",
  "4b": "cover-8b",
  "5a": "cover-9",
  "5b": "cover-8b",
  "6a": "cover-8a",
  "6b": "cover-8b",
};

/** 切册时 PrimaryApp 会按册号重新挂载，暂存目标册号以在新实例里播放 1:1 换册过场 */
let pendingFlipBook: string | null = null;

function PrimaryBookFlip({ id, book, onDone }: { id: string; book: PrimaryBook | null; onDone: () => void }) {
  const ready = book?.id === id;
  const [leaving, setLeaving] = useState(false);
  const [noImg, setNoImg] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;
  const name = primaryBookMeta(id).name;
  const unitCount = ready ? book.units.filter((u) => u.ready && u.number > 0).length : 0;

  useEffect(() => {
    const quiet = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t1 = setTimeout(() => setLeaving(true), quiet ? 700 : 1150);
    const t2 = setTimeout(() => done.current(), quiet ? 900 : 1450);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  return createPortal(
    <div className={`book-flip ${leaving ? "is-leaving" : ""}`} role="status" aria-live="polite" onClick={() => done.current()}>
      <div className={`book-flip-cover ${noImg ? (PRIMARY_COVERS[id] ?? "") : "has-img"}`}>
        {noImg ? (
          <>
            <small>人教版 · 英语</small>
            <b>{name}</b>
          </>
        ) : (
          <img src={primaryAssetRoot(id) + "pages/cover.webp"} alt={`人教版英语${name}课本封面`} onError={() => setNoImg(true)} />
        )}
        <span className="book-flip-spine" aria-hidden="true" />
      </div>
      <p className="book-flip-tip">
        <b>已切换到{name}</b>
        <small>{ready ? `${book.pages.length} 页 · ${unitCount} 个单元` : "正在翻开…"}</small>
      </p>
    </div>,
    document.body,
  );
}

export function PrimaryApp({ sampleBook }: { sampleBook?: PrimaryBook }) {
  const account = useAccount();
  const sync = useSync();
  const preview = !!sampleBook || account?.code === "primary-demo";
  const bookId = useStore((s) => (isPrimaryBookId(s.settings.book) ? s.settings.book : "3a"));
  const lastJuniorBook = useStore((s) => s.settings.lastJuniorBook ?? "7a");
  const primarySkin = useStore(s => s.settings.primarySkin);
  const sfxEnabled = useStore((s) => s.settings.sfx);
  const glassMode = useStore((s) => s.settings.glass);
  const progress = useStore((s) => s.progress.primary) ?? EMPTY_PRIMARY;

  const saveError = useStore((s) => s.saveError);
  const [device] = useState(deviceId);
  const mark = progress.marks[bookId];
  const initial = parsePrimaryHash(typeof location !== "undefined" ? location.hash : "#/");
  const [route, setRoute] = useState<PrimaryRoute>(initial.route);
  const [pageId, setPageId] = useState<string>(initial.page || mark?.page || (progress.lastBook === bookId ? progress.lastPage : START_PAGE));
  const [playMode, setPlayMode] = useState<PlayMode>("read");
  const [book, setBook] = useState<PrimaryBook | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [atlasRoute,setAtlasRoute]=useState<AtlasRoute>(initial.atlas??{page:"atlas"});
  const [wordSheetId,setWordSheetId]=useState<string|null>(initial.word??null);
  const [palette,setPalette]=useState(false);
  const [wordSession,setWordSession]=useState<ActiveSession|null>(null);
  const sessionRef=useRef<ActiveSession|null>(null);
  const [sessionReady,setSessionReady]=useState(false);
  const vocabulary = useMemo(() => book ? primaryVocabulary(book) : [], [book]);
  const wordStudy = progress.wordStudy ?? EMPTY_WORD_STUDY;
  const data=useMemo(()=>book?makePrimaryAtlas(book,vocabulary):null,[book,vocabulary]);
  const userSettings=useStore(s=>s.settings);
  const accountCode=account?.code??"primary-demo";
  const planningDay=dayKey();const learningPlan=useMemo(()=>book?primaryWordPlan(book,vocabulary,wordStudy,planningDay,book.pages.find(p=>p.id===pageId)?.unitId):null,[book,vocabulary,wordStudy,pageId,planningDay]);
  const projected = useMemo(() => {
    if (!data) return null;
    const view = projectProgress(data.atlas, wordStudy, wordSession);
    view.game.skin = primarySkin ?? "base";
    return view;
  }, [data, wordStudy, wordSession, primarySkin]);
  const learningSettings=useMemo(()=>({...userSettings,accent:"uk" as const,dailyNew:learningPlan?.dailyNew??6,startLevel:Math.max(0,data?.groups.indexOf(learningPlan?.unit??"")??0),challenge:false,dataset:"open" as const}),[userSettings,data,learningPlan?.dailyNew,learningPlan?.unit]);
  useEffect(()=>{if(!data)return;const loaded=loadSession(accountCode,data.atlas);sessionRef.current=loaded;setWordSession(loaded);setSessionReady(true);},[data,accountCode]);
  useLayoutEffect(()=>{if(route==="learn")return holdUpdate();},[route]);
  useEffect(()=>{if(route==="learn")return;const on=(e:KeyboardEvent)=>{const t=e.target as HTMLElement;const typing=t.tagName==="INPUT"||t.tagName==="TEXTAREA";if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"||e.key==="/"&&!typing){e.preventDefault();if(data?.atlas.count)setPalette(p=>!p);}};window.addEventListener("keydown",on);return()=>window.removeEventListener("keydown",on);},[route,data]);

  const toc = useRef<HTMLDialogElement>(null);
  const [focus, setFocus] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);
  const [flipBook, setFlipBook] = useState<string | null>(() => {
    const target = pendingFlipBook === bookId ? pendingFlipBook : null;
    pendingFlipBook = null;
    return target;
  });
  const [pulse, setPulse] = useState(0);
  const flipDone = useCallback(() => {
    setFlipBook(null);
    window.scrollTo({ top: 0 });
    setPulse((n) => n + 1);
  }, []);

  const [wideLandscape, setWideLandscape] = useState<boolean>(canAutoSpread);
  const [preferSpread, setPreferSpread] = useState<boolean>(true);
  const [today, setToday] = useState(dayKey);
  useEffect(() => {
    const tick = () => setToday(dayKey());
    const id = window.setInterval(tick, 30000);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, []);

  // 同步浏览器标签页标题，切回初中时自动还原
  useEffect(() => {
    const prev = document.title;
    document.title = `英语星空 · 人教版${primaryBookMeta(bookId).name}`;
    return () => {
      document.title = prev;
    };
  }, [bookId]);

  // 默认 #/ 进入今日；课本使用 #/book?p=…，同时兼容旧链接 #/?p=… 与 #/today。
  const routeRef = useRef(route);
  routeRef.current = route;
  useEffect(() => {
    const onHash = () => {
      const parsed = parsePrimaryHash(location.hash);
      primaryAudio.stop();
      setWordSheetId(parsed.word??null);
      if(parsed.atlas)setAtlasRoute(parsed.atlas);
      setPalette(false);
      setPlayMode("read");
      setRoute(parsed.route);
      if (parsed.page) setPageId(parsed.page);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const navigate = useCallback((nextRoute: PrimaryRoute, nextPage?: string) => {
    primaryAudio.stop();
    setWordSheetId(null);
    setPalette(false);
    if (nextRoute !== "book") void save();
    const targetHash = buildPrimaryHash(nextRoute, nextPage ?? (nextRoute === "book" ? pageId : undefined));
    if (location.hash !== targetHash) {
      history.pushState(null, "", targetHash);
    }
    setPlayMode("read");
    setRoute(nextRoute);
    if(nextRoute==="words")setAtlasRoute({page:"atlas"});
    if (nextPage) setPageId(nextPage);
    if (nextRoute !== "book") window.scrollTo({ top: 0 });
  }, [pageId]); // eslint-disable-line react-hooks/exhaustive-deps

  // 响应电脑调窗与 iPad 横竖屏旋转
  useEffect(() => {
    const onResize = () => {
      setWideLandscape(canAutoSpread());
      if (window.innerWidth < 760) setFocus(false);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, []);

  // 点击外部关闭左上角原站选册菜单
  useEffect(() => {
    if (!switcherOpen) return;
    const close = (e: Event) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) setSwitcherOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setSwitcherOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [switcherOpen]);

  useEffect(() => {
    let alive = true;
    setError(null);
    void (sampleBook ? Promise.resolve(sampleBook) : loadPrimaryBook(bookId))
      .then((loaded) => {
        if (!alive) return;
        setBook(loaded);
        if (!loaded.pages.some((p) => p.id === pageId)) {
          setPageId(loaded.pages.find((p) => p.pageNo === (loaded.pages[0].pageNo === 0 ? 4 : loaded.pages[0].pageNo + 2))?.id ?? loaded.pages[0].id);
        }
      })
      .catch((e: Error) => {
        if (alive) setError(e.message || "教材加载失败");
      });
    return () => {
      alive = false;
      primaryAudio.stop();
    };
  }, [bookId, sampleBook]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = window.setTimeout(() => {
      void import("../pages/Today").catch(() => {});
      void import("../pages/Atlas").catch(() => {});
    }, 900);
    return () => window.clearTimeout(t);
  }, []);

  const spreadMode = wideLandscape && preferSpread;
  const visiblePages = book ? resolveVisiblePages(book.pages, pageId, spreadMode) : [];
  const sections = book?.units.filter(u => u.ready) ?? [];
  const unit = sections.find(u => u.id === visiblePages[0]?.unitId) ?? sections[0];
  const spreads = useMemo(() => {
    if (!book) return [];
    const rows = [];
    for (let i = 0; i < book.pages.length;) {
      const pages = resolveVisiblePages(book.pages, book.pages[i].id, spreadMode);
      rows.push(pages);
      i += pages.length;
    }
    return rows;
  }, [book, spreadMode]);
  const current = spreads.findIndex(pages => pages[0] === visiblePages[0]);

  // 目录外的直接页码链接和浏览器前进、返回也更新书签。
  useEffect(() => {
    if (!book || route !== "book" || book.id !== bookId || !parsePrimaryHash(location.hash).page) return;
    const saved = store.get().progress.primary?.marks[bookId];
    if (!saved && pageId === START_PAGE) return;
    if (saved?.page !== pageId) handleStudy({ page: pageId });
  }, [book, bookId, pageId, route]);

  const openPage = (nextPageId: string, nextMode: PlayMode = "read", clip?: string) => {
    primaryAudio.stop();
    setTocOpen(false);
    if (nextPageId !== pageId || clip) handleStudy({ page: nextPageId, clip });
    setPageId(nextPageId);
    history.replaceState(null, "", buildPrimaryHash("book", nextPageId));
    setPlayMode(nextMode);
    setRoute("book");
  };

  // 只累计相邻学习操作间的前台时间，切到后台、长时间停留都不累计。
  const activity = useRef(0);
  useEffect(() => {
    const reset = () => { activity.current = 0; };
    reset();
    document.addEventListener("visibilitychange", reset);
    return () => document.removeEventListener("visibilitychange", reset);
  }, [route]);

  const handleStudy = (event: StudyEvent) => {
    const page = book?.pages.find(p => p.id === event.page);
    const unit = book?.units.find(u => u.id === page?.unitId);
    if (!page || !unit) return;
    const prev = store.get().progress.primary ?? EMPTY_PRIMARY;
    const now = Date.now();
    const elapsed = now - activity.current;
    activity.current = now;
    const active = event.counts?.length || event.tap || event.step;
    const seconds = active && elapsed > 0 && elapsed <= 30000 ? Math.round(elapsed / 1000) : 0;
    const next = study(prev, bookId, unit.id, unit.number ? unit.sticker.id : "", dayKey(), device, { ...event, seconds }, now);
    const earned = next.totalStars > prev.totalStars;
    store.progress(p => ({ ...p, primary: next }), false);
    queuePrimaryEdit(earned || !!event.task);
    if (!event.keep) {
      setPageId(page.id);
      const hash = buildPrimaryHash("book", page.id);
      if (location.hash !== hash) history.replaceState(null, "", hash);
    }
    if (earned) achievementToast("太棒了，点亮 1 颗今日小星星 ⭐");
    if (!prev.stickers.includes(unit.sticker.id) && next.stickers.includes(unit.sticker.id)) {
      achievementToast("恭喜解锁 " + unit.sticker.name + unit.sticker.emoji);
    }
  };

  // New practice never modifies the original reader's counters, book marks, stars or junior cards.
  const changeWordStudy = (update: (s: WordStudy) => WordStudy, immediate = false) => {
    const primary = store.get().progress.primary ?? EMPTY_PRIMARY;
    const prev = primary.wordStudy ?? EMPTY_WORD_STUDY;
    const next = update(prev);
    if (next === prev) return;
    store.progress(p => ({ ...p, primary: { ...(p.primary ?? EMPTY_PRIMARY), wordStudy: next } }), false);
    queuePrimaryEdit(immediate);
  };
  const setStoredSession=(next:ActiveSession|null)=>{sessionRef.current=next;setWordSession(next);saveSession(accountCode,bookId,next);};
  const goLearning=(next:Route,word?:string|null,replace=false)=>{
    const target:PrimaryRoute=next.page==='atlas'?'words':next.page==='today'?'today':next.page==='learn'?'learn':next.page==='me'?'me':next.page==='about'?'about':'book';
    if(next.page==='practice') return navigate('parent');
    if(next.page==='points'){
      const group=next.page==='points'?next.unit?.match(/unit-(\d+)/)?.[1]:undefined;
      const p=book?.pages.find(p=>group&&p.unitId==='u'+group&&p.clips.some(c=>c.kind==='line'))??book?.pages.find(p=>p.id===pageId)??book?.pages[0];
      if(p)openLearningPage(p.id);return;
    }
    stopAudio();setPalette(false);setWordSheetId(word??null);
    const params=new URLSearchParams();
    if(next.page==='atlas'){setAtlasRoute(next);if(next.level)params.set('level',next.level);if(next.view)params.set('view',next.view);if(next.q)params.set('q',next.q);}
    if(word)params.set('w',word);
    const path=buildPrimaryHash(target)+(params.toString()?'?'+params.toString():'');
    if(location.hash!==path)(replace?history.replaceState:history.pushState).call(history,null,'',path);
    if(target!==routeRef.current){setPlayMode('read');setRoute(target);window.scrollTo({top:0});}else setRoute(target);
    if(target!=='learn')void save();
  };
  const currentLearningRoute=():Route=>route==='words'?atlasRoute:route==='learn'?{page:'learn'}:{page:'today'};
  const openScopedWord=(id:string)=>{
    if(!data?.atlas.byId.has(id))return;
    if(route==="book" || route==="parent" || route==="me" || route==="about" || route==="treasure"){
      primaryAudio.stop();
      setWordSheetId(id);
      return;
    }
    goLearning(currentLearningRoute(),id,!!wordSheetId);
  };
  const closeScopedWord=useCallback(()=>{stopAudio();setWordSheetId(null);const url=new URLSearchParams(location.hash.split('?')[1]??'');url.delete('w');const base=location.hash.split('?')[0];history.replaceState(null,'',base+(url.toString()?'?'+url.toString():''));},[]);
  const startLearning=(opts?:{ids?:string[];reviewOnly?:boolean;extra?:number})=>{
    if(!data||!projected||!learningPlan)return;stopAudio();setWordSheetId(null);
    const active=sessionRef.current;
    if(!opts?.ids&&!opts?.extra&&!opts?.reviewOnly&&active&&!active.finished&&active.index<active.steps.length){goLearning({page:'learn'});return;}
    if(opts?.reviewOnly&&active&&!active.finished&&active.index<active.steps.length){goLearning({page:'learn'});return;}
    const ids=opts?.ids??(opts?.extra?learningPlan.freshPool.slice(0,opts.extra).map(w=>w.id):[...learningPlan.due.map(w=>w.id),...(!opts?.reviewOnly?learningPlan.fresh.map(w=>w.id):[])]);
    if(!ids.length){goLearning({page:'atlas'});return;}
    const next=createPrimarySession(data.atlas,projected,learningSettings,ids);if(!next.steps.length)return;setStoredSession(next);if(sfxEnabled)void cue('start');goLearning({page:'learn'});
  };
  const advancePrimary=()=>{const cur=sessionRef.current;if(!cur||cur.finished||cur.index>=cur.steps.length)return;setStoredSession(primaryAdvance(cur));};
  const answerPrimary=(atlas:Atlas,step:Step&{kind:QuizKind},correct:boolean,grade:Grade,value:string)=>{const cur=sessionRef.current;if(!cur||data?.atlas!==atlas)return;const next=primarySessionAnswer(atlas,cur,step,correct,grade,value);if(next.session===cur)return;if(next.first)changeWordStudy(s=>answerWord(s,step.id,correct,dayKey()));setStoredSession(next.session);};
  const cutPrimary=(id:string)=>{
    const prev=(store.get().progress.primary?.wordStudy??EMPTY_WORD_STUDY).cards[id];const cur=sessionRef.current;
    changeWordStudy(s=>markKnown(s,id,dayKey()),true);
    let removed:{step:Step;index:number}[]=[];
    if(cur&&!cur.finished){const steps=cur.steps.filter((step,index)=>{if(index<cur.index||step.id!==id)return true;removed.push({step,index});return false;});setStoredSession({...cur,steps,pending:undefined,finished:cur.index>=steps.length?Date.now():undefined});}
    return ()=>{changeWordStudy(s=>restoreKnown(s,id,prev),true);const now=sessionRef.current;if(cur&&now?.id===cur.id&&removed.length){const steps=[...now.steps];let earliest=now.index+(now.pending?1:0);for(const item of removed){const at=Math.max(earliest,item.index);steps.splice(at,0,item.step);earliest=at+1;}setStoredSession({...now,steps,finished:undefined});removed=[];}};
  };
  const uncutPrimary=(id:string)=>{const c=(store.get().progress.primary?.wordStudy??EMPTY_WORD_STUDY).cards[id];if(c?.selfKnown)changeWordStudy(s=>restoreKnown(s,id,undefined),true);};
  const runtime:LearningScope|null=data&&projected&&learningPlan?{kind:'primary',progress:projected,settings:learningSettings,plan:{remaining:learningPlan.freshPool.length,due:learningPlan.due.map(w=>w.id),fresh:learningPlan.fresh.map(w=>w.id),minutes:Math.max(1,Math.round(learningPlan.due.length*.25+learningPlan.fresh.length*.9))},go:goLearning,openWord:openScopedWord,start:startLearning,updateSession:setStoredSession,advance:advancePrimary,answer:answerPrimary,cutWord:cutPrimary,uncutWord:uncutPrimary,toggleBookmark:id=>changeWordStudy(s=>setFavorite(s,id,!s.favorites?.[id]?.saved),true),voiceLabel:id=>data.byWord.get(id)?.clip.supplement?'补读':'课本',sourceLabel:id=>`课本词表 p.${data.byWord.get(id)?.source.pageNo??''}`,sourcePage:id=>{const p=data.sourcePage.get(id);if(p)openLearningPage(p);},memoryLabel:id=>{const c=wordStudy.cards[id];return c?(c.selfKnown?'自认熟词 · ':'')+(c.due<=dayKey()?'今天可以复习':`下次复习 ${c.due}`):'';}}:null;

  const openLearningPage = (id: string, mode: PlayMode = "read") => {
    if (!book?.pages.some(p => p.id === id)) return;
    setWordSheetId(null);
    setPalette(false);
    // Preserve the new learning page in browser history; the old reader entry still uses #/?p=….
    if (route !== "book") history.pushState(null, "", buildPrimaryHash("book", id));
    openPage(id, mode);
  };

  const selectBook = (id: string, word?: string) => {
    setSwitcherOpen(false);
    setWordSheetId(null);
    setPalette(false);
    if (id === bookId) return route === "book" ? openPage(pageId) : undefined;
    primaryAudio.stop();
    const next = progress.marks[id]?.page ?? START_PAGE;
    pendingFlipBook = id;
    setSessionReady(false);
    setBook(null);
    setAtlasRoute({page:"atlas"});
    setWordSheetId(word ?? null);
    setPageId(next);
    const keepRoute = word ? "words" : route === "book" || route === "words" || route === "parent" ? route : "today";
    setRoute(keepRoute);
    setPlayMode("read");
    history.replaceState(null, "", buildPrimaryHash(keepRoute, keepRoute === "book" ? next : undefined) + (word ? "?w=" + encodeURIComponent(word) : ""));
    store.settings({ book: id });
    if (sfxEnabled) void cue("book");
  };

  const switchToJunior = () => {
    primaryAudio.stop();
    setWordSheetId(null);
    setPalette(false);
    void save();
    const valid = BOOKS.some((b) => b.id === lastJuniorBook && b.ready) ? lastJuniorBook : "7a";
    const starts = store.get().settings.starts;
    if (sfxEnabled) void cue("book");
    history.replaceState(null, "", "#/");
    store.settings({ book: valid, startLevel: starts[valid] ?? 0, challenge: false });
    setSwitcherOpen(false);
    if (valid in starts) toast(`已切换到${bookById(valid).name}`, "ok");
  };

  const downloadBackup = () => {
    const blob = new Blob([exportBackup()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `英语星空学习备份-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast("学习记录已保存到本机", "ok");
  };

  useEffect(() => {
    const dialog = toc.current;
    if (!tocOpen || !dialog) return;
    dialog.showModal();
    dialog.querySelector(".is-on")?.scrollIntoView({ block: "nearest" });
    return () => dialog.close();
  }, [tocOpen, spreadMode]);

  const toggleFullscreen = () => {
    if (!focus && document.fullscreenEnabled && !document.fullscreenElement) {
      // 浏览器拒绝全屏时仍可隐藏导航，保留整页阅读。
      void document.documentElement.requestFullscreen().catch(() => {});
    }
    setFocus(!focus);
  };

  useEffect(() => {
    if (!focus) return;
    if (route !== "book") {
      setFocus(false);
      return;
    }
    const sync = () => { if (!document.fullscreenElement) setFocus(false); };
    const close = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) setFocus(false); };
    document.addEventListener("fullscreenchange", sync);
    window.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      window.removeEventListener("keydown", close);
      if (document.fullscreenElement === document.documentElement) void document.exitFullscreen().catch(() => {});
    };
  }, [focus, route]);

  const completed = tocOpen && book ? book.pages.filter(p => pageStatus(progress, bookId, [p]) === "已听完").length : 0;
  function navIcon(id: PrimaryRoute, size: number) {
    if (primarySkin === "delta") return <DeltaTabIcon page={deltaPages[id] ?? id} />;
    const Icon = navIcons[primarySkin ?? ""]?.[id];
    if (Icon) return <Icon size={size} />;
    if (id === "today" && navIcons[primarySkin ?? ""]) return <Mark size={size} />;
    return null;
  }
  const activeTab = route === "treasure" ? "me" : route;
  const learningSurface=route==="today"||route==="words"||route==="learn";const learningFocus=route==="learn";

  return (
    <AtlasContext.Provider value={data?.atlas??null}><LearningScopeContext.Provider value={runtime}><div style={{ "--primary-art": `url("${skinArt(primarySkin)}")` } as React.CSSProperties} className={`app pb-app ${route === "book" ? "is-book-view" : ""} ${learningSurface?"primary-learning-surface":""} ${learningFocus?"is-focus":""}`} data-reading={route === "book" && focus || undefined}>
      {!learningFocus && <header className="topbar">
        <div className="topbar-brand">
          <a
            className="topbar-logo"
            href="#/"
            aria-label="首页"
            onClick={(e) => {
              e.preventDefault();
              navigate("today");
            }}
          >
            <Logo compact />
          </a>
          <div className="book-switch" ref={switcherRef}>
            <button
              key={pulse}
              className={`book-switch-btn ${pulse ? "is-pulse" : ""}`}
              onClick={() => setSwitcherOpen((o) => !o)}
              aria-haspopup="menu"
              aria-expanded={switcherOpen}
            >
              人教版{primaryBookMeta(bookId).name}
              <ChevronDown size={14} className="book-switch-chev" />
            </button>
            {switcherOpen && (
              <div className="book-switch-pop" role="menu">
                <p className="eyebrow">小学英语</p>
                <ul>
                  {PRIMARY_BOOKS.filter((b) => sampleBook ? b.id === bookId : b.ready).map(({ id, name }) => {
                    const current = id === bookId;
                    const page = bookmarkPage(progress, id);
                    const number = page?.match(/-p(\d+)$/)?.[1];
                    return (
                      <li key={id}>
                        <button role="menuitemradio" aria-checked={current} className={current ? "is-on" : ""}
                          onClick={() => selectBook(id)}>
                          {!sampleBook && <img src={primaryAssetRoot(id) + "pages/cover.webp"} alt="" />}
                          <span>{name}</span>
                          {number && <small>{Number(number) === 0 ? "目录" : `第 ${Number(number)} 页`}</small>}
                          {current && <Check size={17} />}
                        </button>
                      </li>
                    );
                  })}
                  {!sampleBook && (
                    <li className="is-zk">
                      <button role="menuitem" onClick={switchToJunior}>
                        <span>进入初中站</span>
                        <ArrowRight size={17} />
                      </button>
                    </li>
                  )}
                </ul>
              </div>
            )}
          </div>
        </div>
        <nav className="topnav" aria-label="主导航">
          {NAV_ITEMS.map(({ id, href, label }) => {
            const on = activeTab === id;
            return (
              <a
                key={id}
                href={href}
                className={on ? "is-on" : ""}
                aria-current={on ? "page" : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(id);
                }}
              >
                {on && <span className="pb-nav-pill" aria-hidden="true" />}
                {navIcon(id, 18)}
                <span>{label}</span>
              </a>
            );
          })}
        </nav>

        <div className="topbar-tools">
          {saveError && <span role="alert">本机保存失败，请导出备份</span>}
          {sync.state === "conflict" && (
            <button className="btn btn-ghost btn-sm" onClick={() => void resolveConflict()}>
              ⚠ 冲突
            </button>
          )}

          {!sampleBook && <ContactButton />}
          {data?.atlas.count ? <button className="search-pill" onClick={()=>setPalette(true)} aria-label="搜索单词"><Search size={17}/><span>搜索单词</span><kbd>⌘K</kbd></button>:null}
          {!sampleBook && <button className="icon-btn badge-btn" aria-label="我的贴纸" onClick={()=>navigate("treasure")}><Trophy size={19}/></button>}
          {!sampleBook && <PrimarySkins skin={primarySkin} />}
          {!sampleBook && <AmbiencePicker unlockAll />}
        </div>
      </header>}

      {/* 主内容区：课本路由直出满屏实体 3D 大书；其他路由沿用居中清爽布局 */}
      {route === "book" ? (
        error ? (
          <div className="pb-stage">
            <div className="p-card" style={{ textAlign: "center", padding: 28, maxWidth: 360 }}>
              <strong>{error}</strong>
              <div className="p-chip-row" style={{ justifyContent: "center" }}>
                <button className="p-btn p-btn-primary p-btn-sm" onClick={() => location.reload()}>
                  重新加载
                </button>
                <button className="p-btn p-btn-soft p-btn-sm" onClick={switchToJunior}>
                  返回初中英语
                </button>
              </div>
            </div>
          </div>
        ) : !book ? (
          flipBook ? <div className="pb-stage" /> : <BookSkeleton title={primaryBookMeta(bookId).name} />
        ) : (
          <BookStage
            book={book}
            sample={!!sampleBook}
            pageId={pageId}
            spreadMode={spreadMode}
            onToggleSpread={wideLandscape ? () => setPreferSpread((v) => !v) : undefined}
            focus={focus}
            onToggleFullscreen={toggleFullscreen}
            mode={playMode}
            onChangePage={(nextId) => {
              primaryAudio.stop();
              handleStudy({ page: nextId });
            }}
            onChangeMode={(nextMode) => {
              primaryAudio.stop();
              setPlayMode(nextMode);
            }}
            progress={progress}
            onStudy={handleStudy}
            pager={current >= 0 && <PageSlider key={spreads.length} spreads={spreads} current={current} units={sections}
              onJump={openPage} onContents={() => { primaryAudio.stop(); setPlayMode("read"); setTocOpen(true); }} />}
          />
        )
      ) : learningSurface ? <main className="main" id="main">
        <Suspense fallback={<PageSkeleton />}>{error ? <div className="boot"><p role="alert">{error}</p><button className="btn btn-primary" onClick={()=>location.reload()}>重新加载本册</button></div> : !book||!data||!runtime||!sessionReady ? <PageSkeleton /> : !data.atlas.count ? <div className="page empty"><p>本册词汇暂未整理完成，课本仍可继续学习。</p><button className="btn btn-primary" onClick={()=>navigate('book')}>打开课本</button></div> : route==='today'?<Today><PrimaryLearningExtras book={book} words={vocabulary} study={wordStudy} progress={progress} today={today} pageId={pageId} onGoal={(u,n)=>{
            if (u !== learningPlan?.unit || n !== learningPlan.dailyNew) {
              setStoredSession(null);
              changeWordStudy(s=>setWordGoal(s,bookId,u,n),true);
            }
          }} onPage={openLearningPage}/></Today> : route==='words'?<AtlasPage route={atlasRoute}/>:<Learn/>}</Suspense>
      </main> : route === "parent" ? (
        <main className="main" id="main">
          <Suspense fallback={<div className="boot"><span className="spinner"/></div>}>
            <PrimaryPractice key={accountCode + bookId} book={bookId} skin={primarySkin} record={progress.practice?.[bookId]}
              onSave={(record, immediate) => {
                store.progress(p => ({ ...p, primary: { ...(p.primary ?? EMPTY_PRIMARY), practice: { ...p.primary?.practice, [bookId]: record } } }), false);
                queuePrimaryEdit(immediate);
              }} />
          </Suspense>
        </main>
      ) : route === "about" ? (
        <main key="about" className="main"><PrimaryAbout /></main>
      ) : (
        <main key={route} className="main pb-subpage">
          {route === "treasure" && book && (
            <Treasure skin={primarySkin} book={book} currentUnit={unit?.id} progress={progress} today={today} onStartUnit={openPage} />
          )}

          {route === "me" && (
            <div className="p-home p-profile">
              <header>
                <p className="eyebrow">我的 · {primaryBookMeta(bookId).name}</p>
                <h1 className="display">学习记录与设置</h1>
              </header>
              {!preview && <AccountBar />}
              {book && <ReadingRecord book={book} progress={progress} today={today} pageId={pageId}
                onRead={openPage} onStickers={() => navigate("treasure")} />}
              <section className="p-card">
                <button className="pb-sound" role="switch" aria-checked={sfxEnabled}
                  onClick={() => store.settings({ sfx: !sfxEnabled })}>
                  <Volume2 size={20} />翻书与提示音效
                  <span aria-hidden="true" />
                </button>
              </section>

              <section className="p-card">
                <h2 className="p-section-title">界面质感</h2>
                <p style={{ margin: "0 0 10px", fontSize: 13, color: "var(--p-ink-2)" }}>
                  柔和为默认档位；长时间看绘本或背词可切到清晰护眼。
                </p>
                <div className="segmented segmented-wide">
                  {(
                    [
                      ["clear", "清透"],
                      ["balanced", "柔和"],
                      ["solid", "清晰护眼"],
                    ] as const
                  ).map(([k, l]) => (
                    <button key={k} type="button" aria-pressed={glassMode === k} className={glassMode === k ? "is-on" : ""} onClick={() => store.settings({ glass: k })}>
                      {l}
                    </button>
                  ))}
                </div>
              </section>

              <section className="p-card">
                <h2 className="p-section-title">{preview ? sections.length > 1 ? `${primaryBookMeta(bookId).name} · 离线版` : `第${unit?.number ?? 1}单元体验版` : "学段与备份"}</h2>
                <p style={{ margin: 0, fontSize: 13.5, color: "var(--p-ink-2)" }}>
                  {preview ? "本地样板不连接正式账号。补充朗读由本机合成，跟读录音仅在当前阅读期间保留。" : "小学点读与初中背词共用一个账号，学习记录会随账号同步。"}
                </p>
                <div className="p-chip-row">
                  {!sampleBook && <button className="p-btn p-btn-soft p-btn-sm" onClick={switchToJunior}>
                    进入初中站
                  </button>}
                  <button className="p-btn p-btn-soft p-btn-sm" onClick={downloadBackup}>
                    <Download size={14} /> 导出学习备份
                  </button>
                </div>
              </section>
              {!sampleBook && <FeedbackPanel />}
            </div>
          )}
        </main>
      )}

      {learningSurface&&!learningFocus&&<footer className="footer"><Logo compact/><p>{primaryBookMeta(bookId).name} · 教材单词与朗读 · AI 绘本插画 · <a className="footer-about" href="#/about">关于</a></p></footer>}
      {/* 手机端沿用原站底部 .tabbar 结构 */}
      {!learningFocus && <nav className="tabbar" aria-label="主导航">
        {NAV_ITEMS.map(({ id, href, label, icon: Icon }) => {
          const on = activeTab === id;
          const icoClass = id === "book" ? "tab-ico-points" : id === "words" ? "tab-ico-atlas" : id === "parent" ? "tab-ico-parent" : "tab-ico-me";
          return (
            <a
              key={id}
              href={href}
              className={on ? "is-on" : ""}
              aria-current={on ? "page" : undefined}
              onClick={(e) => {
                e.preventDefault();
                navigate(id);
              }}
            >
              {on && <span className="pb-tab-pill" aria-hidden="true" />}
              {navIcon(id, 21) ?? (id === "today" ? <Mark size={21}/> : <Icon size={21} strokeWidth={on ? 2.2 : 1.7} className={`tab-ico ${icoClass}`} />)}
              <span>{label}</span>
            </a>
          );
        })}
      </nav>}

      {tocOpen && book && (
        <dialog ref={toc} className="pb-sheet-mask" aria-label="课本目录"
          onCancel={() => setTocOpen(false)} onClick={e => { if (e.target === e.currentTarget) setTocOpen(false); }}>
          <div className="pb-sheet pb-sheet-fused">
            <div className="pb-sheet-head">
              <h2>全册目录</h2>
              <button onClick={() => setTocOpen(false)} aria-label="关闭"><X size={21} /></button>
            </div>
            <div className="pb-unit">
              <div><b>{primaryBookMeta(bookId).name}</b><small>已听完 {completed} / {book.pages.length} 页</small></div>
              <ProgressRail className="reading-rail" label="全册听读进度" value={completed} total={book.pages.length} />
            </div>
            <div className="pb-chapters">
              {spreads.map((pages, i) => {
                const first = pages[0];
                const section = sections.find(u => u.id === first.unitId);
                const active = i === current;
                const status = pageStatus(progress, bookId, pages);
                return (
                  <div key={first.id} className="pb-chapter-row">
                    {first.unitId !== spreads[i - 1]?.[0].unitId && (
                      <h3 className="pb-chapter-group-title">{section?.number ? `Unit ${section.number} · ` : ""}{section?.zh}</h3>
                    )}
                    <button className={`pb-opt ${active ? "is-on" : ""}`}
                      aria-current={active ? "page" : undefined}
                      onClick={() => active ? setTocOpen(false) : openPage(first.id)}>
                      <span className="pb-thumbnail">
                        {pages.map(p => <img key={p.id} alt="" loading="lazy" src={p.image} />)}
                      </span>
                      <span className="pb-chapter">
                        <b>{pageLabel(pages)}</b>
                        <small>{pages.map(p => p.title).join(" / ")}</small>
                        <small className="pb-progress">
                          {active ? <><Bookmark size={13} fill="currentColor" />当前页 · {status}</> :
                            status === "已听完" ? <><CircleCheck size={14} />已听完</> : status}
                        </small>
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </dialog>
      )}

      {runtime&&data?.atlas.count?<><PrimaryWordSheet id={wordSheetId&&data.atlas.byId.has(wordSheetId)?wordSheetId:null} onClose={closeScopedWord} onNeighbor={openScopedWord}/><PrimarySearch key={bookId} current={data} open={palette} onClose={()=>setPalette(false)} onSwitch={selectBook}/></>:null}
      {flipBook && <PrimaryBookFlip id={flipBook} book={book} onDone={flipDone} />}
      <Toasts />
    </div></LearningScopeContext.Provider></AtlasContext.Provider>
  );
}
