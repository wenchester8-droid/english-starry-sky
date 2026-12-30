import { PRIMARY_BOOKS, isPrimaryBookId } from "../primary/types";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState } from "react";
import { useAtlas } from "../atlas/context";
import { BOOKS, bookById, suggestBook } from "../lib/books";
import { APP_NAME } from "../lib/unit";
import { store, useStore } from "../store/store";
import { StartChoice } from "../ui/StartPicker";
import { toast } from "../ui/Toast";

/** 第一次打开：① 选册数（按日期预选好）② 从哪里开始。每天几颗新星默认 10，在「我的」里改。 */
export function Onboarding() {
  const atlas = useAtlas();
  const settings = useStore((s) => s.settings);
  const [step, setStep] = useState<1 | 2>(1);
  const [book, setBook] = useState(() => suggestBook());
  const [level, setLevel] = useState(0);

  // 选好册数先存下来，第二步的单元列表就是这一册的
  const next = () => {
    store.settings({ book });
    setLevel(0);
    setStep(2);
  };
  const finish = () => store.settings({ onboarded: true, startLevel: level, starts: { ...settings.starts, [settings.book]: level } });

  return (
    <div className="onboard" role="dialog" aria-modal="true" aria-label="欢迎">
      <div className="onboard-card">
        <img className="onboard-art" src={`${import.meta.env.BASE_URL}brand/hero.webp`} alt="" />
        <div className="onboard-body">
          <p className="eyebrow">
            欢迎来到{APP_NAME} · {step === 1 ? "选择小学或初中课本" : "选择起始单元"}
          </p>
          {step === 1 ? (
            <>
              <h1 className="display">你在学哪一册？</h1>
              <fieldset>
                <legend>人教版 · 初中英语</legend>
                <div className="choice-grid">
                  {BOOKS.map((b) => (
                    <button
                      key={b.id}
                      className={`choice ${book === b.id ? "is-on" : ""} ${b.ready ? "" : "is-soon"}`}
                      aria-pressed={book === b.id}
                      aria-disabled={!b.ready}
                      onClick={() => (b.ready ? setBook(b.id) : toast(`${b.name}还在准备中`, "warn"))}
                    >
                      <b>{b.name}</b>
                      <small>{b.ready ? (b.id === suggestBook() ? "这学期" : "可以学") : "准备中"}</small>
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset style={{ marginTop: 12 }}>
                <legend>人教版 · 吴欣主编 · 小学英语（点读版）</legend>
                <div className="choice-grid">
                  {PRIMARY_BOOKS.filter(b => b.ready).map(b => (
                    <button
                      key={b.id}
                      className={`choice ${book === b.id ? "is-on" : ""}`}
                      aria-pressed={book === b.id}
                      onClick={() => setBook(b.id)}
                    >
                      <b>🐣 {b.name}</b>
                      <small>原版课本点读</small>
                    </button>
                  ))}
                </div>
              </fieldset>
              <button
                className="btn btn-primary btn-xl"
                onClick={() => {
                  if (isPrimaryBookId(book)) {
                    store.settings({ book, onboarded: true });
                  } else {
                    next();
                  }
                }}
              >
                {isPrimaryBookId(book) ? "进入小学点读" : "下一步"} <ArrowRight size={20} />
              </button>
            </>
          ) : (
            <>
              <h1 className="display">
                {bookById(settings.book).name}，
                <br />
                {atlas.count.toLocaleString()} 颗星等你点亮。
              </h1>
              <fieldset>
                <legend>从哪里开始？</legend>
                <StartChoice value={level} onChange={setLevel} />
              </fieldset>
              <button className="btn btn-primary btn-xl" onClick={finish}>
                出发 <ArrowRight size={20} />
              </button>
              <button className="btn btn-ghost btn-sm onboard-back" onClick={() => setStep(1)}>
                <ArrowLeft size={16} /> 上一步
              </button>
            </>
          )}
          <p className="muted">
            {isPrimaryBookId(book)
              ? "进度会自动存到云端，换设备输入同样的昵称和密码就能继续学习；以后也可以随时切换小学与初中课本。"
              : "进度会自动存到云端，换手机输入同样的昵称和密码就能找回；每天点亮几颗新星，以后可以在「我的」里修改。"}
          </p>
        </div>
      </div>
    </div>
  );
}
