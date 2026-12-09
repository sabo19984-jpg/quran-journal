#!/usr/bin/env node
// Release gate (also intended as the Cloudflare Pages build command). Exit code 1 = do not deploy.
// Portable: needs only Node and the project files (no backups, no network).
"use strict";
const fs = require("fs"), path = require("path");
const { rootFrom, loadProject, readRegistry, pad3 } = require("./qj-lib");
const { checkRegistry } = require("./registry-check");
const { checkHistory } = require("./registry-history");
const { checkFallback } = require("./sha-fallback-check");
const { checkCanon } = require("./canon-check");

const root = rootFrom(process.argv.slice(2));
const out = []; let fails = 0;
const ok = (c, m) => { out.push((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };

let D;
try { D = loadProject(root, { arabic: true }); } catch (e) { console.log("FAIL could not load project: " + e.message); process.exit(1); }

// --- content structure ---
ok(D.SURAH_LIST.length === 114 && D.SURAH_LIST.every((s, i) => s.number === i + 1), "SURAH_LIST has 114 surahs in order");
ok(Object.keys(D.SURAH_CONTENT).length === 114, "all 114 surah files register");
let total = 0; const bad = [];
for (const s of D.SURAH_LIST) {
  const n = s.number, ar = (D.QURAN_AR && D.QURAN_AR[n]) || [], c = D.SURAH_CONTENT[n];
  total += ar.length;
  if (ar.length !== s.verses) bad.push(`${n}: Arabic ${ar.length} vs list ${s.verses}`);
  if (ar.some((t) => !t || !String(t).trim())) bad.push(`${n}: empty Arabic ayah`);
  if (c.sections) {
    let next = 1;
    for (const sec of c.sections) {
      if (sec.from !== next) bad.push(`${n}: section starts ${sec.from}, expected ${next}`);
      if (!sec.translations || sec.translations.length !== sec.to - sec.from + 1) bad.push(`${n}:${sec.from} translation count`);
      next = sec.to + 1;
    }
    if (next !== s.verses + 1) bad.push(`${n}: sections cover to ${next - 1}`);
  } else if (!c.ayahs || c.ayahs.length !== s.verses) bad.push(`${n}: ayah cards ${c.ayahs && c.ayahs.length}`);
  if (!Array.isArray(c.reflectionPrompts) || c.reflectionPrompts.some((q) => typeof q !== "string" || !q.trim())) bad.push(`${n}: reflection questions must be non-empty strings`);
}
ok(total === 6236, `Arabic ayat total ${total}`);
ok(bad.length === 0, "verse counts, coverage and translation counts" + (bad.length ? " — " + bad.slice(0, 15).join("; ") : ""));
const SAJ = ["7:206", "13:15", "16:50", "17:109", "19:58", "22:18", "22:77", "25:60", "27:26", "32:15", "38:24", "41:38", "53:62", "84:21", "96:19"];
ok(D.QURAN_SAJDA && SAJ.every((k) => D.QURAN_SAJDA.includes(k)), "15 sajdah positions");
ok(D.PARA_LIST.length === 30 && D.PARA_LIST.every((p, i) => p.number === i + 1 && D.QURAN_AR[+p.start.split(":")[0]][+p.start.split(":")[1] - 1]), "30 Para starts point to real ayat");

// --- inline sunnah.com citations (strict for 1–20; 21–114 reported only) ---
const loose = [], strict = [];
for (let n = 1; n <= 114; n++) {
  const c = D.SURAH_CONTENT[n];
  const refTxt = JSON.stringify(c.references || []);
  const body = JSON.stringify({ ...c, references: undefined });
  const re = /\[sunnah\.com: ([^\]—]+?)(?: —[^\]]*)?\]/g; let m;
  const miss = [];
  while ((m = re.exec(body))) for (const num of m[1].match(/\d+[a-z]?/g) || []) if (!new RegExp("[:/ ]" + num + "(?![0-9a-z])").test(refTxt)) miss.push(num);
  if (miss.length) (n <= 20 ? strict.push(`${n}: ${miss.join(",")}`) : loose.push(n));
}
ok(strict.length === 0, "001–020: every cited sunnah.com number has a reference entry" + (strict.length ? " — " + strict.join("; ") : ""));
if (loose.length) out.push(`INFO 021–114 multi-number citations without their own link (unchanged files): ${loose.join(", ")}`);

// --- reflection-question IDs ---
const reg = readRegistry(root);
const r = checkRegistry(D, reg);
ok(r.errors.length === 0, "reflection-question ID registry matches every Surah" + (r.errors.length ? "\n    " + r.errors.join("\n    ") : ""));
if (reg) {
  const n = Object.values(reg.surahs).reduce((a, S) => a + S.e.length, 0);
  out.push(`INFO registry entries: ${n}; rollback to the pre-ID app is lossless for ${r.lossless.length}/114 surahs` +
    (r.lossless.length < 114 ? " (not lossless: " + [...Array(114).keys()].map((i) => i + 1).filter((x) => !r.lossless.includes(x)).join(",") + ")" : ""));
}
const fb = checkFallback(root, D, reg);
ok(fb.fails.length === 0, "app.js SHA-256 fallback matches " + (fb.summary || "test data") + (fb.fails.length ? "\n    " + fb.fails.slice(0, 10).join("\n    ") : ""));

const cc = checkCanon(root);
ok(cc.fails.length === 0, "QJ-Canon v1 browser implementation (qj-canon.js): " + (cc.summary || "test data") + (cc.fails.length ? "\n    " + cc.fails.slice(0, 10).join("\n    ") : ""));

const hErr = checkHistory(root, reg);
ok(hErr.length === 0, "registry history present, hash chain intact, anchor matches GENESIS, replay reproduces reflection-ids.js" + (hErr.length ? "\n    " + hErr.join("\n    ") : ""));

// index.html must load each data file exactly once, in dependency order (registry before app.js)
const html = fs.existsSync(path.join(root, "index.html")) ? fs.readFileSync(path.join(root, "index.html"), "utf8") : "";
const scripts = [...html.matchAll(/<script\s+src="([^"]+)"\s*><\/script>/g)].map((m) => m[1]);
const ORDER = ["quran-arabic.js", "quran-arabic-21-77.js", "quran-arabic-1-20.js", "surahs-data.js", "reflection-ids.js", "app.js"];
const pos = ORDER.map((s) => scripts.indexOf(s));
ok(ORDER.every((s) => scripts.filter((x) => x === s).length === 1) && pos.every((p, i) => p >= 0 && (i === 0 || p > pos[i - 1])),
  "index.html loads " + ORDER.join(" → ") + " exactly once, in this order" + (scripts.length ? " (found: " + scripts.join(", ") + ")" : ""));

out.push(`SUMMARY ${out.filter((l) => l.startsWith("PASS")).length} passed, ${fails} failed`);
console.log(out.join("\n"));
process.exit(fails ? 1 : 0);
