/* 导出成绩 Excel：和 Unit 1 成绩表同样的表（格式见 英语课题/评分标准/成绩表格式.md）：
   学生成绩表、小组成绩汇总、薄弱点追踪、小题得分明细、分数段统计、全班知识点汇总、作答记录、阅卷说明、知识点历次得分率。
   学生成绩表的各大题分、总分、排名用公式引用「小题得分明细」，老师在 Excel 里改小题分，总分会跟着变。 */
import type { Borders, Cell, Fill, Font, Worksheet } from "exceljs";
import type { AnswerKey, Exam, KeyRow } from "./api";
import type { FinalStudent } from "./Review";
import { status, WEAK, type ArchExam } from "./tracker";

const F: Partial<Font> = { name: "Arial", size: 10 };
const FB: Partial<Font> = { name: "Arial", size: 10, bold: true };
const FH: Partial<Font> = {
  name: "Arial",
  size: 10,
  bold: true,
  color: { argb: "FFFFFFFF" },
};
const fill = (c: string): Fill => ({
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: `FF${c}` },
});
const HF = fill("305496");
const RED = fill("F8CBAD");
const GRN = fill("C6EFCE");
const YEL = fill("FFF2CC");
const AVG = fill("D9E1F2");
const side = { style: "thin" as const, color: { argb: "FFBFBFBF" } };
const BD: Partial<Borders> = {
  top: side,
  left: side,
  bottom: side,
  right: side,
};

/** 第 n 列（从 1 开始）的字母 */
const col = (n: number) => {
  let s = "";
  for (; n > 0; n = Math.floor((n - 1) / 26))
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};
const TYPE_NAME: Record<string, string> = {
  choice: "选择",
  fill: "填空",
  dialog: "补全对话",
  essay: "书面表达",
};

function style(
  ws: Worksheet,
  fromRow: number,
  toRow: number,
  cols: number,
  header?: number,
) {
  for (let r = fromRow; r <= toRow; r++)
    for (let c = 1; c <= cols; c++) {
      const cell = ws.getCell(r, c);
      cell.border = BD;
      cell.font = r === header ? FH : F;
      cell.alignment = {
        vertical: "middle",
        horizontal: "center",
        wrapText: true,
      };
      if (r === header) cell.fill = HF;
    }
}
const left = (c: Cell) =>
  (c.alignment = { vertical: "middle", horizontal: "left", wrapText: true });

