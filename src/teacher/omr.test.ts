import assert from "node:assert/strict";
import { test } from "node:test";
import type { AnswerKey } from "./api";
import { decide } from "./omr";
import { scoreTop } from "./score";

test("涂得清楚的直接给字母", () => {
  assert.equal(decide([0.2, 0.95, 0.25]), "B");
  assert.equal(decide([0.3, 0.28, 0.24, 0.62]), "D");
});

test("太淡、没涂、多涂都交给老师", () => {
  assert.equal(decide([0.27, 0.3, 0.39]), "?C|"); // 淡
  assert.equal(decide([0.29, 0.32, 0.25, 0.28]), "?B|"); // 没涂
  assert.equal(decide([0.24, 0.96, 0.23, 1.0]), "?D|B"); // 涂了两个
});

test("程序读的拿不准答案进复核的待核对", () => {
  const key: AnswerKey = {
    full: 2,
    questions: [
      { no: "1", type: "choice", score: 1, answer: "C", kp: "" },
      { no: "2", type: "choice", score: 1, answer: "B", kp: "" },
    ],
  };
  const r = scoreTop(key, { "1": "?C|", "2": "B" });
  assert.equal(r.scores["2"], 1);
  assert.deepEqual(
    r.flags.map((f) => f.no),
    ["1"],
  );
});
