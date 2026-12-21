# Ramadan section — public launch for Shab‑e‑Barāt 1448

**Date:** 2026‑12‑21 · **Status:** awaiting approval

## Intent and why

Open the Ramadan section to the congregation ahead of Ramadan 1448, live around
**Shab‑e‑Barāt (15 Shaʿbān = Sat 23 Jan 2027)**, so that iʿtikāf places can be
booked and the taraweeh arrangements read with real lead time. Ramadan begins
**~Mon 8 Feb 2027**, so Shab‑e‑Barāt is ~16 days before the first night.

The section is already built (six screens) and **date‑gated**: a "Coming"
countdown shows until a set number of days before Ramadan, then the full section
opens itself. Its precondition — the timetable must carry Ramadan — is already
met (2027 is bundled). So "opening it" is three things: **set the open date**,
**reflect the masjid's real recitation plan** (the current build assumes one juz
per night, which is wrong for this masjid), and **make iʿtikāf genuinely
bookable with a confirmation email** — plus filling the committee's own details.

## Goals

- The full Ramadan section is live and usable from **Shab‑e‑Barāt**.
- **Iʿtikāf is bookable in advance**, 20 places, capacity enforced, with a
  branded confirmation email to each booker.
- The **taraweeh recitation** shown matches what the masjid actually recites:
  front‑loaded, finishing on the **27th night (khatm)**.
- One source of content, both platforms (app + website), no drift.
- Ships the lightweight way: app over‑the‑air (JS/content), DB migration, edge
  function deploy — **no store resubmission**.

## Non‑goals

- Sisters' iʿtikāf (scope is **brothers only**, as the current design has it).
- A waiting list when iʿtikāf is full (show "Fully booked"; waiting list is a
  later addition if wanted).
- Online payment for fitrana/iʿtikāf (links/amounts only; payment is the
  existing giving flow).
- Changing the prayer timetable itself (times come from the published
  timetable, unchanged).

## Anti‑goals (what would make this a failure even if it "works")

- A booking that takes someone's place but **double‑books** or exceeds 20.
- A confirmation email that **doesn't arrive** (or isn't branded) — the screen
  tells people to expect one.
- The app showing the **wrong juz/pages** on a given night, or a khatm on the
  wrong night.
- Going live with **placeholder text** ("To be confirmed") where the
  congregation needs a real answer (leaders, fitrana, email instructions).

## Constraints

- **Both platforms, same content.** `ramadan/content.js` is the single source;
  `native/scripts/import-content.mjs` turns it into the app's `ramadan.json`;
  the website loads it directly. `scripts/check-ramadan.mjs` asserts parity.
- **The masjid's database also holds 552 children's records.** Any migration is
  additive, deny‑all by default, service‑role/admin‑gated, and stores no
  personal data beyond what a booking needs (name, phone, email) under RLS —
  mirroring the nikāḥ/hall booking tables.
- **DB migrations live in the website repo** (`db/`, next number **187+**);
  the app consumes RPCs via `native/src/supabase.js`.
- **Pages come from the app's own muṣḥaf** (`native/src/data/mushaf.json`, the
  13‑line Indo‑Pak, 848 pages, with a juz→page map).
- The **night rolls over at Fajr, not midnight**, and the **month is 29 or 30
  days** by the committee's call — both already handled in `native/src/ramadan.js`
  and must be preserved.
- Editing `admin.html`/shell files means bumping `CACHE` in `sw.js`.

## Approaches considered

### A. How the recitation schedule is modelled
- **A1 — compute juz from the night** (what the build does now, extended with a
  "1¼ then 1" formula). *Rejected:* the real plan is 24 juz by night 20 (≈1.2/
  night, not a clean 1¼), juz 30 split across two nights, and the ḥuffāẓ's exact
  nightly page boundaries don't follow a formula — so a computed value would
  state the wrong portion on some nights.
