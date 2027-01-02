import assert from "node:assert/strict";
import test from "node:test";
import { splitBlankTokens, splitEvidenceSpans } from "./reading";

test("splitEvidenceSpans highlights single and multiple non-overlapping evidences", () => {
  const text = "Alice went to the park. Bob played football after school.";
  const spans = splitEvidenceSpans(text, [
    { k: "q1", ev: "went to the park." },
    { k: "q2", ev: "played football" },
  ]);
  assert.deepEqual(spans, [
    { text: "Alice ", keys: [] },
    { text: "went to the park.", keys: ["q1"] },
    { text: " Bob ", keys: [] },
    { text: "played football", keys: ["q2"] },
    { text: " after school.", keys: [] },
  ]);
});

test("splitEvidenceSpans merges identical and overlapping evidences while keeping all keys", () => {
  const text = "World Photography Awards Exhibition (世界摄影奖展览) opens today.";
  const spans = splitEvidenceSpans(text, [
    { k: "q1", ev: "World Photography Awards Exhibition" },
    { k: "q5", ev: "World Photography Awards Exhibition (世界摄影奖展览)" },
  ]);
  assert.deepEqual(spans, [
    { text: "World Photography Awards Exhibition (世界摄影奖展览)", keys: ["q5", "q1"] },
    { text: " opens today.", keys: [] },
  ]);
});

test("splitEvidenceSpans returns plain text when no evidence matches", () => {
  const text = "Nothing matches here.";
  assert.deepEqual(splitEvidenceSpans(text, [{ k: "q1", ev: "missing" }]), [{ text, keys: [] }]);
});

test("splitBlankTokens consumes trailing underscores on ____36____ without leaving an extra empty blank", () => {
  const tokens = splitBlankTokens("Hello ____36____ world. ____37____ Next.", new Set([36, 37]));
  assert.deepEqual(tokens, [
    { kind: "text", text: "Hello " },
    { kind: "blank", label: "36" },
    { kind: "text", text: " world. " },
    { kind: "blank", label: "37" },
    { kind: "text", text: " Next." },
  ]);
});

test("splitBlankTokens handles spaced and parenthesized blanks and ignores normal table numbers", () => {
  const blanks = new Set([16, 17, 36]);
  assert.deepEqual(splitBlankTokens("Start.    16    Next（17）end. （36）________ tail.", blanks), [
    { kind: "text", text: "Start." },
    { kind: "blank", label: "16" },
    { kind: "text", text: "    Next" },
    { kind: "blank", label: "17" },
    { kind: "text", text: "end. " },
    { kind: "blank", label: "36" },
    { kind: "text", text: " tail." },
  ]);
  // Normal articles without six-choose-five blanks must not turn numbers like age 14 into blanks
  assert.deepEqual(splitBlankTokens("Sun Chenxi   14   Cassette radio", new Set()), [
    { kind: "text", text: "Sun Chenxi   14   Cassette radio" },
  ]);
});
