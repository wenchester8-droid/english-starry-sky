import assert from "node:assert/strict";
import test from "node:test";
import worker from "./index.js";

test("登录确认只接受与当前账号匹配的有效会话，不返回学习记录", async () => {
  const origin = "https://gjenglish.com";
  const env = { DB: { prepare: () => ({ bind: () => ({ first: async () => ({ student: "a" }) }) }) } };
  const check = (code, cookie) => worker.fetch(new Request(origin + "/api/student", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ action: "check", code }),
  }), env);
  const cookie = "__Host-student=" + "a".repeat(64);
  assert.equal((await check("a", "")).status, 401);
  assert.equal((await check("b", cookie)).status, 401);
  assert.deepEqual(await (await check("a", cookie)).json(), { ok: true });
});

test("明文 HTTP 访问自动跳到 HTTPS，避免微信丢弃安全登录状态", async () => {
  const res = await worker.fetch(new Request("http://gjenglish.com/?v=123"), {});
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("Location"), "https://gjenglish.com/?v=123");

  const api = await worker.fetch(new Request("http://gjenglish.com/api/student", {
    method: "POST",
    headers: { Origin: "http://gjenglish.com", "Content-Type": "application/json" },
    body: JSON.stringify({ action: "sync" }),
  }), {});
  assert.equal(api.status, 426);

  const httpsHome = await worker.fetch(new Request("https://gjenglish.com/"), {
    ASSETS: { fetch: async () => new Response("<html></html>", { headers: { "Content-Type": "text/html" } }) },
  });
  assert.equal(httpsHome.status, 200);
  assert.equal(httpsHome.headers.get("Strict-Transport-Security"), "max-age=31536000");

  const localHome = await worker.fetch(new Request("http://localhost:8787/"), {
    ASSETS: { fetch: async () => new Response("<html></html>", { headers: { "Content-Type": "text/html" } }) },
  });
  assert.equal(localHome.status, 200);
  assert.equal(localHome.headers.get("Strict-Transport-Security"), null);
});