/** 题目按大题分段：「一、听力理解」→ 听力理解(20) */
function sections(key: AnswerKey) {
  const out: { name: string; qs: KeyRow[] }[] = [];
  for (const q of key.questions) {
    const name =
      (q.section || TYPE_NAME[q.type])
        .replace(/^[一二三四五六七八九十]+[、.．]\s*/, "")
        .replace(/[（(].*$/, "")
        .trim() || TYPE_NAME[q.type];
    const last = out[out.length - 1];
    if (last && last.name === name) last.qs.push(q);
    else out.push({ name, qs: [q] });
  }
  return out.map((s) => ({
    ...s,
    label: `${s.name}(${s.qs.reduce((a, q) => a + q.score, 0)})`,
  }));
}

const pct = (a: number, b: number) => (b ? a / b : 0);

export async function buildWorkbook(opts: {
  exam: Exam;
  cls: string;
  students: Record<string, FinalStudent>;
  history: ArchExam[];
  groups: [string, string[]][];
}) {
  const { exam, cls, students, history, groups } = opts;
  const key = exam.key!;
  const { default: ExcelJS } =
    (await import("exceljs/dist/exceljs.min.js")) as {
      default: typeof import("exceljs");
    };
  const wb = new ExcelJS.Workbook();
  const clsName = /^[0-9.]+$/.test(cls) ? `${cls}班` : cls;
  const secs = sections(key);
  const qs = key.questions;
  const names = Object.keys(students).sort(
    (a, b) => students[b].total - students[a].total,
  );
  const n = names.length;
  const weakOf = (s: FinalStudent) =>
    Object.entries(s.kp)
      .filter(([, v]) => v[1] && v[0] / v[1] < WEAK)
      .sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]);

  const inGroups = groups
    .map(
      ([g, mem]) => [g, mem.filter((m) => students[m])] as [string, string[]],
    )
    .filter(([, m]) => m.length);
  // 先按最终顺序建好各张表，再分别填（公式按表名引用，和填的先后无关）
  const S = wb.addWorksheet("学生成绩表");
  const G = inGroups.length ? wb.addWorksheet("小组成绩汇总") : null;
  const T = wb.addWorksheet("薄弱点追踪");
  const D = wb.addWorksheet("小题得分明细");
  const B = wb.addWorksheet("分数段统计");
  const K = wb.addWorksheet("全班知识点汇总");
  const R = wb.addWorksheet("作答记录");
  const M = wb.addWorksheet("阅卷说明");
  const H = wb.addWorksheet("知识点历次得分率");

  /* ---------- 小题得分明细 ---------- */
  const DQ0 = 3; // 第一道题在第 3 列
  D.getRow(1).values = [
    "题号→",
    null,
    ...qs.map((q) => (/^\d+$/.test(q.no) ? Number(q.no) : q.no)),
    null,
  ];
  D.getRow(2).values = [
    "知识点→",
    null,
    ...qs.map((q) => q.kp.replace(/^新:/, "")),
  ];
  D.getRow(3).values = ["分值→", null, ...qs.map((q) => q.score)];
  D.getRow(4).values = ["班级", "姓名", ...qs.map((q) => q.no), "总分"];
  names.forEach((name, i) => {
    const r = 5 + i;
    const s = students[name];
    D.getRow(r).values = [clsName, name, ...qs.map((q) => s.scores[q.no] ?? 0)];
    D.getCell(r, DQ0 + qs.length).value = {
      formula: `SUM(${col(DQ0)}${r}:${col(DQ0 + qs.length - 1)}${r})`,
    };
  });
  const DA = 5 + n; // 平均分行
  D.getCell(DA, 2).value = "平均分";
  for (let j = 0; j <= qs.length; j++)
    D.getCell(DA, DQ0 + j).value = {
      formula: `AVERAGE(${col(DQ0 + j)}5:${col(DQ0 + j)}${DA - 1})`,
    };
  style(D, 1, DA, DQ0 + qs.length, 4);
  for (let j = 0; j <= qs.length; j++) D.getCell(DA, DQ0 + j).numFmt = "0.00";
  D.getRow(DA).eachCell((c: Cell) => (c.fill = AVG));
  D.getRow(2).height = 60;
  D.views = [{ state: "frozen", xSplit: 2, ySplit: 4 }];
  D.getColumn(2).width = 10;

  /* ---------- 学生成绩表 ---------- */
  const head = [
    "班级",
    "姓名",
    ...secs.map((s) => s.label),
    "总分",
    "班内排名",
    "薄弱知识点",
    "补全对话扣分说明",
    "作文评语",
    "待核对",
  ];
  S.getCell(1, 1).value = `${exam.name} 成绩表（${clsName}，满分${key.full}）`;
  S.getCell(1, 1).font = { name: "Arial", size: 12, bold: true };
  S.getRow(2).values = head;
  const TOT = 3 + secs.length; // 总分列
  const dialogQs = qs.filter((q) => q.type === "dialog");
  names.forEach((name, i) => {
    const r = 3 + i;
    const dr = 5 + i;
    const s = students[name];
    S.getCell(r, 1).value = clsName;
    S.getCell(r, 2).value = name;
    let start = DQ0;
    secs.forEach((sec, k) => {
      const end = start + sec.qs.length - 1;
      S.getCell(r, 3 + k).value = {
        formula: `SUM(小题得分明细!${col(start)}${dr}:${col(end)}${dr})`,
      };
      start = end + 1;
    });
    S.getCell(r, TOT).value = {
      formula: `SUM(${col(3)}${r}:${col(TOT - 1)}${r})`,
    };
    S.getCell(r, TOT + 1).value = {
      formula: `RANK(${col(TOT)}${r},$${col(TOT)}$3:$${col(TOT)}$${2 + n})`,
    };
    const weak = weakOf(s);
    S.getCell(r, TOT + 2).value = weak.length
      ? weak.map(([k, v]) => `${k}(${v[0]}/${v[1]})`).join("；")
      : "无明显薄弱点";
    const lost = dialogQs.filter((q) => (s.scores[q.no] ?? 0) < q.score);
    S.getCell(r, TOT + 3).value = s.dialogNote
      ? s.dialogNote
      : lost.length
        ? lost
            .map(
              (q) =>
                `${q.no}题 -${q.score - (s.scores[q.no] ?? 0)}：${s.dialog?.[q.no] || "（空）"}`,
            )
            .join("；")
        : "—";
    S.getCell(r, TOT + 4).value = s.essayNote || "—";
    S.getCell(r, TOT + 5).value = s.checkNote
      ? s.checkNote
      : s.checked?.length
        ? `已人工核对：${s.checked.join("、")}题`
        : null;
  });
  style(S, 2, 2 + n, head.length, 2);
  for (let r = 3; r <= 2 + n; r++)
    for (const c of [TOT + 2, TOT + 3, TOT + 4]) left(S.getCell(r, c));
  S.getColumn(TOT + 2).width = 40;
  S.getColumn(TOT + 3).width = 36;
  S.getColumn(TOT + 4).width = 44;
  S.getColumn(TOT + 5).width = 16;
  S.views = [{ state: "frozen", xSplit: 2, ySplit: 2 }];

  /* ---------- 小组成绩汇总（数值；有小组名单才出） ---------- */
  if (G) {
    const secScore = (s: FinalStudent, sec: (typeof secs)[number]) =>
      sec.qs.reduce((a, q) => a + (s.scores[q.no] ?? 0), 0);
    const avg = (xs: number[]) =>
      xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
    const classAvg = avg(names.map((m) => students[m].total));
    const pass = key.full * 0.6;
    const good = key.full * 0.8;
    G.getCell(1, 1).value =
      `${exam.name} 小组成绩汇总（${clsName}，满分${key.full}，共${inGroups.length}个小组）`;
    G.getCell(1, 1).font = { name: "Arial", size: 12, bold: true };
    G.getCell(2, 1).value =
      `说明：及格≥${pass}分(60%)，优秀≥${good}分(80%)；"组内最弱知识点"为该组得分率最低的3项。`;
    G.getCell(3, 1).value = "一、各组成绩对比";
    G.getCell(3, 1).font = FB;
    const hA = [
      "组别",
      "人数",
      "组员",
      ...secs.map((s) => `${s.name}均分`),
      "平均总分",
      "小组排名",
      "与班均差",
      "最高分",
      "最低分",
      "及格率",
      "优秀率",
      "组内最弱知识点（得分率）",
    ];
    G.getRow(4).values = hA;
    const rowsA = inGroups.map(([g, mem]) => {
      const ts = mem.map((m) => students[m].total);
      const agg: Record<string, [number, number]> = {};
      for (const m of mem)
        for (const [k, v] of Object.entries(students[m].kp)) {
          const a = (agg[k] ??= [0, 0]);
          a[0] += v[0];
          a[1] += v[1];
        }
      const weak = Object.entries(agg)
        .filter(([, v]) => v[1])
        .sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])
        .slice(0, 3)
        .map(([k, v]) => `${k}(${Math.round(pct(v[0], v[1]) * 100)}%)`)
        .join("；");
      return {
        g,
        mem,
        ts,
        avg: avg(ts),
        secs: secs.map((sec) =>
          avg(mem.map((m) => secScore(students[m], sec))),
        ),
        weak,
      };
    });
    const ranked = [...rowsA].sort((a, b) => b.avg - a.avg);
    rowsA.forEach((x, i) => {
      G.getRow(5 + i).values = [
        x.g,
        x.mem.length,
        x.mem.join("、"),
        ...x.secs.map((v) => Math.round(v * 10) / 10),
        Math.round(x.avg * 10) / 10,
        ranked.indexOf(x) + 1,
        Math.round((x.avg - classAvg) * 10) / 10,
        Math.max(...x.ts),
        Math.min(...x.ts),
        pct(x.ts.filter((t) => t >= pass).length, x.ts.length),
        pct(x.ts.filter((t) => t >= good).length, x.ts.length),
        x.weak,
      ];
    });
    const AV = 5 + rowsA.length;
    const all = names.map((m) => students[m].total);
    G.getRow(AV).values = [
      "全班",
      n,
      "—",
      ...secs.map(
        (sec) =>
          Math.round(avg(names.map((m) => secScore(students[m], sec))) * 10) /
          10,
      ),
      Math.round(classAvg * 10) / 10,
      "—",
      "—",
      Math.max(...all),
      Math.min(...all),
      pct(all.filter((t) => t >= pass).length, n),
      pct(all.filter((t) => t >= good).length, n),
      "—",
    ];
    style(G, 4, AV, hA.length, 4);
    G.getRow(AV).eachCell((c: Cell) => {
      c.fill = AVG;
      c.font = FB;
    });
    const pc = 3 + secs.length + 6;
    for (let r = 5; r <= AV; r++) {
      left(G.getCell(r, 3));
      left(G.getCell(r, hA.length));
      G.getCell(r, pc).numFmt = "0%";
      G.getCell(r, pc + 1).numFmt = "0%";
    }
    G.getColumn(3).width = 30;
    G.getColumn(hA.length).width = 46;
    // 二、组员明细
    const B0 = AV + 3;
    G.getCell(B0 - 1, 1).value = "二、各组组员成绩明细";
    G.getCell(B0 - 1, 1).font = FB;
    const hB = [
      "组别",
      "姓名",
      ...secs.map((s) => s.label),
      "总分",
      "班内排名",
      "组内排名",
    ];
    G.getRow(B0).values = hB;
    let r = B0 + 1;
    for (const x of rowsA) {
      const mem = [...x.mem].sort(
        (a, b) => students[b].total - students[a].total,
      );
      const start = r;
      for (const m of mem) {
        const s = students[m];
        G.getRow(r).values = [
          x.g,
          m,
          ...secs.map((sec) => secScore(s, sec)),
          s.total,
          names.indexOf(m) + 1,
          mem.indexOf(m) + 1,
        ];
        r++;
      }
      if (r - 1 > start) G.mergeCells(start, 1, r - 1, 1);
    }
    style(G, B0, r - 1, hB.length, B0);
    G.views = [{ state: "frozen", ySplit: 4 }];
  }

  /* ---------- 薄弱点追踪 ---------- */
  const exams = history;
  const first = exams.length <= 1;
  T.getCell(1, 1).value =
    `${clsName} 知识点薄弱点追踪（截至 ${exam.name}，共${exams.length}次考试）${first ? '　※首次考试，作为基线；从下次起自动标出"一错再错"和"有提升"' : ""}`;
  T.getCell(1, 1).font = { name: "Arial", size: 12, bold: true };
  T.mergeCells(1, 1, 1, 7);
  T.getRow(2).values = [
    "姓名",
    "历次总分",
    "本次薄弱知识点",
    "⚠ 一错再错 / 反复出错",
    "✔ 有提升",
    "作文/对话中的语法错误",
    "建议关注",
  ];
  names.forEach((name, i) => {
    const r = 3 + i;
    const st = status(exams, name);
    const tot = exams
      .filter((e) => e.students[name])
      .map((e) => e.students[name].total)
      .join(" → ");
    const weak = weakOf(students[name]);
    const rep = Object.entries(st).filter(
      ([, v]) => v.label === "一错再错" || v.label === "反复出错",
    );
    const imp = Object.entries(st).filter(
      ([, v]) => v.label === "有提升" || v.label === "略有提升",
    );
    T.getRow(r).values = [
      name,
      tot,
      weak.map(([k, v]) => `${k}(${v[0]}/${v[1]})`).join("；") || "无",
      rep.map(([k, v]) => `${k}(错${v.weakN}次)`).join("；") ||
        (first ? "（基线）" : "—"),
      imp.map(([k]) => k).join("；") || (first ? "（基线）" : "—"),
      students[name].tags?.join("、") || "—",
      rep.length
        ? `重点盯：${rep
            .slice(0, 3)
            .map(([k]) => k)
            .join("、")}`
        : "—",
    ];
    if (rep.length) T.getCell(r, 4).fill = RED;
    if (imp.length) T.getCell(r, 5).fill = GRN;
    if (rep.length) T.getCell(r, 7).fill = YEL;
  });
  style(T, 2, 2 + n, 7, 2);
  for (let r = 3; r <= 2 + n; r++)
    for (let c = 2; c <= 7; c++) left(T.getCell(r, c));
  [10, 14, 60, 34, 26, 30, 36].forEach(
    (w, i) => (T.getColumn(i + 1).width = w),
  );
  T.views = [{ state: "frozen", xSplit: 1, ySplit: 2 }];

  /* ---------- 分数段统计 ---------- */
  B.getRow(1).values = [
    "分数段（10分一档）",
    "人数",
    "占比",
    "该段平均分",
    "学生名单",
  ];
  // 第一档含满分（如 110-120），往下每 10 分一档（100-109、90-99 …）
  const bands: [number, number][] = [[Math.max(0, key.full - 10), key.full]];
  for (let hi = key.full - 11; hi >= 0; hi -= 10)
    bands.push([Math.max(0, hi - 9), hi]);
  let br = 2;
  for (const [lo, upper] of bands) {
    const inBand = names.filter(
      (m) => students[m].total >= lo && students[m].total <= upper,
    );
    B.getRow(br).values = [
      `${lo}-${upper}`,
      inBand.length,
      pct(inBand.length, n),
      inBand.length
        ? Math.round(
            (inBand.reduce((a, m) => a + students[m].total, 0) /
              inBand.length) *
              10,
          ) / 10
        : "-",
      inBand.map((m) => `${m}(${students[m].total})`).join("、"),
    ];
    B.getCell(br, 3).numFmt = "0%";
    br++;
  }
  style(B, 1, br - 1, 5, 1);
  for (let r = 2; r < br; r++) left(B.getCell(r, 5));
  B.getColumn(1).width = 18;
  B.getColumn(5).width = 90;

  /* ---------- 全班知识点汇总 ---------- */
  K.getRow(1).values = [
    "知识点",
    "对应题号",
    "每人满分",
    "全班得分率",
    "失分较多的学生(得分率<50%)",
  ];
  const kps = new Map<string, KeyRow[]>();
  for (const q of qs) {
    const k = q.kp.replace(/^新:/, "");
    kps.set(k, [...(kps.get(k) ?? []), q]);
  }
  const krows = [...kps.entries()].map(([k, list]) => {
    const full = list.reduce((a, q) => a + q.score, 0);
    const got = names.reduce(
      (a, m) =>
        a + list.reduce((b, q) => b + (students[m].scores[q.no] ?? 0), 0),
      0,
    );
    const low = names.filter(
      (m) =>
        pct(
          list.reduce((b, q) => b + (students[m].scores[q.no] ?? 0), 0),
          full,
        ) < 0.5,
    );
    return {
      k,
      nos: list.map((q) => q.no).join("、"),
      full,
      rate: pct(got, full * n),
      low,
    };
  });
  krows.sort((a, b) => a.rate - b.rate);
  krows.forEach((x, i) => {
    K.getRow(2 + i).values = [
      x.k,
      x.nos,
      x.full,
      x.rate,
      x.low.length > 15
        ? `${x.low.slice(0, 15).join("、")} 等${x.low.length}人`
        : x.low.join("、") || "—",
    ];
    K.getCell(2 + i, 4).numFmt = "0%";
  });
  style(K, 1, 1 + krows.length, 5, 1);
  for (let r = 2; r <= 1 + krows.length; r++) {
    left(K.getCell(r, 1));
    left(K.getCell(r, 5));
  }
  K.getColumn(1).width = 28;
  K.getColumn(2).width = 18;
  K.getColumn(5).width = 70;

  /* ---------- 作答记录（失分标红） ---------- */
  const readQs = qs.filter((q) => q.type === "choice" || q.type === "fill");
  R.getRow(1).values = ["姓名", "扫描页码", ...readQs.map((q) => q.no)];
  R.getRow(2).values = ["标准答案", null, ...readQs.map((q) => q.answer)];
  names.forEach((name, i) => {
    const s = students[name];
    R.getRow(3 + i).values = [
      name,
      s.page,
      ...readQs.map((q) => s.read?.[q.no] ?? ""),
    ];
    readQs.forEach((q, j) => {
      if ((s.scores[q.no] ?? 0) < q.score) R.getCell(3 + i, 3 + j).fill = RED;
    });
  });
  style(R, 1, 2 + n, 2 + readQs.length, 1);
  R.views = [{ state: "frozen", xSplit: 2, ySplit: 2 }];

  /* ---------- 阅卷说明 ---------- */
  [
    `阅卷依据：老师核对过的「${exam.name}」题目表，以及《阅卷规则》《作文评分标准》（老师实际尺度）。`,
    "涂卡和填空：AI 读出学生作答，程序按标准答案判分；AI 拿不准且两种读法得分不同的空，已由老师看原卷判定（见学生成绩表「待核对」列）。",
    "填空大小写不扣分，题目表备注里写明要大写的（如人名）除外；多个答案都对的用 / 分隔。",
    "补全对话、作文：AI 按老师实际尺度给建议分，老师复核确认；作文评语为 AI 的定分理由。",
    `本表由英语星空老师端导出（${new Date().toLocaleString("zh-CN")}）。改「小题得分明细」里的分数，学生成绩表的大题分、总分、排名会自动更新。`,
  ].forEach((t, i) => {
    M.getCell(1 + i, 1).value = t;
    M.getCell(1 + i, 1).font = F;
  });
  M.getColumn(1).width = 110;

  /* ---------- 知识点历次得分率 ---------- */
  H.getRow(1).values = ["知识点", ...exams.map((e) => e.name), "变化"];
  const allKp = [
    ...new Set(
      exams.flatMap((e) =>
        Object.values(e.students).flatMap((s) => Object.keys(s.kp)),
      ),
    ),
  ];
  const hrows = allKp.map((k) => {
    const rs = exams.map((e) => {
      let g = 0;
      let f = 0;
      for (const s of Object.values(e.students))
        if (s.kp[k]) {
          g += s.kp[k][0];
          f += s.kp[k][1];
        }
      return f ? g / f : null;
    });
    const vals = rs.filter((x): x is number => x !== null);
    const ch =
      vals.length < 2
        ? "—"
        : vals[vals.length - 1] - vals[vals.length - 2] >= 0.1
          ? "↑ 提升"
          : vals[vals.length - 2] - vals[vals.length - 1] >= 0.1
            ? "↓ 下降"
            : "持平";
    return { k, rs, ch, last: rs[rs.length - 1] ?? 9 };
  });
  hrows.sort((a, b) => a.last - b.last);
  hrows.forEach((x, i) => {
    H.getRow(2 + i).values = [x.k, ...x.rs, x.ch];
    x.rs.forEach((_, j) => (H.getCell(2 + i, 2 + j).numFmt = "0%"));
  });
  style(H, 1, 1 + hrows.length, exams.length + 2, 1);
  for (let r = 2; r <= 1 + hrows.length; r++) left(H.getCell(r, 1));
  H.getColumn(1).width = 28;

  return wb.xlsx.writeBuffer();
}

/** 这次考试这个班，转成档案格式（学生档案/7.x班_知识点数据.json 里 exams[] 的一项） */
export function toArchExam(
  exam: Exam,
  cls: string,
  students: Record<string, FinalStudent>,
): ArchExam {
  return {
    id: `${exam.id}-${cls}`,
    name: exam.name,
    date: exam.date,
    class: /^[0-9.]+$/.test(cls) ? `${cls}班` : cls,
    students: Object.fromEntries(
      Object.entries(students).map(([n, s]) => [
        n,
        { kp: s.kp, tags: s.tags ?? [], total: s.total },
      ]),
    ),
  };
}

export function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
