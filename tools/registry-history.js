// Append-only, hash-chained history of the reflection-ID registry (tools/reflection-ids.history.jsonl).
// Every line is one JSON record; each record's "prev" is the SHA-256 of the previous line's exact text.
// A "snapshot" record anchors every ID issued so far; its line hash is pinned in GENESIS below, so a
// rewritten history is detected even if the chain is recomputed. Replaying the history from that anchor
// must reproduce reflection-ids.js exactly — otherwise release-check fails.
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");

const HIST_REL = path.join("tools", "reflection-ids.history.jsonl");
// SHA-256 of the snapshot line (set once when the anchor was written; never change it).
const GENESIS = "39116ece3ed8a738b0391ab559939262ca473a22f570ac77fc91ca20d1cfb538"; // anchor written 2026-12-01

const sha = (s) => crypto.createHash("sha256").update(s, "utf8").digest("hex");
const ENTRY_KEYS = ["i", "s", "f", "p", "t"];
const normEntry = (e) => { const o = {}; for (const k of ENTRY_KEYS) if (e[k] !== undefined) o[k] = e[k]; return o; };
const normSurah = (S) => JSON.stringify({ n: S.n, e: S.e.map(normEntry) });

function readHistory(root) {
  const f = path.join(root, HIST_REL);
  if (!fs.existsSync(f)) return { errors: [`registry history missing (${HIST_REL})`], lines: [], recs: [] };
  const raw = fs.readFileSync(f, "utf8");
  const errors = [];
  if (!raw.length) return { errors: ["registry history is empty"], lines: [], recs: [] };
  if (!raw.endsWith("\n")) errors.push("registry history does not end with a newline (partial write?)");
  const lines = raw.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  const recs = [];
  lines.forEach((line, i) => {
    let r;
    try { r = JSON.parse(line); } catch (e) { errors.push(`history line ${i + 1}: not valid JSON`); r = null; }
    if (r && (typeof r !== "object" || typeof r.op !== "string")) { errors.push(`history line ${i + 1}: no op`); r = null; }
    if (r && i > 0 && r.prev !== sha(lines[i - 1])) errors.push(`history line ${i + 1}: hash chain broken (edited, removed or reordered line)`);
    if (r && i === 0 && r.prev != null) errors.push("history line 1: first record must not have prev");
    recs.push(r);
  });
  return { errors, lines, recs };
}

// Rebuild the registry state from the snapshot anchor and the operations after it.
function replay(h) {
  const errors = [];
  const at = h.recs.findIndex((r) => r && r.op === "snapshot");
  if (at < 0) return { errors: ["registry history has no snapshot anchor"], state: null };
  if (h.recs.filter((r) => r && r.op === "snapshot").length !== 1) errors.push("registry history has more than one snapshot");
  if (GENESIS === null) errors.push("GENESIS hash not pinned in tools/registry-history.js");
  else if (sha(h.lines[at]) !== GENESIS) errors.push("snapshot anchor does not match the pinned GENESIS hash (history rewritten)");
  for (let i = 0; i < at; i++) if (h.recs[i] && h.recs[i].op !== "init") errors.push(`history line ${i + 1}: only "init" may precede the snapshot`);
  const state = JSON.parse(JSON.stringify(h.recs[at].surahs || {}));
  const find = (id) => {
    const n = Number(String(id).slice(0, 3)), S = state[n];
    const e = S && S.e.find((x) => x.i === id);
    return { n, S, e };
  };
  for (let i = at + 1; i < h.recs.length; i++) {
    const r = h.recs[i], where = `history line ${i + 1} (${r && r.op})`;
    if (!r) continue;
    if (r.op === "assign") {
      for (const it of r.items || []) {
        const n = Number(String(it.id).slice(0, 3)), S = state[n];
        if (!S || S.e.some((x) => x.i === it.id)) { errors.push(`${where}: cannot assign ${it.id}`); continue; }
        S.e.splice(S.e.length - 1, 0, { i: it.id, s: "a", f: it.f, p: null });
        S.n = Math.max(S.n, Number(it.id.slice(-2)) + 1);
      }
    } else if (r.op === "reword") {
      const { e } = find(r.id);
      if (!e || e.f !== r.from) { errors.push(`${where}: does not match the previous fingerprint`); continue; }
      e.f = r.to;
    } else if (r.op === "retire") {
      const { e } = find(r.id);
      if (!e || e.s !== "a" || typeof r.t !== "string") { errors.push(`${where}: invalid retire`); continue; }
      e.s = "r"; e.t = r.t;
    } else if (r.op === "reactivate") {
      const { e } = find(r.id);
      if (!e || e.s !== "r") { errors.push(`${where}: invalid reactivate`); continue; }
      e.s = "a"; delete e.t;
    } else errors.push(`${where}: unknown operation`);
  }
  return { errors, state };
}

// Errors if the history is missing, broken, rewritten, or does not reproduce the registry exactly.
function checkHistory(root, reg) {
  const h = readHistory(root);
  if (h.errors.length) return h.errors;
  const r = replay(h);
  const errors = r.errors.slice();
  if (!r.state || !reg) return errors;
  for (let n = 1; n <= 114; n++) {
    const a = r.state[n], b = reg.surahs[n];
    if (!a || !b) { errors.push(`Surah ${n}: missing in ${a ? "registry" : "history"}`); continue; }
    if (normSurah(a) !== normSurah(b)) errors.push(`Surah ${n}: reflection-ids.js differs from its recorded history (edited by hand?)`);
  }
  return errors;
}

function appendHistory(root, rec) {
  const f = path.join(root, HIST_REL);
  const h = fs.existsSync(f) ? readHistory(root) : { lines: [], errors: [] };
  const prev = h.lines.length ? sha(h.lines[h.lines.length - 1]) : null;
  const line = JSON.stringify({ at: new Date().toISOString(), ...rec, prev });
  fs.appendFileSync(f, line + "\n", "utf8");
  return sha(line);
}

module.exports = { readHistory, replay, checkHistory, appendHistory, normSurah, HIST_REL, sha };
