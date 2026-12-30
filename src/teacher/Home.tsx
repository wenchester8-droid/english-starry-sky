import { AI_GRADING, LOCAL_GRADING } from "./mode";
import {
  BarChart3,
  ClipboardCheck,
  EyeOff,
  FilePlus2,
  Settings,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { CLOUD_ENV } from "../lib/cloud";
import type { TeacherAccount } from "../lib/teacher";
import { tcall, type ExamBrief } from "./api";
import { toast } from "../ui/Toast";
import { ExamItem, ExamSkeleton } from "./Grade";
import { startTour, tourSeen } from "./tour";

/* 老师端首页（和小程序首页一样）：四个大入口 + 最近的考试，每次考试带五步进度。
   入档完的考试不再出现在「AI阅卷」里，要回头看、改分就从这里点进去；不想看了可以「隐藏」，最下面「已隐藏」里恢复。 */

const ENTRIES: { href?: string; label: string; sub: string; icon: LucideIcon }[] = [
  { href: "#/t/exam", label: "新建考试", sub: AI_GRADING ? "上传试卷、整理题目表" : "录入题目表和标准答案", icon: FilePlus2 },
  { href: "#/t/grade", label: AI_GRADING ? "AI阅卷" : "阅卷", sub: "上传答卷、批改、复核", icon: ClipboardCheck },
  { href: "#/t/report", label: "学情", sub: "均分、薄弱点、学生", icon: BarChart3 },
  { label: "设置中心", sub: CLOUD_ENV ? "班级、评分、密码" : "管理本次班级", icon: Settings },
];
/** 首页列最近几次考试 */
const RECENT = 6;

/* 已入档的考试可以从首页隐藏（和小程序一样）：只存在这台电脑的浏览器里、只是不显示，成绩和学情都还在 */
const hiddenKey = (t: TeacherAccount) => `qishang:hiddenExams:${t.code}`;
function readHidden(t: TeacherAccount): string[] {
  if (!CLOUD_ENV && !LOCAL_GRADING) return [];
  try {
    const v = JSON.parse(localStorage.getItem(hiddenKey(t)) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function writeHidden(t: TeacherAccount, ids: string[]) {
  if (!CLOUD_ENV && !LOCAL_GRADING) return;
  try {
    localStorage.setItem(hiddenKey(t), JSON.stringify(ids));
  } catch {
    /* 隐私模式存不了，就只在这次打开时有效 */
  }
}

export function HomePage({
  teacher,
  onSettings,
  onFeedback,
}: {
  teacher: TeacherAccount;
  onSettings: () => void;
  onFeedback: () => void;
}) {
  const [all, setAll] = useState<ExamBrief[] | null>(null);
  const [error, setError] = useState("");
  const [hiddenIds, setHiddenIds] = useState(() => readHidden(teacher));
  const [showHidden, setShowHidden] = useState(false);
  useEffect(() => {
    tcall<{ exams: ExamBrief[] }>(teacher, "examList").then(
      (r) =>
        setAll(
          r.exams
            .filter((e) => e.classes?.some((c) => teacher.mine.includes(c)) ?? true)
            .sort((a, b) => b.updated - a.updated),
        ),
      (e: Error) => setError(e.message),
    );
  }, [teacher]);
  // 新老师第一次进首页：考试列表出来、进场动画放完，再自动走一遍使用导览
  const loaded = all !== null;
  useEffect(() => {
    if (!loaded || tourSeen(teacher.code)) return;
    const t = window.setTimeout(() => void startTour(teacher.code), 700);
    return () => window.clearTimeout(t);
  }, [loaded, teacher.code]);
  // 只有已入档的能隐藏；考试删了的不再算
  const hidden = all?.filter((e) => e.status === "done" && hiddenIds.includes(e.id)) ?? [];
  const exams = all?.filter((e) => !hidden.includes(e)).slice(0, RECENT) ?? null;
  const setHidden = (ids: string[]) => {
    setHiddenIds(ids);
    writeHidden(teacher, ids);
  };
  const hide = (e: ExamBrief) => {
    const before = hiddenIds;
    setHidden([...hiddenIds, e.id]);
    toast(
      `已隐藏「${e.name}」，在首页最下面「已隐藏」里可以恢复；成绩、学情都不会删除`,
      "ok",
      { label: "撤销", run: () => setHidden(before) },
    );
  };
  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{AI_GRADING ? "英语 AI 阅卷" : "英语阅卷"}</p>
        <h1 className="display">{teacher.name}老师，你好</h1>
      </header>
      <div className="home-entries">
        {ENTRIES.map(({ href, label, sub, icon: Icon }) => {
          const body = (
            <>
              <Icon className="home-ico" size={30} strokeWidth={1.7} />
              <b>{label}</b>
              <span>{sub}</span>
            </>
          );
          return href ? (
            <a key={label} className="panel home-entry" href={href}>
              {body}
            </a>
          ) : (
            <button key={label} type="button" className="panel home-entry" onClick={onSettings}>
              {body}
            </button>
          );
        })}
      </div>
      <p className="eyebrow home-recent">最近的考试</p>
      {error && <p className="gate-error">{error}</p>}
      {!exams && !error && <ExamSkeleton />}
      {exams?.length === 0 && (
        <p className="muted">
          {hidden.length
            ? "考试都隐藏了，点最下面「已隐藏」可以恢复。"
            : "还没有考试，点上面「新建考试」开始。"}
        </p>
      )}
      {exams && exams.length > 0 && (
        <div className="exam-list">
          {exams.map((e) => (
            <div key={e.id} className="exam-wrap">
              <ExamItem
                exam={e}
                href={`${e.status === "draft" ? "#/t/exam" : "#/t/grade"}/${e.id}`}
              />
              {e.status === "done" && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm exam-hide"
                  onClick={() => hide(e)}
                  title="从首页隐藏（成绩、学情都不会删除）"
                >
                  <EyeOff size={16} /> 隐藏
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {hidden.length > 0 && (
        <>
          <button
            type="button"
            className="home-feedback"
            onClick={() => setShowHidden(!showHidden)}
          >
            已隐藏 {hidden.length} 次考试 {showHidden ? "收起 ⌃" : "查看 ⌄"}
          </button>
          {showHidden && (
            <section className="panel hidden-list">
              {hidden.map((e) => (
                <div key={e.id} className="hidden-row">
                  <span>
                    <b>{e.name}</b>
                    <small>{e.date}</small>
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setHidden(hiddenIds.filter((x) => x !== e.id));
                      toast(`已恢复「${e.name}」`, "ok");
                    }}
                  >
                    恢复
                  </button>
                </div>
              ))}
            </section>
          )}
        </>
      )}
      <button type="button" className="home-feedback" onClick={onFeedback}>
        有问题或建议？<b>找管理员 ›</b>
      </button>
    </>
  );
}
