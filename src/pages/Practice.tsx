import "../styles/practice.css";
import { ProgressRail } from "../ui/ProgressRail";
import { Check, Headphones, Languages, RotateCcw, Snail, Type, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { prefetch, useAtlas } from "../atlas/context";
import { MEDIA, type Entry } from "../atlas/types";
import { play, stopAudio } from "../lib/audio";
import { cue } from "../lib/sound";
import { practiceAnswer as comparable } from "../lib/practiceAnswer";
import { hashSeed, shuffle } from "../lib/text";
import { practiceCopyFor, type PracticeCopy } from "../lib/practiceCopy";
import { Rating, review } from "../store/srs";
import { store, useStore } from "../store/store";
import { AmbiencePicker } from "../ui/Ambience";
import { brandImg, fallbackBrandImg } from "../lib/brand";
import { Illustration } from "../ui/Illustration";
import { Quiz, WrongPanel, type Item } from "./Points";
import { ChallengeSwitch } from "./Challenge";
import { StudySegmented } from "../ui/StudyPolish";
import { StudyAchievement } from "../ui/StudyMarks";
import { HugeHeadphones } from "../ui/HugeStudyIcons";
import type { ComponentType } from "react";

type Mode = "word" | "dictation" | "sentence";
type Source = "recent" | "mistakes" | "saved" | "path";

const MODES: [Mode, string, string, ComponentType<{ size?: number; strokeWidth?: number }>][] = [
  ["word", "单词听写", "听音辨词", Type],
  ["dictation", "短句听写", "听音辨句", HugeHeadphones],
  ["sentence", "中译英", "看中文答题", Languages],
];
const SOURCES: [Source, string][] = [
  ["path", "课本单元"],
  ["recent", "最近学过"],
  ["mistakes", "错词本"],
  ["saved", "收藏"],
];

type Scope = "single" | "multi" | "all";
type Method = "pick" | "type";

export function Practice() {
  const atlas = useAtlas();
  return <PracticeSetup key={atlas.id} />;
}

function PracticeSetup() {
  const atlas = useAtlas();
  const progress = useStore((s) => s.progress);
  const skin = progress.game.skin;
  const copy = practiceCopyFor(skin);
  const startLevel = useStore((s) => s.settings.startLevel);
  const [mode, setMode] = useState<Mode>("word");
  const [source, setSource] = useState<Source>("path");
  const [method, setMethod] = useState<Method>("pick");
  const scopeKey = "word-atlas:practice-units:" + atlas.id;
  const [selection, setSelection] = useState<{ scope: Scope; units: number[] }>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(scopeKey) || "null");
      if (
        ["single", "multi", "all"].includes(saved?.scope) &&
        Array.isArray(saved.units) &&
        saved.units.length &&
        saved.units.every((i: number) => Number.isInteger(i) && atlas.cefr[i])
      )
        return saved;
    } catch {
      /* optional */
    }
    return { scope: "single", units: [Math.min(startLevel, atlas.cefr.length - 1)] };
  });
  const { scope, units } = selection;
  const select = (scope: Scope, units: number[]) => {
    setSelection({ scope, units });
    try {
      localStorage.setItem(scopeKey, JSON.stringify({ scope, units }));
    } catch {
      /* optional */
    }
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [round, setRound] = useState<{ entries: Entry[]; options: Entry[]; key: number } | null>(null);
  const [quiz, setQuiz] = useState<{ items: Item[]; title: string } | null>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [quiz, round]);

  const pool = useMemo(() => {
    const learned = Object.entries(progress.cards)
      .sort((a, b) => (b[1].last ?? 0) - (a[1].last ?? 0))
      .map(([id]) => id);
    const ids =
      // 课本单元：本册选中单元范围里的全部单词，学生自己挑练哪几个单元
      source === "recent"
        ? learned
        : source === "mistakes"
          ? progress.mistakes
          : source === "saved"
            ? progress.bookmarks
            : atlas.words.filter((w) => scope === "all" || units.includes(w.cefr)).map((w) => w.id);
    // 短句、中文听写只算有例句的词：显示的就是实际能出的句子数，抽题也不会抽到空的
    return ids.filter((id) => {
      const w = atlas.byId.get(id);
      return !!w && (mode === "word" || (w.media & MEDIA.ex) > 0);
    });
  }, [atlas, progress.cards, progress.mistakes, progress.bookmarks, source, scope, units, mode]);

  const start = async () => {
    // 最近学过：从最近的 60 个里抽，练的是刚学的；其他来源：整个来源里随机抽（原来只从前 60 个抽，课本单元总是抽到第一单元）
    const ids = shuffle(source === "recent" ? pool.slice(0, 60) : pool, hashSeed(String(Date.now()))).slice(0, 10);
    setBusy(true);
    setError("");
    // 小范围和错词本也能点选。补充的词只作干扰项，不计入练习范围。
    const extra =
      method === "pick"
        ? shuffle(atlas.words.filter((w) => !ids.includes(w.id) && (mode === "word" || (w.media & MEDIA.ex) > 0)))
            .slice(0, 12)
            .map((w) => w.id)
        : [];
    const loaded = await prefetch(atlas, [...ids, ...extra]);
    const usable = (e: Entry | null): e is Entry => !!e && (mode === "word" || !!e.ex[0]?.en);
    const entries = loaded.slice(0, ids.length).filter(usable);
    const options = loaded.filter(usable);
    setBusy(false);
    if (!entries.length) setError("题目加载失败，请重试。");
    else setRound({ entries, options, key: Date.now() });
  };

  if (quiz) return <Quiz items={quiz.items} title={quiz.title} onExit={() => setQuiz(null)} />;
  if (round)
    return (
      <MobileRound
        key={round.key}
        copy={copy}
        mode={mode}
        method={method}
        error={error}
        busy={busy}
        entries={round.entries}
        options={round.options}
        onExit={() => {
          setError("");
          setRound(null);
        }}
        onAgain={start}
      />
    );

  const rounds = progress.typing.filter((t) => t.mode === mode);
  const count = source === "recent" ? Math.min(pool.length, 60) : pool.length;
  const hasStarters = atlas.cefr.some((name) => name.startsWith("Starter Unit "));
  const best = rounds.reduce((m, t) => Math.max(m, t.accuracy), 0);
  return (
    <div className="page practice">
      <header className="practice-heading">
        <h1 className="display">
          <img key={skin} src={brandImg(skin, "listen")} alt="" onError={(e) => fallbackBrandImg(e, "listen")} />
          {copy.title}
        </h1>
        <ChallengeSwitch />
      </header>
      <div className="practice-grid">
        <section className="panel">
          <fieldset disabled={busy} className="practice-settings">
            <h2 className="eyebrow">题目来源</h2>
            <StudySegmented<Source>
              label="题目来源"
              choices={SOURCES.map(([value, label]) => ({ value, label }))}
              value={source}
              onChange={setSource}
            />
            {source === "path" && (
              <>
                <h2 className="eyebrow">选择单元</h2>
                <StudySegmented<Scope>
                  label="选择单元"
                  choices={[
                    { value: "single", label: "单元" },
                    { value: "multi", label: "多选" },
                    { value: "all", label: "全册" },
                  ]}
                  value={scope}
                  onChange={(v) => select(v, v === "single" ? [units[0]] : units)}
                />
                {scope !== "all" && (
                  <div
                    role="group"
                    aria-label={hasStarters ? "课本单元，S 表示预备单元" : "课本单元"}
                    className={hasStarters ? "practice-units has-starters" : "practice-units"}
                  >
                    {atlas.cefr.map((name, i) => {
                      const active = units.includes(i);
                      return (
                        <button
                          key={name}
                          aria-label={name.replace("Starter Unit ", "预备单元 ")}
                          aria-pressed={active}
                          onClick={() =>
                            select(
                              scope,
                              scope === "single"
                                ? [i]
                                : !active
                                  ? [...units, i]
                                  : units.length > 1
                                    ? units.filter((u) => u !== i)
                                    : units,
                            )
                          }
                        >
                          {active && <Check size={13} strokeWidth={3} />}
                          {name.replace(/^Starter Unit /, "S").replace(/^Unit /, "U")}
                        </button>
                      );
                    })}
                  </div>
                )}
                <small className="practice-summary" role="status">
                  {scope === "all"
                    ? `全册 ${atlas.cefr.length} 个单元混合练习`
                    : scope === "multi"
                      ? `已选 ${units.length} 个单元${hasStarters ? " · S 为预备单元" : ""}`
                      : `已选 ${atlas.cefr[units[0]].replace("Starter Unit ", "预备单元 ")}`}
                  {count > 0 && ` · 共 ${count} 题`}
                </small>
              </>
            )}
            <h2 className="eyebrow">练什么</h2>
            <div className="mode-cards" role="group" aria-label="练习题型">
              {MODES.map(([k, name, desc, Icon]) => (
                <button
                  key={k}
                  className={`mode-card ${mode === k ? "is-on" : ""}`}
                  onClick={() => setMode(k)}
                  aria-pressed={mode === k}
                >
                  <Icon size={22} strokeWidth={1.7} />
                  <b>{name}</b>
                  <small>{desc}</small>
                </button>
              ))}
            </div>
            <h2 className="eyebrow">怎么答</h2>
            {error && <p role="alert">{error}</p>}
            {source !== "path" && count > 0 && (
              <small className="practice-summary" role="status">
                共 {count} 题 · 本轮 {Math.min(10, count)} 题
              </small>
            )}
            {!count && <p className="muted">这里还没有题目，请换个来源。</p>}
            <div className="practice-launch">
              <StudySegmented<Method>
                label="答题方式"
                choices={[
                  { value: "pick", label: "点选答案" },
                  { value: "type", label: "打字输入" },
                ]}
                value={method}
                onChange={setMethod}
              />
              <button className="btn btn-primary btn-xl practice-start" onClick={start} disabled={!count}>
                {busy ? "正在准备…" : copy.start}
                {!busy && count > 0 && <small>本轮 {Math.min(count, 10)} 题</small>}
              </button>
            </div>
          </fieldset>
        </section>
        <WrongPanel onPractice={(items, title) => setQuiz({ items, title })} />
        <section className="panel practice-side">
          <img key={`listen-${skin}`} src={brandImg(skin, "listen")} alt="" onError={(e) => fallbackBrandImg(e, "listen")} />
          <dl className="mini-stats">
            <div>
              <dt>最高正确率</dt>
              <dd>
                {best}
                <small>%</small>
              </dd>
            </div>
            <div>
              <dt>完成轮次</dt>
              <dd>{rounds.length}</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}

