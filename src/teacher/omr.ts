/* 涂卡识别：选择题不交给 AI，由程序看每个格子涂黑没有（试验见 批改测试/涂卡识别/README.md，
   Unit 1 两千九百题读错 0 题）。全在浏览器里算，不花钱。

   1. 定模板：把全班上半页叠在一起，涂过的地方就是选项格子；按行、按列聚成题组，
      再按题目表的选择题顺序编号。题组左右缺列（某个选项几乎没人选）时，挑和标准答案最吻合的那种补法。
   2. 读每一页：先和样张对齐（左右、上下各算一次平移和缩放），再看每题哪个格子最黑；
      太淡、两个一样黑、或一个都没涂，就写成 "?猜测|"，交给老师在复核里看。 */

export interface Gray {
  w: number;
  h: number;
  /** 灰度 0–255，按行排 */
  d: Uint8Array;
}

export interface OmrQuestion {
  no: string;
  /** 每个选项（A、B、C…）格子中心，样张坐标 */
  x: number[];
  y: number;
}

export interface OmrTemplate {
  w: number;
  h: number;
  /** 样张的横向、纵向墨迹曲线（0–255），用来对齐别的页 */
  xprof: number[];
  yprof: number[];
  questions: OmrQuestion[];
}

/** 渲染上半页用的宽度（像素）；定模板和读每一页都要用这个宽度 */
export const OMR_WIDTH = 1240;

const LETTERS = "ABCDE";
/** 判为「涂了」的门槛：最黑的格子 ≥ 0.35，且比第二黑的多 ≥ 0.15（试验里读错 0 题） */
const MIN_TOP = 0.35;
const MIN_GAP = 0.15;

/** 画布 → 灰度 */
export function grayOf(canvas: HTMLCanvasElement): Gray {
  const { width: w, height: h } = canvas;
  const px = canvas.getContext("2d")!.getImageData(0, 0, w, h).data;
  const d = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++)
    d[i] = (px[i * 4] * 299 + px[i * 4 + 1] * 587 + px[i * 4 + 2] * 114) / 1000;
  return { w, h, d };
}

/** 横向、纵向墨迹曲线：每列 / 每行深色像素的比例 */
function profiles(g: Gray) {
  const xs = new Float32Array(g.w);
  const ys = new Float32Array(g.h);
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++)
      if (g.d[y * g.w + x] < 150) {
        xs[x]++;
        ys[y]++;
      }
  for (let x = 0; x < g.w; x++) xs[x] /= g.h;
  for (let y = 0; y < g.h; y++) ys[y] /= g.w;
  return { xs, ys };
}

const toBytes = (a: Float32Array) => {
  const max = Math.max(...a) || 1;
  return Array.from(a, (v) => Math.round((v / max) * 255));
};

/** 找 s、t 让 page(s·x + t) 最像 ref(x)：返回从样张坐标到本页坐标的换算 */
function align1d(page: ArrayLike<number>, ref: ArrayLike<number>) {
  const n = ref.length;
  let refMean = 0;
  for (let i = 0; i < n; i++) refMean += ref[i];
  refMean /= n;
  let best = { c: -Infinity, s: 1, t: 0 };
  for (let s = 0.96; s <= 1.0401; s += 0.004)
    for (let t = -80; t <= 80; t += 2) {
      let c = 0;
      for (let i = 0; i < n; i += 2) {
        const j = Math.round(s * i + t);
        const v = j >= 0 && j < page.length ? page[j] : 0;
        c += v * (ref[i] - refMean);
      }
      if (c > best.c) best = { c, s, t };
    }
  // 粗找完在附近细找
  const { s: s0, t: t0 } = best;
  for (let s = s0 - 0.004; s <= s0 + 0.004; s += 0.001)
    for (let t = t0 - 2; t <= t0 + 2; t += 0.5) {
      let c = 0;
      for (let i = 0; i < n; i++) {
        const j = Math.round(s * i + t);
        const v = j >= 0 && j < page.length ? page[j] : 0;
        c += v * (ref[i] - refMean);
      }
      if (c > best.c) best = { c, s, t };
    }
  return { s: best.s, t: best.t };
}

export interface Fit {
  sx: number;
  tx: number;
  sy: number;
  ty: number;
}

export function alignPage(g: Gray, tpl: Pick<OmrTemplate, "xprof" | "yprof">): Fit {
  const { xs, ys } = profiles(g);
  const ax = align1d(xs, tpl.xprof);
  const ay = align1d(ys, tpl.yprof);
  return { sx: ax.s, tx: ax.t, sy: ay.s, ty: ay.t };
}

