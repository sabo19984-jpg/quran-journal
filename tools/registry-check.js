// Validates reflection-ids.js against the current Surah files. Used by release-check.js and reflection-ids.js.
// Errors are split into "structural" (the registry itself is malformed) and "content" (registry vs Surah files).
"use strict";
const { fpOf, pad3, prompts } = require("./qj-lib");

const ID_RE = /^(\d{3})-(q(\d{2})|own)$/;
const FP_RE = /^[0-9a-f]{64}$/;

// Returns { errors, structural, content, lossless }
function checkRegistry(D, reg) {
  const structural = [], content = [], lossless = [];
  const st = (n, m) => structural.push(`Surah ${n}: ${m}`);
  const ct = (n, m) => content.push(`Surah ${n}: ${m}`);
  if (!reg || reg.format !== 1 || !reg.surahs) {
    const e = ["reflection-ids.js missing or wrong format"];
    return { errors: e, structural: e, content, lossless };
  }
  const allIds = new Set();
  for (let n = 1; n <= 114; n++) {
    const S = reg.surahs[n];
    if (!S || !Array.isArray(S.e) || !Number.isInteger(S.n)) { st(n, "no registry block"); continue; }
    const qs = prompts(D, n);
    const fps = qs.map(fpOf);
    if (new Set(fps).size !== fps.length) ct(n, "two current questions have the same fingerprint");
    let maxQ = 0, own = 0;
    const posSeen = new Set(), activeByFp = new Map(), retiredFps = new Set();
    for (const e of S.e) {
      const m = String(e.i).match(ID_RE);
      if (!m || Number(m[1]) !== n) { st(n, `bad id ${e.i}`); continue; }
      if (allIds.has(e.i)) st(n, `duplicate id ${e.i}`);
      allIds.add(e.i);
      if (e.s !== "a" && e.s !== "r") st(n, `${e.i}: status must be a or r`);
      if (e.p !== null && !(Number.isInteger(e.p) && e.p >= 0)) st(n, `${e.i}: bad legacy position`);
      if (e.p !== null) { if (posSeen.has(e.p)) st(n, `legacy position ${e.p} used twice`); posSeen.add(e.p); }
      if (m[2] === "own") {
        own++;
        if (e.s !== "a") st(n, "own-notes box cannot be retired");
        if (e.f !== null) st(n, "own-notes box must have no fingerprint");
        continue;
      }
      maxQ = Math.max(maxQ, Number(m[3]));
      if (!FP_RE.test(e.f || "")) { st(n, `${e.i}: fingerprint must be 64 lowercase hex characters`); continue; }
      if (e.s === "a") {
        if (activeByFp.has(e.f)) st(n, `two active entries share a fingerprint (${e.i})`);
        activeByFp.set(e.f, e.i);
      } else {
        retiredFps.add(e.f);
        if (typeof e.t !== "string" || !e.t) st(n, `${e.i}: retired entry needs its last wording (t)`);
        else if (fpOf(e.t) !== e.f) st(n, `${e.i}: stored wording does not match its fingerprint`);
      }
    }
    if (own !== 1) st(n, `needs exactly one ${pad3(n)}-own entry (found ${own})`);
    const last = S.e[S.e.length - 1];
    if (!last || last.i !== `${pad3(n)}-own`) st(n, `the ${pad3(n)}-own entry must be the last entry`);
    if (!(S.n > maxQ)) st(n, `next number ${S.n} must be above every issued number (${maxQ})`);
    const frozenQ = S.e.filter((e) => !/-own$/.test(e.i) && e.p !== null).length;
    const ownE = S.e.find((e) => /-own$/.test(e.i));
    if (ownE && ownE.p !== null && ownE.p !== frozenQ) st(n, `own-notes legacy position ${ownE.p} should be ${frozenQ}`);
    if (frozenQ && [...Array(frozenQ).keys()].some((p) => !posSeen.has(p))) st(n, "frozen positions are not contiguous from 0");
    // bijection between current questions and ACTIVE entries (retired entries never match)
    const matched = new Set();
    fps.forEach((f, idx) => {
      if (activeByFp.has(f)) { matched.add(activeByFp.get(f)); return; }
      if (retiredFps.has(f)) ct(n, `question ${idx + 1} matches a RETIRED entry — use "reactivate", never a new ID`);
      else ct(n, `question ${idx + 1} has no registry entry — run "node tools/reflection-ids.js assign"`);
    });
    for (const [, id] of activeByFp) if (!matched.has(id)) ct(n, `active entry ${id} has no question — use "retire ${id}" or "reword ${id}"`);
    const layoutSame = S.e.every((e) => /-own$/.test(e.i) || (e.s === "a" && e.p !== null && fps[e.p] === e.f)) && qs.length === frozenQ;
    if (layoutSame) lossless.push(n);
  }
  return { errors: structural.concat(content), structural, content, lossless };
}

module.exports = { checkRegistry, ID_RE };
