# Ramadan Public Launch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open the Ramadan section to the public for Shab‑e‑Barāt 1448, with the masjid's real taraweeh recitation (khatm on the 27th) and genuine iʿtikāf booking + branded confirmation email.

**Architecture:** Recitation becomes masjid‑owned data read by `ramadan.js`/screens (replacing juz=night). Iʿtikāf booking is a fail‑closed DB RPC (mirroring nikāḥ/hall) that, on success, sends a branded confirmation via the existing `notify` SMTP function and a separate copy to the office. The app form gains an email field; the date gate opens at Shab‑e‑Barāt.

**Tech Stack:** React Native / react‑native‑web (app), Postgres RPC + RLS (Supabase), Deno edge function + denomailer SMTP (email), shared `ramadan/content.js` → `ramadan.json`.

**Spec:** `docs/superpowers/specs/2026-12-21-ramadan-public-launch-design.md`

## Global Constraints

- One content source: `ramadan/content.js` → app `ramadan.json` via `import-content.mjs`; website loads directly; `scripts/check-ramadan.mjs` asserts parity and that nulls render "To be confirmed" and no content states a computed time.
- App code/content changes ship **OTA** (no native deps added); DB via migration (website `db/`, next **187**); edge via deploy.
- DB is shared with 552 children's records: migration additive, RLS deny‑all, service‑role/admin‑gated; booking stores only name/phone/email/nights.
- Pages from `native/src/data/mushaf.json` (13‑line Indo‑Pak, 848pp).
- Night rolls over at **Fajr**; month is **29 or 30** days — preserve both.
- Email: From = existing verified `MAIL_FROM` (taiyabahmosque.co.uk is NOT a verified Resend domain); **Reply‑To = bookings@taiyabahmosque.co.uk**; office copy is a **separate email** to that address (the notify function forbids bcc lists).
- Booking copy uses **"Ramadan 1448 / this Ramadan"**, not 2026. Scope **brothers only**.
- `admin.html`/shell edits → bump `sw.js` `CACHE`.

## Review Focus

- **21st iʿtikāf booking** when 20 are taken → refused with a clear sentence, never a 21st row (Task 2).
- **Double‑submit / same person twice** → not two places silently consumed (Task 2: idempotency/guard).
- **Booking with no email** → form blocks submit; RPC rejects blank email (Tasks 2, 4).
- **Night 27 at/after Fajr vs before** → khatm shows on the 27th and holds past midnight until Fajr (Task 1).
- **29‑day month** → last‑ten and khatm math still land correctly (Task 1).
- **Email send fails** but booking succeeded → booking still recorded; screen still tells them to check email; office copy failure doesn't lose the booking (Task 2/3).

---

### Task 1: Recitation schedule as masjid data + screens

**Files:**
- Modify: `ramadan/content.js` (add `recitation`), `native/src/ramadan.js` (read it), `native/src/screens/Ramadan.jsx` (Main "Tonight", Schedule "Night by night", progress, 27th khatm), `scripts/check-ramadan.mjs` (validate new keys).
- Test: `native/scripts/test/ramadan.test.mjs`.

**Interfaces:**
- Produces: `recitationForNight(night) -> { juz, firstPage, lastPage, label }`; `khatmNight() -> 27`; `isKhatmNight(now) -> bool`; `progressToKhatm(now) -> {done, total}`.
- Consumes: `mushaf.json` juz→page map; existing `nowLondon`, Fajr‑rollover night logic in `ramadan.js`.

- [ ] Data model in `content.js`: `recitation` = `{ khatmNight: 27, nightEndPage: [20 values ending 666], tailJuz: [25,26,27,28,29], juz30SplitPage: <null|page> }` (nights 1–20 default to an even ≈1¼ split of pages 1–666 when values null; juz30SplitPage null → even split of 819–848).
- [ ] Failing tests: night 20 ends page 666; night 21 = juz 25 (667–696); night 25 = juz 29 (787–818); nights 26+27 split juz 30; `isKhatmNight` true on the 27th before Fajr of the 28th and false on the 26th; 29‑day month unaffected.
- [ ] Implement `recitationForNight`, `khatmNight`, `isKhatmNight`, `progressToKhatm` in `ramadan.js`; remove juz=night assumption.
- [ ] Main: "Tonight's juz" + progress read from the above; Schedule: "Night by night" lists from it; 27th shows the **khatm** state.
- [ ] `check-ramadan.mjs`: assert `recitation` present on both platforms, no stated times.
- [ ] `cd native && npm run check` green; commit.

