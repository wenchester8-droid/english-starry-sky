import assert from "node:assert/strict";
import { test } from "node:test";
import type { AnswerKey } from "./api";
import { kpOf, scoreBottom, scoreOne, scoreTop, sum } from "./score";

const key: AnswerKey = {
  full: 30,
  questions: [
    { no: "1", type: "choice", score: 1, answer: "A", kp: "听力理解" },
    {
      no: "16",
      type: "fill",
      score: 1,
      answer: "White",
      kp: "首字母大写",
      note: "人名必须首字母大写",
    },
    { no: "17", type: "fill", score: 1, answer: "14/fourteen", kp: "听写拼写" },
    { no: "61", type: "fill", score: 1, answer: "Tofu", kp: "首字母大写" },
    {
      no: "56",
      type: "fill",
      score: 1,
      answer: "same",
      kp: "the same 固定搭配",
    },
    { no: "71", type: "dialog", score: 2, answer: "Me too", kp: "交际用语" },
    {
      no: "作文",
      type: "essay",
      score: 20,
      answer: "",
      kp: "新:书面表达-语言质量",
    },
  ],
};

test("选择题不分大小写，填空按备注决定要不要首字母大写", () => {
  assert.equal(scoreOne(key.questions[0], "a"), 1);
  assert.equal(scoreOne(key.questions[1], "white"), 0);
  assert.equal(scoreOne(key.questions[1], "White"), 1);
  assert.equal(scoreOne(key.questions[2], "fourteen"), 1);
  assert.equal(scoreOne(key.questions[3], "to fu"), 1);
  assert.equal(scoreOne(key.questions[3], "tofu"), 1);
});

test("两种读法得分一样直接给分，不一样才待核对", () => {
  const r = scoreTop(key, {
    "1": "A",
    "16": "?White|white",
    "17": "14",
    "61": "?Tofu|tofu",
    "56": "?same|some",
  });
  assert.deepEqual(
    r.flags.map((f) => f.no),
    ["16", "56"],
  );
  assert.equal(r.scores["61"], 1);
  assert.equal(r.scores["1"], 1);
  assert.equal(r.scores["16"], undefined);
});

test("对话、作文分夹在 0 到满分之间，知识点汇总去掉「新:」", () => {
  const b = scoreBottom(key, { dialog: { "71": 5 }, essay: 16.4 });
  assert.deepEqual(b, { "71": 2, 作文: 16 });
  const kp = kpOf(key, { "1": 1, "16": 1, "71": 2, 作文: 16 });
  assert.deepEqual(kp["书面表达-语言质量"], [16, 20]);
  assert.deepEqual(kp["首字母大写"], [1, 2]);
  assert.equal(sum({ a: 1, b: 2 }), 3);
});

test("相邻两空读串了：判错且换个读法就对的才待核对", () => {
  const k: AnswerKey = {
    full: 4,
    questions: [
      { no: "15", type: "fill", score: 1, answer: "Linda", kp: "听写拼写" },
      { no: "16", type: "fill", score: 1, answer: "White", kp: "首字母大写" },
      { no: "64", type: "fill", score: 1, answer: "is", kp: "be动词" },
      { no: "65", type: "fill", score: 1, answer: "has", kp: "动词三单" },
    ],
  };
  const r = scoreTop(k, {
    "15": "Linda",
    "16": "Linda White",
    "64": "has",
    "65": "is",
  });
  assert.deepEqual(
    r.flags.map((f) => [f.no, f.options[1]]),
    [
      ["16", "White"],
      ["64", "is"],
      ["65", "has"],
    ],
  );
  assert.equal(r.scores["15"], 1);
  // 都读对了、或者本来就错得和邻空无关，不标
  const ok = scoreTop(k, {
    "15": "Linda",
    "16": "White",
    "64": "are",
    "65": "have",
  });
  assert.equal(ok.flags.length, 0);
});
