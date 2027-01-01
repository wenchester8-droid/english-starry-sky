import { useScopedStore as useStore, useLearningScope } from "./LearningScope";
import { cutLabel } from "../store/gameState";
import { Lightbulb, Share2, Star } from "lucide-react";
import type { Entry, WordRef } from "../atlas/types";
import { MEDIA } from "../atlas/types";
import { useAtlas } from "../atlas/context";
import { splitHighlight, splitPair } from "../lib/text";
import { formatInterval, isMastered } from "../store/srs";
import { toggleBookmark } from "../store/store";
import { isCut, uncutWord, cutWord } from "../store/session";
import { toast } from "./Toast";
import { Illustration } from "./Illustration";
import { Speak } from "./Speak";
import { ExamHint } from "./ExamHint";
import { shareWord } from "./share";
import { openWord } from "../lib/router";

export function Highlight({ text, word }: { text: string; word: string }) {
  const parts = splitHighlight(text, word);
  if (!parts) return <>{text}</>;
  return (
    <>
      {parts[0]}
      <mark>{parts[1]}</mark>
      {parts[2]}
    </>
  );
}

export function Pronounce({ entry, refw }: { entry: Entry; refw: WordRef | Entry }) {
  const scope=useLearningScope();
  const atlas = useAtlas();
  const accent = useStore((s) => s.settings.accent);
  // 课本原声放在 uk 的位置；有词光美音的再加一个「美」
  const items: ["uk" | "us", string, string][] = [["uk", scope?.voiceLabel(entry.id) ?? "课本", entry.uk]];
  const media = "media" in refw && typeof refw.media === "number" ? refw.media : (refw as Entry).m;
  if (media & MEDIA.us) items.push(["us", "美", entry.us]);
  return (
    <div className="pron">
      {(accent === "us" ? [...items].reverse() : items).map(([acc, label, ipa]) => (
        <Speak
          key={acc}
          url={atlas.audio(refw, acc)}
          text={entry.w}
          accent={acc}
          size="sm"
          label={
            <>
              <em>{label}</em>
              <span className="ipa">{ipa}</span>
            </>
          }
        />
      ))}
    </div>
  );
}

