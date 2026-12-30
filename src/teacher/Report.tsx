import { useEffect, useMemo, useState } from "react";
import { ExamSkeleton } from "./Grade";
import { clsLabel, type TeacherAccount } from "../lib/teacher";
import { tcall, type Exam, type ExamBrief } from "./api";
import { status, sameClass, WEAK, type ArchExam, type Label } from "./tracker";
import { ExcelButton } from "./ExportStep";

/* 学情：按班看已入档的考试。
   总览（均分、及格率、分数段、历次走势）→ 知识点（得分率从低到高、和上次比）→ 小组 → 学生（重点关注、点开看个人档案）。 */

interface ClassExam {
  id: string;
  name: string;
  date: string;
  full: number;
  /** 整份考试（导出 Excel 用） */
  src: Exam;
  students: Record<
    string,
    { total: number; kp: Record<string, [number, number]>; tags?: string[] }
  >;
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const avg = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
/** 「书面表达-要点完整」是 0/1 标记，不算知识点得分率 */
const SKIP_KP = new Set(["书面表达-要点完整"]);
const BAD: Label[] = ["一错再错", "反复出错"];
const UP: Label[] = ["有提升", "略有提升"];

async function loadClassExams(
  teacher: TeacherAccount,
): Promise<Record<string, ClassExam[]>> {
  const { exams } = await tcall<{ exams: ExamBrief[] }>(teacher, "examList");
  const done = exams.filter(
    (e) =>
      // 一个班一个班入档：只要这个班入档了就算，不等整场考试都入档
      e.status !== "draft" &&
      e.classes.some((c) => teacher.mine.some((m) => sameClass(m, c))),
  );
  const full = await Promise.all(
    done.map((e) =>
      tcall<{ exam: Exam }>(teacher, "examGet", { id: e.id }).then(
        (r) => r.exam,
      ),
    ),
  );
  const out: Record<string, ClassExam[]> = {};
  for (const e of full)
    for (const [c, f] of Object.entries(e.final ?? {})) {
      const cls = teacher.mine.find((m) => sameClass(m, c));
      if (!cls) continue;
      // 只导入了知识点的考试没有题目表：满分按某个学生的知识点满分加起来算
      const anyone = Object.values(f.students)[0];
      const fullScore =
        e.key?.full ??
        (anyone
          ? Object.entries(anyone.kp)
              .filter(([k]) => !SKIP_KP.has(k))
              .reduce((a, [, v]) => a + v[1], 0)
          : 0);
      (out[cls] ??= []).push({
        id: e.id,
        name: e.name,
        date: e.date,
        full: fullScore,
        src: e,
        students: f.students,
      });
    }
  for (const list of Object.values(out))
    list.sort(
      (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
    );
  return out;
}

export function ReportPage({ teacher }: { teacher: TeacherAccount }) {
  const [data, setData] = useState<Record<string, ClassExam[]> | null>(null);
  const [error, setError] = useState("");
  const [cls, setCls] = useState(teacher.mine[0]);
  const [examId, setExamId] = useState<string | null>(null);
  /** 和哪次比：null = 默认上一次；"none" = 不比较；否则是考试号 */
  const [compareId, setCompareId] = useState<string | null>(null);
  useEffect(() => {
    loadClassExams(teacher).then(setData, (e: Error) => setError(e.message));
  }, [teacher]);

  const list = data?.[cls] ?? [];
  const idx = examId ? list.findIndex((e) => e.id === examId) : list.length - 1;
  const cur = list[idx];
  const prev =
    compareId === "none"
      ? null
      : compareId
        ? (list.find((e) => e.id === compareId && e.id !== cur?.id) ?? null)
        : idx > 0
          ? list[idx - 1]
          : null;
  // 追踪按「截至本次」的历次考试算
  const history: ArchExam[] = useMemo(
    () =>
      list.slice(0, idx + 1).map((e) => ({
        id: e.id,
        name: e.name,
        date: e.date,
        class: cls,
        students: e.students as ArchExam["students"],
      })),
    [list, idx, cls],
  );

  /** 顶上的下载按钮：每个班一个；当前班用正在看的这次考试，别的班用它最近一次 */
  const downloads = teacher.mine.flatMap((c) => {
    const l = data?.[c] ?? [];
    const e = c === cls ? cur : l[l.length - 1];
    return e && !e.src.imported ? [{ cls: c, exam: e.src }] : [];
  });

  return (
    <div className="report-flow">
      <header className="page-head">
        <p className="eyebrow">{cur ? "考试名称" : "学情"}</p>
        <h1 className="display">{cur ? cur.name : "学情"}</h1>
      </header>
      {/* 班级按钮和下载按钮一直停在顶上（老师要求）；一个班也显示 */}
      <div className="report-bar">
        {teacher.mine.length > 0 && (
          <div className="gate-tabs sheet-tabs" role="tablist">
            {teacher.mine.map((c) => (
              <button
                key={c}
                type="button"
                role="tab"
                aria-selected={c === cls}
                className={c === cls ? "is-on" : ""}
                onClick={() => {
                  setCls(c);
                  setExamId(null);
                  setCompareId(null);
                }}
              >
                {clsLabel(c)}
              </button>
            ))}
          </div>
        )}
        {downloads.length > 0 && (
          <div className="report-downloads">
            {downloads.map((d) => (
              <ExcelButton
                key={d.cls}
                teacher={teacher}
                exam={d.exam}
                cls={d.cls}
              />
            ))}
          </div>
        )}
      </div>
      {list.length > 1 && cur && (
        <div className="exam-pick">
          <div className="exam-chips" role="tablist" aria-label="选择考试">
            {list.map((e) => (
              <button
                key={e.id}
                type="button"
                role="tab"
                aria-selected={e.id === cur.id}
                className={e.id === cur.id ? "is-on" : ""}
                onClick={() => {
                  setExamId(e.id);
                  setCompareId(null);
                }}
              >
                <b>{e.name}</b>
                <small>{e.date.slice(5).replace("-", "/")}</small>
              </button>
            ))}
          </div>
          <label className="compare-pick">
            和
            <select
              value={compareId ?? (prev ? prev.id : "none")}
              onChange={(e) => setCompareId(e.target.value)}
            >
              <option value="none">不比较</option>
              {list
                .filter((e) => e.id !== cur.id)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}（{e.date.slice(5).replace("-", "/")}）
                  </option>
                ))}
            </select>
            比
          </label>
        </div>
      )}
      {error && <p className="gate-error">{error}</p>}
      {!data && !error && <ExamSkeleton count={2} />}
      {data && !cur && (
        <section className="panel">
          <h2 className="teacher-card-title">
            {clsLabel(cls)}还没有入档的考试
          </h2>
          <p className="muted">在「AI阅卷」里批完并入档后，这里会出报告。</p>
        </section>
      )}
      {cur && (
        <>
          <Overview exam={cur} list={list.slice(0, idx + 1)} prev={prev} />
          <Knowledge exam={cur} prev={prev} />
          <Groups teacher={teacher} cls={cls} exam={cur} />
          <Students exam={cur} history={history} prevExam={prev} />
        </>
      )}
    </div>
  );
}

