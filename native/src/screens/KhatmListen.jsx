/**
 * Taiyabah Masjid — Read & Listen: one juzʼ of the khatm, recited āyah by āyah.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The personal khatm tracker (src/khatm.js, the Ramadan screen's journey) lets
 * a reader mark each juzʼ read. This is the other half: open a juzʼ and HEAR it
 * recited, from a reciter of their choosing, with the muṣḥaf page a tap away to
 * follow along and the same "mark read" the journey uses.
 *
 * The sound itself is NOT owned here. It lives in src/khatm-audio.jsx, a
 * provider above the navigator, so the recitation keeps playing when the reader
 * taps through to the muṣḥaf — a screen that owned the player would silence it
 * on the way out. This screen only drives that provider through useKhatmAudio().
 */
import React, { useEffect, useState } from "react";
import { View, Text, Modal, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { C, F, R } from "../theme";
import { Screen, Hero, Heading, Card, P, Note, PageFoot, Press, tap } from "../ui";
import { useApp } from "../store";
import { useKhatmAudio } from "../khatm-audio";
import { juzAyahRange, RECITERS } from "../khatm";
import MUSHAF from "../data/mushaf.json";

const SPEEDS = [0.75, 1, 1.25, 1.5];

/* The muṣḥaf page a juzʼ opens on — read the same way the Ramadan journey does,
   from the generated page index, so the two always agree. */
function juzStartPage(juz) {
  const jp = MUSHAF.juzPage || {};
  return jp[juz] ? +jp[juz] : null;
}

/* A reciter's monogram tile — a gold square with the two-letter mark. Stands in
   for the artwork a photo would carry, which the masjid rule forbids. */
function Mono({ text, size = 46 }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: C.gold,
                   alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontFamily: F.sansBold, fontSize: size * 0.4, color: C.brand700, letterSpacing: 0.5 }}>
        {text}</Text>
    </View>);
}

