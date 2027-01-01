import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { PRIMARY_BOOKS } from "./src/primary/types";
import { searchBook } from "./src/primary/study/primaryAtlas";

function buildSearchIndex() {
  const entries = PRIMARY_BOOKS.filter(b => b.ready).map(({ id }) => {
    const raw = JSON.parse(readFileSync(`local/primary/${id}/full/book.json`, "utf8"));
    const { words } = searchBook(raw).atlas;
    if (raw.id !== id || !words.length) throw Error(`${id} 词表未就绪`);
    return [id, words.map(w => [w.id, w.word, w.zh])];
  });
  writeFileSync("local/primary/search.json", JSON.stringify(Object.fromEntries(entries)));
}

function serveSearch(req: { url?: string }, res: import("node:http").ServerResponse, next: () => void) {
  if (req.url !== "/_primary-search.json" || !existsSync("local/primary/search.json")) return next();
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "private, no-store");
  createReadStream("local/primary/search.json").pipe(res);
}

const MIME: Record<string, string> = {
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".mp4": "video/mp4",
  ".mp3": "audio/mpeg",
};

function servePrimaryDir(prefix: string, dir: string) {
  const root = resolve(dir);
  return (req: { url?: string; headers: Record<string, string | string[] | undefined> }, res: any, next: () => void) => {
    const cleanUrl = (req.url || "").split("?")[0];
    if (!cleanUrl.startsWith(prefix)) return next();
    const rel = decodeURIComponent(cleanUrl.slice(prefix.length)).replace(/^\/+/, "");
    const filePath = resolve(root, rel);
    if (!filePath.startsWith(root + "/") || !existsSync(filePath) || !statSync(filePath).isFile()) {
      res.statusCode = 404;
      return res.end("Not Found");
    }
    const stat = statSync(filePath);
    const mime = MIME[extname(filePath).toLowerCase()] || "application/octet-stream";
    res.setHeader("Content-Type", mime);
    res.setHeader("Accept-Ranges", "bytes");
    const range = typeof req.headers.range === "string" ? req.headers.range : "";
    if (range.startsWith("bytes=")) {
      const [sStr, eStr] = range.slice(6).split("-");
      const start = Number(sStr) || 0;
      const end = eStr ? Math.min(Number(eStr), stat.size - 1) : stat.size - 1;
      res.statusCode = 206;
      res.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
      res.setHeader("Content-Length", end - start + 1);
      return createReadStream(filePath, { start, end }).pipe(res);
    }
    res.setHeader("Content-Length", stat.size);
    createReadStream(filePath).pipe(res);
  };
}

// 每次打包一个版本号：写进程序里，同时单独放一个 version.json。
// 网页打开、切回前台时去取 version.json 比一比，对不上就自动换成新版（见 src/lib/update.ts）。
const BUILD = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
// 给人看的版本号（1.1.0 这种），取 package.json 的 version，显示在「关于」页底部
const VERSION = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;

export default defineConfig({
  // 用相对路径，放到任何网址下都能打开
  // 仅 Mac 本机助手使用独立的阅卷入口。
  resolve: {
    alias: process.env.VITE_LOCAL_GRADING === "true" ? { "./App": "./teacher/TeacherApp" } : {},
  },
  base: process.env.ATLAS_BASE || "./",
  define: { __BUILD__: JSON.stringify(BUILD), __VERSION__: JSON.stringify(VERSION) },
  plugins: [
    react(),
    {
      name: "primary-local-assets",
      buildStart() {
        if (process.env.VITE_LOCAL_GRADING !== "true" && existsSync("local/student-worker.js")) buildSearchIndex();
      },
      configureServer(server) {
        server.middlewares.use(serveSearch);
        server.middlewares.use(servePrimaryDir("/_book-videos/", "./local/book-videos"));
        server.middlewares.use(servePrimaryDir("/_primary1/primary/3a/", "./local/primary/3a/full"));
        server.middlewares.use(servePrimaryDir("/_primary1/primary/3b/", "./local/primary/3b/full"));
        server.middlewares.use(servePrimaryDir("/_primary1/primary/4a/", "./local/primary/4a/full"));
        server.middlewares.use(servePrimaryDir("/_primary1/primary/4b/", "./local/primary/4b/full"));
        server.middlewares.use(servePrimaryDir("/_primary2/primary/5a/", "./local/primary/5a/full"));
        server.middlewares.use(servePrimaryDir("/_primary2/primary/5b/", "./local/primary/5b/full"));
        server.middlewares.use(servePrimaryDir("/_primary2/primary/6a/", "./local/primary/6a/full"));
        server.middlewares.use(servePrimaryDir("/_primary2/primary/6b/", "./local/primary/6b/full"));
        server.middlewares.use(servePrimaryDir("/_primary1/", "./primary1/public"));
        server.middlewares.use(servePrimaryDir("/_primary2/", "./primary2/public"));
      },
      configurePreviewServer(server) {
        server.middlewares.use(serveSearch);
        server.middlewares.use(servePrimaryDir("/_book-videos/", "./local/book-videos"));
        server.middlewares.use(servePrimaryDir("/_primary1/primary/3a/", "./local/primary/3a/full"));
        server.middlewares.use(servePrimaryDir("/_primary1/primary/3b/", "./local/primary/3b/full"));
        server.middlewares.use(servePrimaryDir("/_primary1/primary/4a/", "./local/primary/4a/full"));
        server.middlewares.use(servePrimaryDir("/_primary1/primary/4b/", "./local/primary/4b/full"));
        server.middlewares.use(servePrimaryDir("/_primary2/primary/5a/", "./local/primary/5a/full"));
        server.middlewares.use(servePrimaryDir("/_primary2/primary/5b/", "./local/primary/5b/full"));
        server.middlewares.use(servePrimaryDir("/_primary2/primary/6a/", "./local/primary/6a/full"));
        server.middlewares.use(servePrimaryDir("/_primary2/primary/6b/", "./local/primary/6b/full"));
        server.middlewares.use(servePrimaryDir("/_primary1/", "./primary1/public"));
        server.middlewares.use(servePrimaryDir("/_primary2/", "./primary2/public"));
      },
    },
    {
      name: "version-json",
      apply: "build",
      transformIndexHtml() {
        if (process.env.VITE_LOCAL_GRADING === "true") return;
        // 仅提前发起原来的会话查询，校验和进度合并仍由 cloud.refresh 处理。
        return [{ tag: "script", injectTo: "head-prepend", children: `
          if (location.protocol === "https:" || window.isSecureContext) {
            window.studentSync = fetch("/api/student", {
              method: "POST", credentials: "same-origin", cache: "no-store",
              headers: { "Content-Type": "application/json" }, body: '{"action":"sync"}',
              signal: AbortSignal.timeout?.(20000)
            }).catch(() => null);
          }
        ` }];
      },
      generateBundle(_, bundle) {
        // 只列本次打包的带指纹文件，缺失资源回退的 HTML 不能长期缓存。
        const headers = Object.keys(bundle).filter(f => f.startsWith("assets/"))
          .map(f => `/${f}\n  Cache-Control: public, max-age=31536000, immutable\n`).join("");
        this.emitFile({ type: "asset", fileName: "_headers", source: headers });
        this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ v: BUILD }) });
      },
    },
  ],
  server: { port: 5191, strictPort: true, host: true },
  preview: { port: 5191, strictPort: true, host: true },
  build: { chunkSizeWarningLimit: 600 },
});
