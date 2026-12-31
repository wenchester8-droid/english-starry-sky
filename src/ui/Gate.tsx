import { ArrowRight, BookOpen, GraduationCap, History, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { changePassword, enter } from "../lib/cloud";
import { legacyRecord } from "../lib/recovery";
import type { LoginStage } from "../lib/loginStage";
import { APP_NAME } from "../lib/unit";
import { toast } from "./Toast";
import { Logo } from "./Logo";
import { LoginHeroCarousel } from "./LoginHeroCarousel";
import "./Gate.css";

export function Gate({ initialError }: { initialError: string }) {
  const [record] = useState(legacyRecord);
  const [reg, setReg] = useState(!!record);
  const [stage, setStage] = useState<LoginStage | null>(null);
  const [restore, setRestore] = useState<boolean | null>(null);
  const [name, setName] = useState("");
  const [pass, setPass] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!/^[a-zA-Z0-9\u4e00-\u9fa5]{2,12}$/.test(name.trim()))
      return setError("昵称需要 2 到 12 个汉字、字母或数字");
    if (pass.trim().length < 8) return setError("密码至少 8 位");
    if (reg && pass !== again) return setError("两次输入的密码不一样");
    if (record && restore === null) return setError("请先选择是否恢复本机记录");
    setBusy(true);
    setError("");
    try {
      await enter(
        reg ? "register" : "login",
        name.trim(),
        pass.trim(),
        !!restore,
        reg ? null : stage,
      );
      if (restore) toast("已恢复本机学习记录，并同步到账号", "ok");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="auth-landing">
      <header className="auth-landing-top">
        <Logo compact />
        <span className="auth-site-label">ENGLISH STARRY SKY · 小学与初中</span>
      </header>
      <div className="auth-landing-shell">
        <LoginHeroCarousel busy={busy} />
        <section className="auth-landing-card" aria-labelledby="auth-welcome">
          <p className="auth-overline"><span /> 一起开始</p>
          <h2 id="auth-welcome">欢迎来到{APP_NAME}</h2>
          <p className="auth-landing-sub">一份学习记录，陪伴整个英语成长旅程。</p>
          <form className="gate auth-landing-form" onSubmit={submit}>
            <div className="gate-tabs" role="group" aria-label="学生账号">
              {["学生登录", "注册账号"].map((label, i) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={reg === !!i}
                  className={reg === !!i ? "is-on" : ""}
                  disabled={busy}
                  onClick={() => {
                    setReg(!!i);
                    setStage(null);
                    setPass("");
                    setAgain("");
                    setRestore(null);
                    setError("");
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {record ? (
              <div className="recover-box">
                <strong>
                  <History size={17} />
                  发现本机学习记录
                </strong>
                <p>{record.summary}</p>
                <label>
                  <input
                    type="radio"
                    name="restore"
                    checked={restore === true}
                    onChange={() => setRestore(true)}
                  />
                  这是我的，恢复到{reg ? "新" : "当前"}账号
                </label>
                <label>
                  <input
                    type="radio"
                    name="restore"
                    checked={restore === false}
                    onChange={() => setRestore(false)}
                  />
                  不导入，保留在本机
                </label>
              </div>
            ) : (
              <p className="gate-hint">
                {reg
                  ? "请用昵称注册，不要填写真实姓名。注册后学习进度会自动同步。"
                  : "小学和初中共用一个账号。首次使用请先注册，已有账号可直接登录。"}
              </p>
            )}
            <label className="gate-field">
              <span>学生昵称</span>
              <input
                autoComplete="username"
                required
                maxLength={12}
                placeholder="2 到 12 个字，建议用昵称"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className="gate-field">
              <span>{reg ? "设置密码" : "密码"}</span>
              <input
                type="password"
                autoComplete={reg ? "new-password" : "current-password"}
                required
                maxLength={64}
                placeholder={reg ? "至少 8 位，请记好密码" : "输入账号密码"}
                value={pass}
                onChange={(e) => setPass(e.target.value)}
              />
            </label>
            {reg && (
              <label className="gate-field">
                <span>确认密码</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  maxLength={64}
                  placeholder="再输入一次密码"
                  value={again}
                  onChange={(e) => setAgain(e.target.value)}
                />
              </label>
            )}
            {error && (
              <p className="gate-error" role="alert">
                {error}
              </p>
            )}
            {!reg && (
              <fieldset className="auth-stage-note" disabled={busy}>
                <legend>选择进入学段（可选）</legend>
                <div className="auth-stage-list">
                  <label className={"auth-stage-item" + (stage === "primary" ? " is-selected" : "")}>
                    <input type="radio" name="login-stage" value="primary" checked={stage === "primary"} onChange={() => setStage("primary")} />
                    <BookOpen size={21} aria-hidden="true" /><b>小学</b>
                  </label>
                  <label className={"auth-stage-item" + (stage === "junior" ? " is-selected" : "")}>
                    <input type="radio" name="login-stage" value="junior" checked={stage === "junior"} onChange={() => setStage("junior")} />
                    <GraduationCap size={21} aria-hidden="true" /><b>初中</b>
                  </label>
                </div>
                {stage && <button type="button" className="auth-stage-clear" onClick={() => setStage(null)}>取消选择，按上次设置进入</button>}
              </fieldset>
            )}
            <button
              type="submit"
              className="btn btn-primary btn-xl auth-enter"
              disabled={busy}
            >
              {busy
                ? "请稍候…"
                : (reg ? "注册" : "登录") + (restore ? "并恢复进度" : "并进入")}
              <ArrowRight size={20} />
            </button>
            {record && (
              <p className="muted">
                仅导入自己的记录，已有云端进度不会被覆盖。
              </p>
            )}
          </form>
          <p className="auth-privacy"><ShieldCheck size={17} aria-hidden="true" /> 请使用昵称，学习记录与账号关联。小学和初中共用一个账号。</p>
        </section>
      </div>
      <footer>英语星空 · 人教版中小学英语</footer>
    </main>
  );
}

export function PasswordForm({
  onDone,
  save,
}: {
  onDone?: () => void;
  save?: (pass: string) => Promise<void>;
}) {
  const [current, setCurrent] = useState("");
  const [pass, setPass] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const p = pass.trim();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (p.length < 8) return setError("密码至少 8 位");
    if (p !== again.trim()) return setError("两次输入的不一样");
    setBusy(true);
    setError("");
    try {
      if (save) await save(p);
      else await changePassword(current, p);
      toast("密码改好了，记住它哦", "ok");
      onDone?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="gate" onSubmit={submit}>
      {!save && (
        <label className="gate-field">
          <span>当前密码</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            maxLength={64}
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </label>
      )}
      <label className="gate-field">
        <span>新密码</span>
        <input
          type="password"
          autoComplete="new-password"
          maxLength={64}
          placeholder="8 到 64 位，自己记得住的"
          value={pass}
          onChange={(e) => setPass(e.target.value)}
        />
      </label>
      <label className="gate-field">
        <span>再输一遍</span>
        <input
          type="password"
          autoComplete="new-password"
          maxLength={64}
          value={again}
          onChange={(e) => setAgain(e.target.value)}
        />
      </label>
      {error && (
        <p className="gate-error" role="alert">
          {error}
        </p>
      )}
      <button
        type="submit"
        className="btn btn-primary btn-xl"
        disabled={!p || !again.trim() || busy}
      >
        {busy ? "正在保存…" : "保存新密码"}
      </button>
    </form>
  );
}
