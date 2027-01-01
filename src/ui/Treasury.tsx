import { CalendarCheck, Check, Crown, Lightbulb, Lock, Music, Shirt, Sparkles } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { SkinPreview } from "./SkinPreview";
import { burst } from "../lib/burst";
import { ChestArt, ChestPanel, useChests } from "./Chest";
import { Sheet } from "./Sheet";
import { ScratchFoil } from "./Scratch";
import { AMBIENCE_ICONS } from "./ambienceIcons";
import { AMBIENCE, type AmbienceId } from "../lib/ambience";
import { CAT_NAME, FACTS } from "../lib/facts";
import type { FactCat } from "../lib/facts/types";
import { chooseCoupon, COUPON_CHOICES, COUPONS, couponExpiry, type Coupon, isExpired, factKinds, FREE_MUSIC, FX, MUSIC, musicOrder, pickFx, pickSkin, redeemCoupon, SKIN_COST, SKINS, unlockSkin } from "../store/game";
import { store, useStore } from "../store/store";
import { noTeacher, useAccount } from "../lib/cloud";
import { useMusicUnlocked } from "./Ambience";
import { toast } from "./Toast";

const fmt = (t: number) => {
  const d = new Date(t);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
};

type Shelf = "music" | "fx" | "patch" | "facts";
/** 收藏的四类（老师定的顺序）：补签卡、环境音乐、星图特效、冷知识卡 */
const TABS = [
  ["patch", CalendarCheck, "补签卡"],
  ["music", Music, "环境音乐"],
  ["fx", Sparkles, "星图特效"],
  ["facts", Lightbulb, "冷知识卡"],
] as const;
const INTRO: Record<Shelf, string> = {
  music: "学习时的背景声音。点一首播放，再点一下停止；带锁的要从宝箱里开出来。",
  fx: "打开后，「今日」页和图鉴里的星图上会出现动画。",
  patch: "哪天忘了完成任务，第二天在上面的宝箱栏里点「用补签卡补上」，连续天数就不会断。",
  facts: "点一张卡片看内容。抽到已经有的卡，会换成 1 个碎片。",
};

export function SkinButton() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button className="icon-btn skin-btn" onClick={() => setOpen(true)} aria-label="切换皮肤" title="切换皮肤" aria-haspopup="dialog">
        <Shirt size={22} fill="#779df5" stroke="#b6d9ff" strokeWidth={1.6} />
      </button>
      <Sheet open={open} onClose={close} label="切换皮肤" className="sheet-centered skin-sheet">
        <h2 className="treasury-title">切换皮肤</h2>
        <SkinList onClose={close} />
      </Sheet>
    </>
  );
}

