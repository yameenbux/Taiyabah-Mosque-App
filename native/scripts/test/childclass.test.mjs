/**
 * Taiyabah Masjid — the rules for registering a child for a children's class.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * Every assertion here mirrors a check in register_for_child_class (db/190):
 * what the database refuses, the form must refuse first, and what the form
 * sends must be the exact shape the function reads. No real child's details —
 * invented names only, as the website CLAUDE.md requires of every fixture.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PROGRAMMES, AGE_MIN, AGE_MAX, parseAge, validate, isValid, buildPayload,
} from "../../src/childclass.js";

/* A complete, valid registration — invented throughout. Spread and override
 * one field per case, so each test says exactly what it is about. */
const good = () => ({
  programme: "deeni-boys",
  child_name: "Test Child",
  child_age: "9",
  home_address: "1 Example Street, Bolton",
  allergies: false, allergies_detail: "",
  disabilities: false, disabilities_detail: "",
  emergency_name: "Test Adult",
  emergency_relationship: "Parent",
  emergency_phone: "07700 900123",
  emergency_email: "",
  comments: "",
  consent: true,
});

test("the two groups are exactly the database's two", () => {
  assert.deepEqual(PROGRAMMES, ["deeni-boys", "deeni-girls"]);
});

test("a complete, consented registration is valid", () => {
  assert.equal(isValid(good()), true);
  assert.deepEqual(validate(good()), {});
});

test("no consent is refused — the lawful basis cannot be skipped", () => {
  assert.equal(validate({ ...good(), consent: false }).consent, true);
  assert.equal(isValid({ ...good(), consent: false }), false);
});

test("an unknown programme is refused", () => {
  assert.equal(validate({ ...good(), programme: "adult-arabic" }).programme, true);
  assert.equal(validate({ ...good(), programme: null }).programme, true);
  for (const p of PROGRAMMES) assert.equal(validate({ ...good(), programme: p }).programme, undefined);
});

test("the age must be a whole number inside the child range", () => {
  assert.equal(validate({ ...good(), child_age: "" }).child_age, true);
  assert.equal(validate({ ...good(), child_age: "abc" }).child_age, true);
  assert.equal(validate({ ...good(), child_age: String(AGE_MIN - 1) }).child_age, true);
  assert.equal(validate({ ...good(), child_age: String(AGE_MAX + 1) }).child_age, true);
  assert.equal(validate({ ...good(), child_age: "211" }).child_age, true);
  // the two ends are accepted
  assert.equal(validate({ ...good(), child_age: String(AGE_MIN) }).child_age, undefined);
  assert.equal(validate({ ...good(), child_age: String(AGE_MAX) }).child_age, undefined);
});

test("parseAge is strict: only a plain whole number", () => {
  assert.equal(parseAge("9"), 9);
  assert.equal(parseAge(" 9 "), 9);
  assert.equal(parseAge("9.5"), null);
  assert.equal(parseAge("-3"), null);
  assert.equal(parseAge(""), null);
  assert.equal(parseAge(null), null);
});

test("name, address, emergency name and relationship are all required", () => {
  assert.equal(validate({ ...good(), child_name: " " }).child_name, true);
  assert.equal(validate({ ...good(), child_name: "A" }).child_name, true); // one letter is not a name
  assert.equal(validate({ ...good(), home_address: "   " }).home_address, true);
  assert.equal(validate({ ...good(), emergency_name: "" }).emergency_name, true);
  assert.equal(validate({ ...good(), emergency_relationship: "" }).emergency_relationship, true);
});

test("the emergency phone needs at least ten digits, however it is spaced", () => {
  assert.equal(validate({ ...good(), emergency_phone: "07700 900123" }).emergency_phone, undefined);
  assert.equal(validate({ ...good(), emergency_phone: "+44 7700 900123" }).emergency_phone, undefined);
  assert.equal(validate({ ...good(), emergency_phone: "12345" }).emergency_phone, true);
  assert.equal(validate({ ...good(), emergency_phone: "" }).emergency_phone, true);
});

test("the emergency email is optional, but a value must be an address", () => {
  assert.equal(validate({ ...good(), emergency_email: "" }).emergency_email, undefined);
  assert.equal(validate({ ...good(), emergency_email: "a@b.co" }).emergency_email, undefined);
  assert.equal(validate({ ...good(), emergency_email: "not-an-email" }).emergency_email, true);
});

test("the payload is exactly what register_for_child_class reads", () => {
  const p = buildPayload(good());
  assert.deepEqual(Object.keys(p).sort(), [
    "allergies", "allergies_detail", "child_age", "child_name", "comments",
    "consent", "disabilities", "disabilities_detail", "emergency_email",
    "emergency_name", "emergency_phone", "emergency_relationship",
    "home_address", "programme",
  ]);
  assert.equal(p.child_age, 9);                 // a number, not "9"
  assert.equal(p.consent, true);
  assert.equal(p.emergency_email, null);        // blank → null, not ""
  assert.equal(p.comments, null);
});

test("a detail is kept only with its yes, and trimmed; a no drops any stray detail", () => {
  const withYes = buildPayload({ ...good(), allergies: true, allergies_detail: "  peanuts  " });
  assert.equal(withYes.allergies, true);
  assert.equal(withYes.allergies_detail, "peanuts");

  // detail typed, then the answer switched back to no: the detail must not travel
  const switchedBack = buildPayload({ ...good(), allergies: false, allergies_detail: "peanuts" });
  assert.equal(switchedBack.allergies, false);
  assert.equal(switchedBack.allergies_detail, null);

  // yes with no detail is allowed (the database permits it)
  const yesNoDetail = buildPayload({ ...good(), disabilities: true, disabilities_detail: "" });
  assert.equal(yesNoDetail.disabilities, true);
  assert.equal(yesNoDetail.disabilities_detail, null);
});

test("the email is lowercased and the free text trimmed", () => {
  const p = buildPayload({ ...good(), emergency_email: "  Parent@Example.COM ", comments: "  thank you  " });
  assert.equal(p.emergency_email, "parent@example.com");
  assert.equal(p.comments, "thank you");
});
