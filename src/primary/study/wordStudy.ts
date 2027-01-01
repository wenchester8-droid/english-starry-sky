/** Isolated, book-and-unit-qualified elementary vocabulary progress. Listening never marks a word learned. */
export interface WordCardState {
  seenAt: number;
  at: number;
  level: number; // 0 = needs more practice; 3/4 = proficient after spaced correct answers
  correct: boolean;
  due: string;
  selfKnown?: boolean; // self-assessed only, checked later
}
export interface WordDay { answered: string[]; fresh: string[] }
export interface WordGoal { dailyNew: number; unit: string; at: number }
export interface WordStudy {
  cards: Record<string, WordCardState>;
  days: Record<string, WordDay>;
  goals: Record<string, WordGoal>;
  favorites?: Record<string, {saved:boolean; at:number}>;
  removed?: Record<string, number>;
}
export const emptyWordStudy = (): WordStudy => ({ cards: {}, days: {}, goals: {} });
export const EMPTY_WORD_STUDY: WordStudy = Object.freeze(emptyWordStudy());
export const DEFAULT_NEW_WORDS = 6;
export const GOAL_OPTIONS = [3, 6, 10, 15] as const;
const BOOK = /^[3-6][ab]$/;
const UNIT = /^(?:u[1-6]|numbers)$/;
const KEY = /^[3-6][ab]:(?:u[1-6]|numbers):[a-z0-9-]{1,48}-[a-z0-9]{1,8}$/;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const timestamp = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0 && v <= 8640000000000000;
const isKey = (v: unknown): v is string => typeof v === "string" && KEY.test(v);
export function addDays(day: string, diff: number) {
  const [y, m, d] = day.split("-").map(Number);
  const value = new Date(Date.UTC(y, m - 1, d + diff));
  return value.toISOString().slice(0, 10);
}
const isDay = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(v)) return false;
  try { return addDays(v, 0) === v; } catch { return false; }
};
export const dayWords = (s: WordStudy, day: string, book: string) => {
  const row = s.days[day];
  const mine = (id: string) => id.startsWith(book + ":");
  return { answered: (row?.answered ?? []).filter(mine), fresh: (row?.fresh ?? []).filter(mine) };
};
const union = (a: string[] = [], b: string[] = []) => [...new Set([...a, ...b])];

/** Keep day history bounded (the interface displays a week), never trim the per-word memory state by date. */
export function sanitizeWordStudy(v: unknown): WordStudy {
  const s = emptyWordStudy();
  if (!isObject(v)) return s;
  if (isObject(v.cards)) for (const [key, value] of Object.entries(v.cards).slice(0, 2500)) {
    if (!isKey(key) || !isObject(value) || !timestamp(value.seenAt) || !timestamp(value.at) || value.seenAt > value.at ||
      typeof value.level !== "number" || !Number.isInteger(value.level) || value.level < 0 || value.level > 4 ||
      typeof value.correct !== "boolean" || !isDay(value.due)) continue;
    s.cards[key] = { seenAt: value.seenAt, at: value.at, level: value.level, correct: value.correct, due: value.due, ...(value.selfKnown === true ? {selfKnown:true} : {}) };
  }
  if (isObject(v.days)) for (const [day, value] of Object.entries(v.days).filter(([k]) => isDay(k)).sort(([a], [b]) => b.localeCompare(a)).slice(0, 14)) {
    if (!isObject(value)) continue;
    const answered = Array.isArray(value.answered) ? [...new Set(value.answered.filter(isKey))].sort().slice(0, 2500) : [];
    const set = new Set(answered);
    const fresh = Array.isArray(value.fresh) ? [...new Set(value.fresh.filter(isKey))].filter(k => set.has(k)).sort().slice(0, 2500) : [];
    s.days[day] = { answered, fresh };
  }
  if (isObject(v.goals)) for (const [book, value] of Object.entries(v.goals)) {
    if (!BOOK.test(book) || !isObject(value) || !timestamp(value.at) || typeof value.unit !== "string" || !UNIT.test(value.unit) ||
      !GOAL_OPTIONS.some(n => n === value.dailyNew)) continue;
    s.goals[book] = { unit: value.unit, dailyNew: value.dailyNew as number, at: value.at };
  }
  if (isObject(v.favorites)) { s.favorites={}; for(const [key,val] of Object.entries(v.favorites).slice(0,2500)) if(isKey(key)&&isObject(val)&&timestamp(val.at)&&typeof val.saved==='boolean')s.favorites[key]={saved:val.saved,at:val.at}; }
  if (isObject(v.removed)) { s.removed={}; for(const [key,at] of Object.entries(v.removed).slice(0,2500)) if(isKey(key)&&timestamp(at)){s.removed[key]=at;if(s.cards[key]&&s.cards[key].at<=at)delete s.cards[key];} }
  return s;
}

