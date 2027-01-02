import { sanitizePractice, type Practice } from "./practice";
import { sanitizeWordStudy, type WordStudy } from "./study/wordStudy";

export type Box = [number, number, number, number];

export type ClipKind = "line" | "item" | "song" | "cue";

export interface PrimaryClip {
  id: string;
  kind: ClipKind;
  text: string;
  zh: string;
  phonetic?: string;
  /** 同一插画的另一种称呼，如 mum 与 mother 共用找图答案。 */
  findAs?: string;
  audio: string;
  start?: number;
  end?: number;
  /** 可选：在课本原图上的热区坐标 [x%, y%, w%, h%]；纯听力对话可省略 */
  box?: Box;
  spots?: Box[];
  supplement?: boolean;
  /** 仅供单独点读，不重复计入连读 */
  shortcut?: boolean;
  playLabel?: string;
  role?: string;
  keywords?: string[];
}

export interface PrimaryVideo {
  title: string;
  src: string;
  label: string;
  area: Box;
  /** 播放标记中心在书页上的百分比坐标 */
  badge?: [number, number];
  iconOnly?: boolean;
}

export interface PrimaryPage {
  id: string;
  unitId: string;
  unitTitle: string;
  pageNo: number;
  videos?: PrimaryVideo[];
  section: string;
  title: string;
  image: string;
  /** 若本页为词表型找图，可自定义标签如“听音找词” */
  findLabel?: string;
  clips: PrimaryClip[];
}

export interface PrimaryUnit {
  id: string;
  number: number;
  title: string;
  zh: string;
  theme: string;
  ready: boolean;
  sticker: {
    id: string;
    emoji: string;
    name: string;
    desc: string;
  };
}

export interface PrimaryBook {
  id: string;
  grade: number;
  term: "a" | "b";
  title: string;
  short: string;
  cover: string;
  units: PrimaryUnit[];
  pages: PrimaryPage[];
}

export interface PrimaryBookMeta {
  id: string;
  grade: number;
  term: "a" | "b";
  name: string;
  short: string;
  ready: boolean;
  note?: string;
}

/** 人教版小学英语三年级至六年级 8 册目录 */
export const PRIMARY_BOOKS: PrimaryBookMeta[] = [
  { id: "3a", grade: 3, term: "a", name: "三年级上册", short: "三上", ready: true, note: "全册已开放" },
  { id: "3b", grade: 3, term: "b", name: "三年级下册", short: "三下", ready: true, note: "全册已开放" },
  { id: "4a", grade: 4, term: "a", name: "四年级上册", short: "四上", ready: true, note: "全册已开放" },
  { id: "4b", grade: 4, term: "b", name: "四年级下册", short: "四下", ready: true, note: "全册已开放" },
  { id: "5a", grade: 5, term: "a", name: "五年级上册", short: "五上", ready: true, note: "全册已开放" },
  { id: "5b", grade: 5, term: "b", name: "五年级下册", short: "五下", ready: true },
  { id: "6a", grade: 6, term: "a", name: "六年级上册", short: "六上", ready: true, note: "全册已开放" },
  { id: "6b", grade: 6, term: "b", name: "六年级下册", short: "六下", ready: true },
];

export const isPrimaryBookId = (id: string) => /^[3-6][ab]$/.test(id);

export const primaryBookMeta = (id: string) =>
  PRIMARY_BOOKS.find((b) => b.id === id) ?? PRIMARY_BOOKS[0];

export type PlayMode = "read" | "find" | "role" | "shadow" | "eraser";

export type TaskId = "read" | "find" | "role" | "shadow" | "eraser";

export const DAILY_TASKS: {
  id: TaskId;
  title: string;
  desc: string;
  minutes: number;
}[] = [
  { id: "read", title: "课本点读", desc: "点读 3 个不同的词句，或连读一整页", minutes: 2 },
  { id: "find", title: "听音找图", desc: "听英语，让孩子在图里找一找", minutes: 2 },
  { id: "role", title: "角色扮演", desc: "选一个角色，和课本人物说对话", minutes: 2 },
  { id: "shadow", title: "跟着读", desc: "听一句，让孩子跟读一句", minutes: 2 },
  { id: "eraser", title: "盖住背", desc: "遮住关键词，让孩子试着说整句", minutes: 2 },
];

export interface PrimaryDayRecord {
  tasks: TaskId[];
  pages: string[];
  stars: number;
  /** New entries: book:unit:clip. Unattributed legacy IDs are retained, never projected onto a book. */
  reads?: string[];
  bookTasks?: string[]; // book:task, while today's five stars remain shared across books.
}

