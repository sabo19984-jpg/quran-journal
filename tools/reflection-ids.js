#!/usr/bin/env node
// Manage permanent reflection-question IDs. The ONLY writer of reflection-ids.js and of its history.
//   node tools/reflection-ids.js init                 create registry + snapshot anchor from the current files (fresh project only)
//   node tools/reflection-ids.js anchor               one-time: append the snapshot anchor to an existing history
//   node tools/reflection-ids.js assign               give new questions new IDs (numbers never reused)
//   node tools/reflection-ids.js reword <id>          same question, new wording: keep the ID, record new fingerprint
//   node tools/reflection-ids.js retire <id> --text "<last wording>"   question removed: entry kept as retired
//   node tools/reflection-ids.js reactivate <id>      the identical retired question is back: reuse ITS OWN id
//   node tools/reflection-ids.js check                validate registry + history only
// Every command accepts --root <dir> (used by the tests on a scratch copy).
// Mutating commands refuse to run on a broken history, and validate the new registry BEFORE writing anything.
"use strict";
const { fpOf, normQ, pad3, rootFrom, loadProject, prompts, readRegistry, writeRegistry } = require("./qj-lib");
const { checkRegistry } = require("./registry-check");
const { checkHistory, appendHistory, readHistory } = require("./registry-history");

const argv = process.argv.slice(2);
const cmd = argv[0], arg = argv[1] && !argv[1].startsWith("--") ? argv[1] : null;
const root = rootFrom(argv);
const die = (m) => { console.error("ERROR: " + m); process.exit(1); };
const D = loadProject(root);
let reg = readRegistry(root);
const qId = (n, k) => `${pad3(n)}-q${String(k).padStart(2, "0")}`;
const clone = (x) => JSON.parse(JSON.stringify(x));

function requireHealthyHistory() {
  const errs = checkHistory(root, reg);
  if (errs.length) die("registry history check failed — refusing to change anything:\n  " + errs.join("\n  "));
}
const findEntry = (id) => {
  const n = Number(String(id).slice(0, 3));
  const S = reg && reg.surahs[n];
  const e = S && S.e.find((x) => x.i === id);
  if (!e) die(`unknown id ${id}`);
  return { n, S, e };
};
const unmatchedQuestions = (n, S) => {
  const active = new Set(S.e.filter((e) => e.s === "a" && e.f).map((e) => e.f));
  return prompts(D, n).map((q, idx) => ({ q, idx, f: fpOf(q) })).filter((x) => !active.has(x.f));
};

// Validate the changed registry; write only if it is structurally sound and adds no new content problem.
function finish(before, op, rec) {
  const now = checkRegistry(D, reg);
  if (now.structural.length) die(`${op} would produce an invalid registry — nothing written:\n  ` + now.structural.join("\n  "));
  const old = new Set(before.content);
  const introduced = now.content.filter((m) => !old.has(m));
  if (introduced.length) die(`${op} would introduce new problems — nothing written:\n  ` + introduced.join("\n  "));
  appendHistory(root, { op, ...rec });
  writeRegistry(root, reg);
  const after = checkHistory(root, reg);
  if (after.length) die(`${op}: written, but the history check now fails:\n  ` + after.join("\n  "));
  console.log(`${op}: done. ${now.content.length ? now.content.length + " content problem(s) still to fix:\n  " + now.content.join("\n  ") : "Registry matches every Surah."}`);
}

const buildFromFiles = () => {
  const surahs = {};
  for (let n = 1; n <= 114; n++) {
    const qs = prompts(D, n), fps = qs.map(fpOf);
    if (new Set(fps).size !== fps.length) die(`Surah ${n}: duplicate questions — cannot assign IDs safely`);
    const e = qs.map((q, i) => ({ i: qId(n, i + 1), s: "a", f: fps[i], p: i }));
    e.push({ i: `${pad3(n)}-own`, s: "a", f: null, p: qs.length });
    surahs[n] = { n: qs.length + 1, e };
  }
  return surahs;
};

