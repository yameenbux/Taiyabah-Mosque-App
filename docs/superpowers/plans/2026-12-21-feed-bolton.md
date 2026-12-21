# Feed Bolton Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A live "Feed Bolton this Ramadan" meals-goal card on the Ramadan screen that funds the Taiyabah Masjid Food Bank through the existing giving rails, showing a real running total of meals funded toward a 2,000-meal goal.

**Architecture:** Donations ride the existing Stripe→webhook→`donations` pipeline under a new fund tag `ramadan_foodbank`. The Worker mints a dynamic-amount one-off Checkout (`meals × £3`) the way `friday.js`/`daily.js` already do, so no new Stripe links. A count-only SECURITY DEFINER read totals the tagged gifts; the native card and web-shell mirror read it on open and render meals = pence ÷ 300 against a 2,000 goal.

**Tech Stack:** React Native (Expo) + web-shell `index.html`; Cloudflare Worker (`worker/`); Supabase Postgres (website repo `db/`), `stripe-webhook` edge function; i18n via `lang/src` → `build-i18n.mjs` + `build-lang.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-21-feed-bolton-design.md`

## Global Constraints

- Two repos: app `Taiyabah-Mosque-App` (branch `claude/ramadan-launch-plan-1797861129`), website `taiyabah-mosque-website-rebrand` (its held branch). Commit to the held branch in each; **no push, no production deploy** until committee sign-off.
- **Figures, verbatim:** `MEAL_PRICE_P = 300` (£3/meal), `GOAL_MEALS = 2000`. Fund tag string is exactly `ramadan_foodbank`.
- Fund tag must be added to **all three** whitelists or the gift is dropped/un-totalled: Worker `FUNDS`, webhook `PURPOSES`, `donations.purpose` CHECK.
- No human faces; card uses the girih motif only. Count-only on the client — no donor/personal data in any response the app reads.
- Recipient named "Taiyabah Masjid Food Bank" on the card and in the Checkout description. It is ṣadaqah, distinct from zakāt.
- Next free website migration number is **189**.
- `index.html` is in the service-worker SHELL → bump `CACHE` in `sw.js` in the same commit that changes it.
- Gate before done: `cd native && npm run check` green (needs `python3 -m http.server 8111` from app repo root).

## Review Focus

- **Unknown/empty `meals` posted to the Worker route** (e.g. `0`, negative, non-integer, huge) → must be clamped/rejected, never mint a £0 or absurd Checkout. Tested in Task 3.
- **Total read before any gift exists** → returns 0 meals / 0% cleanly, not null or an error. Tested in Task 1.
- **A `ramadan_foodbank` gift lands while the CHECK still forbids it** (ordering) → the constraint widening (Task 1) must be applied before any such gift, else it is stored NULL and never counted. Called out in Task 1 + Task 2 interfaces.
- **Total read returns no donor rows/names** even as the sum grows → anon-granted function selects only an aggregate. Tested in Task 1.
- **Card maths rounding** (pence ÷ 300 with partial pounds from Gift Aid or odd amounts) → meals shown as a whole number, floor, never "3.3 meals". Tested in Task 4.

---

### Task 1: DB — widen purpose CHECK + count-only total (website repo)

**Files:**
- Create: `db/189_feed_bolton_food_bank.sql`
- Test: inline `do $$ ... $$` smoke block run against the live DB in a transaction and ROLLED BACK (pattern of db/187).

**Interfaces:**
- Produces: `public.ramadan_foodbank_total(p_masjid uuid default null) returns jsonb` → `{ "pence": <bigint>, "meals": <int> }`, SECURITY DEFINER, `grant execute ... to anon`. `meals = floor(pence / 300)`. Sums `donations.amount_p` where `purpose = 'ramadan_foodbank'` and `status = 'paid'`, scoped to the sole masjid when `p_masjid` is null (same resolution db/187 uses).
- Produces: `donations.purpose` CHECK now includes `'ramadan_foodbank'`.

