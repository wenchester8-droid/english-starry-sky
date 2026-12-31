import test from 'node:test';
import assert from 'node:assert/strict';
import { holdUpdate, duringActivity, updateHeld, onUpdateSafePoint, protectedRoute, updateQueue } from './updateGuard';
const current = "20261230000001", next = "20261230000002", newer = "20261230000003";
test("update guard protects junior learning and practice, not similarly named routes or idle pages", () => {
  for (const h of ["#/learn","#/learn?w=1","#/practice","#/practice/","#practice","#//learn"]) assert.ok(protectedRoute(h));
  for (const h of ["#/learner","#/","#/me","#/parent","#/practiceish"]) assert.ok(!protectedRoute(h));
});
test("concurrent, interrupted and failed activities release exactly once", async () => {
  let safe = 0; const off = onUpdateSafePoint(() => safe++); const release = holdUpdate();
  try {
    await assert.rejects(duringActivity(async () => { assert.ok(updateHeld()); throw Error("audio"); }));
    assert.ok(updateHeld()); assert.equal(safe, 0); release(); release();
    assert.equal(updateHeld(), false); assert.equal(safe, 1);
  } finally { release(); off(); }
});
test("pending updates survive a foreground race and apply latest only at a later safe point", async () => {
  let safe = false, resumes = () => {}, wait = true; const applied: string[] = [];
  const q = updateQueue({current, safe: () => safe, seen: () => false, confirm: async () => newer, prepare: () => wait ? new Promise(r => { resumes = r; }) : Promise.resolve(), apply: v => applied.push(v)});
  await q.offer(next); assert.deepEqual(applied, []); safe = true;
  const applying = q.tryApply(); safe = false; await q.offer(newer); resumes(); await applying;
  assert.deepEqual(applied, []); safe = true; wait = false; await q.tryApply(); await q.tryApply();
  assert.deepEqual(applied, [newer]);
});
test("malformed, identical, previously applied builds and rolled back offers do not reload", async () => {
  let safe = false; const applied: string[] = [];
  const q = updateQueue({current, safe: () => safe, seen: v => v === newer, confirm: async () => next, prepare: async () => {}, apply: v => applied.push(v)});
  for (const v of [null, {}, 'invalid', current, newer]) await q.offer(v);
  await q.offer(next); await q.offer(current); safe = true; await q.tryApply(); assert.deepEqual(applied, []);
});

test("offline or unreachable after an activity: keep pending and never mark/reload until server confirms", async () => {
  let activity = true, online = true, server: unknown, confirms = 0; const seen = new Set<string>();
  const q = updateQueue({ current, seen: v => seen.has(v), safe: () => !activity && online,
    prepare: async () => {}, confirm: async () => { confirms++; return server; }, apply: v => seen.add(v) });
  await q.offer(next); activity = false; online = false; await q.tryApply();
  assert.equal(confirms, 0); assert.equal(seen.size, 0);
  online = true; server = undefined; await q.tryApply(); assert.equal(seen.size, 0);
  server = "<html>captive portal"; await q.tryApply(); assert.equal(seen.size, 0);
  server = next; await q.offer(next); await q.tryApply(); assert.deepEqual([...seen], [next]);
});
test("if the server rolled back while offline, obsolete builds are not applied", async () => {
  let safe = false; const applied: string[] = [];
  const q = updateQueue({ current, seen: () => false, safe: () => safe,
    prepare: async () => {}, confirm: async () => current, apply: v => applied.push(v) });
  await q.offer(next); safe = true; await q.tryApply(); await q.tryApply(); assert.deepEqual(applied, []);
});
test("if a new activity starts during final network confirmation, no update happens until the next safe point", async () => {
  let safe = true, block = true; let respond!: (v: string) => void, entered!: () => void;
  const inside = new Promise<void>(r => { entered = r; }); const applied: string[] = [];
  const q = updateQueue({ current, seen: () => false, safe: () => safe, prepare: async () => {},
    confirm: () => { entered(); return block ? new Promise<string>(r => { respond = r; }) : Promise.resolve(next); }, apply: v => applied.push(v) });
  const applying = q.offer(next); await inside; safe = false; respond(next); await applying;
  assert.deepEqual(applied, []); safe = true; block = false; await q.tryApply(); assert.deepEqual(applied, [next]);
});