- **A2 — the recitation plan is masjid‑owned data** (night → page range), the
  app reads it and derives "tonight," the "Read it" link and progress toward the
  khatm. ✅ **Chosen.** Faithful, editable by the committee, matches how every
  other Ramadan detail is supplied, and the app already resolves pages from
  `mushaf.json`.

### B. Iʿtikāf booking
- **B1 — information only** (phone the office). *Rejected:* the ask is in‑app
  booking, capacity, and a confirmation email.
- **B2 — real DB‑backed booking** mirroring the nikāḥ/hall "fail‑closed" RPCs,
  with the email sent on success via the existing `notify`/Resend path (the
  `db/181` fee‑receipt pattern). ✅ **Chosen.** The app already calls
  `request_itikaf_place` and `itikaf_is_open`; only the server side is missing.

### C. Opening date
- **C1 — a new manual on/off flag.** *Rejected:* duplicates the existing
  date gate.
- **C2 — set `OPEN_DAYS_BEFORE`** (in `native/src/ramadan.js`) to open at
  Shab‑e‑Barāt (~16, from 7); `check-ramadan.mjs` asserts the website agrees.
  ✅ **Chosen.** One number, one source.

## The design (the decided "how")

### 1. Open timing
- `OPEN_DAYS_BEFORE` 7 → **16**, so the full section opens on **Shab‑e‑Barāt**.
- Before then, the **"Coming" countdown is already visible** today (the Ramadan
  tile in More → the guard shows the countdown), so the teaser needs nothing.
- Iʿtikāf booking is part of the "opened" state, so it is bookable from
  Shab‑e‑Barāt — the lead time the early open is for.

### 2. Recitation schedule (replaces juz = night)
A masjid‑owned night‑by‑night plan, editable like the rota, of the shape
`{ night, juz, firstPage, lastPage }`. The app shows each night's pages and the
"Read it" deep link from it, and the progress bar counts toward the **27th
night**. Confirmed plan, pages from the bundled muṣḥaf (848pp):

| Night | Portion | Pages |
|---|---|---|
| 1–20 | ≈1¼ juz/night, front‑loaded → **Juz 24 by night 20** | 1–666 |
| 21 | Juz 25 | 667–696 |
| 22 | Juz 26 | 697–726 |
| 23 | Juz 27 | 727–756 |
| 24 | Juz 28 | 757–786 |
| 25 | Juz 29 | 787–818 |
| 26 | Juz 30 — first half | 819–~833 |
| 27 | Juz 30 — second half → **khatm** | ~834–848 |

