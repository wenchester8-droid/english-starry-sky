import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { onEdit, sanitizeProgress, sanitizeSettings, store } from "../store/store";
import { hydratePrimaryBook } from "./loader";
import {
  EMPTY_PRIMARY,
  completePrimaryTask,
  emptyPrimaryProgress,
  isPrimaryBookId,
  maskSentence,
  pageFindItems,
  pagePlayAllClips,
  pagePracticeLines,
  pageRoles,
  primaryStreak,
  readingSequence,
  recordPrimaryError,
  recordPrimaryTap,
  sanitizePrimaryProgress,
  type PrimaryBook,
} from "./types";

test("小学册号识别不影响初中册号，且 lastJuniorBook 校验有效", () => {
  for (const id of ["3a", "3b", "4a", "4b", "5a", "5b", "6a", "6b"]) {
    assert.equal(isPrimaryBookId(id), true);
  }
  for (const id of ["7a", "7b", "8a", "8b", "9", "9b", "zk"]) {
    assert.equal(isPrimaryBookId(id), false);
  }
  assert.equal(sanitizeSettings({ book: "3a", lastJuniorBook: "8a" }).lastJuniorBook, "8a");
  assert.equal(sanitizeSettings({ book: "3a", lastJuniorBook: "3a" }).lastJuniorBook, undefined);
});

test("旧版初中存档不含小学字段时兼容，且默认空进度引用稳定（防止 React #185）", () => {
  const legacy = { version: 2, datasetId: "pep-7a", cards: {}, bookmarks: [], days: {}, typing: [], session: null, mistakes: [] };
  const clean = sanitizeProgress(legacy, "pep-7a");
  assert.equal(clean.primary, undefined);

  const snap1 = clean.primary ?? EMPTY_PRIMARY;
  const snap2 = clean.primary ?? EMPTY_PRIMARY;
  assert.equal(snap1, snap2);

  const withPrimary = sanitizeProgress(
    { ...legacy, primary: { lastBook: "3a", lastPage: "u1-p05", totalStars: 4, stickers: ["st-3a-u1"], unitTasks: { "3a:u1": ["read", "find"] } } },
    "pep-7a",
  );
  assert.equal(withPrimary.primary?.lastBook, "3a");
  assert.equal(withPrimary.primary?.lastPage, "u1-p05");
  assert.equal(withPrimary.primary?.totalStars, 4);
  assert.deepEqual(withPrimary.primary?.stickers, ["st-3a-u1"]);
  assert.deepEqual(withPrimary.primary?.unitTasks?.["3a:u1"], ["read", "find"]);
});

test("高频点读写入本机时不触发云端同步，仅在合批或完成任务时同步", () => {
  const prevWin = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    setTimeout: () => 1,
    clearTimeout: () => {},
  };
  let syncCalls = 0;
  const listener = () => {
    syncCalls++;
  };
  const set = onEdit(listener);
  try {
    store.progress((p) => ({ ...p, primary: recordPrimaryTap(p.primary ?? EMPTY_PRIMARY, "2026-12-29", "u1-p04-l1", "u1-p04") }), false);
    store.progress((p) => ({ ...p, primary: recordPrimaryTap(p.primary ?? EMPTY_PRIMARY, "2026-12-29", "u1-p04-l2", "u1-p04") }), false);
    assert.equal(syncCalls, 0);

    store.notifySync();
    assert.equal(syncCalls, 1);
  } finally {
    set.delete(listener);
    if (prevWin === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = prevWin;
  }
});

test("跨天累计完成本单元 3 项不同任务即可解锁寻宝贴纸", () => {
  let p = emptyPrimaryProgress();
  p = completePrimaryTask(p, "2026-12-28", "read", "u1-p04", "3a:u1", "st-3a-u1");
  p = completePrimaryTask(p, "2026-12-28", "read", "u1-p04", "3a:u1", "st-3a-u1");
  assert.equal(p.totalStars, 1);
  assert.deepEqual(p.stickers, []);

  p = completePrimaryTask(p, "2026-12-29", "find", "u1-p05", "3a:u1", "st-3a-u1");
  assert.deepEqual(p.stickers, []);
  p = completePrimaryTask(p, "2026-12-29", "role", "u1-p04", "3a:u1", "st-3a-u1");
  assert.equal(p.totalStars, 3);
  assert.deepEqual(p.stickers, ["st-3a-u1"]);
  assert.equal(primaryStreak(p, "2026-12-29"), 2);

  p = recordPrimaryError(p, "u1-p05-w4");
  assert.equal(p.errors["u1-p05-w4"], 1);
});

