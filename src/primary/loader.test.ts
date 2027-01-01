import assert from "node:assert/strict";
import test from "node:test";
import { loadPageVideos, loadPrimaryBook } from "./loader";

test("教材并发只读一次，失败可重试，不等待视频目录，六下不取目录", async t => {
  const origin = "https://example.org";
  Object.defineProperty(globalThis, "location", { value: new URL(origin), configurable: true });
  t.after(() => { Reflect.deleteProperty(globalThis, "location"); });
  const requests: string[] = [];
  let release!: (response: Response) => void;
  const slow = new Promise<Response>(resolve => { release = resolve; });
  t.mock.method(globalThis, "fetch", async (url: string) => {
    requests.push(url);
    if (url.includes("book-videos")) return slow;
    if (requests.length === 1) return new Response(null, { status: 401 });
    return Response.json({ id: "3a", cover: "cover.webp", pages: [{ image: "pages/p04.webp", clips: [] }] });
  });
  await assert.rejects(loadPrimaryBook("3a"), /登录状态/);
  const [one, two] = await Promise.all([loadPrimaryBook("3a"), loadPrimaryBook("3a")]);
  assert.equal(one, two);
  assert.deepEqual(requests, Array(2).fill("/api/primary/3a/book.json"));
  const videos = loadPageVideos("3a");
  assert.equal(await loadPageVideos("6b"), null);
  assert.equal(requests.length, 3);
  assert.equal(one.pages[0].image, origin + "/api/primary/3a/pages/p04.webp");
  release(Response.json({ 4: [{ src: "/api/book-videos/3a/u1-01.mp4" }] }));
  assert.equal((await videos)?.[4][0].src, origin + "/api/book-videos/3a/u1-01.mp4");
  assert.equal(one.pages[0].videos, undefined);
});
