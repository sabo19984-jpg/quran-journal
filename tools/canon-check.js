#!/usr/bin/env node
// Browser-side QJ-Canon v1 check: runs the real qj-canon.js (in a sandbox, as a browser would load it) against
//  1. the 20 approved positive vectors   tools/canon-vectors.json
//  2. the approved JSON-text cases        tools/canon-negative-json.json   (browser expectations; kind "manifest" = H rules)
//  3. the approved JS-value-only cases    tools/canon-negative-js.js
//  4. coverage: every case ID in the approved spec (canon-negative-tests.md, incl. section H) is present, in the right file
// Usage: node tools/canon-check.js [--root <dir>]   Exit code 1 on any failure. Used by release-check.js.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");

// Case IDs from canon-negative-tests.md (approved 1 Dec 2026)
const DOC_IDS = ["X01", "X02", "X03", "X04", "X10", "X11", "X12", "X13", "X14", "X15", "X16", "X17", "X18", "X19", "X20", "X21", "X22", "X23", "X24",
  "X30", "X31", "X32", "X33", "X34", "X35", "X36", "X37", "X38", "X39", "X40", "X45", "X46", "X47", "X48", "X49", "X50",
  "X55", "X56", "X57", "X58", "X59", "X60", "X61", "X62", "X75", "X76", "X77", "X78"];
const MANIFEST_IDS = ["X80", "X81", "X82", "X83", "X84", "X85", "X86", "X87", "X88", "X89", "X90", "X91"];
const JSON_IDS = [...DOC_IDS, ...MANIFEST_IDS];
const JS_IDS = ["X13", "X14", "X15", "X65", "X66", "X67", "X68a", "X68b", "X69", "X70", "X71"];
const REASONS = ["nfc", "integer", "range", "key", "depth", "type", "doc"];

function loadCanon(root) {
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, "qj-canon.js"), "utf8"), ctx, { filename: "qj-canon.js" });
  if (!ctx.QJCanon) throw Error("qj-canon.js did not define QJCanon");
  return ctx;
}

