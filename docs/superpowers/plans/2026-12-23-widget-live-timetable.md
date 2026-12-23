# Widget live timetable — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the home-screen widgets follow the app's live timetable instead of a build-time baked copy, and carry 2027 in the floor.

**Architecture:** A local Expo module (`modules/widget-timetable`, iOS Swift + Android Kotlin, mirroring `modules/live-activity`) writes `{ days: allDays() }` into the widgets' shared store and triggers a reload whenever `onTimetable` fires. The Android widget reader prefers that written file over `res/raw`. A bake script + gate check keep the bundled floor equal to the app's bundled years.

**Tech Stack:** Expo modules (ExpoModulesCore), React Native JS, Swift (WidgetKit), Kotlin (AppWidgetManager), Node ESM test/check scripts.

**Spec:** `docs/superpowers/specs/2026-12-23-widget-live-timetable-design.md`

## Global Constraints

- Native module ships only in a store build, on **both** Play and App Store, same `expo.version`. Not OTA-able.
- Widget `Day` shape: `{ jamaat, begins, jummah?, hijri? }`; `{ days: allDays() }` is already this shape — do not reshape.
- App Group id `group.com.taiyabahmasjid.app` (already on app + widget).
- iOS and Android `timetable.json` copies stay identical (`with-android-widget.js` copies the iOS one).
- `cd native && npm run check` must be green before push; `check-everything`/`check-back-button` need `python3 -m http.server 8111` at repo root.
- No new runtime permissions.

## Review Focus

- **Write before any sync (cold start).** `widget-sync` must write once at startup from the bundled floor, not only on a later change — Task 4 step asserts the startup write fires.
- **Corrupt/partial written file on Android.** The reader must fall back to `res/raw` when the written file is absent or unparseable, never render nothing — Task 3 test covers the fallback branch in the logic harness.
- **Off-device / web.** The JS module must be a no-op (return false) where no native module exists — Task 1 test.
- **Floor drift.** The committed floor must equal the merge of the app's bundled years, or a phone that never opens the app gets stale/again-missing days — Task 5 check fails on any mismatch.
- **2027 coverage.** After re-bake the floor must contain 2027 days — Task 5 check asserts a January-2027 key exists.

---

### Task 1: JS module surface (`modules/widget-timetable`)

**Files:**
- Create: `native/modules/widget-timetable/index.js`
- Create: `native/modules/widget-timetable/expo-module.config.json`
- Test: `native/scripts/test/widget-timetable-bridge.test.mjs`

**Interfaces:**
- Produces: `export async function writeWidgetTimetable(obj): Promise<boolean>` — JSON-stringifies `obj` and calls the native module's `write`; returns false (no throw) where the native module is absent.

- [ ] **Step 1: Failing test** — `widget-timetable-bridge.test.mjs`: importing the module under plain Node (no native module) and calling `writeWidgetTimetable({days:{}})` resolves to `false` and does not throw.
- [ ] **Step 2: Run, verify fail** (`node --test scripts/test/widget-timetable-bridge.test.mjs`).
- [ ] **Step 3: Implement** `index.js` mirroring `modules/live-activity/index.js`: `requireOptionalNativeModule("TaiyabahWidgetTimetable")`, guard by `Platform.OS !== "web"`; `writeWidgetTimetable(obj)` → `native.write(JSON.stringify(obj))` in try/catch. `expo-module.config.json` with `platforms: ["apple","android"]`, `apple.modules: ["TaiyabahWidgetTimetableModule"]`, `android.modules: ["com.taiyabahmasjid.app.widget.WidgetTimetableModule"]`.
- [ ] **Step 4: Run, verify pass.**
- [ ] **Step 5: Commit.**

### Task 2: Native writers (iOS Swift + Android Kotlin)

**Files:**
- Create: `native/modules/widget-timetable/ios/TaiyabahWidgetTimetableModule.swift`
- Create: `native/modules/widget-timetable/ios/TaiyabahWidgetTimetable.podspec`
- Create: `native/modules/widget-timetable/android/.../WidgetTimetableModule.kt` (+ `build.gradle`)

**Interfaces:**
- Consumes: Task 1's native module name `TaiyabahWidgetTimetable`, method `write(json: String) -> Bool`.
- Produces: an App Group file `<group.com.taiyabahmasjid.app>/timetable.json` (iOS) and `filesDir/taiyabah_widget_timetable.json` (Android), each the string passed; a widget reload on each platform.

