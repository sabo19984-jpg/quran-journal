// QJ-Canon v1 (approved 30 Nov 2026; negative tests and manifest rules H approved 1 Dec 2026) - browser
// canonicalisation and validation. Spec: D:\quran-journal-work\db\canon-negative-tests.md and tools/canon-vectors.json.
// Stage 2C: this file is NOT loaded by index.html yet (Stage 3 adds it). No dependencies, no storage, no network.
// API (window.QJCanon / globalThis.QJCanon):
//   canon(value)          -> canonical text; throws QJCanonError {reason: integer|range|key|depth|type}
//   validateDoc(doc)      -> throws QJCanonError {reason: "doc"} if a bookmark/completion boolean is not true/false
//   canonDoc(doc)         -> validateDoc + canon (what fingerprints are made from)
//   manifestText(items)   -> manifest text from [type, key, fingerprint] rows (rules H1-H7)
//   fingerprint(doc, sha) -> sha(canonDoc(doc)); sha is the caller's SHA-256 (Web Crypto or app.js fallback)
(function (root) {
  "use strict";
  const KEY_RE = /^[a-z][a-z0-9_]{0,31}$/;
  const MAX_DEPTH = 8;
  // an unpaired surrogate: a high one not followed by a low one, or a low one not preceded by a high one
  const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/;
  // manifest item format (H2-H4)
  const ITEM_TYPE_RE = /^[a-z]{1,16}$/;
  const ITEM_KEY_RE = /^[\x21-\x7e]{1,64}$/;
  const ITEM_FP_RE = /^[0-9a-f]{64}$/;

  class QJCanonError extends Error {
    constructor(reason, detail) { super("qj_canon " + reason + ": " + detail); this.name = "QJCanonError"; this.reason = reason; }
  }
  const fail = (reason, detail) => { throw new QJCanonError(reason, detail); };
  // plain object from any realm (page, iframe, worker): prototype is null, or an Object.prototype (whose own
  // prototype is null). Rejects Date, Map, class instances and other built-ins.
  const isPlainObject = (v) => {
    if (Object.prototype.toString.call(v) !== "[object Object]") return false;
    const p = Object.getPrototypeOf(v);
    return p === null || Object.getPrototypeOf(p) === null;
  };

  // depth: the root value is 0; array elements and object values are one deeper than their container (D1 = a)
  function canonAt(v, depth) {
    if (depth > MAX_DEPTH) fail("depth", "value deeper than " + MAX_DEPTH + " levels");
    if (v === null) return "null";
    if (v === true) return "true";
    if (v === false) return "false";
    switch (typeof v) {
      case "number":
        if (!Number.isInteger(v)) fail("integer", String(v) + " is not a whole number");
        if (!Number.isSafeInteger(v)) fail("range", String(v) + " is outside +/-(2^53-1)");
        return String(v === 0 ? 0 : v); // -0 becomes 0
      case "string":
        if (LONE_SURROGATE.test(v)) fail("type", "string contains an unpaired surrogate");
        return JSON.stringify(v.normalize("NFC"));
      case "object": {
        if (Array.isArray(v)) {
          const parts = [];
          for (let i = 0; i < v.length; i++) {
            if (!(i in v)) fail("type", "sparse array");
            parts.push(canonAt(v[i], depth + 1));
          }
          return "[" + parts.join(",") + "]";
        }
        if (!isPlainObject(v)) fail("type", "only plain objects are allowed");
        const keys = Object.keys(v);
        for (const k of keys) if (!KEY_RE.test(k)) fail("key", JSON.stringify(k) + " is not an allowed key");
        keys.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)); // keys are ASCII, so this is byte order
        return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonAt(v[k], depth + 1)).join(",") + "}";
      }
      default:
        return fail("type", typeof v + " is not a JSON value");
    }
  }

  // Document-level checks (D3: the same rule runs in PostgreSQL, private.qj_validate_doc)
  function validateDoc(doc) {
    if (doc === null || typeof doc !== "object" || Array.isArray(doc)) return;
    if (doc.type === "bookmark" && typeof doc.active !== "boolean") fail("doc", "bookmark.active must be true or false");
    if (doc.type === "completion" && typeof doc.done !== "boolean") fail("doc", "completion.done must be true or false");
  }

  function canonDoc(doc) { validateDoc(doc); return canonAt(doc, 0); }

  // Manifest (rules H1-H7). Two passes, as in PostgreSQL (H5): first the format of every item, then duplicates.
  function manifestText(items) {
    if (!Array.isArray(items)) fail("type", "manifest must be an array");
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!(i in items) || !Array.isArray(it) || it.length !== 3 || it.some((x) => typeof x !== "string")) fail("type", "manifest item must be [type, key, fingerprint]");
      if (!ITEM_TYPE_RE.test(it[0]) || !ITEM_KEY_RE.test(it[1]) || !ITEM_FP_RE.test(it[2])) fail("type", "manifest item has an invalid type, key or fingerprint");
    }
    const seen = new Set();
    for (const it of items) {
      const id = it[0] + "\t" + it[1]; // TAB cannot occur in either part (H2, H3)
      if (seen.has(id)) fail("key", "duplicate manifest item " + JSON.stringify(it[0] + " " + it[1]));
      seen.add(id);
    }
    const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0); // ASCII only (H2, H3), so this is byte order
    return items.slice().sort((a, b) => cmp(a[0], b[0]) || cmp(a[1], b[1])).map((r) => r.join("\t") + "\n").join("");
  }

  root.QJCanon = Object.freeze({
    version: "QJ-Canon v1",
    canon: (v) => canonAt(v, 0),
    validateDoc,
    canonDoc,
    manifestText,
    fingerprint: async (doc, sha256hex) => sha256hex(canonDoc(doc)),
    QJCanonError,
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
