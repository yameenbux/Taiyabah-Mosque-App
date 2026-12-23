/**
 * Taiyabah Masjid — keeping the home-screen widgets on the live timetable.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * src/timetable.js is the one place that knows the effective timetable: the
 * bundled floor with every downloaded year and correction laid over it, and it
 * calls announce() — which onTimetable() listens to — whenever that changes.
 * The widgets read their own baked copy and never saw those corrections.
 *
 * This is the bridge between the two. It writes the effective timetable to the
 * widgets' shared store and asks them to redraw: once at startup (so a widget
 * is right the moment the app is opened, even before the weekly re-check runs)
 * and again on every announce() (so a committee correction reaches the home
 * screen as soon as the app has it).
 *
 * The effective timetable is ALREADY the widget's shape — days keyed by
 * yyyy-MM-dd, each with jamaat, begins and, on Fridays, jummah — so there is
 * nothing to transform: { days: allDays() } is exactly what the widget decodes.
 *
 * The write itself is a no-op off a real device and never throws (see
 * ../modules/widget-timetable), so this mounts unconditionally.
 */
import { allDays, onTimetable } from "./timetable";
import { writeWidgetTimetable } from "../modules/widget-timetable";

/* A day is well-formed for the widget when begins and jamaat are objects whose
   every value is a string "HH:MM". hijri and jummah are optional on both
   platforms and are left as they are.

   WHY THIS GUARD EXISTS. The iOS widget decodes the whole file at once with a
   STRICT decoder — begins and jamaat are non-optional [String:String], so a
   single day carrying a null time value (say a committee edit that cleared a
   field in the database) makes the ENTIRE decode throw, and iOS silently drops
   back to the bundled floor. One bad day would disable live updates for every
   day on iOS. Dropping only the malformed day instead keeps every good day
   live. Today allDays() is built from the bundled years and fromRows(), which
   never emit a null, so this drops nothing; it is here so a future bad row
   cannot take the whole iOS path down with it. */
function wellFormed(day) {
  if (!day || typeof day !== "object") return false;
  for (const col of ["begins", "jamaat"]) {
    const m = day[col];
    if (!m || typeof m !== "object") return false;
    for (const k of Object.keys(m)) if (typeof m[k] !== "string") return false;
  }
  return true;
}

/** The effective timetable narrowed to days the widgets can decode. */
export function widgetDays(all) {
  const out = {};
  for (const iso of Object.keys(all || {})) if (wellFormed(all[iso])) out[iso] = all[iso];
  return out;
}

/**
 * Start mirroring the live timetable to the widgets. Writes once immediately,
 * then on every timetable change.
 *
 * The dependencies are injectable so the wiring can be tested under Node
 * without the native module or AsyncStorage; the defaults are the real ones.
 *
 * @returns {() => void} unsubscribe — stops listening for further changes.
 */
export function startWidgetSync({
  write = writeWidgetTimetable,
  days = allDays,
  subscribe = onTimetable,
} = {}) {
  const push = () => {
    try { write({ days: widgetDays(days()) }); } catch { /* a courtesy, never fatal */ }
  };
  push();                      // the floor, right away
  return subscribe(push);      // and every correction after it
}
