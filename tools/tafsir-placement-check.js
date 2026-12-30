/* Checks how the tafsir of a section is placed beside its ayaat.
   Run: node tools/tafsir-placement-check.js
   It takes placeTafsir() out of app.js and tries it on every section of all 114 Surahs.
   The labels are read here a second time, in a different way, so one mistake cannot hide itself. */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, "..");

let fails = 0;
const check = (name, ok, more = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${more ? " — " + more : ""}`); };

const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
const block = app.split("/* tafsir-placement:start */")[1];
if (!block) { console.log("FAIL app.js has no tafsir-placement block"); process.exit(1); }
const { placeTafsir, TAFSIR_AS_IS, LESSON_AT_AYAH, LESSON_AT_END } = new Function(
  block.split("/* tafsir-placement:end */")[0] + "\nreturn { placeTafsir, TAFSIR_AS_IS, LESSON_AT_AYAH, LESSON_AT_END };")();

const data = {};
const ctx = vm.createContext({ registerSurah: (n, d) => { data[n] = d; } });
for (let i = 1; i <= 114; i++) vm.runInContext(fs.readFileSync(path.join(root, "surahs", String(i).padStart(3, "0") + ".js"), "utf8"), ctx);

// Second, separate reading of a label: walk the words instead of using one pattern.
function readLabel(text) {
  const words = text.split(" ");
  if (words[0] === "Ayat" || words[0] === "Ayaat") {
    const nums = [];
    for (let i = 1; i < words.length; i++) {
      if (words[i] === "aur" && /^\d+[:,]?$/.test(words[i + 1] || "")) continue;
      const w = words[i].replace(/[:,]$/, "");
      if (!/^\d+([–-]\d+)?$/.test(w)) break;
      nums.push(...w.split(/[–-]/).map(Number));
      if (/:$/.test(words[i])) break;
    }
    return nums.length ? [nums[0], nums[nums.length - 1]] : null;
  }
  const open = text.indexOf("(");
  const inside = open > 0 && open < 46 && !/[:—]/.test(text.slice(0, open)) ? text.slice(open + 1, text.indexOf(")", open)) : "";
  const w = inside.split(",")[0].split(" ");
  return (w[0] === "ayat" || w[0] === "ayaat") && w.length === 2 && /^\d+(–\d+)?$/.test(w[1])
    ? [Number(w[1].split("–")[0]), Number(w[1].split("–").pop())] : null;
}
const isLesson = (t) => /^(Amali sabaq|Ghaur|Zaati ghaur)\b/.test(t);
const lessonAt = (t) => { const a = [" Amali sabaq (istinbaat): ", " Ghaur (reflection): "].map((x) => t.indexOf(x)).filter((i) => i > 0); return a.length ? Math.min(...a) : -1; };

const n = { sections: 0, changed: 0, asIs: 0, points: 0, underOne: 0, afterRange: 0, bracket: 0, lessonsAtAyah: 0, lessonsBoxedAtEnd: 0, lessonsLeft: 0 };
const bad = { words: [], place: [], order: [], lessons: [], unnamed: [], single: [] };
const usedAsIs = new Set(), usedLesson = new Set();
const keyOf = (num, l) => `${num}:${l.from === l.to ? l.to : `${l.from}-${l.to}`}`;
let ayahOnly = 0;

for (const num of Object.keys(data).map(Number)) {
  if (!data[num].sections) { ayahOnly++; continue; }
  for (const sec of data[num].sections) {
    const at = `${num}:${sec.from}-${sec.to}`;
    n.sections++; n.points += sec.tafsir.length;
    const before = JSON.stringify(sec);
    const got = placeTafsir(num, sec);
    if (JSON.stringify(sec) !== before) bad.words.push(at + " (data changed)");
    const placed = [...got.after].flatMap(([ayah, groups]) => groups.flatMap((g) => g.points.map((text) => ({ ayah, from: g.from, to: g.to, text }))));
    if (placed.length) n.changed++;

    // Reviewed lessons, each in a box of its own: where it is shown, and the point it came from.
    const boxes = [
      ...[...got.after].flatMap(([ayah, groups]) => groups.flatMap((g) => g.lessons.map((text) => ({ ayah, from: g.from, to: g.to, text, list: LESSON_AT_AYAH })))),
      ...got.lessons.map((l) => ({ ...l, ayah: null, list: LESSON_AT_END }))
    ];
    for (const b of boxes) {
      const key = keyOf(num, b);
      const source = sec.tafsir.find((t) => { const l = readLabel(t); return l && l[0] === b.from && l[1] === b.to && t.endsWith(" " + b.text); });
      if (!b.list.has(key) || usedLesson.has(key) || !source || !isLesson(b.text) || (b.ayah !== null && b.ayah !== b.to)) bad.lessons.push(at + " " + key);
      usedLesson.add(key);
      if (b.ayah === null) n.lessonsBoxedAtEnd++; else n.lessonsAtAyah++;
    }

    // 1. Same words, once each: every point must be rebuilt from the pieces, with nothing left over.
    const pieces = [...placed.map((p) => p.text), ...got.rest, ...boxes.map((b) => b.text)];
    for (const t of sec.tafsir) {
      let i = pieces.indexOf(t);
      if (i >= 0) { pieces.splice(i, 1); continue; }
      const cut = lessonAt(t);
      const a = pieces.indexOf(t.slice(0, cut)), b = pieces.indexOf(t.slice(cut + 1));
      if (cut < 0 || a < 0 || b < 0) { bad.words.push(at + " " + t.slice(0, 40)); continue; }
      if (got.rest.includes(t.slice(cut + 1))) n.lessonsLeft++;
      for (const k of [a, b].sort((x, y) => y - x)) pieces.splice(k, 1);
    }
    if (pieces.length) bad.words.push(at + " extra piece");

    // 2. Every point is where its own label says, or at the end.
    const fixed = TAFSIR_AS_IS.has(`${num}:${sec.from}`) || sec.from === sec.to;
    if (TAFSIR_AS_IS.has(`${num}:${sec.from}`)) { usedAsIs.add(`${num}:${sec.from}`); n.asIs++; }
    if (fixed && (placed.length || JSON.stringify(got.rest) !== JSON.stringify(sec.tafsir))) bad.single.push(at);
    for (const p of placed) {
      const l = readLabel(p.text);
      if (!l || l[0] !== p.from || l[1] !== p.to || p.ayah !== p.to || p.from < sec.from || p.to > sec.to) bad.place.push(at + " " + p.text.slice(0, 40));
      if (!/^Ayaa?t /.test(p.text)) n.bracket++;
      if (p.from === p.to) n.underOne++; else n.afterRange++;
      if (lessonAt(p.text) > 0) bad.lessons.push(at + " lesson still inside tafsir: " + p.text.slice(0, 40));
    }
    if (!fixed) for (const t of got.rest) {
      const l = readLabel(t);
      if (l && !isLesson(t) && !(l[0] === sec.from && l[1] === sec.to)) bad.place.push(at + " left at end: " + t.slice(0, 40));
    }

    // 3. Points without an ayah number keep their order.
    const plain = (a) => a.filter((t) => !isLesson(t) && !readLabel(t));
    if (JSON.stringify(plain(got.rest)) !== JSON.stringify(plain(sec.tafsir))) bad.order.push(at);
    const whole = (a) => a.filter((t) => isLesson(t) && sec.tafsir.includes(t));
    if (JSON.stringify(whole(got.rest)) !== JSON.stringify(whole(sec.tafsir))) bad.order.push(at + " lessons");
  }
}

check("21 Surahs use ayah cards and are not touched", ayahOnly === 21);
check("Every word of every point is kept exactly once", !bad.words.length, bad.words.slice(0, 5).join(" | ") || `${n.points} points in ${n.sections} sections`);
check("Every moved point sits at the ayah it names", !bad.place.length, bad.place.slice(0, 5).join(" | ") || `${n.underOne} under one ayah, ${n.afterRange} after a range`);
check("Points without an ayah number stay at the end, in order", !bad.order.length, bad.order.slice(0, 5).join(" | "));
check("Sections with one ayah and the listed sections are unchanged", !bad.single.length, bad.single.slice(0, 5).join(" | ") || `${n.asIs} listed`);
check("Reviewed lessons are in their own boxes, never inside tafsir beside an ayah", !bad.lessons.length, bad.lessons.slice(0, 5).join(" | ") || `${n.lessonsAtAyah} at the ayah, ${n.lessonsBoxedAtEnd} in a box at the end, ${n.lessonsLeft} others stay at the end`);
check("Every listed section exists", usedAsIs.size === TAFSIR_AS_IS.size, [...TAFSIR_AS_IS].filter((k) => !usedAsIs.has(k)).join(" "));
check("Every listed lesson exists", LESSON_AT_AYAH.size === 22 && LESSON_AT_END.size === 13 && usedLesson.size === 35, [...LESSON_AT_AYAH, ...LESSON_AT_END].filter((k) => !usedLesson.has(k)).join(" "));
check("12 points name their ayah in brackets", n.bracket === 12, String(n.bracket));

// Made-up labels that must never be guessed.
const trial = (t) => placeTafsir(999, { from: 5, to: 9, tafsir: [t] });
for (const t of ["Ayat 2:255 (Ibn Kathir): x", "Ayat 12: x", "Ayaat 8–12: x", "Ayaat 7–6: x", "Ayaat 5 aur 8: x", "Ayat ke alfaaz se: x", "Ibn Kathir (ayat 7 ke tahat): x", "Kalimaat (ayat 2:37): x", "Amali sabaq (istinbaat): x (ayat 7)", "Ayaat 5–9: x"])
  check(`Stays at the end: "${t}"`, trial(t).after.size === 0 && trial(t).rest[0] === t && !trial(t).lessons.length);
check('Moves: "Ayat 7: x"', trial("Ayat 7: x").after.has(7));
check('Moves: "Ayat 6 aur 7 — x" after 7', trial("Ayat 6 aur 7 — x").after.has(7));

console.log(`Sections changed: ${n.changed} of ${n.sections}`);
console.log(fails ? `\n${fails} CHECK(S) FAILED` : "\nALL CHECKS PASSED");
process.exit(fails ? 1 : 0);
