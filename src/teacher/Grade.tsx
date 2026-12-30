import { AI_GRADING, LOCAL_GRADING } from "./mode";
import {
  ArrowLeft,
  ClipboardCheck,
  FileUp,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useDrop } from "../ui/useDrop";
import { useEffect, useMemo, useRef, useState } from "react";
import { clsLabel, type TeacherAccount } from "../lib/teacher";
import { toast } from "../ui/Toast";
import {
  newId,
  runJob,
  tcall,
  waitJob,
  type AnswerKey,
  type Job,
  type Exam,
  type ExamBrief,
  type ExamStatus,
  type KeyRow,
  type QType,
} from "./api";
import { readDoc, type DocContent } from "./readDocs";
import { SheetStep } from "./Sheets";
import { ReviewStep } from "./Review";
import { DatePick } from "./DatePick";
import { SplitHint } from "./SplitHint";

/* 老师端前两个菜单共用这里，按 mode 分开：
   「新建考试」（mode = setup，#/t/exam）：新建考试、上传试卷和标准答案、核对题目表；
   「AI阅卷」（mode = grade，#/t/grade）：题目表确认过的考试，上传答卷、批改、复核、入档导出。
   地址：#/t/exam、#/t/grade 是列表，后面跟 /<考试号> 是某次考试。 */

export type GradeMode = "setup" | "grade";
const BASE: Record<GradeMode, string> = {
  setup: "#/t/exam",
  grade: "#/t/grade",
};

const STATUS: Record<ExamStatus, string> = {
  draft: "待整理题目表",
  "key-ready": "题目表已确认",
  grading: "批改中",
  review: "待复核",
  done: "已入档",
};
const TYPE_LABEL: Record<QType, string> = {
  choice: "选择",
  fill: "填空",
  dialog: "对话",
  essay: "作文",
};
/** 等了多久：不到 1 分钟写「45 秒」，超过写「1 分 31 秒」 */
const waited = (sec: number) =>
  sec < 60
    ? `${sec} 秒`
    : `${Math.floor(sec / 60)} 分${sec % 60 ? ` ${sec % 60} 秒` : "钟"}`;
const today = () =>
  new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
