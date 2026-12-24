/**
 * Taiyabah Masjid — mounting the store-review check.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * No UI of its own. On each launch it records the open and, once the person has
 * used the app enough and for long enough, asks for a store review via the
 * native in-app sheet — the deciding and the once-only guard live in
 * ask-review.js, which never throws.
 *
 * WHY A DELAY. The check runs a few seconds after the app mounts, not on the
 * splash: the rating sheet landing the instant the app opens, before the person
 * has seen anything, is the version of this that earns one-star reviews. By the
 * time it could appear the person is already looking at today's times.
 */
import { useEffect } from "react";
import { Platform } from "react-native";
import * as StoreReview from "expo-store-review";
import { runReviewCheck } from "./ask-review";

/* Required lazily — the same bargain the rest of the app makes — so importing
   this does not drag native storage in at module load. */
const store = () => require("@react-native-async-storage/async-storage").default;

export default function KeepReview() {
  useEffect(() => {
    if (Platform.OS === "web") return;
    let alive = true;
    const timer = setTimeout(() => {
      if (!alive) return;
      runReviewCheck({ store: store(), review: StoreReview }).catch(() => {});
    }, 8000);
    return () => { alive = false; clearTimeout(timer); };
  }, []);
  return null;
}
