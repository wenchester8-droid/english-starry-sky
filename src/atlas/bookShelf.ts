import type { Atlas } from "./types";

/** Independent per-book resources. Never use another book's atlas as the selected book. */
export function createBookShelf(books: readonly string[], load: (id: string) => Promise<Atlas>) {
  let state: { ready: Record<string, Atlas>; failed: Record<string, string> } = { ready: {}, failed: {} };
  const listeners = new Set<() => void>();
  const pending = new Map<string, Promise<void>>();
  const publish = (next: typeof state) => { state = next; listeners.forEach(fn => fn()); };
  const ensure = (id: string): Promise<void> => {
    if (state.ready[id]) return Promise.resolve();
    const flight = pending.get(id);
    if (flight) return flight;
    const task = Promise.resolve().then(() => load(id)).then(
      atlas => publish({ ...state, ready: { ...state.ready, [id]: atlas } }),
      err => publish({ ...state, failed: { ...state.failed, [id]: err instanceof Error ? err.message : "词库加载失败" } }),
    ).finally(() => { pending.delete(id); });
    pending.set(id, task);
    if (state.failed[id]) {
      const failed = { ...state.failed }; delete failed[id]; publish({ ...state, failed });
    }
    return task;
  };
  return {
    get: () => state,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    async select(id: string) {
      await ensure(id); // current book can render even if another index is stalled indefinitely
      for (const other of books) if (other !== id && !state.failed[other]) void ensure(other);
    },
    retry: ensure,
  };
}