/** 只认 #/t/exam/<号> 和 #/t/grade/<号>；学生页留下的地址（如 #/）不能当成考试号 */
const examIdFromHash = () =>
  location.hash.match(/^#\/t\/(?:grade|exam)\/([^/?]+)/)?.[1] ?? null;

export function GradePage({
  teacher,
  mode,
}: {
  teacher: TeacherAccount;
  mode: GradeMode;
}) {
  const [examId, setExamId] = useState<string | null>(examIdFromHash);
  useEffect(() => {
    const on = () => setExamId(examIdFromHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return examId ? (
    <ExamDetail key={mode} teacher={teacher} id={examId} mode={mode} />
  ) : (
    <ExamList key={mode} teacher={teacher} mode={mode} />
  );
}

function ExamList({
  teacher,
  mode,
}: {
  teacher: TeacherAccount;
  mode: GradeMode;
}) {
  const [exams, setExams] = useState<ExamBrief[] | null>(null);
  /** 这位老师一共有几次考试（一次都没有时，新建考试下面放流程说明） */
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    tcall<{ exams: ExamBrief[] }>(teacher, "examList").then(
      (r) => {
        const mine = r.exams.filter(
          (e) => e.classes?.some((c) => teacher.mine.includes(c)) ?? true,
        );
        setTotal(mine.length);
        setExams(
          mine.filter((e) =>
            // 新建考试只列题目表还没整理完的；阅卷只列题目表确认过、还没全部入档的。
            // 入档完的在首页和学情里看（老师要求）
            mode === "setup"
              ? e.status === "draft"
              : e.status !== "draft" && e.status !== "done",
          ),
        );
      },
      (e: Error) => setError(e.message),
    );
  }, [teacher]);
  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{mode === "setup" ? "新建考试" : AI_GRADING ? "AI阅卷" : "阅卷"}</p>
        <h1 className="display">
          {mode === "setup" ? "试卷和答案" : "批改学生答卷"}
        </h1>
      </header>
      {mode === "grade" ? (
        <p className="muted">
          这里是题目表已经确认过的考试。点一次考试，上传学生答卷、批改、复核、入档。
        </p>
      ) : (
        // 点「新建考试」直接就是新建的表单（老师要求）
        <NewExam teacher={teacher} onCancel={() => (location.hash = "#/t/home")} />
      )}
      {error && <p className="gate-error">{error}</p>}
      {!exams && !error && <ExamSkeleton />}
      {exams?.length === 0 && mode === "grade" && (
        <section className="panel">
          <h2 className="teacher-card-title">现在没有要批改的考试</h2>
          <p className="muted">
            请先在「新建考试」里建立考试并确认题目表。已完成的考试可在首页和「学情」查看。
          </p>
          <a className="btn btn-primary btn-sm" href="#/t/exam">
            <Plus size={16} /> 去新建考试
          </a>
        </section>
      )}
      {exams?.length === 0 && mode === "setup" && total === 0 && (
        <section className="panel">
          <h2 className="teacher-card-title">还没有考试</h2>
          <ol className="muted flow-steps">
            <li>
              「新建考试」：{AI_GRADING ? "上传试卷和标准答案，核对 AI 整理的题目表" : "粘贴并确认题目表"}
            </li>
            <li>
              「阅卷」：上传答卷 PDF，划分客观题和主观题。{AI_GRADING ? "AI 批改后复核并导出 Excel。" : "识别选择题涂卡，人工复核其余题目后可导出 Excel。"}
            </li>
            <li>「学情」：看全班、小组、每个学生的薄弱知识点</li>
          </ol>
          <SplitHint />
        </section>
      )}
      {exams && exams.length > 0 && (
        <>
          {mode === "setup" && (
            <p className="eyebrow home-recent">题目表还没整理完的考试</p>
          )}
          <div className="exam-list">
            {exams.map((e) => (
              <ExamItem key={e.id} exam={e} href={`${BASE[mode]}/${e.id}`} />
            ))}
          </div>
        </>
      )}
    </>
  );
}

/** 考试卡片：状态、名字、日期班级，下面一条五步进度（和小程序首页一样） */
export function ExamItem({ exam: e, href }: { exam: ExamBrief; href: string }) {
  return (
    <a className="panel exam-item" href={href}>
      <span className={`exam-status is-${e.status}`}>
        {e.imported ? "导入的历史成绩" : (STATUS[e.status] ?? e.status)}
      </span>
      <b>{e.name}</b>
      <span className="muted">
        {e.date} · {e.classes.map(clsLabel).join("、")}
        {e.full ? ` · 满分 ${e.full}` : ""}
      </span>
      {!e.imported && <ExamSteps status={e.status} />}
    </a>
  );
}

const STEP_NAMES = ["题目表", "上传", "批改", "复核", "入档"];
/** 各状态正在做第几步（入档完 = 5，全部打勾） */
const STAGE: Record<ExamStatus, number> = {
  draft: 0,
  "key-ready": 1,
  grading: 2,
  review: 3,
  done: 5,
};
function ExamSteps({ status }: { status: ExamStatus }) {
  const at = STAGE[status] ?? 0;
  return (
    <ol className="exam-dots" aria-label={`进度：${STATUS[status] ?? status}`}>
      {STEP_NAMES.map((name, i) => (
        <li key={name} className={i < at ? "is-done" : i === at ? "is-now" : ""}>
          <i>{i < at ? "✓" : i + 1}</i>
          <span>{name}</span>
        </li>
      ))}
    </ol>
  );
}

/** 载入时先画几张灰色的卡片轮廓，不让页面一片空白 */
export function ExamSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="exam-list" aria-busy="true" aria-label="正在载入">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="panel exam-item skel-card">
          <span className="skel" style={{ width: 84, height: 24 }} />
          <span className="skel" style={{ width: "55%", height: 28 }} />
          <span className="skel" style={{ width: "40%", height: 18 }} />
          <span className="skel" style={{ width: "100%", height: 40 }} />
        </div>
      ))}
    </div>
  );
}

