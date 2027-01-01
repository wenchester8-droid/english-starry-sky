import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { searchBook } from "./study/primaryAtlas";
import { emptyPrimaryProgress, sanitizePrimaryProgress, type PrimaryBook } from "./types";
import { mergePrimary, study } from "./progress";
import { sanitizeProgress, emptyProgress } from "../store/store";
import { answerWord, dayWords, emptyWordStudy, EMPTY_WORD_STUDY, mastered, mergeWordStudy, sanitizeWordStudy, setWordGoal } from "./study/wordStudy";
import { answerOptions, filterWords, primaryVocabulary, primaryWordPlan, readingTasks, wordId } from "./study/vocabulary";
const day = "2026-12-30";
const name = wordId("3a", "u1", "name");
const nice = wordId("3a", "u1", "nice");
const other = wordId("3b", "u1", "name");
const expected = { "3a": 108, "3b": 115, "4a": 110, "4b": 139, "5a": 120, "6a": 144, "5b": 142, "6b": 102 };
const fixture = (id = "3a") => JSON.parse(readFileSync(resolve(`local/primary/${id}/full/book.json`), "utf8")) as PrimaryBook;

test("旧档保留书签、点读、星星与初中数据，不虚构小学词汇学习状态", () => {
  const old = emptyProgress("pep-7a");
  old.primary = study(emptyPrimaryProgress(), "3a", "u1", "st-3a-u1", day, "aaaaaaaa", { page: "u1-p04", clip: "u1-p04-l1", tap: true, task: "read" }, 100);
  old.bookmarks = ["junior-word"]; const restored = sanitizeProgress(old, "pep-7a");
  assert.deepEqual(restored.primary, sanitizePrimaryProgress(old.primary));
  assert.equal(restored.primary?.wordStudy, undefined);
  assert.deepEqual(restored.bookmarks, ["junior-word"]);
  const next = { ...restored, primary: { ...restored.primary!, wordStudy: answerWord(EMPTY_WORD_STUDY, name, true, day, 200) } };
  const merged = sanitizeProgress(JSON.parse(JSON.stringify(next)), "pep-7a");
  assert.deepEqual(merged.primary?.marks, restored.primary?.marks); assert.equal(merged.primary?.totalStars, 1);
  assert.deepEqual(merged.cards, restored.cards); assert.deepEqual(merged.bookmarks, restored.bookmarks);
  assert.equal(merged.primary?.wordStudy?.cards[name].level, 1);
});
test("同一词真正答题才计数，同一天反复作答不多记、也不快速刷出掌握", () => {
  const a = answerWord(emptyWordStudy(), name, true, day, 100);
  const b = answerWord(a, name, true, day, 200);
  const c = answerWord(b, name, false, day, 300);
  const d = answerWord(c, name, true, day, 400);
  assert.equal(b.cards[name].level, 1); assert.equal(c.cards[name].level, 0); assert.equal(d.cards[name].level, 1);
  assert.deepEqual(dayWords(d, day, "3a"), { answered: [name], fresh: [name] });
  assert.equal(d.cards[name].due, "2026-12-31"); assert.equal(mastered(d.cards[name]), false);
  const e = answerWord(d, name, true, "2026-12-31", 500);
  assert.equal(e.cards[name].due, "2027-01-03"); assert.equal(e.cards[name].level, 2);
  const f = answerWord(e, name, true, "2027-01-03", 600); assert.equal(mastered(f.cards[name]), true);
  assert.equal(f.cards[name].due, "2027-01-10");
});
test("同名词跨册/同拼写不同单元不串数据，跨设备日期记录并集、重传不翻倍", () => {
  const fruit = wordId("3a", "u4", "orange"), colour = wordId("3a", "u5", "orange");
  assert.notEqual(fruit, colour); assert.notEqual(name, other);
  const a = setWordGoal(answerWord(answerWord(emptyWordStudy(), name, true, day, 100), fruit, true, day, 110), "3a", "u4", 6, 120);
  const b = setWordGoal(answerWord(answerWord(answerWord(emptyWordStudy(), name, false, day, 200), other, true, day, 210), colour, true, day, 220), "3a", "u5", 10, 230);
  const result = mergeWordStudy(a, b);
  assert.deepEqual(mergeWordStudy(result, b), result); assert.deepEqual(mergeWordStudy(result, a), result);
  assert.equal(result.cards[name].correct, false); assert.equal(result.cards[name].seenAt, 100);
  assert.equal(dayWords(result, day, "3a").answered.length, 3); assert.equal(dayWords(result, day, "3b").answered.length, 1);
  assert.equal(result.goals["3a"].unit, "u5");
  const p1 = { ...emptyPrimaryProgress(), wordStudy: a }, p2 = { ...emptyPrimaryProgress(), wordStudy: b };
  assert.deepEqual(mergePrimary(p1, p2).wordStudy, result); assert.equal(mergePrimary(p1, emptyPrimaryProgress()).wordStudy?.cards[name].level, 1);
});
test("坏存档过滤非法键、日期、超范围值和额外隐私字段，旧空状态不变", () => {
  const good = answerWord(emptyWordStudy(), nice, true, day, 100);
  const value = sanitizeWordStudy({ ...good, cards: { ...good.cards, "../bad": { ...good.cards[nice] }, [name]: { ...good.cards[nice], level: 99 } }, days: { ...good.days, "2026-02-30": { answered: [nice], fresh: [nice] }, "2026-12-31": { answered: ["../bad", good.days[day].answered[0]], fresh: [other] } }, goals: { "3a": { unit: "u1", dailyNew: 500, at: 100 }, "7a": { unit: "u1", dailyNew: 6, at: 100 } }, recording: "blob:private" });
  assert.deepEqual(Object.keys(value.cards), [nice]); assert.equal(value.days["2026-02-30"], undefined); assert.deepEqual(value.days["2026-12-31"].fresh, []);
  assert.deepEqual(value.goals, {}); assert.equal(JSON.stringify(value).includes("blob:"), false);
});

