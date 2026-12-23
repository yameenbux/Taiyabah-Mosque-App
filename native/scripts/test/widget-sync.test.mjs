/**
 * Taiyabah Masjid — the widget sync writes at startup and on every change.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The bug this guards against: widgets that only update "later". If the sync
 * wrote only when a correction arrived, a widget would stay on its baked copy
 * from launch until the weekly re-check happened to find a change — which for
 * most people is never. So it must write ONCE at startup from whatever the app
 * already holds, and AGAIN on each announce().
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { startWidgetSync, widgetDays } from "../../src/widget-sync.js";

test("widgetDays keeps well-formed days and drops malformed ones", () => {
  const all = {
    "2026-12-23": { hijri: "x", begins: { isha: "17:48" }, jamaat: { isha: "19:30" } },
    "2026-12-24": { begins: { isha: "17:49" }, jamaat: { isha: null } },   // null time → drop
    "2026-12-25": { begins: { isha: "17:50" } },                           // no jamaat → drop
    "2026-12-26": { jamaat: { isha: "18:30" } },                           // no begins → drop
    "2026-12-27": "nonsense",                                              // not an object → drop
  };
  const kept = widgetDays(all);
  assert.deepEqual(Object.keys(kept), ["2026-12-23"]);
  assert.deepEqual(kept["2026-12-23"], all["2026-12-23"]);
});

test("widgetDays tolerates empty / missing input", () => {
  assert.deepEqual(widgetDays({}), {});
  assert.deepEqual(widgetDays(undefined), {});
});

test("startWidgetSync writes only well-formed days", () => {
  const all = {
    "2026-12-23": { begins: { isha: "17:48" }, jamaat: { isha: "19:30" } },
    "2026-12-24": { begins: {}, jamaat: { isha: null } },
  };
  let written = null;
  startWidgetSync({ write: o => { written = o; }, days: () => all, subscribe: () => () => {} });
  assert.deepEqual(Object.keys(written.days), ["2026-12-23"]);
});

test("writes once at startup with { days: allDays() }", () => {
  const calls = [];
  const theDays = { "2026-12-23": { jamaat: { isha: "18:30" }, begins: {} } };
  startWidgetSync({ write: o => calls.push(o), days: () => theDays, subscribe: () => () => {} });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], { days: theDays });
});

test("writes again when the timetable announces a change", () => {
  const calls = [];
  let listener = null;
  startWidgetSync({
    write: o => calls.push(o),
    days: () => ({ a: 1 }),
    subscribe: fn => { listener = fn; return () => {}; },
  });
  assert.equal(calls.length, 1);            // startup
  listener();                               // a correction arrives
  assert.equal(calls.length, 2);
});

test("returns the unsubscribe handed back by subscribe", () => {
  let off = false;
  const stop = startWidgetSync({
    write: () => {},
    days: () => ({}),
    subscribe: () => () => { off = true; },
  });
  stop();
  assert.equal(off, true);
});

test("a throwing writer does not take the app down", () => {
  assert.doesNotThrow(() =>
    startWidgetSync({ write: () => { throw new Error("boom"); }, days: () => ({}), subscribe: () => () => {} }));
});
