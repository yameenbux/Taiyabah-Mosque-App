/**
 * Taiyabah Masjid — Feed Bolton gives in MEALS, charged as meals × £3.
 *
 * No static Stripe Payment Link exists for £3/£6/£15, and one "choose your
 * amount" link cannot be pre-set to a meal count. So the Worker mints a one-off
 * Checkout for the exact pence, the same way friday.js/daily.js mint their
 * sessions. These assertions pin the three things a diff could quietly break:
 * the amount is meals × 300p, the gift carries the ramadan_foodbank tag, and
 * the Gift Aid dropdown's affirmative option has an explicit value beginning
 * "yes" — because the webhook reads dropdown.value.startsWith("yes"), and the
 * historic Gift Aid bug was a value DERIVED from a label (giftaid_test.mjs).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { foodbankCheckoutForm, MEAL_PRICE_P } from "../src/foodbank.js";

test("meal price is £3", () => {
  assert.equal(MEAL_PRICE_P, 300);
});

test("the amount is meals × £3, one-off, tagged ramadan_foodbank", () => {
  const { form, error } = foodbankCheckoutForm({ meals: 2 });
  assert.ok(!error, "2 meals should build");
  assert.equal(form["line_items[0][price_data][unit_amount]"], "600");
  assert.equal(form["line_items[0][quantity]"], "1");
  assert.equal(form.client_reference_id, "ramadan_foodbank");
  assert.equal(form.mode, "payment");
  assert.equal(foodbankCheckoutForm({ meals: 5 }).form["line_items[0][price_data][unit_amount]"], "1500");
});

test("the amount a caller may set is a whole meal count, 1..10000", () => {
  for (const bad of [0, -1, 2.5, "", "abc", 10001, null, undefined, NaN]) {
    const r = foodbankCheckoutForm({ meals: bad });
    assert.equal(r.status, 400, `meals=${JSON.stringify(bad)} must be rejected`);
    assert.ok(!r.form, `meals=${JSON.stringify(bad)} must not build a form`);
  }
  assert.ok(foodbankCheckoutForm({ meals: "3" }).form, "a whole-number string is fine");
  assert.ok(foodbankCheckoutForm({ meals: 10000 }).form, "the ceiling is allowed");
});

test("Gift Aid is offered with explicit option values the webhook can read", () => {
  const { form } = foodbankCheckoutForm({ meals: 1 });
  assert.match(form["custom_fields[0][key]"], /gift.?aid/i);
  assert.equal(form["custom_fields[0][type]"], "dropdown");
  // the affirmative option's VALUE (not its label) is what the webhook reads,
  // and readGiftAid treats anything starting with "yes" as a claim.
  assert.match(form["custom_fields[0][dropdown][options][0][value]"], /^yes/);
  assert.equal(form["custom_fields[0][dropdown][options][1][value]"], "no");
});