export interface Bookmark {
  visited?: boolean;
  page: string;
  at: number;
  clip?: string;
  /** 当前连读从这一页的第一句开始，续读完整后才可算整页。 */
  full?: boolean;
}

export interface PracticeStep {
  at: number;
  clip?: string;
  level?: number;
  solved?: string[];
}

export interface PrimaryProgress {
  marks: Record<string, Bookmark>;
  steps: Record<string, PracticeStep>;
  /** 分设备累加，重传同一份离线记录不会重复记次数。 */
  counts: Record<string, Record<string, number>>;
  lastBook: string;
  lastPage: string;
  days: Record<string, PrimaryDayRecord>;
  /** 按单元（如 "3a:u1"）跨天累计完成过的不同任务种类，满 3 项即解锁该单元贴纸 */
  unitTasks: Record<string, TaskId[]>;
  totalStars: number;
  stickers: string[];
  taps: Record<string, number>;
  errors: Record<string, number>;
  /** 小学词汇练习/计划，独立于点读和初中词库。旧档缺字段即未开始。 */
  wordStudy?: WordStudy;
  practice?: Practice;
}

export function emptyPrimaryProgress(): PrimaryProgress {
  return {
    marks: {}, steps: {}, counts: {},
    lastBook: "3a",
    lastPage: "u1-p04",
    days: {},
    unitTasks: {},
    totalStars: 0,
    stickers: [],
    taps: {},
    errors: {},
  };
}

/** 稳定的模块级默认空进度，避免在 useSyncExternalStore 选择器里返回新对象引发无限重渲染 */
export const EMPTY_PRIMARY: PrimaryProgress = Object.freeze(emptyPrimaryProgress());

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const validTasks = new Set<string>(DAILY_TASKS.map((t) => t.id));