- [ ] **Step 1: Write the failing smoke test** — a rolled-back `do $$` block that: (a) inserts a `donations` row with `purpose='ramadan_foodbank', amount_p=900, status='paid'` and asserts it does NOT raise (constraint allows it); (b) asserts `ramadan_foodbank_total()` returns `pence=900, meals=3`; (c) asserts a second `status='pending'` row of 300p does not change the total; (d) asserts the function's result has no `name`/`donor` keys.
- [ ] **Step 2: Run it against the DB (via Supabase `execute_sql`, wrapped `begin; … ; rollback;`)** — Expected: FAIL (constraint rejects `ramadan_foodbank`, function missing).
- [ ] **Step 3: Write `db/189_feed_bolton_food_bank.sql`** — `alter table public.donations drop constraint <purpose check name>, add constraint … check (purpose is null or purpose in ('general','sadaqah','lillah','newbuild','ramadan_foodbank'))` (read the exact constraint name from the live schema first); then `create or replace function public.ramadan_foodbank_total(...)` as specified, with `revoke all` then `grant execute to anon`.
- [ ] **Step 4: Apply via `mcp__Supabase__apply_migration`, then re-run the smoke block rolled back** — Expected: PASS all asserts.
- [ ] **Step 5: Commit** `db/189_feed_bolton_food_bank.sql` to the website held branch.

---

### Task 2: Webhook — accept the fund tag (website repo)

**Files:**
- Modify: `supabase/functions/stripe-webhook/index.ts`
- Test: a Deno/`node --experimental-strip-types` render check that the purpose routing recognises `ramadan_foodbank`.

**Interfaces:**
- Consumes: Task 1's widened CHECK (a recognised purpose must be storable).
- Produces: `PURPOSES` array now contains `'ramadan_foodbank'`; a session with `client_reference_id='ramadan_foodbank'` is routed to `record_public_donation` with `p_purpose='ramadan_foodbank'`.

- [ ] **Step 1: Write the failing test** — assert that `PURPOSES.includes('ramadan_foodbank')` and that the purpose-branch is taken for that reference (export/trim-test the predicate the file already uses to decide a donate-page purpose).
- [ ] **Step 2: Run it** — Expected: FAIL (not in list).
- [ ] **Step 3: Add `'ramadan_foodbank'` to `const PURPOSES`** (the one place that whitelist is defined).
- [ ] **Step 4: Run the test** — Expected: PASS. Do NOT redeploy the function (held until go-live).
- [ ] **Step 5: Commit** to the website held branch.

---

### Task 3: Worker — `/api/donate/foodbank` dynamic Checkout (app repo)

**Files:**
- Modify: `worker/worker.js` (route), `worker/src/foodbank.js` (new form builder, mirroring `friday.js`), the shared `FUNDS` list.
- Test: `worker/` test file beside existing worker tests.

**Interfaces:**
- Consumes: nothing from earlier tasks at runtime (independent until a real payment flows).
- Produces: `POST /api/donate/foodbank { meals }` → `{ url }`; `foodbankCheckoutForm({ meals, product, returnUrl })` builds a one-off Checkout form with `client_reference_id='ramadan_foodbank'` and `line_items[0][price_data][unit_amount] = meals * 300`. `FUNDS` now includes `'ramadan_foodbank'`.

- [ ] **Step 1: Write the failing test** — `foodbankCheckoutForm({meals:2})` yields `unit_amount = "600"` and `client_reference_id = "ramadan_foodbank"`; `meals` of `0`, `-1`, `2.5`, `''`, and `10001` are rejected (route returns 400, form not built); `meals:5` → `"1500"`.
- [ ] **Step 2: Run it** — Expected: FAIL (module/route absent).
- [ ] **Step 3: Implement `foodbankCheckoutForm` in `worker/src/foodbank.js`** (copy `fridayCheckoutForm` shape; drop the Friday anchoring; integer-clamp `meals` to `1..10000`) and the `/api/donate/foodbank` route in `worker/worker.js` (mirror the `/api/donate/friday` branch); add `'ramadan_foodbank'` to `FUNDS`.
- [ ] **Step 4: Run the test** — Expected: PASS.
- [ ] **Step 5: Commit** to the app held branch.

