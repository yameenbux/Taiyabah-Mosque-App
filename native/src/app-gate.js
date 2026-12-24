/**
 * Taiyabah Masjid — the "you must update" gate.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * WHY THIS EXISTS. Some fixes are native and can only reach a phone through a
 * store update — and a store update is the one thing we cannot push: a person
 * can sit on an old build for months. When a release carries something people
 * MUST have (a broken payment flow, a wrong jamāʿah time baked into a widget, a
 * security fix), this lets the masjid say so: the app reads a minimum required
 * version from a file the masjid controls, and if the installed version is
 * below it, shows a single screen asking the person to update, with the button
 * that opens the store.
 *
 * IT FAILS OPEN, ALWAYS. A gate that locks people out when it is WRONG is far
 * worse than the stale build it was meant to replace — a typo in the config, a
 * network blip, an unparseable version, and the whole congregation is staring
 * at a wall they cannot pass. So every path that is not a clear, confident
 * "this installed version is below the required one, read from a file we
 * reached and parsed" returns "do not block". The default config ships every
 * platform at "0.0.0", which blocks nobody; the gate is inert until the masjid
 * deliberately raises the floor.
 *
 * WHERE THE FLOOR LIVES. app-gate.json at the app's own host — the same origin
 * the privacy and delete-data pages are served from — so the masjid raises the
 * floor by editing one file, with no release and no database. It is read on
 * launch, so a phone that is online when opened sees the floor move.
 */

/* The app's own origin (Pages), where app-gate.json is served. Kept on this
   host, not the marketing site, because this is the app's own infrastructure
   and does not move when the website is rebranded. */
export const GATE_URL = "https://taiyabahapp.ysbdesigns.uk/app-gate.json";

/* The store listings, used only when the config omits a url. The masjid can
   override per platform in app-gate.json. */
export const DEFAULT_STORE = {
  ios: "https://apps.apple.com/app/id6822250468",
  android: "https://play.google.com/store/apps/details?id=com.taiyabahmasjid.app",
};

/* "2.4.1" -> [2,4,1]. null for anything that is not a dotted run of integers,
   so a junk version can never be compared — it fails open at the caller. */
function parseVersion(v) {
  if (typeof v !== "string") return null;
  const parts = v.trim().split(".");
  if (!parts.length || parts.some(p => !/^\d+$/.test(p))) return null;
  return parts.map(p => parseInt(p, 10));
}

/**
 * Compare two dotted versions. -1 if a<b, 0 if equal, 1 if a>b, and null if
 * either cannot be parsed (so the caller does not block on a guess).
 */
export function cmpVersion(a, b) {
  const pa = parseVersion(a), pb = parseVersion(b);
  if (!pa || !pb) return null;
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x < y) return -1;
    if (x > y) return 1;
  }
  return 0;
}

/** True only when `installed` is a parseable version strictly below a
    parseable `min`. Anything unparseable fails open (false). */
export function needsUpdate(installed, min) {
  return cmpVersion(installed, min) === -1;
}

/**
 * Turn a fetched config object into a decision. Returns `{ url }` when the
 * person must update, or null to let them through. Never throws.
 */
export function gateDecision(config, platform, installed) {
  try {
    const entry = config && config[platform];
    if (!entry || typeof entry !== "object") return null;
    if (!needsUpdate(installed, entry.min)) return null;
    const url = (typeof entry.url === "string" && /^https:\/\//.test(entry.url))
      ? entry.url
      : DEFAULT_STORE[platform];
    return url ? { url } : null;
  } catch {
    return null;
  }
}

/**
 * Read the floor and decide. Returns `{ url }` to block, or null. Fails open on
 * any error — network, timeout, non-200, bad JSON — so a person is only ever
 * stopped by a floor we actually reached, parsed and found them below.
 *
 * `fetchImpl` and `timeoutMs` are injectable for testing.
 */
export async function fetchGate(platform, installed, { fetchImpl, timeoutMs = 4000 } = {}) {
  const doFetch = fetchImpl || (typeof fetch !== "undefined" ? fetch : null);
  if (!doFetch) return null;
  let timer = null;
  try {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    if (ctrl) timer = setTimeout(() => ctrl.abort(), timeoutMs);
    /* Cache-busted: a floor that has just been raised must be seen on the next
       launch, not served from a stale cache. */
    const res = await doFetch(GATE_URL + "?t=" + Date.now(), ctrl ? { signal: ctrl.signal } : undefined);
    if (timer) { clearTimeout(timer); timer = null; }
    if (!res || !res.ok) return null;
    const config = await res.json();
    return gateDecision(config, platform, installed);
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
