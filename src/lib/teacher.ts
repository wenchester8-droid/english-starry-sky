/* 老师端的登录状态：和学生账号分开存，老师登录不会动本机的学生进度。
   老师账号在「教师」班里（老师页名单加），登录后拿到 token，阅卷、学情都带着它调云函数。 */
import { useSyncExternalStore } from "react";
import { CLOUD_ENV, CloudError, callApi } from "./cloud";

import { LOCAL_GRADING } from "../teacher/mode";

export interface TeacherAccount {
  code: string;
  token: string;
  name: string;
  /** 还在用初始密码 123456 */
  mustChange: boolean;
  /** 自己建的班（别的老师看不到）；新老师是空的，要先建班 */
  mine: string[];
}

const KEY = "qishang:teacherSession";
const TEACHER_CLS = "教师";

let teacher: TeacherAccount | null = (() => {
  if (!CLOUD_ENV) return { code: "temporary", token: "", name: "", mustChange: false, mine: [] };
  try {
    const t = JSON.parse(localStorage.getItem(KEY) || "null");
    return t && typeof t.token === "string" ? (t as TeacherAccount) : null;
  } catch {
    return null;
  }
})();

const subs = new Set<() => void>();
const set = (t: TeacherAccount | null) => {
  teacher = t;
  if (CLOUD_ENV) try {
    if (t) localStorage.setItem(KEY, JSON.stringify(t));
    else localStorage.removeItem(KEY);
  } catch {
    /* 隐私模式存不了，就只在这次打开时有效 */
  }
  subs.forEach((f) => f());
};

export const useTeacher = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => teacher,
  );

/** 老师自己注册（要邀请码），成功后直接进老师端 */
export async function teacherRegister(
  name: string,
  pass: string,
  invite: string,
) {
  await callApi({ action: "teacherRegister", name, pass, invite });
  return teacherLogin(name, pass);
}

export async function teacherLogin(name: string, pass: string) {
  const r = (await callApi({ action: "teacherLogin", name, pass })) as {
    token: string;
    code: string;
    name?: string;
    mustChange: boolean;
    classes?: string[];
  };
  // 登录后一律先进老师端首页（地址栏里可能还是学生页的地址）
  history.replaceState(null, "", "#/t/home");
  set({
    code: String(r.code),
    token: r.token,
    name: r.name || name,
    mustChange: r.mustChange,
    mine: r.classes ?? [],
  });
  return teacher!;
}

export const teacherLogout = () => set(null);

/** 老师建了新班：加进自己的班 */
export function addTeacherClass(cls: string) {
  if (!teacher || teacher.mine.includes(cls)) return;
  const mine = [...teacher.mine, cls].sort((x, y) =>
    x.localeCompare(y, "zh", { numeric: true }),
  );
  set({ ...teacher, mine });
}

/** 老师删了一个班：从自己的班里拿掉 */
export function removeTeacherClass(cls: string) {
  if (teacher) set({ ...teacher, mine: teacher.mine.filter((c) => c !== cls) });
}

/** 打开老师端时向云端再要一次自己的班（以前的版本存的是自己选的班，可能有别人的） */
export async function syncTeacherClasses() {
  const t = teacher;
  if (!t || (!CLOUD_ENV && !LOCAL_GRADING)) return;
  const r = LOCAL_GRADING ? await (await import("../teacher/api")).tcall<{ classes: string[] }>(t, "classList") : (await callApi({
    action: "classList",
    code: t.code,
    token: t.token,
  })) as { classes?: string[] };
  const mine = r.classes ?? [];
  if (teacher === t && mine.join() !== t.mine.join()) set({ ...t, mine });
}

/** 老师改密码：沿用学生的改密码接口（账号在「教师」班） */
export async function teacherChangePassword(pass: string) {
  if (!teacher) throw new CloudError("请先登录");
  const r = await callApi({
    action: "password",
    cls: TEACHER_CLS,
    code: teacher.code,
    token: teacher.token,
    pass,
  });
  set({ ...teacher, token: String(r.token), mustChange: false });
}

/** 班级名显示成「7.5班」，非数字的（如「教师」）原样 */
export const clsLabel = (c: string) => (/^[0-9.]+$/.test(c) ? `${c}班` : c);
