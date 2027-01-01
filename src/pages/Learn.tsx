import { useScopedStore as useStore, useLearningScope } from "../ui/LearningScope";
import { skinFor } from "../store/gameState";
import { ArrowRight, Check, Lightbulb, RotateCcw, Share2, Volume2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { prefetch, useAtlas, useEntry } from "../atlas/context";
import type { Entry, WordRef } from "../atlas/types";
import { play, preloadAudio, stopAudio } from "../lib/audio";
import { burst } from "../lib/burst";
import { cue } from "../lib/sound";
import { go } from "../lib/router";
import { gap, normalize } from "../lib/text";
import { answer, advance, buildSession, cutWord, gradeFor, isSessionForBook, sessionStats } from "../store/session";
import { Rating } from "../store/srs";
import { store, type ActiveSession, type QuizKind, type Step } from "../store/store";
import { EntryView, Highlight } from "../ui/EntryView";
import { Illustration } from "../ui/Illustration";
import { Galaxy } from "../galaxy/Galaxy";
import { AmbiencePicker } from "../ui/Ambience";
import { Ring } from "../ui/Ring";
import { Speak } from "../ui/Speak";
import { achievementToast, toast } from "../ui/Toast";
import { StudyAchievement, StudyAnswerMark } from "../ui/StudyMarks";
import "../styles/study-polish.css";
import { shareSession } from "../ui/shareSession";

export function Learn() {
  const scope=useLearningScope();const routeGo=scope?.go??go;
  const atlas = useAtlas();
  const saved = useStore((s) => s.progress.session);
  const session = scope || isSessionForBook(saved, atlas) ? saved : null;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if(scope){if(!scope.progress.session)scope.start();return;}
    const { progress, settings } = store.get();
    if (!progress.session || !isSessionForBook(progress.session, atlas)) {
      const s = buildSession(atlas, progress, settings);
      if (!s.steps.length) {
        routeGo({ page: "today" }, null, true);
        return;
      }
      store.progress((p) => ({ ...p, session: s }));
    }
  }, [atlas]);

  const ids = useMemo(() => [...new Set(session?.steps.map((s) => s.id) ?? [])], [session?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ids.length) return;
    let live = true;
    // Load the first chunk before rendering, the rest in the background.
    prefetch(atlas, ids.slice(0, 6)).then(() => live && setReady(true));
    void prefetch(atlas, ids);
    return () => {
      live = false;
    };
  }, [atlas, ids]);

  useEffect(() => () => stopAudio(), []);

  if (!session || !ready) return <div className="learn learn-loading"><span className="spinner" /></div>;
  if (session.finished || session.index >= session.steps.length) return <Summary session={session} />;
  // A saved cross-book session can resume before its textbook index has arrived.
  // Do not advance/clear the session or grade with missing choices.
  const next = session.steps[session.index];
  if ([next.id, ...(next.kind === "intro" ? [] : next.options ?? [])].some(id => !atlas.byId.has(id))) return (
    <div className="learn learn-loading" role="status">
      <p>这道题的词库还未加载，练习进度已保留。请稍候；如提示加载失败，可重试对应册。</p>
      <button className="btn" onClick={() => routeGo({ page: "today" })}>返回今日</button>
    </div>
  );
  return <Runner session={session} />;
}

function Runner({ session }: { session: ActiveSession }) {
  const scope=useLearningScope();const routeGo=scope?.go??go;
  const atlas = useAtlas();
  const accent = useStore((s) => s.settings.accent);
  const step = session.steps[session.index];
  const total = session.steps.length;
  // 当前这题和后面几题的单词录音先下载好，出题、答对时立刻能读出来
  useEffect(() => {
    for (const s of session.steps.slice(session.index, session.index + 5)) {
      const ref = atlas.byId.get(s.id);
      if (ref) void preloadAudio(atlas.audio(ref, accent));
    }
  }, [atlas, accent, session.steps, session.index]);
  const exit = () => {
    stopAudio();
    routeGo({ page: "today" });
  };
  return (
    <div className="learn">
      <header className="learn-top">
        <button className="icon-btn" onClick={exit} aria-label="暂停并返回">
          <X size={22} />
        </button>
        <div className="learn-progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={session.index}>
          <span style={{ width: `${(session.index / total) * 100}%` }} />
        </div>
        <span className="learn-count">
          {session.index + 1}
          <small>/{total}</small>
        </span>
        <AmbiencePicker unlockAll={!!scope}/>
      </header>
      <main className="learn-stage" key={`${session.id}-${session.index}`}>
        {step.kind === "intro" ? <Intro step={step} /> : <Quiz step={step as Step & { kind: QuizKind }} session={session} />}
      </main>
    </div>
  );
}