export function sanitizePrimaryProgress(v: unknown): PrimaryProgress {
  const out = emptyPrimaryProgress();
  if (!isObj(v)) return out;
  const id = (x: unknown): x is string => typeof x === "string" && /^[a-z0-9][\w-]{0,47}$/i.test(x);
  const ids = (x: unknown, n: number) => Array.isArray(x) ? [...new Set(x.filter(id))].slice(0, n) : [];
  const time = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x) && x > 0;
  if (isObj(v.marks)) for (const [book, m] of Object.entries(v.marks)) {
    if (!isPrimaryBookId(book) || !isObj(m) || !time(m.at) || !id(m.page)) continue;
    out.marks[book] = { page: m.page, at: m.at, visited: m.visited === true, clip: id(m.clip) ? m.clip : undefined, full: m.full === true };
  }
  if (isObj(v.steps)) for (const [key, step] of Object.entries(v.steps).slice(0, 500)) {
    if (!/^[3-6][ab]:[\w-]{1,24}:(find|role|shadow|eraser)$/.test(key) || !isObj(step) || !time(step.at)) continue;
    const level = step.level;
    out.steps[key] = { at: step.at, clip: id(step.clip) ? step.clip : undefined,
      solved: ids(step.solved, 80), level: time(level) && level <= 4 ? level : undefined };
  }
  if (isObj(v.counts)) for (const [device, stats] of Object.entries(v.counts).slice(0, 40)) {
    if (!/^[0-9a-f-]{8,40}$/.test(device) || !isObj(stats)) continue;
    const counters: Record<string, number> = {};
    for (const [key, n] of Object.entries(stats).slice(0, 12000)) {
      if (/^[3-6][ab]:[a-z]+:[\w-]{1,48}$/.test(key) && time(n)) counters[key] = Math.min(n, 9999999);
    }
    out.counts[device] = counters;
  }
  if (typeof v.lastBook === "string" && isPrimaryBookId(v.lastBook)) out.lastBook = v.lastBook;
  if (typeof v.lastPage === "string" && /^[\w-]{1,24}$/.test(v.lastPage)) out.lastPage = v.lastPage;
  if (typeof v.totalStars === "number" && Number.isSafeInteger(v.totalStars) && v.totalStars >= 0) {
    out.totalStars = Math.min(v.totalStars, 999999);
  }
  if (Array.isArray(v.stickers)) {
    out.stickers = Array.from(
      new Set(v.stickers.filter((s): s is string => typeof s === "string" && /^[\w-]{1,32}$/.test(s))),
    ).slice(0, 200);
  }
  if (isObj(v.days)) {
    const entries = Object.entries(v.days)
      .filter(([k]) => /^\d{4}-\d{2}-\d{2}$/.test(k))
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 180);
    for (const [k, d] of entries) {
      if (!isObj(d)) continue;
      const tasks = Array.isArray(d.tasks)
        ? Array.from(new Set(d.tasks.filter((t): t is TaskId => typeof t === "string" && validTasks.has(t))))
        : [];
      const pages = Array.isArray(d.pages)
        ? Array.from(new Set(d.pages.filter((p): p is string => typeof p === "string" && /^(?:[3-6][ab]:)?[\w-]{1,24}$/.test(p)))).slice(0, 960)
        : [];
      const stars =
        typeof d.stars === "number" && Number.isSafeInteger(d.stars) && d.stars >= 0
          ? Math.min(d.stars, 999)
          : tasks.length;
      const reads = Array.isArray(d.reads) ? [...new Set(d.reads.filter((r): r is string =>
        typeof r === "string" && /^(?:[3-6][ab]:[\w-]{1,24}:)?[a-z0-9][\w-]{0,47}$/i.test(r)))].slice(0, 432) : [];
      const bookTasks = Array.isArray(d.bookTasks) ? [...new Set(d.bookTasks.filter((r): r is string =>
        typeof r === "string" && /^[3-6][ab]:(read|find|role|shadow|eraser)$/.test(r)))].slice(0, 40) : [];
      out.days[k] = { tasks, pages, stars, reads, bookTasks };
    }
  }
  if (isObj(v.unitTasks)) {
    for (const [k, arr] of Object.entries(v.unitTasks).slice(0, 100)) {
      if (!/^[\w:-]{1,24}$/.test(k) || !Array.isArray(arr)) continue;
      out.unitTasks[k] = Array.from(
        new Set(arr.filter((t): t is TaskId => typeof t === "string" && validTasks.has(t))),
      );
    }
  }
  const cleanCountMap = (raw: unknown) => {
    const res: Record<string, number> = {};
    if (!isObj(raw)) return res;
    for (const [k, n] of Object.entries(raw).slice(0, 24000)) {
      if (/^(?:[3-6][ab]:)?[a-z0-9][\w-]{0,47}$/i.test(k) && typeof n === "number" && Number.isSafeInteger(n) && n > 0) {
        res[k] = Math.min(n, 399999960);
      }
    }
    return res;
  };
  out.taps = cleanCountMap(v.taps);
  out.errors = cleanCountMap(v.errors);
  if (v.practice !== undefined) out.practice = sanitizePractice(v.practice);
  if (v.wordStudy !== undefined) out.wordStudy = sanitizeWordStudy(v.wordStudy);
  // Old clients also stored book-qualified, per-device counters. These alone prove
  // attribution; keep flat legacy totals intact rather than guessing from lastBook.
  const proven: { tap: Record<string, number>; error: Record<string, number> } = { tap: {}, error: {} };
  for (const stats of Object.values(out.counts)) for (const [key, n] of Object.entries(stats)) {
    const hit = /^([3-6][ab]):(tap|error):([\w-]+)$/.exec(key);
    if (!hit) continue;
    const counts = proven[hit[2] as "tap" | "error"], scoped = hit[1] + ":" + hit[3];
    counts[scoped] = (counts[scoped] ?? 0) + n;
  }
  for (const [target, known] of [[out.taps, proven.tap], [out.errors, proven.error]]) {
    for (const [key, n] of Object.entries(known)) target[key] = Math.max(target[key] ?? 0, n);
  }
  return out;
}

export function getDayRecord(p: PrimaryProgress, date: string): PrimaryDayRecord {
  return p.days[date] ?? { tasks: [], pages: [], stars: 0 };
}

export const STICKER_TASK_THRESHOLD = 3;

export function completePrimaryTask(
  p: PrimaryProgress,
  date: string,
  task: TaskId,
  pageId: string,
  unitKey?: string,
  stickerId?: string,
): PrimaryProgress {
  const cur = getDayRecord(p, date);
  const hadTask = cur.tasks.includes(task);
  const nextTasks = hadTask ? cur.tasks : [...cur.tasks, task];
  const nextPages = cur.pages.includes(pageId) ? cur.pages : [...cur.pages, pageId];
  const addedStar = hadTask ? 0 : 1;
  const nextDay: PrimaryDayRecord = {
    ...cur,
    tasks: nextTasks,
    pages: nextPages,
    stars: cur.stars + addedStar,
  };

  let unitTasks = p.unitTasks ?? {};
  let unlockedCount = nextTasks.length;
  if (unitKey) {
    const prevUnit = unitTasks[unitKey] ?? [];
    const nextUnit = prevUnit.includes(task) ? prevUnit : [...prevUnit, task];
    unitTasks = { ...unitTasks, [unitKey]: nextUnit };
    unlockedCount = nextUnit.length;
  }

  let stickers = p.stickers;
  if (stickerId && unlockedCount >= STICKER_TASK_THRESHOLD && !stickers.includes(stickerId)) {
    stickers = [...stickers, stickerId];
  }

  return {
    ...p,
    lastPage: pageId,
    totalStars: p.totalStars + addedStar,
    stickers,
    unitTasks,
    days: { ...p.days, [date]: nextDay },
  };
}

