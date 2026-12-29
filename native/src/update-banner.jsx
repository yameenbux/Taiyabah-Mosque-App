/**
 * Taiyabah Masjid — a quiet nudge when a newer app is in the store.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The app ships most changes silently over the air, so this is NOT for those —
 * it is for the day a new NATIVE build lands in the App Store or on Google
 * Play (new permissions, an SDK bump, anything the over-the-air channel cannot
 * carry) and the people still on the old binary need telling. It compares the
 * installed native version against the store's latest and, only when behind,
 * shows one dismissible bar that opens the store.
 *
 * WHERE "LATEST" COMES FROM differs by platform, because the stores differ.
 * Apple publishes a lookup API, so iOS reads the live App Store version with
 * no maintenance — the moment a build goes live, this knows. Google has no
 * such API, so Android reads ANDROID_LATEST below, a constant bumped by hand
 * on each Play release. Keep it at the version actually LIVE on Play: setting
 * it ahead of the store would send Android users to an update that is not
 * there yet.
 *
 * It is timid on purpose (see update-check.js): a failed lookup, a web build,
 * or any value it cannot read as a version shows nothing. It never gates the
 * app, never takes a touch outside its own buttons, and once dismissed it
 * stays gone for a day rather than returning on the next glance.
 */
import React from "react";
import { View, Text, Pressable, Platform, Linking, AppState } from "react-native";
import * as Application from "expo-application";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C, F, R } from "./theme";
import { COLUMN } from "./layout";
import { useApp } from "./store";
import { updateNeeded } from "./update-check";

/* The version LIVE on Google Play. Bump on each Android release; leave null to
   turn the Android nudge off (e.g. while Play is still behind iOS). */
const ANDROID_LATEST = "2.5.0";

const BUNDLE_ID = "com.taiyabahmasjid.app";
const IOS_APP_ID = "6822250468";
const STORE_URL = Platform.select({
  ios: `https://apps.apple.com/app/id${IOS_APP_ID}`,
  android: `market://details?id=${BUNDLE_ID}`,
  default: null,
});
const DISMISS_KEY = "updateDismissed";
const DAY = 24 * 60 * 60 * 1000;

/* The store's latest version string, or null if it cannot be known here. */
async function latestStoreVersion() {
  if (Platform.OS === "android") return ANDROID_LATEST;
  if (Platform.OS !== "ios") return null;
  try {
    const r = await fetch(`https://itunes.apple.com/lookup?bundleId=${BUNDLE_ID}&country=gb`);
    const j = await r.json();
    return (j && j.results && j.results[0] && j.results[0].version) || null;
  } catch {
    return null;
  }
}

export default function UpdateBanner() {
  const { t, fs } = useApp();
  const insets = useSafeAreaInsets();
  const [latest, setLatest] = React.useState(null);
  const [dismissed, setDismissed] = React.useState(true); // hidden until a check clears it

  /* The real installed binary's version — NOT expoConfig.version, which an
     over-the-air update can move independently of the store build. null on web
     and anywhere the native module cannot answer, which the check treats as
     "say nothing". expo-application ships inside the app already (it is a
     native dependency of expo-notifications), so reading it needs no new
     build. */
  const installed = Application.nativeApplicationVersion;

  const check = React.useCallback(async () => {
    const v = await latestStoreVersion();
    if (!updateNeeded(installed, v)) { setLatest(null); return; }
    setLatest(v);
    /* Honour a dismissal for the SAME version within the last day. A newer
       version than the one dismissed clears the slate. */
    try {
      const raw = await AsyncStorage.getItem(DISMISS_KEY);
      const d = raw ? JSON.parse(raw) : null;
      const silenced = d && d.v === v && Date.now() - d.at < DAY;
      setDismissed(!!silenced);
    } catch { setDismissed(false); }
  }, [installed]);

  React.useEffect(() => {
    check();
    const sub = AppState.addEventListener("change", s => { if (s === "active") check(); });
    return () => { try { sub.remove(); } catch {} };
  }, [check]);

  if (!latest || dismissed) return null;

  const onUpdate = () => { if (STORE_URL) Linking.openURL(STORE_URL).catch(() => {}); };
  const onLater = () => {
    setDismissed(true);
    AsyncStorage.setItem(DISMISS_KEY, JSON.stringify({ v: latest, at: Date.now() })).catch(() => {});
  };

  return (
    <View pointerEvents="box-none"
      style={{ position: "absolute", top: insets.top + 8, left: 0, right: 0,
               alignItems: "center", paddingHorizontal: 16 }}>
      <View style={{ width: "100%", maxWidth: COLUMN - 32, flexDirection: "row", alignItems: "center",
                     gap: 11, backgroundColor: C.brand700, borderWidth: 1, borderColor: C.gold,
                     borderRadius: R.card, paddingLeft: 13, paddingRight: 9, paddingVertical: 10 }}>
        <Ionicons name="refresh-outline" size={20} color={C.gold} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: fs(13), lineHeight: fs(18), color: C.cream }}>
            {t("update.title", "Update available")}
          </Text>
          <Text style={{ fontFamily: F.sans, fontSize: fs(11.5), lineHeight: fs(16), color: C.cream, opacity: 0.72 }}>
            {t("update.body", "A newer version of the app is ready.")}
          </Text>
        </View>
        <Pressable onPress={onUpdate} accessibilityRole="button"
          accessibilityLabel={t("update.cta", "Update")}
          style={{ backgroundColor: C.gold, borderRadius: R.pill || 999, paddingHorizontal: 14, paddingVertical: 7 }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: fs(12.5), color: C.brand900 }}>
            {t("update.cta", "Update")}
          </Text>
        </Pressable>
        <Pressable onPress={onLater} accessibilityRole="button"
          accessibilityLabel={t("update.later", "Later")}
          hitSlop={8} style={{ padding: 4 }}>
          <Ionicons name="close" size={18} color={C.cream} />
        </Pressable>
      </View>
    </View>
  );
}
