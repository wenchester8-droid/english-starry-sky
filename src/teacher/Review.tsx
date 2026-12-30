import { AI_GRADING, LOCAL_GRADING } from "./mode";
import { CLOUD_ENV } from "../lib/cloud";
import { Check, Eye } from "lucide-react";
import { celebrate } from "../ui/celebrate";
import { FileDrop } from "../ui/FileDrop";
import { useEffect, useMemo, useRef, useState } from "react";
import { clsLabel, type TeacherAccount } from "../lib/teacher";
import { toast } from "../ui/Toast";
import { tcall, type Exam } from "./api";
import { loadSheet, saveSheet } from "./localFiles";
import { openPdf, pageToCanvas, pageToJpeg } from "./readDocs";
import { GRAMMAR_TAGS } from "./kpNames";
import { kpOf, scoreBottom, scoreTop, sum, type Flag } from "./score";
import {
  clipOf,
  jobId,
  matchName,
  rankNames,
  type Half,
  type PageJobs,
  type SheetInfo,
} from "./Sheets";

/* 第 4 步：复核。AI 批完后老师要看的只有三类：
   ① 对人：姓名栏读不出、名单里对不上、两份对到同一个人；
   ② 待核对：模型拿不准、两种读法得分不同的空；
   ③ 对话和作文：对话只认第一个 AI 的分（2026-11-04 起）；作文两个 AI 各批一次，差 2 分以上才算有分歧。
      两个 AI 都记下的语法错误（三单、物主代词等）进档案的 tags，老师可以去掉。
      没有拿不准、没有分歧的自动采纳、默认收起；有的才摊开给老师复核。
   全部处理完点「入档」，每人每题得分和知识点得分存进这次考试，第 5 步导出。 */

export interface ClassReview {
  /** 第几页是谁（老师改过的；没改过就用自动对上的） */
  who: Record<string, string>;
  /** 待核对的空老师判的分，键是「页-题号」 */
  fix: Record<string, number>;
  /** 老师改过的对话 / 作文分，键是「页-题号」 */
  edit: Record<string, number>;
  /** 对话作文看过了的页 */
  seen: Record<string, boolean>;
  /** 老师去掉的语法错误标签，键是页 */
  untag?: Record<string, string[]>;
}
export interface FinalStudent {
  page: number;
  scores: Record<string, number>;
  kp: Record<string, [number, number]>;
  total: number;
  /** 涂卡、填空读到的原始作答（导出「作答记录」用） */
  read?: Record<string, string>;
  /** 补全对话学生原句 */
  dialog?: Record<string, string>;
  /** AI 的作文定分理由（导出当「作文评语」） */
  essayNote?: string;
  /** 老师在复核里判过的空 */
  checked?: string[];
  /** 作文 / 对话里的语法错误知识点（档案的 tags） */
  tags?: string[];
  /** 从电脑上的成绩表导入的：补全对话扣分说明、待核对原文 */
  dialogNote?: string;
  checkNote?: string;
}
export interface ClassFinal {
  at: number;
  students: Record<string, FinalStudent>;
}

const emptyReview = (): ClassReview => ({
  who: {},
  fix: {},
  edit: {},
  seen: {},
});

interface Row {
  page: number;
  raw: string;
  auto: string;
  name: string;
  exact: boolean;
  scores: Record<string, number>;
  read: Record<string, string>;
  flags: Flag[];
  open: Flag[];
  dialogText: Record<string, string>;
  essayReason: string;
  essayWords: number;
  /** 对话里 AI 拿不准的题号 */
  dialogUnsure: string[];
  /** 对话两个 AI 给分不同的空：[题号, 第一个的分, 第二个的分] */
  dialogSplit: [string, number, number][];
  /** 作文 / 对话里的语法错误（进档案 tags），已去掉老师删的 */
  tags: string[];
  /** 第二个 AI 的作文分和理由（旧的批改结果没有） */
  essay2: number | null;
  essayReason2: string;
  /** 第一个 AI 的作文分 */
  essay1: number;
  /** 两个 AI 作文分相差多少 */
  essayGap: number;
  /** 要老师复核：对话有拿不准的空或两个 AI 给分不同，或作文两个 AI 差 2 分以上 */
  needs: boolean;
  total: number;
  ready: boolean;
}