function SkinList({ onClose }: { onClose: () => void }) {
  const g = useStore((s) => s.progress.game);
  return (
    <>
      {g.skins.length < SKINS.length && (
        <p className="muted">现有 {g.shards} 个碎片 · {SKIN_COST} 个解锁一款</p>
      )}
      <div className="skin-grid">
        {SKINS.map((k) => {
          const on = g.skin === k.id;
          const preview = (
            <>
              <SkinPreview id={k.id} />
              <span>{k.name}{on && <Check size={16} />}</span>
            </>
          );
          if (g.skins.includes(k.id)) return (
            <button
              key={k.id}
              className={on ? "skin is-on" : "skin"}
              title={k.desc}
              aria-label={k.name}
              aria-pressed={on}
              onClick={() => {
                if (!on) pickSkin(k.id);
                onClose();
              }}
            >
              {preview}
            </button>
          );
          return (
            <div key={k.id} className="skin" title={k.desc}>
              {preview}
              {g.shards >= SKIN_COST ? (
                <button
                  className="skin-unlock"
                  aria-label={`用 ${SKIN_COST} 碎片解锁${k.name}`}
                  onClick={() => {
                    unlockSkin(k.id);
                    onClose();
                    toast(`${k.name}已装备`, "ok");
                  }}
                >
                  用 {SKIN_COST} 碎片解锁
                </button>
              ) : (
                <Lock className="skin-lock" size={24} aria-label="未解锁" />
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

/** 「我的」页里的宝库：宝箱、奖励券、收藏品。 */
export function Treasury() {
  const g = useStore((s) => s.progress.game);
  const ambience = useStore((s) => s.settings.ambience);
  const [shelf, setShelf] = useState<Shelf>("patch");
  const musicOk = useMusicUnlocked();
  const counts: Record<Shelf, string> = {
    music: `${[FREE_MUSIC, ...MUSIC.map((m) => m.id)].filter(musicOk).length}/${MUSIC.length + 1}`,
    fx: `${g.fx.length}/${FX.length}`,
    patch: `${g.patches} 张`,
    facts: `${factKinds(g)}/${FACTS.length}`,
  };
  const done = (c: Coupon) => Number(!!c.redeemed || isExpired(c));
  const coupons = [...g.coupons].sort((a, b) => done(a) - done(b) || b.at - a.at);
  // 游客和自己注册的同学没有老师兑换，不显示奖励券（以前拿到过的照常显示）
  const showCoupons = !noTeacher(useAccount()) || coupons.length > 0;

  return (
    <section className="treasury">
      <div className="panel-head">
        <h2 className="treasury-title">我的宝库</h2>
      </div>

      <ChestPanel inSheet />

      {showCoupons && (
        <h4 className="treasury-h">
          <Crown size={16} /> 老师奖励券
        </h4>
      )}
      {!showCoupons ? null : coupons.length ? (
        <ul className="coupons">
          {coupons.map((c) => (
            <CouponCard key={c.id} c={c} />
          ))}
        </ul>
      ) : (
        <p className="muted">还没有。宝箱里有很小的机会开出老师奖励券，它是一张刮刮卡，刮开有神秘奖励。</p>
      )}

      <h4 className="treasury-h">收藏</h4>
      <div className="collect-box">
        <div className="collect-tabs" role="tablist" aria-label="收藏">
          {TABS.map(([k, Icon, label]) => (
            <button key={k} role="tab" className={`collect-tab ${shelf === k ? "is-on" : ""}`} onClick={() => setShelf(k)} aria-selected={shelf === k}>
              <Icon size={18} />
              <span>{label}</span>
              <small>{counts[k]}</small>
            </button>
          ))}
        </div>
        <div className="collect-panel" role="tabpanel">
          <p className="collect-intro">{INTRO[shelf]}</p>

      {shelf === "patch" && <p className="shelf muted">现在有 {g.patches} 张，最多存 3 张。</p>}

      {shelf === "music" && (
        <div className="shelf chips" aria-label="环境音乐">
          {musicOrder([{ id: FREE_MUSIC, name: AMBIENCE.find((a) => a.id === FREE_MUSIC)?.label ?? "" }, ...MUSIC], g.music).map((m) => {
            const has = musicOk(m.id);
            const on = has && ambience === m.id;
            return (
              <button key={m.id} className={`chip-btn ${on ? "is-on" : ""}`} disabled={!has} onClick={() => store.settings({ ambience: on ? "off" : (m.id as typeof ambience) })} title={has ? (on ? "点一下停止" : "点一下播放") : "还没开出来"}>
                {has ? <MusicIcon id={m.id} /> : <Lock size={14} />} {m.name}
              </button>
            );
          })}
        </div>
      )}

      {shelf === "fx" && (
        <div className="shelf chips" aria-label="星图特效">
          <button className={`chip-btn ${g.fxOn === "off" ? "is-on" : ""}`} onClick={() => pickFx("off")}>
            不用特效
          </button>
          {FX.map((m) => {
            const has = g.fx.includes(m.id);
            return (
              <button key={m.id} className={`chip-btn ${g.fxOn === m.id ? "is-on" : ""}`} disabled={!has} onClick={() => pickFx(m.id)} title={has ? undefined : "还没开出来"}>
                {has ? <Sparkles size={14} /> : <Lock size={14} />} {m.name}
              </button>
            );
          })}
        </div>
      )}

      {shelf === "facts" &&
        (factKinds(g) ? <FactShelf owned={g.facts} /> : <p className="shelf muted">还没有冷知识卡。开宝箱时最常开出的就是它。</p>)}
        </div>
      </div>
    </section>
  );
}

/** 老师奖励券：刮刮卡。刮开 → 二选一 → 落袋；用券时老师确认兑换。 */
function CouponCard({ c }: { c: Coupon }) {
  const [foil, setFoil] = useState<"on" | "off">("on");
  const scratched = foil !== "on";
  const mystery = c.kind === "mystery";
  const expired = isExpired(c);
  const daysLeft = Math.max(0, Math.ceil((couponExpiry(c) - Date.now()) / 864e5));
  // 浏览器自带的确认框在有些手机、内嵌浏览器里会被拦掉，所以确认直接做在券上
  const [asking, setAsking] = useState<(typeof COUPON_CHOICES)[number] | null>(null);
  const [redeeming, setRedeeming] = useState(false);
  const pick = (k: (typeof COUPON_CHOICES)[number], e: React.MouseEvent) => {
    setAsking(null);
    chooseCoupon(c.id, k);
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, 70);
    toast(`「${COUPONS[k]}」已经收进宝库！用的时候拿给老师看。`, "ok");
  };
  return (
    <li className={`coupon ${c.redeemed || expired ? "is-used" : ""} ${mystery ? "is-mystery" : ""}`}>
      <span className="coupon-seal" aria-hidden="true">
        {c.redeemed ? <Check size={22} /> : <Crown size={24} />}
      </span>
      <span className="coupon-body">
        <small className="coupon-kicker">老师奖励券 · 传说</small>
        {mystery && expired ? (
          <b>没有刮开，已作废</b>
        ) : mystery ? (
          <div className={`scratch ${scratched ? "is-off" : ""}`}>
            {asking ? (
              <div className="coupon-ask">
                <span>
                  确定选「{COUPONS[asking]}」吗？选好就不能改了。
                </span>
                <button className="btn coupon-btn" onClick={(e) => pick(asking, e)}>
                  确定
                </button>
                <button className="btn btn-ghost coupon-cancel" onClick={() => setAsking(null)}>
                  再想想
                </button>
              </div>
            ) : (
              <div className="scratch-under">
                {COUPON_CHOICES.map((k) => (
                  <button key={k} className="scratch-pick" onClick={() => setAsking(k)} disabled={!scratched} tabIndex={scratched ? 0 : -1}>
                    {COUPONS[k]}
                  </button>
                ))}
              </div>
            )}
            {foil === "on" && <ScratchFoil hint={`按住来回刮一刮 · 还剩 ${daysLeft} 天`} onDone={() => setFoil("off")} />}
          </div>
        ) : (
          <b>{COUPONS[c.kind]}</b>
        )}
        <small>
          {fmt(c.at)} 获得
          {c.redeemed
            ? ` · ${fmt(c.redeemed)} 已兑换`
            : expired
              ? ` · 已于 ${fmt(couponExpiry(c))} 过期`
              : c.kind === "homework"
                ? ` · 有效期至 ${fmt(couponExpiry(c))}（还剩 ${daysLeft} 天）`
                : mystery
                  ? scratched
                    ? ` · 二选一，选好就不能改；还剩 ${daysLeft} 天，到 ${fmt(couponExpiry(c))} 不选就作废`
                    : ` · 还剩 ${daysLeft} 天，${fmt(couponExpiry(c))} 前不刮开就作废`
                  : " · 长期有效，用的时候拿给老师看"}
        </small>
      </span>
      {!c.redeemed && !mystery && !expired &&
        (redeeming ? (
          <span className="coupon-ask coupon-ask-redeem">
            <span>请老师确认：兑换后这张券就用掉了。</span>
            <button
              className="btn coupon-btn"
              onClick={() => {
                redeemCoupon(c.id);
                setRedeeming(false);
                toast(`「${COUPONS[c.kind]}」已兑换`, "ok");
              }}
            >
              确认兑换
            </button>
            <button className="btn btn-ghost coupon-cancel" onClick={() => setRedeeming(false)}>
              取消
            </button>
          </span>
        ) : (
          <button className="btn coupon-btn" onClick={() => setRedeeming(true)}>
            老师确认兑换
          </button>
        ))}
    </li>
  );
}

/** 冷知识卡：按类别筛选，卡片只显示标题、排成紧凑的格子，列表区域固定高度、在框里滚动，点开的内容显示在上方。 */
function FactShelf({ owned }: { owned: Record<string, number> }) {
  const ids = Object.keys(owned).map(Number).filter((i) => FACTS[i]).sort((a, b) => a - b);
  const cats = (Object.keys(CAT_NAME) as FactCat[]).map((c) => ({
    c,
    have: ids.filter((i) => FACTS[i].cat === c).length,
    total: FACTS.filter((f) => f.cat === c).length,
  }));
  const [cat, setCat] = useState<FactCat | "all">("all");
  const list = cat === "all" ? ids : ids.filter((i) => FACTS[i].cat === cat);
  const [pick, setPick] = useState<number | null>(null);
  const shown = pick !== null && list.includes(pick) ? pick : (list[0] ?? null);
  // 翻页代替滚动：每页 12 张
  const PER = 12;
  const pages = Math.max(1, Math.ceil(list.length / PER));
  const [page, setPage] = useState(0);
  const cur = Math.min(page, pages - 1);
  const choose = (c: FactCat | "all") => {
    setCat(c);
    setPage(0);
    setPick(null);
  };
  return (
    <div className="shelf fact-shelf">
      <div className="fact-cats" role="tablist" aria-label="冷知识卡类别">
        <button className={`fact-cat ${cat === "all" ? "is-on" : ""}`} onClick={() => choose("all")}>
          全部 <small>{ids.length}</small>
        </button>
        {cats.map(({ c, have, total }) => (
          <button key={c} className={`fact-cat ${cat === c ? "is-on" : ""}`} onClick={() => choose(c)} disabled={!have}>
            {CAT_NAME[c]} <small>{have}/{total}</small>
          </button>
        ))}
      </div>
      {shown !== null && (
        <div className="fact-detail">
          <b>{FACTS[shown].title}</b>
          <p>{FACTS[shown].text}</p>
          <small className="fact-meta">
            {CAT_NAME[FACTS[shown].cat]} · {FACTS[shown].grade}
          </small>
        </div>
      )}
      <ul className="fact-grid">
        {list.slice(cur * PER, cur * PER + PER).map((i) => (
          <li key={i}>
            <button className={`fact-chip ${shown === i ? "is-on" : ""}`} onClick={() => setPick(i)} title={FACTS[i].title}>
              {FACTS[i].title}
            </button>
          </li>
        ))}
      </ul>
      {pages > 1 && (
        <div className="fact-pager">
          <button className="btn btn-ghost" onClick={() => setPage(cur - 1)} disabled={cur === 0}>
            上一页
          </button>
          <span>
            第 {cur + 1} / {pages} 页
          </span>
          <button className="btn btn-ghost" onClick={() => setPage(cur + 1)} disabled={cur >= pages - 1}>
            下一页
          </button>
        </div>
      )}
    </div>
  );
}

function MusicIcon({ id }: { id: string }) {
  const Icon = AMBIENCE_ICONS[id as AmbienceId] ?? Music;
  return <Icon size={14} />;
}

/* ---------- 右上角宝箱图标 + 底部弹出的宝库面板 ---------- */

let opened = false;
const subs = new Set<() => void>();
export function openTreasury(v = true) {
  opened = v;
  subs.forEach((f) => f());
}
const useOpened = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => opened,
  );

/** 攒了宝箱时，每次打开网页图标都会左右晃，学生点过一次就停（只记在这次打开里）。 */
let poked = false;

export function TreasuryButton() {
  const { ready, game } = useChests();
  const unscratched = game.coupons.filter((c) => c.kind === "mystery" && !isExpired(c)).length;
  const n = ready.length + unscratched;
  const [still, setStill] = useState(poked);
  return (
    <button
      className={`icon-btn treasury-btn ${still || !n ? "" : "is-shaking"}`}
      onClick={() => {
        poked = true;
        setStill(true);
        openTreasury();
      }} aria-label={n ? `我的宝库，有 ${n} 个宝箱或奖励券没开` : "我的宝库"} title="我的宝库">
      <ChestArt size={24} />
      {n > 0 && <span className="treasury-badge">{n}</span>}
    </button>
  );
}

export function TreasurySheet() {
  const open = useOpened();
  return (
    <Sheet open={open} onClose={() => openTreasury(false)} label="我的宝库" className="sheet-centered treasury-sheet">
      <Treasury />
    </Sheet>
  );
}
