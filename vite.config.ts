import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { extname, resolve } from "node:path";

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
      configureServer(server) {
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
      generateBundle() {
        this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ v: BUILD }) });
      },
    },
  ],
  server: { port: 5191, strictPort: true, host: true },
  preview: { port: 5191, strictPort: true, host: true },
  build: { chunkSizeWarningLimit: 600 },
});
