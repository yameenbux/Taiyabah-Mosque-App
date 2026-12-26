# Home screen — the Ramadan banner (approved design, not yet built)

Approved by the masjid on 2026-12-26. **Not built into the app yet**, on purpose:
it goes live about two weeks before Shab-e-Barāt (a dated reminder is set to push
it). `HomeBanner.html` is the signed-off look; `HomeBanner.png` is a still of it.

## What it is

A seasonal card on the Home screen that counts down to Ramadan and, once the
month is in, links into the Ramadan section. It wears the **same chrome as the
Listen Live banner** — the plum gradient, the 40–52px gold-wash tile, the
`R.card` radius — so the two read as the same family.

## The look (as approved — see HomeBanner.html)

- **No gold eyebrow.** (The earlier "RAMADAN 1448 · TAIYABAH MASJID" line was
  removed.)
- **Moon-&-star tile**, left. Use the exact crescent+sparkle SVG paths from the
  prior build (see Source below) — a new Ionicon glyph would fail `check-icons`
  (not in the subset) and `check-glyphs`.
- **Title**: "Ramadan at Taiyabah", Fraunces (`F.display`), small (~fs(17)),
  one line (`numberOfLines={1}`, `adjustsFontSizeToFit`).
- **Subtitle** (muted cream): teaser → "Taraweeh, iʿtikāf & the last ten
  nights"; during the month → "Tonight's taraweeh, iʿtikāf & the last ten
  nights".
- **"COMING SOON"** — small, bold, uppercase, `C.goldBright`, under the subtitle
  (teaser state only).
- **Counter medallion**, right: a ringed circle with the number big (Fraunces,
  cream) and a small gold label under it — teaser reads **"N" / "to go"**;
  during the month **"N" / "day"** (the night counted out of the timetable,
  never "of N").
- **Heartbeat pulse** on the medallion: a gentle double-thump scale **plus three
  staggered expanding ripple rings** (not one) — the "live" motif.
- **No chevron/arrow in the teaser state** — the masjid asked that nobody taps
  it before it's live. The chevron returns only when the card is tappable (open
  / during the month).
- A faint vertical hairline sets the medallion apart from the text, as in the
  art.

## States (off `ramadan.js`, timetable-driven)

The three faces are a reading of one decision made in `ramadan.js` from the
published timetable (never a guessed date shown as fact):

- **teaser** — before the section opens: not tappable, no chevron, "COMING
  SOON", medallion = **N / to go**, pulse + ripples.
- **open** — from ~Shab-e-Barāt / the section's own gate: tappable, chevron
  returns, opens the Ramadan screen.
- **day** — inside the month: medallion = **Day N**, tappable.

It is **timetable-driven**: it stays dark until the committee publishes the
Ramadan 1448 timetable (the app's calendar currently stops at 22 Rajab 1448).
Appears ~30 days out (`RAM_WINDOW`/lead), behind the Ramadan guard, and
**replaces the plain countdown line** currently in `Home.jsx`'s hero.

## How to build it (when the reminder fires)

- New component in `native/src/` (e.g. `ramadan-banner.jsx`), rendered from
  `Home.jsx` where the plain `ramadanIn` countdown line is now.
- Pulse + ripples via `Animated` (loop) and `react-native-svg` (both already in
  the app — no new native dep for the drawing).
- Reuse the gating + glyph from the **Source** below.
- `cd native && npm run check` must pass (a11y names, 44px targets where
  tappable, i18n via `t(key, English)`, glyphs, theme/contrast, parse, unit
  tests). Keep browser JS rules N/A — this is React Native.
- **This is a native change → it ships in a new app build, not an OTA.** Ramadan
  was on a shipping hold; pushing it live is the whole point of the reminder.

## Source to copy from

A prior session already built a (thinner, "Listen Live sized") version of this
banner. Reuse its `ramadan.js` gating logic and its exact crescent/star paths,
then apply this card's styling and the approved tweaks above:

- branch `claude/ramadan-launch-plan-1797861129`, commit `3f7db90a`
- `native/src/screens/Home.jsx` (the `ramCard` block, ~lines 505–610) and
  whatever `ramadanCard()`/gating it added to `native/src/ramadan.js`
- i18n keys already drafted there: `ramadan.ramadan_at_taiyabah`, `ramadan.day_upper`, etc.

The difference from that prior build is cosmetic and is captured in "The look"
above: bigger card, no eyebrow, "N / to go" label, "COMING SOON", no teaser
arrow, three ripples.
