/**
 * Taiyabah Masjid — the live install ping's decision and id.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The IO lives in install-ping.js, which imports react-native and expo-constants
 * and cannot run under Node; the parts worth testing — WHEN it pings and the id
 * it pings with — are in install-ping-core.js, which imports nothing native.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { due, dayKey, newAnon } from "../../src/install-ping-core.js";

test("a device with no prior ping is due", () => {
  assert.equal(due(null, "2026-12-21"), true);
  assert.equal(due(undefined, "2026-12-21"), true);
  assert.equal(due("", "2026-12-21"), true);
});

test("a device already counted today is not due again", () => {
  assert.equal(due("2026-12-21", "2026-12-21"), false);
});

test("a new day makes the device due once more", () => {
  assert.equal(due("2026-12-20", "2026-12-21"), true);
});

test("dayKey is a zero-padded London calendar day", () => {
  /* Month is zero-based in Date; a January day must read 01, not 1, or two
     different days would collapse to the same key. */
  assert.equal(dayKey(new Date(2026, 0, 5, 23, 59, 0)), "2026-01-05");
  assert.equal(dayKey(new Date(2026, 11, 21, 0, 0, 0)), "2026-12-21");
});

test("newAnon is a well-formed, unique v4 uuid", () => {
  const re = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const id = newAnon();
    assert.match(id, re);
    assert.equal(seen.has(id), false, "ids must not collide");
    seen.add(id);
  }
});
