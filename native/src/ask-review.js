/**
 * Taiyabah Masjid — asking for a store review, at the right moment, once.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * Reviews are what make a stranger trust the download, and the app shipped with
 * none of them asked for. This asks — but carefully, because a rating prompt in
 * the wrong place is the fastest way to earn a one-star "stop nagging me".
 *
 * THE RULES IT KEEPS:
 *   · Never on the first run. Somebody who has opened the app once has nothing
 *     to say yet; asking then is asking a stranger. It waits for a few opens
 *     AND a couple of days, so the person has actually lived with it.
 *   · Once, ever. Once it has asked, it records that and never asks again — the
 *     OS also rate-limits the native prompt, but we do not lean on that.
 *   · The native in-app sheet only (expo-store-review): the star sheet that
 *     appears over the app and never takes the person to the browser. If the
 *     device cannot show it, nothing happens — no fallback nag.
 *   · It never throws. A rating prompt is a courtesy; it must not be able to
 *     break a launch.
 *
 * The decision is a pure function (shouldAsk) so it can be tested exhaustively;
 * runReviewCheck wires it to storage and the native prompt, both injected.
 */

export const MIN_OPENS = 4;                       // opens before we may ask
export const MIN_AGE_MS = 2 * 24 * 60 * 60 * 1000; // and at least two days since first open
const KEY = "review.state";                       // { opens, firstSeen, asked }

/** The decision, pure. True only when the person has opened the app enough, has
    had it long enough, and has not already been asked. */
export function shouldAsk(state, now) {
  const s = state || {};
  if (s.asked) return false;
  if ((s.opens || 0) < MIN_OPENS) return false;
  if (s.firstSeen == null || (now - s.firstSeen) < MIN_AGE_MS) return false;
  return true;
}

function readState(raw) {
  try { const s = JSON.parse(raw); return (s && typeof s === "object") ? s : {}; }
  catch { return {}; }
}

/**
 * Record this open and, if the moment is right, ask for a review. Never throws.
 *
 * @param store  AsyncStorage-like { getItem, setItem }
 * @param review expo-store-review-like { isAvailableAsync, hasAction, requestReview }
 * @param now    current time in ms (injectable for tests)
 * @returns {Promise<{opens:number, asked:boolean}>} what it did — for tests
 */
export async function runReviewCheck({ store, review, now = Date.now() } = {}) {
  try {
    const state = readState(await store.getItem(KEY));
    state.opens = (state.opens || 0) + 1;
    if (state.firstSeen == null) state.firstSeen = now;

    let asked = false;
    if (shouldAsk(state, now)) {
      const available = await review.isAvailableAsync();
      const hasAction = await review.hasAction();
      if (available && hasAction) {
        await review.requestReview();
        state.asked = true;
        asked = true;
      }
    }
    await store.setItem(KEY, JSON.stringify(state));
    return { opens: state.opens, asked };
  } catch {
    return { opens: 0, asked: false };
  }
}