export default function KhatmListen({ route, navigation }) {
  const { t, fs, rtl, toggleKhatmJuz, khatm } = useApp();
  const audio = useKhatmAudio();
  const { open } = audio;

  const juz = Math.min(30, Math.max(1, Number(route?.params?.juz) || 1));
  /* The year scopes "mark read". The journey passes it; a bare deep link may
     not, in which case fall back to the khatm already in progress. Null means
     we cannot scope a mark, so the button is held back rather than made to
     reset the record against the wrong year. */
  const year = Number(route?.params?.year) || (khatm && khatm.year) || null;

  /* Point the shared player at this juzʼ (without starting it) when the screen
     opens. `open` is stable, so this fires only when the juzʼ changes — not on
     every provider tick. Re-focusing a juzʼ already playing is a no-op, so
     coming back to the screen does not restart it. */
  useEffect(() => { open(juz); }, [juz, open]);

  const { idx, count, playing, error, reciter, speed } = audio;
  const rec = RECITERS.find(r => r.id === reciter) || RECITERS[0];
  const [sheetOpen, setSheetOpen] = useState(false);
  /* The "HD" spec badge — shown for the 128 kbps editions. `dark` picks the
     on-plum variant used inside the reciter sheet. */
  const hdBadge = dark => (
    <View style={{ borderWidth: 1, borderColor: "rgba(198,162,76,.55)", borderRadius: 5,
                   paddingHorizontal: 5, paddingVertical: 1 }}>
      <Text style={{ fontFamily: F.sansBold, fontSize: fs(9), letterSpacing: 1,
                     color: dark ? C.gold : C.goldInk }}>HD</Text>
    </View>);
  const startPage = juzStartPage(juz);
  const range = juzAyahRange(juz);
  const alreadyRead = year != null && Array.isArray(khatm && khatm.read)
    && khatm.year === year && khatm.read.includes(juz);

  return (
    <Screen>
      <Hero lines={[t("listen.listen", "Listen"),
                    t("ramadan.juz_n", "Juz {n}").replace("{n}", String(juz))]} />

      <Card>
        {/* Where we are in the juzʼ: a plain counter and a filling bar. Āyah
            numbering is juzʼ-relative on purpose — the reciter reads the juzʼ in
            order and the muṣḥaf page below pins the exact place. */}
        <Text style={{ fontFamily: F.sansSemi, fontSize: fs(14), color: C.ink,
                       textAlign: rtl ? "right" : "left" }}>
          {count > 0
            ? t("listen.ayah_k_of_n", "Āyah {k} of {n}")
                .replace("{k}", String(Math.min(idx + 1, count))).replace("{n}", String(count))
            : t("listen.loading", "Loading…")}
        </Text>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: C.line, marginTop: 8, overflow: "hidden" }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: C.gold,
                         width: `${Math.round(((idx + (playing ? 1 : 0)) / Math.max(1, count)) * 100)}%` }} />
        </View>

        {error ? (
          <Note center>{t("listen.unavailable", "This recitation isn't available right now — try another reciter, or check your connection.")}</Note>
        ) : null}

        {/* Previous · Play/Pause · Next */}
        <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center",
                       justifyContent: "center", gap: 20, marginTop: 16 }}>
          <Press onPress={() => { tap(); audio.prev(); }}
                 disabled={idx <= 0}
                 accessibilityRole="button" accessibilityLabel={t("listen.previous", "Previous āyah")}
                 style={{ opacity: idx <= 0 ? 0.35 : 1, padding: 8 }}>
            <Ionicons name="play-skip-back" size={26} color={C.ink} />
          </Press>
          <Press onPress={() => { tap(); audio.toggle(); }}
                 accessibilityRole="button"
                 accessibilityLabel={playing ? t("listen.pause", "Pause") : t("listen.play", "Play")}
                 style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.brand700,
                          alignItems: "center", justifyContent: "center" }}>
            <Ionicons name={playing ? "pause" : "play"} size={30} color={C.cream}
                      style={{ marginLeft: playing ? 0 : 3 }} />
          </Press>
          <Press onPress={() => { tap(); audio.next(); }}
                 disabled={count > 0 && idx >= count - 1}
                 accessibilityRole="button" accessibilityLabel={t("listen.next", "Next āyah")}
                 style={{ opacity: count > 0 && idx >= count - 1 ? 0.35 : 1, padding: 8 }}>
            <Ionicons name="play-skip-forward" size={26} color={C.ink} />
          </Press>
        </View>
      </Card>

      {/* Follow along in the muṣḥaf — the recitation keeps playing as you read,
          because the player lives above the navigator. */}
      {!!startPage && (
        <Press onPress={() => { tap(); if (navigation) navigation.navigate("Mushaf", { page: startPage }); }}
               style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center",
                        justifyContent: "space-between", backgroundColor: C.card,
                        borderRadius: R.card, borderWidth: 1, borderColor: C.line,
                        padding: 15, marginTop: 14 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: fs(14), color: C.ink,
                           textAlign: rtl ? "right" : "left" }}>
              {t("listen.read_along", "Read along")}
            </Text>
            <Text style={{ fontFamily: F.sans, fontSize: fs(11.5), color: C.muted, marginTop: 2,
                           textAlign: rtl ? "right" : "left" }}>
              {t("listen.open_at_page", "Open the muṣḥaf at page {p}").replace("{p}", String(startPage))}
            </Text>
          </View>
          <Ionicons name={rtl ? "chevron-back" : "chevron-forward"} size={18} color={C.muted} />
        </Press>)}

      {/* Mark the juzʼ read — the same toggle as the journey. */}
      {year != null && (
        <Press onPress={() => { tap(); toggleKhatmJuz(juz, year); }}
               accessibilityRole="checkbox" accessibilityState={{ checked: alreadyRead }}
               style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center",
                        justifyContent: "center", gap: 8, borderRadius: R.pill,
                        paddingVertical: 12, marginTop: 14,
                        backgroundColor: alreadyRead ? C.tintGold : "transparent",
                        borderWidth: 1, borderColor: alreadyRead ? C.gold : C.line }}>
          <Ionicons name={alreadyRead ? "checkmark-circle" : "ellipse-outline"}
                    size={18} color={alreadyRead ? C.goldInk : C.muted} />
          <Text style={{ fontFamily: F.sansSemi, fontSize: fs(13),
                         color: alreadyRead ? C.goldInk : C.ink }}>
            {alreadyRead ? t("listen.read_done", "Read") : t("listen.mark_read", "Mark this juzʼ read")}
          </Text>
        </Press>)}

      <Heading>{t("listen.reciter", "Reciter")}</Heading>
      {/* Collapsed selector — one row, opening the sheet below. Thirteen reciters
          laid out flat used the whole screen; this keeps the player in view. */}
      <Press onPress={() => { tap(); setSheetOpen(true); }}
             accessibilityRole="button"
             accessibilityLabel={t("listen.choose_reciter", "Choose a reciter")}
             accessibilityValue={{ text: rec.name }}
             style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 13,
                      backgroundColor: C.card, borderRadius: R.card, borderWidth: 1, borderColor: C.line,
                      paddingVertical: 11, paddingHorizontal: 14 }}>
        <Mono text={rec.mono} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontFamily: F.sansBold, fontSize: fs(15.5), color: C.ink,
                         textAlign: rtl ? "right" : "left" }}>{rec.name}</Text>
          <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 7, marginTop: 3 }}>
            <Text style={{ fontFamily: F.sans, fontSize: fs(11.5), color: C.muted }}>
              {t("listen.murattal", "Murattal")}</Text>
            {rec.bitrate >= 128 && hdBadge(false)}
          </View>
        </View>
        <Ionicons name="chevron-down" size={18} color={C.muted} />
      </Press>

      <Heading>{t("listen.speed", "Speed")}</Heading>
      <View style={{ flexDirection: rtl ? "row-reverse" : "row", gap: 8 }}>
        {SPEEDS.map(s => {
          const on = s === speed;
          return (
            <Press key={s} onPress={() => { tap(); audio.pickSpeed(s); }}
                   accessibilityRole="button" accessibilityState={{ selected: on }}
                   style={{ flex: 1, borderRadius: R.pill, paddingVertical: 9, alignItems: "center",
                            backgroundColor: on ? C.brand700 : C.card,
                            borderWidth: 1, borderColor: on ? C.brand700 : C.line }}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: fs(12.5),
                             color: on ? C.cream : C.ink }}>{`${s}×`}</Text>
            </Press>);
        })}
      </View>

      <P muted>
        {t("listen.ayahs_from_to", "Āyāt {a} to {b} of the muṣḥaf, recited one after another.")
          .replace("{a}", String(range.startGlobal)).replace("{b}", String(range.endGlobal))}
      </P>

      <PageFoot note={t("listen.on_device_note", "Recitation streams from the Islamic Network CDN. Your khatm is kept on this phone alone.")} />

      {/* Reciter sheet — the app's bottom-sheet pattern, dressed as a deep plum
          surface so the thirteen voices read at a glance. The outer press
          dismisses; the inner one swallows taps so the sheet itself does not. */}
      <Modal transparent visible={sheetOpen} animationType="fade"
             onRequestClose={() => setSheetOpen(false)}>
        <Press onPress={() => setSheetOpen(false)}
               style={{ flex: 1, backgroundColor: "rgba(21,6,15,.55)", justifyContent: "flex-end" }}>
          <Press onPress={() => {}}
                 style={{ backgroundColor: C.brand700, borderTopLeftRadius: 28, borderTopRightRadius: 28,
                          paddingTop: 10, paddingBottom: 18, maxHeight: "78%" }}>
            <View style={{ width: 42, height: 5, borderRadius: 3, backgroundColor: "rgba(255,255,255,.26)",
                           alignSelf: "center", marginBottom: 8 }} />
            <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "flex-end",
                           justifyContent: "space-between", paddingHorizontal: 22, paddingBottom: 12 }}>
              <View>
                <Text style={{ fontFamily: F.sansBold, fontSize: fs(9.5), letterSpacing: 2.2, color: C.gold }}>
                  {t("listen.reciter", "Reciter").toUpperCase()}</Text>
                <Text style={{ fontFamily: F.sansBold, fontSize: fs(22), color: C.cream, marginTop: 3,
                               textAlign: rtl ? "right" : "left" }}>
                  {t("listen.choose_reciter", "Choose a reciter")}</Text>
              </View>
              <Text style={{ fontFamily: F.sansSemi, fontSize: fs(12), color: "rgba(243,239,227,.5)" }}>
                {t("listen.reciter_count", "{n} qurrāʾ").replace("{n}", String(RECITERS.length))}</Text>
            </View>
            <ScrollView style={{ paddingHorizontal: 12 }} contentContainerStyle={{ paddingBottom: 6 }}>
              {RECITERS.map(r => {
                const on = r.id === reciter;
                return (
                  <Press key={r.id} onPress={() => { tap(); audio.pickReciter(r.id); setSheetOpen(false); }}
                         accessibilityRole="button" accessibilityState={{ selected: on }}
                         accessibilityLabel={r.name}
                         style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 13,
                                  borderRadius: 15, padding: 10,
                                  backgroundColor: on ? "rgba(198,162,76,.16)" : "transparent" }}>
                    <Mono text={r.mono} size={44} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={{ fontFamily: F.sansBold, fontSize: fs(15), color: C.cream,
                                     textAlign: rtl ? "right" : "left" }}>{r.name}</Text>
                      <Text style={{ fontFamily: F.sans, fontSize: fs(11), color: "rgba(243,239,227,.52)",
                                     marginTop: 1, textAlign: rtl ? "right" : "left" }}>
                        {t("listen.murattal", "Murattal")}</Text>
                    </View>
                    {on ? (
                      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.gold,
                                     alignItems: "center", justifyContent: "center" }}>
                        <Ionicons name="checkmark" size={15} color={C.brand700} />
                      </View>
                    ) : (r.bitrate >= 128 ? hdBadge(true) : null)}
                  </Press>);
              })}
            </ScrollView>
          </Press>
        </Press>
      </Modal>
    </Screen>
  );
}