/** 以 (x, y) 为中心、宽 15 高 11 的小块里深色像素的比例 */
function darkness(g: Gray, x: number, y: number) {
  const cx = Math.round(x);
  const cy = Math.round(y);
  let n = 0;
  let k = 0;
  for (let yy = cy - 5; yy <= cy + 5; yy++)
    for (let xx = cx - 7; xx <= cx + 7; xx++) {
      if (xx < 0 || yy < 0 || xx >= g.w || yy >= g.h) continue;
      n++;
      if (g.d[yy * g.w + xx] < 140) k++;
    }
  return n ? k / n : 0;
}

/** 读一题：在 ±4 像素内找让这一题最清楚的位置，再比较各选项 */
function readQuestion(g: Gray, q: OmrQuestion, f: Fit) {
  let best: number[] = [];
  let bestTop = -1;
  for (let dy = -4; dy <= 4; dy += 2)
    for (let dx = -4; dx <= 4; dx += 2) {
      const v = q.x.map((x) =>
        darkness(g, f.sx * x + f.tx + dx, f.sy * q.y + f.ty + dy),
      );
      const top = Math.max(...v);
      if (top > bestTop) {
        bestTop = top;
        best = v;
      }
    }
  return best;
}

/** 把一题各选项的黑度变成作答："B"；拿不准写 "?B|"（涂两个写 "?B|D"） */
export function decide(v: number[]): string {
  const order = v.map((_, i) => i).sort((a, b) => v[b] - v[a]);
  const [a, b] = order;
  const top = v[a];
  const sec = v[b] ?? 0;
  if (top >= MIN_TOP && top - sec >= MIN_GAP) return LETTERS[a];
  // 两个都涂得很黑：多涂
  if (sec >= 0.6) return `?${LETTERS[a]}|${LETTERS[b]}`;
  return `?${LETTERS[a]}|`;
}

export function readPage(g: Gray, tpl: OmrTemplate) {
  const f = alignPage(g, tpl);
  const out: Record<string, string> = {};
  for (const q of tpl.questions) out[q.no] = decide(readQuestion(g, q, f));
  return out;
}

/* ---------- 定模板 ---------- */

/** 涂实的块（印刷的 [A] 细笔画不算）：7×7 范围里 75% 以上是深色 */
function solidMask(g: Gray) {
  const { w, h, d } = g;
  const sum = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += d[y * w + x] < 140 ? 1 : 0;
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
    }
  }
  const m = new Uint8Array(w * h);
  const r = 3;
  for (let y = r; y < h - r; y++)
    for (let x = r; x < w - r; x++) {
      const s =
        sum[(y + r + 1) * (w + 1) + x + r + 1] -
        sum[(y - r) * (w + 1) + x + r + 1] -
        sum[(y + r + 1) * (w + 1) + x - r] +
        sum[(y - r) * (w + 1) + x - r];
      if (s >= 0.75 * 49) m[y * w + x] = 1;
    }
  return m;
}

interface Blob {
  x: number;
  y: number;
}

/** 叠加图里的连通块（格子大小的才要） */
function blobs(acc: Uint16Array, w: number, h: number, min: number): Blob[] {
  const seen = new Uint8Array(w * h);
  const out: Blob[] = [];
  const stack: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || acc[i] < min) continue;
    let n = 0;
    let sx = 0;
    let sy = 0;
    let x0 = w;
    let x1 = 0;
    let y0 = h;
    let y1 = 0;
    stack.push(i);
    seen[i] = 1;
    while (stack.length) {
      const j = stack.pop()!;
      const x = j % w;
      const y = (j - x) / w;
      n++;
      sx += x;
      sy += y;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      for (const k of [j - 1, j + 1, j - w, j + w]) {
        if (k < 0 || k >= w * h || seen[k] || acc[k] < min) continue;
        if (Math.abs((k % w) - x) > 1) continue;
        seen[k] = 1;
        stack.push(k);
      }
    }
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    if (n >= 25 && bw >= 6 && bw <= 45 && bh >= 5 && bh <= 30)
      out.push({ x: sx / n, y: sy / n });
  }
  return out;
}

