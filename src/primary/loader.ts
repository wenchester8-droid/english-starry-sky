import { bookBase } from "../lib/bookAssets";
import type { PrimaryBook, PrimaryClip, PrimaryPage, PrimaryVideo } from "./types";

const privateBooks = new Set(["3a", "3b", "4a", "4b", "5a", "5b", "6a", "6b"]);
const cache = new Map<string, Promise<PrimaryBook>>();

function isLocalHost(): boolean {
  if (typeof location === "undefined") return false;
  return /^(localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.|10\.)/.test(location.hostname);
}

/** 计算小学教材根地址：本机开发/预览优先读本地独立资源目录，线上读免费分流资源库 */
export function primaryAssetRoot(bookId: string): string {
  const localPrefix = /^[34][ab]$/.test(bookId) ? "/_primary1/" : "/_primary2/";
  if (import.meta.env?.DEV || isLocalHost()) {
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

export function loadPrimaryBook(bookId: string): Promise<PrimaryBook> {
  const hit = cache.get(bookId);
  if (hit) return hit;
  const pending = fetchBook(bookId).catch(error => {
    cache.delete(bookId);
    throw error;
  });
  cache.set(bookId, pending);
  return pending;
}

async function fetchBook(bookId: string): Promise<PrimaryBook> {
  const roots = [primaryAssetRoot(bookId)];
  const remote = `${bookBase(bookId)}primary/${bookId}/`;
  if (!privateBooks.has(bookId) && !roots.includes(remote)) roots.push(remote);

  let lastErr: Error | null = null;
  for (const root of roots) {
    try {
      const res = await fetch(`${root}book.json`, { cache: "no-store", credentials: "same-origin" });
      if (res.status === 401 && privateBooks.has(bookId)) {
        throw new Error("登录状态已失效，请刷新页面重新登录");
      }
      if (!res.ok) continue;
      const raw = (await res.json()) as PrimaryBook;
      if (raw.id !== bookId) throw new Error("教材册号不匹配");
      return hydratePrimaryBook(raw, root);
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
    }
  }
  throw lastErr ?? new Error("这册小学教材还在整理中，敬请期待");
}

type VideoIndex = Record<number, PrimaryVideo[]>;
const videoIndexes = new Map<string, Promise<VideoIndex | null>>();

export function loadPageVideos(bookId: string) {
  if (!privateBooks.has(bookId) || bookId === "6b") return Promise.resolve(null);
  const hit = videoIndexes.get(bookId);
  if (hit) return hit;
  const base = import.meta.env?.DEV || isLocalHost() ? "/_book-videos" : "/api/book-videos";
  const pending = fetch(`${base}/${bookId}/index.json`, { cache: "no-store", signal: AbortSignal.timeout?.(6000) })
    .then(async res => {
      if (!res.ok) throw Error(String(res.status));
      const index: VideoIndex = await res.json();
      for (const videos of Object.values(index)) {
        for (const video of videos) video.src = resolveAsset(video.src, primaryAssetRoot(bookId));
      }
      return index;
    }).catch(() => {
      videoIndexes.delete(bookId);
      return null;
    });
  videoIndexes.set(bookId, pending);
  return pending;
}

export async function loadSearchIndex(): Promise<Record<string, [string, string, string][]> | null> {
  const url = import.meta.env?.DEV || isLocalHost() ? "/_primary-search.json" : "/api/primary/search.json";
  const res = await fetch(url, { cache: "no-store" });
  if (res.status === 401) return null;
  if (!res.ok) throw Error(String(res.status));
  return res.json();
}
