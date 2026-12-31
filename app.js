/* =========================================================
   Juz Amma Journal — App logic (Vanilla JS)
   Depends on: QURAN_AR, QURAN_SAJDA (quran-arabic.js)
               SURAH_LIST, SURAH_STATUS, SURAH_CONTENT, registerSurah (surahs-data.js)
   Surah notes are lazy-loaded from surahs/NNN.js.
   ========================================================= */
(function () {
  "use strict";

  /* ---------- Storage (safe wrappers) ---------- */
  const PREFIX = "qj:";
  const KEY = {
    done: "qj:completed",
    last: "qj:lastSurah",
    bookmarks: "qj:bookmarks",
    filter: "qj:filter",
    note: (surah, i) => `qj:note:${surah}:${i}`,       // pre-ID positional key (kept current for safe rollback)
    note2: (surah, id) => `qj:note2:${surah}:${id}`,   // notes by permanent question ID (reflection-ids.js)
    migrated: "qjsync:notesMigrated",
    mirror: "qjsync:legacyMirror"
  };
  const NOTE_KEY_RE = /^qj:note:(\d{1,3}):\d{1,3}$/;
  const LEGACY_NOTE_RE = /^qj:note:(\d{1,3}):(\d{1,3})$/;
  const NOTE2_RE = /^qj:note2:(\d{1,3}):([0-9a-z][0-9a-z~-]{0,39})$/;
  const NOTE_ID_RE = /^(\d{3})-(q\d{2}|own)$/;
  const BOOKMARK_RE = /^\d{1,3}:\d{1,3}$/; // surah 1–114, ayah numbers up to 286 (Surah 2)

  const store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem(key);
        return v === null ? fallback : v;
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, value); return true; }
      catch (e) { return false; }
    },
    remove(key) {
      try { localStorage.removeItem(key); return true; }
      catch (e) { return false; }
    },
    keys() {
      const out = [];
      try {
        for (let i = 0; i < localStorage.length; i++) out.push(localStorage.key(i));
      } catch (e) { /* storage unavailable */ }
      return out;
    }
  };

  function readJSONSet(key, filter) {
    try {
      const arr = JSON.parse(store.get(key, "[]"));
      return new Set(Array.isArray(arr) ? arr.filter(filter) : []);
    } catch (e) { return new Set(); }
  }

  const getCompleted = () => readJSONSet(KEY.done, Number.isInteger);
  const setCompleted = (set) => store.set(KEY.done, JSON.stringify([...set].sort((a, b) => a - b)));
  const getBookmarks = () => readJSONSet(KEY.bookmarks, (x) => typeof x === "string" && BOOKMARK_RE.test(x));
  const setBookmarks = (set) => store.set(KEY.bookmarks, JSON.stringify([...set].sort(byRef)));

  function byRef(a, b) {
    const [s1, a1] = a.split(":").map(Number);
    const [s2, a2] = b.split(":").map(Number);
    return s1 - s2 || a1 - a2;
  }

  /* Which surahs have at least one non-empty saved note */
  function surahsWithNotes() {
    const out = new Set();
    const re = legacyMode ? NOTE_KEY_RE : NOTE2_RE;
    store.keys().forEach((k) => {
      const m = k && k.match(re);
      if (m && store.get(k, "").trim()) out.add(Number(m[1]));
    });
    return out;
  }

  /* ---------- Reflection-question IDs (reflection-ids.js) ----------
     Notes are stored by permanent question ID. A question is matched to its ID by the SHA-256 of its
     NFC, whitespace-normalised text, within its own Surah, against ACTIVE registry entries only.
     Anything ambiguous makes that Surah's notes read-only — nothing is ever guessed. */
  const REG = typeof REFLECTION_IDS === "object" && REFLECTION_IDS && REFLECTION_IDS.format === 1 ? REFLECTION_IDS : null;
  const regEntries = (s) => (REG && REG.surahs[s] && REG.surahs[s].e) || [];
  const entryById = (id) => {
    const m = String(id).match(NOTE_ID_RE);
    return m ? regEntries(Number(m[1])).find((e) => e.i === id) || null : null;
  };
  const entryByPos = (s, p) => regEntries(s).find((e) => e.p === p) || null;
  const normQ = (t) => String(t).normalize("NFC").trim().replace(/\s+/g, " ");
  // SHA-256 of a string's UTF-8 bytes. Web Crypto is used where the browser allows it (HTTPS / localhost);
  // otherwise the built-in implementation below gives the identical result (release-check verifies it against
  // tools/canon-vectors.json and all registry fingerprints), so notes keep working over plain HTTP or from a file.
  function utf8Bytes(str) {
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        const d = str.charCodeAt(i + 1);
        if (d >= 0xdc00 && d <= 0xdfff) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
        else c = 0xfffd;
      } else if (c >= 0xd800 && c <= 0xdfff) c = 0xfffd;
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
  }
  const SHA_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);
  function sha256Fallback(bytes) {
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const len = bytes.length, total = ((len + 9 + 63) >> 6) << 6;
    const msg = new Uint8Array(total);
    msg.set(bytes);
    msg[len] = 0x80;
    const dv = new DataView(msg.buffer);
    dv.setUint32(total - 8, Math.floor(len / 0x20000000));
    dv.setUint32(total - 4, (len << 3) >>> 0);
    const w = new Uint32Array(64);
    for (let off = 0; off < total; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
      for (let i = 16; i < 64; i++) {
        const x = w[i - 15], y = w[i - 2];
        const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
        const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const t1 = (h + S1 + ((e & f) ^ (~e & g)) + SHA_K[i] + w[i]) | 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
  }
  const subtleOK = !!(window.isSecureContext && window.crypto && window.crypto.subtle);
  async function sha256hex(text) {
    const bytes = utf8Bytes(text);
    if (subtleOK) {
      try {
        const buf = await crypto.subtle.digest("SHA-256", bytes);
        return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
      } catch (e) { /* fall through to the built-in implementation */ }
    }
    return sha256Fallback(bytes);
  }
  // Fast non-cryptographic hash, only used to notice that an older app version edited a legacy key.
  function quickHash(str) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  }
  function readMirror() {
    try { const o = JSON.parse(store.get(KEY.mirror, "{}")); return o && typeof o === "object" ? o : {}; }
    catch (e) { return {}; }
  }

  async function resolveIds(num, prompts) {
    if (!REG) return { ok: false, why: "question-ID registry load nahi hua" };
    const fps = await Promise.all(prompts.map((p) => sha256hex(normQ(p))));
    const entries = regEntries(num);
    const active = new Map();
    for (const e of entries) {
      if (e.s !== "a" || !e.f) continue;
      if (active.has(e.f)) return { ok: false, why: "registry mein do active sawaal ek jaise hain" };
      active.set(e.f, e);
    }
    const own = entries.find((e) => /-own$/.test(e.i));
    if (!own) return { ok: false, why: "own-notes ID registry mein nahi" };
    if (new Set(fps).size !== fps.length) return { ok: false, why: "page par do sawaal ek jaise hain" };
    const ids = [], used = new Set();
    for (let i = 0; i < fps.length; i++) {
      const e = active.get(fps[i]);
      if (!e) return { ok: false, why: `sawaal ${i + 1} ki registry entry nahi mili` };
      used.add(e.i);
      ids.push(e.i);
    }
    if (used.size !== active.size) return { ok: false, why: "registry ka koi active sawaal page par nahi mila" };
    ids.push(own.i);
    return { ok: true, ids };
  }

  // Keep a text that must not be lost as a separate note ("~old" older app version, "~tab" another tab/window,
  // "~prev" text replaced by an import). Such copies appear under "Unmatched notes".
  function keepCopy(num, id, tag, text) {
    const k = KEY.note2(num, `${id}~${tag}${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`);
    return store.set(k, text);
  }
  function noteCopiesKept(num, n) {
    toast(`${n} edit doosri jagah (doosra tab ya purana app version) se mili — "Unmatched notes" mein mehfooz hai`);
    if (current === num) setTimeout(() => renderUnmatched(num), 0);
  }

  // Save a note by ID, never silently overwriting text this tab has not seen:
  //  - base = the text this note box last loaded or saved; if the stored note differs from it (another tab or
  //    window saved meanwhile), that text is kept as a "~tab" copy first;
  //  - if the pre-ID positional key was changed by an older app version (its hash differs from our mirror),
  //    that text is kept as an "~old" copy first.
  // The positional key is written only for active questions of THIS Surah (an ID always belongs to its own Surah).
  function writeNote(num, id, value, base) {
    const idm = String(id).match(NOTE_ID_RE);
    if (!idm || Number(idm[1]) !== num) return false;
    const idKey = KEY.note2(num, id);
    const cur = store.get(idKey, "");
    let copies = 0;
    if (base !== undefined && cur !== base && cur !== value && cur.trim()) {
      if (!keepCopy(num, id, "tab", cur)) return false;
      copies++;
    }
    const e = entryById(id);
    const lk = e && e.s === "a" && Number.isInteger(e.p) ? KEY.note(num, e.p) : null;
    const mirror = lk ? readMirror() : null;
    if (lk) {
      const lv = store.get(lk, null);
      const ours = lv === null || (mirror[lk] !== undefined ? quickHash(lv) === mirror[lk] : lv === cur || lv === "");
      if (!ours && lv !== value && lv !== cur && lv.trim()) {
        if (!keepCopy(num, id, "old", lv)) return false;
        copies++;
      }
    }
    if (!store.set(idKey, value)) return false;
    if (lk && store.set(lk, value)) {
      mirror[lk] = quickHash(value);
      store.set(KEY.mirror, JSON.stringify(mirror));
    }
    if (copies) noteCopiesKept(num, copies);
    return true;
  }

  // One-time move of positional notes to ID keys. All-or-nothing; stops instead of guessing.
  function migrateNotes() {
    if (store.get(KEY.migrated, "") === "1") return { done: true, moved: 0 };
    if (!REG) return { done: false, why: "question-ID registry load nahi hua" };
    const valid = new Set(SURAH_LIST.map((s) => s.number));
    const plan = [];
    for (const k of store.keys()) {
      const m = k && k.match(LEGACY_NOTE_RE);
      if (!m) continue;
      const s = Number(m[1]), p = Number(m[2]);
      if (!valid.has(s)) return { done: false, why: `${k}: ghalat surah number` };
      const e = entryByPos(s, p);
      if (!e) return { done: false, why: `${k}: is position ki registry entry nahi` };
      plan.push({ from: k, to: KEY.note2(s, e.i), value: store.get(k, "") });
    }
    if (new Set(plan.map((x) => x.to)).size !== plan.length) return { done: false, why: "do purani notes ek hi ID par ja rahi thin" };
    for (const x of plan) {
      const cur = store.get(x.to, null);
      if (cur !== null && cur !== x.value) return { done: false, why: `${x.to} pehle se alag text ke saath maujood hai` };
    }
    const created = [];
    for (const x of plan) {
      const existed = store.get(x.to, null) !== null;
      if (!store.set(x.to, x.value)) { created.forEach((k) => store.remove(k)); return { done: false, why: "storage mein likh nahi saka" }; }
      if (!existed) created.push(x.to);
    }
    if (!plan.every((x) => store.get(x.to, null) === x.value)) {
      created.forEach((k) => store.remove(k));
      return { done: false, why: "migration ki tasdeeq nakaam" };
    }
    const mirror = {};
    plan.forEach((x) => { mirror[x.from] = quickHash(x.value); });
    store.set(KEY.mirror, JSON.stringify(mirror));
    store.set(KEY.migrated, "1");
    return { done: true, moved: plan.length };
  }

  // After a rollback to an older app and back: adopt legacy-key edits that older app made.
  // If both the legacy key and the ID key changed, keep both (the older edit appears under "Unmatched notes").
  function reconcileKey(k, mirror) {
    const m = k && k.match(LEGACY_NOTE_RE);
    if (!m) return null;
    const s = Number(m[1]), p = Number(m[2]);
    const v = store.get(k, null);
    if (v === null) return null;
    const h = quickHash(v);
    if (mirror[k] === h) return null;
    const e = entryByPos(s, p);
    if (!e) return null; // cannot be mapped safely: leave untouched
    const idKey = KEY.note2(s, e.i), idVal = store.get(idKey, "");
    let result = "synced";
    if (idVal !== v) {
      const idUnchanged = mirror[k] === undefined ? idVal === "" : quickHash(idVal) === mirror[k];
      if (idUnchanged) { if (!store.set(idKey, v)) return null; result = "adopted"; }
      else { if (!keepCopy(s, e.i, "old", v)) return null; result = "kept"; }
    }
    mirror[k] = h;
    return result;
  }
  function reconcileLegacy() {
    const mirror = readMirror();
    let adopted = 0, keptBoth = 0;
    for (const k of store.keys()) {
      const r = reconcileKey(k, mirror);
      if (r === "adopted") adopted++;
      else if (r === "kept") keptBoth++;
    }
    store.set(KEY.mirror, JSON.stringify(mirror));
    return { adopted, keptBoth };
  }

  /* ---------- Helpers ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);

  function esc(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
  const toArabicNum = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);
  const pad3 = (n) => String(n).padStart(3, "0");
  const BISMILLAH = "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ";
  const statusOf = (n) => (typeof SURAH_STATUS === "object" && SURAH_STATUS[n]) || null;

  /* ---------- Para (Juz) helpers — PARA_LIST lives in surahs-data.js ---------- */
  const PARAS = typeof PARA_LIST !== "undefined" ? PARA_LIST : [];
  const paraStartAt = (num, n) => PARAS.find((p) => p.start === `${num}:${n}`);
  const parasStartingIn = (num) => PARAS.filter((p) => Number(p.start.split(":")[0]) === num);
  const paraLabel = (meta) => {
    const j = meta.juz || [30, 30];
    return j[0] === j[1] ? `Para ${j[0]}` : `Para ${j[0]}–${j[1]}`;
  };
  const paraLink = (p) => {
    const [s, a] = p.start.split(":");
    return a === "1" ? `#/surah/${s}` : `#/surah/${s}/${a}`;
  };

  const ICON = {
    check: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    print: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V3h12v6"/><rect x="6" y="14" width="12" height="7" rx="1"/><path d="M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2"/></svg>',
    bulb: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z"/></svg>',
    pen: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    penSm: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    clock: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    copy: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>',
    bookmark: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
    bookmarkSm: '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
    book: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/></svg>',
    warn: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>'
  };

  /* ---------- State ---------- */
  const TOTAL = SURAH_LIST.length;
  let completed = getCompleted();
  let bookmarks = getBookmarks();
  let current = null;
  let renderToken = 0;
  let filter = store.get(KEY.filter, "all");
  // The old saved value "ready" (every Surah) is no longer a filter, so it falls back to "all" once.
  if (!["all", "notes", "done", "bookmarks"].includes(filter)) filter = "all";
  const migration = migrateNotes();
  const legacyMode = !migration.done; // migration stopped: keep the old positional keys, change nothing
  const reconcile = legacyMode ? { adopted: 0, keptBoth: 0 } : reconcileLegacy();

  const PHONE_LAYOUT = "(max-width: 900px), (max-width: 960px) and (max-height: 500px)"; // same limit as in styles.css (VIS-05)
  const oneColumn = window.matchMedia("(max-width: 1180px)"); // same limit as .grid-2 in styles.css (VIS-02)

  const el = {
    list: $("#surahList"),
    sidebar: $("#sidebar"),
    menuClose: $("#menuClose"),
    skipLink: $("#skipLink"),
    search: $("#searchInput"),
    searchClear: $("#searchClear"),
    emptySearch: $("#emptySearch"),
    filters: $("#filters"),
    page: $("#page"),
    main: $("#main"),
    progressText: $("#progressText"),
    progressFill: $("#progressFill"),
    topbarTitle: $("#topbarTitle"),
    menuBtn: $("#menuBtn"),
    scrim: $("#scrim"),
    printTop: $("#printBtnTop"),
    exportBtn: $("#exportBtn"),
    importBtn: $("#importBtn"),
    importFile: $("#importFile"),
    toast: $("#toast")
  };

  /* ---------- Lazy loading of surah files ---------- */
  const loading = {};
  function loadSurah(num) {
    if (SURAH_CONTENT[num]) return Promise.resolve(SURAH_CONTENT[num]);
    if (!statusOf(num)) return Promise.reject(new Error("no content"));
    if (loading[num]) return loading[num];
    loading[num] = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = `surahs/${pad3(num)}.js`;
      s.async = true;
      s.onload = () => (SURAH_CONTENT[num] ? resolve(SURAH_CONTENT[num]) : reject(new Error("not registered")));
      s.onerror = () => { delete loading[num]; s.remove(); reject(new Error("load failed")); };
      document.head.appendChild(s);
    });
    return loading[num];
  }

  /* ---------- Sidebar ---------- */
  // Phase 2B-1: a search looks through every Surah, so "Sab" is shown as chosen while there is text.
  // The saved filter is not changed; it applies again when the search is cleared.
  function renderFilters() {
    const searching = !!el.search.value.trim();
    el.filters.querySelectorAll("[data-filter]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.filter === (searching ? "all" : filter)));
    });
    el.searchClear.hidden = !el.search.value;
  }

  // The list is rebuilt on every change: remember which control had keyboard focus, and give it back.
  function holdListFocus() {
    const a = document.activeElement;
    if (!a || !el.list.contains(a)) return () => {};
    const same = a.dataset.toggle ? `[data-toggle="${a.dataset.toggle}"]` : a.dataset.go ? `[data-go="${a.dataset.go}"]` : `a[href="${a.getAttribute("href")}"]`;
    const kind = a.dataset.toggle ? ".check" : ".surah-link";
    const at = [...el.list.querySelectorAll(".surah-item")].indexOf(a.closest(".surah-item"));
    return () => {
      const rows = el.list.querySelectorAll(".surah-item");
      const near = rows[Math.min(at, rows.length - 1)]; // its row has left a filtered list
      const t = el.list.querySelector(same) || (near && near.querySelector(kind)) || el.filters.querySelector('[aria-pressed="true"]');
      if (t) t.focus({ preventScroll: true });
    };
  }

  const LONG_MEANINGS = [20, 45, 59, 73, 77, 83]; // too wide for one line in a narrow menu: these rows may use two (styles.css)
  function renderSidebar() {
    renderFilters();
    const giveFocusBack = holdListFocus();
    const q = el.search.value.trim().toLowerCase();
    const normalize = (s) => s.toLowerCase().replace(/['\-\s]/g, "");
    const nq = normalize(q);
    const withNotes = surahsWithNotes();
    const bmCount = {};
    bookmarks.forEach((ref) => { const s = Number(ref.split(":")[0]); bmCount[s] = (bmCount[s] || 0) + 1; });

    const items = SURAH_LIST.filter((s) => {
      if (!q) {
        if (filter === "notes") return withNotes.has(s.number);
        if (filter === "done") return completed.has(s.number);
        if (filter === "bookmarks") return !!bmCount[s.number];
        return true;
      }
      return (
        normalize(s.name).includes(nq) ||
        s.arabic.includes(q) ||
        String(s.number).startsWith(q) ||
        s.meaning.toLowerCase().includes(q)
      );
    });

    const showParaHeads = !q && filter === "all";
    el.list.innerHTML = items.map((s) => {
      const heads = showParaHeads ? parasStartingIn(s.number).map((p) => {
        const mid = !p.start.endsWith(":1");
        return `<li class="para-head"><a href="${paraLink(p)}" class="para-head-link">Para ${p.number} · ${esc(p.name)}${mid ? ` <span class="para-head-at">(${p.start} se)</span>` : ""}</a></li>`;
      }).join("") : "";
      const isDone = completed.has(s.number);
      const isActive = current === s.number;
      const st = statusOf(s.number);
      const tags = [
        st === "draft" ? '<span class="dot-draft" title="Draft — hawale verify nahi hue" aria-label="Draft"></span>' : "",
        st === "partial" ? '<span class="dot-partial" title="Partially verified — kuch wazahati nukte alag se check nahi hue" aria-label="Partially verified"></span>' : "",
        withNotes.has(s.number) ? `<span class="mini" title="Aap ki notes maujood hain">${ICON.penSm}</span>` : "",
        bmCount[s.number] ? `<span class="mini mini-bm" title="${bmCount[s.number]} bookmark">${ICON.bookmarkSm}${bmCount[s.number]}</span>` : ""
      ].join("");
      return `${heads}
        <li class="surah-item${isActive ? " active" : ""}${st ? "" : " is-soon"}${isDone ? " is-done" : ""}">
          <button class="surah-link" data-go="${s.number}" title="${s.number}. ${esc(s.name)} — ${esc(s.meaning)}" ${isActive ? 'aria-current="page"' : ""}>
            <span class="surah-num">${s.number}</span>
            <span class="surah-names">
              <span class="surah-en"><span class="surah-en-text">${esc(s.name)}</span>${st === "ready" ? '<span class="dot-ready" title="Verified — har tafseeri nukte ka hawala ya label check kiya gaya" aria-label="Verified"></span>' : ""}${tags}</span>
              <span class="surah-meta${LONG_MEANINGS.includes(s.number) ? " is-long" : ""}"><span class="surah-meta-text">${st ? "" : "Soon · "}${esc(s.meaning)}&lrm; · ${s.verses} ayaat${showParaHeads ? "" : ` · ${paraLabel(s)}`}</span></span>
            </span>
            <span class="surah-ar" lang="ar">${s.arabic}</span>
          </button>
          <button class="check" data-toggle="${s.number}" aria-pressed="${isDone}" aria-label="${esc(s.name)} complete mark karein" title="${isDone ? "Completed" : "Complete mark karein"}">
            <span class="check-box">${ICON.check}</span>
          </button>
        </li>`;
    }).join("");
    giveFocusBack();

    el.emptySearch.hidden = items.length > 0;
    el.emptySearch.textContent = filter === "bookmarks" && !q
      ? "Abhi koi bookmark nahi. Kisi ayat par bookmark icon dabayein."
      : filter === "notes" && !q ? "Abhi aap ki koi note nahi. Kisi surah ke aakhir mein apni note likhein."
      : filter === "done" && !q ? "Abhi koi surah complete mark nahi ki gayi." : "Koi surah nahi mili.";
  }

  function renderProgress() {
    const n = completed.size;
    el.progressText.textContent = `${n} / ${TOTAL}`;
    el.progressFill.style.width = `${(n / TOTAL) * 100}%`;
  }

  function toggleComplete(num, btn) {
    if (completed.has(num)) completed.delete(num);
    else completed.add(num);
    setCompleted(completed);
    renderSidebar();
    renderProgress();
    syncDoneButton();
    syncOwnPills(btn);
  }

  /* ---------- Main page ---------- */
  function renderSurah(num, focusAyah) {
    const meta = SURAH_LIST.find((s) => s.number === num);
    if (!meta) return;
    flushNotes();
    current = num;
    markAboutLink(false);
    store.set(KEY.last, String(num));
    document.title = `${meta.name} · Quran Study Journal`;
    el.topbarTitle.textContent = `${meta.number}. ${meta.name}`;
    renderSidebar();
    showActive();

    const token = ++renderToken;
    const cached = SURAH_CONTENT[num];
    if (cached) { paint(meta, cached, false, focusAyah); return; }

    paint(meta, null, statusOf(num) !== null);
    loadSurah(num)
      .then((data) => { if (token === renderToken) paint(meta, data, false, focusAyah); })
      .catch(() => { if (token === renderToken) paint(meta, null); });
  }

  function paint(meta, data, isLoading, focusAyah) {
    el.page.innerHTML = `
      ${toolbar(meta)}
      ${heroCard(meta, data)}
      ${data ? fullContent(meta, data) : isLoading ? loadingCard() : statusOf(meta.number) ? loadErrorCard(meta) : comingSoon(meta)}
      <p class="footer-note">Notes aap ke isi browser mein mehfooz hain. Doosre device par le jaane ya backup ke liye sidebar mein "Export" istemal karein.</p>
      <p class="print-only print-footer">Quran Study Journal · Surah ${esc(meta.name)} (${meta.number}) · ${new Date().toLocaleDateString()}</p>
    `;
    if (data) placeVocab(oneColumn.matches);
    if (data) wireNotes(meta.number, data);
    syncDoneButton();
    if (isLoading) return;
    const target = focusAyah && document.getElementById(`ayah-${focusAyah}`);
    if (target) {
      target.scrollIntoView({ block: "start" });
      target.classList.add("flash");
      setTimeout(() => target.classList.remove("flash"), 1600);
    } else {
      window.scrollTo(0, 0);
    }
  }

  function toolbar(meta) {
    return `
      <div class="toolbar no-print">
        <div class="crumbs">${paraLabel(meta)} <span aria-hidden="true">/</span> <span>${esc(meta.name)}</span></div>
        <div class="toolbar-actions">
          <button class="btn" data-done-btn>Mark complete</button>
          <button class="btn" data-print>${ICON.print} Print / Save as PDF</button>
        </div>
      </div>`;
  }

  // Hawale (References): shown once, as the last item of a loaded surah's content (see fullContent).
  function refsBlock(data) {
    return data && data.references && data.references.length ? `
      <details class="refs">
        <summary>${ICON.book} <span>Hawale (References)<span class="refs-count no-print"> · ${data.references.length}</span></span></summary>
        <ul class="refs-list">${data.references.map((r) => `
          <li>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.label)}</a>` : esc(r.label)}${r.note ? ` <span class="ref-note">— ${esc(r.note)}</span>` : ""}</li>`).join("")}
        </ul>
      </details>` : "";
  }

  // The reader's own marks on the opening card: Completed and this Surah's bookmarks.
  function ownPills(num) {
    const bms = [...bookmarks].filter((r) => r.startsWith(num + ":")).map((r) => Number(r.split(":")[1])).sort((a, b) => a - b);
    return (completed.has(num) ? '<li class="pill pill-done">✓ Completed</li>' : "") +
      (bms.length ? `<li class="pill pill-bm no-print">${ICON.bookmarkSm} ${bms.map((n) => `<a href="#/surah/${num}/${n}" class="bm-link">${n}</a>`).join(" · ")}</li>` : "");
  }

  // Redraws only those marks after a change, so nothing else on the page (typed notes, open parts) is touched.
  // The card may become taller or shorter, so the pressed button is kept where it is on the screen.
  // Without a button on this page (tick in the menu), the text being read is kept in place instead.
  function syncOwnPills(btn) {
    const ul = el.page.querySelector("[data-own-pills]");
    if (!ul || current === null) return;
    const card = ul.closest(".hero"), root = document.documentElement;
    const still = btn || (card.querySelector(".hero-facts").getBoundingClientRect().bottom <= 0 ? card.nextElementSibling : null);
    const top = still ? still.getBoundingClientRect().top : 0;
    root.style.overflowAnchor = "none"; // some browsers correct the position themselves; do it once, the same way everywhere
    const html = ownPills(current);
    ul.innerHTML = html;
    ul.hidden = !html;
    if (still) window.scrollBy({ top: still.getBoundingClientRect().top - top, behavior: "instant" });
    requestAnimationFrame(() => requestAnimationFrame(() => { root.style.overflowAnchor = ""; }));
  }

  function heroCard(meta, data) {
    const revelation = data && data.revelationNote ? data.revelationNote : meta.revelation;
    const st = statusOf(meta.number);
    const own = ownPills(meta.number);

    return `
      <section class="card hero" aria-labelledby="surahTitle">
        <div class="hero-top">
          <div class="hero-titles">
            <div class="hero-num">Surah ${meta.number} · ${paraLabel(meta)}</div>
            <h1 id="surahTitle">${esc(meta.name)}</h1>
            <p class="hero-meaning">${esc(meta.meaning)}</p>
          </div>
          <div class="hero-ar" lang="ar" dir="rtl">${meta.arabic}</div>
        </div>

        <p class="hero-facts">${esc(meta.revelation)} · ${meta.verses} Ayaat</p>
        ${st === "partial" ? '<ul class="pills"><li class="pill pill-status">Partially Verified</li></ul>' : st === "draft" ? '<ul class="pills"><li class="pill pill-status">Draft</li></ul>' : ""}
        <ul class="pills" data-own-pills${own ? "" : " hidden"}>${own}</ul>

        ${st === "draft" ? `
          <div class="draft-note" role="note">
            ${ICON.warn}
            <p><b>Draft notes.</b> Is surah ki tafsir aur hawale abhi verify nahi hue. Hadees ke hawale aur tareekhi baatein mustanad kitabon se check kiye baghair yaqeeni na samjhein.</p>
          </div>` : ""}
        ${st === "ready" ? `
          <details class="draft-note verified-note">
            <summary>${ICON.book}<span>Roman Urdu par aalim ka review abhi baqi hai.</span></summary>
            ${data && data.verificationNote ? `<p><b>Verified.</b> ${esc(data.verificationNote)}</p>` : `<p><b>Verified (final audit, 24 Nov 2026).</b> Is surah ke har tafseeri nukte ko Tafsir Ibn Kathir aur Ma'arif al-Qur'an (quran.com par English tarjuma) se mila kar us ke saath hawala ya label likha gaya hai, aur hadees ke hawale sunnah.com par check kiye gaye. <b>Labels:</b> \"Ghaur (reflection)\" aur \"Amali sabaq (istinbaat)\" tafsir nahi balki naseehat hain; \"hamari wazahat\" / \"ayat ke alfaaz se\" is project ki apni tashreeh hai; tarjume mein qausain (brackets) ke alfaaz wazahati izafa hain. <b>Had-bandiyan:</b> tafseerein English tarjume se padhi gayin; pehle mufassireen ke aqwaal Ibn Kathir ke zariye hain; jin riwayaat ka darja bayan nahi wo wahin likha hai; Roman Urdu par kisi aalim ki nazar-e-saani abhi baqi hai.</p>`}
          </details>` : ""}
        ${st === "partial" ? `
          <div class="draft-note partial-note" role="note">
            ${ICON.warn}
            ${data && data.verificationNote ? `<p><b>Partially verified.</b> ${esc(data.verificationNote)}</p>` : `<p><b>Partially verified.</b> Is surah ke tamaam hadees aur jin baaton ke saath tafsir ka hawala diya gaya hai, wo sources se check kiye gaye hain. Lekin \"Tafsir · Wazahat\" ke jin nukton ke saath koi hawala ya label nahi, wo is project ki apni aasaan wazahat hain jinhein kisi tafsir se alag alag nahi milaya gaya. Roman Urdu par kisi aalim ki nazar-e-saani abhi baqi hai.</p>`}
          </div>` : ""}

        ${data ? `
          <details class="fold"${window.matchMedia(PHONE_LAYOUT).matches ? "" : " open"}>
          <summary><h2>Surah Overview</h2></summary>
          <p class="overview-text">${esc(data.overview)}</p>
          </details>

          <details class="fold context">
            <summary><h2>Kyun aur kahan nazil hui?</h2></summary>
            <p class="context-note">${esc(revelation)}</p>
            <ul class="bullets">${data.context.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>
          </details>
        ` : ""}
      </section>`;
  }

  function arabicLine(num, n) {
    const text = (QURAN_AR[num] && QURAN_AR[num][n - 1]) || "";
    // VIS-01: display only. A word and its pause mark stay on one line; same characters in the same order.
    const kept = text.replace(/\S+(?: [\u06D6-\u06DC])+(?= |$)/g, (m) => `<span class="ar-keep">${m}</span>`);
    return `<p class="ayah-ar" lang="ar" dir="rtl">${kept} <span class="ayah-end">﴿${toArabicNum(n)}﴾</span></p>`;
  }

  const isSajda = (num, n) => QURAN_SAJDA.includes(`${num}:${n}`);
  const sajdaPill = '<span class="sajda-pill" title="Is ayat par sajda-e-tilawat hai">۩ Sajdah</span>';
  const bullets = (arr) => `<ul class="bullets">${arr.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`;

  // Phase 1: display only. Same words in the same order; only wraps parts of a tafsir point in <span>.
  const quietSources = (s) => esc(s).replace(/\[(?:sunnah\.com|Bukhari)[^\]]*\]/g, (m) => `<span class="src">${m}</span>`);
  const tafsirBullets = (arr) => `<ul class="bullets tafsir">${arr.map((t) => {
    const m = String(t).match(/^(?:Ayat|Ayaat|Amali sabaq|Ghaur|Zaati ghaur)[^:"“”]{0,70}:(?= )/);
    const own = m && /^(?:Amali sabaq|Ghaur|Zaati ghaur)/.test(m[0]);
    return `<li${own ? ' class="own"' : ""}>${m ? `<span class="lead">${esc(m[0])}</span>${quietSources(t.slice(m[0].length))}` : quietSources(t)}</li>`;
  }).join("")}</ul>`;

  function ayahActions(num, n) {
    const ref = `${num}:${n}`;
    const on = bookmarks.has(ref);
    return `
      <div class="ayah-actions no-print">
        <button class="act" data-copy="${ref}" type="button" aria-label="Ayat ${n} copy karein" title="Copy">${ICON.copy}</button>
        <button class="act act-bm" data-bookmark="${ref}" type="button" aria-pressed="${on}" aria-label="Ayat ${n} bookmark ${on ? "hatayein" : "karein"}" title="${on ? "Bookmark hatayein" : "Bookmark"}">${ICON.bookmark}</button>
      </div>`;
  }

  function ayahCards(num, ayahs) {
    return ayahs.map((a, i) => {
      const n = i + 1;
      return `
      <article class="card ayah${bookmarks.has(`${num}:${n}`) ? " is-bookmarked" : ""}" id="ayah-${n}" aria-label="Ayat ${n}">
        <div class="ayah-head">
          <div class="ayah-badge"><span>${n}</span> Ayat ${isSajda(num, n) ? sajdaPill : ""}</div>
          ${ayahActions(num, n)}
        </div>
        ${arabicLine(num, n)}
        <p class="mini-label">Tarjuma</p>
        <p class="translation">${esc(a.translation)}</p>
        <p class="tafsir-label">Tafsir · Wazahat</p>
        ${tafsirBullets(a.tafsir)}
      </article>`;
    }).join("");
  }

  // The section list (and the link back to it) is shown for Surahs with four or more sections.
  const hasIndex = (sections) => !!sections && sections.length >= 4;

  /* tafsir-placement:start */
  // Display only: shows a section's tafsir beside the ayah that the point itself names.
  // No text is changed. A point moves only if its own opening label gives the ayah; anything unclear stays at the end.
  // Checked by tools/tafsir-placement-check.js.

  // Sections kept as they were, because a point there refers to the point beside it ("surah:first ayah").
  const TAFSIR_AS_IS = new Set(["2:94", "2:183", "3:110", "3:144", "3:154", "3:169", "4:49", "4:58", "4:64", "5:41", "56:88", "93:6"]);

  // Lessons written inside a labelled point go to the end of their section. These 35 were reviewed one by one
  // (Reports/TAFSIR-LESSON-SOURCE-CHECK.md) and get a box of their own, so nobody takes them for tafsir.
  // At the ayah: the lesson repeats something specific from that ayah, or a checked source ties it there.
  const LESSON_AT_AYAH = new Set([
    "21:3-5", "23:28-29", "24:19", "25:67", "27:43-44", "28:22-24", "28:77", "28:81-82", "31:27", "33:57-58", "35:2",
    "35:32", "36:26-27", "39:10", "46:15", "52:35-36", "57:3", "59:10", "60:12", "62:3-4", "62:5", "75:37-40"
  ]);
  // At the end of the section: clear on its own, or broader than its ayah.
  const LESSON_AT_END = new Set([
    "22:63-66", "23:33-38", "23:63-67", "23:115", "25:73-74", "27:17-19", "27:62", "54:15-17", "55:10-13", "66:5", "70:4", "70:10-14", "80:23"
  ]);

  // "Ayat 13 …", "Ayaat 10–12 …", "Ayat 2 aur 3 …" at the start, or "Naskh (ayat 106) …". Never "2:255".
  function tafsirLabel(text) {
    const m = text.match(/^Ayaa?t (\d+)(?:[–-](\d+)| aur (\d+))?(?![\d–-]|:\d)/) || text.match(/^[^:—(]{2,45}\(ayaa?t (\d+)(?:–(\d+))?[,)]/);
    if (!m) return null;
    const from = Number(m[1]), to = Number(m[2] || m[3] || m[1]);
    return to < from || (m[3] && to !== from + 1) ? null : { from, to };
  }

  // Returns { after: Map(ayah → [{ from, to, points, lessons }]), rest: points left at the end of the section,
  // lessons: reviewed lessons for the end of the section [{ from, to, text }] }.
  function placeTafsir(num, sec) {
    const after = new Map(), rest = [], lessons = [];
    if (sec.from === sec.to || TAFSIR_AS_IS.has(`${num}:${sec.from}`)) return { after, rest: [...sec.tafsir], lessons };
    for (const text of sec.tafsir) {
      const l = tafsirLabel(text);
      const whole = l && l.from === sec.from && l.to === sec.to;
      if (!l || whole || l.from < sec.from || l.to > sec.to) { rest.push(text); continue; }
      const key = `${num}:${l.from === l.to ? l.to : `${l.from}-${l.to}`}`;
      const cut = text.search(/ (?:Amali sabaq \(istinbaat\)|Ghaur \(reflection\)): /);
      const groups = after.get(l.to) || [];
      let group = groups.find((g) => g.from === l.from);
      if (!group) groups.push(group = { from: l.from, to: l.to, points: [], lessons: [] });
      group.points.push(cut < 0 ? text : text.slice(0, cut));
      after.set(l.to, groups);
      if (cut < 0) continue;
      const lesson = text.slice(cut + 1);
      if (LESSON_AT_AYAH.has(key)) group.lessons.push(lesson);
      else if (LESSON_AT_END.has(key)) lessons.push({ from: l.from, to: l.to, text: lesson });
      else rest.push(lesson);
    }
    return { after, rest, lessons };
  }
  /* tafsir-placement:end */

  // Heading for what stays at the end of a section: its tafsir, or only its lessons.
  function restLabel(rest, moved, range) {
    const kinds = ["Amali sabaq", "Ghaur", "Zaati ghaur"].filter((k) => rest.some((t) => t.startsWith(k)));
    const onlyLessons = moved && rest.every((t) => kinds.some((k) => t.startsWith(k)));
    return onlyLessons ? `${kinds.join(" · ")} (Ayat ${range})` : `Tafsir · Wazahat (Ayat ${range})`;
  }

  // A reviewed lesson in its own green box, headed with its type and ayah: "Ghaur (Ayat 115)".
  const lessonBox = (from, to, text) => `
          <div class="lesson-box">
            <p class="tafsir-label">${text.startsWith("Ghaur") ? "Ghaur" : "Amali sabaq"} (${from === to ? `Ayat ${to}` : `Ayaat ${from}–${to}`})</p>
            ${tafsirBullets([text])}
          </div>`;

  function sectionCards(num, sections) {
    return sections.map((sec) => {
      const placed = placeTafsir(num, sec);
      const verses = [];
      for (let n = sec.from; n <= sec.to; n++) {
        const tr = sec.translations[n - sec.from] || "";
        const pm = n > 1 && paraStartAt(num, n);
        if (pm) verses.push(`<div class="para-mark" role="note">Para ${pm.number} (${esc(pm.name)}) yahan se shuru — ayat ${num}:${n}</div>`);
        verses.push(`
          <div class="verse${bookmarks.has(`${num}:${n}`) ? " is-bookmarked" : ""}" id="ayah-${n}">
            <div class="verse-top">
              <span class="vnum-badge">${n}</span>
              ${isSajda(num, n) ? sajdaPill : ""}
              ${ayahActions(num, n)}
            </div>
            ${arabicLine(num, n)}
            <p class="translation">${esc(tr)}</p>
          </div>`);
        for (const g of placed.after.get(n) || []) verses.push(`
          <div class="verse-tafsir">
            <p class="tafsir-label">Tafsir · Wazahat${g.from === g.to ? "" : ` (Ayaat ${g.from}–${g.to})`}</p>
            ${tafsirBullets(g.points)}
          </div>${g.lessons.map((t) => lessonBox(g.from, g.to, t)).join("")}`);
      }
      const range = sec.from === sec.to ? `${sec.from}` : `${sec.from}–${sec.to}`;
      return `
      <article class="card ayah section-card" aria-label="Ayaat ${range}">
        <div class="section-head">
          <div class="ayah-badge"><span>${range}</span> Ayaat</div>
          <h3 class="section-title">${esc(sec.title)}</h3>
        </div>
        <p class="mini-label">Arabic aur Tarjuma</p>
        <div class="verses">${verses.join("")}</div>
        ${placed.rest.length ? `<div class="section-tafsir">
          <p class="tafsir-label">${restLabel(placed.rest, placed.after.size > 0, range)}</p>
          ${tafsirBullets(placed.rest)}
        </div>` : ""}${placed.lessons.map((l) => lessonBox(l.from, l.to, l.text)).join("")}
        ${hasIndex(sections) ? `<button class="to-index no-print" type="button" data-to-index="${sec.from}" aria-label="Fehrist par wapas jayein (ayat ${range} ke baad)"><span aria-hidden="true">↑&nbsp;</span>Fehrist par wapas jayein</button>` : ""}
      </article>`;
    }).join("");
  }

  const SMALL_TITLES = [9, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]; // very long section titles: one smaller size for the whole Surah (styles.css)
  function fullContent(meta, data) {
    const num = meta.number;
    const body = data.sections ? sectionCards(num, data.sections) : ayahCards(num, data.ayahs || []);

    // Ayah-range index: lets a long surah be studied in smaller sittings (links are ordinary deep links)
    const secIndex = hasIndex(data.sections) ? `
      <nav class="card sec-index no-print" aria-label="Surah ke hisse">
        <details>
        <summary class="sec-index-title">Hisson ki fehrist — ek nashist mein ek hissa padhein</summary>
        <ol class="sec-index-list">${data.sections.map((sec) => `
          <li><a href="#/surah/${num}/${sec.from}"><span class="sec-range">${sec.from === sec.to ? sec.from : `${sec.from}–${sec.to}`}</span> ${esc(sec.title)}</a></li>`).join("")}
        </ol>
        </details>
      </nav>` : "";

    // Bismillah: in Al-Fatihah it is ayah 1 (shown in the text); At-Tawbah has none.
    const bism = num === 1 ? "" : num === 9
      ? `<p class="bismillah-note">Surah At-Tawbah ke shuru mein Bismillah nahi likhi jaati.</p>`
      : `<p class="bismillah" lang="ar" dir="rtl">${BISMILLAH}</p>`;

    const vocab = (data.vocabulary || []).map((v) => `
      <div class="vocab-row">
        <span class="vocab-ar" lang="ar" dir="rtl">${esc(v.word)}</span>
        <dl class="vocab-fields">
          <div><dt>Lafz</dt><dd>${esc(v.transliteration)}</dd></div>
          <div><dt>Root</dt><dd><bdi class="vocab-root" lang="ar" dir="rtl">${esc(v.root)}</bdi></dd></div>
          <div><dt>Maani</dt><dd>${esc(v.meaning)}</dd></div>
        </dl>
      </div>`).join("");

    // lessons: plain array (older surahs) or { themes, applications }
    const L = data.lessons || [];
    const lessonsHtml = Array.isArray(L) ? bullets(L) : `
      <p class="lesson-sub">Quran ka seedha paighaam</p>
      ${bullets(L.themes || [])}
      <p class="lesson-sub">Amali sabaq aur istinbaat</p>
      <p class="lesson-hint">Ye ayaat, hadees aur tafsir se nikale gaye amali nukte hain — Quran ke alfaaz ka seedha tarjuma nahi.</p>
      ${bullets(L.applications || [])}`;

    const prompts = [...(data.reflectionPrompts || []), "Meri apni notes / dua"];
    const reflect = prompts.map((p, i) => `
      <div class="reflect-item">
        <label for="note-${i}">${esc(p)}</label>
        <textarea class="note" id="note-${i}" data-note="${i}" rows="3" placeholder="Yahan likhein…" disabled></textarea>
        <div class="note-print" data-note-print="${i}"></div>
      </div>`).join("");

    return `
      <div class="section-label">${data.sections ? "Tafsir · Hisson Mein" : "Ayat ba Ayat Tafsir"}</div>
      ${secIndex}
      ${bism}
      <div class="ayahs${SMALL_TITLES.includes(meta.number) ? " small-titles" : ""}">${body}</div>

      <div class="wide">
      <div class="section-label">Sabaq &amp; Reflection</div>
      <div class="grid-2">
        <section class="card box">
          <div class="box-icon">${ICON.bulb}</div>
          <h2>Lessons / Main Themes</h2>
          ${lessonsHtml}
        </section>

        <section class="card box box-vocab">
          <p class="box-sub">Ahem Alfaaz &amp; Roots</p>
          <div class="vocab">${vocab}</div>
        </section>

        <section class="card box">
          <div class="box-icon">${ICON.pen}</div>
          <h2>Personal Reflection</h2>
          <p class="box-hint no-print">Har surah ki notes alag save hoti hain.</p>
          <p class="draft-note notes-warn" id="notesWarn" role="status" hidden></p>
          <div class="reflect">${reflect}</div>
          <div class="unmatched" id="unmatchedNotes" hidden></div>
          <div class="save-status" id="saveStatus" aria-live="polite">Auto-save on</div>
        </section>
      </div>
      </div>
      ${refsBlock(data)}
      <div class="surah-end no-print"><button class="btn btn-accent" type="button" data-done-btn>Mark complete</button></div>`;
  }

  function loadingCard() {
    return `<section class="card soon"><p>Load ho raha hai…</p></section>`;
  }

  function loadErrorCard(meta) {
    return `
      <section class="card soon" role="alert">
        <div class="soon-icon">${ICON.warn}</div>
        <h2>Notes load nahi ho sakin</h2>
        <p>Surah ${esc(meta.name)} ki file (surahs/${pad3(meta.number)}.js) load nahi hui. Internet / server check kar ke dobara koshish karein.</p>
        <p style="margin-top:14px"><button class="btn" type="button" data-retry="${meta.number}">Dobara koshish karein</button></p>
      </section>`;
  }

  function comingSoon(meta) {
    return `
      <section class="card soon">
        <div class="soon-icon">${ICON.clock}</div>
        <h2>Coming Soon</h2>
        <p>Surah ${esc(meta.name)} ki tafsir aur study notes abhi shamil nahi kiye gaye. Tab tak aap ise sidebar se complete mark kar sakte hain.</p>
      </section>`;
  }

  /* ---------- Notes (auto-save, flushed on navigation / app hide) ---------- */
  const pending = new Map(); // storage key -> save callback for text not yet written

  function flushNotes() {
    pending.forEach((save) => save());
    const had = pending.size > 0;
    pending.clear();
    return had;
  }

  function autoSize(t) {
    t.style.height = "auto";
    t.style.height = t.scrollHeight + 2 + "px";
  }

  let currentActiveIds = new Set();
  let notesReadOnly = false;
  const liveBoxes = new Map(); // note ID -> { t, printEl, base } for the Surah on screen

  function wireNotes(num, data) {
    const status = $("#saveStatus");
    const token = renderToken;
    const boxes = [...el.page.querySelectorAll("textarea[data-note]")];
    let timer = null;

    liveBoxes.clear();
    const attach = (keyOf, save, idOf) => boxes.forEach((t) => {
      const i = Number(t.dataset.note);
      const key = keyOf(i);
      const printEl = el.page.querySelector(`[data-note-print="${i}"]`);
      const saved = store.get(key, "");
      const box = { t, printEl, base: saved };
      if (idOf) liveBoxes.set(idOf(i), box);
      t.value = saved;
      printEl.textContent = saved;
      t.disabled = false;
      requestAnimationFrame(() => autoSize(t));
      const commit = () => { const v = t.value; const ok = save(i, v, box.base); if (ok) box.base = v; return ok; };

      t.addEventListener("input", () => {
        autoSize(t);
        printEl.textContent = t.value;
        pending.set(key, commit);
        status.classList.remove("saved");
        status.textContent = "Saving…";
        clearTimeout(timer);
        timer = setTimeout(() => {
          const ok = commit();
          if (ok) pending.delete(key);
          status.classList.toggle("saved", ok);
          status.textContent = ok
            ? `Saved · ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
            : "Save nahi ho saka (storage band hai)";
          renderSidebar();
        }, 400);
      });
    });

    const readOnly = (why) => {
      const w = $("#notesWarn");
      if (w) { w.textContent = `Is surah ki notes abhi sirf parhne ke liye hain: ${why}. Aap ka data mehfooz hai.`; w.hidden = false; }
      boxes.forEach((t) => { t.disabled = true; t.placeholder = "Notes abhi read-only hain"; });
      currentActiveIds = new Set();
      notesReadOnly = true;
      renderUnmatched(num);
    };

    notesReadOnly = false;
    if (legacyMode) { attach((i) => KEY.note(num, i), (i, v) => store.set(KEY.note(num, i), v)); return; }
    resolveIds(num, data.reflectionPrompts || [])
      .then((r) => {
        if (token !== renderToken) return;
        if (!r.ok) { readOnly(r.why); return; }
        attach((i) => KEY.note2(num, r.ids[i]), (i, v, base) => writeNote(num, r.ids[i], v, base), (i) => r.ids[i]);
        currentActiveIds = new Set(r.ids);
        renderUnmatched(num);
      })
      .catch(() => { if (token === renderToken) readOnly("sawaal pehchaane nahi ja sake"); });
  }

  // A note may be deleted only if it is NOT an active question's note: retired/unknown IDs, old positions,
  // and kept copies (~old / ~tab / ~prev). Never while the Surah's notes are read-only.
  function isDeletable(k) {
    const m = k && k.match(NOTE2_RE);
    if (!m || notesReadOnly) return false;
    if (m[2].includes("~")) return true;
    const e = entryById(m[2]);
    return !e || e.s !== "a";
  }

  // Delete an unmatched note and its pre-ID positional copy, so a rollback to an older app version
  // cannot bring it back. If that positional key holds DIFFERENT text (an unseen older-app edit), that text
  // is kept as a separate "~old" note first — nothing else is discarded.
  function deleteUnmatched(k) {
    if (!isDeletable(k)) return false;
    const m = k.match(NOTE2_RE);
    const s = Number(m[1]), id = m[2];
    if (!id.includes("~")) {
      const e = entryById(id);
      if (e && e.s === "r" && Number.isInteger(e.p)) {
        const lk = KEY.note(s, e.p), lv = store.get(lk, null);
        if (lv !== null) {
          if (lv.trim() && lv !== store.get(k, "") && !keepCopy(s, id, "old", lv)) return false;
          const mirror = readMirror();
          store.remove(lk);
          delete mirror[lk];
          store.set(KEY.mirror, JSON.stringify(mirror));
        }
      }
    }
    return store.remove(k);
  }

  // Notes for this Surah that are not shown in a note box: retired/unknown IDs and kept copies.
  // In read-only mode every note of the Surah is listed here, for reading and copying only.
  function renderUnmatched(num) {
    const box = $("#unmatchedNotes");
    if (!box) return;
    const items = [];
    store.keys().forEach((k) => {
      const m = k && k.match(NOTE2_RE);
      if (!m || Number(m[1]) !== num || currentActiveIds.has(m[2])) return;
      const v = store.get(k, "");
      if (v.trim()) items.push({ k, id: m[2], v });
    });
    if (!items.length) { box.hidden = true; box.innerHTML = ""; return; }
    items.sort((a, b) => (a.id < b.id ? -1 : 1));
    const heading = notesReadOnly
      ? `<p class="box-sub">Is surah ki notes (sirf parhne ke liye)</p>
         <p class="lesson-hint">Sawaal abhi pehchaane nahi ja sake, is liye notes yahan sirf parhne aur copy karne ke liye dikhayi gayi hain. Kuch delete ya tabdeel nahi hoga.</p>`
      : `<p class="box-sub">Unmatched notes</p>
         <p class="lesson-hint">Ye notes kisi maujooda sawaal se match nahi hotin (sawaal hata diya gaya, doosre tab ya purane app version ki edit, ya import se pehle ka text). Ye mehfooz hain; copy kar ke kahin aur rakh sakte hain.</p>`;
    box.innerHTML = heading + items.map((x) => {
      const base = x.id.split("~")[0], tag = (x.id.split("~")[1] || "").slice(0, 3);
      const e = entryById(base);
      const label = tag === "old" ? `Purane app version mein ki gayi edit (${base})`
        : tag === "tab" ? `Doosre tab / window mein ki gayi edit (${base})`
        : tag === "pre" ? `Import se pehle wala text (${base})`
        : /^pos-\d+$/.test(base) ? `Purane backup ki note (position ${base.slice(4)}) — kisi sawaal se match nahi`
        : e && e.s === "r" ? `Hataya gaya sawaal: ${e.t}`
        : e && notesReadOnly ? `Sawaal ${base} (abhi read-only)` : `Note ID: ${x.id}`;
      return `<div class="unmatched-item">
          <p class="unmatched-q">${esc(label)}</p>
          <div class="unmatched-text">${esc(x.v)}</div>
          <div class="unmatched-actions no-print">
            <button class="btn btn-sm" type="button" data-um-copy="${esc(x.k)}">Copy</button>
            ${isDeletable(x.k) ? `<button class="btn btn-sm" type="button" data-um-del="${esc(x.k)}">Delete…</button>` : ""}
          </div>
        </div>`;
    }).join("");
    box.hidden = false;
  }

  // Another tab or window changed a note of the Surah on screen.
  window.addEventListener("storage", (ev) => {
    if (!ev.key || legacyMode || current === null) return;
    const m2 = ev.key.match(NOTE2_RE), ml = ev.key.match(LEGACY_NOTE_RE);
    if (!m2 && !ml) return;
    const s = Number((m2 || ml)[1]);
    if (s !== current) return;
    let id = m2 ? m2[2] : null;
    if (ml) {
      const e = entryByPos(s, Number(ml[2]));
      if (!e) return;
      id = e.i;
      const mirror = readMirror();
      const r = reconcileKey(ev.key, mirror); // older app wrote the positional key: adopt it or keep both
      store.set(KEY.mirror, JSON.stringify(mirror));
      if (!r) return;
    }
    const box = liveBoxes.get(id);
    if (box && box.t.value === box.base) {        // no unsaved typing here: show the newer text
      const v = store.get(KEY.note2(s, id), "");
      box.t.value = v; box.base = v; box.printEl.textContent = v;
      autoSize(box.t);
    }                                              // unsaved typing here: the other text is kept as "~tab" on save
    renderUnmatched(s);
    renderSidebar();
  });

  function syncDoneButton() {
    if (current === null) return;
    const done = completed.has(current);
    el.page.querySelectorAll("[data-done-btn]").forEach((btn) => {
      btn.classList.toggle("is-done", done);
      btn.textContent = done ? "✓ Completed" : "Mark complete";
      btn.setAttribute("aria-pressed", String(done));
    });
  }

  /* ---------- Copy & Bookmark ---------- */
  function ayahText(ref) {
    const [num, n] = ref.split(":").map(Number);
    const meta = SURAH_LIST.find((s) => s.number === num);
    const data = SURAH_CONTENT[num];
    let tr = "";
    if (data && data.ayahs) tr = (data.ayahs[n - 1] || {}).translation || "";
    if (data && data.sections) {
      const sec = data.sections.find((s) => n >= s.from && n <= s.to);
      if (sec) tr = sec.translations[n - sec.from] || "";
    }
    const ar = (QURAN_AR[num] || [])[n - 1] || "";
    return `${ar} ﴿${toArabicNum(n)}﴾\n\nTarjuma: ${tr}\n\n— Surah ${meta.name} (${num}:${n})`;
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* fall through to legacy copy */ }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  function toggleBookmark(ref, btn) {
    const on = !bookmarks.has(ref);
    if (on) bookmarks.add(ref); else bookmarks.delete(ref);
    setBookmarks(bookmarks);
    const n = ref.split(":")[1];
    btn.setAttribute("aria-pressed", String(on));
    btn.setAttribute("aria-label", `Ayat ${n} bookmark ${on ? "hatayein" : "karein"}`);
    btn.title = on ? "Bookmark hatayein" : "Bookmark";
    const holder = btn.closest(".verse, .ayah");
    if (holder) holder.classList.toggle("is-bookmarked", on);
    renderSidebar();
    syncOwnPills(btn);
    toast(on ? `Ayat ${n} bookmark ho gayi` : `Ayat ${n} ka bookmark hata diya`);
  }

  /* ---------- Toast ---------- */
  let toastTimer = null;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    requestAnimationFrame(() => el.toast.classList.add("show"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.remove("show");
      setTimeout(() => { el.toast.hidden = true; }, 250);
    }, 2800);
  }

  /* ---------- Export / Import (JSON backup) ---------- */
  function collectLegacyBackup() {
    flushNotes();
    const notes = {};
    store.keys().forEach((k) => {
      if (k && NOTE_KEY_RE.test(k)) {
        const v = store.get(k, "");
        if (v.trim()) notes[k.slice(PREFIX.length)] = v;
      }
    });
    return {
      app: "juz-amma-journal",
      version: 2,
      exportedAt: new Date().toISOString(),
      completed: [...completed].sort((a, b) => a - b),
      bookmarks: [...bookmarks].sort(byRef),
      notes
    };
  }

  // Version 3: notes by permanent ID ("<surah>:<id>"). The new app tag makes older app versions refuse
  // the whole file (no partial import, no note under the wrong question).
  function collectBackup() {
    if (legacyMode) return collectLegacyBackup();
    flushNotes();
    const notes = {};
    store.keys().forEach((k) => {
      const m = k && k.match(NOTE2_RE);
      if (!m) return;
      const v = store.get(k, "");
      if (v.trim()) notes[`${m[1]}:${m[2]}`] = v;
    });
    return {
      app: "quran-journal",
      version: 3,
      exportedAt: new Date().toISOString(),
      completed: [...completed].sort((a, b) => a - b),
      bookmarks: [...bookmarks].sort(byRef),
      notes
    };
  }

  // Explicit v2 file for an older app version: notes at their frozen positions only; everything left out is listed first.
  function exportLegacy() {
    if (legacyMode) { exportNotes(); return; }
    flushNotes();
    const notes = {}, skipped = [];
    store.keys().forEach((k) => {
      const m = k && k.match(NOTE2_RE);
      if (!m) return;
      const v = store.get(k, "");
      if (!v.trim()) return;
      const e = m[2].includes("~") ? null : entryById(m[2]);
      if (e && Number.isInteger(e.p)) notes[`note:${Number(m[1])}:${e.p}`] = v;
      else skipped.push(`Surah ${m[1]} (${m[2]})`);
    });
    let bms = [...bookmarks].sort(byRef), done = [...completed].sort((a, b) => a - b);
    // What each older build can show (checked against the backups): from 25 Nov 2026 evening all 114 surahs;
    // 24 Nov afternoon – 25 Nov morning Surah 21–114; earlier builds Surah 78–114 and bookmarks up to ayat 99.
    const tier = window.prompt(
      "Purane app ke liye export (v2 format). Purana app kis waqt ka hai?\n\n" +
      "1 = 25 Nov 2026 shaam ya baad ka (sab 114 surahs)\n" +
      "2 = 24 Nov 2026 dopahar se 25 Nov subah tak (sirf Surah 21–114)\n" +
      "3 = 24 Nov 2026 dopahar se pehle (sirf Surah 78–114, bookmarks ayat 99 tak)\n\n" +
      "Yaqeen na ho to 3 likhein (sab se mehfooz). 1, 2 ya 3 likhein:", "3");
    if (tier === null) return;
    if (!["1", "2", "3"].includes(String(tier).trim())) { toast("Sirf 1, 2 ya 3 likhein — export nahi hua"); return; }
    const minSurah = { 1: 1, 2: 21, 3: 78 }[String(tier).trim()], maxAyah = String(tier).trim() === "3" ? 99 : 999;
    const sample = (arr) => arr.slice(0, 6).join(", ") + (arr.length > 6 ? ` … (+${arr.length - 6})` : "");
    const lowNotes = Object.keys(notes).filter((k) => Number(k.split(":")[1]) < minSurah);
    if (lowNotes.length) {
      skipped.push(`${lowNotes.length} notes — Surah ${[...new Set(lowNotes.map((k) => k.split(":")[1]))].join(", ")} (us app mein ye surahs nahi thin)`);
      lowNotes.forEach((k) => delete notes[k]);
    }
    const bLow = bms.filter((r) => Number(r.split(":")[0]) < minSurah);
    const bHigh = bms.filter((r) => Number(r.split(":")[0]) >= minSurah && Number(r.split(":")[1]) > maxAyah);
    if (bLow.length) skipped.push(`${bLow.length} bookmarks un surahs mein jo us app mein nahi thin: ${sample(bLow)}`);
    if (bHigh.length) skipped.push(`${bHigh.length} bookmarks ayat ${maxAyah} se oopar (us app mein save nahi hote): ${sample(bHigh)}`);
    bms = bms.filter((r) => !bLow.includes(r) && !bHigh.includes(r));
    const dLow = done.filter((n) => n < minSurah);
    if (dLow.length) skipped.push(`Completed surahs jo us app mein nahi thin: ${sample(dLow)}`);
    done = done.filter((n) => n >= minSurah);
    const msg = `${Object.keys(notes).length} notes, ${bms.length} bookmarks aur ${done.length} completed surahs is file mein honge.` +
      (skipped.length ? `\n\nShamil NAHI honge (purana app inhein sahi jagah nahi dikha sakta):\n- ${skipped.slice(0, 12).join("\n- ")}${skipped.length > 12 ? `\n… aur ${skipped.length - 12}` : ""}` : "") +
      "\n\nYe sab is device par waise hi mehfooz rahenge. File banayein?";
    if (!window.confirm(msg)) return;
    const backup = { app: "juz-amma-journal", version: 2, exportedAt: new Date().toISOString(), completed: done, bookmarks: bms, notes };
    deliverBackup(backup, `juz-amma-notes-v2-${new Date().toISOString().slice(0, 10)}.json`);
  }

  function exportNotes() {
    const backup = collectBackup();
    const prefix = backup.app === "quran-journal" ? "quran-journal-notes" : "juz-amma-notes";
    deliverBackup(backup, `${prefix}-${new Date().toISOString().slice(0, 10)}.json`);
  }

  async function deliverBackup(backup, filename) {
    const json = JSON.stringify(backup, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const count = Object.keys(backup.notes).length;

    // On phones, the share sheet lets you "Save to Files" or AirDrop to the laptop.
    const isTouch = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    if (isTouch && navigator.canShare && typeof File === "function") {
      try {
        const file = new File([blob], filename, { type: "application/json" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: "Juz Amma Notes Backup" });
          toast(`Backup tayyar: ${count} notes`);
          return;
        }
      } catch (e) {
        if (e && e.name === "AbortError") return; // user closed the share sheet
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast(`Backup download hua: ${count} notes`);
  }

  function validateBackup(obj) {
    if (!obj || typeof obj !== "object") return null;
    const valid = new Set(SURAH_LIST.map((s) => s.number));
    const notes = {};
    let unmatched = 0, rejected = 0;
    const src = obj.notes && typeof obj.notes === "object" && !Array.isArray(obj.notes) ? obj.notes : {};
    if (obj.app === "juz-amma-journal") {
      // v1/v2: positional keys "note:<surah>:<pos>" — positions are the frozen pre-ID positions
      Object.keys(src).forEach((k) => {
        const m = (PREFIX + k).match(LEGACY_NOTE_RE);
        if (!m || !valid.has(Number(m[1])) || typeof src[k] !== "string") { rejected++; return; }
        if (legacyMode) { notes[PREFIX + k] = src[k]; return; }
        const s = Number(m[1]), e = entryByPos(s, Number(m[2]));
        if (e) notes[KEY.note2(s, e.i)] = src[k];
        else { notes[KEY.note2(s, `pos-${m[2]}`)] = src[k]; unmatched++; }
      });
    } else if (obj.app === "quran-journal" && obj.version === 3) {
      if (legacyMode) return { error: "v3" };
      Object.keys(src).forEach((k) => {
        const m = k.match(/^(\d{1,3}):([0-9a-z][0-9a-z~-]{0,39})$/);
        if (!m || !valid.has(Number(m[1])) || typeof src[k] !== "string") { rejected++; return; }
        const prefix = m[2].split("~")[0].match(/^(\d{3})-/);
        if (prefix && Number(prefix[1]) !== Number(m[1])) { rejected++; return; } // an ID always belongs to its own Surah
        notes[KEY.note2(Number(m[1]), m[2])] = src[k];
        const e = entryById(m[2]);
        if (!e || e.s !== "a") unmatched++;
      });
    } else return null;
    const done = Array.isArray(obj.completed) ? obj.completed.filter((n) => valid.has(n)) : [];
    const bms = Array.isArray(obj.bookmarks)
      ? obj.bookmarks.filter((r) => typeof r === "string" && BOOKMARK_RE.test(r) && valid.has(Number(r.split(":")[0])))
      : [];
    return { notes, done, bms, unmatched, rejected };
  }

  function importNotes(file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast("File bahut badi hai."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      let parsed;
      try { parsed = JSON.parse(String(reader.result)); }
      catch (e) { toast("Ye JSON file sahi nahi hai."); return; }

      const data = validateBackup(parsed);
      if (!data) { toast("Ye Quran Journal ka backup nahi lagta."); return; }
      if (data.error === "v3") { toast("Ye v3 backup hai; notes migration mukammal hone tak import nahi ho sakta."); return; }

      flushNotes();
      const keys = Object.keys(data.notes);
      const conflicts = keys.filter((k) => {
        const existing = store.get(k, "");
        return existing.trim() && existing !== data.notes[k];
      }).length;

      const msg =
        `${keys.length} notes, ${data.bms.length} bookmarks aur ${data.done.length} completed surahs import honge.` +
        (conflicts ? `\n\n${conflicts} notes is device par pehle se alag likhe hue hain — wo backup wale se badal jayenge.` : "") +
        (data.unmatched ? `\n\n${data.unmatched} notes kisi maujooda sawaal se match nahi hotin — wo "Unmatched notes" mein dikhengi.` : "") +
        (data.rejected ? `\n\n${data.rejected} notes ghalat format, ghalat surah ya doosri surah ki ID ki wajah se import NAHI hongi.` : "") +
        (conflicts && !legacyMode ? `\n\nJo text badla jayega wo "Unmatched notes" mein (import se pehle wala text) mehfooz rahega.` : "") +
        `\n\nIs device ki baqi notes waise hi rahengi. Continue karein?`;
      if (!window.confirm(msg)) return;

      let failed = 0;
      keys.forEach((k) => {
        const m = k.match(NOTE2_RE);
        let ok;
        if (m) {
          const s = Number(m[1]), cur = store.get(k, "");
          if (cur.trim() && cur !== data.notes[k] && !keepCopy(s, m[2].split("~")[0], "prev", cur)) { failed++; return; }
          ok = !m[2].includes("~") && entryById(m[2]) ? writeNote(s, m[2], data.notes[k]) : store.set(k, data.notes[k]);
        } else ok = store.set(k, data.notes[k]); // legacy mode: positional keys, as before
        if (!ok) failed++;
      });
      data.done.forEach((n) => completed.add(n));
      data.bms.forEach((r) => bookmarks.add(r));
      setCompleted(completed);
      setBookmarks(bookmarks);

      renderProgress();
      if (current !== null) renderSurah(current); else renderSidebar();
      toast(failed ? `Import hua, lekin ${failed} notes save nahi ho sake.` : `Import mukammal: ${keys.length} notes`);
    };
    reader.onerror = () => toast("File parhi nahi ja saki.");
    reader.readAsText(file);
  }

  // Phase 1: keep the open Surah visible in the list (moves the list only, never the page).
  function showActive() {
    const nav = el.list.parentElement, a = el.list.querySelector(".surah-item.active");
    if (!a) return;
    // On very short windows the whole menu scrolls, below its fixed name and search (styles.css, Phase 2B-1).
    const whole = getComputedStyle(nav).overflowY === "visible";
    const box = whole ? el.sidebar : nav, b = box.getBoundingClientRect(), r = a.getBoundingClientRect();
    const top = whole ? el.sidebar.querySelector(".head-top").getBoundingClientRect().bottom : b.top;
    if (r.top < top || r.bottom > b.bottom) box.scrollTop += r.top - top - (b.bottom - top - r.height) / 2;
  }

  // NV-14: a changed search starts at its first result (moves the list only, never the page).
  function showFirst() {
    const nav = el.list.parentElement, whole = getComputedStyle(nav).overflowY === "visible"; // as in showActive()
    const box = whole ? el.sidebar : nav;
    const top = (whole ? el.sidebar.querySelector(".head-top").getBoundingClientRect().bottom : box.getBoundingClientRect().top);
    const hidden = top - el.list.getBoundingClientRect().top;
    if (hidden > 0) box.scrollTop -= hidden;
  }

  // VIS-02: the vocabulary box follows the order on screen, so screen readers meet it in the same place.
  // One column (and print): lessons, vocabulary, notes. Two columns: lessons, notes, vocabulary.
  function placeVocab(inOneColumn) {
    const box = el.page.querySelector(".box-vocab");
    if (!box) return;
    const notes = $("#saveStatus", el.page).closest(".box");
    if (inOneColumn) notes.before(box); else notes.after(box);
  }
  oneColumn.addEventListener("change", () => placeVocab(oneColumn.matches));

  // Phase 1: folded parts must still print in full.
  let foldedForPrint = [];
  window.addEventListener("beforeprint", () => {
    placeVocab(true);
    foldedForPrint = [...el.page.querySelectorAll("details:not([open])")];
    foldedForPrint.forEach((d) => { d.open = true; });
  });
  window.addEventListener("afterprint", () => { placeVocab(oneColumn.matches); foldedForPrint.forEach((d) => { d.open = false; }); foldedForPrint = []; });

  // Phase 2A: open the section list at the section just read, and move keyboard focus there.
  function backToIndex(from) {
    const box = el.page.querySelector(".sec-index details");
    const link = box && box.querySelector(`a[href="#/surah/${current}/${from}"]`);
    if (!link) return;
    box.open = true;
    box.querySelectorAll("a[aria-current]").forEach((a) => a.removeAttribute("aria-current"));
    link.setAttribute("aria-current", "location");
    // Leave the ayah address, so choosing the same section again works and Back returns to the reading place.
    history.replaceState(null, "", `#/surah/${current}/${from}`);
    history.pushState(null, "", `#/surah/${current}`);
    link.scrollIntoView({ block: "center" });
    link.focus({ preventScroll: true });
  }

  /* ---------- Mobile nav ---------- */
  const drawer = window.matchMedia(PHONE_LAYOUT);
  function openNav(open) {
    // While the slide-in menu is open, the page behind it cannot take focus.
    [el.main, el.menuBtn.parentElement].forEach((x) => { x.inert = open; });
    // Tapping outside the menu drops focus to <body>, so that counts as "was in the menu" too.
    const at = document.activeElement, wasOpen = document.body.classList.contains("nav-open");
    if (!open && drawer.matches && (el.sidebar.contains(at) || (wasOpen && at === document.body))) el.menuBtn.focus({ preventScroll: true });
    document.body.classList.toggle("nav-open", open);
    el.scrim.hidden = !open;
    el.menuBtn.setAttribute("aria-expanded", String(open));
    if (open) {
      const active = el.list.querySelector(".surah-item.active");
      if (active) active.scrollIntoView({ block: "center" });
      el.menuClose.focus({ preventScroll: true });
    }
  }
  // Turning a large phone sideways can change the slide-in menu to the fixed one: never leave the page blocked.
  drawer.addEventListener("change", () => openNav(false));

  /* ---------- Routing: #/surah/114 or #/surah/114/3 ---------- */
  function parseHash() {
    const m = location.hash.match(/^#\/surah\/(\d{1,3})(?:\/(\d{1,3}))?/);
    if (!m) return null;
    const num = Number(m[1]);
    if (!SURAH_LIST.some((s) => s.number === num)) return null;
    return { num, ayah: m[2] ? Number(m[2]) : null };
  }

  /* ---------- About page: #/about (its text is the <template id="aboutPage"> in index.html) ---------- */
  const isAbout = () => /^#\/about\/?$/.test(location.hash);
  function markAboutLink(on) {
    const a = $("#aboutLink");
    if (!a) return;
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  function renderAbout(focus) {
    flushNotes();
    current = null; // no Surah is open; qj:lastSurah stays, so the app still reopens the last Surah
    ++renderToken;  // a Surah file that is still loading must not draw over this page
    renderSidebar();
    markAboutLink(true);
    document.title = "About · Quran Study Journal";
    el.topbarTitle.textContent = "About";
    el.page.replaceChildren($("#aboutPage").content.cloneNode(true));
    window.scrollTo(0, 0);
    if (focus) $("#aboutTitle").focus({ preventScroll: true });
  }

  function go(num) {
    if (location.hash !== `#/surah/${num}`) location.hash = `#/surah/${num}`;
    else renderSurah(num);
  }

  /* ---------- Events ---------- */
  el.list.addEventListener("click", (e) => {
    const toggle = e.target.closest("[data-toggle]");
    if (toggle) { toggleComplete(Number(toggle.dataset.toggle)); return; }
    const link = e.target.closest("[data-go]");
    if (link) { el.search.value = ""; go(Number(link.dataset.go)); openNav(false); }
  });

  el.filters.addEventListener("click", (e) => {
    const b = e.target.closest("[data-filter]");
    if (!b) return;
    filter = b.dataset.filter;
    store.set(KEY.filter, filter);
    el.search.value = ""; // choosing a filter ends a search
    renderSidebar();
    if (filter === "all") showActive(); // NV-16: the full list opens at the current Surah
  });

  el.page.addEventListener("click", async (e) => {
    if (e.target.closest("[data-print]")) { flushNotes(); window.print(); return; }
    const doneBtn = e.target.closest("[data-done-btn]");
    if (doneBtn && current !== null) { toggleComplete(current, doneBtn); return; }
    const back = e.target.closest("[data-to-index]");
    if (back) { backToIndex(back.dataset.toIndex); return; }
    const retry = e.target.closest("[data-retry]");
    if (retry) { renderSurah(Number(retry.dataset.retry)); return; }
    const c = e.target.closest("[data-copy]");
    if (c) {
      const ok = await copyText(ayahText(c.dataset.copy));
      toast(ok ? "Ayat aur tarjuma copy ho gaye" : "Copy nahi ho saka");
      return;
    }
    const b = e.target.closest("[data-bookmark]");
    if (b) { toggleBookmark(b.dataset.bookmark, b); return; }
    const umc = e.target.closest("[data-um-copy]");
    if (umc) { const ok = await copyText(store.get(umc.dataset.umCopy, "")); toast(ok ? "Note copy ho gayi" : "Copy nahi ho saka"); return; }
    const umd = e.target.closest("[data-um-del]");
    if (umd && isDeletable(umd.dataset.umDel) && window.confirm("Ye unmatched note hamesha ke liye delete ho jayegi (purane app version mein bhi wapas nahi aayegi). Pehle copy ya Export kar lein. Delete karein?")) {
      const ok = deleteUnmatched(umd.dataset.umDel);
      if (current !== null) renderUnmatched(current);
      renderSidebar();
      toast(ok ? "Note delete ho gayi" : "Delete nahi ho saki");
    }
  });

  el.search.addEventListener("input", () => {
    renderSidebar();
    if (el.search.value.trim()) showFirst(); else showActive(); // emptied: same as the clear button
  });
  el.searchClear.addEventListener("click", () => { el.search.value = ""; renderSidebar(); el.search.focus(); showActive(); }); // focus first: on short windows it scrolls the menu (NV-17)
  const paraJump = $("#paraJump");
  if (paraJump) {
    paraJump.innerHTML = '<option value="">Para par jayein…</option>' + PARAS.map((p) => `<option value="${p.number}">Para ${p.number} · ${esc(p.name)} (${p.start})</option>`).join("");
    paraJump.addEventListener("change", () => {
      const p = PARAS.find((x) => String(x.number) === paraJump.value);
      paraJump.value = "";
      if (p) { el.search.value = ""; renderSidebar(); location.hash = paraLink(p); openNav(false); }
    });
  }
  el.menuBtn.addEventListener("click", () => openNav(!document.body.classList.contains("nav-open")));
  el.scrim.addEventListener("click", () => openNav(false));
  el.menuClose.addEventListener("click", () => openNav(false));
  // Moves keyboard focus only: the address (and so the open Surah) and the reading place stay as they are.
  el.skipLink.addEventListener("click", (e) => { e.preventDefault(); el.main.focus({ preventScroll: true }); });
  el.printTop.addEventListener("click", () => { flushNotes(); window.print(); });
  el.exportBtn.addEventListener("click", exportNotes);
  const exportLegacyBtn = $("#exportLegacyBtn");
  if (exportLegacyBtn) exportLegacyBtn.addEventListener("click", exportLegacy);
  el.importBtn.addEventListener("click", () => el.importFile.click());
  el.importFile.addEventListener("change", () => {
    importNotes(el.importFile.files[0]);
    el.importFile.value = "";
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    // NV-15: the browser may empty the box without an "input" event, which left the old results in the list.
    if (document.activeElement === el.search && el.search.value) { el.search.value = ""; renderSidebar(); showActive(); }
    openNav(false);
  });

  // iPhone Safari may suspend the page without warning — write pending notes first.
  window.addEventListener("pagehide", flushNotes);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushNotes(); });

  const aboutLink = $("#aboutLink");
  if (aboutLink) aboutLink.addEventListener("click", () => openNav(false));

  window.addEventListener("hashchange", () => {
    if (isAbout()) { renderAbout(true); return; }
    const h = parseHash();
    if (!h) return;
    if (h.num === current && h.ayah && SURAH_CONTENT[h.num]) {
      const t = document.getElementById(`ayah-${h.ayah}`);
      if (t) {
        t.scrollIntoView({ block: "start", behavior: "smooth" });
        t.classList.add("flash");
        setTimeout(() => t.classList.remove("flash"), 1600);
        return;
      }
    }
    renderSurah(h.num, h.ayah);
  });

  /* ---------- Init ---------- */
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  if (!migration.done) toast(`Notes migration ruk gayi (${migration.why}). Purana tareeqa jaari hai — data mehfooz hai.`);
  else if (reconcile.adopted || reconcile.keptBoth) toast(`Purane app version ki ${reconcile.adopted + reconcile.keptBoth} edits shamil ki gayin.`);
  renderProgress();
  renderFilters();
  const start = parseHash();
  if (start) renderSurah(start.num, start.ayah);
  else if (isAbout()) renderAbout(false);
  else {
    const last = Number(store.get(KEY.last, ""));
    go(SURAH_LIST.some((s) => s.number === last) ? last : 114);
  }

  /* ---------- Offline support (service worker, sw.js) ---------- */
  // Registered after the page has loaded, so it never competes with the first render.
  // Browsers without service workers, plain http and file:// simply run without it.
  if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js", { scope: "./", updateViaCache: "none" }).then((reg) => {
        // A new version installs in the background and waits; it takes over only
        // after every open copy of the app is closed, so notes are never interrupted.
        const notify = () => toast("Naya version download ho gaya. App band karke dobara kholne par lagu hoga.");
        if (reg.waiting && navigator.serviceWorker.controller) notify();
        reg.addEventListener("updatefound", () => {
          const w = reg.installing;
          if (w) w.addEventListener("statechange", () => {
            if (w.state === "installed" && navigator.serviceWorker.controller) notify();
          });
        });
      }).catch(() => { /* offline support unavailable; the app works exactly as before */ });
    });
  }
})();
