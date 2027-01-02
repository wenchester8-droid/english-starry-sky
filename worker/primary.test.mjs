import test from "node:test";
import assert from "node:assert/strict";
import worker from "./index.js";

test("跨册搜索索引仅向已登录的学生返回，不能公开缓存", async () => {
  const url = "https://example.org/api/primary/search.json";
  const env = {
    DB: { prepare: () => ({ bind: () => ({ first: async () => ({ student: "test" }) }) }) },
    PRIMARY_SEARCH: { "3a": [["id", "name", "名字"]] },
  };
  assert.equal((await worker.fetch(new Request(url), env)).status, 401);
  const headers = { Cookie: "__Host-student=" + "a".repeat(64) };
  const response = await worker.fetch(new Request(url, { headers }), env);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual(await response.json(), env.PRIMARY_SEARCH);
});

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

for (const id of ["4b", "5a", "5b", "6a", "6b"]) {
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

test("课本视频目录和分段播放必须登录，不能读取未开放的文件", async () => {
  const env = {
    DB: { prepare: () => ({ bind: () => ({ first: async () => ({ student: "test" }) }) }) },
    PRIMARY_VIDEOS: { fetch: async (url, init) => {
      const path = new URL(url).pathname;
      if (path === "/3a/index.json") return Response.json({});
      assert.equal(path, "/3a/u1-02.mp4");
      return new Response(init.method === "HEAD" ? null : "0123456789", {
        headers: { "Content-Type": "video/mp4", "Content-Length": "10" },
      });
    } },
  };
  const get = (path, range, auth = true, method = "GET") => {
    const headers = new Headers();
    if (auth) headers.set("Cookie", "__Host-student=" + "a".repeat(64));
    if (range) headers.set("Range", range);
    return worker.fetch(new Request("https://example.org/api/book-videos/" + path, { headers, method }), env);
  };
  const video = "3a/u1-02.mp4";
  assert.equal((await get("3a/index.json", null, false)).status, 401);
  assert.equal((await get(video, "bytes=0-1", false)).status, 401);
  assert.equal((await get("3a/index.json")).headers.get("Cache-Control"), "private, no-store");
  assert.equal((await get("3a/other.mp4")).status, 404);
  assert.equal((await get(video, null, true, "HEAD")).headers.get("Content-Length"), "10");
  for (const [range, result] of [["0-1", "01"], ["3-6", "3456"], ["-2", "89"], ["7-", "789"]]) {
    const res = await get(video, "bytes=" + range);
    assert.equal(res.status, 206);
    assert.equal(res.headers.get("Content-Type"), "video/mp4");
    assert.equal(await res.text(), result);
  }
  assert.equal((await get(video, "bytes=15-")).status, 416);
});

test("小学练习题、图和音频沿用教材鉴权与分段播放", async () => {
  const base = "https://example.org/api/primary/3a/practice/";
  const env = {
    DB: { prepare: () => ({ bind: () => ({ first: async () => ({ student: "test" }) }) }) },
    PRIMARY_3A: { fetch: async () => new Response("0123456789", { headers: { "Content-Length": "10" } }) },
  };
  const headers = { Cookie: "__Host-student=" + "a".repeat(64) };
  for (const path of ["u1.json", "practice-0.webp", "practice-3a1-05-3.mp3"]) {
    assert.equal((await worker.fetch(new Request(base + path), env)).status, 401);
    assert.equal((await worker.fetch(new Request(base + path, { headers }), env)).status, 200);
  }
  const clip = await worker.fetch(new Request(base+"practice-3a1-01-0.mp3", { headers: { ...headers, Range: "bytes=2-5" } }),env);
  assert.equal(clip.status,206);
  assert.equal(await clip.text(),"2345");
  assert.equal((await worker.fetch(new Request(base+"other.json",{headers}),env)).status,404);
});
