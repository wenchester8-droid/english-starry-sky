import test from "node:test";
import assert from "node:assert/strict";

test("junior route is synchronized to the primary site's history changes on remount", async () => {
  const simulatedLocation = { hash: "#/practice" };
  const events = new EventTarget();
  Object.assign(globalThis, {
    location: simulatedLocation,
    window: events,
    document: {},
    history: {
      replaceState(_state: unknown, _title: string, hash: string) { simulatedLocation.hash = hash; },
      pushState(_state: unknown, _title: string, hash: string) { simulatedLocation.hash = hash; },
    },
  });
  const { currentLocation, go, openWord, closeWord } = await import("./router");
  const initial = currentLocation();
  assert.equal(initial.route.page, "practice");
  assert.equal(currentLocation(), initial);
  // The elementary app intentionally sets its own hash without hashchange.
  history.replaceState(null, "", "#/?p=u1-p04");
  history.replaceState(null, "", "#/parent");
  history.replaceState(null, "", "#/");
  const afterRemount = currentLocation();
  assert.deepEqual(afterRemount, { route: { page: "today" }, word: null });
  assert.equal(currentLocation(), afterRemount);
  // Word shortcuts, pushing or replacing and browser hash navigation still
  // use that live route rather than the practice snapshot.
  go({ page: "atlas", q: "hello" }, null, true);
  openWord("test");
  assert.equal(currentLocation().route.page, "atlas");
  assert.equal(currentLocation().word, "test");
  closeWord();
  assert.equal(currentLocation().word, null);
  simulatedLocation.hash = "#/learn";
  events.dispatchEvent(new Event("hashchange"));
  assert.equal(currentLocation().route.page, "learn");
});
