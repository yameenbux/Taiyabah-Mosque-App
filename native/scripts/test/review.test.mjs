/**
 * Taiyabah Masjid — the "should we ask for a review yet?" decision.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The cost of getting this wrong is a congregation nagged for a review on a
 * screen they open five times a day, so the shyness is pinned here: a fresh
 * phone is never asked, a rater is never asked again, and two "not now"s end
 * it for good.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldAskForReview, reviewUrl, reviewUrlFallback, REVIEW } from "../../src/review.js";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;
// a state that DOES qualify, as the baseline each case bends one way
const ready = () => ({ opens: REVIEW.minOpens, firstOpenAt: NOW - (REVIEW.minDaysSinceFirst + 1) * DAY });

test("asks once the quiet conditions are met", () => {
  assert.equal(shouldAskForReview(ready(), NOW), true);
});

test("never asks a fresh or barely-used phone", () => {
  assert.equal(shouldAskForReview(null, NOW), false);
  assert.equal(shouldAskForReview({}, NOW), false);
  assert.equal(shouldAskForReview({ opens: REVIEW.minOpens - 1, firstOpenAt: NOW - 10 * DAY }, NOW), false);
});

test("never asks before the app has been held long enough", () => {
  assert.equal(shouldAskForReview({ opens: 20, firstOpenAt: NOW - 1 * 60 * 60 * 1000 }, NOW), false);
});

test("never asks again once rated", () => {
  assert.equal(shouldAskForReview({ ...ready(), rated: true }, NOW), false);
});

test("stays silent for the snooze window after a 'not now', then returns", () => {
  const s = { ...ready(), lastAskedAt: NOW - (REVIEW.snoozeDays - 1) * DAY, declines: 1 };
  assert.equal(shouldAskForReview(s, NOW), false);
  const later = { ...ready(), lastAskedAt: NOW - (REVIEW.snoozeDays + 1) * DAY, declines: 1 };
  assert.equal(shouldAskForReview(later, NOW), true);
});

test("gives up for good after the maximum declines", () => {
  const s = { ...ready(), lastAskedAt: NOW - 365 * DAY, declines: REVIEW.maxDeclines };
  assert.equal(shouldAskForReview(s, NOW), false);
});

test("store URLs: iOS opens the review composer, Android the listing", () => {
  assert.match(reviewUrl("ios"), /^https:\/\/apps\.apple\.com\/app\/id6822250468\?action=write-review$/);
  assert.equal(reviewUrl("android"), "market://details?id=com.taiyabahmasjid.app");
  assert.equal(reviewUrl("web"), null);
  assert.equal(reviewUrlFallback("android"), "https://play.google.com/store/apps/details?id=com.taiyabahmasjid.app");
  assert.equal(reviewUrlFallback("ios"), null);
});
