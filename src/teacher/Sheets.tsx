import { AI_GRADING, LOCAL_GRADING } from "./mode";
import { CLOUD_ENV } from "../lib/cloud";
import { Play, RotateCcw } from "lucide-react";
import { FileDrop } from "../ui/FileDrop";
import { useEffect, useMemo, useRef, useState } from "react";
import { clsLabel, type TeacherAccount } from "../lib/teacher";
import { toast } from "../ui/Toast";
import { tcall, type Exam, type Job } from "./api";
import { loadSheet, saveSheet } from "./localFiles";
import {
  buildTemplate,
  grayOf,
  OMR_WIDTH,
  readPage,
  type Gray,
  type OmrTemplate,
  type TemplateResult,
} from "./omr";
import {
  openPdf,
  pageToCanvas,
  pageToJpeg,
  readWithProgress,
} from "./readDocs";
import { SplitHint } from "./SplitHint";

/* 第 2、3 步：上传学生答卷 PDF（一人一页）→ 在第一页上拖一条线分开客观题（上半页）和主观题（下半页） → 找涂卡格子、老师看一眼
   → 全班发出去批改 → 看进度。PDF 只存在这台电脑的浏览器里；发给云端的是裁好的上半页、下半页图片。
   涂卡由程序在浏览器里读（见 omr.ts），读出的选择题答案随上半页一起发上去，AI 只抄填空。 */

export interface SheetInfo {
  file: string;
  pages: number;
  /** 分界线位置：0 是页顶，1 是页底 */
  split: number;
  started: number;
  /** 涂卡格子模板；null 或没有就是选择题也交给 AI 读 */
  omr?: OmrTemplate | null;
}
export type Half = "top" | "bottom";
export const jobId = (examId: string, cls: string, page: number, half: Half) =>
  `${examId}-${cls}-p${page}-${half}`;
/** 上半页多带一点、下半页往上多带一点，压线的字两边都看得到 */
export const clipOf = (split: number, half: Half): [number, number] =>
  half === "top"
    ? [0, Math.min(1, split + 0.015)]
    : [Math.max(0, split - 0.025), 1];

interface TopResult {
  name?: string;
  answers?: Record<string, string>;
}
export type PageJobs = Record<
  string,
  Job<TopResult & Record<string, unknown>> | null
>;

/**
 * 模型读出来的姓名对到名单：先看有没有一模一样的；字迹潦草时模型会写 "?张艺牛|张艺生"，
 * 就挑名单里和它相同的字最多的那个（至少有两个字一样）。对不上返回 null。
 */
export function matchName(
  raw: string,
  roster: string[],
): { name: string; exact: boolean } | null {
  const tries = raw
    .replace(/^\?/, "")
    .split("|")
    .map((x) => x.replace(/\s/g, ""))
    .filter(Boolean);
  for (const t of tries)
    if (roster.includes(t)) return { name: t, exact: true };
  let best: { name: string; score: number } | null = null;
  for (const n of roster) {
    for (const t of tries) {
      let score =
        [...t].filter((ch, i) => n[i] === ch).length * 2 +
        [...t].filter((ch) => n.includes(ch)).length;
      if (n.length === t.length) score += 1;
      if (!best || score > best.score) best = { name: n, score };
    }
  }
  return best && best.score >= 5 ? { name: best.name, exact: false } : null;
}

/** 按和读到的字有多像排名单（复核「对人」时给老师当候选） */
export function rankNames(raw: string, roster: string[]): string[] {
  const tries = raw
    .replace(/^\?/, "")
    .split("|")
    .map((x) => x.replace(/\s/g, ""))
    .filter(Boolean);
  const score = (n: string) =>
    Math.max(
      0,
      ...tries.map(
        (t) =>
          [...t].filter((ch, i) => n[i] === ch).length * 2 +
          [...t].filter((ch) => n.includes(ch)).length +
          (n.length === t.length ? 1 : 0),
      ),
    );
  return [...roster].sort((a, b) => score(b) - score(a));
}

/** 定涂卡模板最多看这么多页 */
const OMR_PAGES = 40;

