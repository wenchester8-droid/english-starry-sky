import assert from "node:assert/strict";
import { test } from "node:test";
import { legacyRecord, recoveredKey } from "./recovery";

const items = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  value: { getItem: (key: string) => items.get(key) ?? null },
});

test("全新设备、只有初始徽章状态或存档已损坏时不提示恢复", () => {
  items.clear();
  assert.equal(legacyRecord(), null);
  items.set("word-atlas:v2:pep-7a", JSON.stringify({ version: 2, game: { badgeInit: true } }));
  assert.equal(legacyRecord(), null);
  items.set("word-atlas:v2:pep-7a", "{");
  assert.equal(legacyRecord(), null);
});

test("保留学习记录、阅读和宝箱，排除旧身份与未完成的会话，确认前不改动旧记录", () => {
  items.clear();
  const old = JSON.stringify({
    version: 2, days: { "2026-10-10": { n: 5, r: 4, c: 3, t: 30 } },
    reading: { reading1: { right: 4, total: 5, at: 7 } },
    game: { shards: 25 }, session: { id: "a", steps: [], index: 1, graded: {} },
  });
  items.set("word-atlas:v2:pep-7a", old);
  items.set("qishang:account", JSON.stringify({ token: "old-token" }));
  const record = legacyRecord()!;
  assert.equal(record.data.progress.days["2026-10-10"].c, 3);
  assert.equal(record.data.progress.reading.reading1.right, 4);
  assert.equal(record.data.progress.game.shards, 25);
  assert.equal(record.data.progress.session, null);
  assert.ok(!JSON.stringify(record).includes("old-token"));
  assert.equal(items.get("word-atlas:v2:pep-7a"), old);
});

test("单独的考点题也可恢复，成功后不再提示其他账号导入", () => {
  items.clear();
  items.set("qishang:qa", JSON.stringify({ item: { kp: "test", ok: 1, n: 2 }, bad: null }));
  assert.deepEqual(Object.keys(legacyRecord()!.data.qa), ["item"]);
  items.set(recoveredKey, "true");
  assert.equal(legacyRecord(), null);
});
