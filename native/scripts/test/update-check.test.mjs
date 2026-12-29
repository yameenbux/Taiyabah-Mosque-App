/**
 * Taiyabah Masjid — the "is this build behind the store?" decision.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The banner sends people to the store, so the cost of a wrong "yes" is real:
 * somebody chasing an update that is not there. These pin the timidity — only
 * a known-older installed version against a known store version is "behind",
 * and the case that matters today, 2.4.1 against a live 2.5.0, is asserted
 * head-on.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cmpVersion, updateNeeded } from "../../src/update-check.js";

test("cmpVersion orders dotted numeric versions", () => {
  assert.equal(cmpVersion("2.4.1", "2.5.0"), -1);
  assert.equal(cmpVersion("2.5.0", "2.4.1"), 1);
  assert.equal(cmpVersion("2.5.0", "2.5.0"), 0);
  /* missing trailing parts are zero, so these are equal, not different */
  assert.equal(cmpVersion("2.5", "2.5.0"), 0);
  assert.equal(cmpVersion("2.5.0", "2.5"), 0);
  /* a later minor beats a bigger patch on an earlier minor */
  assert.equal(cmpVersion("2.4.9", "2.5.0"), -1);
  /* two-digit parts compare as numbers, not strings */
  assert.equal(cmpVersion("2.9.0", "2.10.0"), -1);
});

test("updateNeeded: the live case — a 2.4.1 phone with 2.5.0 in the store", () => {
  assert.equal(updateNeeded("2.4.1", "2.5.0"), true);
});

test("updateNeeded is false when current or ahead", () => {
  assert.equal(updateNeeded("2.5.0", "2.5.0"), false);
  assert.equal(updateNeeded("2.6.0", "2.5.0"), false);
});

test("updateNeeded never nags on a missing or malformed value", () => {
  assert.equal(updateNeeded(null, "2.5.0"), false);        // web build: no native version
  assert.equal(updateNeeded("2.4.1", null), false);        // store lookup failed
  assert.equal(updateNeeded(undefined, undefined), false);
  assert.equal(updateNeeded("", "2.5.0"), false);
  assert.equal(updateNeeded("2.4.1", ""), false);
  assert.equal(updateNeeded("beta", "2.5.0"), false);      // non-numeric installed
  assert.equal(updateNeeded("2.4.1", "v2.5"), false);      // non-numeric latest
});
