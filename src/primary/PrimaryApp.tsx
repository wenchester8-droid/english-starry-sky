import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Download,
  HeartHandshake,
  Bookmark,
  CircleCheck,
  Star,
  User,
  Volume2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BOOKS, bookById } from "../lib/books";
import { logout, queuePrimaryEdit, save, resolveConflict, useAccount, useSync } from "../lib/cloud";
import { cue } from "../lib/sound";
import { dayKey, exportBackup, store, useStore } from "../store/store";
import { FeedbackPanel } from "../ui/AdminContact";
import { AccountBar } from "../ui/AccountBar";
import { PageSlider, pageLabel } from "./components/PageSlider";
import { ReadingRecord } from "./components/ReadingRecord";
import { Logo } from "../ui/Logo";
import { Toasts, toast } from "../ui/Toast";
import { primaryAudio } from "./audio";
import { BookStage, resolveVisiblePages } from "./components/BookStage";
import { ParentGuide } from "./components/ParentGuide";
import { Treasure } from "./components/Treasure";
import { loadPrimaryBook } from "./loader";
import { deviceId, pageStatus, study, type StudyEvent } from "./progress";
import "./styles.css";
import {
  EMPTY_PRIMARY,
  PRIMARY_BOOKS,
  isPrimaryBookId,
  primaryBookMeta,
  type PlayMode,
  type PrimaryBook,
} from "./types";

type PrimaryRoute = "book" | "treasure" | "parent" | "me" | "about";

