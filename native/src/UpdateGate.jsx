/**
 * Taiyabah Masjid — the "please update" screen.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * All of the deciding lives in app-gate.js, which fails open; this is only the
 * screen it shows when that decision comes back "must update". It is a Modal
 * with no way out but the store button — onRequestClose is a no-op, so the
 * Android back button cannot dismiss it — because a gate the person can swipe
 * past is not a gate. It shows only after a confident decision, so it never
 * stands between a person and an app that is working fine.
 *
 * It asks for nothing from the rest of the app but the language and the store
 * link, so if everything else is broken this screen still renders and still
 * points the way out.
 */
import React, { useEffect, useState } from "react";
import { View, Text, Modal, Linking, Platform } from "react-native";
import { SvgXml } from "react-native-svg";
import Constants from "expo-constants";
import { C, F, R } from "./theme";
import { useApp } from "./store";
import { Press, tap } from "./ui";
import { fetchGate } from "./app-gate";

/* An up-arrow in a ring, inline rather than an icon-font glyph: the app ships a
   subsetted Ionicons and a glyph it does not already use is not in it (the icon
   check fails on one), so a one-off mark is drawn here. Coloured at render. */
const upMark = c =>
  `<svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="20" fill="none" stroke="${c}" stroke-width="2.5"/><path d="M22 31V14M14.5 21.5 22 14l7.5 7.5" fill="none" stroke="${c}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export default function UpdateGate() {
  const { t } = useApp();
  const [url, setUrl] = useState(null);

  useEffect(() => {
    let alive = true;
    const installed = Constants.expoConfig?.version;
    fetchGate(Platform.OS, installed)
      .then(r => { if (alive && r && r.url) setUrl(r.url); })
      .catch(() => {});   /* fetchGate never rejects, but never let this throw */
    return () => { alive = false; };
  }, []);

  if (!url) return null;

  /* Styles are built here, not at module scope, so the theme's colours are
     read at render — the check that keeps the app dark-mode-safe forbids
     reading C.* while the module loads. */
  return (
    <Modal visible transparent={false} animationType="fade" onRequestClose={() => {}}>
      <View style={{
        flex: 1, backgroundColor: C.plumFill,
        alignItems: "center", justifyContent: "center", paddingHorizontal: 32,
      }}>
        <View style={{ marginBottom: 20 }}>
          <SvgXml xml={upMark(C.goldBright)} width={48} height={48} />
        </View>
        <Text style={{ fontFamily: F.display, fontSize: 26, color: C.cream, textAlign: "center", marginBottom: 12 }}>
          {t("gate.update_title", "Update required")}
        </Text>
        <Text style={{ fontFamily: F.sans, fontSize: 16, lineHeight: 24, color: C.cream, opacity: 0.88, textAlign: "center", marginBottom: 28 }}>
          {t("gate.update_body",
             "A newer version of the Taiyabah Masjid app is needed to keep everything working. Please update to carry on.")}
        </Text>
        <Press onPress={() => { tap(); Linking.openURL(url).catch(() => {}); }}
               style={{ backgroundColor: C.gold, paddingVertical: 14, paddingHorizontal: 30, borderRadius: R.pill }}>
          <Text style={{ fontFamily: F.sansBold, fontSize: 16, color: C.goldInk }}>
            {t("gate.update_button", "Update now")}
          </Text>
        </Press>
      </View>
    </Modal>
  );
}
