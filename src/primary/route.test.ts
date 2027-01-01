import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPrimaryHash, parsePrimaryHash } from "./route";

test("小学站默认路由进入今日页，并兼容旧课本页码书签", () => {
  assert.deepEqual(parsePrimaryHash(""), { route: "today", word: undefined });
  assert.deepEqual(parsePrimaryHash("#/"), { route: "today", word: undefined });
  assert.deepEqual(parsePrimaryHash("#/today"), { route: "today", word: undefined });
  assert.deepEqual(parsePrimaryHash("#/primary/3a"), { route: "today", word: undefined });
  assert.deepEqual(parsePrimaryHash("#/?w=3a:u1:hello-1"), { route: "today", word: "3a:u1:hello-1" });
  assert.deepEqual(parsePrimaryHash("#/book"), { route: "book", page: undefined });
  assert.deepEqual(parsePrimaryHash("#/book?p=u1-p04"), { route: "book", page: "u1-p04" });
  assert.deepEqual(parsePrimaryHash("#/?p=u1-p04"), { route: "book", page: "u1-p04" });
  assert.equal(buildPrimaryHash("today"), "#/");
  assert.equal(buildPrimaryHash("book"), "#/book");
  assert.equal(buildPrimaryHash("book", "u1-p04"), "#/book?p=u1-p04");
  assert.equal(buildPrimaryHash("words"), "#/words");
});
