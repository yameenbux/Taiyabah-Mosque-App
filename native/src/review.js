/**
 * Taiyabah Masjid — when, and where, to ask for a review.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The store links and the "should we ask yet?" decision, kept here on their
 * own — pure, phone-free — so they can be unit-tested without a device and
 * shared by the Settings row and the gentle prompt.
 *
 * The prompt is deliberately shy. It waits until somebody has actually used
 * the app a few times over a few days, never nags, and after two "not now"s
 * it stops for good. Asking a first-time opener, or asking twice in a week,
 * is how a good app turns into a pushy one — and this is an app a congregation
 * opens five times a day, so the bar for interrupting them is high.
 */

export const REVIEW = {
  minOpens: 5,            // used the app at least this many times
  minDaysSinceFirst: 2,  // ...and has had it for at least this long
  snoozeDays: 45,         // after a "not now", stay quiet this long
  maxDeclines: 2,         // after this many "not now"s, never ask again
};

const IOS_APP_ID = "6822250468";
const ANDROID_PACKAGE = "com.taiyabahmasjid.app";

/* Where "Rate this app" sends somebody. iOS opens straight on the review
   composer; Google Play has no write-review deep link, so Android opens the
   listing, where the rating control lives. */
export function reviewUrl(os) {
  if (os === "ios") return `https://apps.apple.com/app/id${IOS_APP_ID}?action=write-review`;
  if (os === "android") return `market://details?id=${ANDROID_PACKAGE}`;
  return null;
}

/* Used only if the market:// scheme can't be opened (no Play Store app). */
export function reviewUrlFallback(os) {
  if (os === "android") return `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;
  return null;
}

const DAY = 24 * 60 * 60 * 1000;

/* The whole decision, as a pure function of the saved state and the clock.
   state = { opens, firstOpenAt, rated, lastAskedAt, declines }. Any missing
   field is treated as "not yet", so a fresh phone is never asked. */
export function shouldAskForReview(state, now) {
  const s = state || {};
  if (s.rated) return false;                                   // already rated — never again
  if ((s.declines || 0) >= REVIEW.maxDeclines) return false;   // said no enough times
  if ((s.opens || 0) < REVIEW.minOpens) return false;          // not enough use yet
  if (!s.firstOpenAt || now - s.firstOpenAt < REVIEW.minDaysSinceFirst * DAY) return false;
  if (s.lastAskedAt && now - s.lastAskedAt < REVIEW.snoozeDays * DAY) return false; // snoozed
  return true;
}
