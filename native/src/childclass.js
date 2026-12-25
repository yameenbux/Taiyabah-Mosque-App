/* Registering a child for a children's class — the rules, with no screen.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The backend is db/190 on the website side: register_for_child_class(payload)
 * is a SECURITY DEFINER function the anon key may call, and it is the ONLY way
 * into child_class_registrations — a table that holds a child's special
 * category (health) data and that no key can read or write directly.
 *
 * This module is the app's half of that contract, and it has NO React and NO
 * react-native import ON PURPOSE: the screen draws the form, but what counts as
 * a valid registration, and the exact shape sent to Postgres, are decided here
 * where a test can reach them without a renderer. Every rule below mirrors a
 * check in register_for_child_class, so the form refuses precisely what the
 * database would — nobody waits for a round trip to be told the age is blank.
 *
 * THE TWO GROUPS, AND ONLY THOSE TWO. The database pins `programme` to a CHECK
 * of exactly these two slugs (db/190, cc_programme_known). A third children's
 * class is a new migration that widens that CHECK and a new entry here, never a
 * free-text field — so a registration can never name a class that was never
 * opened. Keep this list and the CHECK the same.
 */

export const PROGRAMMES = ["deeni-boys", "deeni-girls"];

/* The child range the database accepts (db/190, cc_age_sane). The programme
 * itself is 6–11; the bound is wider so an honest edge case is not refused, but
 * a typo (0, 211) is. Named here so the screen's hint and the guard agree. */
export const AGE_MIN = 3;
export const AGE_MAX = 17;

/* Self-contained so this module keeps its no-imports rule — form.jsx exports
 * the same two, but importing it would pull React Native into a plain test. */
export const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || "").trim());
export const isPhone = (s) => String(s || "").replace(/[^0-9]/g, "").length >= 10;

/* The age the parent typed, as a whole number, or null when it is not one.
 * Parsed defensively for the same reason the RPC parses it defensively: a
 * non-number must fail as "please give the age", never throw. */
export function parseAge(raw) {
  const s = String(raw == null ? "" : raw).trim();
  if (!/^\d{1,3}$/.test(s)) return null;
  const n = parseInt(s, 10);
  return Number.isFinite(n) ? n : null;
}

/* Which fields are wrong, as a map the screen can paint red. A field is listed
 * only when it is actually bad, so `Object.keys(validate(f)).length === 0`
 * means "ready to send". Every rule here has a twin in register_for_child_class.
 *
 * Email is the one optional contact field: blank is fine, but a value that is
 * not an address is refused rather than stored wrong. Allergy and disability
 * DETAILS are never required — the database keeps a detail only when the answer
 * is yes (cc_detail_needs_yes), and the screen only shows the box then, so
 * there is nothing to validate; an empty detail on a yes is allowed. */
export function validate(f) {
  const bad = {};
  const name = String(f.child_name || "").trim();
  const age = parseAge(f.child_age);

  if (!PROGRAMMES.includes(f.programme)) bad.programme = true;
  if (name.length < 2) bad.child_name = true;
  if (age == null || age < AGE_MIN || age > AGE_MAX) bad.child_age = true;
  if (!String(f.home_address || "").trim()) bad.home_address = true;
  if (!String(f.emergency_name || "").trim()) bad.emergency_name = true;
  if (!String(f.emergency_relationship || "").trim()) bad.emergency_relationship = true;
  if (!isPhone(f.emergency_phone)) bad.emergency_phone = true;
  if (String(f.emergency_email || "").trim() && !isEmail(f.emergency_email)) bad.emergency_email = true;
  if (!f.consent) bad.consent = true;

  return bad;
}

export const isValid = (f) => Object.keys(validate(f)).length === 0;

const clean = (s) => {
  const v = String(s == null ? "" : s).trim();
  return v === "" ? null : v;
};

/* The exact object register_for_child_class(payload) is given — the rpc()
 * helper wraps it as { payload: { masjid, ...this } }, so the masjid is added
 * there and never here. Details are dropped unless the answer is yes, so the
 * row can never read "no allergies" with an allergy note sitting beside it
 * (the database refuses that shape too, cc_detail_needs_yes). The email is
 * lowercased and the free text trimmed; blanks become null, not "". */
export function buildPayload(f) {
  const allergies = !!f.allergies;
  const disabilities = !!f.disabilities;
  return {
    programme: f.programme,
    child_name: String(f.child_name || "").trim(),
    child_age: parseAge(f.child_age),
    home_address: String(f.home_address || "").trim(),
    allergies,
    allergies_detail: allergies ? clean(f.allergies_detail) : null,
    disabilities,
    disabilities_detail: disabilities ? clean(f.disabilities_detail) : null,
    emergency_name: String(f.emergency_name || "").trim(),
    emergency_relationship: String(f.emergency_relationship || "").trim(),
    emergency_phone: String(f.emergency_phone || "").trim(),
    emergency_email: f.emergency_email ? String(f.emergency_email).trim().toLowerCase() : null,
    comments: clean(f.comments),
    consent: !!f.consent,
  };
}
