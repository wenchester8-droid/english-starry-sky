import { useSyncExternalStore } from "react";

interface T {
  id: number;
  text: string;
  tone: "info" | "ok" | "warn";
  /** 提示里带一个按钮（如「撤销」，借鉴 sonner 的做法）：点了执行、提示消失 */
  action?: { label: string; run: () => void };
}
let items: T[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

const drop = (id: number) => {
  items = items.filter((x) => x.id !== id);
  emit();
};

export function toast(text: string, tone: T["tone"] = "info", action?: T["action"]) {
  const id = Date.now() + Math.random();
  items = [...items.slice(-2), { id, text, tone, action }];
  emit();
  // 带按钮的多留一会儿，来得及点
  window.setTimeout(() => drop(id), action ? 6000 : 3200);
}

export function Toasts() {
  const list = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => items,
  );
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`toast toast-${t.tone} ${t.action ? "has-action" : ""}`}>
          <span>{t.text}</span>
          {t.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                t.action!.run();
                drop(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