function checkCanon(root) {
  const fails = [];
  const bad = (m) => fails.push(m);
  let ctx;
  try { ctx = loadCanon(root); } catch (e) { return { fails: [e.message], summary: "" }; }
  const Q = ctx.QJCanon;
  const H = (s) => crypto.createHash("sha256").update(s, "utf8").digest("hex");
  // run fn; a result must be text, anything else (or an exception) is reported
  const attempt = (fn) => {
    let value;
    try { value = fn(); } catch (e) { return { ok: false, reason: e && e.reason, name: e && e.name, msg: String(e && e.message) }; }
    return typeof value === "string" ? { ok: true, value } : { ok: false, reason: "not-a-string", name: "BadResult", msg: "result is " + typeof value + ", not text" };
  };
  const judge = (id, exp, r) => {
    if (exp.expect === "accept") {
      if (!r.ok) return bad(`${id}: expected ACCEPT, got rejection (${r.msg})`);
      if (exp.canonical !== undefined && r.value !== exp.canonical) bad(`${id}: canonical text differs: ${JSON.stringify(r.value).slice(0, 80)}`);
      if (exp.sha256 !== undefined && H(r.value) !== exp.sha256) bad(`${id}: sha256 differs`);
    } else if (exp.expect === "reject") {
      if (r.ok) return bad(`${id}: expected REJECT (${exp.reason}), but it was accepted as ${JSON.stringify(r.value).slice(0, 60)}`);
      if (r.name !== "QJCanonError" || r.reason !== exp.reason) bad(`${id}: expected reason "${exp.reason}", got ${r.name}/${r.reason} (${r.msg})`);
    } else bad(`${id}: unknown browser expectation ${exp.expect}`);
  };

  // 1. positive vectors (record vectors through canonDoc, manifest vectors through manifestText)
  const V = JSON.parse(fs.readFileSync(path.join(root, "tools", "canon-vectors.json"), "utf8")).vectors;
  if (V.length !== 20) bad(`canon-vectors.json has ${V.length} vectors, expected 20`);
  for (const v of V) {
    const r = attempt(() => ("input" in v ? Q.canonDoc(JSON.parse(JSON.stringify(v.input))) : Q.manifestText(JSON.parse(JSON.stringify(v.manifest_items)))));
    if (!r.ok) { bad(`${v.id}: positive vector rejected (${r.msg})`); continue; }
    if (r.value !== v.canonical) bad(`${v.id}: canonical text differs from the approved vector`);
    if (H(r.value) !== v.sha256) bad(`${v.id}: sha256 differs from the approved vector`);
  }

  // 2. JSON-text cases: JSON.parse the exact text, then canonDoc (or manifestText for kind "manifest")
  const J = JSON.parse(fs.readFileSync(path.join(root, "tools", "canon-negative-json.json"), "utf8")).cases;
  for (const c of J) {
    let val, parsed = true;
    try { val = JSON.parse(c.json); } catch (e) { parsed = false; }
    if (c.browser.expect === "reject_parse") { if (parsed) bad(`${c.id}: expected JSON.parse to refuse ${c.json}`); continue; }
    if (!parsed) { bad(`${c.id}: JSON text did not parse`); continue; }
    judge(c.id, c.browser, attempt(() => (c.kind === "manifest" ? Q.manifestText(val) : Q.canonDoc(val))));
  }
  // X83: every input order gives the same manifest text (H7)
  const x83 = J.find((c) => c.id === "X83");
  if (x83) {
    const items = JSON.parse(x83.json), outs = new Set();
    for (const p of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) { const r = attempt(() => Q.manifestText(p.map((i) => items[i]))); outs.add(r.ok ? r.value : "ERR"); }
    if (outs.size !== 1 || outs.has("ERR")) bad("X83: manifest text depends on input order");
  }

  // 3. JS-value cases
  vm.runInContext(fs.readFileSync(path.join(root, "tools", "canon-negative-js.js"), "utf8") + "\nthis.__cases = QJ_CANON_JS_CASES;", ctx, { filename: "canon-negative-js.js" });
  const S = ctx.__cases;
  for (const c of S) judge(c.id, c.browser, attempt(() => Q.canonDoc(c.make())));

  // 4. coverage and file shape
  const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  if (!same(J.map((c) => c.id), JSON_IDS)) bad("canon-negative-json.json IDs differ from the approved spec list");
  if (!same(J.filter((c) => c.kind === "manifest").map((c) => c.id), MANIFEST_IDS)) bad("manifest cases (kind manifest) differ from X80-X90");
  if (J.some((c) => c.kind !== undefined && c.kind !== "manifest")) bad("unknown case kind in canon-negative-json.json");
  if (!same(S.map((c) => c.id), JS_IDS)) bad("canon-negative-js.js IDs differ from the approved spec list");
  for (const c of J) if (!c.pg || !["accept", "reject", "reject_input"].includes(c.pg.expect) || (c.pg.expect === "reject" && !REASONS.includes(c.pg.reason))) bad(`${c.id}: missing or invalid PostgreSQL expectation`);
  for (const c of S) if ("pg" in c) bad(`${c.id}: JS-only case must not carry a PostgreSQL expectation`);
  for (const c of [...J, ...S]) if (c.browser.expect === "reject" && !REASONS.includes(c.browser.reason)) bad(`${c.id}: unknown reason ${c.browser.reason}`);
  if (!J.some((c) => c.id === "X01" && c.pg.expect === "reject" && c.pg.reason === "nfc")) bad("X01 (N4) must be rejected by PostgreSQL with reason nfc");

  const m = J.filter((c) => c.kind === "manifest").length;
  return { fails, summary: `20 positive vectors, ${J.length - m} JSON-text document cases, ${m} manifest cases, ${S.length} JS-value cases` };
}

if (require.main === module) {
  const i = process.argv.indexOf("--root");
  const root = i > 0 ? path.resolve(process.argv[i + 1]) : path.resolve(__dirname, "..");
  const r = checkCanon(root);
  console.log(r.fails.length ? "FAIL QJ-Canon browser check\n    " + r.fails.join("\n    ") : "PASS QJ-Canon browser check: " + r.summary);
  process.exitCode = r.fails.length ? 1 : 0;
}
module.exports = { checkCanon, loadCanon, JSON_IDS, JS_IDS, MANIFEST_IDS };
