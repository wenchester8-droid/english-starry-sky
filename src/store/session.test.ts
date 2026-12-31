import assert from "node:assert/strict";
import { test } from "node:test";
import { withShelf } from "../atlas/data";
import type { Atlas, WordRef } from "../atlas/types";
import { buildSession, isSessionForBook, todayPlan } from "./session";
import { defaultSettings, emptyProgress, type Progress } from "./store";

function makeAtlas(book: string, words: [string, string, string][]): Atlas {
  const refs: WordRef[] = words.map(([id, word, zh], order) => ({
    id,
    word,
    zh,
    ipa: "",
    cefr: 0,
    topic: 0,
    media: 0,
    order,
  }));
  const byId = new Map(refs.map((w) => [w.id, w]));
  return {
    id: `pep-${book}`,
    name: book,
    kind: "open",
    book,
    count: refs.length,
    examples: 0,
    illustrated: 0,
    topics: [["basic", "基础"]],
    cefr: ["Unit 1"],
    words: refs,
    byId,
    peek: () => undefined,
    entry: async () => {
      throw new Error("unused");
    },
    img: () => null,
    audio: () => null,
  };
}

test("切到另一册后，今日复习与新词只取当前册，不混入上册到期词", () => {
  const a7a = makeAtlas("7a", [
    ["w7a-1", "hello", "你好"],
    ["w7a-2", "morning", "早上"],
    ["w7a-3", "book", "书"],
    ["w7a-4", "pen", "钢笔"],
  ]);
  const a7b = makeAtlas("7b", [
    ["w7b-1", "fox", "狐狸"],
    ["w7b-2", "penguin", "企鹅"],
    ["w7b-3", "wolf", "狼"],
    ["w7b-4", "eagle", "雕"],
  ]);
  const joined7b = withShelf(a7b, [a7a, a7b]);
  const joined7a = withShelf(a7a, [a7a, a7b]);

  const p: Progress = emptyProgress("pep-7a");
  p.cards["w7a-1"] = { due: 1, s: 1, d: 5, el: 1, sd: 1, ls: 0, reps: 1, lapses: 0, st: 2, seen: 1 };
  p.cards["w7a-2"] = { due: 1, s: 1, d: 5, el: 1, sd: 1, ls: 0, reps: 1, lapses: 0, st: 2, seen: 1 };

  const settings7b = { ...defaultSettings, book: "7b", dailyNew: 2 };
  const plan7b = todayPlan(joined7b, p, settings7b);
  assert.deepEqual(plan7b.due, []);
  assert.deepEqual(plan7b.fresh, ["w7b-1", "w7b-2"]);

  const sess7b = buildSession(joined7b, p, settings7b);
  assert.equal(sess7b.book, "7b");
  assert.deepEqual(sess7b.reviewIds, []);
  assert.deepEqual(sess7b.newIds, ["w7b-1", "w7b-2"]);
  assert.ok(sess7b.steps.every((s) => s.id.startsWith("w7b-")));

  // 切回七上时，七上到期复习词仍正常出现
  const plan7a = todayPlan(joined7a, p, { ...defaultSettings, book: "7a", dailyNew: 2 });
  assert.deepEqual(plan7a.due, ["w7a-1", "w7a-2"]);
});

test("旧册未完成的学习轮次不会在切册后继续沿用（含未标记 book 的旧存档）", () => {
  const a7a = makeAtlas("7a", [
    ["w7a-1", "hello", "你好"],
    ["w7a-2", "morning", "早上"],
    ["w7a-3", "book", "书"],
    ["w7a-4", "pen", "钢笔"],
  ]);
  const a8a = makeAtlas("8a", [
    ["w8a-1", "vacation", "假期"],
    ["w8a-2", "camp", "营地"],
    ["w8a-3", "ancient", "古老的"],
    ["w8a-4", "landscape", "风景"],
  ]);
  const joined8a = withShelf(a8a, [a7a, a8a]);
  const p = emptyProgress("pep-7a");

  const sess7a = buildSession(a7a, p, { ...defaultSettings, book: "7a", dailyNew: 2 });
  assert.equal(isSessionForBook(sess7a, a7a), true);
  assert.equal(isSessionForBook(sess7a, joined8a), false);

  // 未带 book 字段的旧版 session 也能识别不属于新册
  const legacy = { ...sess7a, book: undefined };
  assert.equal(isSessionForBook(legacy, a7a), true);
  assert.equal(isSessionForBook(legacy, joined8a), false);
});
