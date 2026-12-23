/**
 * Taiyabah Masjid — baking the widgets' floor timetable.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * targets/widget/timetable.json is the timetable that ships INSIDE the widgets
 * — the iOS bundle carries it, and plugins/with-android-widget.js copies it to
 * res/raw — so a widget works on a phone that has never opened the app. It is a
 * floor, not a ceiling: once the app runs, widget-sync.js writes the live
 * timetable over it (with every committee correction) and the widgets prefer
 * that.
 *
 * THE FLOOR MUST MATCH THE APP'S OWN BUNDLED YEARS. The app bundles
 * src/data/timetable-2026.json and timetable-2027.json and merges them in
 * src/timetable.js; the widget floor is exactly that merge. It used to be 2026
 * alone, which meant a phone that never opened the app had a blank widget on 1
 * January 2027. This script regenerates the floor from both years so the two
 * never drift; scripts/check-widget-floor.mjs fails the build if they do.
 *
 * Run it whenever a bundled year file changes:  node scripts/bake-widget-timetable.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const NATIVE = path.resolve(DIR, "..");

const YEARS = [2026, 2027];
const OUT = path.join(NATIVE, "targets/widget/timetable.json");

export function mergedDays() {
  /* Later years over earlier ones — the same spread order as src/timetable.js,
     so if a year ever carried a correction to the one before it, the later
     file wins here too. The two do not overlap today. Keys sorted so the file
     is stable across runs and a diff shows only real changes. */
  const merged = {};
  for (const y of YEARS) {
    const file = path.join(NATIVE, "src/data", `timetable-${y}.json`);
    const days = JSON.parse(fs.readFileSync(file, "utf8")).days;
    for (const k of Object.keys(days)) merged[k] = days[k];
  }
  const out = {};
  for (const k of Object.keys(merged).sort()) out[k] = merged[k];
  return out;
}

export function floorObject() {
  return {
    _generated: "scripts/bake-widget-timetable.mjs — the merge of the app's bundled years; do not edit by hand",
    years: YEARS,
    timezone: "Europe/London",
    days: mergedDays(),
  };
}

/* Run directly (not merely imported by the check). */
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(OUT, JSON.stringify(floorObject(), null, 1) + "\n");
  const n = Object.keys(mergedDays()).length;
  console.log(`baked ${OUT} — ${n} days across ${YEARS.join(", ")}`);
}
