# Widgets that follow the live timetable — design

**Date:** 2026-12-23
**Status:** approved (user chose "Build native bridge")

## Intent and the why

A Salah time changed in the committee database (Isha → 18:30 for a date
range). The change reached the **in-app Times screen** — the app fetches the
published timetable live via `prayer_year()` and merges it over the bundled
floor in `src/timetable.js`. It did **not** reach the **home-screen widgets**.

Root cause (confirmed): both widgets read a timetable that is **baked into the
app at build time** — iOS reads `targets/widget/timetable.json` from its
bundle, Android reads the same file copied to `res/raw/taiyabah_timetable.json`
by `plugins/with-android-widget.js`. The running app has **no code** that
writes updated times into the widgets' shared store, and nothing that asks
WidgetKit (`WidgetCenter.reloadAllTimelines()`) or Android
(`AppWidgetManager`) to redraw from fresh data. The iOS widget already prefers
an App Group file if one exists (`Source.load()` in `targets/widget/index.swift`),
but nothing ever writes it.

Today's baked entry for 2026-12-23 is Isha **19:30** — exactly the stale time
on the home screen. The baked file also contains **only 2026**, so in ~9 days
every widget flips to "Timetable not published yet".

## Goals

1. When the app's effective timetable changes (launch sync or a correction),
   the widgets show the new times without a new app release.
2. The bundled floor includes 2027, so a phone that never opens the app does
   not go blank on 1 Jan 2027.
3. iOS and Android reach parity — same data, same shape, same behaviour.

## Non-goals / anti-goals

- No change to how the widgets look or lay out, or to their timeline logic.
- No new runtime permissions (no `SCHEDULE_EXACT_ALARM`).
- No server, no push: the write is local, driven by the existing
  `syncTimetable()` the app already runs on launch.
- Do not make the floor carry DB corrections — the floor stays the published
  timetable; corrections ride the live bridge.

## Constraints (from CLAUDE.md and the codebase)

- **Native, not OTA.** A native module ships only in a store build, on **both**
  Google Play and the App Store, at the same `expo.version`.
- The iOS widget's Swift `Day` decoder requires `jamaat` and `begins`, with
  `jummah?` and `hijri?` optional. The app's day records already carry all
  four, so `{ days: allDays() }` is already the widget's exact shape.
- App Group id is `group.com.taiyabahmasjid.app`, declared on both the app
  (`app.json` ios.entitlements) and the widget (`targets/widget/expo-target.config.js`).
- The iOS/Android widget copies of `timetable.json` must stay identical
  (`plugins/with-android-widget.js` copies the iOS one), and the floor is a
  build-time artifact checked by the gate.
- Before pushing: `cd native && npm run check` green.

## Approaches considered

- **A — Re-bake the floor only.** Regenerate the baked JSON with current data +
  2027, rebuild both stores. Fixes today and the 2027 blank but goes stale at
  the next correction. Rejected as the sole fix: it does not meet goal 1.
- **B — Native bridge + re-bake (chosen).** A local Expo module writes
  `{ days: allDays() }` into the shared store and triggers a widget reload
  whenever the timetable changes; the floor is re-baked from the app's bundled
  years so it carries 2027. Meets all three goals. One native build per store.
- **C — Server-pushed widget data.** Rejected: needs push infrastructure the
  free tier cannot carry, for a timetable that is already on the device.

## The how (decided)

A local Expo module `modules/widget-timetable/`, mirroring the existing
`modules/live-activity/` module:

- **iOS (Swift, ExpoModulesCore):** `AsyncFunction("write")(json)` writes the
  string to `<AppGroup>/timetable.json` in the `group.com.taiyabahmasjid.app`
  container, then `WidgetCenter.shared.reloadAllTimelines()`. iOS-guarded;
  returns false where unavailable.
- **Android (Kotlin, ExpoModulesCore):** `write(json)` writes to
  `filesDir/taiyabah_widget_timetable.json`, then broadcasts `APPWIDGET_UPDATE`
  to `NextJamaahWidget` so it redraws.
- **JS (`modules/widget-timetable/index.js`):** optional native module, no-op
  off-device, mirroring `live-activity/index.js`.

- **Android reader change** (`NextJamaahWidget.java` `timetable()`): prefer
  `filesDir/taiyabah_widget_timetable.json` when present and parseable, else
  fall back to `res/raw/taiyabah_timetable` (unchanged behaviour when no file
  has been written). Same return (`days` object), same null-on-failure.

- **JS wiring (`src/widget-sync.js`):** subscribe once via `onTimetable()`;
  on change (and once at startup) call the native `write(JSON.stringify({
  days: allDays() }))`. Mounted beside the existing keep-* effects.

- **Floor re-bake (`scripts/bake-widget-timetable.mjs`):** write
  `targets/widget/timetable.json` = `{ days: { ...2026, ...2027 } }` from the
  app's bundled `src/data/timetable-2026.json` + `timetable-2027.json`. A gate
  check (`check-widget-floor`) asserts the committed floor equals that merge,
  so it cannot drift.

## What is left to the builder

- Exact Kotlin/Swift idiom within the stated signatures.
- Where in the mount tree `widget-sync` is attached (beside keep-activity).
- The gate check's exact assertions, following existing check-script style.

## Verification limits (stated honestly)

This cloud session has no Xcode/Android SDK build, so Swift/Kotlin are **not
compiled** here. Verified here: the JS serializer and re-bake via `npm run
check`, the floor JSON validity and 2027 coverage, and code review against the
existing live-activity module. Native compile + the actual store builds happen
off-session.

## Review follow-ups applied (fresh reviewer, 2026-12-23)

Review found no blocking build issues. Three non-blocking items were folded in:

1. **Write-side validation (`widgetDays` in `src/widget-sync.js`).** The iOS
   widget decodes the whole file with a strict decoder, so one malformed day
   (e.g. a null time value from a future DB edit) would silently disable live
   updates for *every* day on iOS. The bridge now writes only well-formed days
   (begins + jamaat present with string values), so one bad day drops only
   itself. Today's data is all valid, so this drops nothing now.
2. **Robust Android read (`daysFromFile`).** Fills the buffer in a loop rather
   than a single `read()`, so a short read on the ~180 KB file can't drop the
   live file back to the floor.
3. Corrected the stale "not yet wired" comment in
   `targets/widget/expo-target.config.js` (the iOS widget is wired in now).

Residual, accepted: the iOS decoder stays strict (parity hardening lives on the
write side); the floor-drift check and native build are the remaining gates.
