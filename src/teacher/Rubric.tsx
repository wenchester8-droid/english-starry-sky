import { Save } from "lucide-react";
import { useEffect, useState } from "react";
import type { TeacherAccount } from "../lib/teacher";
import { toast } from "../ui/Toast";
import { tcall } from "./api";

/* 主观题评分标准：每位老师自己的。默认按段老师 Unit 1 的实际尺度批；老师可以说自己比它宽还是严，
   再写补充规则（大小写怎么扣、作文怎么看等）。保存后，之后批的补全对话和作文都带上；已经批完的不变。 */

type Level = "loose" | "normal" | "strict";
interface Rubric {
  level?: Level;
  dialog?: string;
  essay?: string;
}

const LEVELS: { id: Level; label: string; note: string }[] = [
  {
    id: "loose",
    label: "比默认宽松",
    note: "拿不准时给高一档，大小写、个别拼写不扣",
  },
  { id: "normal", label: "和默认一样", note: "按下面的默认标准" },
  { id: "strict", label: "比默认严格", note: "拿不准时给低一档，小错也按错算" },
];

/** 默认标准里「| 情况 | 分数 |」这种表格行，显示成「情况：几分」 */
const readable = (t: string) =>
  t.replace(/^\| (.+?) \| (.+?) \|$/gm, "· $1：$2 分");

export function RubricPanel({ teacher }: { teacher: TeacherAccount }) {
  const [saved, setSaved] = useState<Rubric | null>(null);
  const [defaults, setDefaults] = useState<{ dialog: string; essay: string }>();
  const [level, setLevel] = useState<Level>("normal");
  const [dialog, setDialog] = useState("");
  const [essay, setEssay] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    tcall<{ rubric: Rubric; defaults: { dialog: string; essay: string } }>(
      teacher,
      "rubricGet",
    )
      .then((r) => {
        setSaved(r.rubric);
        setDefaults(r.defaults);
        setLevel(r.rubric.level ?? "normal");
        setDialog(r.rubric.dialog ?? "");
        setEssay(r.rubric.essay ?? "");
      })
      .catch((e) => setError((e as Error).message));
  }, [teacher.code]); // eslint-disable-line react-hooks/exhaustive-deps

  const changed =
    !!saved &&
    (level !== (saved.level ?? "normal") ||
      dialog !== (saved.dialog ?? "") ||
      essay !== (saved.essay ?? ""));

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await tcall<{ rubric: Rubric }>(teacher, "rubricSave", {
        rubric: { level, dialog, essay },
      });
      setSaved(r.rubric);
      toast("评分标准存好了，之后批改都按它来", "ok");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel rubric">
      <p className="eyebrow">主观题评分标准</p>
      <p className="muted">
        补全对话和作文由 AI
        先给建议分。默认按下面的标准批；你可以说自己比它宽还是严，再写上自己的补充规则。保存后，之后批改的答卷都按这里来，已经批完的不变。
      </p>
      {defaults && (
        <details className="rubric-default">
          <summary>先看默认标准（AI 现在就是按这个批的）</summary>
          <p className="rubric-label">补全对话</p>
          <pre>{defaults.dialog}</pre>
          <p className="rubric-label">作文（满分 20 分时）</p>
          <pre>{readable(defaults.essay)}</pre>
        </details>
      )}
      {!saved && !error && <span className="spinner" />}
      {saved && (
        <>
          <p className="rubric-label">整体尺度</p>
          <div className="choice-grid rubric-levels">
            {LEVELS.map((l) => (
              <button
                type="button"
                key={l.id}
                className={`choice ${level === l.id ? "is-on" : ""}`}
                aria-pressed={level === l.id}
                onClick={() => setLevel(l.id)}
              >
                <b>{l.label}</b>
                <small>{l.note}</small>
              </button>
            ))}
          </div>
          <label className="gate-field">
            <span>补全对话 · 我的补充规则（可不填）</span>
            <textarea
              rows={4}
              maxLength={3000}
              value={dialog}
              onChange={(e) => setDialog(e.target.value)}
              placeholder={
                "比如：\n句首字母没大写、句末没标点，扣 1 分\n意思对但用了中式英语，给一半分"
              }
            />
          </label>
          <label className="gate-field">
            <span>作文 · 我的补充规则（可不填）</span>
            <textarea
              rows={6}
              maxLength={3000}
              value={essay}
              onChange={(e) => setEssay(e.target.value)}
              placeholder={
                "比如：\n大小写错误每 3 处扣 1 分\n先看要点是否齐全，再看语言；没有开头句或结尾句扣 1 分\n用了 because、so 等连接词、句式有变化的，可以往高一档给\n书写潦草影响阅读的扣 1–2 分"
              }
            />
          </label>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busy || !changed}
            onClick={() => void save()}
          >
            <Save size={16} />{" "}
            {busy ? "正在保存…" : changed ? "保存评分标准" : "已保存"}
          </button>
        </>
      )}
      {error && <p className="gate-error">{error}</p>}
    </section>
  );
}
