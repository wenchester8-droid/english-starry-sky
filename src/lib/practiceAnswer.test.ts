import assert from "node:assert/strict";
import { test } from "node:test";
import { practiceAnswer } from "./practiceAnswer";

test("手机输入允许常见缩写、大小写、空格和中英文标点差异", () => {
  assert.equal(practiceAnswer("They’re my grandparents."), practiceAnswer("they  are my grandparents"));
  assert.equal(practiceAnswer("I can't swim!"), practiceAnswer("I cannot swim。"));
  assert.equal(practiceAnswer("—Hi! —I'm Sam."), practiceAnswer("Hi，I am Sam"));
  assert.equal(practiceAnswer("Don't run."), practiceAnswer("Do not run"));
});

test("保留否定、拼写、所有格和数字差异", () => {
  for (const [a, b] of [
    ["can't", "can"],
    ["we're", "were"],
    ["cat", "cats"],
    ["Tom's", "Toms"],
    ["1.5", "15"],
  ]) {
    assert.notEqual(practiceAnswer(a), practiceAnswer(b));
  }
});
