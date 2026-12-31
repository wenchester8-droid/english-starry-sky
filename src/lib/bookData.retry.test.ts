import assert from "node:assert/strict";
import { test } from "node:test";
import { loadBookData, peekBookData } from "./bookData";

test("HTTP 错误不缓存 null；重试合并请求并缓存成功数据", async () => {
  const oldFetch = globalThis.fetch;
  let n = 0;
  globalThis.fetch = async () => ++n === 1 ? new Response(null, { status: 503 }) : Response.json({ ok: 1 });
  try {
    assert.equal(await loadBookData("test-retry", "8b"), null);
    assert.equal(peekBookData("test-retry", "8b"), null);
    assert.deepEqual(await Promise.all([loadBookData("test-retry", "8b"), loadBookData("test-retry", "8b")]), [{ ok: 1 }, { ok: 1 }]);
    assert.deepEqual(await loadBookData("test-retry", "8b"), { ok: 1 }); assert.equal(n, 2);
  } finally { globalThis.fetch = oldFetch; }
});