test("魔法橡皮擦4关遮罩逻辑正确", () => {
  const s = "Hello! I'm Mike Black.";
  const lv1 = maskSentence(s, 1, ["Mike", "Black"]);
  assert.equal(lv1.some((t) => t.hidden), false);

  const lv2 = maskSentence(s, 2, ["Mike", "Black"]);
  assert.deepEqual(
    lv2.filter((t) => t.hidden).map((t) => t.word),
    ["Mike", "Black"],
  );

  const lv3 = maskSentence(s, 3);
  assert.ok(lv3.some((t) => t.hidden && t.hint.startsWith("H")));

  const lv4 = maskSentence(s, 4);
  assert.equal(lv4.filter((t) => t.word).every((t) => t.hidden), true);
});

test("异常小学进度输入会被安全净化", () => {
  const bad = sanitizePrimaryProgress({
    lastBook: "99z",
    lastPage: "../etc/passwd",
    totalStars: -5,
    stickers: ["ok-1", "../../bad"],
    taps: { "u1-p04-l1": 3, bad: -1 },
  });
  assert.equal(bad.lastBook, "3a");
  assert.equal(bad.lastPage, "u1-p04");
  assert.equal(bad.totalStars, 0);
  assert.deepEqual(bad.stickers, ["ok-1"]);
  assert.deepEqual(bad.taps, { "u1-p04-l1": 3 });
});

