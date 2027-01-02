import { mergePractice } from "../primary/practice";
import { useSyncExternalStore } from "react";
import { mergePrimary } from "../primary/progress";
import { sanitizePrimaryProgress } from "../primary/types";
import { flush, onEdit, sanitizeProgress, sanitizeSettings, store } from "../store/store";
import { exportQa, openStudentQa, onQaChange } from "../store/qa";
import { datasetId, legacyRecord, recoveredKey } from "./recovery";
import { loginStagePatch, type LoginStage } from "./loginStage";

// 独立 Mac 助手仍使用本机模式。
export const CLOUD_ENV = "";
export const DEFAULT_PASS = "123456";
export const FREE_CLASS = "自由学习";
interface Account {
  code: string;
  name: string;
  cls: string;
}
interface Remote {
  code: string;
  name: string;
  updated: number;
  data: { progress: unknown; settings: unknown; qa: unknown } | null;
}

export class CloudError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}
export async function callApi(
  data: Record<string, unknown>,
  request?: Promise<Response | null>,
): Promise<Record<string, unknown>> {
  try {
    const response = await (request ?? fetch("/api/student", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      cache: "no-store",
      signal: AbortSignal.timeout?.(20000),
    }));
    if (!response) throw new CloudError("暂时连不上服务器，请检查网络后重试");
    const body = await response.json();
    if (!response.ok) throw new CloudError(body.error, response.status);
    return body;
  } catch (e) {
    if (e instanceof CloudError) throw e;
    throw new CloudError("暂时连不上服务器，请检查网络后重试");
  }
}

let account: Account | null = null;
type SyncState = "idle" | "saving" | "saved" | "offline" | "conflict";
let sync: { state: SyncState; at: number } = { state: "idle", at: 0 };
const subs = new Set<() => void>();
function subscribe(f: () => void) {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}
function setSync(state: SyncState, at = sync.at) {
  sync = { state, at };
  subs.forEach((f) => f());
}
export const useAccount = () => useSyncExternalStore(subscribe, () => account);
export const useSync = () => useSyncExternalStore(subscribe, () => sync);
export const noTeacher = (a: Account | null) => !a || a.cls === FREE_CLASS;
export const displayName = (a: Account) => a.name;

