/**
 * Taiyabah Masjid — is this build behind the store?
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The decision an "update available" nudge rests on, kept here on its own —
 * pure, phone-free arithmetic on version strings — so it can be unit-tested
 * without a device and reused by the banner.
 *
 * The rule is deliberately timid: a nudge only appears when we KNOW the
 * installed version and KNOW a strictly newer one is live in the store. Any
 * missing, blank or malformed value (a failed store lookup, a web build with
 * no native version, a surprise non-numeric string) returns false, because a
 * wrong "please update" is worse than a missed one — it sends somebody to the
 * store for a version that may not be there.
 */

/* Compare two dotted numeric version strings. Returns -1 if a < b, 1 if a > b,
   0 if equal. Missing parts count as 0, so "2.5" and "2.5.0" are equal; a
   non-numeric part counts as 0 too. */
export function cmpVersion(a, b) {
  const pa = String(a == null ? "" : a).split(".");
  const pb = String(b == null ? "" : b).split(".");
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const x = parseInt(pa[i], 10) || 0;
    const y = parseInt(pb[i], 10) || 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

const CLEAN = /^\d+(\.\d+){0,3}$/;

/* True only when `installed` is a clean version, `latest` is a clean version,
   and `installed` is strictly older. Everything else is false. */
export function updateNeeded(installed, latest) {
  if (!CLEAN.test(String(installed || "")) || !CLEAN.test(String(latest || ""))) return false;
  return cmpVersion(installed, latest) < 0;
}
