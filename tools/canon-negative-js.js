// QJ-Canon v1 negative tests that exist only as JavaScript values (approved 1 Dec 2026, canon-negative-tests.md).
// Browser only: PostgreSQL jsonb cannot hold any of these, so the PostgreSQL test never reads this file.
// X13-X15 also appear in canon-negative-json.json, where the JSON text "NaN"/"Infinity" is refused by the JSON parsers;
// here the same values reach qjCanon directly as numbers.
// Loaded by tools/canon-check.js in a sandbox; each make() builds a fresh input.
var QJ_CANON_JS_CASES = [
  { id: "X13", make: () => NaN, browser: { expect: "reject", reason: "integer" } },
  { id: "X14", make: () => Infinity, browser: { expect: "reject", reason: "integer" } },
  { id: "X15", make: () => -Infinity, browser: { expect: "reject", reason: "integer" } },
  { id: "X65", make: () => undefined, browser: { expect: "reject", reason: "type" } },
  { id: "X66", make: () => ({ a: undefined }), browser: { expect: "reject", reason: "type" } },
  { id: "X67", make: () => BigInt(1), browser: { expect: "reject", reason: "type" } },
  { id: "X68a", make: () => () => 1, browser: { expect: "reject", reason: "type" } },
  { id: "X68b", make: () => Symbol("x"), browser: { expect: "reject", reason: "type" } },
  { id: "X69", make: () => new Date(0), browser: { expect: "reject", reason: "type" } },
  { id: "X70", make: () => new Map([["a", 1]]), browser: { expect: "reject", reason: "type" } },
  { id: "X71", make: () => [, 1], browser: { expect: "reject", reason: "type" } }, // sparse array (hole at index 0)
];
