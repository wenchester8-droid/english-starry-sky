import { Check, Palette } from "lucide-react";
import { useState } from "react";
import { SkinPreview } from "../ui/SkinPreview";
import { PRIMARY_SKINS } from "../store/gameState";
import { store } from "../store/store";
import { Sheet } from "../ui/Sheet";
import "../styles/agent.css";
import "../styles/delta.css";
import "../styles/fantasy.css";
import "../styles/genshin.css";
import "../styles/pixel-cafe.css";
import "../styles/worlds.css";
import "../styles/tools.css";

export function PrimarySkins({ skin }: { skin?: string }) {
  const [open, setOpen] = useState(!skin);
  function choose(id: string) {
    if (skin !== id) store.settings({ primarySkin: id });
    setOpen(false);
  }
  const title = skin ? "切换皮肤" : "欢迎来到英语星空！";
  return <>
    <button className="icon-btn skin-btn" aria-label="切换皮肤" title="切换皮肤" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <Palette size={19} />
    </button>
    <Sheet wide open={open} label={title} className="primary-skins" onClose={() => choose(skin ?? "base")}>
      <h2>{title}</h2>
      <p className="muted">选一个喜欢的世界，随时可以换。</p>
      <div className="skin-grid">
        {PRIMARY_SKINS.map(k => <button key={k.id} aria-pressed={skin === k.id} onClick={() => choose(k.id)}>
          <SkinPreview id={k.id} />
          <span>{k.name}{skin === k.id && <Check size={16} />}</span>
        </button>)}
      </div>
      {!skin && <button className="btn btn-ghost" onClick={() => choose("base")}>先跳过</button>}
    </Sheet>
  </>;
}
