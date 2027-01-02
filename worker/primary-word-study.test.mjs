import assert from "node:assert/strict";
import test from "node:test";
import worker from "./index.js";
const origin = "https://example.org";
const oldWordStudy = { cards: { "3a:u1:name-x": { seenAt: 100, at: 200, correct: true, due: "2026-12-31", level: 1 } }, goals: {}, days: {} };
const oldData = { progress: { datasetId: "pep-7a", version: 2, cards: { junior: 1 }, primary: { marks: { foo: 1 }, wordStudy: oldWordStudy } }, settings: { book: "3a" }, qa: {} };
function setup() {
  const row = { updated: 123, data: JSON.stringify(oldData) };
  const env = { DB: { prepare(query) { return { bind(...args) { return {
    async first() { if (query.includes("FROM sessions")) return { student: "test" }; if (query.includes("SELECT updated,data")) return { ...row }; throw Error(query); },
    async run() { assert.equal(query, "UPDATE students SET data=?,updated=? WHERE id=? AND updated=?"); if (args[3] !== row.updated) return { meta: { changes: 0 } }; row.data = args[0]; row.updated = args[1]; return { meta: { changes: 1 } }; },
  }; } }; } } };
  const save = (data, opts = {}) => worker.fetch(new Request(origin + "/api/student", { method: "POST", headers: { Origin: origin, "Content-Type": "application/json", Cookie: "__Host-student=" + "a".repeat(64) }, body: JSON.stringify({ action: "save", code: "test", updated: 123, ...opts, data }) }), env);
  return { row, save };
}
const incoming = () => ({ progress: { datasetId: "pep-7a", version: 2, cards: { other: 2 }, primary: { marks: { changed: true } } }, settings: { book: "4a" }, qa: { marker: true } });
test("旧客户端不会清掉新增词汇状态，其他提交内容保持原样", async () => {
  const { row, save } = setup(); const data = incoming(); assert.equal((await save(data)).status, 200);
  assert.deepEqual(JSON.parse(row.data), { ...data, progress: { ...data.progress, primary: { ...data.progress.primary, wordStudy: oldWordStudy } } });
});
test("旧版离线进度由新版首次提交时保留词汇状态", async () => {
  const { row, save } = setup(); const data = incoming(); assert.equal((await save(data, { primaryWordStudy: true })).status, 200); assert.deepEqual(JSON.parse(row.data).progress.primary.wordStudy, oldWordStudy);
});
test("新版显式提交空词卡可以重置", async () => {
  const { row, save } = setup();
  const data = incoming();
  data.progress.primary.wordStudy = { cards: {}, days: {}, goals: {} };
  assert.equal((await save(data, { primaryWordStudy: true })).status, 200);
  assert.deepEqual(JSON.parse(row.data), data);
});
test("陈旧版本的旧客户端不覆盖任何数据", async () => {
  const { row, save } = setup(); assert.equal((await save(incoming(), { updated: 100 })).status, 409); assert.deepEqual(JSON.parse(row.data), oldData);
});
test("旧客户端保存词汇时保留已有的小学练习记录", async () => {
  const { row, save } = setup();
  const stored = JSON.parse(row.data);
  const practice = { "3a": { at: 30, results: { 8: -20 } } };
  stored.progress.primary.practice = practice;
  row.data = JSON.stringify(stored);
  const data = incoming();
  data.progress.primary.wordStudy = oldWordStudy;
  assert.equal((await save(data, { primaryWordStudy: true })).status, 200);
  assert.deepEqual(JSON.parse(row.data).progress.primary.practice, practice);
});