/** 在第一份答卷上画出认出的格子：绿 = 读出的答案，橙 = 拿不准，蓝 = 其他选项 */
function drawGrid(
  c: HTMLCanvasElement,
  tpl: OmrTemplate,
  ans: Record<string, string>,
) {
  const ctx = c.getContext("2d")!;
  ctx.lineWidth = 2;
  ctx.font = "bold 13px sans-serif";
  for (const q of tpl.questions) {
    const a = ans[q.no] ?? "";
    const unsure = a.startsWith("?");
    const pick = a.replace(/^\?/, "").split("|")[0];
    q.x.forEach((x, i) => {
      const on = pick === "ABCDE"[i];
      ctx.strokeStyle = on
        ? unsure
          ? "#d97706"
          : "#16a34a"
        : "rgba(37,99,235,0.55)";
      ctx.strokeRect(x - 10, q.y - 8, 20, 16);
    });
    // 题号写在印刷题号再往左一点，白底，好和印刷的对照
    ctx.fillStyle = "#fff";
    ctx.fillRect(q.x[0] - 66, q.y - 9, 26, 18);
    ctx.fillStyle = "#dc2626";
    ctx.fillText(q.no, q.x[0] - 64, q.y + 5);
  }
  return c.toDataURL("image/jpeg", 0.85);
}

/** 发请求时每张图间隔一点，别一下子把浏览器和云端都挤满 */
const STAGGER_MS = 350;
/** 云函数最多跑 900 秒：「批改中」超过 16 分钟没动静，就是函数中途断了，按失败算，可以重批 */
const STALE_MS = 16 * 60 * 1000;

export function SheetStep({
  teacher,
  exam,
  save,
}: {
  teacher: TeacherAccount;
  exam: Exam;
  save: (e: Exam) => Promise<void>;
}) {
  const [cls, setCls] = useState(
    exam.classes.find((c) => !exam.sheets?.[c]) ?? exam.classes[0],
  );
  /** 自动认出班级后，把选好的 PDF 带到那个班的上传界面 */
  const [carry, setCarry] = useState<File | null>(null);
  const sheet = exam.sheets?.[cls];
  /** 已经批完的班；每个班都传了答卷而且都批完了，这一块整个收起来（老师要求） */
  const [doneSet, setDoneSet] = useState<Set<string>>(new Set());
  const allClassesDone = exam.classes.every((c) => doneSet.has(c));
  return (
    <section className="panel sheet-step" hidden={allClassesDone}>
      <p className="eyebrow">① 上传答卷 · ② 批改</p>
      {exam.classes.length > 1 && (
        <div className="gate-tabs sheet-tabs" role="tablist">
          {exam.classes.map((c) => (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={c === cls}
              className={c === cls ? "is-on" : ""}
              onClick={() => {
                // 自己点班级：不再带着上一次认出来的 PDF
                setCarry(null);
                setCls(c);
              }}
            >
              {clsLabel(c)}
              {exam.sheets?.[c] ? " ✓" : ""}
            </button>
          ))}
        </div>
      )}
      {sheet ? (
        <Progress
          key={cls}
          teacher={teacher}
          exam={exam}
          cls={cls}
          sheet={sheet}
          save={save}
          onDone={(c) => setDoneSet((d) => new Set(d).add(c))}
        />
      ) : (
        <Upload
          key={cls}
          teacher={teacher}
          exam={exam}
          cls={cls}
          save={save}
          initial={carry}
          onClass={(c, f) => {
            setCarry(f);
            setCls(c);
          }}
        />
      )}
    </section>
  );
}

/** 认班级：一份一份读姓名栏（先并排读 3 份），名字只出现在某一个班的名单里就给那个班记一票；
 *  某个班领先别的班 2 票以上就算认出来了。最多读 12 份，还认不出就交给老师选。 */
