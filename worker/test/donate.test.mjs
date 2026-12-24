/**
 * Taiyabah Masjid — one-off and monthly giving, minted as Checkout Sessions.
 *
 * The two things worth pinning: the return address cannot be talked into
 * sending a donor off the masjid's own sites, and Gift Aid rides on every gift
 * with a key and values the webhook can read without guessing. giftaid.ts has
 * lost 25p in the pound twice to a guessed value; this is where that is stopped
 * at the source, so it is tested rather than trusted.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  onceCheckoutForm, monthlyCheckoutForm, safeReturn, DONATE_AMOUNTS,
} from "../src/donate.js";

test("safeReturn allows the masjid's own sites and nothing else", () => {
  assert.equal(safeReturn("https://taiyabahapp.ysbdesigns.uk/"), "https://taiyabahapp.ysbdesigns.uk/");
  assert.equal(safeReturn("https://www.taiyabahmasjid.com/give"), "https://www.taiyabahmasjid.com/give");
  /* Off-list, junk, and the classic "evil.com?x=good" all fall back. */
  for (const bad of [
    "https://evil.test/", "http://taiyabahapp.ysbdesigns.uk/", "not a url",
    "https://evil.test/?x=https://taiyabahapp.ysbdesigns.uk/", "", null, undefined,
  ]) assert.equal(safeReturn(bad), "https://taiyabahapp.ysbdesigns.uk/", `${bad}`);
});

test("safeReturn keeps the path but drops any query the caller slipped in", () => {
  assert.equal(safeReturn("https://taiyabahapp.ysbdesigns.uk/donated?gave=evil#x"),
    "https://taiyabahapp.ysbdesigns.uk/donated");
});

test("a one-off gift is a payment in pence, with a Donate button", () => {
  const f = onceCheckoutForm({ amount: "25", fund: "sadaqah" }).form;
  assert.equal(f.mode, "payment");
  assert.equal(f.submit_type, "donate");
  assert.equal(f["line_items[0][price_data][unit_amount]"], "2500");
  assert.equal(f.client_reference_id, "sadaqah");
  assert.match(f.success_url, /\?gave=once$/);
});

test("a one-off of 'other' lets the donor set the amount, floored at £1", () => {
  const f = onceCheckoutForm({ amount: "other", fund: "general" }).form;
  assert.equal(f["line_items[0][price_data][custom_unit_amount][enabled]"], "true");
  assert.equal(f["line_items[0][price_data][custom_unit_amount][minimum]"], "100");
  assert.equal(f["line_items[0][price_data][unit_amount]"], undefined);
});

test("a one-off refuses an amount that is not offered", () => {
  for (const bad of ["7", "0", "-5", "", null, "1000000", "ten"])
    assert.ok(onceCheckoutForm({ amount: bad }).error, `${bad}`);
  for (const good of DONATE_AMOUNTS) assert.ok(onceCheckoutForm({ amount: good }).form, good);
});

test("a monthly gift is a pound-a-month subscription, fixed tiers only", () => {
  const f = monthlyCheckoutForm({ amount: "10", fund: "lillah" }).form;
  assert.equal(f.mode, "subscription");
  assert.equal(f["line_items[0][price_data][recurring][interval]"], "month");
  assert.equal(f["line_items[0][price_data][unit_amount]"], "1000");
  assert.equal(f.client_reference_id, "lillah");
  assert.match(f.success_url, /\?gave=monthly$/);
  /* "other" is not a monthly option and must be refused, not minted. */
  assert.ok(monthlyCheckoutForm({ amount: "other" }).error);
});

test("both gifts ask Gift Aid with an explicit key and yes/no values", () => {
  for (const f of [onceCheckoutForm({ amount: "5" }).form, monthlyCheckoutForm({ amount: "5" }).form]) {
    assert.equal(f["custom_fields[0][key]"], "gift_aid");
    assert.equal(f["custom_fields[0][type]"], "dropdown");
    assert.equal(f["custom_fields[0][dropdown][options][0][value]"], "yes");
    assert.equal(f["custom_fields[0][dropdown][options][1][value]"], "no");
    assert.equal(f.billing_address_collection, "required");
  }
});

test("an unknown fund becomes general rather than travelling through", () => {
  assert.equal(onceCheckoutForm({ amount: "5", fund: "newbuild" }).form.client_reference_id, "general");
  assert.equal(monthlyCheckoutForm({ amount: "5", fund: "../etc" }).form.client_reference_id, "general");
});
