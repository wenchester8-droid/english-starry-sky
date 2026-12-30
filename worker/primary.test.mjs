import test from "node:test";
import assert from "node:assert/strict";
import worker from "./index.js";

function getAudio(range, authenticated = true) {
  const headers = { Range: range };
  if (authenticated) headers.Cookie = "__Host-student=" + "a".repeat(64);
  const request = new Request("https://example.org/api/primary/3a/audio/test.mp3", { headers });
  return worker.fetch(request, {
    DB: { prepare: () => ({ bind: () => ({ first: async () => ({ student: "test" }) }) }) },
    PRIMARY_3A: { fetch: async () => new Response("0123456789", { headers: {
      "Content-Type": "audio/mpeg", "Content-Length": "10",
    } }) },
  });
}

test("点读音频分段请求也需要登录", async () => {
  assert.equal((await getAudio("bytes=0-1", false)).status, 401);
});

test("静态资源返回整段时支持浏览器探测、跳转和尾部读取", async () => {
  for (const [range, bounds, body] of [
    ["0-1", "0-1", "01"], ["3-5", "3-5", "345"], ["7-", "7-9", "789"],
    ["-2", "8-9", "89"], ["8-100", "8-9", "89"],
  ]) {
    const res = await getAudio("bytes=" + range);
    assert.equal(res.status, 206);
    assert.equal(res.headers.get("Content-Range"), "bytes " + bounds + "/10");
    assert.equal(res.headers.get("Content-Length"), String(body.length));
    assert.equal(res.headers.get("Accept-Ranges"), "bytes");
    assert.equal(res.headers.get("Content-Type"), "audio/mpeg");
    assert.equal(await res.text(), body);
  }
});

test("超出音频范围时告知文件大小", async () => {
  for (const range of ["bytes=10-", "bytes=3-1", "bytes=-0"]) {
    const res = await getAudio(range);
    assert.equal(res.status, 416);
    assert.equal(res.headers.get("Content-Range"), "bytes */10");
  }
});

test("四上单独读取私有教材，未登录不能读取", async () => {
  const url = "https://example.org/api/primary/4a/book.json";
  const env = {
    DB: { prepare: () => ({ bind: () => ({ first: async () => ({ student: "test" }) }) }) },
    PRIMARY_4A: { fetch: async () => Response.json({ id: "4a" }) },
  };
  assert.equal((await worker.fetch(new Request(url), env)).status, 401);
  const headers = { Cookie: "__Host-student=" + "a".repeat(64) };
  assert.deepEqual(await (await worker.fetch(new Request(url, { headers }), env)).json(), { id: "4a" });
});

test("三下单独读取私有教材，未登录不能读取", async () => {
  const url = "https://example.org/api/primary/3b/book.json";
  const env = {
    DB: { prepare: () => ({ bind: () => ({ first: async () => ({ student: "test" }) }) }) },
    PRIMARY_3B: { fetch: async () => Response.json({ id: "3b" }) },
  };
  assert.equal((await worker.fetch(new Request(url), env)).status, 401);
  const headers = { Cookie: "__Host-student=" + "a".repeat(64) };
  assert.deepEqual(await (await worker.fetch(new Request(url, { headers }), env)).json(), { id: "3b" });
});

for (const id of ["5a", "6a"]) {
  test(`${id} 登录后只读取对应的私有教材`, async () => {
    const url = `https://example.org/api/primary/${id}/book.json`;
    const env = {
      DB: { prepare: () => ({ bind: () => ({ first: async () => ({ student: "test" }) }) }) },
      [`PRIMARY_${id.toUpperCase()}`]: { fetch: async () => Response.json({ id }) },
    };
    assert.equal((await worker.fetch(new Request(url), env)).status, 401);
    const headers = { Cookie: "__Host-student=" + "a".repeat(64) };
    assert.deepEqual(await (await worker.fetch(new Request(url, { headers }), env)).json(), { id });
  });
}
