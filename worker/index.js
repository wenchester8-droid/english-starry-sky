const encoder = new TextEncoder();
const encode = (s) => encoder.encode(s);
const hex = (buffer) =>
  Array.from(new Uint8Array(buffer), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async (token) =>
  hex(await crypto.subtle.digest("SHA-256", encode(token)));
const lifetime = 30 * 86400;

async function verifier(pass, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    encode(pass),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: encode(salt),
        iterations: 100000,
        hash: "SHA-256",
      },
      key,
      256,
    ),
  );
}

function reply(body, status = 200, token) {
  const headers = { "Cache-Control": "no-store" };
  if (token !== undefined)
    headers["Set-Cookie"] =
      `__Host-student=${token}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${token ? lifetime : 0}`;
  return Response.json(body, { status, headers });
}
const fail = (status, error) => reply({ error }, status);
const expired = () => fail(401, "请重新登录学生账号");
const snapshot = (row) => ({
  code: row.id,
  name: row.name,
  updated: row.updated,
  data: row.data && JSON.parse(row.data),
});

async function studentSession(request, db, now) {
  const token = request.headers
    .get("Cookie")
    ?.match(/(?:^|;\s*)__Host-student=([0-9a-f]{64})(?:;|$)/)?.[1];
  if (!token) return null;
  const key = await digest(token);
  const session = await db.prepare(
    "SELECT student FROM sessions WHERE digest=? AND expires>?",
  ).bind(key, now).first();
  return session ? { key, session } : null;
}

// Static Assets may return the full media file even when Safari requests a single range.
async function mediaRange(file, range) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
  if (!match || (!match[1] && !match[2])) return new Response(file.body, file);
  const bytes = file.headers.has("Content-Length") ? null : await file.arrayBuffer();
  const size = bytes ? bytes.byteLength : Number(file.headers.get("Content-Length"));
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (start > end) {
    if (!bytes) await file.body.cancel();
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  const headers = new Headers(file.headers);
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(end - start + 1));
  if (bytes) return new Response(bytes.slice(start, end + 1), { status: 206, headers });
  if (start === 0 && end === size - 1) return new Response(file.body, { status: 206, headers });
  // Only keep the current chunk in memory, even for a seek near the end.
  const reader = file.body.getReader();
  let offset = 0;
  const body = new ReadableStream({
    async pull(controller) {
      while (offset <= end) {
        const { done, value } = await reader.read();
        if (done) return controller.close();
        const prior = offset;
        offset += value.byteLength;
        if (offset <= start) continue;
        controller.enqueue(value.subarray(Math.max(0, start - prior), end + 1 - prior));
        if (offset > end) {
          controller.close();
          await reader.cancel();
        }
        return;
      }
    },
    cancel: reason => reader.cancel(reason),
  });
  if (typeof FixedLengthStream !== "undefined") {
    const stream = new FixedLengthStream(end - start + 1);
    body.pipeTo(stream.writable).catch(() => {}); // Client may cancel on seek.
    return new Response(stream.readable, { status: 206, headers });
  }
  return new Response(body, { status: 206, headers });
}

async function primaryAsset(request, env, service, path, video = false) {
  const allowed = video
    ? /^\/[3-6][ab]\/(?:index\.json|u[1-7]-[0-9]{2}\.mp4)$/
    : /^\/(?:book\.json|practice\/(?:u[1-6]\.json|practice-[3-6][ab][1-6]-[0-9]{2}-[0-3]\.mp3|practice-[0-2]\.webp)|pages\/[a-z0-9_-]+\.webp|audio\/[A-Za-z0-9_-]+\.mp3)$/;
  if (!["GET", "HEAD"].includes(request.method) || !allowed.test(path))
    return fail(404, "地址不存在");
  if (!(await studentSession(request, env.DB, Date.now()))) return expired();
  const headers = new Headers();
  const range = request.headers.get("Range");
  if (range) headers.set("Range", range);
  const file = await service.fetch(new URL(path, request.url).href, { method: request.method, headers });
  const media = path.endsWith(".mp3") || path.endsWith(".mp4");
  const res = media && range && request.method === "GET" && file.status === 200
    ? await mediaRange(file, range)
    : new Response(file.body, file);
  if (media) res.headers.set("Accept-Ranges", "bytes");
  res.headers.set("Cache-Control", path.endsWith(".json") ? "private, no-store" : "private, max-age=3600");
  res.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  res.headers.set("X-Robots-Tag", "noindex");
  return res;
}

