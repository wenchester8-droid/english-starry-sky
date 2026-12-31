// Activities may overlap (e.g. a listening sequence playing a single clip).
const holds = new Set<symbol>();
const listeners = new Set<() => void>();
export function holdUpdate() {
  const id = Symbol();
  holds.add(id);
  return () => { if (holds.delete(id) && !holds.size) signalUpdateSafePoint(); };
}
export const updateHeld = () => holds.size > 0;
export const onUpdateSafePoint = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const signalUpdateSafePoint = () => { listeners.forEach(f => f()); };
export const protectedRoute = (hash: string) => /^#\/*(?:learn|practice)(?:[/?]|$)/.test(hash);
export async function duringActivity<T>(work: () => Promise<T>) {
  const release = holdUpdate();
  try { return await work(); } finally { release(); }
}

const validBuild = (v: unknown): v is string => typeof v === "string" && /^\d{14}$/.test(v);

export function updateQueue(io: {
  current: string; seen: (v: string) => boolean; safe: () => boolean;
  prepare: () => Promise<void>; confirm: () => Promise<unknown>; apply: (v: string) => void;
}) {
  let pending = "", busy = false;
  const candidate = (v: string) => v !== io.current && !io.seen(v) ? v : "";
  async function tryApply(followUp = true): Promise<void> {
    if (busy || !pending || !io.safe()) return;
    const expected = pending;
    busy = true;
    try {
      await io.prepare();
      if (!io.safe() || pending !== expected) return;
      // This is a second, real no-store network read, after the activity ends.
      // A browser may report "online" on dead Wi-Fi or a captive portal.
      const confirmed = await io.confirm();
      if (!validBuild(confirmed) || pending !== expected) return;
      pending = candidate(confirmed);
      if (pending !== expected || !io.safe()) return;
      pending = "";
      io.apply(confirmed);
    } finally {
      busy = false;
      // A different offer/rollback may have arrived during network verification.
      // At most one immediate recheck, even if inconsistent servers alternate.
      if (followUp && pending && pending !== expected && io.safe()) await tryApply(false);
    }
  }
  return {
    offer(value: unknown) {
      if (!validBuild(value)) return;
      pending = candidate(value);
      return tryApply();
    },
    tryApply,
  };
}
