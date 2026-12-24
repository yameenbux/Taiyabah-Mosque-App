/**
 * Taiyabah Masjid — the review prompt asks at the right time, once, and safely.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldAsk, runReviewCheck, MIN_OPENS, MIN_AGE_MS } from "../../src/ask-review.js";

const DAY = 24 * 60 * 60 * 1000;

test("shouldAsk needs enough opens, enough age, and not already asked", () => {
  const now = 1_000_000_000_000;
  const old = now - 5 * DAY;
  assert.equal(shouldAsk({ opens: MIN_OPENS, firstSeen: old }, now), true);
  assert.equal(shouldAsk({ opens: MIN_OPENS - 1, firstSeen: old }, now), false); // too few opens
  assert.equal(shouldAsk({ opens: MIN_OPENS, firstSeen: now - (DAY) }, now), false); // too new
  assert.equal(shouldAsk({ opens: MIN_OPENS, firstSeen: old, asked: true }, now), false); // already asked
  assert.equal(shouldAsk({}, now), false); // nothing recorded
  assert.equal(shouldAsk(undefined, now), false);
});

/* A tiny in-memory AsyncStorage and a recording review module. */
function fakeStore(initial) {
  let v = initial ?? null;
  return { getItem: async () => v, setItem: async (_k, val) => { v = val; }, _get: () => v };
}
function fakeReview({ available = true, action = true } = {}) {
  const calls = { requested: 0 };
  return {
    calls,
    isAvailableAsync: async () => available,
    hasAction: async () => action,
    requestReview: async () => { calls.requested += 1; },
  };
}

test("first open records state and does not ask", async () => {
  const store = fakeStore(null);
  const review = fakeReview();
  const r = await runReviewCheck({ store, review, now: 1000 });
  assert.equal(r.opens, 1);
  assert.equal(r.asked, false);
  assert.equal(review.calls.requested, 0);
  assert.match(store._get(), /"firstSeen":1000/);
});

test("asks once the threshold is met, then never again", async () => {
  const now = 10 * DAY;
  const store = fakeStore(JSON.stringify({ opens: MIN_OPENS - 1, firstSeen: 0 })); // old enough, one open short
  const review = fakeReview();
  const first = await runReviewCheck({ store, review, now });   // this open crosses MIN_OPENS
  assert.equal(first.asked, true);
  assert.equal(review.calls.requested, 1);
  // next open must NOT ask again
  const second = await runReviewCheck({ store, review, now: now + DAY });
  assert.equal(second.asked, false);
  assert.equal(review.calls.requested, 1);
});

test("does not ask when the device cannot show the prompt", async () => {
  const now = 10 * DAY;
  const store = fakeStore(JSON.stringify({ opens: MIN_OPENS + 5, firstSeen: 0 }));
  const review = fakeReview({ available: false });
  const r = await runReviewCheck({ store, review, now });
  assert.equal(r.asked, false);
  assert.equal(review.calls.requested, 0);
});

test("never throws even if storage blows up", async () => {
  const store = { getItem: async () => { throw new Error("nope"); }, setItem: async () => {} };
  const review = fakeReview();
  const r = await runReviewCheck({ store, review, now: 10 * DAY });
  assert.deepEqual(r, { opens: 0, asked: false });
});
