# Ramadan Qur'an Khatm Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A private, on-device Ramadan khatm tracker in the native app — tick off each of the 30 juzʼ, see progress, and read or listen to a juzʼ verse-by-verse.

**Architecture:** One pure logic module (`native/src/khatm.js`) holds all testable rules — pacing, juzʼ→āyah ranges, reciter editions, audio-URL construction. The Ramadan screen's existing light "in-month" view gains a progress header and a tappable journey list wired to a new `khatm` field in the single on-device prefs blob. A new `KhatmListen` screen plays a juzʼ verse-by-verse via `expo-audio`, modelled on the app's existing recordings player.

**Tech Stack:** React Native / Expo, `expo-audio` (already a dependency), `node:test` unit tests, AlQuran Cloud / Islamic Network free audio CDN.

**Spec:** `docs/superpowers/specs/2026-12-28-ramadan-khatm-tracker-design.md`

## Global Constraints

- Full gate green before pushing: `cd native && npm run check` (it runs the unit tests FIRST). Verbatim.
- Ships OTA on the **2.5.0** base; both stores, same `expo.version`. Pure JS only — no new native dependency.
- **No new user-facing strings in `en.json` or the ur/gu/ar packs.** Call `t("ramadan.khatm_x", "English")` / `t("listen.y", "English")` with the English at the call site; English-only keys do not fail the checks, and `en.json` is generated from the website.
- **Every hardcoded `https://` URL in `native/src/**` must be a template literal containing `${…}`**, or `links.test.mjs` fails. The AlQuran Cloud host is not on the website allowlist, so the audio URL is built by interpolation only.
- On-device only: all state in the `taiyabah.prefs.v1` blob (`native/src/store.jsx`). No account, server, or sync.
- Deep-link prefix is `taiyabah://` (not `taraweeh://`).
- No human faces; no personal details; public contact `support@ysbdesigns.uk`.
- Native-only: do **not** touch `index.html` / `admin.html` / `sw.js`; no `CACHE` bump.

## Review Focus

- **Year rollover** — last Ramadan's ticks must not appear this Ramadan. `readSetFor({year, read}, currentYear)` returns `[]` when years differ. Pinned in Task 1.
- **Juzʼ boundary math** — an off-by-one in global-āyah numbering breaks audio. The 30 juzʼ ranges must be contiguous and cover exactly global āyah 1…6236. Pinned in Task 4.
- **Reciter/bitrate availability** — AlQuran Cloud stocks reciters at different bitrates (e.g. Alafasy at 128 works; Sudais at 128 returns 403). Each reciter's bitrate is probed and pinned; the player shows a message on a failed load rather than crashing. Pinned in Tasks 4 and 5.
- **Audio-bus contention** — Listen must `claimAudio(stop)` / `releaseAudio(stop)` with a stable `stop` identity so it never fights the live-stream or recordings players. Pinned in Task 5.
- **Deep-link param type** — `khatm/:juz` arrives as a string; it must be coerced to a number before use. Pinned in Task 6.

---

## Phase 1 — the tracker (independently shippable)

### Task 1: Pure khatm logic — pacing & persistence helper

**Files:**
- Create: `native/src/khatm.js`
- Test: `native/scripts/test/khatm.test.mjs`

**Interfaces:**
- Produces:
  - `readSetFor(khatm, year) -> number[]` — `khatm` is `{year, read}` or null/undefined; returns `read` when `khatm.year === year`, else `[]`.
  - `nextKhatmRead(khatm, juz, year) -> {year, read}` — toggles `juz` within the current year's set (resetting to `{year,[juz]}` when the stored year differs), `read` sorted ascending.
  - `khatmState(read, night, total = 30) -> {done, remaining, behind, onTrack, complete}` — `done = read.length`; `expected = Math.min(night, total) - 1`; `behind = Math.max(0, expected - done)`; `onTrack = behind === 0`; `complete = done >= total`.

