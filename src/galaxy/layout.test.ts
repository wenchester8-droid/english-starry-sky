import test from "node:test";
import assert from "node:assert/strict";
import { layoutGalaxy, pickFlyTarget } from "./layout";
import type { Atlas, WordRef } from "../atlas/types";

function makeAtlas(words: WordRef[], topics: [string, string][], cefr: string[]): Atlas {
  return {
    id: "test-book",
    name: "测试册",
    kind: "open",
    book: "3a",
    count: words.length,
    examples: 0,
    illustrated: 0,
    topics,
    cefr,
    words,
    byId: new Map(words.map((w) => [w.id, w])),
    entry: async () => { throw new Error("unused"); },
    peek: () => undefined,
    img: () => null,
    audio: () => null,
  };
}

test("星图标签中心对准真实星簇质心且避开空中心", () => {
  const words: WordRef[] = [
    ...Array.from({ length: 8 }, (_, i) => ({ id: `u1-${i}`, word: `w${i}`, zh: "词", ipa: "", cefr: 0, topic: 0, media: 0, order: i })),
    ...Array.from({ length: 8 }, (_, i) => ({ id: `u2-${i}`, word: `v${i}`, zh: "词", ipa: "", cefr: 5, topic: 1, media: 0, order: 8 + i })),
  ];
  const layout = layoutGalaxy(makeAtlas(words, [["u1", "第一单元"], ["u2", "第六单元"]], ["U1", "U2", "U3", "U4", "U5", "U6"]));
  const [x1, , z1] = layout.topicCenters[0];
  const [x2, , z2] = layout.topicCenters[1];
  const r1 = Math.hypot(x1, z1);
  const r2 = Math.hypot(x2, z2);
  assert.ok(r1 >= 0.2, `第一单元质心应远离空中心，实际 r=${r1}`);
  assert.ok(r2 > r1 + 0.3, `第六单元质心应比第一单元更靠外，实际 r1=${r1}, r2=${r2}`);
});

test("飞星优先对准本册已点亮星簇，忽略其他册卡片，未点亮时轮换真实星簇", () => {
  const words: WordRef[] = [
    ...Array.from({ length: 6 }, (_, i) => ({ id: `a-${i}`, word: `a${i}`, zh: "甲", ipa: "", cefr: 0, topic: 0, media: 0, order: i })),
    ...Array.from({ length: 6 }, (_, i) => ({ id: `b-${i}`, word: `b${i}`, zh: "乙", ipa: "", cefr: 2, topic: 1, media: 0, order: 6 + i })),
  ];
  const layout = layoutGalaxy(makeAtlas(words, [["t0", "星簇甲"], ["t1", "星簇乙"]], ["U1", "U2", "U3"]));

  // 未点亮任何本册词（含其他册词 ID）时，仍应飞向真实星簇而非空中心
  const fallback0 = pickFlyTarget(layout, ["other-book-word"], 0);
  const fallback1 = pickFlyTarget(layout, ["other-book-word"], 1);
  assert.ok(fallback0 && !fallback0.hasLit && fallback0.topicIndex === 0);
  assert.ok(fallback1 && !fallback1.hasLit && fallback1.topicIndex === 1);
  assert.ok(Math.hypot(fallback0.tx, fallback0.tz) >= 0.2);
  assert.ok(fallback0.dist >= 1.05);

  // 有本册已点亮词时，先飞向点亮最多的星簇，再点击轮换到下一个已点亮星簇
  const lit = ["other-book-word", "b-0", "b-1", "b-2", "a-0"];
  const first = pickFlyTarget(layout, lit, 0);
  const second = pickFlyTarget(layout, lit, 1);
  assert.ok(first && first.hasLit && first.topicIndex === 1 && first.litCount === 3);
  assert.ok(second && second.hasLit && second.topicIndex === 0 && second.litCount === 1);
  assert.ok(first.dist >= 1.05 && second.dist >= 1.05);
});
