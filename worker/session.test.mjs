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