export function EntryView({ entry, mode = "detail", eager = true }: { entry: Entry; mode?: "detail" | "intro" | "reveal"; eager?: boolean }) {
  const scope=useLearningScope();const open=scope?.openWord??openWord;
  const atlas = useAtlas();
  const ref = atlas.byId.get(entry.id);
  const card = useStore((s) => s.progress.cards[entry.id]);
  const label = useStore((s) => cutLabel(s.progress.game.skin));
  const saved = useStore((s) => s.progress.bookmarks.includes(entry.id));
  const accent = useStore((s) => s.settings.accent);
  const topicIdx = atlas.topics.findIndex((t) => t[0] === entry.topic);
  const topic = atlas.topics[topicIdx];
  const exUrls = [atlas.audio(entry, "ex"), atlas.audio(entry, "ex2")];
  const famLinks = entry.fam.map((f) => {
    const w = f.replace(/\s*\(.*\)\s*$/, "").trim().toLowerCase();
    const hit = atlas.words.find((x) => x.word.toLowerCase() === w);
    return { label: f, id: hit?.id };
  });
  const status = isCut(card) ? "自认掌握" : card ? (isMastered(card) ? "已掌握" : "学习中") : null;

  return (
    <article className={`entry entry-${mode}`}>
      <div className="entry-art">
        <Illustration src={atlas.img(entry)} word={entry.w} topic={topicIdx} eager={eager} alt={`${entry.w} 插画`} />
      </div>
      <div className="entry-body">
        <header className="entry-head">
          <div className="entry-tags">
            <span className="chip chip-level">{entry.cefr}</span>
            {topic && <span className="chip">{topic[1]}</span>}
            {status && <span className={`chip chip-status ${status === "已掌握" ? "is-done" : ""}`}>{status}</span>}
          </div>
          {(mode === "detail" || mode === "intro") && (
            <div className="entry-actions">
              <button className={`icon-btn ${saved ? "is-on" : ""}`} onClick={() => (scope?.toggleBookmark??toggleBookmark)(entry.id)} aria-pressed={saved} aria-label={saved ? "取消收藏" : "收藏"} title={saved ? "取消收藏" : "收藏"}>
                {/* 收藏用五角星：收藏后变成实心金色 */}
                <Star size={20} className="fav-star" fill={saved ? "currentColor" : "none"} />
              </button>
              {mode === "detail" && (
                <>
                  {/* 早就会了：太熟了先记为自认掌握；标记后可以取消（回到没学过） */}
                  {isCut(card) ? (
                    <button className="icon-btn cut-btn is-on" onClick={() => { (scope?.uncutWord??uncutWord)(entry.id); toast(`「${entry.w}」已恢复为新词`); }} aria-label="取消标记" title="取消标记：回到没学过，以后作为新词再出现">
                      取消标记
                    </button>
                  ) : (
                    !isMastered(card) && (
                      <button className="icon-btn cut-btn" onClick={() => { const undo = (scope?.cutWord??cutWord)(entry.id); toast(`「${entry.w}」已标为熟词，7 天后抽查`, "ok", { label: "撤销", run: undo }); }} aria-label={label} title={scope ? "自认熟词，7 天后抽查" : "自认掌握，7 天后抽查。立即计入宝箱和勋章。"}>
                        {label}
                      </button>
                    )
                  )}
                  {!scope && <button className="icon-btn" onClick={() => shareWord(atlas, entry)} aria-label="生成分享卡片" title="生成分享卡片">
                    <Share2 size={19} />
                  </button>}
                </>
              )}
            </div>
          )}
        </header>
        {ref && (
          <p className="specimen">
            {scope && mode==="detail" ? <button className="link" onClick={()=>scope.sourcePage(entry.id)}>{scope.sourceLabel(entry.id)}</button> : <>课本{entry.page ? ` p.${entry.page}` : ""}</>}
            <i />№ {String(ref.order + 1).padStart(4, "0")}
          </p>
        )}
        <h2 className="headword" lang="en">
          {entry.w}
        </h2>
        <Pronounce entry={entry} refw={ref ?? entry} />

        <ol className="senses">
          {entry.senses.map((s, i) => (
            <li key={i}>
              <span className="pos">{s.pos}</span>
              <span className="zh">{s.zh}</span>
              {s.en && (
                <span className="en" lang="en">
                  {s.en}
                </span>
              )}
            </li>
          ))}
        </ol>

        {entry.ex.length > 0 && (
          <section className="block">
            <h3 className="eyebrow">例句</h3>
            <ul className="examples">
              {entry.ex.map((x, i) => (
                <li key={i}>
                  {x.src && <span className={`ex-tag ${x.src === "课本" ? "is-book" : x.src === "拓展" ? "is-extra" : "is-exam"}`}>{x.src}</span>}
                  <p className="ex-en" lang="en">
                    <Highlight text={x.en} word={entry.w} />
                    <Speak url={exUrls[i] ?? null} text={x.en} accent={i === 1 && exUrls[1] ? "us" : accent} size="sm" className="ex-speak" />
                  </p>
                  <p className="ex-zh">{x.zh}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {entry.col.length > 0 && (
          <section className="block">
            <h3 className="eyebrow">常用搭配</h3>
            <ul className="collocations">
              {entry.col.map((c) => {
                const { en, zh } = splitPair(c);
                return (
                  <li key={c}>
                    <span lang="en">{en}</span>
                    {zh && <small>{zh}</small>}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {(famLinks.length > 0 || entry.syn.length > 0 || entry.ant.length > 0) && (
          <section className="block relations">
            {famLinks.length > 0 && (
              <div>
                <h3 className="eyebrow">词族</h3>
                <p>
                  {famLinks.map((f) =>
                    f.id && mode === "detail" ? (
                      <button key={f.label} className="link" onClick={() => open(f.id!)}>
                        {f.label}
                      </button>
                    ) : (
                      <span key={f.label}>{f.label}</span>
                    ),
                  )}
                </p>
              </div>
            )}
            {entry.syn.length > 0 && (
              <div>
                <h3 className="eyebrow">近义</h3>
                <p>{entry.syn.map((s) => <span key={s}>{s}</span>)}</p>
              </div>
            )}
            {entry.ant.length > 0 && (
              <div>
                <h3 className="eyebrow">反义</h3>
                <p>{entry.ant.map((s) => <span key={s}>{s}</span>)}</p>
              </div>
            )}
          </section>
        )}

        {entry.tip && (
          <aside className="tip">
            <Lightbulb size={17} strokeWidth={1.8} />
            <p>{entry.tip}</p>
          </aside>
        )}

        {entry.note && <p className="usage-note">用法提醒：{entry.note}</p>}

        {!scope && <ExamHint kind="words" id={entry.id} />}

        {mode === "detail" && card && (
          <p className="memory-note">
            {scope ? scope.memoryLabel(entry.id) : isCut(card) ? <>{card.due <= Date.now() ? "待抽查" : `${formatInterval(card.due - Date.now())}后抽查`} · 已计入宝箱和勋章</> :
              card.cut === 2 ? "已通过熟词抽查" :
              <>{card.due <= Date.now() ? "现在可以复习" : `下次复习 ${formatInterval(card.due - Date.now())}后`} · 记忆稳定度 {card.s < 1 ? "<1" : Math.round(card.s)} 天 · 已复习 {card.reps} 次</>}
          </p>
        )}
      </div>
    </article>
  );
}