test("八册真实词表映射与音频文件全部对应；按单元、来源、词义、书号隔离", { skip: !existsSync(resolve("local/primary/3a/full/book.json")) }, () => {
  let count = 0; const globalIds = new Set<string>();
  for (const [id, n] of Object.entries(expected)) {
    const b = fixture(id), words = primaryVocabulary(b);
    assert.equal(words.length, n, id);
    for (const w of words) {
      assert.ok(!globalIds.has(w.id), w.id); globalIds.add(w.id);
      assert.equal(w.bookId, id); assert.ok(w.clip.zh && w.clip.text); assert.equal(w.clip.kind, "item");
      assert.ok(existsSync(resolve(`local/primary/${id}/full`, w.clip.audio)), w.clip.audio);
      assert.ok(w.clip.start === undefined || Number.isFinite(w.clip.end) && w.clip.end! > w.clip.start);
      if (w.unit !== "numbers") assert.equal(b.units.some(u => u.id === w.unit && u.number > 0), true);
      if (w.source.title === "Vocabulary") assert.equal(id + ":" + w.clip.text, "5a:everything");
    }
    count += words.length;
  }
  assert.equal(count, 980);
  const four = primaryVocabulary(fixture("4b")); assert.equal(four.filter(w => w.unit === "numbers").length, 28); assert.equal(four.some(w => w.clip.text === "Numbers"), false);
  const five = primaryVocabulary(fixture("5a")); assert.equal(five.find(w => w.clip.text === "everything")?.unit, "u6"); assert.equal(five.find(w => w.clip.text === "everything")?.clip.supplement, true);
  const changed = fixture("3a"); const clip = changed.pages.flatMap(p => p.clips).find(c => c.id === "ref-p83-c1")!; clip.text = "mismatch"; assert.equal(primaryVocabulary(changed).length, 107);
  assert.equal(primaryVocabulary({ ...fixture("3a"), id: "5b" }).length, 0);
});

