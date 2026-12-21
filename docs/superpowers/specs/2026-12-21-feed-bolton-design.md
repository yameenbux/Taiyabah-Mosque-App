# Feed Bolton this Ramadan — community meals goal

**Status:** design approved (look, placement, live behaviour). Build held on
`claude/ramadan-launch-plan-…` pending committee figures; nothing ships to the
congregation until the committee signs off.

## Intent / why

Ramadan is the month of giving, and the app reaches the whole congregation
(900+ members). Today every donation in the app is a private, invisible
transaction. Feed Bolton turns giving into **one shared, visible act**: a single
live total the community fills together, funding food for Bolton's needy through
the masjid's **own** Taiyabah Masjid Food Bank. The innovation is the *collective
visibility* — people see the community's effort climbing, not just their own £5.

## Goals

- A **live running total** of real donations, shown as **meals funded** at
  **£3 per meal** (committee figure), climbing toward a **2,000-meal goal**
  (£6,000).
- Giving in one or two taps **by meals**: 1 meal (£3) / 2 (£6) / 5 (£15) /
  Other, each charged as meals × £3 by the Worker (no new Stripe links).
- Money goes to the **Taiyabah Masjid Food Bank** (the masjid's own), named on
  the card so donors know it is Taiyabah's initiative; the Stripe description and
  receipt carry the name too (the receipt is the donor's proof of giving).
- **Gift Aid** carried through, exactly as the existing giving flow does.
- Ṣadaqah, kept clearly distinct from "Zakat is not taken here."

## Non-goals / anti-goals

- **No names, no faces, no free text on the card** — the community is the number,
  not a wall of people (privacy rules + no-faces rule + no moderation burden).
- **No fake or seeded number.** The total is only real, confirmed, attributed
  gifts. A vanity figure would betray the whole point.
- **App donations only** (committee decision). Cash/offline collected at the
  masjid is *not* counted — no office data-entry path in v1.
- Not a replacement for the new-build appeal; it sits below it.

## Constraints

- No human faces anywhere (CLAUDE.md). Card uses the girih motif only.
- Count-only on the client — no donor/personal data reaches the app.
- Ships to both stores together; native change needs a build (not OTA).
- `index.html` is in the service-worker shell → bump `CACHE` when it changes.
- Gate (`cd native && npm run check`) green before done.

## Approaches considered

There is essentially **one sensible way**, because the giving rails already
exist and the house rule is "a volunteer can still operate it in a year":

- **Reuse Stripe payment links + the existing `stripe-webhook`** (chosen). A new
  link tagged `client_reference_id=ramadan_foodbank`; the webhook already records
  confirmed, attributed gifts. A count-only total is summed from those rows and
  read by the app on screen open. No new payment rails, no new moving parts.
- *Rejected — bespoke donation backend / Stripe Elements in-app:* more code, PCI
  surface, and a second way to take money that can drift from the rest.
- *Rejected — Supabase Realtime auto-ticking number:* nice drama, but battery/
  connection cost for a card nobody stares at. Left as a possible later add;
  refresh-on-open is enough.

## The how (decided)

The fund tag `ramadan_foodbank` passes through **three existing whitelists**,
each of which must learn it or the gift is silently dropped/un-totalled:
the Worker's `FUNDS`, the webhook's `PURPOSES`, and the `donations.purpose`
CHECK constraint.

1. **Payment:** no new Stripe links. A new Worker route
   `POST /api/donate/foodbank {meals}` mints a one-off Stripe Checkout for
   `meals × 300p`, `client_reference_id=ramadan_foodbank`, Gift Aid on — the
   same dynamic-amount pattern `friday.js`/`daily.js` already use. Checkout
   description names "Taiyabah Masjid Food Bank"; Stripe's own receipt is the
   donor's proof.
2. **Record:** `stripe-webhook` adds `ramadan_foodbank` to `PURPOSES`; it then
   records through the existing `record_public_donation()` path.
3. **Total:** a new migration (db/189) widens the `donations.purpose` CHECK to
   include `ramadan_foodbank`, and adds a **count-only** SECURITY DEFINER read
   `ramadan_foodbank_total()` returning the summed paid pence (no donor rows,
   no names), granted to anon. The app divides by 300 for meals.
4. **Config (fixed, committee-set):** `MEAL_PRICE_P = 300` and
   `GOAL_MEALS = 2000`, as named constants shared by the card maths and the
   Worker's `unit_amount`. One-line edit if the committee revises them.
5. **Live:** **refresh-on-open / pull-to-refresh.** Current to the last few
   seconds of any confirmed gift. (Realtime deferred.)
6. **Card — native** `Ramadan` screen, placed **immediately after the new-build
   appeal**, and the **web-shell** `index.html` mirror. Plum crown with the live
   number + goal bar; cream body with the £5-feeds-one-person line naming the
   Food Bank, the give buttons, the Gift Aid note, and the anonymous
   "someone funded N meals a moment ago · N nights left" ticker.
7. **i18n:** new `ramadan.*` / `giving.*` keys through `lang/src`, both pack
   systems rebuilt; `sw.js` CACHE bumped.

## Left to the builder / committee

- **Committee:** figures now set — **£3/meal, 2,000-meal goal**. Still owed:
  a nod that the Food Bank receives this tagged fund, and review of the
  ur/gu/ar strings. Nothing deploys to production until that sign-off.
- **Builder:** whether the ticker's "a moment ago" is the single latest gift or
  a short rolling list (latest single, v1); whether the total read also returns
  a gift count for the ticker or that is a second tiny read.

## Known, deferred to launch (owner's decision)

- **The "Other" gift's Stripe receipt does not name the Food Bank.** The meal
  buttons mint a Worker Checkout whose product is "Taiyabah Masjid Food Bank —
  Feed Bolton", so their receipts name it; "Other" opens the generic
  choose-amount donate link, whose product description is generic. The gift
  still counts (tagged `ramadan_foodbank`) and still gets Gift Aid. Fixing it
  means routing "Other" through the Worker with an in-app amount entry. The
  owner chose to leave it for launch.

## Not deployed until go-live

Build and commit on the held branch only. The db/189 migration, the webhook
redeploy and the Worker route are **not** pushed to production until the
Ramadan launch is approved — the card is the only thing that references the
tag, so nothing is user-visible before then. SQL is smoke-tested rolled back,
as db/187 was.
