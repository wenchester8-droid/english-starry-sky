import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { brandImg, THEMED_BRAND_SKINS } from "./brand";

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