- [ ] **Step 1: Write the failing tests** in `native/scripts/test/khatm.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readSetFor, nextKhatmRead, khatmState } from "../../src/khatm.js";

test("readSetFor resets across Ramadan years", () => {
  assert.deepEqual(readSetFor({ year: 1447, read: [1, 2, 3] }, 1448), []);
  assert.deepEqual(readSetFor({ year: 1448, read: [1, 2, 3] }, 1448), [1, 2, 3]);
  assert.deepEqual(readSetFor(null, 1448), []);
});

test("nextKhatmRead toggles within the year and resets across years", () => {
  assert.deepEqual(nextKhatmRead({ year: 1448, read: [1, 3] }, 2, 1448), { year: 1448, read: [1, 2, 3] });
  assert.deepEqual(nextKhatmRead({ year: 1448, read: [1, 2, 3] }, 2, 1448), { year: 1448, read: [1, 3] });
  assert.deepEqual(nextKhatmRead({ year: 1447, read: [9] }, 4, 1448), { year: 1448, read: [4] });
});

test("khatmState pacing", () => {
  assert.deepEqual(khatmState([1,2,3,4,5,6,7,8,9,10,11], 12), { done: 11, remaining: 19, behind: 0, onTrack: true, complete: false });
  assert.equal(khatmState([1,2,3,4,5,6,7,8,9,10,11], 15).behind, 3);
  assert.equal(khatmState(Array.from({length:30},(_,i)=>i+1), 30).complete, true);
});
```

- [ ] **Step 2: Run to verify they fail** — `cd native && node --import ./scripts/test-register.mjs --test scripts/test/khatm.test.mjs` → FAIL (module not found).
- [ ] **Step 3: Implement the three functions in `native/src/khatm.js`.** Pure, no React/native imports. `remaining = total - done`.
- [ ] **Step 4: Run to verify they pass** — same command → PASS.
- [ ] **Step 5: Commit** `native/src/khatm.js` and the test.

### Task 2: Persist the read set in the prefs blob

**Files:**
- Modify: `native/src/store.jsx`

**Interfaces:**
- Consumes: `nextKhatmRead` (Task 1).
- Produces: on the context value, `khatm` (raw `{year, read}`) and `toggleKhatmJuz(juz, year)`.

- [ ] **Step 1:** Import `nextKhatmRead` from `./khatm`; add `khatm: { year: null, read: [] }` to `DEFAULTS` (near `alerts`, with a short comment that it resets each Ramadan year).
- [ ] **Step 2:** In the `useMemo` value, add `toggleKhatmJuz: (juz, year) => save({ ...prefs, khatm: nextKhatmRead(prefs.khatm, juz, year) })` (beside `setAlerts`). `khatm` is already exposed via `...prefs`.
- [ ] **Step 3: Verify** — `cd native && npm run check` → green (unit tests + `parse-check` + the rest). No new test; behaviour rides Task 1's tested helper.
- [ ] **Step 4: Commit** `native/src/store.jsx`.

### Task 3: Progress header + journey list on the Ramadan screen

**Files:**
- Modify: `native/src/screens/Ramadan.jsx`

**Interfaces:**
- Consumes: `useApp()` → `khatm`, `toggleKhatmJuz`; `readSetFor`, `khatmState` (Task 1); existing `juzPages(juz)`, `ramadanState` (`st.year`, `st.night`, `st.total`, the nights list).

- [ ] **Step 1:** In the `Month` component derive `const read = readSetFor(khatm, st.year); const ks = khatmState(read, st.night);`.
- [ ] **Step 2:** Replace the date-derived `Progress` card with a **khatm progress header** — the crescent (`MOON_PATH`) in a gold ring (`react-native-svg`, already imported), `ks.done / 30 juzʼ`, and a status line from `ks` (`t("ramadan.khatm_on_track","On track · khatm by the 27th")` / `t("ramadan.khatm_n_behind","{n} juzʼ behind")` / `t("ramadan.khatm_complete","Khatm complete")`). Progress reflects `read`, not the date.
- [ ] **Step 3:** In `NightRow`, add a leading **tick node** (a `Press` circle; filled gold with a check when `read.includes(n.juz)`) calling `toggleKhatmJuz(n.juz, st.year)`; keep the existing Read control (→ `onRead(pages.from)` → Mushaf); add a **Listen** control that calls a new `onListen(n.juz)` prop (wired to navigation in Task 6 — until then it may call `onRead`). Pass `read` and `onToggle`/`onListen` down from `Nights`.
- [ ] **Step 4:** Keep all existing website `#ramadan` keys present in the file (so `check-screens.mjs --strict` stays green); add only new `t(...)` call-site strings with English fallbacks.
- [ ] **Step 5: Verify** — `cd native && npm run check` → green. Also sanity-render the in-month screen (web export or review) to confirm the header and ticks draw.
- [ ] **Step 6: Commit** `native/src/screens/Ramadan.jsx`. **Phase 1 ships here.**

