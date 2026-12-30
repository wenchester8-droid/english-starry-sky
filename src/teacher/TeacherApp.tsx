import "./teacher.css";
import { AI_GRADING, LOCAL_GRADING } from "./mode";
import {
  BarChart3,
  ClipboardCheck,
  Compass,
  FilePlus2,
  House,
  KeyRound,
  LogOut,
  Settings,
  Plus,
  Trash2,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import { startTour } from "./tour";
import { useBlockStrayDrop } from "../ui/useDrop";
import { useEffect, useState } from "react";
import {
  clsLabel,
  removeTeacherClass,
  syncTeacherClasses,
  teacherChangePassword,
  teacherLogout,
  useTeacher,
  type TeacherAccount,
} from "../lib/teacher";
import { CLOUD_ENV } from "../lib/cloud";
import { Logo } from "../ui/Logo";
import { PasswordForm } from "../ui/Gate";
import { AdminContact } from "../ui/AdminContact";
import { Sheet } from "../ui/Sheet";
import { Toasts, toast } from "../ui/Toast";
import { GradePage } from "./Grade";
import { HomePage } from "./Home";
import { ReportPage } from "./Report";
import { tcall } from "./api";
import { RosterUpload } from "./RosterUpload";
import { RubricPanel } from "./Rubric";

/* 老师端：老师登录后看到的整套页面（和学生的学习页分开）。
   首页是四个大入口 + 最近的考试（和小程序一样）；三个菜单：新建考试（试卷、答案、题目表）、AI阅卷（上传答卷、批改、复核、入档）、学情（报告、对比、导出 Excel）；
   班级、主观题评分标准、改密码、退出放在右上角的「设置中心」里。
   地址用 #/t/阅卷 这样的形式，刷新后还停在原来的菜单。 */

type Tab = "home" | "exam" | "grade" | "report";
const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: "home", label: "首页", icon: House },
  { id: "exam", label: "新建考试", icon: FilePlus2 },
  { id: "grade", label: AI_GRADING ? "AI阅卷" : "阅卷", icon: ClipboardCheck },
  { id: "report", label: "学情", icon: BarChart3 },
];
const isTab = (v: string): v is Tab => TABS.some((t) => t.id === v);
const tabFromHash = (): Tab => {
  const v = location.hash.replace(/^#\/t\/?/, "").split(/[/?]/)[0];
  return isTab(v) ? v : "home";
};

export default function TeacherApp() {
  const teacher = useTeacher();
  useBlockStrayDrop();
  const [tab, setTab] = useState<Tab>(tabFromHash);
  const [account, setAccount] = useState(false);

  useEffect(() => {
    if (!TABS.some((t) => location.hash.startsWith(`#/t/${t.id}`)))
      history.replaceState(null, "", `#/t/${tab}`);
    const on = () => setTab(tabFromHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [tab]);
  useEffect(() => {
    void syncTeacherClasses().catch(() => {
      /* 没网就先用本机存的 */
    });
  }, []);
  // 老师端一律白底（老师要求），不跟系统的深色模式
  useEffect(() => {
    const root = document.documentElement;
    const before = root.getAttribute("data-theme");
    root.setAttribute("data-theme", "light");
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", "#F6F1E7");
    return () => {
      if (before) root.setAttribute("data-theme", before);
      else root.removeAttribute("data-theme");
    };
  }, []);

  if (!teacher) return null;
  const noClass = teacher.mine.length === 0;

  return (
    <div className="app teacher-app">
      <header className="topbar">
        <div className="topbar-brand">
          <a className="topbar-logo" href="#/t/home" aria-label="阅卷首页">
            <Logo compact />
          </a>
          <span className="teacher-badge">阅卷</span>
        </div>
        <nav className="topnav" aria-label="阅卷导航">
          {TABS.map(({ id, label }) => (
            <a
              key={id}
              href={`#/t/${id}`}
              className={tab === id ? "is-on" : ""}
              aria-current={tab === id ? "page" : undefined}
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="topbar-tools">
          <button
            type="button"
            className="teacher-who"
            onClick={() => setAccount(true)}
            aria-label="设置中心"
          >
            <Settings size={18} />
            <span>设置中心</span>
          </button>
        </div>
      </header>

      <main className="main" id="main">
        {!CLOUD_ENV && (
          <div className="page">
            <p>{LOCAL_GRADING ? "班级、答卷和成绩保存在这台 Mac。主观题图片会发送给 AI 模型批改，姓名与填空由老师在本机复核。" : "本次考试和答卷只在当前网页里使用，刷新或关闭网页后会清空。需要留底时可导出 Excel。"}</p>
          </div>
        )}
        <div className="page teacher-page" key={noClass ? "new" : tab}>
          {noClass ? (
            <FirstClass teacher={teacher} />
          ) : (
            <>
              {tab === "home" && (
                <HomePage
                  teacher={teacher}
                  onSettings={() => setAccount(true)}
                  onFeedback={() => {
                    setAccount(true);
                    // 设置中心打开后滚到最下面的「意见反馈」
                    setTimeout(
                      () => document.getElementById("feedback")?.scrollIntoView({ behavior: "smooth" }),
                      350,
                    );
                  }}
                />
              )}
              {tab === "exam" && <GradePage teacher={teacher} mode="setup" />}
              {tab === "grade" && <GradePage teacher={teacher} mode="grade" />}
              {tab === "report" && <ReportPage teacher={teacher} />}
            </>
          )}
        </div>
      </main>

      <nav className="tabbar" aria-label="阅卷导航">
        {TABS.map(({ id, label, icon: Icon }) => (
          <a
            key={id}
            href={`#/t/${id}`}
            className={tab === id ? "is-on" : ""}
            aria-current={tab === id ? "page" : undefined}
          >
            <Icon size={22} strokeWidth={tab === id ? 2.1 : 1.7} />
            <span>{label}</span>
          </a>
        ))}
      </nav>

      <Sheet open={account} onClose={() => setAccount(false)} label="设置中心">
        <div className="teacher-page account-sheet">
          <Mine
            teacher={teacher}
            onTour={() => {
              setAccount(false);
              location.hash = "#/t/home";
              window.setTimeout(() => void startTour(teacher.code), 600);
            }}
          />
        </div>
      </Sheet>
      {teacher.mustChange && <FirstPassword teacher={teacher} />}
      <Toasts />
    </div>
  );
}

/** 第一次登录还是 123456：先改密码 */
function FirstPassword({ teacher }: { teacher: TeacherAccount }) {
  return (
    <div
      className="onboard"
      role="dialog"
      aria-modal="true"
      aria-label="设置密码"
    >
      <div className="onboard-card">
        <div className="onboard-body">
          <p className="eyebrow">{teacher.name}老师</p>
          <h1 className="display">先设一个自己的密码</h1>
          <p className="muted">
            现在用的是初始密码
            123456。老师端能看到学生答卷和成绩，请改成只有你知道的密码。
          </p>
          <PasswordForm save={teacherChangePassword} />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={teacherLogout}
          >
            退出
          </button>
        </div>
      </div>
    </div>
  );
}

/** 新老师一个班都没有：先建班。班是谁建的就是谁的，别的老师看不到 */
function FirstClass({ teacher }: { teacher: TeacherAccount }) {
  return (
    <section className="panel teacher-picker">
      <p className="eyebrow">{CLOUD_ENV ? `${teacher.name}老师，欢迎` : "阅卷"}</p>
      <h1 className="display">先创建你的班级</h1>
      <p className="muted">
        {CLOUD_ENV
          ? "填上班级名，粘贴学生名字。之后阅卷和学情按班级组织。"
          : "输入班级名并粘贴学生名单。"}
      </p>
      <RosterUpload teacher={teacher} />
    </section>
  );
}

/** 我的班级：每个班一行（人数 +「加学生」），下面一个「新建班级」 */
function MyClasses({ teacher }: { teacher: TeacherAccount }) {
  /** 正在往哪个班加学生；"new" 是正在新建班级 */
  const [open, setOpen] = useState<string | null>(null);
  /** 正在看哪个班的名单（可以删学生） */
  const [view, setView] = useState<string | null>(null);
  /** 正在删除哪个班（要输入班级名确认） */
  const [del, setDel] = useState<string | null>(null);
  const [roster, setRoster] = useState<Record<string, Student[]>>({});
  const load = (c: string) =>
    void tcall<{ students: Student[] }>(teacher, "classRoster", { cls: c })
      .then((r) => setRoster((m) => ({ ...m, [c]: r.students })))
      .catch(() => {
        /* 人数拿不到就不显示 */
      });
  useEffect(() => {
    teacher.mine.forEach(load);
  }, [teacher.mine.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="panel">
      <p className="eyebrow">我的班级</p>
      {open === "new" ? (
        <div className="class-new-form">
          <p className="teacher-card-title">新建班级</p>
          <RosterUpload
            teacher={teacher}
            onDone={(c) => {
              load(c);
              setOpen(null);
            }}
            onCancel={() => setOpen(null)}
          />
        </div>
      ) : (
        <button
          type="button"
          className="btn btn-primary btn-sm class-new"
          onClick={() => setOpen("new")}
        >
          <Plus size={16} /> 新建班级
        </button>
      )}
      {teacher.mine.length === 0 && <p className="muted">还没有班级。</p>}
      <ul className="class-list">
        {teacher.mine.map((c) => (
          <li key={c}>
            <div className="class-row">
              <b>{clsLabel(c)}</b>
              <small>{roster[c] ? `${roster[c].length} 人` : ""}</small>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-expanded={view === c}
                onClick={() => {
                  setView(view === c ? null : c);
                  setOpen(null);
                }}
              >
                <Users size={16} /> {view === c ? "收起名单" : "名单"}
              </button>
              {open !== c && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setOpen(c);
                    setView(null);
                  }}
                >
                  <UserPlus size={16} /> 加学生
                </button>
              )}
            </div>
            {del === c ? (
              <ClassDelete
                teacher={teacher}
                cls={c}
                onClose={() => setDel(null)}
              />
            ) : (
              <button
                type="button"
                className="btn btn-ghost btn-sm danger-link class-del"
                onClick={() => {
                  setDel(c);
                  setOpen(null);
                  setView(null);
                }}
              >
                <Trash2 size={15} /> 删除班级
              </button>
            )}
            {view === c && (
              <RosterList
                teacher={teacher}
                cls={c}
                students={roster[c] ?? []}
                onRemoved={(code) =>
                  setRoster((m) => ({
                    ...m,
                    [c]: (m[c] ?? []).filter((x) => x.code !== code),
                  }))
                }
              />
            )}
            {open === c && (
              <RosterUpload
                key={c}
                teacher={teacher}
                cls={c}
                onDone={(x) => {
                  // 加好了就收起，回到班级列表（结果在提示条里）
                  load(x);
                  setOpen(null);
                }}
                onCancel={() => setOpen(null)}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 删除班级：老师定的规则是这个班相关的全部都删（学生账号和进度、小组、这个班的考试成绩），不能恢复。要输入班级名才能删 */
function ClassDelete({
  teacher,
  cls,
  onClose,
}: {
  teacher: TeacherAccount;
  cls: string;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  /** 删除班级要确认两次（老师定的）：先问是不是已经不教这个班了，再输入班级名 */
  const [sure, setSure] = useState(false);
  const ok = typed.trim().replace(/^([0-9.]+)班$/, "$1") === cls;
  const remove = async () => {
    setBusy(true);
    try {
      await tcall(teacher, "classDelete", { cls, confirm: typed.trim() });
      removeTeacherClass(cls);
      toast(`${clsLabel(cls)}已删除`, "ok");
      onClose();
    } catch (e) {
      toast(`没删成：${(e as Error).message}`, "warn");
      setBusy(false);
    }
  };
  if (!sure)
    return (
      <div className="class-delete">
        <p>
          <b>你已经不教{clsLabel(cls)}了吗？</b>
        </p>
        <p className="muted">
          删除班级会把这个班的名单、小组、考试和成绩全部删掉，不能恢复。一般是带完这一届、不再教这个班时才删。
        </p>
        <div className="row-btns">
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => setSure(true)}
          >
            已经不教了
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
          >
            还在教
          </button>
        </div>
      </div>
    );
  return (
    <div className="class-delete">
      <p>
        <b>删除{clsLabel(cls)}，下面这些会全部删掉，不能恢复：</b>
      </p>
      <ul>
        <li>这个班的学生名单</li>
        <li>这个班的小组名单</li>
        <li>
          这个班的考试和成绩：只考这个班的考试整份删掉；和别的班一起考的，只删这个班的答卷、批改和成绩（学情里也就看不到了）
        </li>
      </ul>
      <p className="muted">
        要留成绩，先到「学情」最下面把这个班的 Excel 导出来。
      </p>
      <label className="gate-field">
        <span>确定要删，请输入班级名「{cls}」</span>
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={cls}
          maxLength={13}
        />
      </label>
      <div className="row-btns">
        <button
          type="button"
          className="btn btn-danger btn-sm"
          disabled={!ok || busy}
          onClick={() => void remove()}
        >
          <Trash2 size={15} /> {busy ? "正在删除…" : "永久删除这个班"}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={busy}
          onClick={onClose}
        >
          不删了
        </button>
      </div>
    </div>
  );
}

interface Student {
  code: string;
  name: string;
}

/** 一个班的名单：每人一个「删」，要点两次（第一次变成「确定删？」）。只删名单，学习进度和已入档的成绩都留着 */
function RosterList({
  teacher,
  cls,
  students,
  onRemoved,
}: {
  teacher: TeacherAccount;
  cls: string;
  students: Student[];
  onRemoved: (code: string) => void;
}) {
  const [ask, setAsk] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const remove = async (s: Student) => {
    setBusy(s.code);
    try {
      await tcall(teacher, "rosterRemove", { cls, stu: s.code });
      onRemoved(s.code);
      toast(`已把「${s.name}」从${clsLabel(cls)}名单里删掉`, "ok");
    } catch (e) {
      toast(`没删成：${(e as Error).message}`, "warn");
    } finally {
      setBusy(null);
      setAsk(null);
    }
  };
  return (
    <div className="roster-list">
      <p className="muted">
        删掉的学生以后阅卷不会再对到他；他已经入档的成绩还在。这里的名单只给老师端用，和学生端账号不相通。点「删」后要再点一次「确定删」。
      </p>
      {students.length === 0 && <p className="muted">名单里还没有学生。</p>}
      <ul>
        {students.map((s) => (
          <li key={s.code}>
            <span>
              <small>{s.code}</small> {s.name || "（没填名字）"}
            </span>
            {ask === s.code ? (
              <span className="row-btns">
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={busy === s.code}
                  onClick={() => void remove(s)}
                >
                  {busy === s.code ? "正在删…" : "确定删"}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setAsk(null)}
                >
                  不删
                </button>
              </span>
            ) : (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setAsk(s.code)}
              >
                <Trash2 size={15} /> 删
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Mine({ teacher, onTour }: { teacher: TeacherAccount; onTour: () => void }) {
  const [editing, setEditing] = useState<"password" | null>(null);
  return (
    <>
      <header className="page-head">
        <p className="eyebrow">设置中心</p>
        <h1 className="display">{CLOUD_ENV ? `${teacher.name}老师` : "阅卷设置"}</h1>
      </header>
      <MyClasses teacher={teacher} />
      {AI_GRADING && <RubricPanel teacher={teacher} />}
      <section className="panel">
        {editing === "password" && (
          <PasswordForm
            save={teacherChangePassword}
            onDone={() => setEditing(null)}
          />
        )}
        <div className="row-btns">
          {CLOUD_ENV && editing !== "password" && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setEditing("password")}
            >
              <KeyRound size={18} /> 修改密码
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              if (CLOUD_ENV) teacherLogout();
              location.hash = "#/";
            }}
          >
            <LogOut size={18} /> 退出阅卷
          </button>
          <button type="button" className="btn btn-ghost" onClick={onTour}>
            <Compass size={18} /> 再看一遍使用导览
          </button>
        </div>
      </section>
      <section className="panel" id="feedback">
        <h2 className="teacher-card-title">意见反馈</h2>
        <p className="muted">用着有问题、有想法，欢迎告诉管理员。</p>
        <AdminContact tip="扫下面的二维码，加管理员微信" />
      </section>
    </>
  );
}
