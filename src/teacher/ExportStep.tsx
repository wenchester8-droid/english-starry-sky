import { Download } from "lucide-react";
import { useState } from "react";
import { clsLabel, type TeacherAccount } from "../lib/teacher";
import { toast } from "../ui/Toast";
import { tcall, type Exam, type ExamBrief } from "./api";
import { buildWorkbook, download, toArchExam } from "./exportXlsx";
import { sameClass, type ArchExam } from "./tracker";

/* 「学情」顶上的下载按钮：每个班一个，导出这个班这次考试的成绩 Excel（和 Unit 1 成绩表同样的表）。 */

/** 这位老师所有已入档的考试里，这个班的成绩，按日期排（最后一次是 upto 这次） */
export async function classHistory(
  teacher: TeacherAccount,
  cls: string,
  upto: Exam,
): Promise<ArchExam[]> {
  const { exams } = await tcall<{ exams: ExamBrief[] }>(teacher, "examList");
  const done = exams.filter(
    (e) =>
      e.status !== "draft" &&
      e.id !== upto.id &&
      e.classes.some((c) => sameClass(c, cls)) &&
      e.date <= upto.date,
  );
  const full = await Promise.all(
    done.map((e) =>
      tcall<{ exam: Exam }>(teacher, "examGet", { id: e.id }).then(
        (r) => r.exam,
      ),
    ),
  );
  const arch = full.flatMap((e) => {
    const c = Object.keys(e.final ?? {}).find((k) => sameClass(k, cls));
    return c ? [toArchExam(e, c, e.final![c].students)] : [];
  });
  arch.sort((a, b) => a.date.localeCompare(b.date));
  return [...arch, toArchExam(upto, cls, upto.final![cls].students)];
}

/** 「学情」顶上的下载按钮：下载这个班这次考试的成绩 Excel（和 Unit 1 成绩表同样的 9 张表） */
export function ExcelButton({
  teacher,
  exam,
  cls,
}: {
  teacher: TeacherAccount;
  exam: Exam;
  cls: string;
}) {
  const [busy, setBusy] = useState(false);
  const key = Object.keys(exam.final ?? {}).find((c) => sameClass(c, cls));
  if (!key) return null;
  const excel = async () => {
    setBusy(true);
    try {
      const [history, g] = await Promise.all([
        classHistory(teacher, key, exam),
        tcall<{ groups: [string, string[]][] }>(teacher, "groupsGet", {
          cls: key,
        }),
      ]);
      const buf = await buildWorkbook({
        exam,
        cls: key,
        students: exam.final![key].students,
        history,
        groups: g.groups,
      });
      download(
        `${exam.name}成绩_${clsLabel(key)}.xlsx`,
        buf,
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      toast(
        history.length > 1
          ? `已导出，含前 ${history.length - 1} 次考试的对比`
          : "已导出（第一次考试，作为基线）",
        "ok",
      );
    } catch (e) {
      toast(`导出失败：${(e as Error).message}`, "warn");
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      className="btn btn-primary btn-sm"
      disabled={busy}
      onClick={() => void excel()}
      title={`「${exam.name}」${clsLabel(key)}成绩表：学生成绩、小组汇总、薄弱点追踪、小题得分、分数段、知识点汇总等 9 张表`}
    >
      <Download size={16} />{" "}
      {busy ? "正在生成…" : `下载 ${clsLabel(key)} 成绩 Excel`}
    </button>
  );
}