function checkUnit(root: string, start: number, length: number, id = "3a") {
  const raw = JSON.parse(readFileSync(resolve(root, "book.json"), "utf8")) as PrimaryBook;
  const book = hydratePrimaryBook(raw, `https://primary1.gjenglish.com/primary/${id}/`);

  assert.equal(book.id, id);
  assert.deepEqual(book.pages.map(p => p.pageNo), Array.from({ length }, (_, i) => start + i));
  assert.ok(existsSync(resolve(root, raw.cover)));

  const usedImages = new Set<string>([raw.cover.replace(/^pages\//, "")]);
  const usedAudios = new Set<string>();
  let findPages = 0;
  let rolePages = 0;

  for (const page of raw.pages) {
    assert.ok(existsSync(resolve(root, page.image)), `缺少页面图片 ${page.image}`);
    usedImages.add(page.image.replace(/^pages\//, ""));
    if (pageFindItems(page).length >= 2) findPages++;
    if (pageRoles(page).length >= 2) rolePages++;
    assert.ok(pagePlayAllClips(page).length >= 1, `整页连读内容不足 ${page.id}`);

    const boxed = page.clips.flatMap((c) =>
      c.box ? [c.box, ...(c.spots ?? [])].map((box) => ({ id: c.id, box })) : [],
    );
    for (let i = 0; i < boxed.length; i++) {
      for (let j = i + 1; j < boxed.length; j++) {
        const [ax, ay, aw, ah] = boxed[i].box!;
        const [bx, by, bw, bh] = boxed[j].box!;
        const ox = Math.max(0, Math.min(ax + aw, bx + bw) - Math.max(ax, bx));
        const oy = Math.max(0, Math.min(ay + ah, by + bh) - Math.max(ay, by));
        assert.equal(ox * oy, 0, `第 ${page.pageNo} 页热区重叠: ${boxed[i].id} vs ${boxed[j].id}`);
      }
    }

    for (const clip of page.clips) {
      assert.ok(existsSync(resolve(root, clip.audio)), `缺少原声文件 ${clip.audio}`);
      usedAudios.add(clip.audio.replace(/^audio\//, ""));
      for (const [x, y, w, h] of clip.box ? [clip.box, ...(clip.spots ?? [])] : []) {
        assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 100 && y + h <= 100, `热区越界 ${clip.id}`);
      }
      if (clip.start !== undefined && clip.end !== undefined) {
        assert.ok(clip.end > clip.start, `时间轴异常 ${clip.id}`);
      }
    }
  }

  for (const page of raw.pages) {
    assert.ok(pagePracticeLines(page).every((c) => c.box && c.kind === "line"));
    assert.ok(pagePlayAllClips(page).every((c) => c.box && !c.shortcut));
  }
  const clips = raw.pages.flatMap((page) => page.clips);
  assert.equal(new Set(clips.map((c) => c.id)).size, clips.length);
  // 检查无孤立多余文件
  const diskImages = readdirSync(resolve(root, "pages")).filter((f) => !f.startsWith("."));
  const diskAudios = readdirSync(resolve(root, "audio")).filter((f) => !f.startsWith("."));
  assert.deepEqual(diskImages.filter((f) => !usedImages.has(f)), [], "pages/ 目录存在未引用的多余图片");
  assert.deepEqual(diskAudios.filter((f) => !usedAudios.has(f)), [], "audio/ 目录存在未引用的多余音频");

  assert.ok(findPages >= 4, "应至少有 4 页支持听音找图");
  return { clips, rolePages };
}

test(
  "三年级上册 Unit 1 真实教材数据完整、零热区重叠、无多余孤立文件",
  { skip: !existsSync(resolve("primary1/public/primary/3a/book.json")) },
  () => {
  const { clips, rolePages } = checkUnit(resolve("primary1/public/primary/3a"), 2, 10);
  assert.ok(rolePages >= 3, "应至少有 3 页支持角色扮演");
  for (const id of ["u1-p02-t1", "u1-p04-sarah", "u1-p04-john", "u1-p05-mike", "u1-p05-sarah", "u1-p11-s1"]) {
    const line = clips.find((c) => c.id === id);
    assert.ok(line?.box && line.supplement && line.audio.endsWith("u1_supplement.mp3"), id);
  }
  assert.equal(clips.find((c) => c.id === "u1-p02-t1")?.text, "How do we make friends?");
  assert.equal(clips.find((c) => c.id === "u1-p05-w3")?.spots?.length, 2);
});

test(
  "三年级上册 Unit 2 覆盖六组对开、原声与补读、人物对话和家庭词卡",
  { skip: !existsSync(resolve("local/primary/3a/u2/book.json")) },
  () => {
  const { clips, rolePages } = checkUnit(resolve("local/primary/3a/u2"), 14, 12);
  assert.ok(rolePages >= 2);
  assert.ok(clips.every(c => c.id.startsWith("u2-") && c.box && c.text && c.zh));
  assert.ok(clips.every(c => !!c.supplement === c.audio.endsWith("u2_supplement.mp3")));
  assert.ok(clips.some(c => c.text === "uncle" && c.spots?.length && c.audio.endsWith("u2_words.mp3")));
  assert.ok(clips.some(c => c.text === "I love my big family." && c.supplement));
  const names = clips.filter(c => c.id.startsWith("u2-p17-") && c.kind === "item");
  assert.equal(new Set(names.map(c => c.findAs ?? c.text)).size, 6);
  for (const alias of names.filter(c => c.findAs)) {
    const main = names.find(c => c.text === alias.findAs);
    assert.ok(main?.spots?.length && main.start !== alias.start);
  }
});

test("连续播放能跨音频文件，主动停止后不再播放下一句", async () => {
  const { primaryAudio } = await import("./audio");
  const original = primaryAudio.playClip;
  const cancel = globalThis.cancelAnimationFrame;
  globalThis.cancelAnimationFrame = () => {};
  const clips = ["a", "b", "c"].map((audio) => ({ audio } as PrimaryBook["pages"][0]["clips"][0]));
  const heard: string[] = [];
  primaryAudio.playClip = async (clip) => {
    primaryAudio.stop();
    heard.push(clip.audio);
    return true;
  };
  try {
    assert.equal(await primaryAudio.playSequence(clips, 1, () => {}), true);
    assert.deepEqual(heard, ["a", "b", "c"]);
    heard.length = 0;
    const interrupted = primaryAudio.playSequence(clips, 1, () => {});
    setTimeout(() => primaryAudio.stop(), 30);
    assert.equal(await interrupted, false);
    assert.deepEqual(heard, ["a"]);
  } finally {
    primaryAudio.playClip = original;
    globalThis.cancelAnimationFrame = cancel;
  }
});

function verifyReadingSequence(path: string) {
  const book = JSON.parse(readFileSync(resolve(path), "utf8")) as PrimaryBook;
  for (const page of book.pages) {
    const spread = book.pages.filter(p => Math.floor(p.pageNo / 2) === Math.floor(page.pageNo / 2));
    for (const pages of [[page], spread]) {
      const normal = pages.flatMap(pagePlayAllClips);
      for (const id of [undefined, "not-in-view"]) {
        assert.deepEqual(readingSequence(pages, id).map(x => x.clip), normal);
      }
      const all = pages.flatMap(p => p.clips);
      for (const start of page.clips) {
        const seq = readingSequence(pages, start.id);
        assert.equal(seq[0].clip.id, start.id);
        const indices = seq.map(x => all.indexOf(x.clip));
        assert.ok(indices.every((n, i) => !i || n > indices[i - 1]));
      }
    }
  }
  return (pageNo: number, id: string) => {
    const page = book.pages.find(p => p.pageNo === pageNo)!;
    return readingSequence([page], page.id + "-" + id).slice(0, 2).map(x => x.clip.text);
  };
}

test(
  "第一单元任意点读区域都能作为起点，连读不倒退，未选时仍按正文播放",
  { skip: !existsSync(resolve("primary1/public/primary/3a/book.json")) },
  () => {
  const pair = verifyReadingSequence("primary1/public/primary/3a/book.json");
  assert.deepEqual(pair(5, "w3"), ["eye", "mouth"]);
  assert.deepEqual(pair(6, "word2"), ["bed", "Bob"]);
  assert.deepEqual(pair(8, "i3"), ["help", "I help."]);
});

test(
  "第二单元单页与对开均可从选中处连读，歌谣与词卡按组播放",
  { skip: !existsSync(resolve("local/primary/3a/u2/book.json")) },
  () => {
  const pair = verifyReadingSequence("local/primary/3a/u2/book.json");
  assert.deepEqual(pair(20, "03"), ["aunt", "cousin"]);
  assert.deepEqual(pair(20, "chant3"), ["I have two cousins too.", "I have a brother,"]);
  assert.deepEqual(pair(21, "w2"), ["baby sister", "brother"]);
});

test(
  "三上整册按单元合并，目录、复习和附录连续，每单元都有原声对话和找图",
  { skip: !existsSync(resolve("local/primary/3a/full/book.json")) },
  () => {
  const root = resolve("local/primary/3a/full");
  checkUnit(root, 0, 92);
  const book = JSON.parse(readFileSync(resolve(root, "book.json"), "utf8")) as PrimaryBook;
  const merged = book.units.flatMap(unit => {
    const part = JSON.parse(readFileSync(resolve(root, "units", unit.id + ".json"), "utf8")) as PrimaryBook;
    assert.deepEqual(part.units, [unit]);
    assert.ok(part.pages.every(p => p.unitId === unit.id));
    if (unit.number) {
      assert.equal(part.pages.length, 12);
      assert.equal(part.pages[0].pageNo, 12 * unit.number - 10);
      for (const index of [2, 5]) {
        const page = part.pages[index];
        assert.ok(pageRoles(page).length >= 2, page.id);
        assert.ok(page.clips.some(c => c.role && !c.supplement), page.id);
      }
      assert.ok(pageFindItems(part.pages[3]).length >= 2, unit.id);
    }
    return part.pages;
  });
  assert.deepEqual(merged, book.pages);
  assert.ok(book.pages.slice(83, 89).every(page => page.clips.every(c => !c.supplement)));
  for (const page of book.pages) {
    for (const clip of page.clips) assert.equal(readingSequence([page], clip.id)[0].clip.id, clip.id);
  }
});

test(
  "三上第 13 页两只松鼠不触发标题，小熊对白仍可点读",
  { skip: !existsSync(resolve("local/primary/3a/full/book.json")) },
  () => {
  const book = JSON.parse(readFileSync("local/primary/3a/full/book.json", "utf8")) as PrimaryBook;
  const clips = book.pages.find(p => p.id === "u1-p13")!.clips;
  assert.ok(clips.find(c => c.id === "u1-p13-c2")?.box);
  for (const id of ["u1-p13-c3", "u1-p13-c4"]) assert.ok(clips.find(c => c.id === id)?.spots?.length);
  for (const [x, y] of [[40, 60], [66, 60]]) {
    assert.ok(!clips.some(c => c.box && [c.box, ...(c.spots ?? [])].some(
      ([l, t, w, h]) => x >= l && x <= l + w && y >= t && y <= t + h,
    )));
  }
});

test(
  "第 80 页拼读歌支持分段、字母、音素、单词和例句，整页不重复",
  { skip: !existsSync(resolve("local/primary/3a/full/book.json")) },
  () => {
  const book = JSON.parse(readFileSync("local/primary/3a/full/book.json", "utf8")) as PrimaryBook;
  const page = book.pages[80];
  const groups = page.clips.filter(c => c.playLabel);
  assert.deepEqual(groups.map(c => c.playLabel), [..."ABCDEFGH"]);
  assert.equal(pagePlayAllClips(page).length, 4);
  assert.equal(pageFindItems(page).length, 16);
  assert.equal(pagePracticeLines(page).length, 8);
  for (const group of groups) {
    const i = page.clips.indexOf(group);
    const [letter, intro, sound, word, second, sentence] = page.clips.slice(i + 1, i + 7);
    assert.equal(letter.text, group.playLabel);
    assert.ok(intro.text.includes(sound.text));
    assert.equal(sound.spots?.length, 4);
    assert.deepEqual(readingSequence([page], word.id).slice(0, 3).map(x => x.clip), [word, second, sentence]);
    assert.ok(group.start! <= sound.start! && group.end! >= sentence.end!);
  }
  assert.ok(page.clips.every(c => !c.supplement));
});

test(
  "四年级下册整册页码、点读热区和音频文件完整",
  { skip: !existsSync(resolve("local/primary/4b/full/book.json")) },
  () => {
    checkUnit(resolve("local/primary/4b/full"), 0, 90, "4b");
  },
);

test("选语速在音频元数据尚未到达时仍应用于实际点读", async () => {
  const { primaryAudio } = await import("./audio");
  const oldAudio = globalThis.Audio;
  const oldRaf = globalThis.requestAnimationFrame;
  const oldCancel = globalThis.cancelAnimationFrame;
  let instance: MockStudyAudio | undefined;
  class MockStudyAudio extends EventTarget {
    preload = "";
    readyState = 0;
    duration = 1;
    currentTime = 0;
    playbackRate = 1;
    seeking = false;
    ended = false;
    playedRate?: number;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(_url: string) { super(); instance = this; }
    pause() {}
    load() {}
    async play() { this.playedRate = this.playbackRate; }
  }
  globalThis.Audio = MockStudyAudio as unknown as typeof Audio;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  try {
    const clip = { id: "rate-test", audio: "synthetic-rate-test", text: "test", zh: "测试", kind: "line" } as const;
    const playing = primaryAudio.playClip(clip, 1);
    assert.ok(instance);
    primaryAudio.setSpeed(0.75);
    instance.readyState = 1;
    instance.dispatchEvent(new Event("loadedmetadata"));
    assert.equal(instance.playedRate, 0.75);
    instance.onended?.();
    assert.equal(await playing, true);
  } finally {
    primaryAudio.stop();
    globalThis.Audio = oldAudio;
    globalThis.requestAnimationFrame = oldRaf;
    globalThis.cancelAnimationFrame = oldCancel;
  }
});

test("五下整项原声不重复加入连读，点句后从当前句继续", () => {
  const page = { clips: [
    { id: "full", audio: "a.mp3", playLabel: "播放整项教材原声" },
    ...["a", "b", "c"].map(id => ({ id, audio: "a.mp3" })),
  ] } as PrimaryBook["pages"][number];
  assert.deepEqual(pagePlayAllClips(page).map(c => c.id), ["a", "b", "c"]);
  assert.deepEqual(readingSequence([page], "b").map(x => x.clip.id), ["b", "c"]);
});
