import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const data = (name: string) => JSON.parse(readFileSync(`public/data/${name}.json`, "utf8"));

test("试卷提示分清单元、罐子和两种 lie", () => {
  const hits = (book: string, word: string) => {
    const { h } = data(book + "-exams").words[word];
    assert.ok(h.length);
    return h.map((x: { t: string }) => x.t).join(" ");
  };
  assert.doesNotMatch(hits("7a", "unit"), /【United】/i);
  assert.match(hits("8b", "can"), /empty 【cans】/i);
  assert.doesNotMatch(hits("7b", "lie"), /【lie】 in|answers 【lie】/i);
  assert.match(hits("8b", "lie"), /【lie】 down/i);
  assert.doesNotMatch(JSON.stringify(data("9-exams").words.live ?? {}), /【lived】/i);
});

test("点读去除误识别的书眉、说话人标签和重复译文", () => {
  for (const book of ["7a", "7b", "8a", "8b", "9"]) {
    const { units } = data(book + "-lessons");
    for (const unit of units) {
      for (const lesson of unit.lessons) {
        let end = 0;
        for (const line of lesson.lines) {
          assert.ok(line.t && line.zh && line.s >= end && line.e > line.s, book + " " + lesson.id);
          end = line.e;
        }
      }
    }
    const text = JSON.stringify(units);
    assert.doesNotMatch(text, /Listening Scripts|Helen: Adam:|Marie: Ji-Hoon:|9:18 1 May Helen/);
    if (book === "7a") {
      assert.match(text, /Do you love nature\?/);
      assert.match(text, /By Judy Clark on 9 June/);
    }
  }
});

test("真题按教材义项区分失踪、吠叫和授予", () => {
  const words = data("8b-exams").words;
  assert.doesNotMatch(JSON.stringify(words.bark ?? {}), /What are you 【barking】 at/i);
  assert.doesNotMatch(JSON.stringify(words.present), /【presented】 with a new shovel/);
  assert.match(JSON.stringify(words.present), /【presenting】 the full experience/);
  assert.doesNotMatch(JSON.stringify(data("8a-exams").words.miss), /(?:still|pieces) 【missing】/);
});

test("点读按说话人切分并跳过对话编号", () => {
  const lines = (book: string, id: string) => {
    for (const unit of data(book + "-lessons").units) {
      for (const lesson of unit.lessons) if (lesson.id === id) return lesson.lines;
    }
    assert.fail(id);
  };
  const birthday = lines("7a", "unit-7-a-1b");
  assert.equal(birthday[11].t, "At 6 o'clock this evening.");
  assert.equal(birthday[12].t, "I'd love to come!");
  assert.ok(lines("7a", "unit-7-a-1c")[0].s > 9.3);
  assert.ok(lines("8b", "unit-6-a-1c")[28].s > 86.6);
});
