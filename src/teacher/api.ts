/* 老师端调云函数 api 里的阅卷操作（teacher.js）：带上老师的 code + token。考试数据、题目表、批改任务都在这里存取。 */
import { CLOUD_ENV, CloudError, callApi } from "../lib/cloud";
import { teacherLogout } from "../lib/teacher";
import type { TeacherAccount } from "../lib/teacher";

import { LOCAL_GRADING } from "./mode";
import { sessionCall } from "./session";

export type QType = "choice" | "fill" | "dialog" | "essay";
export interface KeyRow {
  no: string;
  section?: string;
  type: QType;
  score: number;
  answer: string;
  kp: string;
  note?: string;
}
export interface AnswerKey {
  title?: string;
  full: number;
  questions: KeyRow[];
  essay?: { topic?: string; points?: string[]; words?: string };
}
export type ExamStatus = "draft" | "key-ready" | "grading" | "review" | "done";
export interface Exam {
  id: string;
  name: string;
  date: string;
  classes: string[];
  status: ExamStatus;
  key?: AnswerKey;
  /** 读试卷 / 答案时用的文件名，方便老师认 */
  files?: { paper?: string; answer?: string };
  /** AI 正在整理题目表：任务号和开始时间。老师离开页面再回来，按它接着等结果 */
  keyJob?: { id: string; started: number };
  /** 各班的答卷：文件名、页数、分界线、开始批改的时间 */
  sheets?: Record<string, import("./Sheets").SheetInfo>;
  /** 复核时老师的改动（对人、待核对、改分、看过） */
  review?: Record<string, import("./Review").ClassReview>;
  /** 从以前的知识点档案导进来的（只有知识点得分和总分，没有题目表） */
  imported?: boolean;
  /** 从电脑上的成绩表导进来的（有题目表和每人每题得分，没有答卷 PDF） */
  source?: "excel";
  /** 入档后的每人每题得分和知识点得分 */
  final?: Record<string, import("./Review").ClassFinal>;
}
export interface ExamBrief {
  id: string;
  name: string;
  date: string;
  classes: string[];
  status: ExamStatus;
  full?: number;
  imported?: boolean;
  updated: number;
}

export async function tcall<T = Record<string, unknown>>(
  t: TeacherAccount,
  action: string,
  data: Record<string, unknown> = {},
): Promise<T> {
  if (LOCAL_GRADING) {
    const response = await fetch("/local-grading/api", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, ...data }),
    });
    const body = await response.json();
    if (!response.ok) throw new CloudError(body.error || "本机阅卷请求失败", response.status);
    return body as T;
  }
  if (!CLOUD_ENV) return sessionCall(action, data) as T;
  try {
    return (await callApi({
      action,
      code: t.code,
      token: t.token,
      ...data,
    })) as T;
  } catch (e) {
    // token 失效（在别处改了密码等）：退回登录页
    if (e instanceof CloudError && e.status === 403) teacherLogout();
    throw e;
  }
}

export const newId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export interface Job<R> {
  state: "running" | "done" | "failed";
  result?: R;
  error?: string;
  cost?: number;
  sec?: number;
  /** 云端最后一次写这个任务的时间（status 带回来） */
  updated?: number;
}

/**
 * 发出一个要跑很久的任务（批改、整理题目表），然后每隔几秒去问结果。
 * 发请求那一下网页可能先超时断开，没关系，云函数会接着跑完把结果存好。
 */
export async function runJob<R>(
  t: TeacherAccount,
  action: string,
  data: Record<string, unknown>,
  onTick?: (sec: number) => void,
  maxSec = 900,
  /** 发出去之前先告诉调用方任务号（存起来，离开页面回来能接着等） */
  onId?: (id: string, started: number) => Promise<void> | void,
): Promise<Job<R>> {
  const id = newId();
  const started = Date.now();
  await onId?.(id, started);
  let sendError: unknown = null;
  void tcall(t, action, { ...data, id }).catch((e) => (sendError = e));
  return waitJob<R>(t, id, started, onTick, maxSec, () => sendError);
}

/** 等一个已经发出去的任务出结果（离开页面再回来时也用它接着等） */
export async function waitJob<R>(
  t: TeacherAccount,
  id: string,
  started: number,
  onTick?: (sec: number) => void,
  maxSec = 900,
  sendError: () => unknown = () => null,
): Promise<Job<R>> {
  for (;;) {
    await new Promise((r) => setTimeout(r, 4000));
    const sec = Math.round((Date.now() - started) / 1000);
    onTick?.(sec);
    const failure = sendError();
    if (LOCAL_GRADING && failure instanceof Error) throw failure;
    const r = await tcall<{ jobs: Record<string, Job<R> | null> }>(
      t,
      "status",
      { ids: [id] },
    ).catch(() => null);
    const job = r?.jobs?.[id];
    if (job && job.state !== "running") return job;
    // 任务一直没出现：多半是请求根本没发到（断网等）
    if (!job && sec > 40) {
      const err = sendError();
      throw err instanceof Error
        ? err
        : new CloudError("任务没有发出去，检查网络后再试");
    }
    if (sec > maxSec) throw new CloudError("等太久了，稍后刷新页面再看看");
  }
}
