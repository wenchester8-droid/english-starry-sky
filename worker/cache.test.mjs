import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

test("更新时跳过误缓存的首页，重试后只缓存正确的样式", async () => {
  const handlers = {};
  const url = "https://example.org/assets/PrimaryApp-test.css";
  const html = new Response("<html>", { headers: { "Content-Type": "text/html" } });
  const css = new Response(".pb-book{}", { headers: { "Content-Type": "text/css" } });
  Object.defineProperty(css, "type", { value: "basic" });
  let cached = html;
  let calls = 0;
  runInNewContext(readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"), {
    self: { addEventListener: (name, handler) => { handlers[name] = handler; } },
    URL, Response, location: new URL(url),
    caches: {
      match: async () => cached,
      open: async () => ({ put: (req, res) => { cached = res; } }),
    },
    fetch: async req => {
      calls++;
      return req instanceof URL && req.searchParams.has("retry") ? css : html;
    },
  });
  const read = () => new Promise(resolve => handlers.fetch({ request: new Request(url), respondWith: resolve }));
  assert.equal(await (await read()).text(), ".pb-book{}");
  assert.equal(await (await read()).text(), ".pb-book{}");
  assert.equal(calls, 2);
});