async function detectClass(
  teacher: TeacherAccount,
  classes: string[],
  file: File,
  onMsg: (msg: string) => void,
): Promise<{ cls: string | null; names: string[] }> {
  onMsg("正在认是哪个班的答卷…");
  const lists = await Promise.all(
    classes.map((c) =>
      tcall<{ students: { name: string }[] }>(teacher, "classRoster", {
        cls: c,
      }).then(
        (r) => [c, r.students.map((x) => x.name).filter(Boolean)] as const,
        () => [c, [] as string[]] as const,
      ),
    ),
  );
  const owner = new Map<string, string[]>();
  for (const [c, names] of lists)
    for (const n of names) owner.set(n, [...(owner.get(n) ?? []), c]);
  const roster = [...owner.keys()];
  const doc = await openPdf(file);
  const total = Math.min(doc.numPages, 12);
  const votes: Record<string, number> = {};
  const names: string[] = [];
  const read = async (page: number) => {
    const image = await pageToJpeg(doc, page, 1200, [0, 0.35]);
    const r = await tcall<{ name: string }>(teacher, "readName", {
      image,
      roster,
    }).catch(() => ({ name: "" }));
    const name = r.name.replace(/^\?/, "").split("|")[0].trim();
    names.push(name);
    const cs = owner.get(name);
    if (cs?.length === 1) votes[cs[0]] = (votes[cs[0]] ?? 0) + 1;
  };
  const decide = (all: boolean) => {
    const ranked = Object.entries(votes).sort((a, b) => b[1] - a[1]);
    const [top, second] = [ranked[0]?.[1] ?? 0, ranked[1]?.[1] ?? 0];
    if (top >= 2 && top - second >= 2) return ranked[0][0];
    // 份数很少、读完了也只有一个班有票
    if (all && top >= 1 && second === 0) return ranked[0][0];
    return null;
  };
  const first = Math.min(3, total);
  await Promise.all(Array.from({ length: first }, (_, i) => read(i + 1)));
  let found = decide(first === total);
  for (let p = first + 1; !found && p <= total; p++) {
    onMsg(`前 ${p - 1} 份还认不准，再看第 ${p} 份…`);
    await read(p);
    found = decide(p === total);
  }
  return { cls: found, names };
}

