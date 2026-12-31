import { bookBase } from "../lib/bookAssets";
import type { PrimaryBook, PrimaryClip, PrimaryPage } from "./types";

const privateBooks = new Set(["3a", "3b", "4a", "4b", "5a", "5b", "6a", "6b"]);
const cache = new Map<string, PrimaryBook>();

function isLocalHost(): boolean {
  if (typeof location === "undefined") return false;
  return /^(localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.|10\.)/.test(location.hostname);
}

/** 计算小学教材根地址：本机开发/预览优先读本地独立资源目录，线上读免费分流资源库 */
export function primaryAssetRoot(bookId: string): string {
  const localPrefix = /^[34][ab]$/.test(bookId) ? "/_primary1/" : "/_primary2/";
  if (import.meta.env.DEV || isLocalHost()) {
    return `${localPrefix}primary/${bookId}/`;
  }
  if (privateBooks.has(bookId)) return `/api/primary/${bookId}/`;
  return `${bookBase(bookId)}primary/${bookId}/`;
}

function resolveAsset(rel: string, base: string): string {
  const originBase = base.startsWith("http") ? base : new URL(base, location.origin).href;
  const resolved = new URL(rel, originBase);
  if (resolved.origin !== new URL(originBase).origin) {
    throw new Error("教材资源地址不合法");
  }
  return resolved.href;
}

export function hydratePrimaryBook(raw: PrimaryBook, base: string): PrimaryBook {
  if (!raw?.id || !Array.isArray(raw.pages) || raw.pages.length === 0) {
    throw new Error("教材数据为空");
  }
  const mapClip = (c: PrimaryClip): PrimaryClip => ({
    ...c,
    audio: resolveAsset(c.audio, base),
  });
  const mapPage = (p: PrimaryPage): PrimaryPage => ({
    ...p,
    videos: p.videos?.map(v => ({ ...v, src: resolveAsset(v.src, base) })),
    image: resolveAsset(p.image, base),
    clips: p.clips.map(mapClip),
  });
  return {
    ...raw,
    cover: resolveAsset(raw.cover, base),
    pages: raw.pages.map(mapPage),
  };
}

export async function loadPrimaryBook(bookId: string): Promise<PrimaryBook> {
  const hit = cache.get(bookId);
  if (hit) return hit;

  const roots = [primaryAssetRoot(bookId)];
  const remote = `${bookBase(bookId)}primary/${bookId}/`;
  if (!privateBooks.has(bookId) && !roots.includes(remote)) roots.push(remote);

  const videoBase = import.meta.env.DEV ? "/_book-videos" : "/api/book-videos";
  const videos = privateBooks.has(bookId) && bookId !== "6b"
    ? fetch(`${videoBase}/${bookId}/index.json`, { cache: "no-store", signal: AbortSignal.timeout?.(6000) })
        .then(r => r.ok ? r.json() : null).catch(() => null)
    : null;
  let lastErr: Error | null = null;
  for (const root of roots) {
    try {
      const res = await fetch(`${root}book.json`, { cache: "no-store", credentials: "same-origin" });
      if (res.status === 401 && privateBooks.has(bookId)) {
        throw new Error("登录状态已失效，请刷新页面重新登录");
      }
      if (!res.ok) continue;
      const raw = (await res.json()) as PrimaryBook;
      const index = await videos;
      if (index) for (const page of raw.pages) page.videos = index[page.pageNo];
      const hydrated = hydratePrimaryBook(raw, root);
      cache.set(bookId, hydrated);
      return hydrated;
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
    }
  }
  throw lastErr ?? new Error("这册小学教材还在整理中，敬请期待");
}