- [ ] **Step 1: iOS Swift** — `Module` named `TaiyabahWidgetTimetable`; `AsyncFunction("write")` writes to `FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.com.taiyabahmasjid.app")?.appendingPathComponent("timetable.json")`, then `if #available(iOS 14.0,*) { WidgetCenter.shared.reloadAllTimelines() }`; return success bool. Podspec mirrors live-activity's (`:ios => '15.1'`, ExpoModulesCore dep).
- [ ] **Step 2: Android Kotlin** — `Module` named `TaiyabahWidgetTimetable`; `AsyncFunction("write")` writes to `appContext.reactContext!!.filesDir` file `taiyabah_widget_timetable.json`, then sends `Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE)` to `NextJamaahWidget` with all widget ids; return bool. Minimal `build.gradle` applying the Expo module convention.
- [ ] **Step 3: Verify shape** — `node scripts/check-targets.mjs` and `check-live-activity.mjs` still pass (no shared-block drift introduced). Native is not compiled here; note that in the commit body.
- [ ] **Step 4: Commit.**

### Task 3: Android reader prefers the written file

**Files:**
- Modify: `native/targets/android-widget/java/com/taiyabahmasjid/app/widget/NextJamaahWidget.java` (`timetable(Context)`)
- Modify/Test: `native/scripts/test/*` logic harness if one exercises `timetable()` (see `check-android-logic.mjs` / `targets/android-widget/test/Harness.java`)

**Interfaces:**
- Consumes: Task 2's Android file `filesDir/taiyabah_widget_timetable.json`.
- Produces: `timetable()` returns the `days` object from the written file when present and parseable, else from `res/raw/taiyabah_timetable` (unchanged otherwise).

- [ ] **Step 1: Failing test** — extend the Android logic check/harness so that, given a written file present, the reader returns its `days`, and given it absent/corrupt, returns the res/raw `days`.
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Implement** — in `timetable()`, first try `new File(context.getFilesDir(), "taiyabah_widget_timetable.json")`; on any failure or missing file, fall through to the existing `openRawResource` path. Keep null-on-total-failure.
- [ ] **Step 4: Run, verify pass**, plus `node scripts/check-android-widget.mjs`.
- [ ] **Step 5: Commit.**

### Task 4: JS wiring — write on launch and on change

**Files:**
- Create: `native/src/widget-sync.js`
- Modify: the mount point beside the other keep-* effects (e.g. `src/App.jsx` or wherever `keep-activity`/`keep-reminders` mount)
- Test: `native/scripts/test/widget-sync.test.mjs`

**Interfaces:**
- Consumes: `allDays`, `onTimetable` from `src/timetable.js`; `writeWidgetTimetable` from Task 1.
- Produces: `export function startWidgetSync(): () => void` — writes `{ days: allDays() }` once immediately, subscribes to `onTimetable` to write again on each change, returns an unsubscribe.

- [ ] **Step 1: Failing test** — with `writeWidgetTimetable` and `onTimetable`/`allDays` stubbed, `startWidgetSync()` calls the writer once at startup with `{days: <allDays>}`, and again when a timetable listener fires.
- [ ] **Step 2: Run, verify fail.**
- [ ] **Step 3: Implement** `widget-sync.js`; mount `startWidgetSync()` once beside the existing keep-* effects (cleanup on unmount).
- [ ] **Step 4: Run, verify pass.**
- [ ] **Step 5: Commit.**

### Task 5: Re-bake the floor + gate check

**Files:**
- Create: `native/scripts/bake-widget-timetable.mjs`
- Create: `native/scripts/check-widget-floor.mjs`
- Modify: `native/package.json` `check` script (append `check-widget-floor`)
- Regenerate: `native/targets/widget/timetable.json`

**Interfaces:**
- Produces: `targets/widget/timetable.json` === `{ days: { ...timetable-2026.days, ...timetable-2027.days } }`; a check that fails on any mismatch and asserts a 2027 key is present.

- [ ] **Step 1: Write `bake-widget-timetable.mjs`** — read `src/data/timetable-2026.json` + `timetable-2027.json`, merge days (2027 over 2026), write `targets/widget/timetable.json` pretty-printed, stable key order.
- [ ] **Step 2: Run it** to regenerate the floor; confirm it now holds a 2027 January key and that 2026-12-23 isha = the published floor (19:30).
- [ ] **Step 3: Write `check-widget-floor.mjs`** — recompute the merge in memory, assert deep-equal to the committed file, and assert `days["2027-01-01"]` exists. Non-zero exit on mismatch.
- [ ] **Step 4: Append** `node scripts/check-widget-floor.mjs` to the `check` script, before the final `check-release`.
- [ ] **Step 5: Run `npm run check`** (with http.server 8111 for the release-stage checks) → green.
- [ ] **Step 6: Commit.**

### Task 6: Full gate + bump version note

**Files:**
- Modify: `native/sw.js` only if an app-shell file changed (it did not — skip unless needed).
- Verify: whole gate.

- [ ] **Step 1:** `cd native && npm run check` green; `node scripts/check-everything.mjs` + `check-back-button.mjs` green (http.server 8111 running).
- [ ] **Step 2:** Confirm no app-shell/`sw.js` change is required (widget work does not touch `index.html`/`admin.html`).
- [ ] **Step 3: Commit** any remaining, then stop for the user's push decision and the store-build step (native build off-session).
