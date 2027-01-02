import { mergePractice } from "./practice";
import { EMPTY_WORD_STUDY, mergeWordStudy } from "./study/wordStudy";
import {
  completePrimaryTask, getDayRecord, pagePlayAllClips, recordPrimaryError, recordPrimaryTap,
  sanitizePrimaryProgress, STICKER_TASK_THRESHOLD,
  type Bookmark, type PlayMode, type PracticeStep, type PrimaryPage, type PrimaryProgress, type TaskId,
} from "./types";

export interface StudyEvent {
  page: string;
  clip?: string;
  full?: boolean;
  step?: { mode: Exclude<PlayMode, "read"> } & Omit<PracticeStep, "at">;
  tap?: boolean;
  cue?: boolean;
  task?: TaskId;
  counts?: string[];
  seconds?: number;
  /** 只更新统计，保留当前书签。 */
  keep?: boolean;
}

export function deviceId() {
  const key = "primary-device";
  try {
    const saved = localStorage.getItem(key);
    if (saved && /^[0-9a-f]{24}$/.test(saved)) return saved;
  } catch { /* 无存储权限时仍可在当前页面学习 */ }
  const id = Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(16).padStart(8, "0")).join("");
  try { localStorage.setItem(key, id); } catch { /* 同上 */ }
  return id;
}

export function total(p: PrimaryProgress, key: string) {
  return Object.values(p.counts).reduce((sum, stats) => sum + (stats[key] ?? 0), 0);
}

/** Flat legacy values have unknown ownership; the sanitizer recovers proven device counters. */
export function clipStats(p: PrimaryProgress, book: string, clip: string) {
  const key = book + ":" + clip;
  return { taps: p.taps[key] ?? 0, errs: p.errors[key] ?? 0 };
}

export const START_PAGE = "u1-p04";

// 旧版切册会自动保存起始页，只有本册有学习痕迹时才展示这类书签。
export function bookmarkPage(p: PrimaryProgress, book: string) {
  const mark = p.marks[book];
  if (mark?.page !== START_PAGE || mark.visited || mark.clip || mark.full) return mark?.page;
  const prefix = book + ":";
  const active = [p.taps, p.steps, p.unitTasks, ...Object.values(p.counts)]
    .some(records => Object.keys(records).some(key => key.startsWith(prefix)));
  return active ? mark.page : undefined;
}

export function study(
  prev: PrimaryProgress, book: string, unit: string, sticker: string, day: string,
  device: string, event: StudyEvent, at = Date.now(),
): PrimaryProgress {
  const { page, clip, full, step, seconds, counts = [] } = event;
  const p = { ...prev };
  if (!event.keep) {
    p.lastBook = book;
    p.lastPage = page;
    p.marks = { ...p.marks, [book]: { page, clip, full, at, visited: true } };
  }
  if (step) {
    const { mode, ...data } = step;
    p.steps = { ...p.steps, [book + ":" + page + ":" + mode]: { ...data, at } };
  }
  const pageKey = book + ":" + page;
  const readGroup = book + ":" + unit + ":";
  let task = event.task;
  const keys = [...counts];
  if (event.tap && clip) keys.push("tap:" + clip);
  if (keys.length || seconds) {
    const stats = { ...p.counts[device] };
    p.counts = { ...p.counts, [device]: stats };
    const add = (k: string, n = 1) => {
      const key = book + ":" + k;
      stats[key] = (stats[key] ?? 0) + n;
    };
    if (seconds) add("time:" + day, seconds);
    for (const k of keys) {
      add(k);
      if (/^(tap|heard):/.test(k)) add("listens:" + day);
      if (k.startsWith("shadow:")) add("echoes:" + day);
      if (k.startsWith("error:")) p.errors = recordPrimaryError(p, book + ":" + k.slice(6)).errors;
    }
  }
  if (keys.length) {
    const rec = getDayRecord(p, day);
    const pages = rec.pages.includes(pageKey) ? rec.pages : [...rec.pages, pageKey];
    const reads = [...(rec.reads ?? [])];
    if (event.tap && clip) {
      p.taps = recordPrimaryTap(p, day, book + ":" + clip, pageKey).taps;
      const qualified = readGroup + clip;
      const inUnit = reads.filter(id => id.startsWith(readGroup));
      if (!event.cue && inUnit.length < 3 && !reads.includes(qualified)) {
        reads.push(qualified);
        if (inUnit.length === 2) task = "read";
      }
    }
    p.days = { ...p.days, [day]: { ...rec, pages, reads } };
  }
  if (!task) return p;
  const done = completePrimaryTask(p, day, task, pageKey, book + ":" + unit, sticker);
  done.days[day] = { ...done.days[day], bookTasks: union(done.days[day].bookTasks, [book + ":" + task]) };
  return { ...done, lastPage: p.lastPage };
}

