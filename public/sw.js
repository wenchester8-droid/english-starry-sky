/* Word Atlas offline cache: app shell network-first, everything else cache-first. */
const VERSION = "atlas-v12";
const SHELL = `${VERSION}-shell`;
const MEDIA = "atlas-v5-media";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION) && k !== MEDIA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trim(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/") ||
      url.pathname.startsWith("/_primary") || url.pathname.startsWith("/_book-videos/")) return;
  // 站点发现文件不能读取之前 SPA 回退留下的离线首页。
  if (url.pathname === "/robots.txt" || url.pathname === "/sitemap.xml") return;
  // 版本号文件每次都要问服务器，不能用缓存（见 src/lib/update.ts）
  if (url.pathname.endsWith("/version.json") || url.pathname.endsWith("/manifest.webmanifest")) return;
  const isShell = req.mode === "navigate" || url.pathname.endsWith("/index.json") || url.pathname.endsWith("/book.json");
  if (isShell) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            event.waitUntil(caches.open(SHELL).then(c => c.put(req, copy)).catch(() => {}));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match(new URL("./", self.registration.scope).href))),
    );
    return;
  }
  // 发布切换时，找不到的脚本或样式可能返回状态码 200 的首页。
  const bundle = /\/assets\/.*\.(js|css)$/.test(url.pathname);
  const fallback = (res) => bundle && res.headers.get("Content-Type")?.startsWith("text/html");
  event.respondWith(
    caches.match(req).then(async (hit) => {
      if (hit && !fallback(hit)) return hit;
      let res = await fetch(req);
      if (fallback(res)) {
        url.searchParams.set("retry", Date.now());
        res = await fetch(url, { cache: "no-store" });
        if (fallback(res)) return Response.error();
      }
      if (res.ok && res.type === "basic") {
        const copy = res.clone();
        const name = /\/atlas\/(?:[^/]+\/)?(img|thumb|audio)\//.test(url.pathname) ? MEDIA : SHELL;
        caches.open(name).then((c) => c.put(req, copy)).then(() => name === MEDIA && trim(MEDIA, 1500));
      }
      return res;
    }),
  );
});