function NewExam({
  teacher,
  onCancel,
}: {
  teacher: TeacherAccount;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [date, setDate] = useState(today);
  const [classes, setClasses] = useState<string[]>(teacher.mine);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !classes.length || busy) return;
    setBusy(true);
    setError("");
    const exam: Exam = {
      id: newId(),
      name: name.trim(),
      date,
      classes,
      status: "draft",
    };
    try {
      await tcall(teacher, "examSave", { exam });
      location.hash = `#/t/exam/${exam.id}`;
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  return (
    <form className="panel exam-form" onSubmit={create}>
      <label className="gate-field">
        <span>考试名称</span>
        <input
          maxLength={30}
          placeholder="如 Unit 2 单元测试"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <div className="gate-field">
        <span>考试日期</span>
        <DatePick value={date} onChange={setDate} />
      </div>
      <fieldset className="gate-field">
        <span>哪几个班考</span>
        <div className="choice-grid">
          {teacher.mine.map((c) => {
            const on = classes.includes(c);
            return (
              <button
                type="button"
                key={c}
                className={`choice ${on ? "is-on" : ""}`}
                aria-pressed={on}
                onClick={() =>
                  setClasses(
                    on ? classes.filter((x) => x !== c) : [...classes, c],
                  )
                }
              >
                <b>{clsLabel(c)}</b>
              </button>
            );
          })}
        </div>
      </fieldset>
      {error && <p className="gate-error">{error}</p>}
      <div className="row-btns">
        <button
          type="submit"
          className="btn btn-primary"
          disabled={!name.trim() || !classes.length || busy}
        >
          {busy ? "正在创建…" : "创建"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          取消
        </button>
      </div>
    </form>
  );
}

function ExamDetail({
  teacher,
  id,
  mode,
}: {
  teacher: TeacherAccount;
  id: string;
  mode: GradeMode;
}) {
  const [exam, setExam] = useState<Exam | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    tcall<{ exam: Exam }>(teacher, "examGet", { id }).then(
      (r) => setExam(r.exam),
      (e: Error) => setError(e.message),
    );
  }, [teacher, id]);

  /** 删掉了：AI 还在整理题目表也不再存（不然会把删掉的考试又存回来） */
  const deleted = useRef(false);
  const save = async (next: Exam) => {
    if (deleted.current) throw new Error("这次考试已经删除");
    await tcall(teacher, "examSave", { exam: next });
    setExam(next);
  };
  /** 删除要点两次：第一次只是问一下（不用浏览器弹窗，有的浏览器会把弹窗屏蔽掉） */
  const [askDelete, setAskDelete] = useState(false);
  const remove = async () => {
    if (!exam) return;
    try {
      deleted.current = true;
      await tcall(teacher, "examDelete", { id: exam.id });
      toast(
        exam.keyJob && !exam.key ? "已删除，AI 整理的题目表也不要了" : "已删除",
        "ok",
      );
      location.hash = BASE[mode];
    } catch (e) {
      deleted.current = false;
      toast(`删除失败：${(e as Error).message}`, "warn");
    }
  };

  return (
    <>
      <a className="btn btn-ghost btn-sm back-link" href={BASE[mode]}>
        <ArrowLeft size={16} /> 全部考试
      </a>
      {error && <p className="gate-error">{error}</p>}
      {!exam && !error && <ExamSkeleton count={2} />}
      {exam && (
        <>
          <header className="page-head">
            <p className="eyebrow">
              {exam.date} · {exam.classes.map(clsLabel).join("、")} ·{" "}
              {STATUS[exam.status]}
            </p>
            <h1 className="display">{exam.name}</h1>
          </header>
          {mode === "setup" && !exam.imported && (
            <KeyStep teacher={teacher} exam={exam} save={save} />
          )}
          {mode === "setup" && exam.status !== "draft" && !exam.imported && (
            <section className="panel">
              <p className="muted">
                题目表已经确认。下一步到「阅卷」里上传学生答卷。
              </p>
              <a
                className="btn btn-primary btn-sm"
                href={`#/t/grade/${exam.id}`}
              >
                <ClipboardCheck size={16} /> 去阅卷
              </a>
            </section>
          )}
          {mode === "grade" && exam.status === "draft" && (
            <section className="panel">
              <p className="muted">
                这次考试的题目表还没确认，先到「新建考试」里核对好。
              </p>
              <a
                className="btn btn-primary btn-sm"
                href={`#/t/exam/${exam.id}`}
              >
                去核对题目表
              </a>
            </section>
          )}
          {mode === "grade" && exam.status !== "draft" && (
            <div className="grade-flow">
              <ol className="exam-steps">
                {/* 返回上一步：AI 阅卷的上一步是「新建考试」里的题目表 */}
                <li className="step-back">
                  <a href={`#/t/exam/${exam.id}`} title="回到上一步：题目表">
                    <ArrowLeft size={20} /> 题目表
                  </a>
                </li>
                <li
                  className={
                    exam.status === "key-ready"
                      ? "is-on"
                      : exam.sheets
                        ? "is-done"
                        : ""
                  }
                >
                  ① 上传答卷
                </li>
                <li
                  className={
                    exam.status === "grading"
                      ? "is-on"
                      : ["review", "done"].includes(exam.status)
                        ? "is-done"
                        : ""
                  }
                >
                  ② 批改
                </li>
                <li
                  className={
                    exam.status === "review"
                      ? "is-on"
                      : exam.status === "done"
                        ? "is-done"
                        : ""
                  }
                >
                  ③ 复核
                </li>
                <li className={exam.status === "done" ? "is-done" : ""}>
                  ④ 入档
                </li>
              </ol>
              {exam.imported && (
                <section className="panel">
                  <p className="muted">
                    这次考试是从以前的知识点档案导入的，只有每人的知识点得分和总分，用来和之后的考试对比。
                  </p>
                </section>
              )}
              {exam.source === "excel" && (
                <section className="panel">
                  <p className="muted">
                    这次考试是从电脑上批改的成绩表导入的（{exam.files?.paper}
                    ），有题目表和每人每题得分，没有答卷原图。可以直接导出
                    Excel，也会作为之后考试的对比基线。
                  </p>
                </section>
              )}
              {!exam.source && !exam.imported && (
                <SheetStep teacher={teacher} exam={exam} save={save} />
              )}
              {(exam.status === "review" || exam.status === "done") && (
                <ReviewStep teacher={teacher} exam={exam} save={save} />
              )}
            </div>
          )}
          {/* 删除考试只放在「新建考试」里；到了 AI 阅卷阶段不显示（老师要求） */}
          {mode === "grade" ? null : askDelete ? (
            <div className="panel delete-confirm">
              <p>
                确定删除「{exam.name}」？
                {exam.imported
                  ? "这是导入的历史成绩，删了以后新考试就没法和它对比，也不能再导入。"
                  : "题目表和批改结果都会删掉，不能恢复。"}
              </p>
              <div className="row-btns">
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => void remove()}
                >
                  <Trash2 size={16} /> 确定删除
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setAskDelete(false)}
                >
                  不删了
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-ghost btn-sm danger-link"
              onClick={() => setAskDelete(true)}
            >
              <Trash2 size={16} /> 删除这次考试
            </button>
          )}
        </>
      )}
    </>
  );
}

