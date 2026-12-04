import assert from "node:assert/strict";
import test from "node:test";
import {
  clampLimit,
  firstSentence,
  splitTokens,
  truncateOutput,
} from "../extensions/text-utils.ts";

test("firstSentence compacts whitespace and truncates with ellipsis", () => {
  assert.equal(firstSentence("  hello   world  ", 100), "hello world");
  assert.equal(firstSentence("abcdefghij", 5), "abcd…");
});

test("firstSentence cuts at the last sentence terminator inside the budget", () => {
  const doc = "Returns the number of players. Also used by leaderboards. Accepts an optional filter.";
  assert.equal(firstSentence(doc, 48), "Returns the number of players.…");
  assert.equal(firstSentence("Stop! Go? Yes. More text follows here.", 16), "Stop! Go? Yes.…");
});

test("firstSentence falls back to a word boundary when no terminator fits", () => {
  const result = firstSentence("Returns the number of players in the game", 20);
  assert.equal(result, "Returns the number…");
  // A word ending exactly at the budget is kept whole.
  assert.equal(firstSentence("Hello world more", 12), "Hello world…");
});

test("firstSentence returns exact-fit text unchanged and never exceeds maxChars", () => {
  assert.equal(firstSentence("Hello world.", 12), "Hello world.");
  const doc = "Returns the number of players. Also used by leaderboards. Accepts an optional filter.";
  for (let maxChars = 1; maxChars <= doc.length + 5; maxChars += 1) {
    const result = firstSentence(doc, maxChars);
    assert.ok(result.length <= maxChars, `length ${result.length} exceeds ${maxChars}`);
  }
  // Terminator landing exactly on the budget still fits with the ellipsis.
  assert.equal(firstSentence("Hello world. More text here.", 13), "Hello world.…");
});

test("splitTokens splits camelCase and acronyms into lowercase tokens", () => {
  assert.deepEqual(splitTokens("EasingStyle"), ["easing", "style"]);
  assert.deepEqual(splitTokens("HTTPRequest"), ["http", "request"]);
  assert.deepEqual(splitTokens("a"), []);
});

test("truncateOutput leaves short text unchanged and marks long text truncated", () => {
  const short = truncateOutput("hello", 10);
  assert.equal(short.text, "hello");
  assert.equal(short.truncated, false);

  const long = truncateOutput("x".repeat(20), 10);
  assert.equal(long.truncated, true);
  assert.match(long.text, /\[Output truncated at 10 chars\.\]/);
});

test("clampLimit falls back to defaults and clamps to max", () => {
  assert.equal(clampLimit(undefined, 15, 50), 15);
  assert.equal(clampLimit(0, 15, 50), 1);
  assert.equal(clampLimit(999, 15, 50), 50);
  assert.equal(clampLimit(12.9, 15, 50), 12);
});
