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
import React, { useEffect } from "react";
import { View, Text } from "react-native";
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
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {RECITERS.map(r => {
          const on = r.id === reciter;
          return (
            <Press key={r.id} onPress={() => { tap(); audio.pickReciter(r.id); }}
                   accessibilityRole="button" accessibilityState={{ selected: on }}
                   style={{ borderRadius: R.pill, paddingHorizontal: 13, paddingVertical: 8,
                            backgroundColor: on ? C.brand700 : C.card,
                            borderWidth: 1, borderColor: on ? C.brand700 : C.line }}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: fs(12),
                             color: on ? C.cream : C.ink }}>{r.name}</Text>
            </Press>);
        })}
      </View>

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
    </Screen>
  );
}
