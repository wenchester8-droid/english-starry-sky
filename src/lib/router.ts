import { signalUpdateSafePoint } from "./updateGuard";
import { useSyncExternalStore } from "react";
import { transition } from "./motion";

export type Route =
  | { page: "today" }
  | { page: "atlas"; topic?: string; level?: string; q?: string; view?: string }
  | { page: "learn" }
  | { page: "practice" }
  | { page: "points"; unit?: string; sec?: "points" }
  | { page: "me" }
  | { page: "about" };

export interface Location {
  route: Route;
  /** Word sheet open on top of the route. */
  word: string | null;
}

function parse(hash: string): Location {
  const [path, query = ""] = hash.replace(/^#/, "").split("?");
  const params = new URLSearchParams(query);
  const word = params.get("w");
  const seg = path.split("/").filter(Boolean);
  let route: Route = { page: "today" };
  if (seg[0] === "atlas")
    route = { page: "atlas", topic: params.get("topic") || undefined, level: params.get("level") || undefined, q: params.get("q") || undefined, view: params.get("view") || undefined };
  else if (seg[0] === "learn") route = { page: "learn" };
  else if (seg[0] === "practice") route = { page: "practice" };
  else if (seg[0] === "points") route = { page: "points", unit: params.get("unit") || undefined, sec: params.get("sec") === "points" ? "points" : undefined };
  else if (seg[0] === "me") route = { page: "me" };
  else if (seg[0] === "about") route = { page: "about" };
  else if (seg[0] === "w" && seg[1]) return { route: { page: "atlas" }, word: decodeURIComponent(seg[1]) };
  return { route, word };
}

export function href(route: Route, word?: string | null) {
  const params = new URLSearchParams();
  if (route.page === "atlas") {
    if (route.topic) params.set("topic", route.topic);
    if (route.level) params.set("level", route.level);
    if (route.q) params.set("q", route.q);
    if (route.view) params.set("view", route.view);
  }
  if (route.page === "points" && route.unit) params.set("unit", route.unit);
  if (route.page === "points" && route.sec) params.set("sec", route.sec);
  if (word) params.set("w", word);
  const q = params.toString();
  return `#/${route.page === "today" ? "" : route.page}${q ? `?${q}` : ""}`;
}

// The primary app owns its URL while the junior tree is unmounted and writes
// with history.replaceState (which deliberately does not dispatch hashchange).
// A re-mounted junior tree must therefore read the *actual* hash, not that
// tree's old module-level snapshot. Cache by hash so React sees a stable
// snapshot reference whenever the URL is unchanged.
let lastHash = location.hash;
let loc = parse(lastHash);
const subs = new Set<() => void>();
function readLocation() {
  if (location.hash !== lastHash) {
    lastHash = location.hash;
    loc = parse(lastHash);
  }
  return loc;
}
function notifyLocation() {
  readLocation();
  signalUpdateSafePoint();
  subs.forEach(f => f());
}
window.addEventListener("hashchange", () => {
  const pageChange = parse(location.hash).route.page !== loc.route.page;
  // Read the current hash in the transition callback, not a route captured
  // before the user navigated again.
  const next = parse(location.hash);
  if (pageChange && !next.word) transition(notifyLocation);
  else notifyLocation();
});

export const useLocation = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    readLocation,
  );

export function go(route: Route, word?: string | null, replace = false) {
  const prior = readLocation();
  const h = href(route, word);
  if (replace) history.replaceState(null, "", h);
  else history.pushState(null, "", h);
  if (route.page !== prior.route.page && !replace) transition(notifyLocation);
  else notifyLocation();
}

export const openWord = (id: string) => go(readLocation().route, id);
export const closeWord = () => go(readLocation().route, null);
export const currentLocation = readLocation;