export function setWordGoal(previous: WordStudy, book: string, unit: string, dailyNew: number, at = Date.now()): WordStudy {
  if (!BOOK.test(book) || !UNIT.test(unit) || !GOAL_OPTIONS.some(n => n === dailyNew) || !timestamp(at)) return previous;
  return { ...previous, goals: { ...previous.goals, [book]: { unit, dailyNew, at } } };
}

/** Correct answers on separate days advance review spacing; repeating today does not inflate mastery. */
export function answerWord(previous: WordStudy, id: string, correct: boolean, day: string, at = Date.now()): WordStudy {
  if (!isKey(id) || !isDay(day) || !timestamp(at)) return previous;
  const old = previous.cards[id];
  if ((old && at < old.at) || (previous.removed?.[id]??0)>at) return previous;
  const row = previous.days[day] ?? { answered: [], fresh: [] };
  const earlierToday = row.answered.includes(id);
  // A fresh first correct answer starts level 1. Later same-day correct answers can
  // recover from a mistake but cannot move to higher spaced intervals.
  const level = correct ? (old?.selfKnown && day >= old.due ? 3 : Math.min(4, earlierToday ? Math.max(1, old?.level ?? 0) : (old?.level ?? 0) + 1)) : 0;
  const card: WordCardState = { seenAt: old?.seenAt ?? at, at, level, correct, due: addDays(day, [1, 1, 3, 7, 14][level]) };
  const next = { ...previous, cards: { ...previous.cards, [id]: card }, days: { ...previous.days,
    [day]: { answered: union(row.answered, [id]), fresh: old ? row.fresh : union(row.fresh, [id]) } } };
  return sanitizeWordStudy(next);
}

/** LWW per card/goal, union by word/day. No duplicated daily work or mastery inflation on replay. */
export function mergeWordStudy(a: WordStudy, b: WordStudy): WordStudy {
  const cards = { ...a.cards }, days = { ...a.days }, goals = { ...a.goals }, favorites={...a.favorites}, removed={...a.removed};
  for (const [id, incoming] of Object.entries(b.cards)) {
    const local = cards[id];
    const latest = !local || incoming.at > local.at || (incoming.at === local.at &&
      (incoming.level < local.level || (incoming.level === local.level && Number(incoming.correct) < Number(local.correct)) ||
       (incoming.level === local.level && incoming.correct === local.correct && incoming.due < local.due))) ? incoming : local;
    cards[id] = { ...latest, seenAt: Math.min(local?.seenAt ?? incoming.seenAt, incoming.seenAt) };
  }
  for (const [day, incoming] of Object.entries(b.days)) {
    const local = days[day];
    days[day] = { answered: union(local?.answered, incoming.answered), fresh: union(local?.fresh, incoming.fresh) };
  }
  for (const [book, incoming] of Object.entries(b.goals)) {
    const local = goals[book];
    if (!local || incoming.at > local.at || (incoming.at === local.at && `${incoming.unit}:${incoming.dailyNew}` < `${local.unit}:${local.dailyNew}`)) goals[book] = incoming;
  }
  for(const [id,v] of Object.entries(b.favorites??{})){const old=favorites[id];if(!old||v.at>old.at||(v.at===old.at&&!v.saved))favorites[id]=v;}
  for(const [id,at] of Object.entries(b.removed??{}))removed[id]=Math.max(removed[id]??0,at);
  return sanitizeWordStudy({ cards, days, goals, ...(a.favorites||b.favorites?{favorites}:{}),...(a.removed||b.removed?{removed}:{}) });
}
export function mastered(c: WordCardState | undefined) { return !!c && !c.selfKnown && c.correct && c.level >= 3; }

export function setFavorite(s:WordStudy,id:string,saved:boolean,at=Date.now()){if(!isKey(id)||!timestamp(at))return s;return {...s,favorites:{...s.favorites,[id]:{saved,at}}};}
export function markKnown(s:WordStudy,id:string,day:string,at=Date.now()):WordStudy { if(!isKey(id)||!isDay(day)||!timestamp(at)||mastered(s.cards[id]))return s;return sanitizeWordStudy({...s,cards:{...s.cards,[id]:{seenAt:s.cards[id]?.seenAt??at,at,level:1,correct:true,selfKnown:true,due:addDays(day,7)}}}); }
export function restoreKnown(s:WordStudy,id:string,previous:WordCardState|undefined,at=Date.now()):WordStudy {if(!isKey(id)||!timestamp(at))return s;const cards={...s.cards};if(previous){cards[id]={...previous,at};return sanitizeWordStudy({...s,cards});}delete cards[id];return sanitizeWordStudy({...s,cards,removed:{...s.removed,[id]:at}});}