function Upload({
  teacher,
  exam,
  cls,
  save,
  initial,
  onClass,
}: {
  teacher: TeacherAccount;
  exam: Exam;
  cls: string;
  save: (e: Exam) => Promise<void>;
  /** 自动认出班级后带过来的 PDF */
  initial: File | null;
  /** 认出是别的班：切到那个班，PDF 一起带过去 */
  onClass: (cls: string, f: File) => void;
}) {
  /** 自动判断班级：进行中的提示 / 结果 */
  const [detect, setDetect] = useState("");
  /** 读文件：读到百分之几；done = 读好了 */
  const [load, setLoad] = useState<{ pct: number } | "done" | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState(0);
  const [preview, setPreview] = useState("");
  const [split, setSplit] = useState(0.5);
  const [roster, setRoster] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  /** 找涂卡格子：进行中的提示，或找完的结果和画了格子的第一份答卷 */
  const [check, setCheck] = useState<
    { msg: string } | { result: TemplateResult; img: string } | null
  >(null);
  const choice = useMemo(
    () =>
      (exam.key?.questions ?? [])
        .filter((q) => q.type === "choice")
        .map((q) => ({ no: q.no, answer: q.answer })),
    [exam.key],
  );

  // 从别的班切过来时带着的 PDF：已经认过班了，直接用
  useEffect(() => {
    if (initial) void pick(initial, true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    tcall<{ students: unknown[] }>(teacher, "classRoster", { cls }).then(
      (r) => setRoster(r.students.length),
      () => setRoster(null),
    );
  }, [teacher, cls]);

  /** 选了 PDF：一次考试有几个班时，先认出是哪个班（一份一份读姓名，认出来为止），是别的班就自动切过去 */
  const pick = async (f: File | null, known = false) => {
    setFile(f);
    setPreview("");
    setError("");
    setCheck(null);
    setDetect("");
    setLoad(null);
    if (!f) return;
    // 先把文件读进来：大文件给进度条，读完提示「已读好」，免得以为卡住了
    setLoad({ pct: 0 });
    try {
      await readWithProgress(f, (p) => setLoad({ pct: Math.round(p * 90) }));
    } catch {
      setLoad(null);
      return setError("这个文件读不出来，换一个试试");
    }
    if (CLOUD_ENV && !known && exam.classes.length > 1) {
      const r = await detectClass(teacher, exam.classes, f, (msg) =>
        setDetect(msg),
      );
      if (r.cls) {
        const seen = r.names.filter(Boolean).slice(0, 5).join("、");
        if (exam.sheets?.[r.cls]) {
          setDetect(
            `这份看起来是${clsLabel(r.cls)}的答卷（认出：${seen}），但${clsLabel(r.cls)}已经上传过了。传错了的话请换一份。`,
          );
        } else if (r.cls !== cls) {
          toast(
            `认出是${clsLabel(r.cls)}的答卷（${seen}），已切到${clsLabel(r.cls)}`,
            "ok",
          );
          return onClass(r.cls, f);
        } else {
          setDetect(`认出是${clsLabel(r.cls)}的答卷（${seen}）`);
        }
      } else {
        setDetect(
          `认不出是哪个班（读到：${r.names.filter(Boolean).join("、") || "没读出名字"}）。请点上面的班级，确认是这个班再继续。`,
        );
      }
    }
    try {
      const doc = await openPdf(f);
      setPages(doc.numPages);
      setPreview(`data:image/jpeg;base64,${await pageToJpeg(doc, 1, 900)}`);
      setLoad("done");
    } catch {
      setLoad(null);
      setError("这个 PDF 打不开，换一个试试");
    }
  };

  /** 用前 40 份的上半页找涂卡格子，画在第一份上给老师看 */
  const findGrid = async () => {
    if (!file) return;
    if (!choice.length) return void start(null);
    try {
      const doc = await openPdf(file);
      const n = Math.min(pages, OMR_PAGES);
      const grays: Gray[] = [];
      let first: HTMLCanvasElement | null = null;
      for (let i = 1; i <= n; i++) {
        setCheck({ msg: `正在找涂卡格子（${i}/${n}）…` });
        const c = await pageToCanvas(doc, i, OMR_WIDTH, clipOf(split, "top"));
        first ??= c;
        grays.push(grayOf(c));
      }
      setCheck({ msg: "正在比对格子…" });
      await new Promise((r) => setTimeout(r, 30));
      const result = buildTemplate(grays, choice);
      const img = result.ok
        ? drawGrid(first!, result.template, readPage(grays[0], result.template))
        : "";
      // 选择题全部认出来了：不用老师看图确认，直接开始批改（老师要求）
      if (result.ok && result.template.questions.length === choice.length) {
        toast(
          `认出全部 ${choice.length} 道涂卡题，选择题由程序读，已开始批改`,
          "ok",
        );
        setCheck({ msg: `认出全部 ${choice.length} 道涂卡题，正在开始批改…` });
        return void start(result.template);
      }
      setCheck({ result, img });
    } catch {
      setCheck({
        result: { ok: false, reason: "找涂卡格子时出错了" },
        img: "",
      });
    }
  };

  const start = async (omr: OmrTemplate | null) => {
    if (!file || busy) return;
    setBusy(true);
    try {
      await saveSheet(exam.id, cls, file);
    } catch (error) {
      setBusy(false);
      setError(error instanceof Error ? error.message : "答卷保存失败");
      return;
    }
    const info: SheetInfo = {
      file: file.name,
      pages,
      split,
      started: Date.now(),
      omr,
    };
    await save({
      ...exam,
      // 一个班一个班改：别的班已经批完在复核（或已入档）时，不退回「批改中」，复核那块一直在
      status:
        exam.status === "done"
          ? "review"
          : exam.status === "review"
            ? "review"
            : "grading",
      sheets: { ...exam.sheets, [cls]: info },
    });
    // 保存后 SheetStep 会换成进度界面，由它接着发图
  };

  return (
    <div className="sheet-upload">
      <p className="muted">
        选择{clsLabel(cls)}的答卷扫描 PDF：
        <b className="scan-note">把全班学生的答卷扫描到一个 PDF 里就行</b>
        ，不用分开扫。
        {roster !== null && `名单里有 ${roster} 人。`}
      </p>
      <p className="scan-tip">推荐使用「扫描全能王」扫描答卷</p>
      {exam.classes.length > 1 && !file && (
        <p className="muted">
          这次考试有 {exam.classes.length} 个班，选好 PDF
          后会自动认出是哪个班的答卷。
        </p>
      )}
      {detect && <p className="detect-note">{detect}</p>}
      <FileDrop
        title={`${clsLabel(cls)}答卷 PDF`}
        hint={file ? `${file.name} · ${pages} 页` : "点这里选择，或把 .pdf 拖到这里"}
        exts={[".pdf"]}
        onFile={(f) => void pick(f)}
      />
      {file && load && load !== "done" && (
        <div className="file-load" role="status">
          <span>正在读取答卷…{file.size > 5e6 ? ` ${load.pct}%` : ""}</span>
          {file.size > 5e6 && (
            <div className="progress-bar">
              <i style={{ width: `${load.pct}%` }} />
            </div>
          )}
        </div>
      )}
      {file && load === "done" && (
        <p className="file-ok" role="status">
          ✓ 上传成功：{file.name}，共 {pages} 份答卷。下面拖一条分界线。
        </p>
      )}
      {roster !== null && pages > 0 && pages !== roster && (
        <p className="key-note">
          PDF 有 {pages} 页，名单有 {roster}{" "}
          人，对不上。可能有人缺考，或者有一页是空白/重复的；可以先批，复核时再处理。
        </p>
      )}
      {preview && (
        <>
          <SplitHint />
          {!check && (
            // 按钮放在答卷图上面，往下拖线时一直停在顶上（老师说放在下面太隐蔽）
            <div className="split-area">
              <button
                type="button"
                className="btn btn-xl next-step-btn"
                disabled={busy}
                onClick={() => void findGrid()}
              >
                <Play size={22} />{" "}
                {choice.length
                  ? "拖好线了，下一步：准备自动阅卷"
                  : `拖好线了，开始批改（${pages} 份）`}
              </button>
              <SplitPicker src={preview} split={split} onChange={setSplit} />
            </div>
          )}
          {check && "msg" in check && <p className="muted">{check.msg}</p>}
          {check && "result" in check && (
            <GridCheck
              result={check.result}
              img={check.img}
              total={choice.length}
              pages={pages}
              busy={busy}
              onStart={(omr) => void start(omr)}
              onBack={() => setCheck(null)}
            />
          )}
        </>
      )}
      {error && <p className="gate-error">{error}</p>}
    </div>
  );
}

/** 让老师看一眼认出的格子：对就用程序读选择题，不对就还交给 AI */
function GridCheck({
  result,
  img,
  total,
  pages,
  busy,
  onStart,
  onBack,
}: {
  result: TemplateResult;
  img: string;
  total: number;
  pages: number;
  busy: boolean;
  onStart: (omr: OmrTemplate | null) => void;
  onBack: () => void;
}) {
  if (!result.ok)
    return (
      <div className="omr-check">
        <p className="key-note">
          {result.reason}。
          {!CLOUD_ENV ? "可以调整分界线重试，或进入人工复核。" : result.reason.includes("同一套卷子")
            ? "如果确实是这场考试的答卷，可以开始批改，选择题交给 AI 读。"
            : "选择题还是交给 AI 读（和以前一样）。"}
        </p>
        <div className="omr-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => onStart(null)}
          >
            <Play size={18} /> 开始批改（{pages} 份）
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onBack}
          >
            重新拖分界线
          </button>
        </div>
      </div>
    );
  return (
    <div className="omr-check">
      <p className="muted">
        认出 <b>{result.template.questions.length}</b> / {total}{" "}
        道涂卡题。下图是第一份答卷：<b style={{ color: "#16a34a" }}>绿框</b>
        是读出的答案，<b style={{ color: "#2563eb" }}>蓝框</b>是其他选项，
        <b style={{ color: "#d97706" }}>橙框</b>
        是拿不准的（会交给你复核），红字是题号。 {CLOUD_ENV ? "没认出的选择题交给 AI 读。" : "没认出的选择题由老师复核。"}框都套在选项上、题号也对，就开始批改；框得不对，多半是分界线拖得不合适，重新拖一下。
      </p>
      <img className="omr-preview" src={img} alt="认出的涂卡格子" />
      <div className="omr-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={() => onStart(result.template)}
        >
          <Play size={18} /> 开始批改（{pages} 份）
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={busy}
          onClick={onBack}
        >
          框得不对？重新拖分界线
        </button>
      </div>
      <button
        type="button"
        className="link-btn omr-fallback"
        disabled={busy}
        onClick={() => onStart(null)}
      >
        {CLOUD_ENV ? "框线整个认错了？不用程序读，选择题全部交给 AI" : "跳过涂卡识别，人工复核"}
      </button>
    </div>
  );
}

