/**
 * Taiyabah Masjid — a gentle, once-in-a-while invitation to review the app.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * Reviews are how the masjid's own app climbs above the generic prayer-time
 * apps in the stores, so they are worth asking for — but only of somebody who
 * has used the app enough to mean it, and never in a way that gets in the way.
 *
 * So this sits out of sight until the quiet conditions in review.js are met
 * (a handful of opens over a few days), then shows ONE small card above the
 * tab bar: rate it, or not now. "Not now" buys 45 days of silence and, after
 * the second one, silence for good. "Rate it" opens the store and never asks
 * again. It also stays away while the phone is offline — the store link would
 * only fail, and a dead button is a worse first impression than no ask at all.
 *
 * It is NOT the native in-app rating dialog: that needs a module compiled into
 * the binary (expo-store-review), which a native release would add. This is
 * the over-the-air half — a card plus a store deep-link — so it can ship to
 * the build already on people's phones. review-open.js is the one door out.
 */
import React from "react";
import { View, Text, Pressable, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C, F, R } from "./theme";
import { COLUMN } from "./layout";
import { aboveTabBar } from "./chrome";
import { useApp } from "./store";
import { useOffline } from "./reach";
import { shouldAskForReview } from "./review";
import { openStoreReview } from "./review-open";

const KEY = "reviewState";

async function load() {
  try { return JSON.parse(await AsyncStorage.getItem(KEY)) || {}; } catch { return {}; }
}
async function patch(fields) {
  const s = await load();
  try { await AsyncStorage.setItem(KEY, JSON.stringify({ ...s, ...fields })); } catch {}
}

export default function ReviewPrompt() {
  const { t, fs, rtl } = useApp();
  const insets = useSafeAreaInsets();
  const offline = useOffline();
  const [show, setShow] = React.useState(false);

  React.useEffect(() => {
    if (Platform.OS !== "ios" && Platform.OS !== "android") return;
    let alive = true;
    (async () => {
      const s = await load();
      const now = Date.now();
      s.opens = (s.opens || 0) + 1;          // this launch counts
      if (!s.firstOpenAt) s.firstOpenAt = now;
      try { await AsyncStorage.setItem(KEY, JSON.stringify(s)); } catch {}
      if (alive && shouldAskForReview(s, now)) setShow(true);
    })();
    return () => { alive = false; };
  }, []);

  if (!show || offline) return null;

  const onRate = () => { setShow(false); patch({ rated: true }); openStoreReview(); };
  const onLater = async () => {
    setShow(false);
    const s = await load();
    patch({ lastAskedAt: Date.now(), declines: (s.declines || 0) + 1 });
  };

  return (
    <View pointerEvents="box-none"
      style={{ position: "absolute", left: 0, right: 0, alignItems: "center",
               bottom: aboveTabBar({ rtl, fs, inset: insets.bottom }), paddingHorizontal: 16 }}>
      <View style={{ width: "100%", maxWidth: COLUMN - 32, backgroundColor: C.card,
                     borderWidth: 1, borderColor: C.line, borderRadius: R.card, padding: 16, gap: 13,
                     shadowColor: "#000", shadowOpacity: 0.16, shadowRadius: 16,
                     shadowOffset: { width: 0, height: 6 }, elevation: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
          <Ionicons name="star-outline" size={22} color={C.gold} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: fs(14.5), lineHeight: fs(20), color: C.ink }}>
              {t("review.prompt_title", "Enjoying the Taiyabah app?")}
            </Text>
            <Text style={{ fontFamily: F.sans, fontSize: fs(12.5), lineHeight: fs(18), color: C.muted }}>
              {t("review.prompt_body", "A quick review helps the masjid reach more people, insha’Allah.")}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Pressable onPress={onLater} accessibilityRole="button"
            accessibilityLabel={t("review.later", "Not now")}
            style={{ flex: 1, alignItems: "center", paddingVertical: 11, borderRadius: R.pill || 999,
                     borderWidth: 1, borderColor: C.line, backgroundColor: C.paper }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: fs(13), color: C.muted }}>
              {t("review.later", "Not now")}
            </Text>
          </Pressable>
          <Pressable onPress={onRate} accessibilityRole="button"
            accessibilityLabel={t("review.cta", "Rate it")}
            style={{ flex: 1, alignItems: "center", paddingVertical: 11, borderRadius: R.pill || 999,
                     backgroundColor: C.plumFill }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: fs(13), color: C.cream }}>
              {t("review.cta", "Rate it")}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
