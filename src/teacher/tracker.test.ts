import assert from "node:assert/strict";
import { test } from "node:test";
import { status, type ArchExam } from "./tracker";

const ex = (
  id: string,
  kp: Record<string, [number, number]>,
  tags: string[] = [],
): ArchExam => ({
  id,
  name: id,
  date: "",
  class: "7.6班",
  students: { 张三: { kp, tags, total: 0 } },
});

test("一错再错、有提升、退步、反复出错、本次未考查", () => {
  const exams = [
    ex("U1", {
      三单: [1, 4],
      冠词: [1, 4],
      介词: [4, 4],
      连词: [1, 4],
      复数: [4, 4],
    }),
    ex("U2", { 三单: [4, 4], 冠词: [4, 4], 介词: [4, 4], 连词: [1, 4] }),
    ex("U3", { 三单: [1, 4], 冠词: [4, 4], 介词: [1, 4], 连词: [1, 4] }),
  ];
  const s = status(exams, "张三");
  assert.equal(s["连词"].label, "一错再错");
  assert.equal(s["三单"].label, "反复出错");
  assert.equal(s["介词"].label, "退步");
  assert.equal(s["冠词"].label, "掌握");
  assert.equal(s["复数"].label, "本次未考查");
  assert.equal(status(exams.slice(0, 2), "张三")["冠词"].label, "有提升");
});

test("作文里的语法错误和试题同名知识点合并，取较低的", () => {
  const s = status([ex("U1", { 动词三单: [3, 3] }, ["动词三单"])], "张三");
  assert.equal(s["动词三单"].label, "本次薄弱");
});