let timer: number | undefined;
let inflight: Promise<void> | null = null;
let edits = 0;
let saved = 0;
const pending = (code: string) => "student:" + code + ":pending";
function local(key: string, value?: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else if (value !== undefined) localStorage.setItem(key, value);
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

const primaryOnly = (code: string) => "student:" + code + ":primary-only";

// 只自动合并小学学习记录。初中、设置或考点同时修改时保留原来的冲突确认。
function combine(r: Remote) {
  if (r.code !== account?.code || !r.data || sync.state === "conflict") return false;
  const { progress, settings } = store.get();
  if (!progress.primary || progress.datasetId !== datasetId) return false;
  const remote = sanitizeProgress(r.data.progress, datasetId);
  const remoteSettings = sanitizeSettings(r.data.settings);
  const junior = (v: typeof progress) => JSON.stringify({ ...v, primary: undefined, session: null });
  if (local(primaryOnly(r.code)) !== String(sync.at) &&
    (junior(remote) !== junior(progress) || JSON.stringify(remoteSettings) !== JSON.stringify(settings) ||
     JSON.stringify(r.data.qa) !== JSON.stringify(exportQa()))) return false;
  const primary = mergePrimary(progress.primary, remote.primary ?? sanitizePrimaryProgress(null));
  store.openStudent(r.code, datasetId, {
    progress: { ...remote, primary, session: progress.session }, settings: remoteSettings,
  });
  openStudentQa(r.code, r.data.qa);
  local(pending(r.code), String(r.updated));
  local(primaryOnly(r.code), String(r.updated));
  setSync("saving", r.updated);
  return true;
}

function open(r: Remote) {
  // 只有本机确实有完整存档时，才允许断网期间的修改参与同步。
  const prefix = "student:" + r.code + ":";
  const base =
    local(prefix + "word-atlas:v2:" + datasetId) &&
    local(prefix + "qa") &&
    local(prefix + "word-atlas:settings")
      ? local(pending(r.code))
      : null;
  const data =
    base === null
      ? (r.data ?? { progress: null, settings: null, qa: {} })
      : undefined;
  store.openStudent(r.code, datasetId, data);
  // Recover fields omitted by an older offline client before its first save.
  if (base !== null && Number(base) === r.updated && r.data) {
    const localPrimary = store.get().progress.primary;
    const remote = sanitizeProgress(r.data.progress, datasetId).primary;
    const wordStudy = localPrimary?.wordStudy ?? remote?.wordStudy;
    const practice = localPrimary?.practice || remote?.practice
      ? mergePractice(remote?.practice, localPrimary?.practice) : undefined;
    if (wordStudy || practice) store.progress(p => ({ ...p, primary: { ...(p.primary ?? sanitizePrimaryProgress(null)), wordStudy, practice } }), false);
  }
  openStudentQa(r.code, data?.qa);
  loginExpired = false;
  account = { code: r.code, name: r.name, cls: FREE_CLASS };
  edits = base === null ? 0 : 1;
  saved = 0;
  setSync(base !== null ? "saving" : r.updated ? "saved" : "idle", base !== null ? Number(base) : r.updated);
  if (base !== null && Number(base) !== r.updated && !combine(r)) setSync("conflict");
  else if (edits) void save();
}

export async function refresh() {
  const request = window.studentSync;
  delete window.studentSync;
  try {
    open((await callApi({ action: "sync" }, request)) as unknown as Remote);
  } catch (e) {
    if (!(e instanceof CloudError && e.status === 401)) throw e;
  }
}

// 仅重试被明确拒绝的会话请求，不重复提交密码或注册信息。
async function sessionRequest(data: Record<string, unknown>) {
  try {
    return await callApi(data);
  } catch (e) {
    if (!(e instanceof CloudError) || e.status !== 401 || !/MicroMessenger/i.test(navigator.userAgent)) throw e;
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return callApi(data);
  }
}

export async function enter(
  action: "register" | "login",
  name: string,
  pass: string,
  restore: boolean,
  stage?: LoginStage | null,
) {
  if (
    typeof location !== "undefined" &&
    location.protocol === "http:" &&
    !/^(localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.|10\.)/.test(location.hostname)
  ) {
    location.replace("https:" + location.href.slice(5));
    throw new CloudError("正在切换到安全连接，请稍候重新登录");
  }
  const record = restore ? legacyRecord() : null;
  if (restore && !record) throw new CloudError("本机记录已变化，请刷新后重试");
  const r = (await callApi({
    action,
    name,
    pass,
    data: record?.data,
  })) as unknown as Remote;
  if (record) local(recoveredKey, "true");
  // 微信内先确认会话可用，避免进入课本后第一次保存就退回登录页。
  if (/MicroMessenger/i.test(navigator.userAgent)) {
    try {
      await sessionRequest({ action: "check", code: r.code });
    } catch (e) {
      const prefix = action === "register" ? "账号已注册成功。" : "";
      if (e instanceof CloudError && e.status === 401)
        throw new CloudError(prefix + "微信未能保持登录。请点右上角「…」，选择「在浏览器打开」，用同一昵称和密码登录。");
      throw new CloudError(prefix + "暂时无法确认登录状态，请稍后重新登录。");
    }
  }
  local("qishang:guest", null);
  local("qishang:account", null);
  open(r);
  local("student:active", r.code);
  // Explicit login preference is applied only after the real login (including
  // WeChat's session check) and any legacy-record recovery have succeeded.
  // Registration, automatic session refresh and login without a choice retain
  // their original behavior. Reset the URL so an old book share link cannot
  // override the explicitly chosen stage.
  if (action === "login" && stage) {
    const { settings, progress } = store.get();
    const patch = loginStagePatch(stage, settings, progress.primary?.lastBook);
    history.replaceState(history.state, "", "#/");
    if (patch) store.settings(patch);
  }
}

export async function changePassword(current: string, pass: string) {
  await callApi({ action: "password", code: account?.code, current, pass });
}

export let loginExpired = false;

function lock(expired = true) {
  loginExpired = expired;
  window.clearTimeout(timer);
  timer = undefined;
  flush();
  account = null;
  setSync("idle", 0);
}

export async function logout() {
  await save();
  if (!account) return;
  if (edits !== saved)
    throw new CloudError("本机还有未同步进度，请先同步再退出");
  const code = account.code;
  await callApi({ action: "logout", code });
  for (const key of ["qa", "word-atlas:settings", "word-atlas:v2:" + datasetId])
    local("student:" + code + ":" + key, null);
  for (const book of ["3a","3b","4a","4b","5a","5b","6a","6b"]) local("student:"+code+":primary-word-session:"+book, null);
  lock(false);
  local("student:active", null);
  location.hash = "#/";
}

export async function save(retryMerge = true): Promise<void> {
  window.clearTimeout(timer);
  timer = undefined;
  if (inflight) await inflight;
  if (inflight || !account || edits === saved || sync.state === "conflict")
    return;
  const a = account;
  const version = edits;
  const { progress, settings } = store.get();
  const data = {
    progress: { ...progress, session: null },
    settings,
    qa: exportQa(),
  };
  flush();
  setSync("saving");
  let merged = false;
  inflight = sessionRequest({ action: "save", code: a.code, updated: sync.at, data, primaryWordStudy: true })
    .then((r) => {
      if (account !== a) return;
      saved = version;
      local(pending(a.code), saved === edits ? null : String(r.updated));
      if (saved === edits || local(primaryOnly(a.code)) === null) local(primaryOnly(a.code), null);
      else local(primaryOnly(a.code), String(r.updated));
      setSync(saved === edits ? "saved" : "saving", Number(r.updated));
      if (edits !== saved) timer = window.setTimeout(() => void save(), 800);
    })
    .catch(async (e) => {
      if (account !== a) return;
      if (e.status === 409 && retryMerge && store.get().progress.primary) {
        try {
          const r = (await callApi({ action: "sync" })) as unknown as Remote;
          if (account !== a) return;
          if (combine(r)) {
            merged = true;
            return;
          }
        } catch (error) {
          e = error;
        }
      }
      if (account !== a) return;
      if (e.status === 401) lock();
      else setSync(e.status === 409 ? "conflict" : "offline");
    })
    .finally(() => {
      inflight = null;
    });
  await inflight;
  if (merged && account === a) await save(false);
}

export async function resolveConflict() {
  const r = (await callApi({ action: "sync" })) as unknown as Remote;
  if (r.code !== account?.code) return lock();
  if (confirm("其他设备也更新了进度。确定用本机记录替换云端记录吗？")) {
    setSync("idle", r.updated);
    await save();
  } else if (confirm("改用云端记录？本机未同步的修改将被替换。")) {
    local(pending(r.code), null);
    open(r);
    location.reload();
  }
}

/** 点读先持久化待传标志，连续学习时最长每 30 秒提交一批。 */
export function queuePrimaryEdit(immediate = false) {
  flush();
  if (!account) return;
  if (saved === edits) local(primaryOnly(account.code), String(sync.at));
  edits++;
  local(pending(account.code), String(sync.at));
  if (sync.state === "conflict") return;
  if (sync.state !== "offline") setSync("saving");
  if (immediate || timer === undefined) {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void save(), immediate ? 1200 : 30000);
  }
}

function touch() {
  if (!account) return;
  local(primaryOnly(account.code), null);
  edits++;
  local(pending(account.code), String(sync.at));
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void save(), 1200);
}

if (
  typeof window !== "undefined" &&
  import.meta.env.VITE_LOCAL_GRADING !== "true"
) {
  onEdit(touch);
  onQaChange(touch);
  document.addEventListener(
    "visibilitychange",
    () => document.visibilityState === "hidden" && void save(),
  );
  window.addEventListener("pagehide", () => void save());
  window.addEventListener("online", () => void save());
  window.addEventListener("storage", (e) => {
    if (e.key === "student:active" && e.newValue !== account?.code)
      location.reload();
  });
}