### Task 2: Iʿtikāf booking DB (website repo, db/187)

**Files:**
- Create: `/home/user/taiyabah-mosque-website-rebrand/db/187_itikaf_booking.sql`; Modify: that repo's `README.md` (migration row).
- Test: a SQL smoke (apply to a branch or guarded block): book → capacity refuse at 21 → clean up.

**Interfaces:**
- Produces RPCs the app already calls: `itikaf_is_open(p_masjid text) -> bool`; `request_itikaf_place(payload jsonb) -> jsonb` (payload: masjid, name, phone, email, nights). Returns `{ok:true, ref}` or raises a spoken sentence when full/closed/invalid.
- Consumes: `masjid_or_sole`, the nikāḥ/hall booking RPC pattern (lock, masjid scope, capacity, fail‑closed).

- [ ] `itikaf_bookings` table (RLS deny‑all): id, masjid, name, phone, email, nights, created_at.
- [ ] A capacity source (content‑driven 20, or a `itikaf_config` row) read by the RPCs.
- [ ] `request_itikaf_place`: validate (name/phone/email non‑blank, email shape), take lock, count for masjid, refuse #21 with a clear message, insert, return ref; post to `notify` for the two emails (Task 3).
- [ ] `itikaf_is_open`: true when taking bookings and places remain.
- [ ] Smoke test: book twice (idempotency guard), fill to 20, refuse 21, email path invoked; clean up rows.
- [ ] README migration row; apply to prod; `readme_test.py` green.

### Task 3: Confirmation + office email (website repo edge)

**Files:**
- Modify: `/home/user/taiyabah-mosque-website-rebrand/supabase/functions/notify/messages.ts` (itikaf templates), `.../notify/index.ts` (reply_to support; itikaf route), `.../notify/messages_test.ts`.

**Interfaces:**
- Consumes: booking payload from Task 2's RPC call to `notify`.
- Produces: branded booker email (Reply‑To bookings@taiyabahmosque.co.uk) + separate office email to bookings@taiyabahmosque.co.uk.

- [ ] `messages.ts`: `itikafConfirmation({name,nights})` (branded HTML+text, the spec's draft, [committee bracket] sections as editable constants) and `itikafOffice({name,phone,email,nights})`.
- [ ] `index.ts`: add `reply_to` to the SMTP send; itikaf message type sends booker (Reply‑To office) + office copy (separate email, not bcc).
- [ ] `messages_test.ts`: asserts branding, Reply‑To, no bcc list, year wording "1448".
- [ ] Deploy function; a real test booking lands both emails; remove test row.

### Task 4: App form email field + success copy + go‑live

**Files:**
- Modify: `native/src/screens/Ramadan.jsx` (email field + success screen), `ramadan/content.js` (itikaf places 20, deadline + leaders/bayaan/fitrana/Eid placeholders null), `native/src/ramadan.js` (`OPEN_DAYS_BEFORE` 7 → 16).
- Test: `native/scripts/test/ramadan.test.mjs` (OPEN_DAYS_BEFORE; success‑state copy presence via a render check if available).

- [ ] Add required **email** field to the booking form; block submit on blank/invalid.
- [ ] Success screen copy: "Your place is reserved for iʿtikāf this Ramadan. Please check your email — including your junk folder — for what to prepare, what to bring, and what the masjid provides."
- [ ] Set `OPEN_DAYS_BEFORE = 16`; `check-ramadan.mjs` asserts website copy agrees.
- [ ] `cd native && npm run check` green; website build + checks green; commit.

### Task 5: Verify + ship (after showing the user)

- [ ] Full app gate + website `readme_test`/structure green; render updated Schedule/Main/LastTen for the user.
- [ ] On the user's OK: apply db/187 to prod, deploy notify, merge both repos to main, OTA publish, confirm live.

## Notes
- taiyabahmosque.co.uk unverified in Resend → From stays the verified sender; offer to verify the domain so From can read bookings@… later.
- Committee still supplies: per‑night 1–20 split, juz‑30 break page, taraweeh leaders, bayaan speakers/topics, fitrana amount, Eid times, iʿtikāf deadline + final email text.
