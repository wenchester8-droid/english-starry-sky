import assert from "node:assert/strict";
import { test } from "node:test";
import { bookmarkPage, clipStats, mergePrimary, pageStatus, study, total, type StudyEvent } from "./progress";
import { emptyPrimaryProgress, sanitizePrimaryProgress, type PrimaryPage, type PrimaryProgress } from "./types";

const day = "2026-12-29";
const pc = "aaaaaaaa";
const pad = "bbbbbbbb";
const page = "u1-p04";
const clip = page + "-l1";
function update(p: PrimaryProgress, device: string, event: Partial<StudyEvent>, at = 10) {
  return study(p, "3a", "u1", "st-3a-u1", day, device, { page, ...event }, at);
}
const restore = (p: PrimaryProgress) => sanitizePrimaryProgress(JSON.parse(JSON.stringify(p)));

test("翻页只存书签，跨册和重开时保留准确的句子", () => {
  const a = update(emptyPrimaryProgress(), pc, { page: "u1-p07", clip: "u1-p07-l2", full: true });
  const b = restore(study(a, "4a", "u1", "st-4a-u1", day, pc, { page }, 12));
  assert.equal(b.marks["3a"].clip, "u1-p07-l2");
  assert.equal(b.marks["3a"].full, true);
  assert.equal(b.marks["4a"].page, page);
  assert.deepEqual(b.days, {});
  assert.equal(b.totalStars, 0);
});

test("重复点读、播放提示和中途停止不提前得星，换页重开仍累计三条不同内容", () => {
  let p = update(emptyPrimaryProgress(), pc, { clip, tap: true });
  p = update(p, pc, { clip, tap: true });
  p = update(p, pc, { clip: "cue", tap: true, cue: true });
  p = update(p, pc, { clip: "l2", tap: true });
  assert.equal(p.totalStars, 0);
  p = update(restore(p), pc, { page: "u1-p07", clip: "l3", tap: true });
  assert.equal(p.totalStars, 1);
  assert.equal(update(p, pc, { task: "read" }).totalStars, 1);
  assert.equal(p.taps["3a:" + clip], 2);
  assert.deepEqual(p.days[day].pages, ["3a:" + page, "3a:u1-p07"]);
});

test("整页听完按正文统计，不要求点人物快捷区，逐句中断可续听", () => {
  const pages = [{ id: page, clips: [{ id: clip }, { id: "l2" }, { id: "x", shortcut: true }] }] as PrimaryPage[];
  const a = update(emptyPrimaryProgress(), pc, { clip, full: true });
  assert.equal(pageStatus(a, "3a", pages), "未开始");
  const b = restore(update(a, pc, { clip: "l2", full: true, counts: ["heard:" + clip] }));
  assert.equal(b.marks["3a"].clip, "l2");
  assert.equal(pageStatus(b, "3a", pages), "学习中");
  const c = update(b, pc, { counts: ["heard:l2", "sequence:" + page], task: "read" });
  assert.equal(pageStatus(c, "3a", pages), "已听完");
  assert.equal(total(c, "3a:listens:" + day), 2);
  assert.equal(c.totalStars, 1);
});

test("旧存档叠加两台设备的同词练习，重传不重复计数，保留最新书签和两个设备的任务", () => {
  const base = sanitizePrimaryProgress({ taps: { [clip]: 4 }, errors: { [clip]: 2 }, totalStars: 7 });
  const play = { clip, tap: true, counts: ["error:" + clip] };
  const a = update(update(base, pc, play), pc, { task: "role" }, 20);
  const b = update(update(base, pad, play), pad, { page: "u1-p07", task: "shadow" }, 30);
  const merged = mergePrimary(a, b);
  assert.equal(merged.lastPage, "u1-p07");
  assert.equal(merged.totalStars, 9);
  assert.equal(merged.taps[clip], 4); // ambiguous history is preserved separately
  assert.equal(merged.taps["3a:" + clip], 2);
  assert.equal(merged.errors[clip], 2);
  assert.equal(merged.errors["3a:" + clip], 2);
  assert.deepEqual(mergePrimary(merged, b), merged);
  assert.deepEqual(mergePrimary(merged, a), merged);
});