if (cmd === "init") {
  if (reg) die("reflection-ids.js already exists; init runs only once");
  reg = { format: 1, createdAt: new Date().toISOString().slice(0, 10), surahs: buildFromFiles() };
  const r = checkRegistry(D, reg);
  if (r.errors.length) die("new registry failed validation — nothing written:\n  " + r.errors.join("\n  "));
  const h = appendHistory(root, { op: "snapshot", surahs: reg.surahs });
  writeRegistry(root, reg);
  console.log(`init: ${Object.values(reg.surahs).reduce((a, S) => a + S.e.length, 0)} IDs written. Pin this GENESIS hash in tools/registry-history.js:\n  ${h}`);
} else if (!reg) {
  die("reflection-ids.js not found — run init first");
} else if (cmd === "anchor") {
  const h = readHistory(root);
  if (h.errors.length && !(h.errors.length === 1 && /missing|empty/.test(h.errors[0]))) die("history unreadable:\n  " + h.errors.join("\n  "));
  if (h.recs.some((r) => r && r.op === "snapshot")) die("history already has its snapshot anchor");
  if (h.recs.some((r) => r && r.op !== "init")) die("history has operations before an anchor — cannot anchor safely");
  const r = checkRegistry(D, reg);
  if (r.errors.length) die("registry must be fully valid before anchoring:\n  " + r.errors.join("\n  "));
  const hash = appendHistory(root, { op: "snapshot", surahs: reg.surahs });
  console.log(`anchor: snapshot of ${Object.values(reg.surahs).reduce((a, S) => a + S.e.length, 0)} IDs appended. Pin this GENESIS hash in tools/registry-history.js:\n  ${hash}`);
} else if (cmd === "check") {
  const r = checkRegistry(D, reg), h = checkHistory(root, reg);
  const all = r.errors.concat(h);
  console.log(all.length ? "FAIL\n  " + all.join("\n  ") : `OK — history verified; rollback lossless for ${r.lossless.length}/114 surahs`);
  process.exit(all.length ? 1 : 0);
} else {
  requireHealthyHistory();
  const before = checkRegistry(D, clone(reg));
  if (before.structural.length) die("registry is structurally invalid — fix it before changing anything:\n  " + before.structural.join("\n  "));
  if (cmd === "assign") {
    const items = [];
    for (let n = 1; n <= 114; n++) {
      const S = reg.surahs[n];
      const retired = new Map(S.e.filter((e) => e.s === "r").map((e) => [e.f, e.i]));
      for (const u of unmatchedQuestions(n, S)) {
        if (retired.has(u.f)) die(`Surah ${n} question ${u.idx + 1} is identical to retired ${retired.get(u.f)} — use "reactivate ${retired.get(u.f)}"`);
        if (S.n > 99) die(`Surah ${n}: question numbers exhausted`);
        const id = qId(n, S.n);
        S.e.splice(S.e.length - 1, 0, { i: id, s: "a", f: u.f, p: null }); // the own entry stays last
        S.n += 1;
        items.push({ id, f: u.f });
      }
    }
    if (!items.length) { console.log("assign: nothing to do"); process.exit(0); }
    finish(before, "assign", { items });
  } else if (cmd === "reword") {
    const { n, S, e } = findEntry(arg);
    if (e.s !== "a" || !e.f) die(`${arg} is not an active question`);
    if (prompts(D, n).some((q) => fpOf(q) === e.f)) die(`${arg}: its current wording is still present — nothing to reword`);
    const cand = unmatchedQuestions(n, S);
    if (cand.length !== 1) die(`${arg}: expected exactly one unmatched question in Surah ${n}, found ${cand.length} — reword them one at a time`);
    if (S.e.some((x) => x.s === "r" && x.f === cand[0].f)) die(`${arg}: the new wording equals a retired question — use reactivate instead`);
    const from = e.f; e.f = cand[0].f;
    finish(before, "reword", { id: arg, from, to: e.f });
  } else if (cmd === "retire") {
    const { n, e } = findEntry(arg);
    if (/-own$/.test(arg)) die("the own-notes box cannot be retired");
    if (e.s !== "a") die(`${arg} is already retired`);
    if (prompts(D, n).some((q) => fpOf(q) === e.f)) die(`${arg}: the question is still in the Surah file — remove it first`);
    const wording = argv.includes("--text") ? argv[argv.indexOf("--text") + 1] : null;
    if (!wording) die(`retire needs --text "<last wording of the question>" (shown with its unmatched notes)`);
    if (fpOf(wording) !== e.f) die(`${arg}: --text does not match the recorded fingerprint`);
    e.s = "r"; e.t = normQ(wording);
    finish(before, "retire", { id: arg, t: e.t });
  } else if (cmd === "reactivate") {
    const { n, e } = findEntry(arg);
    if (e.s !== "r") die(`${arg} is not retired`);
    if (!prompts(D, n).some((q) => fpOf(q) === e.f)) die(`${arg}: no current question has exactly its recorded wording — restore it unchanged (reword afterwards if needed)`);
    e.s = "a"; delete e.t;
    finish(before, "reactivate", { id: arg });
  } else {
    die("usage: init | anchor | assign | reword <id> | retire <id> --text \"…\" | reactivate <id> | check   [--root <dir>]");
  }
}
