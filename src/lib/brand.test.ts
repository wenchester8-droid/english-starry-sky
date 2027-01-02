import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PRIMARY_SKINS, sanitizeGame, skinFor } from "../store/gameState";
import { brandImg, skinArt, skinPreview, THEMED_BRAND_SKINS } from "./brand";

const BRAND_NAMES = ["topic-key", "topic-basic", "topic-phrase", "topic-name", "listen", "empty"];

test("主题配图路径与资源完整：默认主题用原图，四套新主题全部齐全", () => {
  assert.ok(brandImg("base", "topic-key").endsWith("brand/topic-key.webp"));
  assert.ok(brandImg("fantasy", "topic-key").endsWith("brand/skins/fantasy/topic-key.webp"));
  const root = path.resolve(import.meta.dirname, "../../public/brand/skins");
  for (const skin of THEMED_BRAND_SKINS) {
    for (const name of BRAND_NAMES) {
      const file = path.join(root, skin, `${name}.webp`);
      assert.ok(fs.existsSync(file), `缺少主题配图 ${skin}/${name}.webp`);
      assert.ok(fs.statSync(file).size > 5000, `主题配图过小 ${skin}/${name}.webp`);
    }
  }
});

test("每款皮肤都有独立的选择页预览图", () => {
  const previews = PRIMARY_SKINS.map(({ id }) => skinPreview(id));
  assert.equal(new Set(previews).size, PRIMARY_SKINS.length);
  for (const { id } of PRIMARY_SKINS) {
    const size = (url: string) => fs.statSync(path.resolve(import.meta.dirname, "../../public", url)).size;
    assert.ok(size(skinPreview(id)) < size(skinArt(id)) / 3, id);
  }
});

test("冰雪奇缘与蜜雪冰城需解锁后才能在初中存档中使用", () => {
  for (const id of ["frozen", "mixue"]) {
    assert.equal(skinFor(id).id, id);
    const junior = sanitizeGame({ skin: id, skins: [id] });
    assert.equal(sanitizeGame({ skin: id }).skin, "base");
    assert.equal(junior.skin, id);
    assert.deepEqual(junior.skins, ["base", id]);
  }
});
