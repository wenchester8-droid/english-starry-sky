import { useEffect, useRef, useState } from "react";
import {
  BookX,
  ClipboardCheck,
  Headphones,
  Layers,
  Volume2,
} from "lucide-react";
import { practiceCopyFor } from "../lib/practiceCopy";
import { ProgressRail } from "../ui/ProgressRail";
import { primaryAssetRoot } from "./loader";
import {
  topicOf,
  modes,
  topics,
  type PracticeRecord,
  type Round,
} from "./practice";
import catalog from "./practiceUnits.json";
import side from "./practice-side.webp";
import "./practice.css";

interface Question {
  id: string;
  unit: number;
  type: string;
  prompt: string;
  text: string;
  choices: string[];
  answer: string;
  explanation: string;
  page: number | null;
  audio: string[];
}
const unitOf = (id: number) => Math.floor(id / 50);
function shuffle<T>(list: T[]) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function draw(
  bank: Question[],
  units: number[],
  topic: string,
  quick: boolean,
  test: boolean,
) {
  const order = shuffle(units);
  const offset = order.length === 2 && Math.random() < 0.5 ? 1 : 0;
  const groups = order.flatMap((u, index) => {
    const ids = Array.from({ length: 50 }, (_, i) => u * 50 + i).filter(
      (id) => !topic || bank[id].type === topic,
    );
    const by = (type: string) =>
      shuffle(ids.filter((id) => bank[id].type === type));
    const reading = new Map<string, number[]>();
    for (const id of by("阅读")) {
      const key = bank[id].text.split("\n\n")[0];
      if (!reading.has(key)) reading.set(key, []);
      reading.get(key)!.push(id);
    }
    const passages = Array.from(reading.values());
    if (!quick)
      return [
        ...ids.filter((id) => bank[id].type !== "阅读").map((id) => [id]),
        ...passages.map((g) => g.sort((a, b) => a - b)),
      ];
    if (topic)
      return [
        topic === "阅读"
          ? shuffle(passages)[0].slice(0, 2)
          : shuffle(ids).slice(0, 2),
      ];
    if (order.length > 1)
      return index < Math.ceil(order.length / 4)
        ? [shuffle(passages)[0].slice(0, 2)]
        : [[by("听力")[0]], [by((index + offset) % 2 ? "词句" : "交际")[0]]];
    const n = Math.random() < 0.4 ? 3 : 2;
    return [
      ...[
        ...by("听力").slice(0, n),
        ...by("词句").slice(0, 6 - n),
        ...by("交际").slice(0, 2),
      ].map((id) => [id]),
      shuffle(passages)[0].slice(0, 2),
    ];
  });
  return (test || units.length > 1 || !quick ? shuffle(groups) : groups).flat();
}
function Stem({ text }: { text: string }) {
  const [body, claim] = text.split("\n\n");
  const [title, ...rows] = body.split("\n");
  return (
    <>
      {body.startsWith("▤ ") ? (
        <table className="task-grid">
          <caption>{title.slice(2)}</caption>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {row
                  .split(" | ")
                  .map((v, j) =>
                    i ? <td key={j}>{v}</td> : <th key={j}>{v}</th>,
                  )}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        body && <p className="pt-stem">{body}</p>
      )}
      {claim && <strong>{claim}</strong>}
    </>
  );
}
function Segments({
  options,
  value,
  change,
}: {
  options: readonly string[];
  value: number;
  change: (i: number) => void;
}) {
  return (
    <div className="segmented segmented-wide">
      {options.map((t, i) => (
        <button
          key={t}
          aria-pressed={value === i}
          className={value === i ? "is-on" : ""}
          onClick={() => change(i)}
        >
          {t}
        </button>
      ))}
    </div>
  );
}
const empty: PracticeRecord = { at: 0, results: {}, count: 0 };
type Props = {
  skin?: string;
  book: string;
  record?: PracticeRecord;
  onSave: (record: PracticeRecord, immediate: boolean) => void;
};
export default function PrimaryPractice({
  book,
  skin,
  record = empty,
  onSave,
}: Props) {
  const copy = practiceCopyFor(skin);
  const names = catalog[book as keyof typeof catalog];
  const root = primaryAssetRoot(book);
  const [pick, setPick] = useState(0),
    [range, setRange] = useState(0),
    [topic, setTopic] = useState(0),
    [short, setShort] = useState(true);
  const [selected, select] = useState([0]);
  const units = range === 2 ? names.map((_, i) => i) : selected;
  const quick = short && (units.length > 1 || pick !== 1);
  const count = quick
    ? units.length === 1
      ? 10
      : units.length * 2
    : units.length * (pick === 1 ? [12, 18, 10, 10][topic] : 50);
  const wrong = Object.keys(record.results)
    .map(Number)
    .filter((n) => record.results[n] > 0);
  const bank = useRef<Question[]>([]).current;
  const latest = useRef(record);
  latest.current = record;
  const currentId = record.round?.ids[record.round.pos];
  const [active, setActive] = useState(false),
    [summary, setSummary] = useState<Round>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [pending, setPending] = useState<Round>(),
    [heard, setHeard] = useState(false),
    [playing, setPlaying] = useState("");
  const player = useRef<HTMLAudioElement | null>(null);
  const request = useRef<AbortController | null>(null);
  function stop() {
    player.current?.pause();
    player.current = null;
  }
  useEffect(
    () => () => {
      stop();
      request.current?.abort();
    },
    [],
  );
  useEffect(() => {
    stop();
    setHeard(false);
    setPlaying("");
    setPending(undefined);
    setError("");
  }, [currentId]);
  function reset() {
    stop();
    setPlaying("");
    setPending(undefined);
    setHeard(false);
    setError("");
    window.scrollTo(0, 0);
  }
  const [guarded, setGuarded] = useState(false);
  useEffect(() => {
    if (!guarded) return;
    const timer = window.setTimeout(() => setGuarded(false), 260);
    return () => window.clearTimeout(timer);
  }, [guarded]);
  function advancePending() {
    const live = latest.current.round;
    if (
      !pending ||
      !live ||
      live.mode !== pending.mode ||
      live.pos !== pending.pos ||
      live.ids[live.pos] !== pending.ids[pending.pos] ||
      live.answers[live.pos] !== pending.answers[pending.pos] ||
      live.pos + 1 >= live.ids.length
    )
      return false;
    save({ ...live, pos: live.pos + 1 });
    return true;
  }
  useEffect(() => {
    if (!active || !pending) return;
    const timer = window.setTimeout(
      () => {
        if (advancePending()) {
          reset();
          setGuarded(true);
        } else setPending(undefined);
      },
      pending.mode === "综合小测" ? 480 : 850,
    );
    return () => window.clearTimeout(timer);
  }, [pending, active]);
  async function play(q: Question) {
    setPending(undefined);
    stop();
    setError("");
    const audio = (player.current = new Audio());
    try {
      for (const [i, path] of q.audio.entries()) {
        setPlaying(
          q.audio.length > 1
            ? i
              ? "选项 " + "ABC"[i - 1]
              : "例词"
            : "播放中…",
        );
        audio.src = root + path;
        await new Promise<void>((resolve, reject) => {
          let timer = setTimeout(() => reject(), 15000);
          audio.onplaying = () => {
            clearTimeout(timer);
            timer = setTimeout(() => reject(), 60000);
          };
          audio.onended = () => {
            clearTimeout(timer);
            resolve();
          };
          audio.onpause = () => {
            if (!audio.ended) {
              clearTimeout(timer);
              reject();
            }
          };
          audio.onerror = () => {
            clearTimeout(timer);
            reject();
          };
          audio.play().catch(() => {
            clearTimeout(timer);
            reject();
          });
        });
        if (player.current !== audio) return;
      }
      setHeard(true);
    } catch {
      if (player.current !== audio) return;
      setError("播放失败，可重试或跳过。");
      const response = await fetch(audio.src, {
        method: "HEAD",
        signal: AbortSignal.timeout(3000),
      }).catch(() => null);
      if (player.current === audio && response?.status === 401)
        setError("登录已过期，请刷新并重新登录。");
    } finally {
      if (player.current === audio) {
        stop();
        setPlaying("");
      }
    }
  }
  function save(
    round: Round | undefined,
    patch: Partial<PracticeRecord> = {},
    immediate = false,
  ) {
    onSave(
      {
        ...latest.current,
        ...patch,
        round,
        at: Math.max(latest.current.at + 1, Date.now()),
      },
      immediate,
    );
  }
  async function start(resume?: Round, retry?: number[]) {
    if (
      !resume &&
      record.round &&
      !confirm("开始新练习会替换本册未完成的练习，确定继续吗？")
    )
      return;
    reset();
    setBusy(true);
    const controller = (request.current = new AbortController());
    const ids = resume?.ids ?? retry;
    try {
      await Promise.all(
        (ids ? [...new Set(ids.map(unitOf))] : units).map(async (u) => {
          if (bank[u * 50]) return;
          const res = await fetch(root + "practice/u" + (u + 1) + ".json", {
            signal: controller.signal,
          });
          if (!res.ok) throw Error(String(res.status));
          const rows: Question[] = await res.json();
          if (
            rows.length !== 50 ||
            rows.some(
              (q, i) =>
                q.id !==
                  book + (u + 1) + "-" + String(i + 1).padStart(2, "0") ||
                !q.choices.includes(q.answer) ||
                q.type !== topics[topicOf(i)],
            )
          )
            throw Error();
          rows.forEach((q, i) => (bank[u * 50 + i] = q));
        }),
      );
      if (controller.signal.aborted) return;
      if (latest.current.at !== record.at) {
        setError("学习记录已同步，请重新选择练习。");
        return;
      }
      if (!resume)
        save({
          ids:
            retry ??
            draw(
              bank,
              units,
              pick === 1 ? topics[topic] : "",
              quick,
              pick === 2,
            ),
          pos: 0,
          mode: retry ? "错题" : modes[pick],
          answers: [],
        });
      setSummary(undefined);
      setActive(true);
    } catch (e) {
      if (!controller.signal.aborted)
        setError(
          e instanceof Error && e.message === "401"
            ? "登录已过期，请刷新并重新登录。"
            : "未能读取练习，请检查网络后重试。",
        );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  function home() {
    advancePending();
    reset();
    setSummary(undefined);
    setActive(false);
  }
  const r = summary ?? record.round;
  if (!active || !r || r.ids.some((n) => !bank[n]))
    return (
      <div className="page practice primary-practice">
        <header className="page-head">
          <p className="eyebrow">练习</p>
          <h1 className="display">{copy.title}</h1>
        </header>
        {record.round && (
          <button
            className="btn btn-primary resume"
            disabled={busy}
            onClick={() => start(record.round)}
          >
            继续{record.round.mode} · 第 {record.round.pos + 1} /{" "}
            {record.round.ids.length} 题
          </button>
        )}
        {(error || busy) && <p role="status">{error || "正在准备练习…"}</p>}
        <div className="practice-grid">
          <section className="panel">
            <h3 className="eyebrow">模式</h3>
            <div className="mode-cards">
              {[Layers, Headphones, ClipboardCheck].map((Icon, i) => (
                <button
                  key={i}
                  className={"mode-card " + (pick === i ? "is-on" : "")}
                  aria-pressed={pick === i}
                  onClick={() => setPick(i)}
                >
                  <Icon size={22} />
                  <b>{modes[i]}</b>
                  <small>{["逐题讲解", "选一类练", "交卷看分"][i]}</small>
                </button>
              ))}
            </div>
            <div className="scope-head">
              <h3 className="eyebrow">练习范围</h3>
              <small>已选 {units.length} 个单元</small>
            </div>
            <Segments
              options={["单元", "多选", "全册"]}
              value={range}
              change={(i) => {
                setRange(i);
                if (i === 0) select([selected[0]]);
              }}
            />
            {range !== 2 ? (
              <div className="scope-grid">
                {names.map((name, i) => (
                  <button
                    key={i}
                    aria-pressed={selected.includes(i)}
                    onClick={() =>
                      select(
                        !range
                          ? [i]
                          : !selected.includes(i)
                            ? [...selected, i]
                            : selected.length > 1
                              ? selected.filter((x) => x !== i)
                              : selected,
                      )
                    }
                  >
                    <b>Unit {i + 1}</b>
                    <small>{name}</small>
                  </button>
                ))}
              </div>
            ) : (
              <p className="scope-all">全册 {names.length} 个单元混合练习</p>
            )}
            {pick === 1 && (
              <Segments options={topics} value={topic} change={setTopic} />
            )}
            {(units.length > 1 || pick !== 1) && (
              <Segments
                options={[
                  units.length > 1 ? "每单元抽 2 题" : "随机练 10 题",
                  "全部 " +
                    units.length * (pick === 1 ? [12, 18, 10, 10][topic] : 50) +
                    " 题",
                ]}
                value={short ? 0 : 1}
                change={(i) => setShort(!i)}
              />
            )}
            <p className="muted">
              {pick === 2
                ? "可以回改，交卷后看解析。"
                : pick === 1
                  ? "集中练习" + topics[topic] + "题。"
                  : "每单元 50 题，含听力、词句、交际和阅读。"}
            </p>
            <button
              className="btn btn-primary btn-xl"
              disabled={busy}
              onClick={() => start()}
            >
              {copy.start} · {modes[pick]} {count} 题
            </button>
          </section>
          <section className="mode-card wrong-card">
            <BookX />
            <b>全册错题</b>
            <small>重新做对后自动移出错题本。</small>
            <div className="chips">
              {topics.map((t, i) => {
                const list = wrong.filter((id) => topicOf(id) === i);
                return list.length && list.length < wrong.length ? (
                  <button
                    className="chip-btn"
                    key={t}
                    disabled={busy}
                    onClick={() => start(undefined, list)}
                  >
                    {t} {list.length} 题
                  </button>
                ) : null;
              })}
            </div>
            <button
              className="btn btn-primary"
              disabled={!wrong.length || busy}
              onClick={() => start(undefined, wrong)}
            >
              {wrong.length ? "重练 " + wrong.length + " 题" : "暂无错题"}
            </button>
          </section>
          <section className="panel practice-side">
            <img src={side} alt="" />
            <h3 className="eyebrow">本册记录</h3>
            <p>已完成 {record.count} 轮练习</p>
            <p>小测最高分　{record.best ?? "—"}</p>
          </section>
        </div>
      </div>
    );
  const { ids, answers, pos, mode } = r;
  const correct = (n: number, i: number) =>
    bank[n].choices[answers[i]] === bank[n].answer;
  const skipped = answers.filter((a) => a === -1).length;
  const total = ids.length - skipped;
  const bad = ids.filter((n, i) => answers[i] !== -1 && !correct(n, i));
  const score = total
    ? Math.round((1000 * (total - bad.length)) / total) / 10
    : 0;
  const test = mode === "综合小测";
  if (summary)
    return (
      <div className="page pt-quiz primary-practice">
        <section className="panel pt-card">
          <h2>
            {mode} · {copy.done}{test && total ? " · " + score + " 分" : ""}
          </h2>
          <b>
            答对 {total - bad.length} / {total} 题
          </b>
          {!!skipped && (
            <p>跳过 {skipped} 题，仅统计已答题目，本轮不计入最高分。</p>
          )}
          <button className="btn btn-ghost" onClick={home}>
            返回练习
          </button>
          <button
            className={bad.length ? "btn btn-ghost" : "btn btn-primary"}
            disabled={busy || !!record.round}
            onClick={() => {
              reset();
              save({ ids, mode, pos: 0, answers: [] }, {}, true);
              setSummary(undefined);
            }}
          >
            {copy.again} · 原题
          </button>
          {!!bad.length && (
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() => start(undefined, bad)}
            >
              订正这 {bad.length} 题
            </button>
          )}
          {error && <p role="alert">{error}</p>}
          {ids.map((id, i) => {
            const q = bank[id];
            return (
              <details key={id} open={!correct(id, i)}>
                <summary>
                  {answers[i] === -1 ? "跳过" : correct(id, i) ? "✓" : "再看"}　
                  {i + 1}. Unit {q.unit} · {q.prompt}
                </summary>
                <Stem text={q.text} />
                {!!q.audio.length && (
                  <button className="btn btn-ghost" onClick={() => play(q)}>
                    再听一遍
                  </button>
                )}
                {answers[i] !== -1 && <p>你选了 {q.choices[answers[i]]}</p>}
                <b>正确答案　{q.answer}</b>
                <p>{q.explanation}</p>
              </details>
            );
          })}
        </section>
      </div>
    );
  const id = ids[pos],
    q = bank[id];
  const done = !test && answers[pos] != null;
  const selectedAnswer = answers[pos];
  const more =
    q.type === "阅读" &&
    ids
      .slice(pos + 1)
      .some((n) => bank[n].text.split("\n\n")[0] === q.text.split("\n\n")[0]);
  function selectAnswer(i: number) {
    stop();
    setPlaying("");
    const next = [...answers];
    next[pos] = i;
    const round = { ...r!, answers: next };
    const right = q.choices[i] === q.answer;
    save(
      round,
      test
        ? {}
        : {
            results: {
              ...record.results,
              [id]: (right ? -1 : 1) * Math.max(Date.now(), record.at + 1),
            },
          },
    );
    if ((test || right) && pos + 1 < ids.length) setPending(round);
  }
  function forward() {
    reset();
    if (pos + 1 < ids.length) {
      setGuarded(true);
      save({ ...r!, pos: pos + 1 });
      return;
    }
    const results = { ...record.results };
    if (test)
      ids.forEach(
        (n, i) =>
          answers[i] !== -1 &&
          (results[n] =
            (correct(n, i) ? -1 : 1) * Math.max(Date.now(), record.at + 1)),
      );
    setSummary(r);
    save(
      undefined,
      {
        results,
        count: record.count + (total ? 1 : 0),
        best:
          test && !skipped ? Math.max(record.best ?? 0, score) : record.best,
      },
      true,
    );
  }
  return (
    <div className="page points pt-quiz primary-practice">
      <header className="pt-quiz-top">
        <button className="btn btn-ghost" onClick={home}>
          返回练习
        </button>
        <ProgressRail
          className="learn-progress"
          label="练习进度"
          value={answers.length}
          total={ids.length}
        />
        <span className="pt-count">
          {pos + 1} / {ids.length}
        </span>
      </header>
      <section className="panel pt-card">
        <p className="eyebrow">
          Unit {q.unit} · {mode} · {q.type}
        </p>
        <h2>{q.prompt}</h2>
        {!!q.audio.length && (
          <button
            className="btn btn-primary btn-xl listen"
            onClick={() => play(q)}
            disabled={!!playing}
          >
            <Volume2 />
            {playing || (heard ? "再听一遍" : "听录音")}
          </button>
        )}
        {error && <p role="alert">{error}</p>}
        {error && q.audio.length > 0 && answers[pos] == null && (
          <button
            className="btn btn-ghost"
            onClick={() => {
              const next = [...answers];
              next[pos] = -1;
              reset();
              save({ ...r, answers: next });
            }}
          >
            跳过此题，不计分
          </button>
        )}
        {answers[pos] === -1 && <p>本题已跳过。</p>}
        <Stem text={q.text} />
        <ul
          className={
            "options options-en " +
            (book === "3a" && id === 0 ? "pictures" : "")
          }
        >
          {q.choices.map((o, i) => (
            <li key={i}>
              <button
                className={
                  "option " +
                  (done
                    ? o === q.answer
                      ? "is-answer"
                      : selectedAnswer === i
                        ? "is-chosen"
                        : "is-dim"
                    : selectedAnswer === i
                      ? "selected"
                      : "")
                }
                disabled={
                  guarded ||
                  done ||
                  (!!q.audio.length && !heard && (answers[pos] ?? -1) < 0)
                }
                aria-pressed={selectedAnswer === i}
                onClick={() => selectAnswer(i)}
              >
                <kbd>{"ABCD"[i]}</kbd>
                {book === "3a" && id === 0 ? (
                  <img
                    src={root + "practice/practice-" + i + ".webp"}
                    alt={o}
                  />
                ) : (
                  <span>{o}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
        {done && answers[pos] !== -1 && (
          <div className="review">
            <b>{correct(id, pos) ? "答对了！" : "正确答案是 " + q.answer}</b>　
            {more ? "同篇解析可在本轮结束后查看。" : q.explanation}
            {q.page && <small>课本第 {q.page} 页</small>}
          </div>
        )}
        <div className="controls">
          {test && pos > 0 && (
            <button
              className="btn btn-ghost"
              onClick={() => {
                reset();
                save({ ...r, pos: pos - 1 });
              }}
            >
              上一题
            </button>
          )}
          {selectedAnswer != null && (
            <button
              className="btn btn-primary btn-xl forward"
              onClick={forward}
            >
              {pos + 1 === ids.length
                ? test ? "交卷 · " + copy.summary : copy.summary
                : pending ? copy.next + "…" : copy.next}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
