/**
 * Taiyabah Masjid — the update gate blocks only when it is sure, and fails open.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The one thing this feature must never do is lock out a congregation by
 * mistake. Every test here that is NOT "installed is clearly below a floor we
 * read and parsed" must come back "let them through".
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cmpVersion, needsUpdate, gateDecision, fetchGate, DEFAULT_STORE } from "../../src/app-gate.js";

test("cmpVersion orders dotted versions and rejects junk", () => {
  assert.equal(cmpVersion("2.4.1", "2.5.0"), -1);
  assert.equal(cmpVersion("2.5.0", "2.4.1"), 1);
  assert.equal(cmpVersion("2.4.1", "2.4.1"), 0);
  assert.equal(cmpVersion("2.4", "2.4.0"), 0);
  assert.equal(cmpVersion("2.10.0", "2.9.9"), 1);   // numeric, not lexical
  assert.equal(cmpVersion("abc", "2.4.1"), null);
  assert.equal(cmpVersion("2.4.1", ""), null);
  assert.equal(cmpVersion("2.4.1", undefined), null);
});

test("needsUpdate is true only when installed is parseably below min", () => {
  assert.equal(needsUpdate("2.4.1", "2.5.0"), true);
  assert.equal(needsUpdate("2.5.0", "2.5.0"), false);
  assert.equal(needsUpdate("2.6.0", "2.5.0"), false);
  assert.equal(needsUpdate("2.4.1", "0.0.0"), false);   // the inert default never blocks
  assert.equal(needsUpdate(undefined, "2.5.0"), false); // unparseable installed → open
  assert.equal(needsUpdate("2.4.1", "oops"), false);    // unparseable min → open
});

test("gateDecision picks the platform entry and its url, else the store default", () => {
  const cfg = {
    ios: { min: "2.5.0", url: "https://apps.apple.com/app/id6822250468" },
    android: { min: "2.5.0" },
  };
  assert.deepEqual(gateDecision(cfg, "ios", "2.4.1"), { url: "https://apps.apple.com/app/id6822250468" });
  assert.deepEqual(gateDecision(cfg, "android", "2.4.1"), { url: DEFAULT_STORE.android });
  assert.equal(gateDecision(cfg, "ios", "2.5.0"), null);         // at the floor
  assert.equal(gateDecision(cfg, "web", "2.4.1"), null);         // unknown platform
  assert.equal(gateDecision({}, "ios", "2.4.1"), null);          // no entry
  assert.equal(gateDecision(null, "ios", "2.4.1"), null);        // no config
});

test("gateDecision ignores a non-https url and falls back to the store", () => {
  const cfg = { ios: { min: "2.5.0", url: "javascript:alert(1)" } };
  assert.deepEqual(gateDecision(cfg, "ios", "2.4.1"), { url: DEFAULT_STORE.ios });
});

test("fetchGate blocks when the floor is above the installed version", async () => {
  const fetchImpl = async () => ({ ok: true, json: async () => ({ ios: { min: "2.5.0" } }) });
  assert.deepEqual(await fetchGate("ios", "2.4.1", { fetchImpl }), { url: DEFAULT_STORE.ios });
});

test("fetchGate fails open on a network error", async () => {
  const fetchImpl = async () => { throw new Error("offline"); };
  assert.equal(await fetchGate("ios", "2.4.1", { fetchImpl }), null);
});

test("fetchGate fails open on a non-200", async () => {
  const fetchImpl = async () => ({ ok: false, status: 500, json: async () => ({}) });
  assert.equal(await fetchGate("ios", "2.4.1", { fetchImpl }), null);
});

test("fetchGate fails open on unparseable JSON", async () => {
  const fetchImpl = async () => ({ ok: true, json: async () => { throw new Error("bad json"); } });
  assert.equal(await fetchGate("android", "2.4.1", { fetchImpl }), null);
});

test("fetchGate lets a current build through", async () => {
  const fetchImpl = async () => ({ ok: true, json: async () => ({ ios: { min: "2.4.1" } }) });
  assert.equal(await fetchGate("ios", "2.4.1", { fetchImpl }), null);
});