/** 一维聚类：相邻差 ≤ tol 的归一类，返回各类中心和个数 */
function cluster(vals: number[], tol: number) {
  const v = [...vals].sort((a, b) => a - b);
  const out: { c: number; n: number }[] = [];
  let cur: number[] = [];
  for (const x of v) {
    if (cur.length && x - cur[cur.length - 1] > tol) {
      out.push({ c: cur.reduce((s, y) => s + y, 0) / cur.length, n: cur.length });
      cur = [];
    }
    cur.push(x);
  }
  if (cur.length)
    out.push({ c: cur.reduce((s, y) => s + y, 0) / cur.length, n: cur.length });
  return out;
}

const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

export type TemplateResult =
  | { ok: true; template: OmrTemplate; agree: number }
  | { ok: false; reason: string };

/**
 * 用全班的上半页定模板。choice 是题目表里的选择题（按题目表顺序）和标准答案字母。
 * agree 是用这个模板读全班、和标准答案一致的比例（一般 60%–90%）；太低说明格子没对上。
 */
export function buildTemplate(
  pages: Gray[],
  choice: { no: string; answer: string }[],
): TemplateResult {
  if (!pages.length || !choice.length) return { ok: false, reason: "没有选择题" };
  const ref = pages[0];
  const { w, h } = ref;
  const rp = profiles(ref);
  const base = { w, h, xprof: toBytes(rp.xs), yprof: toBytes(rp.ys) };
  const fits = pages.map((g) => alignPage(g, base));

  // 1. 全班涂过的地方叠到样张坐标上
  const acc = new Uint16Array(w * h);
  pages.forEach((g, i) => {
    const m = solidMask(g);
    const f = fits[i];
    for (let y = 0; y < h; y++) {
      const py = Math.round(f.sy * y + f.ty);
      if (py < 0 || py >= g.h) continue;
      for (let x = 0; x < w; x++) {
        const px = Math.round(f.sx * x + f.tx);
        if (px >= 0 && px < g.w && m[py * g.w + px]) acc[y * w + x]++;
      }
    }
  });
  const found = blobs(acc, w, h, Math.max(2, Math.round(pages.length * 0.03)));
  if (found.length < 4) return { ok: false, reason: "没找到涂卡格子" };

  // 2. 按行聚类。涂卡的行等距排列；姓名、填空的手写字也会混进来，但它们前后行距不规则，丢掉。
  //    一块是连续等距的至少 3 行，块和块之间行距大
  const rows = cluster(found.map((b) => b.y), 8)
    .filter((r) => r.n >= 3)
    .map((r) => r.c);
  const gaps = rows.slice(1).map((y, i) => y - rows[i]);
  const minGap = Math.min(...gaps.filter((g) => g >= 12));
  const rowGap = median(gaps.filter((g) => g >= 12 && g <= minGap * 1.3));
  const even = (g: number) => g >= rowGap * 0.8 && g <= rowGap * 1.25;
  const blocks: number[][] = [];
  let run: number[] = [];
  rows.forEach((y, i) => {
    if (i && even(y - rows[i - 1])) run.push(y);
    else {
      if (run.length >= 3) blocks.push(run);
      run = [y];
    }
  });
  if (run.length >= 3) blocks.push(run);
  if (!blocks.length) return { ok: false, reason: "没找到成排的涂卡格子" };

  // 3. 每块里按列聚类，列距大的地方分题组
  type Group = { cols: number[]; rows: number[] };
  let pitch = 0;
  const blockCols = blocks.map((br) => {
    const near = found.filter((b) =>
      br.some((y) => Math.abs(b.y - y) <= rowGap / 2),
    );
    return cluster(near.map((b) => b.x), 8).map((c) => c.c);
  });
  const allDiffs = blockCols.flatMap((cs) => cs.slice(1).map((x, i) => x - cs[i]));
  const minDiff = Math.min(...allDiffs.filter((d) => d > 10));
  pitch = median(allDiffs.filter((d) => d < minDiff * 1.4));
  // gap：和同一块里左边那组隔了几格（每块第一组是 0）
  const raw: (Group & { gap: number })[] = [];
  blocks.forEach((br, bi) => {
    const cs = blockCols[bi];
    let cur: number[] = [];
    let gap = 0;
    const flush = (next: number) => {
      if (cur.length) raw.push({ cols: cur, rows: br, gap });
      cur = [];
      gap = next;
    };
    cs.forEach((x, i) => {
      // 组内间距正好一格，大于一格半就是换了一组
      const d = i ? (x - cs[i - 1]) / pitch : 0;
      if (d > 1.4) flush(d);
      cur.push(x);
    });
    flush(0);
  });

  // 4. 题组数对不上时，可能是某组中间那一列（比如 D）全班没人涂，一组被断成了两组
  //    （2026-11-04 五班月测 6 份：36–40 题的 D 列没人涂，A–C 和 E 分成两组，多出 5 题）。
  //    组间距有时也正好两格，所以不直接合并：把「隔两格左右」的相邻两组试着合起来，
  //    题数对上的合法拼法里，挑读出来和标准答案最吻合的那种
  const joinable = raw.map((g, i) => i > 0 && g.gap > 1.4 && g.gap <= 2.6);
  const cand = raw.flatMap((_, i) => (joinable[i] ? [i] : []));
  const joinWith = (mask: number): Group[] => {
    const out: Group[] = [];
    raw.forEach((g, i) => {
      const k = cand.indexOf(i);
      if (k >= 0 && mask & (1 << k)) {
        const left = out[out.length - 1];
        const last = left.cols[left.cols.length - 1];
        const miss = Math.round((g.cols[0] - last) / pitch) - 1;
        // 补上中间没人涂的列，组内的列保持一格一格连着
        for (let m = 1; m <= miss; m++) left.cols.push(last + m * pitch);
        left.cols.push(...g.cols);
      } else out.push({ cols: [...g.cols], rows: g.rows });
    });
    return out;
  };
  const count = (gs: Group[]) => gs.reduce((s, g) => s + g.rows.length, 0);
  const tries: Group[][] = [];
  if (cand.length <= 10)
    for (let mask = 0; mask < 1 << cand.length; mask++) {
      const gs = joinWith(mask);
      if (count(gs) === choice.length) tries.push(gs);
    }
  if (!tries.length)
    return {
      ok: false,
      reason: `找到 ${count(raw)} 道涂卡题，题目表里有 ${choice.length} 道选择题，对不上`,
    };

  // 5. 编号：块从上到下，块内题组从左到右，组内从上到下。
  //    每个题组补齐左右缺的列：挑读出来和标准答案最吻合的补法
  const sample = pages.slice(0, 30);
  const sampleFits = fits.slice(0, 30);
  const fit = (groups: Group[]) => {
    let qi = 0;
    const questions: OmrQuestion[] = [];
    let agreeSum = 0;
    let agreeN = 0;
    for (const g of groups) {
      const qs = g.rows.map((y) => ({ y, ...choice[qi++] }));
      const need = Math.max(
        g.cols.length,
        ...qs.map((q) => LETTERS.indexOf(q.answer.trim().toUpperCase()) + 1),
      );
      let best = { score: -1, cols: g.cols };
      for (let n = need; n <= Math.max(need, Math.min(5, g.cols.length + 2)); n++)
        for (let k = 0; k <= n - g.cols.length; k++) {
          const cols = Array.from({ length: n }, (_, i) => g.cols[0] + (i - k) * pitch);
          // 已经找到的列用实测位置
          g.cols.forEach((x, i) => (cols[i + k] = x));
          let score = 0;
          sample.forEach((pg, pi) => {
            for (const q of qs) {
              const a = decide(readQuestion(pg, { no: q.no, x: cols, y: q.y }, sampleFits[pi]));
              if (a === q.answer.trim().toUpperCase()) score++;
            }
          });
          if (score > best.score) best = { score, cols };
        }
      agreeSum += best.score;
      agreeN += sample.length * qs.length;
      for (const q of qs)
        questions.push({
          no: q.no,
          x: best.cols.map((x) => Math.round(x * 10) / 10),
          y: Math.round(q.y * 10) / 10,
        });
    }
    return { questions, agree: agreeN ? agreeSum / agreeN : 0 };
  };
  const { questions, agree } = tries
    .map(fit)
    .reduce((a, b) => (b.agree > a.agree ? b : a));
  // 格子都找到了，读出的答案却大多和标准答案不一样：多半是答卷传错了考试（2026-11-04 老师把 Unit 1 的答卷
  // 传进了别的考试，读出 33% 一致；同一批答卷对 Unit 1 答案是 71%）。也可能真是版式特别、格子认偏了
  if (agree < 0.4)
    return {
      ok: false,
      reason: `认出了全部 ${choice.length} 个涂卡格子，但读出的答案只有 ${Math.round(agree * 100)}% 和题目表的标准答案一样（正常一般在六成以上）。请先确认这些答卷和这场考试是同一套卷子——传错考试的话，批出来的分数全不对`,
    };
  return { ok: true, template: { ...base, questions }, agree };
}