export function pageStatus(p: PrimaryProgress, book: string, pages: PrimaryPage[]) {
  const clips = pages.flatMap(pagePlayAllClips);
  const heard = clips.filter(c => p.taps[book + ":" + c.id] || total(p, book + ":heard:" + c.id)).length;
  const started = heard || pages.some(page => page.clips.some(c => p.taps[book + ":" + c.id] || p.errors[book + ":" + c.id]) ||
    Object.keys(p.steps).some(k => k.startsWith(book + ":" + page.id + ":")));
  return heard && heard === clips.length ? "已听完" : started ? "学习中" : "未开始";
}

function newest<T extends { at: number }>(a: Record<string, T>, b: Record<string, T>) {
  const out = { ...a };
  for (const [key, val] of Object.entries(b)) if (!out[key] || out[key].at < val.at) out[key] = val;
  return out;
}

function maximum(a: Record<string, number>, b: Record<string, number>) {
  const out = { ...a };
  for (const [k, n] of Object.entries(b)) out[k] = Math.max(out[k] ?? 0, n);
  return out;
}

const union = <T>(a: T[] = [], b: T[] = []) => Array.from(new Set([...a, ...b]));

export function mergePrimary(a: PrimaryProgress, b: PrimaryProgress): PrimaryProgress {
  const p = { ...a, marks: newest<Bookmark>(a.marks, b.marks), steps: newest(a.steps, b.steps),
    counts: { ...a.counts }, days: { ...a.days }, unitTasks: { ...a.unitTasks }, stickers: union(a.stickers, b.stickers) };
  if (a.practice || b.practice) p.practice = mergePractice(a.practice, b.practice);
  if (a.wordStudy || b.wordStudy) p.wordStudy = mergeWordStudy(a.wordStudy ?? EMPTY_WORD_STUDY, b.wordStudy ?? EMPTY_WORD_STUDY);
  const last = Object.entries(p.marks).sort((x, y) => y[1].at - x[1].at)[0];
  if (last) [p.lastBook, p.lastPage] = [last[0], last[1].page];
  for (const [id, stats] of Object.entries(b.counts)) p.counts[id] = maximum(p.counts[id], stats);
  // Preserve unmatched legacy totals, but never use them as a book's baseline.
  for (const [field, kind] of [["taps", "tap"], ["errors", "error"]] as const) {
    p[field] = maximum(a[field], b[field]);
    for (const id of Object.keys(p[field])) {
      const split = id.indexOf(":");
      if (split < 0) continue;
      const key = id.slice(0, split) + ":" + kind + ":" + id.slice(split + 1);
      p[field][id] = total(p, key) + Math.max(0, (a[field][id] ?? 0) - total(a, key), (b[field][id] ?? 0) - total(b, key));
    }
  }
  for (const [k, tasks] of Object.entries(b.unitTasks)) p.unitTasks[k] = union(p.unitTasks[k], tasks);
  for (const [day, d] of Object.entries(b.days)) {
    const local = getDayRecord(a, day);
    const tasks = union(local.tasks, d.tasks), bookTasks = union(local.bookTasks, d.bookTasks);
    const reads = union(local.reads, d.reads);
    const groups = new Map<string, number>();
    for (const id of reads) {
      const parts = id.split(":");
      if (parts.length !== 3) continue; // legacy day records don't prove which book was read
      const unitKey = parts[0] + ":" + parts[1];
      groups.set(unitKey, (groups.get(unitKey) ?? 0) + 1);
    }
    for (const [unitKey, n] of groups) {
      if (n < 3) continue;
      if (!tasks.includes("read")) tasks.push("read");
      const taskKey = unitKey.split(":")[0] + ":read";
      if (!bookTasks.includes(taskKey)) bookTasks.push(taskKey);
      p.unitTasks[unitKey] = union(p.unitTasks[unitKey], ["read"]);
    }
    p.days[day] = { tasks, bookTasks, reads, pages: union(local.pages, d.pages), stars: Math.max(tasks.length, local.stars, d.stars) };
  }
  for (const [key, tasks] of Object.entries(p.unitTasks)) {
    if (/^[3-6][ab]:u[1-6]$/.test(key) && tasks.length >= STICKER_TASK_THRESHOLD)
      p.stickers = union(p.stickers, ["st-" + key.replace(":", "-")]);
  }
  // 只对双方保留的 180 天窗口重新计星，更早的累计星数不能因旧设备重传而重复增加。
  const recent = Object.keys(p.days).sort().slice(-180);
  const stars = (v: PrimaryProgress) => recent.reduce((n, day) => n + (v.days[day]?.stars ?? 0), 0);
  p.totalStars = stars(p) + Math.max(0, a.totalStars - stars(a), b.totalStars - stars(b));
  return sanitizePrimaryProgress(p);
}