function useStepTimer() {
  const t = useRef(performance.now());
  return () => (performance.now() - t.current) / 1000;
}

function Intro({ step }: { step: Step }) {
  const scope=useLearningScope();const advanceNow=scope?.advance??advance;
  const atlas = useAtlas();
  const { entry } = useEntry(step.id);
  const settings = useStore((s) => s.settings);
  const { id: skin, cutLabel, continueLabel } = useStore((s) => skinFor(s.progress.game.skin));
  const elapsed = useStepTimer();
  useEffect(() => {
    if (entry && settings.autoplay) void play(atlas.audio(entry, settings.accent), entry.w, settings.accent);
  }, [entry, atlas, settings.autoplay, settings.accent]);
  const next = useCallback(() => {
    stopAudio();
    if (store.get().settings.sfx) void cue("flip");
    advanceNow(elapsed());
  }, [elapsed,advanceNow]);
  // 早就会了：太熟了，先记为自认掌握，这一轮不再考它；6 秒内可以撤销
  const cut = () => {
    if (!entry) return;
    stopAudio();
    if (store.get().settings.sfx) void cue("flip");
    const undo = (scope?.cutWord??cutWord)(step.id);
    achievementToast(`「${entry.w}」已标为熟词，7 天后抽查`, { label: "撤销", run: undo });
  };
  useKeys({ Enter: next, " ": next });
  if (!entry) return <span className="spinner" />;
  return (
    <div className="intro">
      <p className="stage-label">
        <span className="dot dot-new" /> 初次见面
      </p>
      <EntryView entry={entry} mode="intro" />
      <footer className="learn-actions">
        <button className="btn btn-ghost btn-xl btn-cut" onClick={cut} aria-label={`${cutLabel}，标为熟词，跳过本轮，7 天后抽查`} title={scope ? "自认熟词，7天后抽查" : "自认掌握，7 天后抽查。立即计入宝箱和勋章。"}>
          {cutLabel}
          {skin === "genshin" && <small>跳过本轮，7 天后抽查</small>}
        </button>
        <button className="btn btn-primary btn-xl" onClick={next} aria-label={`${continueLabel}，进入下一步`} autoFocus>
          {continueLabel} <ArrowRight size={20} />
        </button>
        <span className="hint-keys">
          <kbd>Enter</kbd> 继续
        </span>
      </footer>
    </div>
  );
}

const KIND_LABEL: Record<QuizKind, string> = {
  meaning: "它是什么意思？",
  picture: "看图，补全这句话",
  listen: "听，是哪个词？",
  spell: "拼出这个词",
};

