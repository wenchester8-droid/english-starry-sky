import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { searchBook, searchIndexBook } from "./study/primaryAtlas";
import { searchShelf } from "../atlas/search";
import { PRIMARY_BOOKS } from "./types";
const hasLocalBooks = PRIMARY_BOOKS.every(({ id }) => existsSync(resolve(`local/primary/${id}/full/book.json`)));
test("小学跨册搜索按词义匹配中文英文，结果保留册号及分段音频", { skip: !hasLocalBooks }, ()=>{
 const shelf=PRIMARY_BOOKS.map(b=>searchBook(JSON.parse(readFileSync(b.ready?`local/primary/${b.id}/full/book.json`:b.id==="5b"?"../reader/5b/book.json":"../reader/6b/full/book.json","utf8"))).atlas);
 const atlas={...shelf[0],shelf};
 assert.deepEqual(shelf.map(b=>b.count),[108,115,110,139,120,142,144,102]);
 for(const b of shelf)for(const w of b.words){
  assert.ok(searchShelf(atlas,w.word.toUpperCase(),30).some(x=>x.book===b.book&&x.w.id===w.id),w.word);
  assert.ok(b.audio(w,"uk")?.startsWith("textbook-segment:"));
 }
 assert.ok(searchShelf(atlas,"丝绸之路",30).some(x=>x.book==="6b"));
});

test("轻量索引保留八册搜索顺序、图片和当前册优先级", { skip: !hasLocalBooks }, () => {
  const full = PRIMARY_BOOKS.map(({ id }) => searchBook(JSON.parse(readFileSync(`local/primary/${id}/full/book.json`, "utf8"))).atlas);
  const lite = full.map(b => searchIndexBook(b.book!, b.words.map(w => [w.id, w.word, w.zh])));
  const queries = new Set<string>();
  for (const [i, b] of full.entries()) {
    for (const w of b.words) {
      assert.equal(lite[i].img(w, "thumb"), b.img(w, "thumb"));
      for (const q of [w.word.toUpperCase(), w.word.slice(0, 2), w.zh, w.zh[0]]) queries.add(q);
    }
  }
  for (const q of queries) {
    const current = full[q.length % full.length];
    const expected = searchShelf(current, q, 30, full).map(h => h.w.id);
    assert.deepEqual(searchShelf(current, q, 30, lite).map(h => h.w.id), expected, q);
  }
});
