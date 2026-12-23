/**
 * Taiyabah Masjid — the widget-timetable bridge is a safe no-op off-device.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The native module exists only on a phone. Everywhere else — the web app, a
 * test run under Node — writeWidgetTimetable must return false and never throw,
 * so a single call site can write the timetable without first asking which
 * platform it is on. If this ever threw, startWidgetSync would crash on mount
 * in the web shell.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeWidgetTimetable } from "../../modules/widget-timetable/index.js";

test("writeWidgetTimetable resolves false, and does not throw, with no native module", async () => {
  const r = await writeWidgetTimetable({ days: { "2026-12-23": { jamaat: {}, begins: {} } } });
  assert.equal(r, false);
});

test("writeWidgetTimetable tolerates an empty object", async () => {
  assert.equal(await writeWidgetTimetable({ days: {} }), false);
});
