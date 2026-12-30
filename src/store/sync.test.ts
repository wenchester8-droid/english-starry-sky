import assert from "node:assert/strict";
import { test } from "node:test";

test("答题位置只写本机，学习成果和设置仍触发云端保存", async () => {
  const items = new Map<string, string>();
  Object.assign(globalThis, {
    window: { setTimeout, clearTimeout, addEventListener() {} },
    document: { addEventListener() {} },
    localStorage: {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => items.set(k, v),
    },
  });
  const { store, flush, onEdit } = await import("./store");
  store.openStudent("test", "pep-7a");
  let edits = 0;
  onEdit(() => edits++);
  store.progress((p) => ({ ...p, session: {
    id: "local", started: 1, steps: [], index: 0, graded: {}, newIds: [], reviewIds: [],
  } }));
  flush();
  assert.equal(JSON.parse(items.get("student:test:word-atlas:v2:pep-7a")!).session.id, "local");
  assert.equal(edits, 0);
  store.progress((p) => ({ ...p, session: null, days: { today: { n: 1, r: 0, c: 0, t: 5 } } }));
  assert.equal(edits, 1);
  store.settings({ book: "7b" });
  assert.equal(edits, 2);
  flush();
});