test("真实计划先复习本册到期词，按选中单元和每日目标补新，练完后不再计待办", { skip: !existsSync(resolve("local/primary/3a/full/book.json")) }, () => {
  const b = fixture(), words = primaryVocabulary(b);
  const first = primaryWordPlan(b, words, EMPTY_WORD_STUDY, day, "u1"); assert.equal(first.due.length, 0); assert.equal(first.fresh.length, 6); assert.ok(first.fresh.every(w => w.unit === "u1"));
  let p = answerWord(emptyWordStudy(), name, true, "2026-12-29", 100);
  p = setWordGoal(p, "3a", "u2", 3, 110);
  const target = primaryWordPlan(b, words, p, day, "u1"); assert.equal(target.unit, "u2"); assert.deepEqual(target.due.map(w => w.id), [name]); assert.equal(target.fresh.length, 3);
  for (const w of [...target.due, ...target.fresh]) p = answerWord(p, w.id, true, day, 200);
  const finished = primaryWordPlan(b, words, p, day, "u1"); assert.equal(finished.due.length, 0); assert.equal(finished.fresh.length, 0); assert.equal(finished.answered.length, 4); assert.equal(finished.learnedToday.length, 3);
  assert.ok(filterWords(words, p, "名字", "u1", "learning", day).some(w => w.id === name));
  assert.equal(filterWords(words, p, "name", "u2", "all", day).some(w => w.id === name), false);
  assert.equal(new Set(answerOptions(words[0], words)).size, 3); assert.ok(answerOptions(words[0], words).includes(words[0].clip.zh));
  assert.equal(readingTasks(b, emptyPrimaryProgress(), day, "u1-p04").filter(t => t.page).length, 5);
});

test("八册词卡只用独立插画，缺失时不回退到教材截图", { skip: !existsSync(resolve("local/primary/3a/full/book.json")) }, () => {
  let total = 0;
  for (const id of Object.keys(expected)) {
    const { atlas } = searchBook(fixture(id));
    for (const w of atlas.words) {
      const image = atlas.img(w);
      assert.ok(image?.startsWith("/art-review/"), w.id);
      assert.ok(image && existsSync(resolve("public", image.slice(1).split("?")[0])), w.id);
      total++;
    }
  }
  assert.equal(total, 980);
});

test("八册切换时，每个单元的今日任务只取本单元新词和本册复习词", {skip: !existsSync(resolve("local/primary/3a/full/book.json"))}, () => {
  let study = emptyWordStudy();
  const books = Object.keys(expected).map(id => fixture(id));
  for (const book of books) {
    study = answerWord(study, primaryVocabulary(book)[0].id, true, "2026-12-29", 100);
  }
  for (const book of books) {
    const words = primaryVocabulary(book);
    for (const unit of new Set(words.map(w => w.unit))) {
      const plan = primaryWordPlan(book, words, setWordGoal(study, book.id, unit, 3, 200), day);
      assert.deepEqual(plan.due.map(w => w.id), [words[0].id]);
      assert.deepEqual(plan.fresh, words.filter(w => w.unit === unit && w !== words[0]).slice(0, 3));
    }
  }
});

test("八册词卡都有中英例句、可定位的录音和正确来源", { skip: !existsSync("local/primary/3a/full/book.json") }, () => {
  for (const [book, count] of Object.entries(expected)) {
    const data = searchBook(fixture(book));
    assert.equal(data.examples.size, count);
    for (const ref of data.atlas.words) {
      const clip = data.examples.get(ref.id)!;
      const example = data.atlas.peek(ref.id)!.ex[0];
      assert.ok(clip.text && clip.zh && data.atlas.audio(ref, "ex"), ref.id);
      assert.doesNotMatch(clip.text, /\.\.\.|…|___/);
      const extra = clip.audio.startsWith("/audio/primary-examples/");
      assert.equal(example.src, extra ? "拓展" : "课本");
      assert.ok(existsSync(extra ? "public" + clip.audio : `local/primary/${book}/full/${clip.audio}`), clip.audio);
      if (book === "3a" && ref.word === "banana") assert.equal(example.en, "I like bananas.");
      if (book === "6a" && ref.word === "see") assert.match(example.en, /to see /);
      if (book === "4b" && ref.word === "two") assert.equal(example.zh, "我有两支铅笔。");
      if (book === "6a" && ref.word === "call") assert.match(example.en, /Call your friend/);
      if (book === "6a" && ref.word === "type") assert.match(example.zh, /三种绿色能源/);
    }
  }
});
