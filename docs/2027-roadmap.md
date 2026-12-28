# Taiyabah Masjid App — 2027 Roadmap

_Agreed end of 2026. This is the canonical plan for the app's next phase; the
shareable version is the "Taiyabah Masjid App — 2027 Roadmap" artifact._

## Operating agreement

- **This roadmap is the plan. We stick to it.** Four flagships, one a quarter,
  in order.
- **Issues come first.** If something breaks or an urgent need comes up, we fix
  that first, then return to the current quarter's phase. The roadmap waits; it
  is not abandoned.
- Everything below is held to the masjid's standing guardrails (see
  `CLAUDE.md`): no human faces, no personal data in code or listings
  (`support@ysbdesigns.uk` is the only public contact), every fiqh ruling
  carries a named approver, both stores ship together at one version, privacy by
  default, and we build only what a small team can maintain.

## Where we are (end of 2026)

2.5.0 is the stable base: prayer times & home-screen widgets, a new Qur'an
translation, Listen Live, morning & evening adhkār, videos & bayaans, the Hajj
companion, madrasah & children's-class registration, membership, and the iʿtikāf
and Friday Pay giving rails. 700+ users across both stores. Ramadan 1448 is
pencilled for February. 2027 is about **depth, not sprawl** — turning a useful
app into a daily connection with the masjid.

**Already in hand for Ramadan 1448 — the personal khatm tracker.** Built ahead
of the quarter and shipping OTA on 2.5.0: a private, on-device Qur'an khatm
tracker on the in-month Ramadan screen. The thirty juzʼ are drawn as a journey
to completion on the **27th night** (matching how the masjid finishes, so it
never depends on a 30th night), each juzʼ tickable as read, with pacing toward
the 27th. Alongside it, a **Read & Listen** screen: open any juzʼ and hear it
recited āyah by āyah from a choice of thirteen reciters, at a chosen speed, with
the muṣḥaf a tap away to follow along. Everything stays on the phone; the only
network use is streaming the recitation. It carries no fiqh and shows no faces,
so it clears the guardrails cleanly.

## North Star

> Bring the masjid into the daily rhythm of its people — so every member feels
> part of the jamāʿah, whether or not they can be in the building that day.

## The three shifts (what "next level" means)

1. **Information → relationship.** Today the app tells you things; next it
   reaches you at the right moment and lets you act (RSVP, give, sign up, be told
   when it matters).
2. **A thing people open → a habit that shows up.** The lever we already own is
   notifications. Used with care, they turn an app you remember into a masjid
   that remembers you.
3. **Features we ship → a platform we sustain.** Measuring engagement, staying
   reliable, funding its own costs, and keeping every feature inside the rules
   that make it trusted.

## The four flagships (one a quarter — four, not forty)

### Flagship 1 — The connection engine _(Q1, debuts with Ramadan)_
Opt-in push notifications (jumuʿah, janāzah, events, last-ten-nights, timetable
changes) with an in-app **preference centre** (topics + quiet hours) so people
tune in rather than mute. **Effort:** medium. **Cost:** low (OneSignal already in
place). **Risk:** notification fatigue → preference centre + a weekly send
budget. _Grounding: push is already configured on iOS/Android/web, and a
per-user preference tag (`p`) already drives targeted sends — Q1 formalises and
surfaces an existing system rather than building from scratch._

**Ramadan companion (built):** the personal khatm tracker above ships inside
this quarter as the member-facing half of "show up for Ramadan" — the
connection engine reaches people at the right moment, and the khatm tracker
gives them something of their own to come back to each night. It is done and
waiting on the month; the flagship work this quarter is still the connection
engine and its preference centre.

### Flagship 2 — Everyday jamāʿah _(Q2)_
One home for masjid life: announcements (replacing scattered WhatsApp
broadcasts) and an events/programmes system with RSVP and reminders, built on
the registration pattern proven by children's classes and iʿtikāf booking.
**Effort:** medium–high. **Cost:** low. **Risk:** upkeep → office-only posting,
no open feed.

### Flagship 3 — The masjid is there for you _(Q3)_
A janāzah & care service: timely janāzah time & place notifications with a
one-tap duʿā, plus life-moment enquiries (new baby, nikāḥ, new-Muslim support)
routed to the office. **Effort:** medium. **Cost:** low. **Risk:** sensitivity →
strictest data care, office-entered, respectful tone.

### Flagship 4 — A daily companion _(Q4, lighter)_
A "Today" screen pulling the day together (next prayer, a line of Qur'an, an
adhkār prompt, tonight's programme) and gentle, **optional** streaks for those
who want them. **Effort:** medium. **Cost:** none. **Risk:** over-gamifying
worship → kept quiet and optional.

## Foundation track (runs quietly, all year)

- **Know what's working:** privacy-respecting engagement signals (opens, which
  screens, notification opt-ins) — counts, never personal tracking.
- **Keep it up:** uptime & error monitoring on the backend and push.
- **Ship with discipline:** a steady both-stores cadence and a clear
  OTA-vs-build rule, so updates land predictably.
- **Reach everyone:** lean into the community's languages (Gujarati, Urdu,
  Arabic — already in the app) and accessibility (large text, audio).

## Sustainability

- **Pay for itself:** real running costs (Apple, Google, Supabase, OneSignal,
  builds, domain) covered by the giving rails already built — membership, Friday
  Pay, fitrana & zakāt — via a simple in-app "support the app & masjid".
- **Stay maintainable:** the real constraint is upkeep. Favour features that run
  themselves over features that need constant moderation. Four flagships, not
  forty, on purpose.
- **Govern by default:** every new feature passes the same gates (no faces, no
  personal data, named fiqh approver, both stores).

## The year, phased

| Quarter | Theme | Ships | Anchor |
|--------|-------|-------|--------|
| Q1 Jan–Mar | Show up for Ramadan | Flagship 1 — connection engine + preference centre · khatm tracker (built) | ★ Ramadan (February) |
| Q2 Apr–Jun | Everyday jamāʿah | Flagship 2 — announcements & events | ★ Hajj (~late May) |
| Q3 Jul–Sep | The masjid is there for you | Flagship 3 — janāzah & care | |
| Q4 Oct–Dec | A daily habit | Flagship 4 — daily companion + year-end sustainability review | |

The foundation track runs underneath all four quarters.

## Deliberately NOT in 2027

- No open social feed or comments (moderation & tone risk).
- No home-grown live streaming — keep using YouTube.
- No second app, no web rebuild — one codebase, both stores.
- No heavy gamification of worship.

These stay on the table for later; saying no now is what keeps the yes's
deliverable.

## Where we start

Flagship 1 — the connection engine — **debuting with Ramadan**: highest leverage
(notifications reach all 700), lowest cost (OneSignal already in place), and
perfect timing (the last ten nights, taraweeh and iʿtikāf all have moments to
notify). Everything else sequences behind it, one flagship a quarter.
