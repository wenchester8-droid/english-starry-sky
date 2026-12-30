import { useState } from "react";
import { PasswordForm } from "./Gate";
import { Sheet } from "./Sheet";
import { displayName, FREE_CLASS, logout, save, resolveConflict, useAccount, useSync } from "../lib/cloud";

export function AccountBar() {
  const account = useAccount();
  const sync = useSync();
  const [pw, setPw] = useState(false);
  if (!account) return null;
  const time = sync.at ? new Date(sync.at).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }) : "";
  const status =
    sync.state === "conflict" ? "其他设备的进度有更新，请选择保留哪一份" : sync.state === "saving" ? "正在同步…" : sync.state === "offline" ? "进度暂未同步，已保留在本机" : time ? `已同步到云端 · ${time}` : "进度会自动同步到云端";
  const out = async () => {
    if (!confirm("确定退出当前账号？下次用相同的昵称和密码登录即可继续学习。")) return;
    await logout().catch((e) => alert(e.message));
  };
  return (
    <section className="account-bar">
      <div>
        <b>
          {displayName(account)}
          {account.cls === FREE_CLASS && <em className="account-tag">自由学习</em>}
        </b>
        <small className={sync.state === "offline" ? "is-warn" : ""}>{status}</small>
      </div>
      {sync.state === "conflict" && (
        <button className="btn btn-primary btn-sm" onClick={() => void resolveConflict().catch((e) => alert(e.message))}>选择进度</button>
      )}
      {sync.state === "offline" && (
        <button className="btn btn-ghost btn-sm" onClick={() => void save()}>
          重试
        </button>
      )}
      <button className="btn btn-ghost btn-sm" onClick={() => setPw(true)}>
        改密码
      </button>
      <button className="btn btn-ghost btn-sm" onClick={out}>
        退出
      </button>
      <Sheet open={pw} onClose={() => setPw(false)} label="改密码">
        <h2 className="display">改密码</h2>
        <p className="muted">改完后，别的手机上要用新密码重新登录。</p>
        <PasswordForm onDone={() => setPw(false)} />
      </Sheet>
    </section>
  );
}
