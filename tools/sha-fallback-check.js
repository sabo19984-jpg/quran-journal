// Verifies the SHA-256 fallback that app.js uses when Web Crypto is unavailable (plain HTTP / file).
// The functions are extracted from app.js itself, so this tests exactly the code the browser runs.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");
const { fpOf, normQ, prompts } = require("./qj-lib");

function loadFallback(root) {
  const src = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const grab = (re, what) => { const m = src.match(re); if (!m) throw Error(`app.js: ${what} not found`); return m[0]; };
  const code = [
    grab(/function utf8Bytes\(str\) \{[\s\S]*?\n  \}/, "utf8Bytes"),
    grab(/const SHA_K = new Uint32Array\(\[[\s\S]*?\]\);/, "SHA_K"),
    grab(/function sha256Fallback\(bytes\) \{[\s\S]*?\n  \}/, "sha256Fallback"),
  ].join("\n");
  const ctx = { Uint8Array, Uint32Array, DataView, Math, String }; vm.createContext(ctx);
  vm.runInContext(code + "\nthis.utf8Bytes = utf8Bytes; this.sha = (s) => sha256Fallback(utf8Bytes(s));", ctx);
  return ctx;
}

// Returns a list of failures (empty = pass) and a summary.
function checkFallback(root, D, reg) {
  const fails = [];
  let ctx;
  try { ctx = loadFallback(root); } catch (e) { return { fails: [e.message], summary: "" }; }
  // 1. canonical test vectors
  const vec = JSON.parse(fs.readFileSync(path.join(root, "tools", "canon-vectors.json"), "utf8")).vectors;
  for (const v of vec) if (ctx.sha(v.canonical) !== v.sha256) fails.push(`vector ${v.id}: fallback ${ctx.sha(v.canonical)} != ${v.sha256}`);
  // 2. every active question fingerprint in the registry
  let qn = 0;
  if (D && reg) for (let n = 1; n <= 114; n++) {
    const active = new Set(reg.surahs[n].e.filter((e) => e.s === "a" && e.f).map((e) => e.f));
    for (const q of prompts(D, n)) { qn++; const h = ctx.sha(normQ(q)); if (h !== fpOf(q) || !active.has(h)) fails.push(`Surah ${n}: fallback fingerprint mismatch`); }
  }
  // 3. 2000 deterministic pseudo-random strings (ASCII, Arabic, astral, lone surrogates, block-boundary lengths)
  let seed = 20261201;
  const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed % n; };
  const pools = [[0x20, 0x7e], [0x600, 0x6ff], [0x1f300, 0x1f64f], [0xd800, 0xdfff], [0x0, 0x1f], [0x80, 0x7ff]];
  for (let i = 0; i < 2000; i++) {
    const len = i < 130 ? i : rnd(300);
    let s = "";
    for (let j = 0; j < len; j++) { const [a, b] = pools[rnd(pools.length)]; const cp = a + rnd(b - a + 1); s += cp > 0xffff ? String.fromCodePoint(cp) : String.fromCharCode(cp); }
    const want = crypto.createHash("sha256").update(Buffer.from(s, "utf8")).digest("hex"); // Buffer also maps lone surrogates to U+FFFD
    if (Buffer.compare(Buffer.from(ctx.utf8Bytes(s)), Buffer.from(s, "utf8")) !== 0) { fails.push(`random ${i}: UTF-8 bytes differ`); break; }
    if (ctx.sha(s) !== want) { fails.push(`random ${i}: hash differs`); break; }
  }
  return { fails, summary: `${vec.length} vectors, ${qn} question fingerprints, 2000 random strings` };
}

module.exports = { checkFallback, loadFallback };

if (require.main === module) {
  const { rootFrom, loadProject, readRegistry } = require("./qj-lib");
  const root = rootFrom(process.argv.slice(2));
  const r = checkFallback(root, loadProject(root), readRegistry(root));
  console.log(r.fails.length ? "FAIL\n  " + r.fails.join("\n  ") : "PASS SHA-256 fallback: " + r.summary);
  process.exit(r.fails.length ? 1 : 0);
}