function Overview({
  exam,
  list,
  prev,
}: {
  exam: ClassExam;
  list: ClassExam[];
  prev: ClassExam | null;
}) {
  const ts = Object.values(exam.students).map((s) => s.total);
  const n = ts.length;
  const pass = exam.full * 0.6;
  const good = exam.full * 0.8;
  const bands: { label: string; n: number }[] = [];
  bands.push({
    label: `${exam.full - 10}-${exam.full}`,
    n: ts.filter((t) => t >= exam.full - 10).length,
  });
  for (let hi = exam.full - 11; hi >= 0; hi -= 10) {
    const lo = Math.max(0, hi - 9);
    bands.push({
      label: `${lo}-${hi}`,
      n: ts.filter((t) => t >= lo && t <= hi).length,
    });
  }
  while (bands.length > 1 && bands[bands.length - 1].n === 0) bands.pop();
  const maxBand = Math.max(1, ...bands.map((b) => b.n));
  return (
    <section className="panel">
      <p className="eyebrow">
        总览 · {n} 人 · 满分 {exam.full}
      </p>
      <div className="stat-row">
        <Stat
          label="均分"
          value={avg(ts).toFixed(1)}
          sub={`得分率 ${pct(avg(ts), exam.full)}%${prev ? `（${prev.name} ${pct(avg(Object.values(prev.students).map((s) => s.total)), prev.full)}%）` : ""}`}
        />
        <Stat
          label="及格率"
          value={`${pct(ts.filter((t) => t >= pass).length, n)}%`}
          sub={`≥${pass} 分`}
        />
        <Stat
          label="优秀率"
          value={`${pct(ts.filter((t) => t >= good).length, n)}%`}
          sub={`≥${good} 分`}
        />
        <Stat
          label="最高 / 最低"
          value={`${Math.max(...ts)} / ${Math.min(...ts)}`}
        />
      </div>
      <div className="band-chart" aria-label="分数段分布">
        {bands.map((b) => (
          <div key={b.label} className="band-row">
            <span>{b.label}</span>
            <i style={{ width: `${(b.n / maxBand) * 100}%` }} />
            <b>{b.n}</b>
          </div>
        ))}
      </div>
      {list.length > 1 && (
        <div className="trend">
          <p className="muted">历次均分得分率</p>
          <div className="trend-bars">
            {list.map((e) => {
              const r = pct(
                avg(Object.values(e.students).map((s) => s.total)),
                e.full,
              );
              return (
                <div
                  key={e.id}
                  className={e.id === exam.id ? "is-on" : ""}
                  title={`${e.name}：${r}%`}
                >
                  <i style={{ height: `${r}%` }} />
                  <b>{r}%</b>
                  <small>{e.name}</small>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

const Stat = ({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) => (
  <div className="stat">
    <small>{label}</small>
    <b>{value}</b>
    {sub && <small>{sub}</small>}
  </div>
);

/** 全班每个知识点的得分率 */
function kpRates(exam: ClassExam) {
  const agg: Record<string, [number, number]> = {};
  for (const s of Object.values(exam.students))
    for (const [k, v] of Object.entries(s.kp)) {
      if (SKIP_KP.has(k)) continue;
      const a = (agg[k] ??= [0, 0]);
      a[0] += v[0];
      a[1] += v[1];
    }
  return Object.fromEntries(
    Object.entries(agg).map(([k, v]) => [k, v[1] ? v[0] / v[1] : 0]),
  );
}

function Knowledge({
  exam,
  prev,
}: {
  exam: ClassExam;
  prev: ClassExam | null;
}) {
  const rates = kpRates(exam);
  const before = prev ? kpRates(prev) : {};
  const rows = Object.entries(rates).sort((a, b) => a[1] - b[1]);
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, 10);
  return (
    <section className="panel">
      <p className="eyebrow">
        知识点 · 全班得分率从低到高{prev && `（和「${prev.name}」比）`}
      </p>
      <div className="kp-chart">
        {shown.map(([k, r]) => {
          const b = before[k];
          const d = b === undefined ? null : Math.round((r - b) * 100);
          return (
            <div
              key={k}
              className={`kp-row ${r < WEAK ? "is-weak" : r >= 0.8 ? "is-good" : ""}`}
            >
              <span>{k}</span>
              <i>
                <em style={{ width: `${Math.round(r * 100)}%` }} />
              </i>
              <b>{Math.round(r * 100)}%</b>
              <small
                className={
                  d === null ? "" : d >= 10 ? "up" : d <= -10 ? "down" : ""
                }
              >
                {d === null ? "" : d > 0 ? `↑${d}` : d < 0 ? `↓${-d}` : "持平"}
              </small>
            </div>
          );
        })}
      </div>
      {rows.length > 10 && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setAll(!all)}
        >
          {all ? "只看最弱的 10 个" : `看全部 ${rows.length} 个知识点`}
        </button>
      )}
    </section>
  );
}

function Groups({
  teacher,
  cls,
  exam,
}: {
  teacher: TeacherAccount;
  cls: string;
  exam: ClassExam;
}) {
  const [groups, setGroups] = useState<[string, string[]][] | null>(null);
  useEffect(() => {
    tcall<{ groups: [string, string[]][] }>(teacher, "groupsGet", { cls }).then(
      (r) => setGroups(r.groups),
      () => setGroups([]),
    );
  }, [teacher, cls]);
  if (!groups?.length) return null;
  const classAvg = avg(Object.values(exam.students).map((s) => s.total));
  const rows = groups
    .map(([g, mem]) => {
      const ms = mem.filter((m) => exam.students[m]);
      const agg: Record<string, [number, number]> = {};
      for (const m of ms)
        for (const [k, v] of Object.entries(exam.students[m].kp)) {
          if (SKIP_KP.has(k)) continue;
          const a = (agg[k] ??= [0, 0]);
          a[0] += v[0];
          a[1] += v[1];
        }
      const weak = Object.entries(agg)
        .filter(([, v]) => v[1])
        .sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])
        .slice(0, 3)
        .map(([k, v]) => `${k} ${pct(v[0], v[1])}%`);
      return { g, ms, a: avg(ms.map((m) => exam.students[m].total)), weak };
    })
    .filter((x) => x.ms.length)
    .sort((a, b) => b.a - a.a);
  const max = Math.max(...rows.map((r) => r.a), 1);
  return (
    <section className="panel">
      <p className="eyebrow">
        小组 · 平均分排名（全班均分 {classAvg.toFixed(1)}）
      </p>
      <div className="group-list">
        {rows.map((r, i) => (
          <div key={r.g} className="group-row">
            <b className="group-rank">{i + 1}</b>
            <span className="group-name">
              {r.g}
              <small>{r.ms.join("、")}</small>
            </span>
            <span className="group-bar">
              <i
                style={{ width: `${(r.a / max) * 100}%` }}
                className={r.a >= classAvg ? "is-up" : ""}
              />
              <b>{r.a.toFixed(1)}</b>
            </span>
            <small className="group-weak">最弱：{r.weak.join("；")}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

function Students({
  exam,
  history,
  prevExam,
}: {
  exam: ClassExam;
  history: ArchExam[];
  prevExam: ClassExam | null;
}) {
  const [focus, setFocus] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const pass = exam.full * 0.6;
  const names = Object.keys(exam.students).sort(
    (a, b) => exam.students[b].total - exam.students[a].total,
  );
  const rows = names.map((n, i) => {
    const s = exam.students[n];
    const st = status(history, n);
    const bad = Object.entries(st)
      .filter(([, v]) => BAD.includes(v.label))
      .map(([k]) => k);
    const up = Object.entries(st)
      .filter(([, v]) => UP.includes(v.label))
      .map(([k]) => k);
    const weak = Object.entries(s.kp)
      .filter(([k, v]) => !SKIP_KP.has(k) && v[1] && v[0] / v[1] < WEAK)
      .sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])
      .map(([k]) => k);
    const before = prevExam?.students[n]?.total;
    return { n, rank: i + 1, s, bad, up, weak, before, low: s.total < pass };
  });
  // 重点关注：有一错再错 / 反复出错的，加上全班最后 10 名（不及格的人太多时，名单才不会长得没法看）
  const bottom = new Set(rows.slice(-10).map((r) => r.n));
  const flagged = rows.filter((r) => r.bad.length || bottom.has(r.n));
  const shown = focus ? flagged : rows;
  const first = history.length <= 1;
  return (
    <section className="panel">
      <p className="eyebrow">
        学生 ·{" "}
        {focus ? `需要重点关注 ${flagged.length} 人` : `全部 ${rows.length} 人`}
      </p>
      <p className="muted">
        {first
          ? "这是本班第一次入档的考试，作为基线，重点关注先列全班最后 10 名；从下一次起会标出「一错再错」和「有提升」。"
          : "重点关注：有知识点一错再错 / 反复出错的学生，加上全班最后 10 名。"}
      </p>
      <div className="gate-tabs sheet-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={focus}
          className={focus ? "is-on" : ""}
          onClick={() => setFocus(true)}
        >
          重点关注
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!focus}
          className={!focus ? "is-on" : ""}
          onClick={() => setFocus(false)}
        >
          全部学生
        </button>
      </div>
      {shown.length === 0 && <p className="muted">没有需要特别关注的学生。</p>}
      <div className="stu-list">
        {shown.map((r) => (
          <div key={r.n} className={`stu-row ${open === r.n ? "is-open" : ""}`}>
            <button
              type="button"
              className="stu-head"
              onClick={() => setOpen(open === r.n ? null : r.n)}
            >
              <small>{r.rank}</small>
              <b>{r.n}</b>
              <span className={r.low ? "bad" : ""}>
                {r.s.total}
                {r.before !== undefined && (
                  <small className={r.s.total > r.before ? "up" : r.s.total < r.before ? "down" : ""}>
                    {r.s.total > r.before
                      ? ` ↑${r.s.total - r.before}`
                      : r.s.total < r.before
                        ? ` ↓${r.before - r.s.total}`
                        : " 持平"}
                  </small>
                )}
              </span>
              <span className="stu-tags">
                {r.bad.length > 0 && (
                  <em className="tag-bad">一错再错 {r.bad.length}</em>
                )}
                {r.up.length > 0 && (
                  <em className="tag-up">有提升 {r.up.length}</em>
                )}
                {r.weak.length > 0 && <em>薄弱 {r.weak.length}</em>}
              </span>
            </button>
            {open === r.n && (
              <StudentCard
                name={r.n}
                history={history}
                weak={r.weak}
                tags={r.s.tags}
              />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function StudentCard({
  name,
  history,
  weak,
  tags,
}: {
  name: string;
  history: ArchExam[];
  weak: string[];
  tags?: string[];
}) {
  const st = status(history, name);
  const mine = history.filter((e) => e.students[name]);
  const group = (labels: Label[]) =>
    Object.entries(st)
      .filter(([, v]) => labels.includes(v.label))
      .map(([k, v]) => `${k}${v.weakN > 1 ? `（错 ${v.weakN} 次）` : ""}`);
  const bad = group(BAD);
  const back = group(["退步"]);
  const up = group(UP);
  return (
    <div className="stu-card">
      <p>
        <b>历次总分：</b>
        {mine.map((e) => `${e.name} ${e.students[name].total}`).join(" → ")}
      </p>
      <p>
        <b>本次薄弱：</b>
        {weak.join("、") || "无"}
      </p>
      {bad.length > 0 && (
        <p className="bad">
          <b>⚠ 一错再错 / 反复出错：</b>
          {bad.join("、")}
        </p>
      )}
      {back.length > 0 && (
        <p className="bad">
          <b>退步：</b>
          {back.join("、")}
        </p>
      )}
      {up.length > 0 && (
        <p className="up">
          <b>✔ 有提升：</b>
          {up.join("、")}
        </p>
      )}
      {tags && tags.length > 0 && (
        <p>
          <b>作文 / 对话里的语法错误：</b>
          {tags.join("、")}
        </p>
      )}
    </div>
  );
}