- The **27th night is marked as the completion** ("The Qur'an is completed
  tonight") — a highlighted, celebrated state, on an odd night / likely Laylat
  al‑Qadr.
- **Left to the committee/ḥuffāẓ:** the exact per‑night page split across nights
  1–20 (default: an even ≈1¼ split of pages 1–666, adjustable), and the exact
  page where juz 30 breaks between nights 26 and 27.
- Affects **Main** ("Tonight's juz" + progress), **Schedule** ("Night by
  night"), and `ramadan.js`; `ramadan.test.mjs` extended to assert the 27th‑night
  khatm and the front‑loaded portions.

### 3. Iʿtikāf booking + confirmation email
- **DB (website repo, new migration):** an `itikaf_bookings` table (RLS,
  deny‑all) and `request_itikaf_place(payload)` + `itikaf_is_open()` functions,
  mirroring the nikāḥ/hall booking RPCs: a verified, masjid‑scoped,
  capacity‑checked insert that **refuses the 21st booking** and speaks a clear
  sentence when full. Stores **name, phone, email, nights** (+ created time).
  **20 places** (configurable in content).
- **Email:** on a successful booking the function posts to `notify` (Resend),
  sending a **Taiyabah‑branded** confirmation (new template in
  `supabase/functions/notify/messages.ts`, the `db/181` receipt pattern).
  **All booking emails route through `bookings@taiyabahmosque.co.uk`**: it is the
  **Reply‑To** on the booker's confirmation, and a **copy of every booking** is
  sent to that office inbox so the committee has the full list. The **From**
  address uses a Resend‑verified sending domain (if `taiyabahmosque.co.uk` is
  verified, send From `bookings@taiyabahmosque.co.uk`; otherwise send From the
  verified domain with Reply‑To set to it). The office also sees bookings on the
  admin side.
- **App form (`Ramadan.jsx`):** add a required **email** field (currently
  name/phone only). Keep brothers‑only. On success show:
  > *"Your place is reserved for iʿtikāf this Ramadan. Please check your email —
  > including your junk folder — for what to prepare, what to bring, and what the
  > masjid provides."*
  When full, the existing **"Fully booked"** state shows instead.
- Ships: app form = **OTA** (JS); DB = migration; email = edge‑function deploy.

### 4. Committee content still to supply (fills the `[brackets]`)
Until supplied, each shows "To be confirmed" and never a fake value:
- **Taraweeh leaders** — the four students (names/roles) behind Mufti Faiyaz.
- **Bayaan** — daily speaker + subject, after Aṣr and after ʿIshāʾ.
- **Fitrana** amount (per person).
- **Eid al‑Fitr** jamāʿah time(s).
- **Iʿtikāf**: places (**20**, set), **booking deadline** date, and the
  **instructions email text** (draft below).
- **Recitation**: the two fine details in §2.

### 5. Verification
- `cd native && npm run check` (unit tests + all release checks) green.
- `scripts/check-ramadan.mjs` (both platforms carry every key; nulls render as
  "To be confirmed"; no content states a computed time) updated for the schedule
  data and still green.
- `ramadan.test.mjs` extended: khatm on night 27, front‑loaded portions, juz 30
  split, Fajr rollover and 29/30‑day month preserved.
- Booking proven end‑to‑end against the DB (a test booking, capacity refusal at
  21, confirmation email observed), then removed.
- Website build + its Ramadan checks green.

## Order of work (for the plan step)
1. Recitation schedule as data + `ramadan.js` + Main/Schedule + tests.
2. Iʿtikāf DB (table + RPCs) + email template; prove booking + capacity + email.
3. App form email field + success copy; wire to the live RPC.
4. Fill committee content as it arrives (safe "To be confirmed" meanwhile).
5. Set `OPEN_DAYS_BEFORE` = 16.
6. Full gates green; ship — app OTA, DB migration, edge deploy, website.

## What's left to the builder
- The exact per‑night page split for nights 1–20 and the juz‑30 break point
  (data; sensible defaults until the committee gives them).
- Final column/label wording on screens (follow the existing design tokens).
- The nikāḥ/hall RPC to mirror precisely for `request_itikaf_place`.

---

## Draft — iʿtikāf confirmation email (for the committee to finalise)

**Subject:** Your iʿtikāf place — Taiyabah Masjid, Ramadan 1448

> **Assalāmu ʿalaykum,**
>
> Your place for **iʿtikāf this Ramadan** at Taiyabah Masjid has been
> **reserved**, in shā’ Allāh.
>
> **When:** the last ten nights — from after Maghrib on the **20th night of
> Ramadan** until Eid. *(Committee to confirm exact start evening.)*
> **Who:** brothers only.
>
> **Please prepare:** *[committee — e.g. inform family, arrange time off,
> settle any dues before entering.]*
>
> **Please bring:** *[committee — e.g. bedding/sleeping bag, towel, personal
> toiletries, prayer mat, a copy of the Qur'an, modest clothing, any
> medication.]*
>
> **Please do not bring:** *[committee — e.g. no valuables, no cooking
> equipment, …]*
>
> **The masjid provides:** *[committee — e.g. suḥūr and ifṭār, washing
> facilities, sleeping area, …]*
>
> If you can no longer attend, please let us know so your place can be offered
> to someone else: **bookings@taiyabahmosque.co.uk**.
>
> Jazāk Allāhu khayran,
> **Taiyabah Masjid · Bolton Central Islamic Society**

*(Rendered in the masjid's branding via the existing `notify`/Resend template,
alongside the madrasah receipt and reminder emails.)*