export function recordPrimaryTap(p: PrimaryProgress, date: string, clipId: string, pageId: string): PrimaryProgress {
  const cur = getDayRecord(p, date);
  const nextPages = cur.pages.includes(pageId) ? cur.pages : [...cur.pages, pageId];
  return {
    ...p,
    lastPage: pageId,
    taps: { ...p.taps, [clipId]: (p.taps[clipId] ?? 0) + 1 },
    days: { ...p.days, [date]: { ...cur, pages: nextPages } },
  };
}

export function recordPrimaryError(p: PrimaryProgress, clipId: string): PrimaryProgress {
  return {
    ...p,
    errors: { ...p.errors, [clipId]: (p.errors[clipId] ?? 0) + 1 },
  };
}

export function primaryStreak(p: PrimaryProgress, today: string): number {
  let count = 0;
  const [y, m, d] = today.split("-").map(Number);
  const cursor = new Date(y, m - 1, d);
  for (let i = 0; i < 365; i++) {
    const k = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
    const rec = p.days[k];
    if (rec && (rec.tasks.length > 0 || rec.pages.length > 0)) {
      count++;
      cursor.setDate(cursor.getDate() - 1);
    } else if (i === 0) {
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return count;
}

export function pageRoles(page: PrimaryPage): string[] {
  const roles = new Set<string>();
  for (const c of page.clips) {
    if (c.kind === "line" && c.role) roles.add(c.role);
  }
  return Array.from(roles);
}

/** 可用于听音找图的带热区物品（不包含同一词的插画快捷区） */
export function pageFindItems(page: PrimaryPage): PrimaryClip[] {
  return page.clips.filter((c) => c.kind === "item" && !!c.box);
}

/** 仅返回适合跟读和魔法橡皮擦背诵的真实课文句子（排除整首歌谣/听力题干标签） */
export function pagePracticeLines(page: PrimaryPage): PrimaryClip[] {
  return page.clips.filter((c) => c.kind === "line" && !!c.box);
}

/** 额外整项教材原声仅保留为源数据，不作为本册额外热区或逐句连读项目。 */
export function isWholeSourceShortcut(c: PrimaryClip): boolean {
  return c.playLabel === "播放整项教材原声";
}

/** 整页连读顺序：包含本页所有单词/字母与课文句子（排除重复的整项和人物快捷框） */
export function pagePlayAllClips(page: PrimaryPage): PrimaryClip[] {
  return page.clips.filter((c) => !c.shortcut && !isWholeSourceShortcut(c));
}

/** 从选中处开始。独立词卡先读完同组剩余词，再接回正文，避免从头重复。 */
export function readingSequence(pages: PrimaryPage[], selected?: string) {
  const all = pages.flatMap(page => page.clips.filter(clip => !!clip.audio && !isWholeSourceShortcut(clip)).map(clip => ({ page, clip })));
  const start = all.findIndex(x => x.clip.id === selected);
  const first = all[start];
  const group = first?.clip.shortcut ? first.clip.id.replace(/\d+$/, "") : undefined;
  return all.slice(Math.max(0, start)).filter(({ clip }) =>
    !clip.shortcut || clip.id.replace(/\d+$/, "") === group);
}

export interface MaskedToken {
  raw: string;
  word: string;
  hidden: boolean;
  hint: string;
}

export function maskSentence(text: string, level: 1 | 2 | 3 | 4, keywords: string[] = []): MaskedToken[] {
  const parts = text.split(/(\s+)/);
  const kw = new Set(keywords.map((w) => w.toLowerCase()));
  return parts.map((part) => {
    if (/^\s+$/.test(part) || !/[A-Za-z]/.test(part)) {
      return { raw: part, word: "", hidden: false, hint: part };
    }
    const clean = part.replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, "");
    const lower = clean.toLowerCase();
    const isKey = kw.size > 0 ? kw.has(lower) : clean.length >= 4;
    if (level === 1) {
      return { raw: part, word: clean, hidden: false, hint: part };
    }
    if (level === 2) {
      return { raw: part, word: clean, hidden: isKey, hint: "_____" };
    }
    if (level === 3) {
      const first = clean.slice(0, 1);
      return {
        raw: part,
        word: clean,
        hidden: clean.length >= 2,
        hint: `${first}${"_".repeat(Math.min(Math.max(clean.length - 1, 2), 5))}`,
      };
    }
    return { raw: part, word: clean, hidden: true, hint: "• • •" };
  });
}
