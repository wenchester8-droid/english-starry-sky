export const modes = ["同步练", "专项练", "综合小测", "错题"] as const;
export const topics = ["听力", "词句", "交际", "阅读"];
export interface Round {
  mode: (typeof modes)[number];
  ids: number[];
  answers: number[];
  pos: number;
}
export interface PracticeRecord {
  at: number;
  round?: Round;
  // Positive timestamps are mistakes, negative timestamps are corrections.
  results: Record<number, number>;
  best?: number;
  count: number;
}
export type Practice = Record<string, PracticeRecord>;

export function sanitizePractice(input: unknown): Practice {
  const out: Practice = {};
  if (!input || typeof input !== "object") return out;
  for (const [book, v] of Object.entries(input)) {
    if (
      !/^[3-6][ab]$/.test(book) ||
      !v ||
      !Number.isSafeInteger(v.at) ||
      v.at < 0
    )
      continue;
    const limit = book === "6b" ? 200 : 300;
    const valid = (n: number) => Number.isInteger(n) && n >= 0 && n < limit;
    const record: PracticeRecord = (out[book] = {
      at: v.at,
      results: {},
      count: Number.isSafeInteger(v.count) && v.count > 0 ? v.count : 0,
    });
    if (Number.isFinite(v.best) && v.best >= 0 && v.best <= 100)
      record.best = v.best;
    for (const [k, t] of Object.entries(v.results ?? {})) {
      if (valid(+k) && typeof t === "number" && Number.isSafeInteger(t))
        record.results[+k] = t;
    }
    const r = v.round;
    if (
      r &&
      modes.includes(r.mode) &&
      Array.isArray(r.ids) &&
      r.ids.length <= limit &&
      r.ids.every(valid) &&
      new Set(r.ids).size === r.ids.length &&
      valid(r.pos) &&
      r.pos < r.ids.length &&
      Array.isArray(r.answers) &&
      r.answers.length >= r.pos &&
      r.answers.length <= r.ids.length &&
      (r.mode === "综合小测" || r.answers.length <= r.pos + 1) &&
      r.answers.every((a: number) => Number.isInteger(a) && a >= -1 && a < 3)
    ) {
      record.round = {
        mode: r.mode,
        ids: r.ids,
        pos: r.pos,
        answers: r.answers,
      };
    }
  }
  return out;
}
export function mergePractice(a: Practice = {}, b: Practice = {}) {
  const out = { ...a };
  for (const [book, next] of Object.entries(b)) {
    const prev = a[book];
    if (!prev) {
      out[book] = next;
      continue;
    }
    const results = { ...prev.results };
    for (const [id, t] of Object.entries(next.results))
      if (
        Math.abs(t) > Math.abs(results[+id] ?? 0) ||
        (t === -results[+id] && t < 0)
      )
        results[+id] = t;
    const best = Math.max(prev.best ?? -1, next.best ?? -1);
    out[book] = {
      ...(prev.at > next.at ||
      (prev.at === next.at &&
        (!prev.round ||
          (!!next.round &&
            JSON.stringify(prev.round) >= JSON.stringify(next.round))))
        ? prev
        : next),
      results,
      count: Math.max(prev.count, next.count),
      best: best < 0 ? undefined : best,
    };
  }
  return out;
}

// The first ten questions are a mixed set, followed by topic blocks.
export function topicOf(id: number) {
  const n = id % 50;
  return n < 10
    ? [0, 0, 0, 1, 1, 1, 2, 2, 3, 3][n]
    : n < 19
      ? 0
      : n < 34
        ? 1
        : n < 42
          ? 2
          : 3;
}