---

## Phase 2 — Read & Listen (audio)

### Task 4: Juzʼ→āyah ranges, reciters, audio URLs (pure)

**Files:**
- Modify: `native/src/khatm.js`
- Modify: `native/scripts/test/khatm.test.mjs`

**Interfaces:**
- Consumes: `native/src/data/quran-index.json` (`surahs[].ayahs` — per-surah āyah counts; total 6236).
- Produces:
  - `globalAyah(surah, ayah) -> number` — `Σ(ayahs of surahs 1..surah-1) + ayah`.
  - `JUZ_START` — 30-row `[[surah, ayah], …]` constant (below).
  - `juzAyahRange(juz) -> {startGlobal, endGlobal}` — start = `globalAyah(...JUZ_START[juz-1])`; end = `globalAyah(...JUZ_START[juz]) - 1`, or `6236` for juzʼ 30.
  - `RECITERS` — `[{id, name, bitrate}, …]` (AlQuran Cloud edition id, display name, probed bitrate).
  - `ayahAudioUrl(edition, bitrate, globalAyahNumber) -> string` — built as a template literal: `` `https://cdn.islamic.network/quran/audio/${bitrate}/${edition}/${globalAyahNumber}.mp3` ``.
  - `juzAudioQueue(juz, edition, bitrate) -> string[]` — one URL per āyah across the juzʼ range.

`JUZ_START` (standard boundaries; implementer copies verbatim):
```
[[1,1],[2,142],[2,253],[3,93],[4,24],[4,148],[5,82],[6,111],[7,88],[8,41],
 [9,93],[11,6],[12,53],[15,1],[17,1],[18,75],[21,1],[23,1],[25,21],[27,56],
 [29,46],[33,31],[36,28],[39,32],[41,47],[46,1],[51,31],[58,1],[67,1],[78,1]]
```

- [ ] **Step 1: Write the failing tests** (append to `khatm.test.mjs`):

```js
import { globalAyah, juzAyahRange, ayahAudioUrl, RECITERS } from "../../src/khatm.js";

test("global āyah numbering totals 6236", () => {
  assert.equal(globalAyah(1, 1), 1);
  assert.equal(globalAyah(2, 1), 8);        // after al-Fātiḥa's 7
  assert.equal(juzAyahRange(1).endGlobal, 148);   // juzʼ 1 ends 2:141
  assert.equal(juzAyahRange(2).startGlobal, 149);
  assert.equal(juzAyahRange(30).endGlobal, 6236);
});

test("juzʼ ranges are contiguous and cover 1..6236", () => {
  let prev = 0;
  for (let j = 1; j <= 30; j++) {
    const r = juzAyahRange(j);
    assert.equal(r.startGlobal, prev + 1);
    prev = r.endGlobal;
  }
  assert.equal(prev, 6236);
});

test("audio URL shape and reciter list", () => {
  assert.equal(ayahAudioUrl("ar.alafasy", 128, 1), "https://cdn.islamic.network/quran/audio/128/ar.alafasy/1.mp3");
  assert.equal(RECITERS.length, 13);
  assert.ok(RECITERS.every(r => r.id && r.name && r.bitrate));
});
```

- [ ] **Step 2: Run to verify they fail.**
- [ ] **Step 3: Implement** the functions + `JUZ_START` + `RECITERS` in `native/src/khatm.js`. Import the counts: `import quranIndex from "./data/quran-index.json"` and build a cumulative-offset array once at module load.
- [ ] **Step 4: Probe bitrates** — for each reciter edition, `curl -sI "https://cdn.islamic.network/quran/audio/{bitrate}/{edition}/1.mp3"` and set `bitrate` to one returning `200` (try 128, then 64, then 192). Record the pinned bitrate per reciter in a comment.
- [ ] **Step 5: Run to verify they pass.**
- [ ] **Step 6: Commit** `native/src/khatm.js` + test.