/** 把答案里容易写错的地方标出来：本词、大写字母、标点 */
function markTricky(sentence: string, word: string) {
  const out: { text: string; kind: "word" | "cap" | "punct" | "" }[] = [];
  const head = word.toLowerCase();
  for (const tok of sentence.match(/[A-Za-z]+(?:['’][A-Za-z]+)*|[^A-Za-z\s]+|\s+/g) ?? []) {
    if (/^[A-Za-z]/.test(tok)) {
      const low = tok.toLowerCase();
      if (low === head) out.push({ text: tok, kind: "word" });
      else if (/[A-Z]/.test(tok)) out.push({ text: tok, kind: "cap" });
      else out.push({ text: tok, kind: "" });
    } else if (/\S/.test(tok)) out.push({ text: tok, kind: "punct" });
    else out.push({ text: tok, kind: "" });
  }
  return out;
}

function MobileRound({
  copy,
  mode,
  method,
  busy,
  error,
  entries,
  options,
  onExit,
  onAgain,
}: {
  copy: PracticeCopy;
  mode: Mode;
  method: Method;
  busy: boolean;
  error: string;
  entries: Entry[];
  options: Entry[];
  onExit: () => void;
  onAgain: () => void;
}) {
  const atlas = useAtlas();
  const settings = useStore((s) => s.settings);
  const [i, setI] = useState(0);
  const [input, setInput] = useState("");
  const [seed] = useState(() => Date.now());
  const [results, setResults] = useState<boolean[]>([]);
  const shown = results.length > i;
  const feedback = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (shown && window.matchMedia("(max-width: 759px)").matches) {
      feedback.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [shown]);
  const e = entries[i];
  const done = i >= entries.length;
  const answer = (x: Entry) => (mode === "word" ? x.w : x.ex[0].en);
  const say = (rate = 1) =>
    mode === "word"
      ? play(atlas.audio(e, settings.accent), e.w, settings.accent, rate)
      : play(atlas.audio(e, "ex"), e.ex[0].en, settings.accent, rate);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    stopAudio();
    if (!done && mode !== "sentence") void say();
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stopAudio(), []);

  const judge = (value: string) => {
    if (shown) return;
    stopAudio();
    setInput(value);
    const ok = !!comparable(value) && comparable(value) === comparable(answer(e));
    if (settings.sfx) void cue(ok ? "correct" : "wrong");
    const next = [...results, ok];
    setResults(next);
    // 写错的词进错词本，以后在「错词本」里还能再练
    if (!ok)
      store.progress((p) => {
        const card = p.cards[e.id];
        const cards =
          mode === "word" && card?.cut
            ? { ...p.cards, [e.id]: review(card, Rating.Again, Date.now(), settings.retention) }
            : p.cards;
        return { ...p, cards, mistakes: [e.id, ...p.mistakes.filter((x) => x !== e.id)].slice(0, 300) };
      });
    if (i + 1 >= entries.length) {
      const right = next.filter(Boolean).length;
      store.progress((p) => ({
        ...p,
        typing: [
          ...p.typing,
          { at: Date.now(), mode, items: entries.length, wpm: 0, accuracy: Math.round((right / entries.length) * 100) },
        ].slice(-500),
      }));
    }
  };
  const advance = () => {
    if (i + 1 === entries.length && settings.sfx) void cue("complete");
    setInput("");
    setI(i + 1);
  };

  if (done) {
    const right = results.filter(Boolean).length;
    const wrong = entries.filter((_, k) => !results[k]);
    return (
      <div className="page practice">
        <section className="panel typing-done">
          <p className="eyebrow study-completion-title">
            <StudyAchievement trophy />
            {MODES.find((m) => m[0] === mode)?.[1]} · {copy.done}
          </p>
          <h1 className="display">
            答对 {right}
            <small>/{entries.length} 题</small>
          </h1>
          {wrong.length > 0 && (
            <div className="paper-wrong">
              <p className="lede">以下题目已加入错词本</p>
              <ul>
                {wrong.map((w) => (
                  <li key={w.id} lang="en">
                    {answer(w)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="summary-actions">
            <button className="btn btn-ghost" onClick={onExit} disabled={busy}>
              返回
            </button>
            <button className="btn btn-primary btn-xl" onClick={onAgain} disabled={busy}>
              <RotateCcw size={18} /> {busy ? "正在准备…" : copy.again}
            </button>
          </div>
        </section>
      </div>
    );
  }

  const parts = markTricky(answer(e), e.w);
  const correct = answer(e);
  const seen = new Set([comparable(correct)]);
  const others = shuffle(options, seed + i)
    .map(answer)
    .filter((text) => {
      const key = comparable(text);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const choices = shuffle([correct, ...others.slice(0, 3)], hashSeed(seed + ":" + i));
  const pick = method === "pick" && choices.length > 1;
  const tip =
    (mode === "word" ? "听发音，看释义" : mode === "dictation" ? "听英文短句" : "看中文意思") +
    (pick ? "，选出对应的英文" : "，输入" + (mode === "word" ? "英文单词或短语" : "例句原文"));
  return (
    <div className="page practice typing paper">
      <header className="typing-top">
        <button className="btn btn-ghost" onClick={onExit}>
          结束
        </button>
        <AmbiencePicker />
        <ProgressRail className="learn-progress" label="练习进度" value={i} total={entries.length} />
        <span className="typing-meter">
          第 <b>{i + 1}</b>/{entries.length} 题
        </span>
      </header>
      <section className="paper-stage">
        <p className="paper-tip">{tip}</p>
        {mode === "word" && (
          <div className="paper-cue">
            <Illustration src={atlas.img(e)} key={e.id} word="?" topic={0} eager />
            <p>
              <span className="pos">{e.senses[0].pos}</span> {e.senses[0].zh}
            </p>
          </div>
        )}
        {mode === "sentence" && <p className="paper-zh">{e.ex[0].zh}</p>}
        <div className="paper-listen">
          <button className={`btn ${mode === "sentence" ? "btn-ghost" : "btn-primary btn-xl"}`} onClick={() => say()}>
            <Headphones size={20} /> {mode === "sentence" ? "想不起来？听一遍" : "再听一遍"}
          </button>
          {mode !== "sentence" && (
            <button className="btn btn-ghost" onClick={() => say(0.7)}>
              <Snail size={18} /> 慢速
            </button>
          )}
        </div>

        {!shown ? (
          <div className="practice-response">
            {pick ? (
              <div className={mode === "word" ? "practice-options words" : "practice-options"}>
                {choices.map((text, index) => (
                  <button key={text} lang="en" onClick={() => judge(text)}>
                    <b>{String.fromCharCode(65 + index)}</b>
                    {text}
                  </button>
                ))}
              </div>
            ) : (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (input.trim()) judge(input.trim());
                }}
              >
                <textarea
                  lang="en"
                  rows={mode === "word" ? 1 : 3}
                  aria-label="英文答案"
                  placeholder="输入英文答案"
                  autoCapitalize="none"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="done"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      if (input.trim()) judge(input.trim());
                    }
                  }}
                />
                <button className="btn btn-primary" disabled={!input.trim()}>
                  提交答案
                </button>
              </form>
            )}
            <button className="btn btn-ghost" onClick={() => judge("")}>
              不会，查看答案
            </button>
          </div>
        ) : (
          <div className="paper-answer" role="status" ref={feedback}>
            <strong>
              {results[i] ? (
                <>
                  <Check size={18} /> 答对了
                </>
              ) : (
                <>
                  <X size={18} /> {input ? "与参考答案不符" : "这题跳过了"} · 已加入错词本
                </>
              )}
            </strong>
            {!results[i] && input && (
              <div>
                你的答案　<span lang="en">{input}</span>
              </div>
            )}
            <small>参考答案</small>
            <p className={`paper-sentence ${mode === "word" ? "is-word" : ""}`} lang="en">
              {parts.map((p, k) =>
                p.kind ? (
                  <mark key={k} className={`pm-${p.kind}`}>
                    {p.text}
                  </mark>
                ) : (
                  <span key={k}>{p.text}</span>
                ),
              )}
            </p>
            {mode === "word" ? (
              <p className="muted">{e.uk}</p>
            ) : (
              <>
                {mode === "dictation" && <p className="paper-zh-small">{e.ex[0].zh}</p>}
                <p className="paper-legend">
                  <mark className="pm-word">本课词汇 {e.w}</mark>
                  <mark className="pm-cap">大写</mark>
                  <mark className="pm-punct">标点</mark>
                </p>
              </>
            )}
            <button className="btn btn-primary btn-xl paper-next" onClick={advance}>
              {i === entries.length - 1 ? copy.summary : copy.next}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
