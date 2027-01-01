import type { Atlas, WordRef } from "./types";

export type SearchBook = Pick<Atlas, "book" | "words" | "count" | "img">;

function scored(atlas: SearchBook, raw: string): [number, WordRef][] {
  const q = raw.trim().toLowerCase();
  if (!q) return [];
  const zh = /[一-鿿]/.test(q);
  const hits: [number, WordRef][] = [];
  for (const w of atlas.words) {
    let score = 0;
    if (zh) {
      const i = w.zh.indexOf(q);
      if (i >= 0) score = 60 - Math.min(40, i) - w.zh.length * 0.2;
    } else {
      const word = w.word.toLowerCase();
      if (word === q) score = 1000;
      else if (word.startsWith(q)) score = 500 - word.length;
      else if (word.includes(q)) score = 200 - word.indexOf(q) - word.length;
    }
    if (score > 0) hits.push([score, w]);
  }
  return hits;
}

/** 在一册里搜（图鉴页用） */
export function searchAtlas(atlas: Atlas, raw: string, limit = 40): WordRef[] {
  const hits = scored(atlas, raw);
  hits.sort((a, b) => b[0] - a[0] || a[1].order - b[1].order);
  return hits.slice(0, limit).map((h) => h[1]);
}

/** 所有做好的册一起搜（顶上的搜索框用）：分数一样时当前这册排前面，再按年级顺序 */
export function searchShelf(atlas: Atlas, raw: string, limit: number, shelf: SearchBook[] = atlas.shelf ?? [atlas]) {
  const hits: { score: number; w: WordRef; book?: string; rank: number }[] = [];
  const seen = new Set<string>();
  shelf.forEach((b, i) => {
    for (const [score, w] of scored(b, raw)) hits.push({ score, w, book: b.book, rank: b === atlas || b.book === atlas.book ? -1 : i });
  });
  hits.sort((a, b) => b.score - a.score || a.rank - b.rank || a.w.order - b.w.order);
  return hits.filter((h) => !seen.has(h.w.id) && seen.add(h.w.id)).slice(0, limit);
}

