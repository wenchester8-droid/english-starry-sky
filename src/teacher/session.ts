import type { Exam, Job } from "./api";

const exams = new Map<string, { exam: Exam; updated: number }>();
const rosters = new Map<string, { code: string; name: string }[]>();
const groups = new Map<string, unknown>();
const jobs = new Map<string, Job<unknown>>();

export function sessionCall(action: string, data: Record<string, unknown>) {
  const cls = String(data.cls ?? "");
  const id = String(data.id ?? "");
  const students = rosters.get(cls) ?? [];
  switch (action) {
    case "examList":
      return { exams: Array.from(exams.values(), ({ exam, updated }) => ({
        id: exam.id, name: exam.name, date: exam.date, classes: exam.classes,
        status: exam.status, full: exam.key?.full, imported: exam.imported, updated,
      })).sort((a, b) => b.updated - a.updated) };
    case "examGet": {
      const row = exams.get(id);
      if (!row) throw new Error("这次考试不在当前页面中，请从阅卷首页重新开始。");
      return { exam: row.exam };
    }
    case "examSave": {
      const exam = data.exam as Exam;
      exams.set(exam.id, { exam, updated: Date.now() });
      return {};
    }
    case "examDelete":
      exams.delete(id);
      for (const key of jobs.keys()) if (key.startsWith(`${id}-`)) jobs.delete(key);
      return {};
    case "classRoster":
      return { students };
    case "rosterUpload": {
      const names = [...new Set(data.names as string[])];
      const existing = new Set(students.map((s) => s.name));
      const fresh = names.filter((name) => !existing.has(name));
      const next = Math.max(0, ...students.map((s) => Number(s.code))) + 1;
      rosters.set(cls, [...students, ...fresh.map((name, i) => ({ code: String(next + i), name }))]);
      return { created: !existing.size, added: fresh.length, kept: names.length - fresh.length, missing: [] };
    }
    case "rosterRemove":
      rosters.set(cls, students.filter((s) => s.code !== String(data.stu)));
      return {};
    case "classDelete": {
      rosters.delete(cls);
      groups.delete(cls);
      let removed = 0;
      for (const { exam } of exams.values()) {
        if (!exam.classes.includes(cls)) continue;
        const classes = exam.classes.filter((c) => c !== cls);
        if (!classes.length) {
          exams.delete(exam.id);
          removed++;
          continue;
        }
        const { sheets, review, final } = structuredClone(exam);
        if (sheets) delete sheets[cls];
        if (review) delete review[cls];
        if (final) delete final[cls];
        exams.set(exam.id, { exam: { ...exam, classes, sheets, review, final }, updated: Date.now() });
      }
      return { exams: removed };
    }
    case "groupsGet":
      return { groups: groups.get(cls) ?? [] };
    case "groupsSave":
      groups.set(cls, data.groups);
      return {};
    case "status":
      return { jobs: Object.fromEntries((data.ids as string[]).map((key) => [key, jobs.get(key) ?? null])) };
    case "gradePage":
      jobs.set(id, { state: "done", result: data.half === "top" ? { answers: data.omr ?? {} } : {} });
      return {};
    default:
      throw new Error("此操作需要已停用的云端服务。");
  }
}