function Quiz({ step, session }: { step: Step & { kind: QuizKind }; session: ActiveSession }) {
  const scope=useLearningScope();const advanceNow=scope?.advance??advance;const answerNow=scope?.answer??answer;
  const atlas = useAtlas();
  const ref = atlas.byId.get(step.id)!;
  const { entry } = useEntry(step.id);
  const settings = useStore((s) => s.settings);
  const pending = session.pending;
  const [checkingCut] = useState(() => {
    const card = (scope?.progress??store.get().progress).cards[step.id];
    return !step.retry && card?.cut === 1 && card.due <= Date.now();
  });
  const elapsed = useStepTimer();
  const [hints, setHints] = useState(0);
  // 答题后读单词的那次播放：答对时等它读完再开始倒数
  const spoken = useRef<Promise<unknown> | null>(null);
  const options = useMemo(() => (step.options ?? []).map((id) => atlas.byId.get(id)!).filter(Boolean), [atlas, step.options]);

  const submit = useCallback(
    (value: string, correct: boolean) => {
      if (pending) return;
      const ms = elapsed() * 1000;
      if (correct) {
        const el = document.querySelector<HTMLElement>(step.kind === "spell" ? ".slots" : `[data-option="${value}"]`);
        const r = el?.getBoundingClientRect();
        if (r) burst(r.left + r.width / 2, r.top + r.height / 2);
      }
      if (settings.sfx) void cue(correct ? "correct" : "wrong");
      answerNow(atlas, step, correct, gradeFor(step.kind, correct, ms, hints > 0), value);
      if (checkingCut) { if (correct) achievementToast("抽查通过，已掌握"); else toast("已恢复智能复习", "info"); }
      spoken.current = entry ? play(atlas.audio(entry, settings.accent), entry.w, settings.accent) : null;
    },
    [pending, elapsed, settings, atlas, step, hints, entry, answerNow, checkingCut],
  );

  const next = useCallback(() => {
    stopAudio();
    advanceNow(elapsed());
  }, [elapsed,advanceNow]);

  // 出题时读单词：听音题一定读；「什么意思」「拼写」题在开了自动发音时也读；看图补句不读（一读就把答案说出来了）
  useEffect(() => {
    const say = step.kind === "listen" || (settings.autoplay && (step.kind === "meaning" || step.kind === "spell"));
    if (say && entry && !pending) void play(atlas.audio(entry, settings.accent), entry.w, settings.accent);
  }, [step.kind, entry, atlas, settings.accent, settings.autoplay, pending]);

  const keys: Record<string, () => void> = {};
  if (pending) {
    keys.Enter = next;
    keys[" "] = next;
  } else if (step.kind !== "spell") {
    options.forEach((o, i) => (keys[String(i + 1)] = () => submit(o.id, o.id === ref.id)));
  }
  useKeys(keys);

  if (!entry) return <span className="spinner" />;
  const sentence = entry.ex[0] ? gap(entry.ex[0].en, entry.w) : null;

  return (
    <div className={`quiz quiz-${step.kind} ${pending ? (pending.correct ? "is-right" : "is-wrong") : ""}`}>
      <p className="stage-label">
        <span className={`dot ${step.retry ? "dot-retry" : "dot-review"}`} />
        {checkingCut ? "熟词抽查 · " : step.retry ? "再见一面 · " : ""}
        {scope && step.kind === "picture" && !sentence ? "看图和词义，选出单词" : KIND_LABEL[step.kind]}
      </p>

      <section className="prompt">
        {step.kind === "meaning" && (
          <div className="prompt-word">
            <h2 className="headword" lang="en">
              {entry.w}
            </h2>
            <Speak url={atlas.audio(entry, settings.accent)} text={entry.w} accent={settings.accent} label={<span className="ipa">{settings.accent === "us" ? entry.us || entry.uk : entry.uk || entry.us}</span>} />
          </div>
        )}
        {step.kind === "picture" && (
          <div className="prompt-picture">
            <Illustration src={atlas.img(entry)} word={entry.w} topic={ref.topic} eager />
            <p className="cloze" lang="en">
              {sentence ? (
                <>
                  {sentence.before}
                  <span className="blank">{pending ? sentence.hidden : "　　　"}</span>
                  {sentence.after}
                </>
              ) : (
                entry.senses[0].zh
              )}
            </p>
            {sentence && pending && <p className="cloze-zh">{entry.ex[0].zh}</p>}
          </div>
        )}
        {step.kind === "listen" && (
          <div className="prompt-listen">
            <button className="listen-orb" onClick={() => play(atlas.audio(entry, settings.accent), entry.w, settings.accent)} aria-label="再听一遍">
              <Volume2 size={40} strokeWidth={1.6} />
              <span />
            </button>
            <button className="link" onClick={() => play(atlas.audio(entry, settings.accent), entry.w, settings.accent, 0.7)}>
              慢速再听
            </button>
          </div>
        )}
        {step.kind === "spell" && <SpellPrompt entry={entry} refw={ref} hints={hints} />}
      </section>

      {step.kind === "spell" ? (
        <SpellInput entry={entry} pending={pending} hints={hints} onHint={() => setHints((h) => Math.min(entry.w.length - 1, h + 1))} onSubmit={(v) => submit(v, normalize(v) === normalize(entry.w))} />
      ) : (
        <ul className={`options ${step.kind === "meaning" ? "options-zh" : "options-en"}`}>
          {options.map((o, i) => {
            const isAnswer = o.id === ref.id;
            const chosen = pending?.value === o.id;
            const cls = pending ? (isAnswer ? "is-answer" : chosen ? "is-chosen" : "is-dim") : "";
            return (
              <li key={o.id}>
                <button className={`option ${cls}`} data-option={o.id} onClick={() => submit(o.id, isAnswer)} disabled={!!pending}>
                  <kbd>{i + 1}</kbd>
                  <span lang={step.kind === "meaning" ? "zh" : "en"}>{step.kind === "meaning" ? o.zh : o.word}</span>
                  {pending && isAnswer && <Check size={20} className="option-mark" />}
                  {pending && chosen && !isAnswer && <X size={20} className="option-mark" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {pending && <Feedback entry={entry} refw={ref} correct={pending.correct} onNext={next} spoken={spoken.current} />}
    </div>
  );
}

function SpellPrompt({ entry, refw, hints }: { entry: Entry; refw: WordRef; hints: number }) {
  const atlas = useAtlas();
  const accent = useStore((s) => s.settings.accent);
  const sentence = entry.ex[0] ? gap(entry.ex[0].en, entry.w) : null;
  void hints;
  return (
    <div className="prompt-spell">
      <Illustration src={atlas.img(entry)} word={entry.w} topic={refw.topic} eager className="spell-art" />
      <div>
        <p className="spell-zh">
          <span className="pos">{entry.senses[0].pos}</span> {entry.senses[0].zh}
        </p>
        {sentence && (
          <p className="cloze cloze-sm" lang="en">
            {sentence.before}
            <span className="blank">　　　</span>
            {sentence.after}
          </p>
        )}
        <Speak url={atlas.audio(entry, accent)} text={entry.w} accent={accent} size="sm" label="听发音" />
      </div>
    </div>
  );
}

function SpellInput({ entry, pending, hints, onHint, onSubmit }: { entry: Entry; pending?: { correct: boolean; value: string }; hints: number; onHint: () => void; onSubmit: (v: string) => void }) {
  const [value, setValue] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const target = entry.w;
  const prefix = target.slice(0, hints);
  useEffect(() => {
    if (hints && !normalize(value).startsWith(normalize(prefix))) setValue(prefix);
    input.current?.focus();
  }, [hints]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = pending ? pending.value : value;
  return (
    <form
      className="spell"
      onSubmit={(e) => {
        e.preventDefault();
        if (!pending && value.trim()) onSubmit(value);
      }}
    >
      <div className="slots" aria-hidden="true" onClick={() => input.current?.focus()}>
        {Array.from(target).map((ch, i) => {
          const typed = shown[i];
          const ok = typed !== undefined && typed.toLowerCase() === ch.toLowerCase();
          return (
            <span key={i} className={`slot ${ch === " " ? "slot-space" : ""} ${typed !== undefined ? (pending ? (ok ? "is-ok" : "is-bad") : "is-filled") : ""} ${!pending && i === shown.length ? "is-caret" : ""}`}>
              {pending && !pending.correct ? ch : typed ?? ""}
            </span>
          );
        })}
      </div>
      <input
        ref={input}
        className="spell-input"
        value={shown}
        onChange={(e) => !pending && setValue(e.target.value.slice(0, target.length + 6))}
        autoFocus
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="done"
        aria-label={`拼写，${target.length} 个字符`}
        readOnly={!!pending}
      />
      {!pending && (
        <div className="spell-actions">
          <button type="button" className="btn btn-ghost" onClick={onHint} disabled={hints >= target.length - 1}>
            <Lightbulb size={17} /> 提示字母
          </button>
          <button type="submit" className="btn btn-primary" disabled={!value.trim()}>
            确认 <kbd>Enter</kbd>
          </button>
        </div>
      )}
    </form>
  );
}

/** 答对后进度条走这么久（同时读单词，读完才走），自动进下一题；答错不自动走，要学生看清后自己点继续 */
const AUTO_NEXT_MS = 1000;

function Feedback({ entry, refw, correct, onNext, spoken }: { entry: Entry; refw: WordRef; correct: boolean; onNext: () => void; spoken: Promise<unknown> | null }) {
  const atlas = useAtlas();
  const btn = useRef<HTMLButtonElement>(null);
  const [counting, setCounting] = useState(false);
  useEffect(() => btn.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (!correct) return;
    let alive = true;
    // 进度条马上开始走，同时读单词；两样都结束才进下一题（读音最多等 3 秒，避免没声音时卡住）
    setCounting(true);
    const read = Promise.race([spoken ?? Promise.resolve(), new Promise((r) => window.setTimeout(r, 3000))]);
    const bar = new Promise((r) => window.setTimeout(r, AUTO_NEXT_MS));
    void Promise.all([read, bar]).then(() => alive && onNext());
    return () => {
      alive = false;
    };
  }, [correct]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`feedback ${correct ? "is-right" : "is-wrong"}`} role="status">
      <div className="feedback-inner">
        <Illustration src={atlas.img(entry, "thumb")} word={entry.w} topic={refw.topic} className="feedback-art" />
        <div className="feedback-text">
          <p className="feedback-verdict"><span className="study-verdict-row"><StudyAnswerMark correct={correct} />{correct ? "答对了" : "没关系，记住它"}</span></p>
          <p className="feedback-word">
            <b lang="en">{entry.w}</b>
            <span className="ipa">{entry.uk || entry.us}</span>
          </p>
          <p className="feedback-zh">
            {entry.senses
              .slice(0, 2)
              .map((s) => `${s.pos} ${s.zh}`)
              .join("　")}
          </p>
          {entry.ex[0] && (
            <p className="feedback-ex" lang="en">
              <Highlight text={entry.ex[0].en} word={entry.w} />
            </p>
          )}
        </div>
        <button
          ref={btn}
          className={`btn btn-xl ${correct ? "btn-sage" : "btn-terra"} ${counting ? "is-counting" : ""}`}
          style={{ "--auto": `${AUTO_NEXT_MS}ms` } as React.CSSProperties}
          onClick={onNext}
        >
          {correct ? "下一题" : "看清了，继续"} <ArrowRight size={20} />
        </button>
      </div>
    </div>
  );
}

function Summary({ session }: { session: ActiveSession }) {
  const scope=useLearningScope();const routeGo=scope?.go??go;
  const atlas = useAtlas();
  useEffect(() => {
    if (store.get().settings.sfx) void cue("complete");
  }, []);
  const stats = sessionStats(session);
  const words = [...new Set(session.steps.map((s) => s.id))].map((id) => atlas.byId.get(id)!).filter(Boolean);
  const wrong = words.filter((w) => session.graded[w.id] === Rating.Again);
  const minutes = Math.max(1, Math.round(((session.finished ?? Date.now()) - session.started) / 60000));
  const done = () => {
    if(scope)scope.updateSession(null);else store.progress((p) => ({ ...p, session: null }));
    routeGo({ page: "today" });
  };
  const again = () => {
    if(scope){scope.start({ids:wrong.map(w=>w.id)});return;}
    const { progress, settings } = store.get();
    store.progress((p) => ({ ...p, session: buildSession(atlas, progress, settings, { ids: wrong.map((w) => w.id) }) }));
  };
  return (
    <div className="learn summary">
      <div className="summary-card">
        <div className="summary-sky">
          <Galaxy mode="mini" highlight={words.map((w) => w.id)} ignite />
          <p>今天点亮了 {words.length} 颗星</p>
        </div>
        <p className="eyebrow study-completion-title"><StudyAchievement trophy animate={!!session.finished && Date.now() - session.finished < 6000} />这一程结束了</p>
        <h1 className="display">{stats.accuracy >= 90 ? "漂亮的一程。" : stats.accuracy >= 60 ? "稳稳向前。" : "错过的，会再相遇。"}</h1>
        <div className="summary-stats">
          <Ring value={stats.accuracy / 100} size={128} tone={stats.accuracy >= 60 ? "sage" : "terra"}>
            <b>{stats.accuracy}%</b>
            <small>首次正确</small>
          </Ring>
          <dl>
            <div>
              <dt>新词</dt>
              <dd>{session.newIds.length}</dd>
            </div>
            <div>
              <dt>复习</dt>
              <dd>{session.reviewIds.length}</dd>
            </div>
            <div>
              <dt>用时</dt>
              <dd>
                {minutes}
                <small>分钟</small>
              </dd>
            </div>
          </dl>
        </div>
        <ul className="summary-words">
          {words.map((w) => (
            <li key={w.id} className={session.graded[w.id] === Rating.Again ? "is-wrong" : ""}>
              <Illustration src={atlas.img(w, "thumb")} word={w.word} topic={w.topic} />
              <span lang="en">{w.word}</span>
              <small>{w.zh}</small>
            </li>
          ))}
        </ul>
        <p className="summary-note">{scope ? "已按这次的答题情况排好下次复习，答错的词会更早回来。" : "FSRS 已为每个词排好下次相遇的时间。答错的词，会更早回来。"}</p>
        <div className="summary-actions">
          {wrong.length > 0 && (
            <button className="btn btn-ghost" onClick={again}>
              <RotateCcw size={18} /> 再练 {wrong.length} 个错词
            </button>
          )}
          {!scope && <button className="btn btn-ghost" onClick={() => shareSession(atlas, session)}>
            <Share2 size={18} /> 分享成绩卡
          </button>}
          <button className="btn btn-primary btn-xl" onClick={done} ref={(b) => b?.focus({ preventScroll: true })}>
            完成 <ArrowRight size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}

/** Page-level shortcuts that ignore typing in inputs (except Enter, which forms handle). */
export function useKeys(map: Record<string, () => void>) {
  const ref = useRef(map);
  ref.current = map;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement;
      const typing = t.tagName === "INPUT" || t.tagName === "TEXTAREA";
      if (typing && !(e.key === "Enter" && (t as HTMLInputElement).readOnly)) return;
      if (t.tagName === "BUTTON" && (e.key === "Enter" || e.key === " ")) return;
      const fn = ref.current[e.key];
      if (fn) {
        e.preventDefault();
        fn();
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
}
