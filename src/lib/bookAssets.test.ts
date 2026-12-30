import assert from "node:assert/strict";
import { test } from "node:test";
import { bookBase } from "./bookAssets";
import { loadOpenAtlas } from "../atlas/data";

test("原有课本与本机资源继续从原路径读取", async (t) => {
  for (const book of ["7a", "7b", "8a", "8b", "9", "9b", "private"]) {
    assert.equal(bookBase(book, "/demo/"), "/demo/");
  }
  const paths: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    paths.push(url);
    return Response.json({ words: [] });
  });
  for (const book of ["7a", "7b", "8a", "8b", "9", "3a", "6b"]) await loadOpenAtlas(book);
  assert.deepEqual(paths, [
    "./atlas/index.json", "./atlas/7b/index.json", "./atlas/8a/index.json",
    "./atlas/8b/index.json", "./atlas/9/index.json",
    "https://primary1.gjenglish.com/atlas/3a/index.json",
    "https://primary56.gjenglish.com/atlas/6b/index.json",
  ]);
});

test("小学上下册分别从对应的独立静态站加载", () => {
  for (const grade of [3, 4, 5, 6]) {
    for (const term of ["a", "b"]) {
      assert.equal(bookBase(grade + term), `https://primary${grade < 5 ? 1 : 56}.gjenglish.com/`);
    }
  }
});
