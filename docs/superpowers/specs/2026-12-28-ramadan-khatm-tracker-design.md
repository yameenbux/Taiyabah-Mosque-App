# Ramadan Qur'an Khatm Tracker — Design

**Status:** approved (design direction A). Spec for the implementation plan.
**Roadmap slot:** 2027 Q1 (`docs/2027-roadmap.md`).
**Ships:** over-the-air on the 2.5.0 base — pure JS; `expo-audio` is already a
dependency, so the audio layer needs no new native build.

## Intent & why

Bring the masjid into each member's daily rhythm during Ramadan by helping
them complete their **own khatm** — one juzʼ a night, the way Taiyabah prays
taraweeh — privately, on their own phone. Each night they can **read** the
night's juzʼ, **listen** to it from a reciter of their choice if they can't get
to the masjid, and **tick it off**. A gentle, personal companion for the month,
not a social or competitive feature.

## Goals

- A **private, on-device** record of which of the 30 juzʼ the user has read
  this Ramadan. Nothing leaves the phone; no account, no server, no sync.
- Surfaced on the existing (light, in-month) **Ramadan screen**:
  - a **progress header** — the app's crescent in a gold ring, `N / 30 juzʼ`,
    and a status line (on track / a juzʼ behind / khatm by the 27th / complete);
  - a night-by-night **"journey" list** — a gold spine with a node per night
    that fills as it's read; each row shows Night N · date, Juzʼ N (+ a
    "Tonight" tag) and pages, with **Read** and **Listen** actions.
- A **Read & Listen** experience for a juzʼ: the muṣḥaf page we already host,
  plus an audio player that streams the juzʼ **verse by verse** from a chosen
  reciter at a chosen speed.
- **Resets each Ramadan** (per-year), automatically.

## Non-goals / anti-goals

- **No mic / recitation mistake-detection.** The reference app's "practise"
  mode uses the microphone and an on-device recogniser; it's maintenance-heavy
  and against our "sustainable and simple" rule. Out.
- **No account, server, sync, or leaderboard.** Privacy is the point.
- **No per-āyah visual highlight on the muṣḥaf page images** — not feasible
  without per-āyah coordinates. Audio advances with a current-āyah label
  instead.
- **Don't change what taraweeh is.** One juzʼ a night stays; we do not adopt
  the reference's variable surah:āyah pacing.
- **Don't disturb** the date-gated Ramadan screen behaviour or the countdown
  poster. The tracker lives only in the open-month view.
- **Reminders are out of v1.** A "read your juzʼ" nudge is a possible later
  add; keep scope tight for the first ship.

## Constraints (standing masjid rules — verbatim intent)

- `cd native && npm run check` must be green before pushing (tests run first).
- **Both stores, same `expo.version`.** Ships OTA on the 2.5.0 base.
- **No human faces** anywhere — this feature is audio + muṣḥaf pages, so clear.
- **No personal details** in anything public; public contact
  **support@ysbdesigns.uk**.
- On-device persistence lives in the single `taiyabah.prefs.v1` blob
  (`native/src/store.jsx`).
- If any service-worker `SHELL` file changes (`index.html`, `admin.html`,
  `sw.js`), bump `CACHE` in the same commit. (Expected N/A — native-only;
  confirm during planning.)

## Approaches considered

- **Dark "night" card tracker** (first mockup) — rejected: clashed with the
  light in-month Ramadan screen; less scannable.
- **Design B — month grid** (Mobbin-inspired: a 30-cell calendar that fills,
  with a focused "Tonight" card): strong "whole month at a glance," but
  read/listen is tonight-focused. Kept as a possible future "month view."
- **Design A — the "journey" list (chosen).** A gold spine with nodes that
  fill as nights are read; every row carries its date, Juzʼ N + pages, and
  **Read + Listen**. Puts read/listen on *every* night (tonight, a missed
  night, or one ahead), reuses the existing light Nights list, and reads as a
  path through the month. Most useful for a reading companion.

## Data & backend decisions

- **Reading pages:** the muṣḥaf we already host (`indopak13`, 848 pages). Read
  opens the existing Mushaf screen at the juzʼ's first page via `juzPages()`.
- **Listening audio:** **AlQuran Cloud / Islamic Network** free CDN, verse by
  verse: `https://cdn.islamic.network/quran/audio/{bitrate}/{edition}/{globalAyah}.mp3`
  (global āyah 1–6236; no API key). Playback via **`expo-audio`**. The 13
  reciters map display-name → AlQuran Cloud edition id + an available bitrate.
  Speed via the player's playback rate (Normal / 1.2× / 1.5× / 1.75× / 2×).
  Reciter and speed are remembered on-device.
- **Juzʼ → āyah range:** a 30-row `juz → (startSurah, startAyah)` constant plus
  per-surah āyah counts → compute each juzʼ's global-āyah range → the audio
  queue. (Exact table + counts confirmed during planning from existing data.)

## Persistence shape (store.jsx)

- Add `khatm: { year: <Ramadan year>, read: number[] }` to the prefs blob.
- A setter `toggleKhatmJuz(juz)` on the same pattern as `setAlerts` /
  `toggleMushafMark`.
- A selector that returns **this year's** read set, auto-resetting to empty
  when the stored `year` ≠ the current Ramadan year — so last year's ticks
  don't carry over.

## Logic (pure, testable — new `khatm.js`)

- `khatmState(readSet, night, total)` → `{ done, remaining, onTrack, behind,
  byNight }` — progress and pacing derived from the read set and the night the
  month is on (from `ramadanState`). "Khatm by the 27th" messaging.
- Kept pure and unit-tested in the `ramadan.js` style, so the rule is tested
  rather than read.

## UX decisions

- **Progress header:** the crescent (`MOON_PATH`) in a gold ring, `N / 30`, and
  the status line.
- **Journey rows:** a tick node (toggle read), Night N · date, Juzʼ N (+
  "Tonight"), pages; **Read** (book) → Mushaf at the juzʼ's first page;
  **Listen** (headphones) → the Read & Listen screen for that juzʼ.
- **Read & Listen screen:** the juzʼ's muṣḥaf page + an audio dock (prev /
  play / next, current surah:āyah, progress), reciter picker, speed chips, and
  a "Mark read" button.
- All copy via the project's `t()` i18n pattern.

## What's left to the builder

- Exact reciter → edition/bitrate map (from AlQuran Cloud's editions list).
- Exact juzʼ → start-āyah table (a standard constant) + the global-āyah maths.
- Precise placement in `native/src/Ramadan.jsx` (evolve the existing `Progress`
  and `Nights`/`NightRow` components rather than bolt on a parallel screen).
- `expo-audio` player specifics (follow the app's existing streamed-audio
  screen if one exists).
- i18n keys added per the project's pipeline.

## Phasing

- **Phase 1 — the tracker (visible on its own):** persistence + progress header
  + journey list with tick-to-read and Read → muṣḥaf. The "Listen" affordance
  is present but points at Phase 2.
- **Phase 2 — Read & Listen (audio):** the juzʼ→āyah data, the reciter/edition
  map, the new screen + deep link, and the `expo-audio` player streaming
  AlQuran Cloud. Each phase is independently shippable and green.
