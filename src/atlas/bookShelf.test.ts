import assert from "node:assert/strict";
import { test } from "node:test";
import { createBookShelf } from "./bookShelf";
import { withShelf } from "./data";
import type { Atlas } from "./types";

const flush = () => new Promise<void>(r => setTimeout(r, 0));
const atlas = (book: string) => ({book, byId: new Map([[book, { id: book }]]), words: [{ id: book }],
  entry: async (id: string) => ({ id })}) as unknown as Atlas;
test("当前册优先，不等慢册；旁册失败可补载，恢复跨册查词且不改变本册学习顺序", async () => {
  let good = false, release!: () => void;
  const pending = new Promise<void>(r => { release = r; });
  const calls: string[] = [];
  const shelf = createBookShelf(["7a","7b","8a"], async id => {
    calls.push(id); if (id === "7a") await pending; if (id === "7b" && !good) throw Error("503"); return atlas(id);
  });
  await shelf.select("8a"); await flush();
  assert.equal(calls[0], "8a"); assert.equal(shelf.get().ready["8a"].book, "8a");
  assert.deepEqual(Object.keys(shelf.get().failed), ["7b"]); assert.equal(shelf.get().ready["7a"], undefined);
  good = true; const retry = shelf.retry("7b"); assert.deepEqual(shelf.get().failed, {}); await retry;
  release(); await flush();
  const current = shelf.get().ready["8a"];
  const joined = withShelf(current, Object.values(shelf.get().ready));
  assert.equal(joined.book, "8a"); assert.deepEqual(joined.words, current.words);
  assert.equal((await joined.entry("7b")).id, "7b"); assert.ok(joined.byId.has("7a"));
  assert.deepEqual(calls, ["8a","7a","7b","7b"]);
});
test("当前册失败不替换成另一册；明确重试恢复且同册并发只请求一次", async () => {
  let n = 0;
  const shelf = createBookShelf(["7a","8a"], async id => {
    if (id === "8a" && ++n === 1) throw Error("offline"); return atlas(id);
  });
  await shelf.select("8a"); await flush();
  assert.equal(shelf.get().failed["8a"], "offline"); assert.equal(shelf.get().ready["8a"], undefined);
  assert.equal(shelf.get().ready["7a"].book, "7a");
  await Promise.all([shelf.retry("8a"), shelf.retry("8a")]);
  assert.equal(shelf.get().ready["8a"].book, "8a"); assert.equal(shelf.get().failed["8a"], undefined); assert.equal(n, 2);
});