test("两台设备合计读三句可点亮今日星星和第一单元贴纸", () => {
  let a = update(emptyPrimaryProgress(), pc, { clip, tap: true });
  a = update(a, pc, { clip: "l2", tap: true, task: "role" });
  const b = update(emptyPrimaryProgress(), pad, { clip: "l3", tap: true, task: "shadow" });
  const p = mergePrimary(a, b);
  assert.equal(p.totalStars, 3);
  assert.deepEqual(p.stickers, ["st-3a-u1"]);
  assert.equal(mergePrimary(p, b).totalStars, 3);
});

test("保存找图、跟读、扮演、背诵进度，过滤录音和无效字段", () => {
  let a = update(emptyPrimaryProgress(), pc, { step: { mode: "find", solved: [clip] } });
  a = update(a, pc, { step: { mode: "role", level: 3, clip } });
  const b = update(a, pad, { step: { mode: "shadow", clip }, counts: ["shadow:" + clip] });
  const p = update(b, pad, { step: { mode: "eraser", level: 4 } });
  const result = sanitizePrimaryProgress({ ...p, recording: "blob:private", steps: {
    ...p.steps, "3a:u1-p06:shadow": { at: 12, level: 9, clip: "../bad", rec: "blob:private" },
  } });
  assert.equal(JSON.stringify(result).includes("blob:"), false);
  assert.equal(result.steps["3a:u1-p06:shadow"].clip, undefined);
  assert.equal(result.steps["3a:u1-p04:role"].level, 3);
  assert.equal(result.steps["3a:u1-p04:eraser"].level, 4);
  assert.deepEqual(result.steps["3a:u1-p04:find"].solved, [clip]);
  assert.equal(result.steps["3a:u1-p04:shadow"].clip, clip);
  assert.equal(total(result, "3a:echoes:" + day), 1);
});

test("第二单元跨设备合计读三句，贴纸和任务只计入第二单元", () => {
  function tap(p: PrimaryProgress, device: string, n: number, task?: "role" | "shadow") {
    return study(p, "3a", "u2", "st-3a-u2", day, device, { page: "u2-p16", clip: "u2-p16-l" + n, tap: true, task });
  }
  const a = tap(tap(emptyPrimaryProgress(), pc, 1), pc, 2, "role");
  const b = tap(emptyPrimaryProgress(), pad, 3, "shadow");
  const merged = mergePrimary(a, b);
  assert.deepEqual(merged.stickers, ["st-3a-u2"]);
  assert.deepEqual(merged.unitTasks["3a:u2"], ["role", "shadow", "read"]);
  assert.equal(merged.unitTasks["3a:u1"], undefined);
});

test("同日跨单元点读分开累计，合并后只解锁达标单元，附录书签可恢复", () => {
  let p = emptyPrimaryProgress();
  for (const unit of ["u3", "u4"]) {
    const page = unit === "u3" ? "u3-p28" : "u4-p40";
    for (let i = 1; i <= 3; i++) {
      p = restore(study(p, "3a", unit, "st-3a-" + unit, day, pc, { page, clip: page + "-c" + i, tap: true }, i));
      assert.equal(!!p.unitTasks["3a:" + unit], i === 3);
    }
    assert.deepEqual(p.unitTasks["3a:" + unit], ["read"]);
  }
  assert.equal(p.totalStars, 1);
  p = study(p, "3a", "u4", "st-3a-u4", day, pc, { page: "u4-p41", task: "find" }, 4);
  let other = study(emptyPrimaryProgress(), "3a", "u4", "st-3a-u4", day, pad, { page: "u4-p43", task: "role" }, 5);
  other = study(other, "3a", "ref", "", day, pad, { page: "ref-p91", clip: "ref-p91-abc27" }, 6);
  const merged = restore(mergePrimary(p, other));
  assert.deepEqual(merged.stickers, ["st-3a-u4"]);
  assert.equal(merged.marks["3a"].clip, "ref-p91-abc27");
  assert.equal(merged.days[day].reads?.length, 6);
});