function SplitPicker({
  src,
  split,
  onChange,
}: {
  src: string;
  split: number;
  onChange: (v: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const move = (clientY: number) => {
    const r = box.current!.getBoundingClientRect();
    onChange(Math.min(0.9, Math.max(0.1, (clientY - r.top) / r.height)));
  };
  return (
    <div
      ref={box}
      className="split-picker"
      onPointerDown={(e) => {
        drag.current = true;
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        move(e.clientY);
      }}
      onPointerMove={(e) => drag.current && move(e.clientY)}
      onPointerUp={() => (drag.current = false)}
    >
      <img src={src} alt="第一份答卷" draggable={false} />
      <div className="split-shade is-top" style={{ height: `${split * 100}%` }}>
        <span>客观题：涂卡、填空</span>
      </div>
      <div className="split-shade is-bottom" style={{ top: `${split * 100}%` }}>
        <span>主观题：补全对话、作文</span>
      </div>
      <div className="split-line" style={{ top: `${split * 100}%` }} />
    </div>
  );
}

/** 把还没发出去的页发出去，并每隔几秒刷新进度 */
function Progress({
  teacher,
  exam,
  cls,
  sheet,
  save,
  onDone,
}: {
  teacher: TeacherAccount;
  exam: Exam;
  cls: string;
  sheet: SheetInfo;
  save: (e: Exam) => Promise<void>;
  /** 这个班全部批完了 */
  onDone: (cls: string) => void;
}) {
  const ids = useMemo(() => {
    const out: string[] = [];
    for (let n = 1; n <= sheet.pages; n++)
      for (const h of ["top", "bottom"] as Half[])
        out.push(jobId(exam.id, cls, n, h));
    return out;
  }, [exam.id, cls, sheet.pages]);
  const [jobs, setJobs] = useState<PageJobs>({});
  const requestErrors = useRef<PageJobs>({});
  /** 正在把切好的图发到云端：第几个 / 一共几个、第几页 */
  const [sending, setSending] = useState<{
    i: number;
    total: number;
    page: number;
  } | null>(null);
  const [needFile, setNeedFile] = useState(false);
  const [names, setNames] = useState<string[]>([]);
  const sendingRef = useRef(false);
  /** 这次打开页面时看到过还没批完的：批完时才提示、跳到复核 */
  const sawRunning = useRef(false);
  /** 这次打开页面后已经发出去的半页（云端的状态要等下一次查询才知道） */
  const [uploaded, setUploaded] = useState<Set<string>>(new Set());
  const doneRef = useRef(false);

  const poll = async () => {
    const r = await tcall<{ jobs: PageJobs }>(teacher, "status", { ids }).catch(
      () => null,
    );
    if (!r) return null;
    const now = Date.now();
    for (const [id, j] of Object.entries(r.jobs))
      if (j?.state === "running" && j.updated && now - j.updated > STALE_MS)
        r.jobs[id] = { ...j, state: "failed", error: "云端中途断了" };
    const known = Object.fromEntries(Object.entries(r.jobs).map(([id, job]) => [id, job ?? requestErrors.current[id] ?? null]));
    setJobs(known);
    return r.jobs;
  };

  /** 把 todo 里的半页切图发出去（不等结果） */
  const send = async (todo: string[]) => {
    if (sendingRef.current || !todo.length) return;
    const file = await loadSheet(exam.id, cls);
    if (!file) return setNeedFile(true);
    sendingRef.current = true;
    try {
      // 名单随上半页一起发上去，AI 对着名单认潦草的姓名
      const roster = await tcall<{ students: { name: string }[] }>(
        teacher,
        "classRoster",
        { cls },
      ).then(
        (r) => r.students.map((x) => x.name).filter(Boolean),
        () => [] as string[],
      );
      const doc = await openPdf(file);
      let i = 0;
      for (const id of todo) {
        const m = id.match(/-p(\d+)-(top|bottom)$/)!;
        const page = Number(m[1]);
        const half = m[2] as Half;
        delete requestErrors.current[id];
        setSending({ i: ++i, total: todo.length, page });
        let omr: Record<string, string> | undefined;
        if (half === "top" && sheet.omr) {
          const c = await pageToCanvas(doc, page, OMR_WIDTH, clipOf(sheet.split, "top"));
          omr = readPage(grayOf(c), sheet.omr);
        }
        if (AI_GRADING) {
          const image = LOCAL_GRADING && half === "top" ? undefined : await pageToJpeg(doc, page, 1600, clipOf(sheet.split, half));
          void tcall(teacher, "gradePage", {
            id, exam: exam.id, half, image, omr, roster: !LOCAL_GRADING && half === "top" ? roster : undefined,
          }).catch((error) => {
            if (!LOCAL_GRADING) return;
            requestErrors.current[id] = { state: "failed", error: error.message };
            setJobs((current) => ({ ...current, [id]: requestErrors.current[id] }));
          });
        } else {
          await tcall(teacher, "gradePage", { id, half, omr });
        }
        setUploaded((u) => new Set(u).add(id));
        if (AI_GRADING) await new Promise((r) => setTimeout(r, STAGGER_MS));
      }
      await doc.destroy();
      if (!CLOUD_ENV) await poll();
    } catch (error) {
      toast(error instanceof Error ? error.message : "答卷读取失败", "warn");
    } finally {
      sendingRef.current = false;
      setSending(null);
    }
  };

  useEffect(() => {
    tcall<{ students: { name: string }[] }>(teacher, "classRoster", {
      cls,
    }).then(
      (r) => setNames(r.students.map((s) => s.name).filter(Boolean)),
      () => null,
    );
    let alive = true;
    void (async () => {
      const first = await poll();
      // 第一次进来：没有任务记录的就是还没发出去的
      if (first) void send(ids.filter((id) => !first[id]));
      while (alive) {
        await new Promise((r) => setTimeout(r, 5000));
        if (!alive) break;
        await poll();
      }
    })();
    return () => {
      alive = false;
    };
  }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = ids.map((id) => jobs[id]);
  const done = list.filter((j) => j?.state === "done").length;
  const failed = ids.filter((id) => jobs[id]?.state === "failed");
  const running = list.filter((j) => j?.state === "running").length;
  const cost = list.reduce((s, j) => s + (j?.cost || 0), 0);
  const elapsed = Math.round((Date.now() - sheet.started) / 60000);
  const allDone = done === ids.length;
  /** 已经发到云端的半页：云端有记录的，加上这次刚发出去、云端还没报上来的 */
  const sent = ids.filter((id) => jobs[id] || uploaded.has(id)).length;
  const pct = Math.round((done / ids.length) * 100);

  // 全部批完：考试进入「待复核」
  useEffect(() => {
    if (!allDone || doneRef.current) return;
    doneRef.current = true;
    // 批完直接跳到「③ 复核」：考试进入待复核，页面滚到复核那块（老师要求）
    const jump = () =>
      setTimeout(
        () =>
          document
            .querySelector(".review-step")
            ?.scrollIntoView({ behavior: "smooth", block: "start" }),
        400,
      );
    onDone(cls);
    // 一个班批完就能复核、入档，不用等别的班
    if (exam.status === "grading")
      void save({ ...exam, status: "review" }).then(jump);
    // 这次打开页面时就已经批完了（回来再看）：不再提示、不再跳
    else if (sawRunning.current) jump();
    if (sawRunning.current || exam.status === "grading")
      toast(`${clsLabel(cls)}全部批完，进入复核`, "ok");
  }, [allDone]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!allDone && list.some(Boolean)) sawRunning.current = true;

  // 批完了：这一块收起来，只留一行（老师要求）
  if (allDone)
    return (
      <p className="sheet-done">
        ✓ {clsLabel(cls)}已批完 {sheet.pages} 份 {AI_GRADING && `· 花费约 ¥${cost.toFixed(2)}`}
        ，往下到「③ 复核」核对
      </p>
    );

  return (
    <div className="sheet-progress">
      <div className="key-summary">
        <span>
          {sheet.file} · {sheet.pages} 份
        </span>
        <span className={allDone ? "ok" : ""}>
          已批完{" "}
          <b>
            {done / 2 === Math.floor(done / 2)
              ? done / 2
              : (done / 2).toFixed(1)}
          </b>{" "}
          / {sheet.pages} 份
        </span>
        {running > 0 && <span>批改中 {Math.ceil(running / 2)} 份</span>}
        {failed.length > 0 && (
          <span className="bad">失败 {failed.length} 个半页 {LOCAL_GRADING && jobs[failed[0]]?.error}</span>
        )}
        <span className="muted">
          开始于 {elapsed} 分钟前 {AI_GRADING && `· 花费约 ¥${cost.toFixed(2)}`}
          {sheet.omr ? " · 选择题由程序读涂卡" : ""}
        </span>
      </div>
      {sending && (
        <div className="send-alert" role="status">
          <b>{CLOUD_ENV ? "正在上传答卷，请不要关闭或刷新这个页面" : "正在读取答卷，请勿刷新页面"}</b>
          <span>
            正在发第 {sending.page} 页（{sending.i} / {sending.total}）
          </span>
          <div className="progress-bar">
            <i style={{ width: `${(sending.i / sending.total) * 100}%` }} />
          </div>
        </div>
      )}
      <div className="grade-progress">
        <div className="grade-progress-head">
          <b>
            {allDone
              ? "全部批完"
              : sending
                ? CLOUD_ENV ? "上传中，AI 已经在批先发出去的" : "正在读取答卷"
                : AI_GRADING ? "AI 批改中" : "正在准备复核"}
          </b>
          <span>
            {pct}%（已批完 {done} / {ids.length} 个半页）
          </span>
        </div>
        <div
          className={`progress-bar progress-bar-lg ${allDone ? "" : "is-live"}`}
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          {/* 三层叠着画：红 = 已发到云端，黄 = 正在批（含已批完），绿 = 批完 */}
          <i
            className="is-sent"
            style={{ width: `${(sent / ids.length) * 100}%` }}
          />
          <i
            className="is-running"
            style={{ width: `${((done + running) / ids.length) * 100}%` }}
          />
          <i
            className="is-done"
            style={{ width: `${(done / ids.length) * 100}%` }}
          />
        </div>
        {CLOUD_ENV && !allDone && (
          <small className="muted">
            <span className="bar-key is-sent" />
            已发送给 AI <span className="bar-key is-running" />
            正在批改 <span className="bar-key is-done" />
            改完。每份答卷大约几秒钟。
            <b className="keep-going">关掉页面也会接着批</b>
            ，回来能接着看。
          </small>
        )}
      </div>
      {needFile && (
        <FileDrop
          title="这台电脑上没有这份 PDF"
          hint={`还有没发出去的页，请重新选择（或拖进来）同一份 ${sheet.file}`}
          exts={[".pdf"]}
          onFile={async (f) => {
            await saveSheet(exam.id, cls, f);
            setNeedFile(false);
            void send(ids.filter((id) => !jobs[id]));
          }}
        />
      )}
      {failed.length > 0 && !sending && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => void send(failed)}
        >
          <RotateCcw size={16} /> 重批失败的 {failed.length} 个半页
        </button>
      )}
      <div className="page-tiles">
        {Array.from({ length: sheet.pages }, (_, i) => {
          const n = i + 1;
          const top = jobs[jobId(exam.id, cls, n, "top")];
          const bottom = jobs[jobId(exam.id, cls, n, "bottom")];
          const st = [top, bottom];
          const state = st.some((j) => j?.state === "failed")
            ? "failed"
            : st.every((j) => j?.state === "done")
              ? "done"
              : st.some((j) => j)
                ? "running"
                : "waiting";
          const raw =
            (top?.result as TopResult | undefined)?.name?.trim() || "";
          const m = raw && names.length ? matchName(raw, names) : null;
          const name = m ? m.name : raw.replace(/^\?/, "").split("|")[0];
          const known = !raw || names.length === 0 || !!m;
          return (
            <div
              key={n}
              className={`page-tile is-${state} ${known ? "" : "is-unknown"}`}
              title={
                !known
                  ? `名单里没有「${raw}」，复核时对一下`
                  : m && !m.exact
                    ? `字迹潦草，读成「${raw}」，按名单对成「${m.name}」`
                    : ""
              }
            >
              <small>{n}</small>
              <span>
                {m && !m.exact && "≈"}
                {name ||
                  (state === "waiting"
                    ? "等待"
                    : state === "failed"
                      ? "失败"
                      : "…")}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
