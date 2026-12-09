/* =========================================================
   Quran Journal — service worker (PWA Phase 2A)

   Caches only the app's own static files. It never touches the
   notes, bookmarks or settings, which live in localStorage.

   RELEASE RULE: any change to a file in SHELL_FILES needs a new
   SHELL_VERSION, and any change to a surahs/NNN.js file needs a new
   SURAH_VERSION. Without the bump, installed apps keep the old copy.
   ========================================================= */
"use strict";

const SHELL_VERSION = "2026-12-09.1";
const SURAH_VERSION = "2026-12-09.1";

// Origin-wide cache names: GitHub Pages serves every repository of an
// account from one origin, so the names carry this app's own prefix.
const PREFIX = "quran-journal-";
const SHELL_CACHE = PREFIX + "shell-" + SHELL_VERSION;
const SURAH_CACHE = PREFIX + "surahs-" + SURAH_VERSION;

// Paths are relative to this file, so the app works at a domain root
// or under a sub-path such as /quran-journal/.
const SHELL_FILES = [
  "index.html",
  "styles.css",
  "quran-arabic.js",
  "quran-arabic-21-77.js",
  "quran-arabic-1-20.js",
  "surahs-data.js",
  "reflection-ids.js",
  "app.js",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png",
];

const BASE = new URL("./", self.location.href);
const SHELL_URLS = SHELL_FILES.map((p) => new URL(p, BASE).href);
const INDEX_URL = new URL("index.html", BASE).href;
const SURAH_PATH = /^surahs\/\d{3}\.js$/;

// A response is stored only if it is a complete, successful, same-origin answer.
function cacheable(res) {
  return !!res && res.ok && res.status === 200 && res.type === "basic" && !res.redirected;
}

/* ---------- Install: download the whole shell, or nothing ---------- */
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    // Fetch everything first; a single failure rejects install and the
    // previously installed version (if any) stays in charge.
    const responses = await Promise.all(SHELL_URLS.map(async (url) => {
      const res = await fetch(new Request(url, { cache: "reload" }));
      if (!cacheable(res)) throw new Error(`precache failed: ${url} (${res.status} ${res.type})`);
      return [url, res];
    }));
    const cache = await caches.open(SHELL_CACHE);
    await Promise.all(responses.map(([url, res]) => cache.put(url, res)));
    // No skipWaiting(): an update waits until every open copy of the app
    // is closed, so a running page never switches files underneath itself.
  })());
});

/* ---------- Activate: remove this app's outdated caches only ---------- */
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keep = new Set([SHELL_CACHE, SURAH_CACHE]);
    const names = await caches.keys();
    await Promise.all(names
      .filter((n) => n.startsWith(PREFIX) && !keep.has(n))
      .map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

/* ---------- Fetch ---------- */
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;                       // never intercept writes
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;        // fonts etc.: browser handles them
  if (!url.href.startsWith(BASE.href)) return;            // outside this app's folder

  const rel = url.pathname.slice(BASE.pathname.length);

  if (req.mode === "navigate") {
    if (rel === "" || rel === "index.html") event.respondWith(appPage(req));
    return;                                               // other pages: network untouched
  }
  if (SURAH_PATH.test(rel)) {
    event.respondWith(surahFile(req));
    return;
  }
  const shellUrl = url.origin + url.pathname;             // ignore ?query on shell files
  if (SHELL_URLS.includes(shellUrl)) {
    event.respondWith(shellFile(req, shellUrl));
  }
  // Anything else (tools/, reports, unknown paths) goes to the network untouched.
});

// Cache Storage is best-effort: if it fails (storage full, unavailable, evicted),
// a read counts as a cache miss and a write is skipped, so the network answer
// still reaches the app. Network failures themselves are never hidden.
async function cacheRead(url, cacheName) {
  try {
    return (await caches.match(url, { cacheName })) || null;
  } catch (err) {
    return null;
  }
}

// The app page: the cached copy of this version, so the page and its scripts
// always come from the same release; the network only if it is not cached.
async function appPage(req) {
  const cached = await cacheRead(INDEX_URL, SHELL_CACHE);
  if (cached) return cached;
  try {
    return await fetch(req);
  } catch (err) {
    return new Response(
      "<!DOCTYPE html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>" +
      "<title>Quran Journal — offline</title><p style='font-family:sans-serif;padding:2rem'>" +
      "Internet nahi hai aur app abhi offline ke liye tayyar nahi. Internet ke saath dobara kholein.</p>",
      { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
}

// App files: the cached copy of this version; the network only if missing.
async function shellFile(req, shellUrl) {
  const cached = await cacheRead(shellUrl, SHELL_CACHE);
  return cached || fetch(req);
}

// Surah notes: cached on first successful load, then served from the cache.
async function surahFile(req) {
  const key = new URL(req.url);
  key.search = "";
  let cache = null;
  try {
    cache = await caches.open(SURAH_CACHE);
    const cached = await cache.match(key.href);
    if (cached) return cached;
  } catch (err) {
    // cache unavailable: fall through to the network
  }
  const res = await fetch(req);                           // offline: rejects, app shows its own message
  if (cache && cacheable(res)) {
    try {
      await cache.put(key.href, res.clone());
    } catch (err) {
      // storage full or unavailable: the surah still loads, it just isn't saved
    }
  }
  return res;
}
