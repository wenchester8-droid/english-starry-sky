/* 老师粘贴的名单：拆出名字，顺带认出「第几组」。
   名单里只存名字；组别另外存成小组名单（云函数 groupsSave），学情和导出 Excel 按它分小组。
   认得出的写法（2026-11-04 老师要求：先去掉乱七八糟的符号，组别记下来但不进名单）：
   - 一行一个组：「第一组：张三、李四」「1组 张三 李四」
   - 组名单独一行，下面一行一个名字，直到下一个组名
   - 从 Excel 复制两列：「第一组⇥张三」或「张三⇥第一组」，也认 Markdown 表格「| 第一组 | 张三 |」
   - 前面的序号、表头（姓名、组别…）、括号里的备注（组长）、各种符号都去掉 */

export type Groups = [string, string[]][];

const CN = "零一二三四五六七八九";
/** 3 → 三，12 → 十二，21 → 二十一 */
function cnNum(n: number) {
  if (n < 10) return CN[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return `${t === 1 ? "" : CN[t]}十${o ? CN[o] : ""}`;
}
/** 三 → 3，十二 → 12，二十一 → 21 */
function fromCn(s: string) {
  if (/^\d+$/.test(s)) return Number(s);
  const i = s.indexOf("十");
  if (i < 0) return CN.indexOf(s);
  const t = i === 0 ? 1 : CN.indexOf(s[0]);
  const o = i === s.length - 1 ? 0 : CN.indexOf(s[s.length - 1]);
  return t * 10 + o;
}

const GROUP = /^(?:第)?(\d{1,2}|[一二三四五六七八九十]{1,3})小?组(.*)$/;
const LETTER_GROUP = /^([A-Za-z])组(.*)$/;
/** 表头、备注这类不是名字的词 */
const SKIP = new Set(["姓名", "名字", "学生", "学生姓名", "组别", "小组", "组名", "组号", "序号", "学号", "编号", "班级", "性别", "男", "女", "组长", "副组长", "备注", "名单"]);

/** 「第3组」「三组」「3小组」→「第三组」；「A组」→「A组」；不是组名返回 null，rest 是粘在后面的名字 */
function groupOf(tok: string): { g: string; rest: string } | null {
  const m = tok.match(GROUP);
  if (m) {
    const n = fromCn(m[1]);
    if (n >= 1 && n <= 99) return { g: `第${cnNum(n)}组`, rest: m[2] };
  }
  const l = tok.match(LETTER_GROUP);
  if (l) return { g: `${l[1].toUpperCase()}组`, rest: l[2] };
  return null;
}

/** 组名排序用：第三组 → 3，A组 → 100+ */
function groupRank(g: string) {
  const m = g.match(GROUP);
  return m ? fromCn(m[1]) : 100 + g.charCodeAt(0);
}

export function parseRoster(text: string): { names: string[]; groups: Groups } {
  const names: string[] = [];
  const byGroup = new Map<string, string[]>();
  let current: string | null = null;
  const lines = text
    // 全角数字、字母换成半角
    .replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .split(/[\n\r]+/);
  for (const line of lines) {
    const toks = line
      // 括号里的备注（组长、男、8人…）去掉
      .replace(/[（(【[〔][^）)】\]〕]*[）)】\]〕]/g, " ")
      // 汉字、字母、数字、少数民族名字里的点以外的符号（★ ✓ | * # 冒号…）都当分隔
      .replace(/[^\p{Script=Han}A-Za-z0-9·•\s,，、;；.。]/gu, " ")
      .split(/[,，、;；。.\t ]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    let lineGroup: string | null = null;
    const lineNames: string[] = [];
    for (const tok of toks) {
      const g = groupOf(tok);
      if (g) {
        lineGroup ??= g.g;
        if (g.rest && !SKIP.has(g.rest)) lineNames.push(g.rest);
        continue;
      }
      // 带数字的不是名字（序号「1」、「8人」「7.5班名单」）
      if (/\d/.test(tok) || SKIP.has(tok) || /名单$/.test(tok)) continue;
      lineNames.push(tok);
    }
    if (lineGroup) current = lineGroup;
    for (const n of lineNames) {
      names.push(n);
      if (current) {
        const list = byGroup.get(current) ?? [];
        if (!list.includes(n)) list.push(n);
        byGroup.set(current, list);
      }
    }
  }
  const groups = [...byGroup.entries()].sort((a, b) => groupRank(a[0]) - groupRank(b[0]));
  return { names, groups };
}

/** 把老师粘贴的一段文字拆成名字（组名、序号、符号都去掉） */
export function parseNames(text: string) {
  return parseRoster(text).names;
}

/** 这次贴的小组并进原来的小组名单：这次出现的人挪到新组，没出现的人留在原来的组；空组去掉 */
export function mergeGroups(old: Groups, add: Groups): Groups {
  const moved = new Set(add.flatMap(([, ns]) => ns));
  const map = new Map<string, string[]>();
  for (const [g, ns] of old) map.set(g, ns.filter((n) => !moved.has(n)));
  for (const [g, ns] of add) map.set(g, [...(map.get(g) ?? []), ...ns]);
  return [...map.entries()]
    .filter(([, ns]) => ns.length)
    .sort((a, b) => groupRank(a[0]) - groupRank(b[0]));
}

/** 「分成 3 组：第一组 8 人、第二组 8 人…」 */
export function groupsText(groups: Groups) {
  return groups.length
    ? `分成 ${groups.length} 组：${groups.map(([g, ns]) => `${g} ${ns.length} 人`).join("、")}`
    : "";
}
