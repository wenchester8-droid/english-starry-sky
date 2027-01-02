import "./styles/agent.css";
import "./styles/delta.css";
import "./styles/fantasy.css";
import "./styles/genshin.css";
import "./styles/pixel-cafe.css";
import "./styles/worlds.css";
import "./styles/tools.css";
import "./primary/winter.css";
import { DeltaTabIcon } from "./ui/DeltaTabIcon";
import { Backpack, Blocks, BookHeart, Cat, NotebookPen, NotebookTabs, PencilRuler, BookOpen, BookText, ChevronLeft, ChevronRight, PenLine, Search, Trophy, User, type LucideIcon } from "lucide-react";
import { useConstellations } from "./galaxy/useConstellations";
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AtlasContext, useAtlas, useEntry } from "./atlas/context";

import { loadOpenAtlas, loadPrivateAtlas, withShelf } from "./atlas/data";
import { createBookShelf } from "./atlas/bookShelf";
import { BOOKS, bookById, bookTag } from "./lib/books";
import type { Atlas } from "./atlas/types";
import { holdUpdate } from "./lib/updateGuard";
import { closeWord, currentLocation, go, openWord, useLocation, type Route } from "./lib/router";
import { loadFailed } from "./App";
import { Onboarding } from "./pages/Onboarding";
import { Today } from "./pages/Today";
import { datasetId as PROGRESS_ID } from "./lib/recovery";
import { noTeacher, useAccount } from "./lib/cloud";
import { setCouponsOff } from "./store/game";

import { cue } from "./lib/sound";
import { store, useStore } from "./store/store";
import { EntryView } from "./ui/EntryView";
import { ContactButton } from "./ui/AdminContact";
import { AmbienceController, AmbiencePicker } from "./ui/Ambience";
import { Logo, Mark } from "./ui/Logo";
import { AppSkeleton, PageSkeleton } from "./ui/Skeleton";
import { BookSwitcher } from "./ui/BookSwitcher";
import { Palette } from "./ui/Palette";
import { Sheet } from "./ui/Sheet";
import { shouldShowSplash, Splash } from "./ui/Splash";
import { Toasts } from "./ui/Toast";
import { ChestAutoPop, useEarnDaily, useEggChest } from "./ui/Chest";
import { SkinButton, TreasuryButton, TreasurySheet } from "./ui/Treasury";
import { BadgeButton, BadgeSheet, useBadgeToasts } from "./ui/Badges";

const AtlasPage = lazy(() => import("./pages/Atlas").then(m => ({ default: m.AtlasPage })).catch(loadFailed));
const About = lazy(() => import("./pages/About").then(m => ({ default: m.About })).catch(loadFailed));
const Learn = lazy(() => import("./pages/Learn").then(m => ({ default: m.Learn })).catch(loadFailed));
const Me = lazy(() => import("./pages/Me").then(m => ({ default: m.Me })).catch(loadFailed));
const Practice = lazy(() => import("./pages/Practice").then(m => ({ default: m.Practice })).catch(loadFailed));
const Challenge = lazy(() => import("./pages/Challenge").then(m => ({ default: m.Challenge })).catch(loadFailed));
const PointsPage = lazy(() => import("./pages/Points").then(m => ({ default: m.PointsPage })).catch(loadFailed));

// 「今日」用标志当图标，和左上角的标志一致
const TodayIcon = ({ size }: { size?: number; strokeWidth?: number; className?: string }) => <Mark size={size} />;

const NAV: { page: Route["page"]; label: string; icon: LucideIcon | typeof TodayIcon }[] = [
  { page: "today", label: "今日", icon: TodayIcon },
  { page: "atlas", label: "图鉴", icon: BookOpen },
  { page: "points", label: "课本", icon: BookText },
  { page: "practice", label: "练习", icon: PenLine },
  { page: "me", label: "我的", icon: User },
];
/** 挑战模式打开后，「练习」这一格变成「挑战」（真题阅读馆） */
const useNav = () => {
  const challenge = useStore((s) => s.settings.challenge);
  const skin = useStore((s) => s.progress.game.skin);
  const icons: Partial<Record<Route["page"], LucideIcon>> = skin === "pixel"
    ? { atlas: Blocks, points: NotebookTabs, practice: PencilRuler, me: Backpack }
    : skin === "cafe" ? { atlas: BookHeart, points: BookOpen, practice: NotebookPen, me: Cat } : {};
  return NAV.map((n) => challenge && n.page === "practice"
    ? { ...n, label: "挑战", icon: Trophy }
    : { ...n, icon: icons[n.page] ?? n.icon });
};

