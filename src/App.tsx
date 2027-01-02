import { lazy, Suspense, useEffect, useState } from "react";
import { loginExpired, refresh, useAccount } from "./lib/cloud";
import { store, useStore } from "./store/store";
import { Gate } from "./ui/Gate";
import { Logo } from "./ui/Logo";
import { AppSkeleton } from "./ui/Skeleton";
import { isPrimaryBookId, PRIMARY_BOOKS } from "./primary/types";
import { loadPrimaryBook } from "./primary/loader";
import { parsePrimaryHash } from "./primary/route";
import { warmOpenAtlas } from "./atlas/data";
import { bookById } from "./lib/books";

const RELOAD_KEY = "app:chunk-reload-at";
function forceReload() {
  void navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {});
  const u = new URL(location.href);
  u.searchParams.set("v", String(Date.now()));
  location.replace(u.toString());
}

// A missing lazy bundle (usually stale shell right after a release) auto-reloads once
// with a cache-busting URL; if it still fails (e.g. offline), show a recovery screen.
export const loadFailed = () => {
  try {
    const prev = Number(sessionStorage.getItem(RELOAD_KEY) || "0");
    if (navigator.onLine !== false && Date.now() - prev > 15000) {
      sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
      forceReload();
      return { default: Boot };
    }
  } catch { /* ignore private mode */ }
  return { default: () => <div className="boot">
    <Logo /><p role="alert">学习页面暂时没加载成功，请检查网络后重试。</p>
    <button className="btn btn-primary" onClick={forceReload}>重新加载</button>
  </div> };
};
// 会话及直达链接都已确认。首次加载学段代码时并行读取当前册。
const JuniorApp = lazy(() => {
  const book = bookById(store.get().settings.book);
  warmOpenAtlas(book.ready ? book.id : "7a");
  return import("./JuniorApp").catch(loadFailed);
});
const PrimaryEntry = lazy(() => {
  void loadPrimaryBook(store.get().settings.book).catch(() => {});
  if (parsePrimaryHash(location.hash).route === "today") void import("./pages/Today").catch(() => {});
  return import("./primary/PrimaryEntry").catch(loadFailed);
});
const directPrimary = () => {
  const match = /^#\/primary\/([3-6][ab])$/.exec(location.hash);
  return match && PRIMARY_BOOKS.some(b => b.id === match[1] && b.ready) ? match[1] : null;
};
const Boot = () => <AppSkeleton />;

function useTheme() {
  const student = useAccount();
  const skin = useStore((s) => isPrimaryBookId(s.settings.book) ? s.settings.primarySkin : s.progress.game.skin);
  const isPrimary = isPrimaryBookId(useStore((s) => s.settings.book));
  const activeSkin = student && skin !== "base" ? skin : null;
  const theme = useStore((s) => isPrimary ? "light" : s.settings.theme);
  const glass = useStore((s) => s.settings.glass);
  useEffect(() => {
    const root = document.documentElement;
    if (isPrimary) root.dataset.primary = "1";
    else delete root.dataset.primary;
    if (activeSkin) root.dataset.skin = activeSkin;
    else delete root.dataset.skin;
    root.dataset.glass = glass || "balanced";
    if (theme === "system") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", theme);
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const paint = () => {
      const dark = theme === "dark" || (theme === "system" && mq.matches);
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", activeSkin === "frozen" ? "#edf7ff" : activeSkin === "mixue" ? "#fff6ed" : activeSkin === "ocean" ? "#041936" : activeSkin === "shanhai" ? (dark ? "#162f31" : "#faf1da") : activeSkin === "sakura" ? (dark ? "#322739" : "#fff3f7") : activeSkin === "pixel" ? (dark ? "#102633" : "#eef6dd") : activeSkin === "cafe" ? (dark ? "#301f20" : "#fff5e6") : activeSkin === "agent" ? "#0b1426" : activeSkin === "genshin" ? "#213852" : activeSkin === "delta" ? "#0a1214" : activeSkin === "fantasy" ? (dark ? "#141934" : "#eff4ff") : isPrimary ? "#F6F1E7" : dark ? "#0D1120" : "#F6F1E7");
    };
    paint();
    // Keep the browser bar in step when the system flips light/dark.
    mq.addEventListener("change", paint);
    return () => mq.removeEventListener("change", paint);
  }, [theme, glass, activeSkin, isPrimary]);

  // 滚动自动稳重（iOS 27）：页面向下滚动时自动浮现顶部渐隐玻璃层并加深底栏，防文字叠字晃眼
  useEffect(() => {
    const root = document.documentElement;
    let last = false;
    const syncScroll = () => {
      const next = window.scrollY > 14;
      if (next !== last) {
        last = next;
        if (next) root.dataset.scrolled = "1";
        else delete root.dataset.scrolled;
      }
    };
    syncScroll();
    window.addEventListener("scroll", syncScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", syncScroll);
      delete root.dataset.scrolled;
    };
  }, []);

  return theme;
}

export default function App() {
  const account = useAccount();
  const book = useStore(s => s.settings.book);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  useTheme();
  useEffect(() => {
    void refresh().catch((e) => setError(e.message)).finally(() => setChecking(false));
  }, []);
  // 整册直达链接在登录成功后生效，正常访问首页仍沿用原来的选册。
  useEffect(() => {
    if (!account || checking) return;
    const openPrimary = () => {
      const target = directPrimary();
      if (!target) return;
      const { book, lastJuniorBook } = store.get().settings;
      history.replaceState(null, "", "#/");
      if (book !== target) {
        store.settings({ book: target, lastJuniorBook: isPrimaryBookId(book) ? lastJuniorBook : book, challenge: false, onboarded: true });
      }
    };
    openPrimary();
    window.addEventListener("hashchange", openPrimary);
    return () => window.removeEventListener("hashchange", openPrimary);
  }, [account, checking]);
  if (checking) return <Boot />;
  if (!account) return <Gate initialError={loginExpired ? "登录状态已失效，请重新登录。若在微信里反复退出，请点右上角「…」选择「在浏览器打开」。" : error} />;
  const direct = directPrimary();
  if (direct && book !== direct) return <Boot />;
  return <Suspense fallback={<Boot />}>{isPrimaryBookId(book)
    ? <PrimaryEntry key={account.code + ":" + book} />
    : <JuniorApp key={account.code} />}</Suspense>;
}

