import assert from "node:assert/strict";
import { test } from "node:test";
import { loginStagePatch } from "./loginStage";
import { defaultSettings } from "../store/store";

test("no stage choice and same-stage ready books preserve every setting", () => {
  const previous = { ...defaultSettings, book: "8b", startLevel: 4, challenge: true };
  assert.equal(loginStagePatch(null, previous, "4a"), null);
  assert.equal(loginStagePatch("junior", previous, "4a"), null);
  assert.equal(loginStagePatch("primary", { ...previous, book: "4b" }, "3a"), null);
});
test("primary choice restores the authenticated user's last available elementary book and remembers junior book", () => {
  const s = { ...defaultSettings, book: "8a", challenge: true, starts: { "8a": 6 } };
  assert.deepEqual(loginStagePatch("primary", s, "4b"), { book: "4b", lastJuniorBook: "8a", challenge: false });
  assert.deepEqual(loginStagePatch("primary", s, "not-a-book"), { book: "3a", lastJuniorBook: "8a", challenge: false });
  assert.equal(s.book, "8a");
});
test("junior choice uses the saved ready junior volume and its remembered start level", () => {
  const s = { ...defaultSettings, book: "4b", lastJuniorBook: "8b", starts: { "8b": 12, "7a": 5 } };
  assert.deepEqual(loginStagePatch("junior", s), { book: "8b", startLevel: 12, challenge: false });
  assert.deepEqual(loginStagePatch("junior", { ...s, lastJuniorBook: "9b" }), { book: "7a", startLevel: 5, challenge: false });
  assert.deepEqual(loginStagePatch("junior", { ...defaultSettings, book: "4a" }), { book: "7a", startLevel: 0, challenge: false });
});