function parsePrimaryHash(hash: string): { route: PrimaryRoute; page?: string } {
  const [path, query = ""] = hash.replace(/^#/, "").split("?");
  const seg = path.split("/").filter(Boolean)[0];
  const params = new URLSearchParams(query);
  const page = params.get("p") || undefined;
  if (seg === "treasure") return { route: "treasure", page };
  if (seg === "parent") return { route: "parent", page };
  if (seg === "about") return { route: "about" };
  if (seg === "me") return { route: "me", page };
  return { route: "book", page };
}

function buildPrimaryHash(route: PrimaryRoute, page?: string): string {
  const base = route === "book" ? "#/" : `#/${route}`;
  return route === "book" && page ? `${base}?p=${encodeURIComponent(page)}` : base;
}

function canAutoSpread(): boolean {
  if (typeof window === "undefined") return false;
  return window.innerWidth >= 860 && window.innerWidth > window.innerHeight;
}

const NAV_ITEMS: { id: PrimaryRoute; href: string; label: string; icon: typeof BookOpen }[] = [
  { id: "book", href: "#/", label: "课本", icon: BookOpen },
  { id: "parent", href: "#/parent", label: "陪学", icon: HeartHandshake },
  { id: "me", href: "#/me", label: "我的", icon: User },
];

export function PrimaryApp({ sampleBook }: { sampleBook?: PrimaryBook }) {
  const account = useAccount();
  const sync = useSync();
  const preview = !!sampleBook || account?.code === "primary-demo";
  const bookId = useStore((s) => (isPrimaryBookId(s.settings.book) ? s.settings.book : "3a"));
  const lastJuniorBook = useStore((s) => s.settings.lastJuniorBook ?? "7a");
  const sfxEnabled = useStore((s) => s.settings.sfx);
  const progress = useStore((s) => s.progress.primary) ?? EMPTY_PRIMARY;

  const saveError = useStore((s) => s.saveError);
  const [device] = useState(deviceId);
  const mark = progress.marks[bookId];
  const initial = parsePrimaryHash(typeof location !== "undefined" ? location.hash : "#/");
  const [route, setRoute] = useState<PrimaryRoute>(initial.route);
  const [pageId, setPageId] = useState<string>(initial.page || mark?.page || (progress.lastBook === bookId ? progress.lastPage : "u1-p04"));
  const [playMode, setPlayMode] = useState<PlayMode>("read");
  const [book, setBook] = useState<PrimaryBook | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toc = useRef<HTMLDialogElement>(null);
  const [focus, setFocus] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);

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

  // 同步原站哈希网址（#/、#/treasure、#/parent、#/me、#/about）
  useEffect(() => {
    const onHash = () => {
      const parsed = parsePrimaryHash(location.hash);
      primaryAudio.stop();
      setPlayMode("read");
      setRoute(parsed.route);
      if (parsed.page) setPageId(parsed.page);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const navigate = useCallback((nextRoute: PrimaryRoute, nextPage?: string) => {
    primaryAudio.stop();
    setPlayMode("read");
    if (nextRoute !== "book") void save();
    setRoute(nextRoute);
    if (nextPage) setPageId(nextPage);
    const targetHash = buildPrimaryHash(nextRoute, nextPage ?? (nextRoute === "book" ? pageId : undefined));
    if (location.hash !== targetHash) {
      history.pushState(null, "", targetHash);
    }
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
    if (store.get().progress.primary?.marks[bookId]?.page !== pageId) handleStudy({ page: pageId });
  }, [book, bookId, pageId, route]);

  const openPage = (nextPageId: string, nextMode: PlayMode = "read", clip?: string) => {
    primaryAudio.stop();
    setTocOpen(false);
    if (mark?.page !== nextPageId || clip) handleStudy({ page: nextPageId, clip });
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
    if (earned) toast("太棒了，点亮 1 颗今日小星星 ⭐", "ok");
    if (!prev.stickers.includes(unit.sticker.id) && next.stickers.includes(unit.sticker.id)) {
      toast("恭喜解锁 " + unit.sticker.name + unit.sticker.emoji, "ok");
    }
  };

  const switchToJunior = () => {
    primaryAudio.stop();
    void save();
    const valid = BOOKS.some((b) => b.id === lastJuniorBook && b.ready) ? lastJuniorBook : "7a";
    const starts = store.get().settings.starts;
    if (sfxEnabled) void cue("book");
    history.replaceState(null, "", "#/");
    store.settings({ book: valid, startLevel: starts[valid] ?? 0, challenge: false });
    setSwitcherOpen(false);
    if (valid in starts) toast(`已切换到${bookById(valid).name}`, "ok");
  };

  const handleLogout = async () => {
    primaryAudio.stop();
    try {
      await logout();
    } catch (e) {
      toast(e instanceof Error ? e.message : "暂时无法退出，请稍后再试", "warn");
    }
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
    const close = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".pb-play-pop, dialog[open]")) setFocus(false); };
    document.addEventListener("fullscreenchange", sync);
    window.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      window.removeEventListener("keydown", close);
      if (document.fullscreenElement === document.documentElement) void document.exitFullscreen().catch(() => {});
    };
  }, [focus, route]);

  const completed = tocOpen && book ? book.pages.filter(p => pageStatus(progress, bookId, [p]) === "已听完").length : 0;
  const activeTab = route === "treasure" ? "me" : route;

  return (
    <div className={`app pb-app ${route === "book" ? "is-book-view" : ""}`} data-reading={route === "book" && focus || undefined}>
      {/* 沿用「英语星空」原站顶栏结构：Logo + 选册菜单 + 主导航 + 工具区 */}
      <header className="topbar">
        <div className="topbar-brand">
          <a
            className="topbar-logo"
            href="#/"
            aria-label="课本首页"
            onClick={(e) => {
              e.preventDefault();
              navigate("book");
            }}
          >
            <Logo compact />
          </a>

          <div className="book-switch" ref={switcherRef}>
            <button
              className="book-switch-btn"
              onClick={() => setSwitcherOpen((o) => !o)}
              aria-haspopup="menu"
              aria-expanded={switcherOpen}
            >
              人教版{primaryBookMeta(bookId).name}
              <ChevronDown size={14} className="book-switch-chev" />
            </button>
            {switcherOpen && (
              <div className="book-switch-pop" role="menu">
                <p className="eyebrow">人教版 · 吴欣主编 · 小学英语（点读版）</p>
                <ul>
                  {PRIMARY_BOOKS.filter(b => !sampleBook || b.id === sampleBook.id).map((b) => (
                    <li key={b.id}>
                      <button
                        role="menuitemradio"
                        aria-checked={b.id === bookId}
                        className={`${b.id === bookId ? "is-on" : ""} ${b.ready || sampleBook ? "" : "is-soon"}`}
                        onClick={() => {
                          if (!b.ready && !sampleBook) toast(`${b.name}正在整理中，敬请期待`, "warn");
                          else if (b.id !== bookId) {
                            const next = progress.marks[b.id]?.page ?? "u1-p04";
                            setPageId(next);
                            history.replaceState(null, "", buildPrimaryHash(route, next));
                            store.settings({ book: b.id });
                            if (sfxEnabled) void cue("book");
                          }
                          setSwitcherOpen(false);
                        }}
                      >
                        <span>{b.name}</span>
                        {b.id === bookId ? <Check size={18} /> : !b.ready && <small>整理中</small>}
                      </button>
                    </li>
                  ))}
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
          {NAV_ITEMS.map(({ id, href, label }) => (
            <a
              key={id}
              href={href}
              className={activeTab === id ? "is-on" : ""}
              aria-current={activeTab === id ? "page" : undefined}
              onClick={(e) => {
                e.preventDefault();
                navigate(id);
              }}
            >
              {label}
            </a>
          ))}
        </nav>

        <div className="topbar-tools">
          {saveError && <span role="alert">本机保存失败，请导出备份</span>}
          {sync.state === "conflict" && (
            <button className="btn btn-ghost btn-sm" onClick={() => void resolveConflict()}>
              ⚠ 冲突
            </button>
          )}

          {route === "book" && wideLandscape && (
            <button
              className="pb-reading-btn pb-view-btn"
              onClick={() => setPreferSpread((v) => !v)}
              title={spreadMode ? "切换为单页特大视图" : "切换为左右双页摊开"}
            >
              {spreadMode ? "单页" : "双页"}
            </button>
          )}

          {route === "book" && (
            <button
              className="pb-reading-btn pb-focus-btn"
              title={focus ? "退出全屏（Esc）" : "全屏阅读"}
              onClick={toggleFullscreen}
            >
              {focus ? "退出全屏" : "全屏"}
            </button>
          )}

          <button
            className="pb-star-chip"
            onClick={() => navigate("me")}
            title="查看我的学习记录"
          >
            <Star size={17} fill="#ffc343" stroke="#c97909" /> {progress.totalStars}
          </button>
          {!sampleBook && <a className="icon-btn pb-about" href="#/about" onClick={(e) => {
            e.preventDefault();
            navigate("about");
          }}>关于</a>}
        </div>
      </header>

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
          <div className="pb-stage">
            <div className="p-card" style={{ padding: "22px 32px", fontWeight: 800 }}>
              正在翻开{primaryBookMeta(bookId).name}…
            </div>
          </div>
        ) : (
          <BookStage
            book={book}
            pageId={pageId}
            spreadMode={spreadMode}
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
          />
        )
      ) : (
        <main className="main pb-subpage">
          {route === "treasure" && book && (
            <Treasure book={book} currentUnit={unit?.id} progress={progress} today={today} onStartUnit={openPage} />
          )}

          {route === "parent" && book && (
            <ParentGuide
              book={book}
              progress={progress}
              today={today}
              studentName={account?.name ?? "小同学"}
              lastJuniorName={bookById(lastJuniorBook).name}
              onStartTask={openPage}
              onOpenBookPicker={() => setSwitcherOpen(true)}
              onSwitchJunior={switchToJunior}
              onLogout={preview ? undefined : () => void handleLogout()}
            />
          )}

          {route === "about" && (
            <div className="p-home p-profile">
              <header>
                <p className="eyebrow">小学英语 · 点读版</p>
                <h1 className="display">关于英语星空</h1>
                <p className="muted">点课文听原声，点书角翻页。键盘上的 ← ↑ 翻到上一页，→ ↓ 翻到下一页。</p>
              </header>
              <FeedbackPanel />
              <button className="btn btn-ghost" onClick={() => navigate("book")}>回到课本</button>
            </div>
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

      {/* 手机端沿用原站底部 .tabbar 结构 */}
      <nav className="tabbar" aria-label="主导航">
        {NAV_ITEMS.map(({ id, href, label, icon: Icon }) => (
          <a
            key={id}
            href={href}
            className={activeTab === id ? "is-on" : ""}
            aria-current={activeTab === id ? "page" : undefined}
            onClick={(e) => {
              e.preventDefault();
              navigate(id);
            }}
          >
            <Icon size={21} strokeWidth={route === id ? 2.2 : 1.7} />
            <span>{label}</span>
          </a>
        ))}
      </nav>

      {route === "book" && book && current >= 0 && (
        <PageSlider key={spreads.length} spreads={spreads} current={current} units={sections}
          onJump={openPage} onContents={() => { primaryAudio.stop(); setPlayMode("read"); setTocOpen(true); }} />
      )}

      {tocOpen && book && (
        <dialog ref={toc} className="pb-sheet-mask" aria-label="课本目录"
          onCancel={() => setTocOpen(false)} onClick={e => { if (e.target === e.currentTarget) setTocOpen(false); }}>
          <div className="pb-sheet">
            <div className="pb-sheet-head">
              <h2>全册目录</h2>
              <button onClick={() => setTocOpen(false)} aria-label="关闭"><X size={21} /></button>
            </div>
            <div className="pb-unit">
              <div><b>{primaryBookMeta(bookId).name}</b><small>已听完 {completed} / {book.pages.length} 页</small></div>
              <progress value={completed} max={book.pages.length} aria-label="全册听读进度" />
            </div>
            <div className="pb-chapters">
              {spreads.map((pages, i) => {
                const first = pages[0];
                const section = sections.find(u => u.id === first.unitId);
                const active = i === current;
                const status = pageStatus(progress, bookId, pages);
                return (
                  <div key={first.id}>
                    {first.unitId !== spreads[i - 1]?.[0].unitId && (
                      <h3>{section?.number ? `Unit ${section.number} · ` : ""}{section?.zh}</h3>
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

      <Toasts />
    </div>
  );
}