/** 第 1 步：上传试卷和答案 → AI 整理题目表 → 老师核对 */
function KeyStep({
  teacher,
  exam,
  save,
}: {
  teacher: TeacherAccount;
  exam: Exam;
  save: (e: Exam) => Promise<void>;
}) {
  const [manual, setManual] = useState("");
  const [paper, setPaper] = useState<File | null>(null);
  const [answer, setAnswer] = useState<File | null>(null);
  const [busy, setBusy] = useState("");
  /** 整理题目表已经等了几秒（画进度条用） */
  const [sec, setSec] = useState(0);
  /** 离开这个页面（比如删了考试）就不再等 AI 的结果 */
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  const [error, setError] = useState("");
  const [key, setKey] = useState<AnswerKey | null>(exam.key ?? null);
  const [dirty, setDirty] = useState(false);
  /** 确认过的题目表默认收起，只显示一行概要，省得把下面的批改挤到很下面 */
  const [open, setOpen] = useState(exam.status === "draft");

  /** 选好试卷就自动整理（老师要求不用再点按钮）；答案单独一个文件的，先选答案再选试卷 */
  const build = async (p = paper, a = answer) => {
    if (!p || busy) return;
    const paper = p;
    const answer = a;
    setError("");
    setSec(0);
    try {
      setBusy("正在读文件…");
      const docs: DocContent[] = [await readDoc(paper)];
      if (answer) docs.push(await readDoc(answer));
      const images = docs.flatMap((d) => d.images);
      setBusy("AI 正在整理题目表，大约 1–5 分钟…");
      const files = { paper: paper.name, answer: answer?.name };
      const job = await runJob<AnswerKey>(
        teacher,
        "buildKey",
        { paper: docs[0].text, answer: docs[1]?.text ?? "", images },
        tick,
        900,
        // 先把任务号存进考试：老师离开页面再回来，接着等这个结果
        (id, started) => save({ ...exam, files, keyJob: { id, started } }),
      );
      await applyKey(job, files);
    } catch (e) {
      if (LOCAL_GRADING && mounted.current) {
        await save({ ...exam, keyJob: undefined }).catch(() => {});
      }
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  const tick = (sec: number) => {
    // 已经离开（删了考试）：抛出去，停止等待
    if (!mounted.current) throw new Error("已离开");
    return tickShow(sec);
  };
  const tickShow = (sec: number) => (
    setSec(sec),
    setBusy(
      `AI 正在整理题目表，已等 ${waited(sec)}（一般 1–5 分钟）。可以先去别的页面，整理好会自动存好…`,
    )
  );
  /** 整理结果存进考试（清掉「正在整理」的记号） */
  const applyKey = async (
    job: Job<AnswerKey>,
    files: Exam["files"] = exam.files,
  ) => {
    if (job.state !== "done" || !job.result) {
      await save({ ...exam, files, keyJob: undefined });
      throw new Error(`整理失败：${job.error || "没有结果"}，可以再试一次`);
    }
    const k = normalize(job.result);
    setKey(k);
    setDirty(false);
    await save({ ...exam, key: k, status: "draft", files, keyJob: undefined });
    toast("题目表整理好了，请逐题核对", "ok");
  };
  // 离开页面时 AI 还在整理：回来接着等
  useEffect(() => {
    const kj = exam.keyJob;
    if (!kj || exam.key) return;
    let alive = true;
    setBusy("AI 正在整理题目表…");
    void waitJob<AnswerKey>(teacher, kj.id, kj.started, (sec) => {
      if (!alive) throw new Error("已离开");
      tickShow(sec);
    })
      .then((job) => (alive ? applyKey(job) : undefined))
      .catch((e) => alive && setError((e as Error).message))
      .finally(() => alive && setBusy(""));
    return () => {
      alive = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const confirmKey = async (k: AnswerKey) => {
    await save({
      ...exam,
      key: k,
      status: exam.status === "draft" ? "key-ready" : exam.status,
    });
    setDirty(false);
    toast("题目表已确认，下一步上传学生答卷", "ok");
    // 确认后直接跳到「AI阅卷」里这次考试，接着上传学生答卷
    location.hash = `#/t/grade/${exam.id}`;
  };

  return (
    <section className="panel key-step">
      <p className="eyebrow">① 题目表</p>
      {key && !busy && !open ? (
        <div className="key-summary">
          <span>
            共 <b>{key.questions.length}</b> 题 · 满分 <b>{key.full}</b>
          </span>
          <span className="ok">已确认</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setOpen(true)}
          >
            查看 / 修改
          </button>
        </div>
      ) : !key && !AI_GRADING ? (
        <>
          <p>从 Excel 粘贴题目表，每行一题。列顺序为题号、题型、分值、标准答案、知识点。题型填写选择、填空、对话或作文。</p>
          <textarea aria-label="粘贴题目表" rows={7} value={manual} onChange={(e) => setManual(e.target.value)} placeholder={"1\t选择\t1\tA\t听力"} />
          <button type="button" className="btn btn-primary" onClick={() => {
            const questions: KeyRow[] = [];
            for (const line of manual.trim().split(/\r?\n/)) {
              const [no, label, points, answer = "", kp = ""] = line.split("\t").map((part) => part.trim());
              const type = (Object.keys(TYPE_LABEL) as QType[]).find((t) => TYPE_LABEL[t] === label);
              const score = Number(points);
              if (!no || !type || !Number.isFinite(score) || score <= 0 || questions.some((q) => q.no === no)) {
                setError("请检查题号、题型和分值，题号不得重复。");
                return;
              }
              questions.push({ no, type, score, answer, kp });
            }
            setError("");
            setKey({ full: questions.reduce((sum, q) => sum + q.score, 0), questions });
            setDirty(true);
          }}>载入题目表</button>
        </>
      ) : !key || busy ? (
        <>
          <p className="muted">
            上传试卷和标准答案（Word .docx 或 PDF）。
            <b className="scan-note">答案就印在试卷里的，只传试卷也行。</b>
            文件只在你的浏览器里读取，不会存到服务器。
          </p>
          <p className="muted">
            选好试卷就会自动开始整理。答案单独是一个文件的，先选答案、再选试卷。
          </p>
          <p className="muted">
            <b className="scan-note">尽量上传文字版，速度会更快；</b>
            纸质扫描版也行，会稍微慢点。
          </p>
          <div className="file-row">
            <FilePick
              label="试卷"
              file={paper}
              onFile={(f) => {
                setPaper(f);
                if (f) void build(f, answer);
              }}
            />
            <FilePick
              label="标准答案（可选）"
              file={answer}
              onFile={setAnswer}
            />
          </div>
          {busy && (
            <div className="key-progress" role="status">
              <b>
                <Sparkles size={18} /> {busy}
              </b>
              {/* 整理没有真实进度：按一般 3 分钟估，最多走到 95%，整理好了直接进核对 */}
              <div className="progress-bar progress-bar-lg is-live">
                <i
                  className="is-running"
                  style={{
                    width: `${Math.max(4, Math.min(95, (sec / 180) * 100))}%`,
                  }}
                />
              </div>
            </div>
          )}
          {error && paper && !busy && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void build()}
            >
              <Sparkles size={18} /> 再整理一次
            </button>
          )}
        </>
      ) : (
        <KeyEditor
          initial={key}
          confirmed={exam.status !== "draft"}
          onChange={() => setDirty(true)}
          onSave={async (k) => {
            await save({ ...exam, key: k });
            setKey(k);
            setDirty(false);
            toast("已保存", "ok");
          }}
          onConfirm={confirmKey}
          onRebuild={() => setKey(null)}
          dirty={dirty}
        />
      )}
      {error && <p className="gate-error">{error}</p>}
    </section>
  );
}

function FilePick({
  label,
  file,
  onFile,
}: {
  label: string;
  file: File | null;
  onFile: (f: File | null) => void;
}) {
  const drop = useDrop(onFile, [".docx", ".pdf"]);
  return (
    <label className={`file-pick ${drop.over ? "is-over" : ""}`} {...drop.props}>
      <FileUp size={20} />
      <span>
        <b>{label}</b>
        <small>
          {drop.over
            ? "松开鼠标就放进来"
            : file
              ? file.name
              : "点这里选择，或把 .docx / .pdf 拖到这里"}
        </small>
        {drop.bad && <small className="drop-bad">{drop.bad}</small>}
      </span>
      <input
        type="file"
        accept=".docx,.pdf"
        onChange={(e) => onFile(e.target.files?.[0] ?? null)}
      />
    </label>
  );
}

/** 模型偶尔会写成字符串数字、漏字段，统一整理一下 */
function normalize(k: AnswerKey): AnswerKey {
  const questions = (k.questions || []).map((q) => ({
    no: String(q.no ?? "").trim(),
    section: q.section ? String(q.section) : "",
    type: (["choice", "fill", "dialog", "essay"].includes(q.type)
      ? q.type
      : "fill") as QType,
    score: Number(q.score) || 0,
    answer: String(q.answer ?? "").trim(),
    kp: String(q.kp ?? "").trim(),
    note: q.note ? String(q.note) : "",
  }));
  return {
    title: k.title,
    full: Number(k.full) || questions.reduce((s, q) => s + q.score, 0),
    questions,
    essay: k.essay,
  };
}

/** 还没有标准答案：空着，或者是 AI 看不清写的 "?"（开头是问号）。
    答案中间、末尾的问号是正常句子（如补全对话 "How old are you?"），不算 */
function noAnswer(a: string): boolean {
  const t = (a || "").trim();
  return !t || t.startsWith("?");
}

function KeyEditor({
  initial,
  confirmed,
  dirty,
  onChange,
  onSave,
  onConfirm,
  onRebuild,
}: {
  initial: AnswerKey;
  confirmed: boolean;
  dirty: boolean;
  onChange: () => void;
  onSave: (k: AnswerKey) => Promise<void>;
  onConfirm: (k: AnswerKey) => Promise<void>;
  onRebuild: () => void;
}) {
  const [k, setK] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [kpNames, setKpNames] = useState<string[]>([]);
  useEffect(() => {
    import("./kpNames").then((m) => setKpNames(m.KP_NAMES));
  }, []);

  const sum = k.questions.reduce((s, q) => s + (Number(q.score) || 0), 0);
  const problems = useMemo(() => {
    const p: string[] = [];
    if (sum !== k.full) p.push(`各题分值加起来是 ${sum}，满分写的是 ${k.full}`);
    const noAns = k.questions.filter(
      (q) => q.type !== "essay" && noAnswer(q.answer),
    );
    if (noAns.length)
      p.push(`${noAns.map((q) => q.no).join("、")} 题还没有标准答案`);
    const noKp = k.questions.filter((q) => !q.kp);
    if (noKp.length) p.push(`${noKp.map((q) => q.no).join("、")} 题没写知识点`);
    return p;
  }, [k, sum]);
  const newKps = [
    ...new Set(k.questions.map((q) => q.kp).filter((x) => x.startsWith("新:"))),
  ];

  const edit = (i: number, patch: Partial<KeyRow>) => {
    setK({
      ...k,
      questions: k.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)),
    });
    onChange();
  };
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast((e as Error).message, "warn");
    } finally {
      setBusy(false);
    }
  };

  let lastSection = "";
  return (
    <div className="key-editor">
      {/* 按钮放最上面，往下翻题目时一直停在页面顶上（老师要求） */}
      <div className="row-btns key-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || problems.length > 0}
          onClick={() => void act(() => onConfirm(k))}
          title={problems.length ? "先把下面标红的问题改好" : ""}
        >
          {confirmed && !dirty ? "已确认 ✓" : "确认题目表"}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={busy || !dirty}
          onClick={() => void act(() => onSave(k))}
        >
          {AI_GRADING ? "保存修改" : "应用修改"}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={busy}
          onClick={onRebuild}
        >
          {AI_GRADING ? "重新上传试卷" : "重新粘贴题目表"}
        </button>
      </div>
      <div className="key-summary">
        <span>
          共 <b>{k.questions.length}</b> 题
        </span>
        <label>
          满分{" "}
          <input
            type="number"
            value={k.full}
            onChange={(e) => (
              setK({ ...k, full: Number(e.target.value) || 0 }),
              onChange()
            )}
          />
        </label>
        <span className={sum === k.full ? "ok" : "bad"}>各题合计 {sum}</span>
        {confirmed && <span className="ok">已确认</span>}
      </div>
      {problems.length > 0 && (
        <ul className="key-problems">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {newKps.length > 0 && (
        <p className="key-note">
          AI 新起了 {newKps.length} 个知识点名称：
          {newKps.map((x) => x.slice(2)).join("、")}
          。如果统一名称表里有意思一样的，请改成表里的名称（下拉可选），否则以后没法跨考试对比；确实是新语法点，就把前面的「新:」删掉。
        </p>
      )}
      <datalist id="kp-names">
        {kpNames.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <div className="key-table-wrap">
        <table className="key-table">
          <thead>
            <tr>
              <th>题号</th>
              <th>题型</th>
              <th>分值</th>
              <th>标准答案</th>
              <th>知识点</th>
              <th>备注</th>
            </tr>
          </thead>
          <tbody>
            {k.questions.map((q, i) => {
              const head = q.section && q.section !== lastSection;
              lastSection = q.section || lastSection;
              return [
                head && (
                  <tr key={`s${i}`} className="key-section">
                    <td colSpan={6}>{q.section}</td>
                  </tr>
                ),
                <tr
                  key={i}
                  className={!q.answer && q.type !== "essay" ? "is-bad" : ""}
                >
                  <td>
                    <input
                      className="w-no"
                      value={q.no}
                      onChange={(e) => edit(i, { no: e.target.value })}
                    />
                  </td>
                  <td>
                    <select
                      value={q.type}
                      onChange={(e) =>
                        edit(i, { type: e.target.value as QType })
                      }
                    >
                      {(Object.keys(TYPE_LABEL) as QType[]).map((t) => (
                        <option key={t} value={t}>
                          {TYPE_LABEL[t]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input
                      className="w-score"
                      type="number"
                      step="0.5"
                      value={q.score}
                      onChange={(e) =>
                        edit(i, { score: Number(e.target.value) || 0 })
                      }
                    />
                  </td>
                  <td>
                    <input
                      className={`w-ans ${noAnswer(q.answer) ? "is-bad" : ""}`}
                      value={q.answer}
                      onChange={(e) => edit(i, { answer: e.target.value })}
                    />
                  </td>
                  <td>
                    <input
                      className={`w-kp ${q.kp.startsWith("新:") ? "is-new" : ""}`}
                      list="kp-names"
                      value={q.kp}
                      onChange={(e) => edit(i, { kp: e.target.value })}
                    />
                  </td>
                  <td>
                    <input
                      className="w-note"
                      value={q.note || ""}
                      onChange={(e) => edit(i, { note: e.target.value })}
                    />
                  </td>
                </tr>,
              ];
            })}
          </tbody>
        </table>
      </div>
      {k.essay && (
        <div className="key-essay">
          <p className="eyebrow">作文要求</p>
          <label className="gate-field">
            <span>题目</span>
            <input
              value={k.essay.topic || ""}
              onChange={(e) => (
                setK({ ...k, essay: { ...k.essay, topic: e.target.value } }),
                onChange()
              )}
            />
          </label>
          <label className="gate-field">
            <span>要点（一行一个）</span>
            <textarea
              rows={3}
              value={(k.essay.points || []).join("\n")}
              onChange={(e) => (
                setK({
                  ...k,
                  essay: { ...k.essay, points: e.target.value.split("\n") },
                }),
                onChange()
              )}
            />
          </label>
          <label className="gate-field">
            <span>词数要求</span>
            <input
              value={k.essay.words || ""}
              onChange={(e) => (
                setK({ ...k, essay: { ...k.essay, words: e.target.value } }),
                onChange()
              )}
            />
          </label>
        </div>
      )}
    </div>
  );
}
