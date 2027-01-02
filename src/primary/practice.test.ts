import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { parsePrimaryHash, buildPrimaryHash } from "./route";
import { sanitizePrimaryProgress } from "./types";
import { mergePrimary } from "./progress";
import { mergePractice, sanitizePractice, topics, topicOf } from "./practice";
import catalog from "./practiceUnits.json";

test("新练习入口兼容旧陪学书签", () => {
  assert.equal(
    parsePrimaryHash("#/parent").route,
    parsePrimaryHash("#/practice").route,
  );
  assert.equal(buildPrimaryHash("parent"), "#/practice");
});
test("每册校验进度范围，拒绝重复题号与错误答题位置", () => {
  const valid = {
    at: 5,
    count: 0,
    round: { ids: [0, 199], answers: [1], mode: "同步练", pos: 1 },
    results: { 0: 5 },
  };
  const read = (ids: number[]) =>
    sanitizePractice({ "6b": { ...valid, round: { ...valid.round, ids } } })[
      "6b"
    ];
  assert.deepEqual(read([0, 199]), valid);
  for (const bad of [[0, 0], [1, 200], [0], [-1, 2]])
    assert.equal(read(bad).round, undefined);
});
test("跨设备按题合并，旧错题不会覆盖订正，结束的练习不会复活", () => {
  const first = sanitizePrimaryProgress({
    practice: {
      "3a": {
        at: 10,
        results: { 0: 8, 1: 9 },
        round: { mode: "错题", ids: [0], pos: 0, answers: [] },
        best: 90,
      },
    },
  });
  const last = sanitizePrimaryProgress({
    practice: {
      "3a": { at: 20, results: { 0: -15, 2: 18 }, best: 80 },
      "6b": { at: 21, results: { 5: 10 } },
    },
  });
  for (const p of [mergePrimary(first, last), mergePrimary(last, first)]) {
    assert.deepEqual(p.practice?.["3a"].results, { 0: -15, 1: 9, 2: 18 });
    assert.equal(p.practice?.["3a"].round, undefined);
    assert.equal(p.practice?.["3a"].best, 90);
    assert.equal(p.practice?.["6b"].results[5], 10);
  }
});
test("八册按单元读取 2300 题，每题答案唯一，音频文件全部存在", { skip: !existsSync("local/primary") }, () => {
  let total = 0,
    tracks = 0;
  for (const [book, units] of Object.entries(catalog)) {
    const root = "local/primary/" + book + "/full/";
    for (const i of units.keys()) {
      const rows = JSON.parse(
        readFileSync(root + "practice/u" + (i + 1) + ".json", "utf8"),
      );
      assert.equal(rows.length, 50);
      const passages = new Map<string, number>();
      const counts: Record<string, number> = {};
      for (const [j, q] of rows.entries()) {
        assert.equal(
          q.id,
          book + (i + 1) + "-" + String(j + 1).padStart(2, "0"),
        );
        assert.equal(
          q.choices.filter((x: string) => x === q.answer).length,
          1,
          q.id,
        );
        assert.ok(q.explanation);
        assert.equal(q.type, topics[topicOf(j)]);
        if (q.type === "阅读") {
          const text = q.text.split("\n\n")[0];
          passages.set(text, (passages.get(text) ?? 0) + 1);
        }
        counts[q.type] = (counts[q.type] ?? 0) + 1;
        if (q.type === "听力") assert.equal(q.audio.length, 1);
        for (const f of q.audio) {
          assert.match(
            f,
            /^practice\/practice-[3-6][ab][1-6]-[0-9]{2}-[0-3]\.mp3$/,
          );
          assert.ok(existsSync(root + f), f);
          tracks++;
        }
        total++;
      }
      for (const size of passages.values()) assert.ok(size >= 2);
      if (book === "3a" && i === 0)
        for (let j = 0; j < 3; j++)
          assert.ok(existsSync(root + "practice/practice-" + j + ".webp"));
      assert.deepEqual(counts, { 听力: 12, 词句: 18, 交际: 10, 阅读: 10 });
    }
  }
  assert.equal(total, 2300);
  assert.equal(tracks, 556);
});

test("同一时间订正优先，旧版补传其他册时保留原册", () => {
  const old = sanitizePractice({
    "3a": { at: 2, results: { 0: 2 } },
    "5b": { at: 1, results: { 1: 1 } },
  });
  const newer = sanitizePractice({
    "3a": { at: 2, results: { 0: -2 } },
    "6b": { at: 3, results: { 2: 3 } },
  });
  for (const result of [mergePractice(old, newer), mergePractice(newer, old)]) {
    assert.equal(result["3a"].results[0], -2);
    assert.equal(result["5b"].results[1], 1);
    assert.equal(result["6b"].results[2], 3);
  }
});
