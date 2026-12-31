import { useSyncExternalStore } from "react";

export interface Qa {
  n: number;
  ok: number;
  last: boolean;
  kp: string;
  at: number;
}
let qa: Record<string, Qa> = {};
let qaKey = "";
const subs = new Set<() => void>();
export function record(key: string, kp: string, ok: boolean) {
  const r = qa[key] ?? { n: 0, ok: 0, last: false, kp, at: 0 };
  qa = { ...qa, [key]: { n: r.n + 1, ok: r.ok + (ok ? 1 : 0), last: ok, kp, at: Date.now() } };
  try {
    localStorage.setItem(qaKey, JSON.stringify(qa));
  } catch {
    /* 存不了就只在这次打开时有效 */
  }
  subs.forEach((f) => f());
}
export const useQa = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    () => qa,
  );
/** 做了考点题时通知，云同步用 */
export const onQaChange = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
/** 备份 / 恢复时一起带上考点进度 */
export const exportQa = () => qa;
export function openStudentQa(code: string, data?: unknown) {
  qaKey = "student:" + code + ":qa";
  qa = {};
  try {
    qa = data ?? JSON.parse(localStorage.getItem(qaKey) || "{}");
    if (data) localStorage.setItem(qaKey, JSON.stringify(qa));
  } catch {
    // 无法写入时，仍使用这次登录从云端读取的记录。
  }
}

