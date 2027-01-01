import wordMapJson from "./word-map.json";
import { pageFindItems, pagePracticeLines, pageRoles, pagePlayAllClips, DAILY_TASKS, getDayRecord, type PlayMode, type PrimaryBook, type PrimaryClip, type PrimaryPage, type PrimaryProgress } from "../types";
import { DEFAULT_NEW_WORDS, dayWords, mastered, type WordStudy } from "./wordStudy";

const WORD_MAP: Record<string, string[][]> = wordMapJson;
export interface PrimaryWord {
  id: string; // stable across source clip changes: book, unit and normalized English spelling
  bookId: string;
  unit: string;
  clip: PrimaryClip;
  source: PrimaryPage;
}
const normal = (s: string) => s.normalize("NFKC").trim().toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ");
export function wordId(book: string, unit: string, text: string) {
  const n = normal(text);
  let hash = 2166136261;
  for (let i = 0; i < n.length; i++) hash = Math.imul(hash ^ n.charCodeAt(i), 16777619);
  const slug = n.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 42) || "word";
  return `${book}:${unit}:${slug}-${(hash >>> 0).toString(36)}`;
}

/** The map records only actual printed unit-word entries in already opened books.
 * A missing or changed source is never silently replaced by junior words or guessed entries. */
export function primaryVocabulary(book: PrimaryBook): PrimaryWord[] {
  const rows = WORD_MAP[book.id] ?? [];
  const clips = new Map(book.pages.flatMap(page => page.clips.map(clip => [clip.id, { page, clip }] as const)));
  const seen = new Set<string>();
  const words: PrimaryWord[] = [];
  for (const [clipId, unit, expected] of rows) {
    const data = clips.get(clipId);
    if (!data || data.clip.kind !== "item" || normal(data.clip.text) !== normal(expected) || !data.clip.audio || !data.clip.text.trim() || !data.clip.zh.trim() ||
      (unit !== "numbers" && !book.units.some(u => u.id === unit && u.ready))) continue;
    const { page, clip } = data;
    if (!["Words in each unit", "Vocabulary"].includes(page.title)) continue;
    const id = wordId(book.id, unit, clip.text);
    if (seen.has(id)) continue;
    seen.add(id);
    words.push({ id, bookId: book.id, unit, clip, source: page });
  }
  return words;
}
export function wordGroupName(book: PrimaryBook, group: string) {
  if (group === "numbers") return "数词补充";
  const unit = book.units.find(u => u.id === group);
  return unit ? `Unit ${unit.number} · ${unit.zh || unit.title}` : "附录词汇";
}
export function wordGroups(book: PrimaryBook, words: PrimaryWord[]) {
  return [...book.units.filter(u => u.ready && u.number > 0).map(u => u.id), "numbers"].filter(id => words.some(w => w.unit === id));
}
export function primaryWordPlan(book: PrimaryBook, words: PrimaryWord[], progress: WordStudy, today: string, currentUnit?: string) {
  const groups = wordGroups(book, words);
  const goal = progress.goals[book.id];
  const unit = goal?.unit && groups.includes(goal.unit) ? goal.unit : currentUnit && groups.includes(currentUnit) ? currentUnit : groups[0];
  const dailyNew = goal?.dailyNew ?? DEFAULT_NEW_WORDS;
  const allIds = new Set(words.map(w => w.id));
  const done = dayWords(progress, today, book.id);
  const answered = done.answered.filter(id => allIds.has(id));
  const learnedToday = done.fresh.filter(id => allIds.has(id));
  const already = new Set(answered);
  const dueAll = words.filter(w => !!progress.cards[w.id] && progress.cards[w.id].due <= today && !already.has(w.id))
    .sort((a, b) => progress.cards[a.id].due.localeCompare(progress.cards[b.id].due) || Number(progress.cards[a.id].correct) - Number(progress.cards[b.id].correct));
  // Keep the daily load child-sized; if more are due, one more group can be started immediately afterwards.
  const due = dueAll.slice(0, 12);
  const freshPool = words.filter(w => w.unit === unit && !progress.cards[w.id]);
  const fresh = freshPool.slice(0, Math.max(0, dailyNew - learnedToday.length));
  return { unit, groups, dailyNew, answered, learnedToday, due, dueAll, fresh, freshPool,
    doneReview: answered.length - learnedToday.length,
    learned: words.filter(w => !!progress.cards[w.id]).length,
    proficient: words.filter(w => mastered(progress.cards[w.id])).length };
}