export default function JuniorApp() {
  const rawBook = useStore((s) => s.settings.book);
  const [resources] = useState(() => createBookShelf(BOOKS.filter(b => b.ready).map(b => b.id), loadOpenAtlas));
  const { ready, failed } = useSyncExternalStore(resources.subscribe, resources.get);
  const [priv, setPriv] = useState<Atlas | null>(null);
  const dataset = useStore((s) => s.settings.dataset);
  const selected = bookById(rawBook);
  const book = selected.ready ? selected.id : "7a";
  useEffect(() => {
    void resources.select(book);
  }, [book, resources]);
  useEffect(() => {
    const retry = () => { for (const id of Object.keys(resources.get().failed)) void resources.retry(id); };
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [resources]);
  const first = ready["7a"];
  useEffect(() => {
    let live = true;
    if (import.meta.env.DEV && first) void loadPrivateAtlas(first).then(v => { if (live) setPriv(v); }, () => {});
    return () => { live = false; };
  }, [first]);
  const open = useMemo(() => ready[book] ? withShelf(ready[book], BOOKS.flatMap(b => ready[b.id] ? [ready[b.id]] : [])) : null, [ready, book]);
  const atlas = dataset === "private" && priv ? priv : open;
  const progressId = atlas?.kind === "open" ? PROGRESS_ID : atlas?.id;
  const [activeId, setActiveId] = useState<string>();
  useEffect(() => {
    if (!progressId) return;
    store.useDataset(progressId);
    setActiveId(progressId);
  }, [progressId]);
  if (failed[book] && !atlas)
    return (
      <div className="boot">
        <Logo />
        <p role="alert">{bookById(book).name}：{failed[book]}</p>
        <button className="btn btn-primary" onClick={() => void resources.retry(book)}>
          重试本册
        </button>
        {BOOKS.filter(b => b.id !== book && ready[b.id]).map(b => <button key={b.id} className="btn btn-ghost btn-sm"
          onClick={() => { go({ page: "today" }); store.settings({ book: b.id, startLevel: store.get().settings.starts[b.id] ?? 0, challenge: false }); }}>
          打开{b.short}
        </button>)}
      </div>
    );
  if (!atlas || activeId !== progressId)
    return <AppSkeleton label="正在加载课本词库" />;
  return (
    <AtlasContext.Provider value={atlas}>
      {atlas.kind === "open" && Object.keys(failed).length > 0 && (
        <aside role="status" className="p-card">
          部分词库未加载，本册可继续学习。跨册复习将在对应词库恢复后补齐。
          {BOOKS.filter(b => failed[b.id]).map(b => <button key={b.id} className="btn btn-ghost btn-sm"
            onClick={() => void resources.retry(b.id)}>重试{b.short}</button>)}
        </aside>
      )}
      <Shell privateAvailable={!!priv} />
    </AtlasContext.Provider>
  );
}

function Shell({ privateAvailable }: { privateAvailable: boolean }) {
  const { route, word } = useLocation();
  // Keep the currently mounted learning surface safe too: view transitions,
  // back/forward, or grade change can update the address before it unmounts.
  // The URL check covers the complementary gap before it mounts.
  const practicing = route.page === "learn" || route.page === "practice";
  useLayoutEffect(() => {
    if (practicing) return holdUpdate();
  }, [practicing]);
  const nav = useNav();
  const skin = useStore((s) => s.progress.game.skin);
  const delta = skin === "delta";
  const challenge = useStore((s) => s.settings.challenge);
  const onboarded = useStore((s) => s.settings.onboarded);
  const account = useAccount();
  setCouponsOff(noTeacher(account));
  const free = route.page === "about";
  const eggTap = useEggChest();
  const [palette, setPalette] = useState(false);
  const [splash, setSplash] = useState(shouldShowSplash);
  const focus = route.page === "learn";
  const bookName = bookTag(useStore((s) => s.settings.book));
  useEarnDaily();
  useBadgeToasts();
  useConstellations();

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.tagName === "INPUT" || t.tagName === "TEXTAREA";
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      } else if (e.key === "/" && !typing && !focus) {
        e.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [focus]);

  useEffect(() => {
    if (!word) window.scrollTo({ top: 0 });
  }, [route.page]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = window.setTimeout(() => {
      void import("./pages/Atlas").catch(() => {});
      void import("./pages/Points").catch(() => {});
      void import("./pages/Practice").catch(() => {});
      void import("./pages/Me").catch(() => {});
    }, 900);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className={`app ${focus ? "is-focus" : ""}`}>
      {!focus && (
        <header className="topbar">
          <div className="topbar-brand">
            <a className="topbar-logo" href="#/" aria-label="首页" onClick={eggTap}>
              <Logo compact />
            </a>
            <BookSwitcher />
          </div>
          <nav className="topnav" aria-label="主导航">
            {nav.map(({ page, label, icon: Icon }) => (
              <a key={page} href={page === "today" ? "#/" : `#/${page}`} className={route.page === page ? "is-on" : ""} aria-current={route.page === page ? "page" : undefined}>
                {delta && <DeltaTabIcon page={challenge && page === "practice" ? "challenge" : page} />}
                {(skin === "pixel" || skin === "cafe") && <Icon size={18} />}
                {label}
              </a>
            ))}
          </nav>
          <div className="topbar-tools">
            <ContactButton />
            <button className="search-pill" onClick={() => setPalette(true)} aria-label="搜索单词">
              <Search size={17} />
              <span>搜索单词</span>
              <kbd>⌘K</kbd>
            </button>
            <TreasuryButton />
            <BadgeButton />
            <AmbiencePicker />
            <SkinButton />
          </div>
        </header>
      )}

      <main className="main" id="main">
        <Suspense fallback={<PageSkeleton />}>
          {route.page === "today" && <Today />}
          {route.page === "atlas" && <AtlasPage route={route} />}
          {route.page === "learn" && <Learn />}
          {route.page === "practice" && (challenge ? <Challenge /> : <Practice />)}
          {route.page === "points" && <PointsPage />}
          {route.page === "me" && <Me privateAvailable={privateAvailable} />}
          {route.page === "about" && <About />}
        </Suspense>
      </main>

      {!focus && (
        <footer className="footer">
          <Logo compact />
          <p>
            {bookName} · 插画大部分由老师制作，部分插画与美音来自开源项目「词光」 ·{" "}
            <a className="footer-about" href="#/about">
              关于
            </a>
          </p>
        </footer>
      )}

      {!focus && (
        <nav className="tabbar" aria-label="主导航">
          {nav.map(({ page, label, icon: Icon }) => (
            <a key={page} href={page === "today" ? "#/" : `#/${page}`} className={route.page === page ? "is-on" : ""} aria-current={route.page === page ? "page" : undefined}>
              {delta && page !== "today" && !(challenge && page === "practice") ? (
                <DeltaTabIcon page={page} />
              ) : (
                <Icon size={22} strokeWidth={route.page === page ? 2.1 : 1.7} className={`tab-ico tab-ico-${challenge && page === "practice" ? "challenge" : page}`} />
              )}
              <span>{label}</span>
            </a>
          ))}
        </nav>
      )}

      <WordSheet id={word} />
      <Palette open={palette} onClose={() => setPalette(false)} />
      {!onboarded && !free && !splash && <Onboarding />}
      {splash && <Splash onDone={() => setSplash(false)} />}
      <TreasurySheet />
      <BadgeSheet />
      <ChestAutoPop />
      <Toasts />
      <AmbienceController />
    </div>
  );
}