test("相同教材页和片段 ID：同册重开、跨册、错题、每日任务和两台设备均隔离", () => {
  const id = "u1-p02", ids = ["c1", "c2", "c3"].map(c => id + "-" + c);
  const pages = [{ id, clips: ids.map(id => ({ id })) }] as PrimaryPage[];
  const tap = (p: PrimaryProgress, book: string, i: number, dev: string, task?: "find" | "role") =>
    study(p, book, "u1", "st-" + book + "-u1", day, dev, {
      page: id, clip: ids[i], tap: true, counts: ["error:" + ids[i]], task,
    });
  const fresh = emptyPrimaryProgress();
  const half = tap(tap(fresh, "4a", 0, pc, "find"), "4a", 1, pc, "role");
  const otherBook = tap(fresh, "4b", 2, pad);
  const mixed = restore(mergePrimary(half, otherBook));
  assert.equal(mixed.unitTasks["4a:u1"].includes("read"), false);
  assert.deepEqual(mixed.unitTasks["4b:u1"], undefined);
  assert.deepEqual(mixed.stickers, []);
  assert.equal(mixed.days[day].bookTasks?.includes("4b:find"), false);
  assert.deepEqual(mixed.days[day].pages.sort(), ["4a:" + id, "4b:" + id]);
  const full = restore(mergePrimary(half, tap(fresh, "4a", 2, pad)));
  assert.equal(pageStatus(full, "4a", pages), "已听完");
  assert.equal(pageStatus(full, "4b", pages), "未开始");
  assert.deepEqual(clipStats(full, "4b", ids[0]), { taps: 0, errs: 0 });
  assert.deepEqual(clipStats(full, "4a", ids[0]), { taps: 1, errs: 1 });
  assert.deepEqual(full.stickers, ["st-4a-u1"]);
  assert.deepEqual(full.days[day].bookTasks?.sort(), ["4a:find", "4a:read", "4a:role"]);
  const both = restore(mergePrimary(full, otherBook));
  assert.deepEqual(clipStats(both, "4b", ids[2]), { taps: 1, errs: 1 });
  assert.deepEqual(clipStats(both, "4a", ids[2]), { taps: 1, errs: 1 });
  assert.deepEqual(mergePrimary(both, otherBook), both);
});

test("旧存档只恢复明确带册号的分设备流水，未标册的页、错题、奖励不猜归属", () => {
  const id = "u1-p02-c1";
  const old = sanitizePrimaryProgress({
    lastBook: "4b", taps: { [id]: 12 }, errors: { [id]: 9 },
    counts: { [pc]: { ["4a:tap:" + id]: 2, ["4a:error:" + id]: 1 }, [pad]: { ["4b:tap:" + id]: 1 } },
    days: { [day]: { tasks: [], stars: 0, pages: ["u1-p02"], reads: ["c1", "c2", "c3"] } },
  });
  const p = mergePrimary(old, old);
  assert.equal(p.taps[id], 12);
  assert.equal(p.errors[id], 9);
  assert.deepEqual(clipStats(p, "4a", id), { taps: 2, errs: 1 });
  assert.deepEqual(clipStats(p, "4b", id), { taps: 1, errs: 0 });
  assert.deepEqual(clipStats(p, "3a", id), { taps: 0, errs: 0 });
  assert.deepEqual(p.days[day].reads, ["c1", "c2", "c3"]);
  assert.deepEqual(p.days[day].pages, ["u1-p02"]);
  assert.equal(p.totalStars, 0); assert.deepEqual(p.unitTasks, {}); assert.deepEqual(p.stickers, []);
  assert.deepEqual(mergePrimary(p, old), p);
});

test("切册不显示旧的默认书签，保留真实点读、翻回首页及其他册的进度", () => {
  const p = emptyPrimaryProgress();
  p.marks["3a"] = p.marks["4a"] = { page, at: 1 };
  p.marks["5a"] = { page: "u1-p08", at: 1 };
  assert.equal(bookmarkPage(p, "3a"), undefined);
  assert.equal(bookmarkPage(p, "5a"), "u1-p08");
  assert.equal(bookmarkPage(restore(update(p, pc, { page })), "3a"), page);
  const read = restore(update(p, pc, { clip, tap: true }));
  assert.equal(bookmarkPage(read, "3a"), page);
  assert.equal(bookmarkPage(read, "4a"), undefined);
  read.marks["3a"] = { page, at: 1 };
  assert.equal(bookmarkPage(read, "3a"), page);
});
