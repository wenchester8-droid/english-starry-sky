import { flush, store } from "../store/store";
import { onUpdateSafePoint, protectedRoute, updateHeld, updateQueue } from "./updateGuard";
export const BUILD = __BUILD__;
const KEY = "app:reloaded-for";
const read = () => { try { return sessionStorage.getItem(KEY); } catch { return null; } };
const write = (v: string) => { try { sessionStorage.setItem(KEY, v); } catch { /* 无痕模式 */ } };

export function watchForUpdates() {
  if (!import.meta.env.PROD) return;
  const here = new URL(location.href);
  if (here.searchParams.get("v") === BUILD) {
    here.searchParams.delete("v");
    history.replaceState(history.state, "", here.toString());
  }
  const online = () => navigator.onLine !== false;
  const serverBuild = async (): Promise<unknown> => {
    if (!online()) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, {
        cache: "no-store", signal: controller.signal,
      });
      if (response.ok) return (await response.json()).v;
    } catch { /* 离线、弱网或认证页：保留当前会话和待更新版本。 */ }
    finally { clearTimeout(timeout); }
  };
  const queue = updateQueue({
    current: BUILD, seen: v => read() === v || new URL(location.href).searchParams.get("v") === v,
    safe: () => online() && document.visibilityState === "visible" && !protectedRoute(location.hash) && !updateHeld() && !store.get().saveError,
    prepare: async () => {
      await navigator.serviceWorker?.getRegistration().then(reg => reg?.update()).catch(() => null);
      flush();
    },
    confirm: serverBuild,
    apply: v => { write(v); const u = new URL(location.href); u.searchParams.set("v", v); location.replace(u.toString()); },
  });
  let timer: ReturnType<typeof setTimeout>, checking = false, checkAgain = false;
  const safePoint = () => { clearTimeout(timer); timer = setTimeout(() => { void queue.tryApply().catch(() => {}); }, 250); };
  const check = async () => {
    if (!online() || document.visibilityState !== "visible") return;
    if (checking) { checkAgain = true; return; }
    checking = true;
    try { await queue.offer(await serverBuild()); }
    catch { /* 下次回前台、联网或离开练习时再核验。 */ }
    finally {
      checking = false;
      if (checkAgain) { checkAgain = false; void check(); }
    }
  };
  onUpdateSafePoint(safePoint);
  window.addEventListener("hashchange", safePoint);
  window.addEventListener("online", () => { void check(); });
  window.addEventListener("focus", () => { void check(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) void check(); });
  void check();
}
