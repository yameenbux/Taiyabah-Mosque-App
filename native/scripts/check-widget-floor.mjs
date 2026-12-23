/**
 * Taiyabah Masjid — the widgets' floor matches the app's bundled years.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * targets/widget/timetable.json (baked into both widgets) must equal the merge
 * of src/data/timetable-2026.json + timetable-2027.json — the same two years
 * the app bundles. If someone edits a bundled year and forgets to re-bake, a
 * phone that never opens the app shows times the app itself no longer agrees
 * with, and on 1 January it goes blank unless the next year is present. This
 * fails the build in that case and names the fix.
 */
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { mergedDays } from "./bake-widget-timetable.mjs";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const FLOOR = path.resolve(DIR, "..", "targets/widget/timetable.json");

const committed = JSON.parse(fs.readFileSync(FLOOR, "utf8")).days;
const expected = mergedDays();

try {
  assert.deepEqual(committed, expected);
  assert.ok(committed["2027-01-01"],
    "the floor has no 2027 — widgets would go blank on New Year's Day");
} catch (e) {
  console.error("widget floor is stale: targets/widget/timetable.json does not match " +
    "the app's bundled years.\nRun:  node scripts/bake-widget-timetable.mjs\n");
  console.error(e.message);
  process.exit(1);
}

console.log(`widget floor matches the app's bundled years — ${Object.keys(expected).length} days, 2027 present`);