export type WordFilter = "all" | "new" | "learning" | "mastered" | "due";
export function filterWords(words: PrimaryWord[], study: WordStudy, query: string, unit: string, status: WordFilter, today: string) {
  const q = normal(query);
  return words.filter(w => {
    if (unit !== "all" && w.unit !== unit) return false;
    if (q && !normal(w.clip.text).includes(q) && !normal(w.clip.zh).includes(q)) return false;
    const c = study.cards[w.id];
    switch (status) {
      case "new": return !c;
      case "learning": return !!c && !mastered(c);
      case "mastered": return mastered(c);
      case "due": return !!c && c.due <= today;
      default: return true;
    }
  });
}

/** Do not copy junior quiz labels or distractor content; use different meanings from this book only. */
export function answerOptions(word: PrimaryWord, words: PrimaryWord[]) {
  const answer = word.clip.zh.trim();
  const other = words.filter(w => w.id !== word.id && normal(w.clip.text) !== normal(word.clip.text) && w.clip.zh.trim() !== answer)
    .sort((a, b) => Number(b.unit === word.unit) - Number(a.unit === word.unit));
  const meanings = [...new Set(other.map(w => w.clip.zh.trim()).filter(Boolean))];
  // Different-looking glosses can refer to the same meaning; avoid overlapping Chinese segments.
  const parts = (s: string) => s.split(/[；;、，,（）()]/).map(x => x.trim()).filter(x => x.length > 0);
  const overlaps = (a: string, b: string) => parts(a).some(x => parts(b).some(y => x === y || (x.length > 1 && y.length > 1 && (x.includes(y) || y.includes(x)))));
  const nearby = [...new Set(other.filter(w => w.unit === word.unit).map(w => w.clip.zh.trim()))].filter(v => v && !overlaps(answer, v));
  const available = meanings.filter(v => !overlaps(answer, v));
  // Prefer genuine nearby unit vocabulary; only fall back to the rest of the same book when necessary.
  const pool = nearby.length >= 2 ? nearby : available;
  if (pool.length < 2) return [];
  const seed = [...word.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0);
  const distractors = [pool[seed % pool.length], pool[(seed + 1) % pool.length]];
  const options = [...distractors]; options.splice(seed % 3, 0, answer);
  return options;
}

export function resumePage(book: PrimaryBook, progress: PrimaryProgress, currentPage?: string) {
  return book.pages.find(p => p.id === (progress.marks[book.id]?.page || currentPage)) ?? book.pages.find(p => p.pageNo === 4) ?? book.pages[0];
}
export function supportsTask(p: PrimaryPage, mode: PlayMode) {
  if (mode === "find") return new Set(pageFindItems(p).map(c => c.findAs ?? c.text)).size >= 2;
  if (mode === "role") return pageRoles(p).length >= 2;
  if (mode === "read") return pagePlayAllClips(p).length > 0;
  return pagePracticeLines(p).length > 0;
}

export function readingTasks(book: PrimaryBook, progress: PrimaryProgress, today: string, currentPage?: string) {
  const page = resumePage(book, progress, currentPage);
  const record = getDayRecord(progress, today);
  return DAILY_TASKS.map(task => {
    const eligible = book.pages.filter(p => supportsTask(p, task.id));
    const inUnit = eligible.filter(p => p.unitId === page?.unitId);
    const available = inUnit.length ? inUnit : eligible;
    const lastOfMode = (id: string) => progress.steps[book.id + ":" + id + ":" + task.id]?.at ?? 0;
    const recent = available.filter(p => lastOfMode(p.id) > 0).sort((a, b) => lastOfMode(b.id) - lastOfMode(a.id))[0];
    return { ...task, page: recent ?? available.find(p => p.id === page?.id) ?? available[0], done: !!record.bookTasks?.includes(book.id + ":" + task.id) };
  });
}