---

### Task 4: Native Feed Bolton card + maths (app repo)

**Files:**
- Create: `native/src/ramadan-foodbank.js` (pure maths + config), `native/scripts/test/ramadan-foodbank.test.mjs`.
- Modify: `native/src/screens/Ramadan.jsx` (render the card after the new-build appeal), `lang/src/28-ramadan.json` (new strings).

**Interfaces:**
- Consumes: Task 3's `POST /api/donate/foodbank { meals }`; Task 1's `ramadan_foodbank_total()` via the app's existing Supabase read helper.
- Produces: `MEAL_PRICE_P = 300`, `GOAL_MEALS = 2000`; `mealsFunded(penceTotal) -> int` (`Math.floor(pence/300)`); `goalPct(meals) -> number` (0–100, clamped); `foodbankBody(meals) -> { meals }`.

- [ ] **Step 1: Write the failing test** — `mealsFunded(900)===3`, `mealsFunded(1000)===3` (floor), `mealsFunded(0)===0`; `goalPct(1000)===50`, `goalPct(2500)===100` (clamp), `goalPct(0)===0`.
- [ ] **Step 2: Run `node native/scripts/test/ramadan-foodbank.test.mjs`** — Expected: FAIL (module absent).
- [ ] **Step 3: Implement `native/src/ramadan-foodbank.js`** with the constants and three pure functions.
- [ ] **Step 4: Run the test** — Expected: PASS.
- [ ] **Step 5: Build the card in `Ramadan.jsx`** — translate the approved mockup card (plum crown: eyebrow, LIVE pill, title, "Through the Taiyabah Masjid Food Bank", big meals number, gold goal bar + "N% of the way / Goal 2,000 meals"; cream body: "£3 feeds one person … Taiyabah Masjid Food Bank …", meal buttons 1/2/5/Other → `open` the Worker Checkout url, Gift Aid note, anonymous ticker). Read the total with the existing Supabase read on screen focus; placed immediately after the new-build appeal. Add the `ramadan.*`/`giving.*` strings to `lang/src/28-ramadan.json` (en text in `Ramadan.jsx` via `t()`; ur/gu/ar drafts).
- [ ] **Step 6: Rebuild packs** — `node scripts/build-lang.mjs && node native/scripts/build-i18n.mjs`; verify new keys in all packs.
- [ ] **Step 7: Commit** to the app held branch.

---

### Task 5: Web-shell mirror + cache (app repo)

**Files:**
- Modify: `index.html` (Feed Bolton card in the Ramadan page, after the new-build appeal; ES-safe inline JS reading the same total endpoint), `sw.js` (CACHE bump).

**Interfaces:**
- Consumes: Task 1's total read, Task 3's Worker route, Task 4's strings/keys.
- Produces: the web-shell Ramadan page renders the same card and number.

- [ ] **Step 1:** Add the card markup + the fetch-and-render logic to `index.html` (match the native copy and the `data-i18n` keys; app-repo `index.html` is not ES5-limited).
- [ ] **Step 2:** Bump `CACHE` in `sw.js` by one.
- [ ] **Step 3: Run the gate** — start `python3 -m http.server 8111` at app root, then `cd native && npm run check`. Expected: all release checks pass (parity, i18n, ids, third-parties, Stripe-links attribution).
- [ ] **Step 4: Commit** to the app held branch.

---

## Self-review notes

- Spec coverage: live total (T1), tag accepted end-to-end (T1 CHECK, T2 webhook, T3 Worker `FUNDS`), meals/goal maths & card (T4), web-shell mirror + cache (T5), i18n (T4/T5), no-deploy hold (global constraint). Gift Aid is inherited from the existing Checkout path — no task changes it, by design.
- Ordering: T1 before T2 (constraint before any recognised gift). T3 is independent and can land in parallel with T1/T2. T4 depends on T3 (route) + T1 (read). T5 depends on T4.
- The ticker's "N nights left" is display-only from the existing Ramadan date maths (`ramadan.js`), not a new source.
