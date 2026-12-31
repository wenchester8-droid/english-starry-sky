import { lazy, Suspense, useEffect, useState } from "react";
import { loginExpired, refresh, useAccount } from "./lib/cloud";
import { store, useStore } from "./store/store";
import { Gate } from "./ui/Gate";
import { Logo } from "./ui/Logo";
import { isPrimaryBookId, PRIMARY_BOOKS } from "./primary/types";

// A missing lazy bundle should leave a useful recovery screen (e.g. stale WebView
// shell immediately after release, or a temporary disconnect), not a blank root.
const loadFailed = () => ({ default: () => <div className="boot">
  <Logo /><p role="alert">学习页面暂时没加载成功，请检查网络后重试。</p>
  <button className="btn btn-primary" onClick={() => location.reload()}>重新加载</button>
</div> });
const JuniorApp = lazy(() => import("./JuniorApp").catch(loadFailed));
const PrimaryEntry = lazy(() => import("./primary/PrimaryEntry").catch(loadFailed));
const directPrimary = () => {
  const match = /^#\/primary\/([3-6][ab])$/.exec(location.hash);
  return match && PRIMARY_BOOKS.some(b => b.id === match[1] && b.ready) ? match[1] : null;
};
const Boot = () => <div className="boot" aria-busy="true"><Logo /><span className="spinner" /></div>;

function useTheme() {
  const student = useAccount();
  const skin = useStore((s) => s.progress.game.skin);
  const isPrimary = isPrimaryBookId(useStore((s) => s.settings.book));
  const activeSkin = student && !isPrimary && skin !== "base" ? skin : null;
  const theme = useStore((s) => s.settings.theme);
  useEffect(() => {
    const root = document.documentElement;
    if (isPrimary) {
      delete root.dataset.skin;
      root.dataset.theme = "light";
      root.dataset.primary = "1";
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#F6F1E7");
      return;
    }
    delete root.dataset.primary;
    if (activeSkin) root.dataset.skin = activeSkin;
    else delete root.dataset.skin;
    if (theme === "system") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", theme);
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const paint = () => {
      const dark = theme === "dark" || (theme === "system" && mq.matches);
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", activeSkin === "ocean" ? "#041936" : activeSkin === "shanhai" ? (dark ? "#162f31" : "#faf1da") : activeSkin === "sakura" ? (dark ? "#322739" : "#fff3f7") : activeSkin === "pixel" ? (dark ? "#102633" : "#eef6dd") : activeSkin === "cafe" ? (dark ? "#301f20" : "#fff5e6") : activeSkin === "agent" ? "#0b1426" : activeSkin === "genshin" ? "#213852" : activeSkin === "delta" ? "#0a1214" : activeSkin === "fantasy" ? (dark ? "#141934" : "#eff4ff") : dark ? "#0D1120" : "#F6F1E7");
    };
    paint();
    // Keep the browser bar in step when the system flips light/dark.
    mq.addEventListener("change", paint);
    return () => mq.removeEventListener("change", paint);
  }, [theme, activeSkin, isPrimary]);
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