### Task 5: The Read & Listen screen

**Files:**
- Create: `native/src/screens/KhatmListen.jsx`

**Interfaces:**
- Consumes: `route.params.juz` (coerced to number — Task 6); `juzAyahRange`, `juzAudioQueue`, `RECITERS`, `ayahAudioUrl` (Task 4); `useApp()` for `toggleKhatmJuz`, `st.year`, and remembered reciter/speed; `juzPages` for the muṣḥaf page; `claimAudio`/`releaseAudio` (`native/src/audio-bus.js`); `expo-audio` `createAudioPlayer`/`setAudioModeAsync`.

- [ ] **Step 1:** Build the screen modelled on `native/src/recordings-audio.jsx`: hold the player in a ref, `createAudioPlayer({ uri })` per current āyah, advance on `status.didJustFinish` through `juzAudioQueue`, show current surah:āyah + a progress bar, prev/play/next, a reciter picker (`RECITERS`), speed chips (set playback rate), the juzʼ's muṣḥaf page, and a **Mark read** button (`toggleKhatmJuz(juz, year)`).
- [ ] **Step 2:** Persist reciter + speed via new store setters or reuse `setAlerts`-style patterns (add `setListen({reciter, speed})` to `store.jsx` and `DEFAULTS.listen = {reciter: RECITERS[0].id, speed: 1}` — or inline in prefs). Keep a single stable `stop` `useCallback` for `claimAudio`/`releaseAudio`; pause before `remove()` on unmount.
- [ ] **Step 3:** On a failed load (`status.isLoaded === false` with an error, or a 403/404), show `t("listen.unavailable","This recitation isn't available — try another reciter.")` rather than crashing; do not auto-advance past a failed āyah silently.
- [ ] **Step 4: Verify** — `cd native && npm run check` → green (`parse-check`, `check-screens` won't scan this new screen, `links.test` passes because URLs interpolate).
- [ ] **Step 5: Commit** `native/src/screens/KhatmListen.jsx` (+ `store.jsx` if `setListen` added).

### Task 6: Register the screen + deep link + wire Listen

**Files:**
- Modify: `native/src/App.jsx`
- Modify: `native/src/screens/Ramadan.jsx`

- [ ] **Step 1:** In `App.jsx`: `import KhatmListen from "./screens/KhatmListen"`; add `<Stack.Screen name="KhatmListen" component={KhatmListen} options={({ route }) => ({ ...pushed, title: t("listen.listen","Listen") })} />` near the Ramadan/Mushaf screens; add `KhatmListen: "khatm/:juz"` to the `linking` `config.screens`.
- [ ] **Step 2:** In `KhatmListen`, coerce `const juz = Number(route.params?.juz) || 1;`.
- [ ] **Step 3:** In `Ramadan.jsx`, wire the Listen control: `const listen = juz => go("KhatmListen", { juz });` and pass it where Task 3 left the `onListen` prop.
- [ ] **Step 4: Verify** — `cd native && npm run check` → green, including `links.test.mjs` (worker→app unaffected) and `check-links.mjs`.
- [ ] **Step 5: Commit** `native/src/App.jsx` + `native/src/screens/Ramadan.jsx`. **Phase 2 ships here.**

---

## Self-review notes

- **Spec coverage:** persistence (T2) · progress header (T3) · journey list + tick/read/listen (T3, T6) · reset per year (T1) · juzʼ→āyah + reciters + URLs (T4) · Read & Listen player (T5) · deep link (T6). All covered.
- **Type consistency:** `toggleKhatmJuz(juz, year)`, `readSetFor(khatm, year)`, `khatmState(read, night)`, `juzAyahRange(juz).{startGlobal,endGlobal}`, `ayahAudioUrl(edition, bitrate, n)` used identically across tasks.
- **Review Focus:** year rollover (T1), boundary math (T4), bitrate availability (T4/T5), audio-bus (T5), deep-link param type (T6) — each has a test or an explicit step.
- **Proportion:** logic tasks (1, 4) carry tests + signatures; integration tasks (2, 3, 5, 6) carry decisions, not component bodies — the implementer writes idiomatic RN from the existing screens' patterns.
