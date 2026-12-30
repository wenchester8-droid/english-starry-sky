/* 跨考试的知识点追踪（照搬 英语课题/工具/tracker.py 的判定，规则见 评分标准/薄弱点追踪规则.md）：
   单项得分率 < 60% 记薄弱；本次薄弱且上次也薄弱 = 一错再错；累计薄弱 ≥ 2 次 = 反复出错；
   上次薄弱、本次 ≥ 80% = 有提升（60%–80% 略有提升）；上次掌握、本次薄弱 = 退步。 */

export const WEAK = 0.6;
export const GOOD = 0.8;

export interface ArchStudent {
  kp: Record<string, [number, number]>;
  tags?: string[];
  total: number;
}
/** 和 学生档案/7.x班_知识点数据.json 里 exams[] 的一项同格式 */
export interface ArchExam {
  id: string;
  name: string;
  date: string;
  class: string;
  students: Record<string, ArchStudent>;
}

export type Label =
  | "本次未考查"
  | "一错再错"
  | "反复出错"
  | "退步"
  | "本次薄弱"
  | "有提升"
  | "略有提升"
  | "掌握";

/** 「7.6班」「7.6」都当成同一个班 */
export const sameClass = (a: string, b: string) =>
  a.replace(/^([0-9.]+)班$/, "$1") === b.replace(/^([0-9.]+)班$/, "$1");

const rate = (v: [number, number]) => (v[1] ? v[0] / v[1] : 1);

/** 某个学生每个知识点的判定；exams 按时间先后排好，最后一项是「本次」 */
export function status(exams: ArchExam[], name: string) {
  const mine = exams.filter((e) => e.students[name]);
  const cur = mine.length ? mine[mine.length - 1].id : null;
  // 知识点 → 每次考试的得分率（同一次里试题和作文语法错误取较低的）
  const tl = new Map<string, Map<string, number>>();
  for (const e of mine) {
    const st = e.students[name];
    for (const [kp, v] of Object.entries(st.kp)) {
      const m = tl.get(kp) ?? new Map();
      m.set(e.id, Math.min(m.get(e.id) ?? 1, rate(v)));
      tl.set(kp, m);
    }
    for (const t of st.tags ?? []) {
      const m = tl.get(t) ?? new Map();
      m.set(e.id, 0);
      tl.set(t, m);
    }
  }
  const out: Record<
    string,
    { label: Label; weakN: number; items: [string, number][] }
  > = {};
  for (const [kp, per] of tl) {
    const items = [...per.entries()];
    const [lastId, lastR] = items[items.length - 1];
    const weakN = items.filter(([, r]) => r < WEAK).length;
    const prev = items.slice(0, -1).map(([, r]) => r);
    const p = prev[prev.length - 1];
    let label: Label;
    if (lastId !== cur) label = "本次未考查";
    else if (lastR < WEAK && prev.length && p < WEAK) label = "一错再错";
    else if (lastR < WEAK && weakN >= 2) label = "反复出错";
    else if (lastR < WEAK && prev.length) label = "退步";
    else if (lastR < WEAK) label = "本次薄弱";
    else if (prev.length && p < WEAK && lastR >= GOOD) label = "有提升";
    else if (prev.length && p < WEAK) label = "略有提升";
    else label = "掌握";
    out[kp] = { label, weakN, items };
  }
  return out;
}
