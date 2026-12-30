/* 按核对过的题目表给分。涂卡、填空：模型只负责读，对错在这里判；对话、作文：用模型给的建议分，老师可改。
   模型拿不准时写 "?猜测|另一种"：两种写法得分一样就直接给分，不一样才交给老师（待核对）。 */
import type { AnswerKey, KeyRow } from "./api";

const clean = (s: unknown) => String(s ?? "").trim();
const noSpace = (s: string) => s.replace(/\s+/g, "");

/** 某个作答在这道题上得几分（只管选择、填空） */
export function scoreOne(q: KeyRow, raw: string): number {
  const a = noSpace(clean(raw));
  if (!a) return 0;
  if (q.type === "choice")
    return a.toUpperCase() === noSpace(q.answer).toUpperCase() ? q.score : 0;
  const opts = q.answer
    .split("/")
    .map((x) => noSpace(x.trim()))
    .filter(Boolean);
  // 备注里写了「大写」的（如人名），首字母大小写要对；其他大小写不扣分（阅卷规则）
  const strictCase = /大写/.test(q.note || "");
  const hit = opts.some((o) =>
    strictCase
      ? o === a || (o[0] === a[0] && o.toLowerCase() === a.toLowerCase())
      : o.toLowerCase() === a.toLowerCase(),
  );
  return hit ? q.score : 0;
}

export interface Flag {
  no: string;
  /** 模型的两种读法 */
  options: [string, string];
  /** 每种读法得几分 */
  scores: [number, number];
}

/** 上半页：每题得分 + 待核对 */
export function scoreTop(key: AnswerKey, answers: Record<string, string> = {}) {
  const scores: Record<string, number> = {};
  const read: Record<string, string> = {};
  const flags: Flag[] = [];
  for (const q of key.questions) {
    if (q.type !== "choice" && q.type !== "fill") continue;
    const raw = clean(answers[q.no]);
    if (raw.startsWith("?")) {
      const [x, y = ""] = raw.slice(1).split("|");
      const sx = scoreOne(q, x);
      const sy = y ? scoreOne(q, y) : -1;
      read[q.no] = x;
      if (sx === sy) scores[q.no] = sx;
      else
        flags.push({
          no: q.no,
          options: [x, y],
          scores: [sx, Math.max(0, sy)],
        });
    } else {
      read[q.no] = raw;
      scores[q.no] = scoreOne(q, raw);
    }
  }
  neighbors(key, read, scores, flags);
  return { scores, read, flags };
}

/** 相邻两空读串了（第五轮测试见过 5 处）：本空读成 "Linda White"、"14 London"，或 64、65 两题对调。
 *  只在本空判错、换一种读法就对时交给老师（待核对），不自动改分 */
function neighbors(
  key: AnswerKey,
  read: Record<string, string>,
  scores: Record<string, number>,
  flags: Flag[],
) {
  const fills = key.questions.filter((q) => q.type === "fill");
  const byNo = new Map(fills.map((q) => [Number(q.no), q]));
  const flag = (q: KeyRow, other: string) => {
    if (!(q.no in scores) || scores[q.no] > 0) return;
    const s = scoreOne(q, other);
    if (s <= 0) return;
    delete scores[q.no];
    flags.push({ no: q.no, options: [read[q.no], other], scores: [0, s] });
  };
  for (const q of fills) {
    const no = Number(q.no);
    const raw = read[q.no] ?? "";
    if (!Number.isInteger(no) || !raw) continue;
    for (const nb of [byNo.get(no - 1), byNo.get(no + 1)]) {
      if (!nb || !(q.no in scores)) continue;
      // 对调：本空的读法是邻空的答案，邻空的读法是本空的答案
      const other = read[nb.no] ?? "";
      if (other && scoreOne(nb, raw) > 0 && scoreOne(q, other) > 0) {
        flag(q, other);
        continue;
      }
      // 连进来：去掉开头或结尾那个邻空答案的词，剩下的就对了
      const words = raw.split(/\s+/);
      if (words.length < 2) continue;
      for (const [rest, extra] of [
        [words.slice(1).join(" "), words[0]],
        [words.slice(0, -1).join(" "), words[words.length - 1]],
      ])
        if (scoreOne(nb, extra) > 0 || extra === other) flag(q, rest);
    }
  }
}

/** 模型给的对话分、作文分，超出范围的夹回去 */
export function scoreBottom(
  key: AnswerKey,
  r: { dialog?: Record<string, number>; essay?: number } = {},
) {
  const scores: Record<string, number> = {};
  for (const q of key.questions) {
    if (q.type === "dialog")
      scores[q.no] = Math.min(
        q.score,
        Math.max(0, Number(r.dialog?.[q.no]) || 0),
      );
    if (q.type === "essay")
      scores[q.no] = Math.min(
        q.score,
        Math.max(0, Math.round(Number(r.essay) || 0)),
      );
  }
  return scores;
}

/** 每个知识点 [得分, 满分]（档案格式，和 学生档案/7.x班_知识点数据.json 一样） */
export function kpOf(key: AnswerKey, scores: Record<string, number>) {
  const kp: Record<string, [number, number]> = {};
  for (const q of key.questions) {
    const name = q.kp.replace(/^新:/, "") || "其他";
    const k = (kp[name] ??= [0, 0]);
    k[0] += scores[q.no] ?? 0;
    k[1] += q.score;
  }
  return kp;
}

export const sum = (o: Record<string, number>) =>
  Object.values(o).reduce((s, v) => s + (Number(v) || 0), 0);