function WordSheet({ id }: { id: string | null }) {
  const atlas = useAtlas();
  const opened = id !== null;
  useEffect(() => {
    if (opened && store.get().settings.sfx) void cue("page");
  }, [opened]);
  const { entry, error } = useEntry(id);
  const ref = id ? atlas.byId.get(id) : undefined;
  // 别的册的词（从复习、错题里点开的）不在本册的顺序里，不显示上一个 / 下一个
  const inBook = !!ref && atlas.words[ref.order]?.id === ref.id;
  const neighbor = useCallback(
    (d: number) => {
      if (!ref || !inBook) return;
      const n = atlas.words[ref.order + d];
      if (n) go(currentLocation().route, n.id, true);
    },
    [atlas, ref, inBook],
  );
  useEffect(() => {
    if (!id) return;
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "INPUT") return;
      if (e.key === "ArrowLeft") neighbor(-1);
      if (e.key === "ArrowRight") neighbor(1);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [id, neighbor]);
  return (
    <Sheet open={!!id} onClose={closeWord} label={ref ? `${ref.word} 词条` : "词条"} wide>
      {entry ? (
        <EntryView key={entry.id} entry={entry} />
      ) : error ? (
        <p className="sheet-error">{error}</p>
      ) : (
        <span className="spinner" />
      )}
      {ref && inBook && (
        <nav className="sheet-nav" aria-label="切换词条">
          <button className="icon-btn" onClick={() => neighbor(-1)} disabled={ref.order === 0} aria-label="上一个">
            <ChevronLeft size={20} />
          </button>
          <span>
            {(ref.order + 1).toLocaleString()} / {atlas.count.toLocaleString()}
          </span>
          <button className="icon-btn" onClick={() => neighbor(1)} disabled={ref.order >= atlas.count - 1} aria-label="下一个">
            <ChevronRight size={20} />
          </button>
        </nav>
      )}
    </Sheet>
  );
}

export { openWord };
