/**
 * Taiyabah Masjid — open the store's review page.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The one place that leaves the app for the store, shared by the Settings row
 * and the gentle prompt. Kept apart from review.js so that file stays phone-
 * free for its unit test — this half needs react-native, that half does not.
 */
import { Platform, Linking } from "react-native";
import { reviewUrl, reviewUrlFallback } from "./review";

/* Opens the store review page for this platform, falling back to the Play
   listing if the market:// scheme has no handler. Never throws — the worst
   case is nothing happens. */
export function openStoreReview() {
  const primary = reviewUrl(Platform.OS);
  if (!primary) return;
  Linking.openURL(primary).catch(() => {
    const fb = reviewUrlFallback(Platform.OS);
    if (fb) Linking.openURL(fb).catch(() => {});
  });
}
