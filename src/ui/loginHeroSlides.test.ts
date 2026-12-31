import { test } from "node:test";
import assert from "node:assert/strict";
import { LOGIN_HERO_DELAY, LOGIN_HERO_SLIDES, nextLoginHeroSlide } from "./loginHeroSlides";

test("login illustration sequence keeps original first, then exactly five new local WebP frames", () => {
  assert.deepEqual(LOGIN_HERO_SLIDES, ["./brand/hero.webp", ...Array.from({ length: 5 }, (_, i) => `./brand/hero-carousel-0${i + 1}.webp`)]);
  assert.ok(LOGIN_HERO_DELAY >= 5000 && LOGIN_HERO_DELAY <= 7000);
});
test("carousel advances, wraps, skips failures, and stays on current when no other image can load", () => {
  const none = new Set<number>();
  assert.equal(nextLoginHeroSlide(0, none), 1);
  assert.equal(nextLoginHeroSlide(5, none), 0);
  assert.equal(nextLoginHeroSlide(1, new Set([2, 3, 4])), 5);
  assert.equal(nextLoginHeroSlide(0, new Set([1, 2, 3, 4, 5])), 0);
});