async function handle(request, env) {
  const url = new URL(request.url);
  const local = /^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/.test(url.hostname);
  if (url.protocol === "http:" && !local) {
    if (request.method === "GET" || request.method === "HEAD") {
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }
    return fail(426, "请使用加密网址 https://" + url.host + " 打开");
  }
  if (!url.pathname.startsWith("/api/")) {
    if (!env.ASSETS) return fail(404, "地址不存在");
    const res = await env.ASSETS.fetch(request);
    if (
      url.protocol === "https:" &&
      (url.pathname === "/" || url.pathname === "/index.html")
    ) {
      const headers = new Headers(res.headers);
      headers.set("Strict-Transport-Security", "max-age=31536000");
      headers.set("Cache-Control", "no-cache, no-store, must-revalidate");
      return new Response(res.body, {
        status: res.status,
        statusText: res.statusText,
        headers,
      });
    }
    return res;
  }
  if (url.pathname === "/api/primary/search.json" && request.method === "GET") {
    if (!(await studentSession(request, env.DB, Date.now()))) return expired();
    if (!env.PRIMARY_SEARCH) return fail(404, "暂无跨册索引");
    return Response.json(env.PRIMARY_SEARCH, { headers: {
      "Cache-Control": "private, no-store", "Cross-Origin-Resource-Policy": "same-origin", "X-Robots-Tag": "noindex",
    } });
  }
  if (url.pathname.startsWith("/api/book-videos/"))
    return primaryAsset(request, env, env.PRIMARY_VIDEOS, url.pathname.slice("/api/book-videos".length), true);
  const primary = /^\/api\/primary\/(3a|3b|4a|4b|5a|5b|6a|6b)(\/.*)$/.exec(url.pathname);
  if (primary) return primaryAsset(request, env, env[`PRIMARY_${primary[1].toUpperCase()}`], primary[2]);
  if (url.pathname !== "/api/student") return fail(404, "地址不存在");
  if (
    request.method !== "POST" ||
    request.headers.get("Origin") !== url.origin ||
    request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json"
  )
    return fail(403, "请从本站打开");
  if (Number(request.headers.get("Content-Length")) > 1950000)
    return fail(413, "学习记录过大，请保留本机数据并联系老师");
  const b = await request.json().catch(() => null);
  if (!b || typeof b.action !== "string") return fail(400, "请求无效");
  const { action, data } = b;
  const db = env.DB;
  const now = Date.now();
  const sql = (q, ...args) => db.prepare(q).bind(...args);
  const name = typeof b.name === "string" ? b.name.trim() : "";
  const pass = typeof b.pass === "string" ? b.pass.trim() : "";
  if (["register", "login", "password"].includes(action)) {
    if (pass.length < 8 || pass.length > 64)
      return fail(400, "密码需要 8 到 64 位");
    if (action !== "password" && !/^[a-zA-Z0-9\u4e00-\u9fa5]{2,12}$/.test(name))
      return fail(400, "昵称需要 2 到 12 个汉字、字母或数字");
    const ip = request.headers.get("CF-Connecting-IP") || "local";
    if (
      !(await env.IP_LIMIT.limit({ key: ip })).success ||
      !(await env.AUTH_LIMIT.limit({ key: name || ip })).success
    )
      return fail(429, "尝试次数太多，请一分钟后再试");
  }
  if (action === "save" || data != null) {
    if (
      data?.progress?.datasetId !== "pep-7a" ||
      data.progress.version !== 2 ||
      !data.progress.cards ||
      !data.settings ||
      !data.qa
    )
      return fail(400, "学习记录格式不正确，原记录已保留");
    if (encode(JSON.stringify(data)).length > 1900000)
      return fail(413, "记录过大，请保留本机数据并联系老师");
  }

  if (action === "register" || action === "login") {
    const token = random();
    const id = action === "register" ? crypto.randomUUID() : null;
    const statements = [];
    let student = id;
    if (id) {
      const salt = random();
      statements.push(
        sql(
          "INSERT INTO students(id,name,salt,verifier,updated,data) VALUES(?,?,?,?,?,?)",
          id,
          name,
          salt,
          await verifier(pass, salt),
          data ? now : 0,
          data ? JSON.stringify(data) : null,
        ),
      );
    } else {
      const row = await sql(
        "SELECT id,salt,verifier,updated FROM students WHERE name=?",
        name,
      ).first();
      const hash = await verifier(pass, row?.salt ?? random());
      if (
        !row ||
        !crypto.subtle.timingSafeEqual(encode(hash), encode(row.verifier))
      )
        return fail(401, "昵称或密码不正确。首次使用新版请先注册。");
      student = row.id;
      if (data && row.updated)
        return fail(
          409,
          "账号已有云端进度，未覆盖任何记录。请选择“不导入”后登录。",
        );
      if (data)
        statements.push(
          sql(
            "UPDATE students SET data=?,updated=? WHERE id=? AND updated=0",
            JSON.stringify(data),
            now,
            student,
          ),
        );
    }
    statements.push(
      sql("DELETE FROM sessions WHERE expires<=?", now),
      sql(
        "INSERT INTO sessions(digest,student,expires) VALUES(?,?,?)",
        await digest(token),
        student,
        now + lifetime * 1000,
      ),
      sql("SELECT id,name,updated,data FROM students WHERE id=?", student),
    );
    const result = await db.batch(statements);
    if (action === "login" && data && !result[0].meta.changes)
      return fail(409, "账号已有进度，请只登录");
    return reply(snapshot(result.at(-1).results[0]), 200, token);
  }

  const auth = await studentSession(request, db, now);
  if (!auth) return expired();
  const { key, session } = auth;
  if (action !== "sync" && session.student !== b.code)
    return expired();
  if (action === "check") return reply({ ok: true });
  const id = session.student;
  if (action === "sync")
    return reply(
      snapshot(
        await sql(
          "SELECT id,name,updated,data FROM students WHERE id=?",
          id,
        ).first(),
      ),
    );
  if (action === "save") {
    if (!Number.isSafeInteger(b.updated)) return fail(400, "请刷新后重试");
    const updated = Math.max(now, b.updated + 1);
    // Preserve fields unknown to older clients and omitted by pending offline saves.
    let outgoing = data;
    const missing = ["wordStudy", "practice"].filter(key =>
      data.progress.primary?.[key] == null || (key === "wordStudy" && b.primaryWordStudy !== true));
    if (missing.length) {
      const previous = await sql("SELECT updated,data FROM students WHERE id=?", id).first();
      if (!previous || previous.updated !== b.updated) return fail(409, "其他设备已有新进度");
      const primary = previous.data && JSON.parse(previous.data)?.progress?.primary;
      for (const key of missing) {
        const old = primary?.[key];
        if (old && typeof old === "object" && !Array.isArray(old)) {
          outgoing = { ...outgoing, progress: { ...outgoing.progress, primary: { ...outgoing.progress.primary, [key]: old } } };
        }
      }
      if (encode(JSON.stringify(outgoing)).length > 1900000)
        return fail(413, "记录过大，请保留本机数据并联系老师");
    }
    const r = await sql(
      "UPDATE students SET data=?,updated=? WHERE id=? AND updated=?",
      JSON.stringify(outgoing),
      updated,
      id,
      b.updated,
    ).run();
    return r.meta.changes
      ? reply({ updated })
      : fail(409, "其他设备已有新进度");
  }
  if (action === "password") {
    const row = await sql(
      "SELECT salt,verifier FROM students WHERE id=?",
      id,
    ).first();
    if (
      typeof b.current !== "string" ||
      b.current.length > 64 ||
      !crypto.subtle.timingSafeEqual(
        encode(await verifier(b.current.trim(), row.salt)),
        encode(row.verifier),
      )
    )
      return fail(403, "当前密码不正确");
    const salt = random();
    const hash = await verifier(pass, salt);
    await db.batch([
      sql("UPDATE students SET salt=?,verifier=? WHERE id=?", salt, hash, id),
      sql("DELETE FROM sessions WHERE student=? AND digest<>?", id, key),
    ]);
    return reply({ ok: true });
  }
  if (action === "logout") {
    await sql("DELETE FROM sessions WHERE digest=?", key).run();
    return reply({ ok: true }, 200, "");
  }
  return fail(400, "操作无效");
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (e) {
      if (String(e).includes("UNIQUE constraint failed: students.name"))
        return fail(409, "这个昵称已注册，请换一个或直接登录");
      return fail(500, "暂时无法同步，请稍后重试");
    }
  },
};