export function ReviewStep({
  teacher,
  exam,
  save,
}: {
  teacher: TeacherAccount;
  exam: Exam;
  save: (e: Exam) => Promise<void>;
}) {
  const graded = exam.classes.filter((c) => exam.sheets?.[c]);
  const [cls, setCls] = useState(graded[0]);
  if (!cls) return null;
  return (
    <section className="panel review-step">
      <p className="eyebrow">③ 复核 · ④ 入档</p>
      {graded.length > 1 && (
        <div className="gate-tabs sheet-tabs" role="tablist">
          {graded.map((c) => (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={c === cls}
              className={c === cls ? "is-on" : ""}
              onClick={() => setCls(c)}
            >
              {clsLabel(c)}
              {exam.final?.[c] ? " ✓" : ""}
            </button>
          ))}
        </div>
      )}
      <ClassReviewView
        key={cls}
        teacher={teacher}
        exam={exam}
        cls={cls}
        sheet={exam.sheets![cls]}
        save={save}
      />
    </section>
  );
}

function ClassReviewView({
  teacher,
  exam,
  cls,
  sheet,
  save,
}: {
  teacher: TeacherAccount;
  exam: Exam;
  cls: string;
  sheet: SheetInfo;
  save: (e: Exam) => Promise<void>;
}) {
  const key = exam.key!;
  const [jobs, setJobs] = useState<PageJobs | null>(null);
  const [roster, setRoster] = useState<string[]>([]);
  const [rv, setRv] = useState<ClassReview>(
    exam.review?.[cls] ?? emptyReview(),
  );
  const [pdf, setPdf] = useState<Awaited<ReturnType<typeof openPdf>> | null>(
    null,
  );
  const [needFile, setNeedFile] = useState(false);
  const [busy, setBusy] = useState(false);
  const [askFinish, setAskFinish] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef(exam);
  latest.current = exam;

  useEffect(() => {
    const ids: string[] = [];
    for (let n = 1; n <= sheet.pages; n++)
      for (const h of ["top", "bottom"] as Half[])
        ids.push(jobId(exam.id, cls, n, h));
    tcall<{ jobs: PageJobs }>(teacher, "status", { ids }).then(
      (r) => setJobs(r.jobs),
      () => setJobs({}),
    );
    tcall<{ students: { name: string }[] }>(teacher, "classRoster", {
      cls,
    }).then(
      (r) => setRoster(r.students.map((s) => s.name).filter(Boolean)),
      () => null,
    );
    loadSheet(exam.id, cls).then(async (f) =>
      f ? setPdf(await openPdf(f)) : setNeedFile(true),
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** 改动先显示，停手 1.5 秒后存到云端 */
  const update = (next: ClassReview) => {
    setRv(next);
    window.clearTimeout(timer.current);
    if (!CLOUD_ENV) {
      const e = latest.current;
      void save({ ...e, review: { ...e.review, [cls]: next } });
      return;
    }
    timer.current = window.setTimeout(() => {
      const e = latest.current;
      void save({ ...e, review: { ...e.review, [cls]: next } }).catch(() =>
        toast("保存失败，检查网络", "warn"),
      );
    }, 1500);
  };

  const rows: Row[] = useMemo(() => {
    if (!jobs) return [];
    const out: Row[] = [];
    for (let n = 1; n <= sheet.pages; n++) {
      const top = jobs[jobId(exam.id, cls, n, "top")]?.result as
        { name?: string; answers?: Record<string, string> } | undefined;
      const bottom = (jobs[jobId(exam.id, cls, n, "bottom")]?.result ?? {}) as {
        dialog?: Record<string, number>;
        dialog_text?: Record<string, string>;
        essay?: number;
        essay_reason?: string;
        essay_words?: number;
        dialog_unsure?: string[];
        essay2?: number;
        essay2_reason?: string;
        dialog2?: Record<string, number>;
        tags?: string[];
        tags2?: string[];
      };
      const raw = top?.name?.trim() || "";
      const m = raw && roster.length ? matchName(raw, roster) : null;
      const auto = m?.name ?? "";
      const answers = top?.answers ?? {};
      const t = scoreTop(key, answers);
      if (!CLOUD_ENV || LOCAL_GRADING) {
        for (const q of key.questions) {
          if ((q.type !== "choice" && q.type !== "fill") || answers[q.no]) continue;
          t.flags.push({ no: q.no, options: ["", ""], scores: [0, q.score] });
        }
      }
      const scores = { ...t.scores, ...scoreBottom(key, bottom) };
      const essayNo = key.questions.find((q) => q.type === "essay")?.no;
      const essay2 =
        typeof bottom.essay2 === "number" && essayNo ? bottom.essay2 : null;
      const essayGap =
        essay2 === null ? 0 : Math.abs((Number(bottom.essay) || 0) - essay2);
      // 两个 AI 差得多：先按两个分数的平均给，等老师复核
      if (essay2 !== null && essayGap > 2 && essayNo)
        scores[essayNo] = Math.round(
          ((Number(bottom.essay) || 0) + essay2) / 2,
        );
      // 补全对话只认第一个 AI 的分（2026-11-04 老师定）：它给几分就是几分，
      // 不再因为它自己拿不准（dialog_unsure）或第二个 AI 给分不同（dialog2）交给老师复核
      const dialogUnsure: string[] = [];
      const dialogSplit: [string, number, number][] = [];
      // 语法错误标签：两个 AI 都记下的才算（只一个记了就进档案，会把这个知识点判成 0 分）
      const pick = (x: unknown) =>
        (Array.isArray(x) ? x : [])
          .map(String)
          .filter((g) => GRAMMAR_TAGS.includes(g));
      const tags1 = pick(bottom.tags);
      const removed = rv.untag?.[n] ?? [];
      const tags = [
        ...new Set(
          Array.isArray(bottom.tags2)
            ? tags1.filter((g) => pick(bottom.tags2).includes(g))
            : tags1,
        ),
      ].filter((g) => !removed.includes(g));
      for (const [k, v] of Object.entries(rv.edit))
        if (k.startsWith(`${n}-`)) scores[k.slice(String(n).length + 1)] = v;
      const open: Flag[] = [];
      for (const f of t.flags) {
        const fixed = rv.fix[`${n}-${f.no}`];
        if (fixed === undefined) open.push(f);
        else scores[f.no] = fixed;
      }
      const name = rv.who[n] ?? auto;
      out.push({
        page: n,
        raw,
        auto,
        name,
        exact: !!m?.exact || rv.who[n] !== undefined,
        scores,
        read: t.read,
        flags: t.flags,
        open,
        dialogText: bottom.dialog_text ?? {},
        essayReason: bottom.essay_reason ?? "",
        essayWords: Number(bottom.essay_words) || 0,
        dialogUnsure,
        dialogSplit,
        tags,
        essay2,
        essayReason2: bottom.essay2_reason ?? "",
        essay1: Number(bottom.essay) || 0,
        essayGap,
        needs:
          (!AI_GRADING && key.questions.some((q) => q.type === "dialog" || q.type === "essay")) ||
          dialogUnsure.length > 0 || dialogSplit.length > 0 || essayGap > 2,
        total: sum(scores),
        ready: !!top && !!jobs[jobId(exam.id, cls, n, "bottom")]?.result,
      });
    }
    return out;
  }, [jobs, roster, rv, key, sheet.pages, exam.id, cls]);

  if (!jobs) return <span className="spinner" />;

  const dupNames = new Set(
    rows.map((r) => r.name).filter((x, i, a) => x && a.indexOf(x) !== i),
  );
  const needWho = rows.filter(
    (r) =>
      r.ready &&
      (!r.exact || !r.name || !roster.includes(r.name) || dupNames.has(r.name)),
  );
  const missing = roster.filter((n) => !rows.some((r) => r.name === n));
  const openFlags = rows.flatMap((r) => r.open.map((f) => ({ r, f })));
  const notReady = rows.filter((r) => !r.ready);
  /** 要复核还没看的：只算有拿不准 / 有分歧的；其余自动采纳 */
  const unseen = rows.filter((r) => r.ready && r.needs && !rv.seen[r.page]);
  const calm = rows.filter((r) => r.ready && !r.needs);
  const canFinish =
    needWho.length === 0 && openFlags.length === 0 && notReady.length === 0 &&
    (AI_GRADING || unseen.length === 0);
  const dialogQs = key.questions.filter((q) => q.type === "dialog");
  const essayQ = key.questions.find((q) => q.type === "essay");

  /** 入档。accepted：刚点了「全部采纳」，对话作文都算看过了，直接入档 */
  const finish = async (accepted?: ClassReview) => {
    if (!canFinish || busy) return;
    // 还有没看过的：第一次点只提醒，再点一次才入档（不用浏览器弹窗，有的浏览器会屏蔽）
    if (!accepted && unseen.length && !askFinish) return setAskFinish(true);
    const rvNow = accepted ?? rv;
    setBusy(true);
    const students: Record<string, FinalStudent> = {};
    for (const r of rows)
      students[r.name] = {
        page: r.page,
        scores: r.scores,
        kp: kpOf(key, r.scores),
        total: r.total,
        read: r.read,
        dialog: r.dialogText,
        essayNote: r.essayReason,
        checked: r.flags.map((f) => f.no),
        tags: r.tags,
      };
    const e = latest.current;
    const final = { ...e.final, [cls]: { at: Date.now(), students } };
    const allDone = e.classes
      .filter((c) => e.sheets?.[c])
      .every((c) => final[c]);
    try {
      await save({
        ...e,
        review: { ...e.review, [cls]: rvNow },
        final,
        status: allDone ? "done" : e.status,
      });
      toast(`${clsLabel(cls)}已入档，${rows.length} 人，去看学情`, "ok");
      void celebrate();
      // 入档后直接去「学情」（老师要求）
      location.hash = "#/t/report";
    } finally {
      setBusy(false);
    }
  };

  const avg = rows.length
    ? (rows.reduce((s, r) => s + r.total, 0) / rows.length).toFixed(1)
    : "-";

  return (
    <div className="review">
      <div className="key-summary">
        <span>
          {rows.length} 份 · 均分 <b>{avg}</b> / {key.full}
        </span>
        <span className={needWho.length ? "bad" : "ok"}>
          对人 {needWho.length ? `还有 ${needWho.length} 份` : "✓"}
        </span>
        <span className={openFlags.length ? "bad" : "ok"}>
          待核对 {openFlags.length ? `还有 ${openFlags.length} 处` : "✓"}
        </span>
        <span className={unseen.length ? "" : "ok"}>
          对话作文{" "}
          {unseen.length
            ? `${rows.length - unseen.length}/${rows.length} 已看`
            : "✓"}
        </span>
        {exam.final?.[cls] && <span className="ok">已入档</span>}
      </div>
      {notReady.length > 0 && (
        <p className="key-note">
          还有 {notReady.length} 份没批完（或批改失败），回到上面重批后再复核。
        </p>
      )}
      {needFile && (
        <FileDrop
          title="这台电脑上没有答卷 PDF，看不到原图"
          hint={`重新选择（或拖进来）${sheet.file}`}
          exts={[".pdf"]}
          onFile={async (f) => {
            await saveSheet(exam.id, cls, f);
            setPdf(await openPdf(f));
            setNeedFile(false);
          }}
        />
      )}

      {needWho.length > 0 && (
        <details className="review-block" open>
          <summary>
            ① 对人（{needWho.length}）
            {missing.length > 0 && (
              <small>
                {missing.length <= 8
                  ? ` · 名单里还没对上的：${missing.join("、")}`
                  : ` · 名单里还有 ${missing.length} 人没对上（缺考，或者在别的份里）`}
              </small>
            )}
          </summary>
          {needWho.map((r) => (
            <div key={r.page} className="who-row">
              <span>
                第 {r.page} 份 · 姓名栏读成「{r.raw || "（空）"}」
                {dupNames.has(r.name) && <b className="bad"> · 和别的份重名</b>}
              </span>
              <div className="row-btns">
                {r.name && roster.includes(r.name) && !dupNames.has(r.name) && (
                  <button
                    type="button"
                    className="btn btn-sage btn-sm"
                    onClick={() =>
                      update({ ...rv, who: { ...rv.who, [r.page]: r.name } })
                    }
                  >
                    <Check size={16} /> 是{r.name}
                  </button>
                )}
                <WhoPick
                  raw={r.raw}
                  roster={roster}
                  missing={missing}
                  onPick={(n) =>
                    update({ ...rv, who: { ...rv.who, [r.page]: n } })
                  }
                />
              </div>
              <NamePeek pdf={pdf} page={r.page} split={sheet.split} />
            </div>
          ))}
        </details>
      )}

      {openFlags.length > 0 && (
        <details className="review-block" open>
          <summary>
            ② 待核对（{openFlags.length}）：看不准、两种读法得分不同
          </summary>
          {openFlags.slice(0, 30).map(({ r, f }) => {
            const q = key.questions.find((x) => x.no === f.no)!;
            return (
              <div key={`${r.page}-${f.no}`} className="flag-card">
                <p>
                  <b>{r.name || `第 ${r.page} 份`}</b> · 第 {f.no} 题 · 标准答案{" "}
                  <code>{q.answer}</code> ·{" "}
                  {!CLOUD_ENV && !f.options[0] ? "请对照答卷判分" : q.type === "choice" && sheet.omr ? (
                    f.options[1] ? (
                      <>
                        涂了两个：<code>{f.options[0]}</code> 和{" "}
                        <code>{f.options[1]}</code>
                      </>
                    ) : (
                      <>
                        涂得太淡或没涂，最像 <code>{f.options[0]}</code>
                      </>
                    )
                  ) : (
                    <>
                      AI 读成 <code>{f.options[0]}</code> 或{" "}
                      <code>{f.options[1] || "？"}</code>
                    </>
                  )}
                </p>
                <HalfImage
                  pdf={pdf}
                  page={r.page}
                  split={sheet.split}
                  half="top"
                />
                <div className="row-btns">
                  <button
                    type="button"
                    className="btn btn-sage btn-sm"
                    onClick={() =>
                      update({
                        ...rv,
                        fix: { ...rv.fix, [`${r.page}-${f.no}`]: q.score },
                      })
                    }
                  >
                    <Check size={16} /> 对（{q.score} 分）
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() =>
                      update({
                        ...rv,
                        fix: { ...rv.fix, [`${r.page}-${f.no}`]: 0 },
                      })
                    }
                  >
                    错（0 分）
                  </button>
                </div>
              </div>
            );
          })}
          {openFlags.length > 30 && (
            <p className="muted">先处理这 30 处，剩下的会接着出来。</p>
          )}
        </details>
      )}

      <details className="review-block" open={unseen.length > 0}>
        <summary>
          ③ 对话和作文
          {unseen.length
            ? `（${unseen.length} 份要你复核）`
            : AI_GRADING ? "（AI 打分没有分歧，已自动采纳）" : "（没有待评的答卷）"}
          {AI_GRADING && unseen.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={(e) => {
                e.preventDefault();
                const next = {
                  ...rv,
                  seen: Object.fromEntries(rows.map((r) => [r.page, true])),
                };
                update(next);
                // 全部按 AI 分采纳后直接入档（老师要求）；还有要先处理的就只提示
                if (canFinish) void finish(next);
                else
                  toast(
                    `已全部按 AI 分采纳。还有${needWho.length ? ` ${needWho.length} 份要对人` : ""}${openFlags.length ? ` ${openFlags.length} 处待核对` : ""}${notReady.length ? ` ${notReady.length} 份没批完` : ""}，处理完再入档`,
                    "warn",
                  );
              }}
            >
              全部按 AI 分采纳
            </button>
          )}
        </summary>
        {rows
          .filter((r) => r.ready && r.needs)
          .map((r) => (
            <BottomCard
              key={r.page}
              r={r}
              pdf={pdf}
              split={sheet.split}
              dialogQs={dialogQs.map((q) => ({ no: q.no, max: q.score }))}
              essay={essayQ ? { no: essayQ.no, max: essayQ.score } : null}
              seen={!!rv.seen[r.page]}
              onScore={(no, v) =>
                update({ ...rv, edit: { ...rv.edit, [`${r.page}-${no}`]: v } })
              }
              onUntag={(g) =>
                update({
                  ...rv,
                  untag: {
                    ...rv.untag,
                    [r.page]: [...(rv.untag?.[r.page] ?? []), g],
                  },
                })
              }
              onSeen={() =>
                update({
                  ...rv,
                  seen: { ...rv.seen, [r.page]: !rv.seen[r.page] },
                })
              }
            />
          ))}
        {calm.length > 0 && (
          <details className="review-calm">
            <summary>
              其余 {calm.length} 份：对话按 AI 给的分、作文两个 AI
              相差不超过 2 分，已自动采纳（点开可以看、可以改）
            </summary>
            {calm.map((r) => (
              <BottomCard
                key={r.page}
                r={r}
                pdf={pdf}
                split={sheet.split}
                dialogQs={dialogQs.map((q) => ({ no: q.no, max: q.score }))}
                essay={essayQ ? { no: essayQ.no, max: essayQ.score } : null}
                seen={!!rv.seen[r.page]}
                onScore={(no, v) =>
                  update({
                    ...rv,
                    edit: { ...rv.edit, [`${r.page}-${no}`]: v },
                  })
                }
                onUntag={(g) =>
                  update({
                    ...rv,
                    untag: {
                      ...rv.untag,
                      [r.page]: [...(rv.untag?.[r.page] ?? []), g],
                    },
                  })
                }
                onSeen={() =>
                  update({
                    ...rv,
                    seen: { ...rv.seen, [r.page]: !rv.seen[r.page] },
                  })
                }
              />
            ))}
          </details>
        )}
      </details>

      <details className="review-block" open>
        <summary>成绩表（{rows.length} 人）</summary>
        <div className="key-table-wrap">
          <table className="key-table score-table">
            <thead>
              <tr>
                <th>份</th>
                <th>姓名</th>
                <th>选择+填空</th>
                <th>对话</th>
                <th>作文</th>
                <th>总分</th>
              </tr>
            </thead>
            <tbody>
              {[...rows]
                .sort((a, b) => b.total - a.total)
                .map((r) => {
                  const obj = key.questions
                    .filter((q) => q.type === "choice" || q.type === "fill")
                    .reduce((s, q) => s + (r.scores[q.no] ?? 0), 0);
                  const dia = dialogQs.reduce(
                    (s, q) => s + (r.scores[q.no] ?? 0),
                    0,
                  );
                  return (
                    <tr key={r.page}>
                      <td>{r.page}</td>
                      <td>{r.name || <span className="bad">未对人</span>}</td>
                      <td>{obj}</td>
                      <td>{dia}</td>
                      <td>{essayQ ? (r.scores[essayQ.no] ?? 0) : "-"}</td>
                      <td>
                        <b>{r.total}</b>
                        {r.open.length > 0 && (
                          <small className="bad">
                            {" "}
                            （{r.open.length} 处待核对）
                          </small>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </details>

      {askFinish && unseen.length > 0 && (
        <p className="key-note">
          还有 {unseen.length} 份的对话 /
          作文没点「看过了」。再点一次下面的按钮，就按 AI 建议分入档。
        </p>
      )}
      <button
        type="button"
        className="btn btn-primary"
        disabled={!canFinish || busy}
        onClick={() => void finish()}
        title={canFinish ? "" : "先处理完对人和待核对"}
      >
        {exam.final?.[cls]
          ? "重新入档（用现在的分数覆盖）"
          : `入档（${clsLabel(cls)} ${rows.length} 人）`}
      </button>
    </div>
  );
}

function BottomCard({
  r,
  pdf,
  split,
  dialogQs,
  essay,
  seen,
  onScore,
  onUntag,
  onSeen,
}: {
  r: Row;
  pdf: Awaited<ReturnType<typeof openPdf>> | null;
  split: number;
  dialogQs: { no: string; max: number }[];
  essay: { no: string; max: number } | null;
  seen: boolean;
  onScore: (no: string, v: number) => void;
  onUntag: (tag: string) => void;
  onSeen: () => void;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className={`bottom-card ${seen ? "is-seen" : ""}`}>
      <div className="bottom-head">
        <b>{r.name || `第 ${r.page} 份`}</b>
        {dialogQs.map((q) => (
          <label
            key={q.no}
            title={r.dialogText[q.no] || ""}
            className={
              r.dialogUnsure.includes(q.no) ||
              r.dialogSplit.some(([no]) => no === q.no)
                ? "is-unsure"
                : ""
            }
          >
            {q.no}
            <input
              type="number"
              min={0}
              max={q.max}
              step={1}
              value={r.scores[q.no] ?? 0}
              onChange={(e) =>
                onScore(
                  q.no,
                  Math.min(q.max, Math.max(0, Number(e.target.value) || 0)),
                )
              }
            />
          </label>
        ))}
        {essay && (
          <label className="essay-score">
            作文
            <input
              type="number"
              min={0}
              max={essay.max}
              step={1}
              value={r.scores[essay.no] ?? 0}
              onChange={(e) =>
                onScore(
                  essay.no,
                  Math.min(essay.max, Math.max(0, Number(e.target.value) || 0)),
                )
              }
            />
          </label>
        )}
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setShow(!show)}
        >
          <Eye size={16} /> {show ? "收起原图" : "看原图"}
        </button>
        <button
          type="button"
          className={`btn btn-sm ${seen ? "btn-sage" : "btn-ghost"}`}
          onClick={onSeen}
        >
          <Check size={16} /> {seen ? "看过了" : "标记看过"}
        </button>
      </div>
      {dialogQs.some((q) => r.dialogText[q.no]) && (
        <p className="bottom-dialog">
          {dialogQs.map((q) => (
            <span key={q.no}>
              <b>{q.no}</b> {r.dialogText[q.no] || "（空）"}
            </span>
          ))}
        </p>
      )}
      {r.dialogUnsure.length > 0 && (
        <p className="bottom-flag">
          对话 {r.dialogUnsure.join("、")} 题 AI 拿不准，请看一下给分对不对
        </p>
      )}
      {r.dialogSplit.length > 0 && (
        <p className="bottom-flag">
          对话两个 AI 给分不同：
          {r.dialogSplit
            .map(([no, a, b]) => `${no} 题一个给 ${a} 分、一个给 ${b} 分`)
            .join("；")}
          ，先按第一个给了，请看一下
        </p>
      )}
      {r.tags.length > 0 && (
        <p className="bottom-tags">
          语法错误（进薄弱点档案）：
          {r.tags.map((g) => (
            <button
              key={g}
              type="button"
              className="tag-chip"
              title="不算这一项"
              onClick={() => onUntag(g)}
            >
              {g} ×
            </button>
          ))}
        </p>
      )}
      {r.essay2 !== null && r.essayGap > 2 && (
        <p className="bottom-flag">
          作文两个 AI 差 {r.essayGap} 分：一个给 {r.essay1} 分，一个给{" "}
          {r.essay2} 分，先按平均给了 {essay ? r.scores[essay.no] : ""}{" "}
          分，请定一下
        </p>
      )}
      {r.essayReason && (
        <p className="muted bottom-reason">
          AI{r.essay2 !== null ? " 一" : ""}：{r.essayReason}
          {r.essayWords ? `（约 ${r.essayWords} 词）` : ""}
        </p>
      )}
      {r.essay2 !== null && r.essayGap > 2 && r.essayReason2 && (
        <p className="muted bottom-reason">AI 二：{r.essayReason2}</p>
      )}
      {show && (
        <HalfImage pdf={pdf} page={r.page} split={split} half="bottom" />
      )}
    </div>
  );
}

/** 从本机 PDF 现画半页图（crop 是在这半页里再截一段，0–1） */
/** 对人：先给最像的 3 个候选（优先还没对上的学生），一点就对好；候选里没有，就在输入框打一两个字筛名单 */
function WhoPick({
  raw,
  roster,
  missing,
  onPick,
}: {
  raw: string;
  roster: string[];
  missing: string[];
  onPick: (name: string) => void;
}) {
  const [q, setQ] = useState("");
  const top = [
    ...rankNames(raw, missing),
    ...rankNames(
      raw,
      roster.filter((n) => !missing.includes(n)),
    ),
  ].slice(0, 3);
  const hits = q.trim()
    ? roster.filter((n) => [...q.trim()].every((ch) => n.includes(ch)))
    : [];
  return (
    <div className="who-pick">
      <div className="row-btns">
        {top.map((n) => (
          <button
            key={n}
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onPick(n)}
          >
            是{n}
            {missing.includes(n) ? "" : "（已对上别的份）"}
          </button>
        ))}
        <input
          className="who-search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="都不是？打一两个字找"
          maxLength={12}
        />
      </div>
      {hits.length > 0 && (
        <div className="row-btns">
          {hits.slice(0, 12).map((n) => (
            <button
              key={n}
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                onPick(n);
                setQ("");
              }}
            >
              {n}
              {missing.includes(n) ? "" : "（已对上别的份）"}
            </button>
          ))}
        </div>
      )}
      {q.trim() && hits.length === 0 && (
        <p className="muted">名单里没有含「{q.trim()}」的名字</p>
      )}
    </div>
  );
}

/** 对人：点「看原图」只显示姓名栏那一条（答卷最上面）；姓名栏不在那条里，可以再放大到整个上半页 */
function NamePeek({
  pdf,
  page,
  split,
}: {
  pdf: Awaited<ReturnType<typeof openPdf>> | null;
  page: number;
  split: number;
}) {
  const [show, setShow] = useState<"" | "name" | "top">("");
  return (
    <div className="name-peek">
      <div className="row-btns">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setShow(show ? "" : "name")}
        >
          <Eye size={16} /> {show ? "收起原图" : "看原图（姓名栏）"}
        </button>
        {show === "name" && (
          <button
            type="button"
            className="link-btn"
            onClick={() => setShow("top")}
          >
            没看到姓名？看整个上半页
          </button>
        )}
      </div>
      {show && !pdf && (
        <p className="muted">
          这台电脑上没有这份答卷
          PDF，看不了原图。在上面重新选一下同一份文件就能看。
        </p>
      )}
      {show === "name" && pdf && <NameStrip pdf={pdf} page={page} />}
      {show === "top" && (
        <HalfImage pdf={pdf} page={page} split={split} half="top" />
      )}
    </div>
  );
}

/** 只剪出姓名那一行：页面最上面往下找第一行有字的地方，再只留这一行里有字的左右范围，放大显示 */
function NameStrip({
  pdf,
  page,
}: {
  pdf: Awaited<ReturnType<typeof openPdf>>;
  page: number;
}) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    void pageToCanvas(pdf, page, 2400, [0, 0.3]).then((c) => {
      const ctx = c.getContext("2d")!;
      const { width: w, height: h } = c;
      const d = ctx.getImageData(0, 0, w, h).data;
      const dark = (x: number, y: number) => {
        const i = (y * w + x) * 4;
        return d[i] + d[i + 1] + d[i + 2] < 3 * 150;
      };
      // 每一行有多少深色点（跳着数，快一点）
      const rowInk = (y: number) => {
        let k = 0;
        for (let x = 0; x < w; x += 2) if (dark(x, y)) k++;
        return k;
      };
      const minInk = Math.max(3, w * 0.002);
      let y0 = -1;
      let y1 = -1;
      let gap = 0;
      // 页边上的装订线、扫描黑边会干扰：跳过最上面 1%
      for (let y = Math.round(h * 0.01); y < h; y++) {
        const ink = rowInk(y) >= minInk;
        if (y0 < 0) {
          if (ink) y0 = y1 = y;
        } else if (ink) {
          y1 = y;
          gap = 0;
        } else if (++gap > 14 && y1 - y0 > 10) break;
        else if (gap > 14) y0 = -1;
      }
      if (y0 < 0) return setSrc(c.toDataURL("image/jpeg", 0.85));
      let x0 = w;
      let x1 = 0;
      for (let y = y0; y <= y1; y++)
        for (let x = 0; x < w; x++)
          if (dark(x, y)) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
          }
      const pad = 24;
      const sx = Math.max(0, x0 - pad);
      const sy = Math.max(0, y0 - pad);
      const sw = Math.min(w, x1 + pad) - sx;
      const sh = Math.min(h, y1 + pad) - sy;
      const out = document.createElement("canvas");
      out.width = sw;
      out.height = sh;
      out.getContext("2d")!.drawImage(c, sx, sy, sw, sh, 0, 0, sw, sh);
      setSrc(out.toDataURL("image/jpeg", 0.9));
    });
  }, [pdf, page]);
  return src ? (
    <img className="name-strip" src={src} alt={`第 ${page} 份的姓名栏`} />
  ) : (
    <span className="spinner" />
  );
}

function HalfImage({
  pdf,
  page,
  split,
  half,
  crop,
}: {
  pdf: Awaited<ReturnType<typeof openPdf>> | null;
  page: number;
  split: number;
  half: Half;
  crop?: [number, number];
}) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    if (!pdf) return;
    const [a, b] = clipOf(split, half);
    const clip: [number, number] = crop
      ? [a + (b - a) * crop[0], a + (b - a) * crop[1]]
      : [a, b];
    pageToJpeg(pdf, page, 1100, clip).then((b64) =>
      setSrc(`data:image/jpeg;base64,${b64}`),
    );
  }, [pdf, page, split, half, crop?.[0], crop?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!pdf) return null;
  return src ? (
    <img
      className={`half-img ${crop ? "is-strip" : ""}`}
      src={src}
      alt={`第 ${page} 份${half === "top" ? "上" : "下"}半页`}
    />
  ) : (
    <span className="spinner" />
  );
}
