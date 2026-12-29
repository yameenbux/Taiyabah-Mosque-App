/* Ramadan — the guard, and the countdown to the month.
 *
 * TWO SCREENS IN ONE FILE, and which you get is not decided here.
 * src/ramadan.js decides it, so the rule can be tested rather than read: a
 * week before the first night, and one day past the last.
 *
 * SHUT — a poster. The words, the count, the mark, and nothing else.
 *
 * OPEN — the month: which night it is, when sehri ends and iftar is, tonight\u2019s
 * juz and the isha jam\u0101\u02bfah it follows, who leads the twenty, the two
 * bayaans, the last ten nights, i\u02bftik\u0101f, fitrana and Eid.
 *
 * EVERY FIGURE IS READ, NOT TYPED. The night, the times and the juz come from
 * the timetable and the mu\u1e63\u1e25af at the moment of asking. Only what the masjid
 * decides \u2014 the rota, the booking, the amounts \u2014 comes from ramadan.json, and
 * anything the committee has not given is null there and prints as "To be
 * confirmed" rather than vanishing.
 *
 * WHY THERE IS NOTHING ELSE ON IT. The first draft carried a reminders
 * toggle, a list of what was coming, two preparation tiles and a duʿā. All of
 * it was defensible and all of it was wrong: a screen that exists to say one
 * thing should say one thing. Everything that was explaining itself has gone.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, Image, Switch, Share, Pressable, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path, Circle, Defs, RadialGradient, Stop, Rect } from "react-native-svg";
import Animated, { useSharedValue, useAnimatedStyle, withTiming, withRepeat, withDelay, interpolate, runOnJS, Easing, cancelAnimation } from "react-native-reanimated";
import { useReduceMotion, EASE } from "../motion";
import { C, F, R, dual } from "../theme";
import { Screen, Hero, Heading, Card, Lead, RowGroup, P, Note, PageFoot, Press, StarField, tap, open } from "../ui";
import { Field, ErrorBox, Submit, isPhone } from "../form";
import { rpc, itikafIsOpen } from "../supabase";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useApp } from "../store";
import { allDays } from "../timetable";
import { shortDate } from "../dates";
import { nowLondon, pretty } from "../prayer";
import { ramadanAccess, firstNightBegins, countdown, sehriEnds } from "../ramadan";
import { readSetFor, khatmState, nextUnread } from "../khatm";
import MUSHAF from "../data/mushaf.json";
import RAMADAN from "../data/ramadan.json";

const pad2 = n => String(n).padStart(2, "0");

/* ---- the month, once the gate has opened ------------------------------- */

/* Sehri is the masjid's own cushion before Fajr — ramadan.js owns the number,
   because the reminder cards, the nightly notification and the website all
   have to agree with it. Iftar is Maghrib to the minute. */
function ramTimes(iso, days) {
  const rec = days && days[iso];
  if (!rec || !rec.begins) return {};
  return {
    sehri: sehriEnds(rec.begins.fajr),
    fajr:  rec.begins.fajr || null,
    iftar: rec.begins.maghrib || null,
    isha:  (rec.jamaat && rec.jamaat.isha) || null,
  };
}

/* Juz 7 is pages 169 to 196 — where juz 8 starts, less one. The thirtieth
   runs to the end of the muṣḥaf, which is what the fallback is for. */
function juzPages(juz) {
  const jp = MUSHAF.juzPage || {};
  if (!jp[juz]) return null;
  return { from: +jp[juz], to: jp[juz + 1] ? +jp[juz + 1] - 1 : MUSHAF.pages };
}

/* .rm-row: the label left in soft ink, the figure right at 600, a hairline
   between. `sub` is the quiet line under the figure — the leader's role, the
   bayaan's subject, the Eid venue — fields the committee fills in, which a
   row with nowhere to put them would have thrown away. */
function RmRow({ k, v, sub, first }) {
  const { fs, rtl } = useApp();
  return (
    <View style={{ flexDirection: rtl ? "row-reverse" : "row", justifyContent: "space-between",
                   alignItems: "baseline", gap: 14, paddingVertical: 12, paddingHorizontal: 16,
                   borderTopWidth: first ? 0 : 1, borderTopColor: C.line }}>
      <Text style={{ flexShrink: 1, fontFamily: F.sans, fontSize: fs(14), lineHeight: fs(21),
                     color: C.muted, textAlign: rtl ? "right" : "left" }}>{k}</Text>
      <View style={{ flexShrink: 1, maxWidth: "58%" }}>
        <Text style={{ fontFamily: F.sansSemi, fontSize: fs(14.5), lineHeight: fs(21),
                       color: C.ink, textAlign: rtl ? "left" : "right" }}>{v}</Text>
        {!!sub && (
          <Text style={{ fontFamily: F.sans, fontSize: fs(11.5), lineHeight: fs(17),
                         color: C.hint, marginTop: 2,
                         textAlign: rtl ? "left" : "right" }}>{sub}</Text>)}
      </View>
    </View>
  );
}

/* A duʿā as the website sets one: the Arabic, the transliteration in gold,
   the English, then where it is from. */
function Dua({ ar, tr, en, src }) {
  const { fs, rtl } = useApp();
  return (
    <Card>
      <Text accessibilityLanguage="ar" style={{ fontFamily: F.arabic, fontSize: fs(21), lineHeight: fs(40), color: C.ink,
                     textAlign: "right", writingDirection: "rtl" }}>{ar}</Text>
      <Text style={{ fontFamily: F.sansMedium, fontSize: fs(13), lineHeight: fs(21),
                     color: C.goldInk, textAlign: rtl ? "right" : "left" }}>{tr}</Text>
      <P>{en}</P>
      <Note>{src}</Note>
    </Card>
  );
}

/* The crescent in the hero's ring, the same path the website draws. */
const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">'
           + '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z"/></svg>';
const MOON_PATH = "M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z";

/* The crescent on the countdown poster, breathing — a slow scale, 1 → 1.06
   over a long beat, so the screen has a pulse of its own while nothing else
   moves. Still under Reduce Motion. */
function BreathingCrescent({ size = 62 }) {
  const reduce = useReduceMotion();
  const s = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    s.value = withRepeat(withTiming(1.06, { duration: 2300, easing: Easing.inOut(Easing.ease) }), -1, true);
    return () => cancelAnimation(s);
  }, [reduce]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Animated.View style={[{ alignItems: "center", justifyContent: "center" }, st]}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d={MOON_PATH} fill={C.goldBright} stroke={C.gold} strokeWidth={0.6} />
      </Svg>
    </Animated.View>
  );
}

/* A count cell's number, which rolls when it changes: the new value slides up
   from below and fades in, clipped so it reads as a flip. The minutes cell
   rolls once a minute, hours once an hour — the screen is re-rendered every
   second but a cell only moves when its own digits change. Static under
   Reduce Motion. */
function RollNumber({ value, style, height }) {
  const reduce = useReduceMotion();
  const y = useSharedValue(0);
  const op = useSharedValue(1);
  const prev = useRef(value);
  useEffect(() => {
    if (prev.current === value) return;
    prev.current = value;
    if (reduce) return;
    y.value = height * 0.5; op.value = 0;
    y.value = withTiming(0, { duration: 440, easing: EASE });
    op.value = withTiming(1, { duration: 440, easing: EASE });
  }, [value]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }], opacity: op.value }));
  return (
    <View style={{ height, overflow: "hidden", justifyContent: "center" }}>
      <Animated.View style={st}><Text style={style}>{value}</Text></Animated.View>
    </View>
  );
}

/* ---- the layer on top of the month ------------------------------------ *
 *
 * The month answers "what is happening". This answers "and what do I do about
 * it": read tonight's juz, hear taraweeh if you cannot get to the masjid, be
 * told when sehri ends, and reach the timetable, the zakāt calculator or the
 * car park without going back to the menu. The website's own, component for
 * component.
 */

/* How many nights are shown ahead of tonight before "All 30 nights". */
const AHEAD = 4;

/* The khatm's face: a gold ring that fills as it is read, the count standing
   inside it, and a crescent riding the leading tip of the arc — the moon travels
   the ring as the reader completes the thirty juz. The ring IS the progress, so
   it is drawn, not animated. No face anywhere, per the masjid rule. */
function KhatmRing({ done, total, size = 86 }) {
  const { fs } = useApp();
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = total ? Math.min(1, done / total) : 0;
  const a = (-90 + frac * 360) * Math.PI / 180;   // leading tip of the arc
  const bead = 22;
  const bx = size / 2 + r * Math.cos(a) - bead / 2;
  const by = size / 2 + r * Math.sin(a) - bead / 2;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.line} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.gold} strokeWidth={stroke} fill="none"
                strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)}
                transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <View style={{ alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontFamily: F.sansBold, fontSize: fs(26), color: C.brand700, letterSpacing: -0.5 }}>
          {done}</Text>
        <Text style={{ fontFamily: F.sansBold, fontSize: fs(8.5), letterSpacing: 1, color: C.muted,
                       textTransform: "uppercase", marginTop: 1 }}>{`of ${total}`}</Text>
      </View>
      <View style={{ position: "absolute", left: bx, top: by, width: bead, height: bead, borderRadius: bead / 2,
                     backgroundColor: C.card, alignItems: "center", justifyContent: "center",
                     shadowColor: "#3C0B2A", shadowOpacity: 0.28, shadowRadius: 4,
                     shadowOffset: { width: 0, height: 1 }, elevation: 2 }}>
        <Svg width={13} height={13} viewBox="0 0 24 24">
          <Path d={MOON_PATH} fill={C.gold} stroke={C.gold} strokeWidth={0.6} />
        </Svg>
      </View>
    </View>
  );
}

/* The personal khatm: how many of the 30 juz the reader has marked read, and
   whether that keeps pace with the night the month is on. The count is the
   reader's own — it moves only when they tick a night, never with the date. */
function Progress({ st, read, onRead, onListen }) {
  const { t, fs, rtl } = useApp();
  const ks = khatmState(read, st.night);
  /* "Read it"/"Listen" act on the reader's own next juz, not the masjid's night
     count — this is their khatm, taken at their pace. */
  const next = nextUnread(read);
  const pages = next ? juzPages(next) : null;
  /* The status pill: green when on pace, gold when behind or complete. The green
     ink is kept within the theme's contrast-checked range for light and dark via
     dual() — the palette carries tintGreen but no green ink of its own. */
  const okInk = dual("#2F6A49", "#86C79A");
  const pill = ks.complete
    ? { label: t("ramadan.khatm_pill_complete", "Complete"), bg: C.tintGold, ink: C.goldInk }
    : ks.behind > 0
      ? { label: t("ramadan.khatm_pill_behind", "{n} behind").replace("{n}", String(ks.behind)), bg: C.tintGold, ink: C.goldInk }
      : { label: t("ramadan.khatm_pill_on_track", "On track"), bg: C.tintGreen, ink: okInk };
  const big = ks.complete
    ? t("ramadan.khatm_done_title", "Qurʼan complete")
    : t("ramadan.khatm_finishing", "Finishing on the 27th");
  const sub = ks.complete
    ? t("ramadan.khatm_taqabbal", "taqabbal Allāhu minnā")
    : ks.done === 0
      ? t("ramadan.khatm_all_ahead", "30 juzʼ ahead of you")
      : t("ramadan.khatm_to_go", "{n} juzʼ to go").replace("{n}", String(ks.remaining));
  return (
    <Card>
      <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center",
                     justifyContent: "space-between" }}>
        <Text style={{ fontFamily: F.sansBold, fontSize: fs(9.5), letterSpacing: 1.8,
                       textTransform: "uppercase", color: C.goldInk }}>
          {t("ramadan.your_khatm", "Your khatm")}
        </Text>
        <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 6,
                       backgroundColor: pill.bg, borderRadius: R.pill,
                       paddingHorizontal: 10, paddingVertical: 4 }}>
          <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: pill.ink }} />
          <Text style={{ fontFamily: F.sansBold, fontSize: fs(11.5), color: pill.ink }}>{pill.label}</Text>
        </View>
      </View>
      <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 16,
                     marginTop: 13 }}>
        <KhatmRing done={ks.done} total={30} size={86} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.sansBold, fontSize: fs(16.5), color: C.ink,
                         textAlign: rtl ? "right" : "left" }}>{big}</Text>
          <Text style={{ fontFamily: F.sans, fontSize: fs(12), color: C.muted, marginTop: 4,
                         textAlign: rtl ? "right" : "left" }}>{sub}</Text>
        </View>
      </View>
      {!ks.complete && (
        <View style={{ flexDirection: rtl ? "row-reverse" : "row", gap: 9, marginTop: 15 }}>
          <Press onPress={() => { tap(); onRead(pages && pages.from); }}
                 accessibilityRole="button"
                 style={{ flex: 1, borderWidth: 1, borderColor: C.line, borderRadius: 13,
                          paddingVertical: 11, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontFamily: F.sansBold, fontSize: fs(13.5), color: C.goldInk }}>
              {t("ramadan.read_it", "Read it")}
            </Text>
          </Press>
          <Press onPress={() => { tap(); onListen && next && onListen(next); }}
                 accessibilityRole="button"
                 accessibilityLabel={t("ramadan.listen_to_juz", "Listen to juz {n}").replace("{n}", String(next || ""))}
                 style={{ flex: 1.35, flexDirection: rtl ? "row-reverse" : "row", alignItems: "center",
                          justifyContent: "center", gap: 7, backgroundColor: C.brand700,
                          borderRadius: 13, paddingVertical: 11 }}>
            <Ionicons name="headset" size={16} color={C.cream} />
            <Text style={{ fontFamily: F.sansBold, fontSize: fs(13.5), color: C.cream }}>
              {t("ramadan.listen", "Listen")}
            </Text>
          </Press>
        </View>)}
    </Card>
  );
}

/* Who is leading it, and — while it is actually being prayed — the stream. */
function Leading({ onAir, onRota, onListen }) {
  const { t, fs, rtl } = useApp();
  const tbc = t("ramadan.to_be_confirmed", "To be confirmed");
  /* BUILT from the rota rather than written out, so the summary cannot come
     to disagree with the list it summarises — which is exactly what a
     hand-written summary does the year the arrangement changes. */
  const ls = RAMADAN.taraweeh.leaders || [];
  const named = ls.filter(l => l.name);
  const rest = ls.length - named.length;
  const who = !named.length ? tbc
    : rest ? t("ramadan.x_and_n_students", "{who} and {n} students")
               .replace("{who}", named.map(l => l.name).join(", ")).replace("{n}", String(rest))
           : named.map(l => l.name).join(", ");
  const row = { flexDirection: rtl ? "row-reverse" : "row", alignItems: "center",
                gap: 12, paddingVertical: 13, paddingHorizontal: 16 };
  return (
    <RowGroup>
      <View style={row}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: fs(14), color: C.ink,
                         textAlign: rtl ? "right" : "left" }}>
            {t("ramadan.leading", "Leading")}
          </Text>
          <Text style={{ fontFamily: F.sans, fontSize: fs(12), color: C.muted, marginTop: 2,
                         textAlign: rtl ? "right" : "left" }}>{who}</Text>
        </View>
        <Press onPress={() => { tap(); onRota(); }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: fs(12.5), color: C.goldInk }}>
            {t("ramadan.who_leads", "Who leads")} ›
          </Text>
        </Press>
      </View>
      {onAir ? (
        <View style={[row, { backgroundColor: C.tintPlum }]}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.onAir }} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: fs(14), color: C.ink,
                           textAlign: rtl ? "right" : "left" }}>
              {t("ramadan.taraweeh_is_on_air", "Taraweeh is on air")}
            </Text>
            <Text style={{ fontFamily: F.sans, fontSize: fs(12), color: C.muted, marginTop: 2,
                           textAlign: rtl ? "right" : "left" }}>
              {t("ramadan.listen_from_home", "Listen from home")}
            </Text>
          </View>
          <Press onPress={() => { tap(); onListen(); }}
                 style={{ backgroundColor: C.brand700, borderRadius: R.pill,
                          paddingHorizontal: 15, paddingVertical: 8 }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: fs(12.5), color: C.cream }}>
              {t("home.listen", "Listen")}
            </Text>
          </Press>
        </View>) : null}
    </RowGroup>
  );
}

/* The nudge people actually want, and the one place in the app they will say
   yes to it. The same setting as the switch on Notifications — KeepReminders
   watches the prefs and re-arms the week the moment either one moves. */
function Remind() {
  const { t, fs, rtl, alerts, setAlerts } = useApp();
  const title = t("ramadan.sehri_iftar_reminders", "Sehri & iftar reminders");
  const sub = t("ramadan.a_nudge_before_sehri_ends",
                "A nudge 20 minutes before sehri ends, and one at iftar.");
  return (
    <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 13,
                   backgroundColor: C.tintPlum, borderRadius: R.card,
                   paddingHorizontal: 16, paddingVertical: 15, marginTop: 12 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.sansSemi, fontSize: fs(14), color: C.ink,
                       textAlign: rtl ? "right" : "left" }}>{title}</Text>
        <Text style={{ fontFamily: F.sans, fontSize: fs(12), lineHeight: fs(18), color: C.muted,
                       marginTop: 3, textAlign: rtl ? "right" : "left" }}>{sub}</Text>
      </View>
      <Switch value={!!alerts.ramadan} onValueChange={v => { tap(); setAlerts({ ramadan: v }); }}
              accessibilityLabel={`${title}. ${sub}`}
              trackColor={{ false: "#D9D2C0", true: C.brand600 }}
              thumbColor="#FFFFFF" activeThumbColor="#FFFFFF" ios_backgroundColor={C.line} />
    </View>
  );
}

/* The three things people reach for. */
function Tiles({ onTimes, onShare, onZakat }) {
  const { t, fs } = useApp();
  const [said, setSaid] = useState(false);
  const tile = { flex: 1, backgroundColor: C.card, borderWidth: 1, borderColor: C.line,
                 borderRadius: R.tile, paddingTop: 13, paddingBottom: 12, paddingHorizontal: 10,
                 alignItems: "center", gap: 7 };
  const lab = { fontFamily: F.sansSemi, fontSize: fs(11.5), lineHeight: fs(15),
                color: C.ink, textAlign: "center" };
  return (
    <View style={{ flexDirection: "row", gap: 9, marginTop: 12 }}>
      <Press onPress={() => { tap(); onTimes(); }} style={tile}>
        <Ionicons name="calendar-outline" size={19} color={C.brand700} />
        <Text style={lab}>{t("ramadan.timetable", "Timetable")}</Text>
      </Press>
      <Press onPress={async () => { tap(); if (await onShare()) { setSaid(true); setTimeout(() => setSaid(false), 1600); } }}
             style={tile}>
        <Ionicons name="share-outline" size={19} color={C.brand700} />
        <Text style={lab}>{said ? t("ramadan.copied", "Copied") : t("ramadan.share", "Share")}</Text>
      </Press>
      <Press onPress={() => { tap(); onZakat(); }} style={tile}>
        <Ionicons name="star-outline" size={19} color={C.brand700} />
        <Text style={lab}>{t("ramadan.zakat", "Zakat")}</Text>
      </Press>
    </View>
  );
}

/* One juz on the reader's path: tick it read, or open it in the muṣḥaf. The
   next unread juz is marked `now` so the eye lands on where to carry on. */
function JuzRow({ juz, now, read, onToggle, onRead, onListen }) {
  const { t, fs, rtl } = useApp();
  const pages = juzPages(juz);
  const done = read.includes(juz);
  return (
    <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 11,
                   paddingVertical: 11, paddingHorizontal: 14,
                   backgroundColor: now ? C.tintPlum : "transparent" }}>
      {/* The node on the journey: tap to mark this juz read, tap again to undo. */}
      <Press onPress={() => { tap(); onToggle(juz); }} hitSlop={8}
             accessibilityRole="checkbox" accessibilityState={{ checked: done }}
             accessibilityLabel={(done
               ? t("ramadan.juz_n_read", "Juz {n}, read")
               : t("ramadan.juz_n_mark_read", "Juz {n}, mark read")).replace("{n}", String(juz))}
             style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center",
                      justifyContent: "center", backgroundColor: done ? C.gold : "transparent",
                      borderWidth: done ? 0 : 1.5, borderColor: now ? C.gold : C.line }}>
        {done ? <Ionicons name="checkmark" size={16} color={C.brand900} /> : null}
      </Press>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.sansSemi, fontSize: fs(13.5),
                       color: done ? C.muted : C.ink,
                       textDecorationLine: done ? "line-through" : "none",
                       textAlign: rtl ? "right" : "left" }}>
          {t("ramadan.juz_n", "Juz {n}").replace("{n}", String(juz))
            + (now ? "  ·  " + t("ramadan.continue_here", "continue here") : "")}
        </Text>
        {!!pages && (
          <Text style={{ fontFamily: F.sans, fontSize: fs(11.5), color: C.muted, marginTop: 2,
                         textAlign: rtl ? "right" : "left" }}>
            {t("ramadan.pages_a_b", "pages {a}–{b}")
              .replace("{a}", String(pages.from)).replace("{b}", String(pages.to))}
          </Text>)}
      </View>
      <Press onPress={() => { tap(); onListen && onListen(juz); }} hitSlop={6}
             accessibilityRole="button"
             accessibilityLabel={t("ramadan.listen_to_juz", "Listen to juz {n}").replace("{n}", String(juz))}
             style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center",
                      justifyContent: "center", borderWidth: 1, borderColor: C.line }}>
        <Ionicons name="headset-outline" size={15} color={C.goldInk} />
      </Press>
      <Press onPress={() => { tap(); onRead(pages && pages.from); }}
             style={{ borderRadius: R.pill, paddingHorizontal: now ? 13 : 12,
                      paddingVertical: now ? 7 : 6,
                      backgroundColor: now ? C.brand700 : "transparent",
                      borderWidth: now ? 0 : 1, borderColor: C.line }}>
        <Text style={{ fontFamily: F.sansSemi, fontSize: fs(11.5),
                       color: now ? C.cream : C.goldInk }}>{t("ramadan.read", "Read")}</Text>
      </Press>
    </View>
  );
}

/* The khatm as a path through the 30 juz — the masjid completes the Qur'an on
   the 27th night, so the goal is the thirty, not one tied to each night. Juz
   already read fold into a single line; the next unread one is marked to carry
   on; the rest reveal with "All 30 juz". */
function Journey({ read, onToggle, onRead, onListen }) {
  const { t, fs, rtl } = useApp();
  const [all, setAll] = useState(false);
  const [back, setBack] = useState(false);
  const juz = Array.from({ length: 30 }, (_, i) => i + 1);
  const next = nextUnread(read);
  const doneJuz = juz.filter(j => read.includes(j));
  const rest = juz.filter(j => !read.includes(j));
  const shown = all ? rest : rest.slice(0, AHEAD + 1);

  return (
    <View>
      <Heading tag={t("ramadan.your_khatm", "Your khatm")}>
        {t("ramadan.juz_by_juz", "Juz by juz")}
      </Heading>
      <RowGroup>
        {doneJuz.length && !back ? (
          <Press onPress={() => { tap(); setBack(true); }}
                 style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center",
                          gap: 11, paddingVertical: 12, paddingHorizontal: 14,
                          backgroundColor: C.paper }}>
            <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.gold,
                           alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="checkmark" size={16} color={C.brand900} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: fs(13), color: C.muted,
                             textAlign: rtl ? "right" : "left" }}>
                {t("ramadan.n_juz_read", "{n} juz read").replace("{n}", String(doneJuz.length))}
              </Text>
              <Text style={{ fontFamily: F.sans, fontSize: fs(11.5), color: C.muted, marginTop: 2,
                             textAlign: rtl ? "right" : "left" }}>
                {t("ramadan.tap_to_look_back", "tap to look back")}
              </Text>
            </View>
            <Ionicons name="chevron-down" size={16} color={C.muted} />
          </Press>
        ) : doneJuz.map(j => (
          <JuzRow key={j} juz={j} read={read} onToggle={onToggle} onRead={onRead} onListen={onListen} />))}

        {shown.map(j => (
          <JuzRow key={j} juz={j} now={j === next} read={read} onToggle={onToggle} onRead={onRead} onListen={onListen} />))}

        {rest.length > AHEAD + 1 ? (
          <Press onPress={() => { tap(); setAll(v => !v); }}
                 style={{ paddingVertical: 12, paddingHorizontal: 14, alignItems: "center" }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: fs(12.5), color: C.goldInk }}>
              {(all ? t("ramadan.fewer_juz", "Fewer juz") : t("ramadan.all_30_juz", "All 30 juz"))} ›
            </Text>
          </Press>) : null}
      </RowGroup>
    </View>
  );
}

/* Taraweeh is prayed after Isha. "On air" is offered from the Isha jamāʿah
   until the clock turns over, which is the window the stream actually carries
   it in — a row saying the masjid is broadcasting when it is not sends people
   to a player that would play silence. */
function onAirNow(tm, now) {
  if (!tm || !tm.isha) return false;
  const [h, m] = String(tm.isha).split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return false;
  return now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
}

/* ---- iʿtikāf: the one thing on this screen that has to be booked ------- *
 *
 * DARK UNTIL THE DATABASE HAS IT. itikaf_is_open() says whether the committee
 * is taking bookings and request_itikaf_place() takes one; neither exists in
 * the masjid's database as this is written, and itikafIsOpen() answers false
 * to a function that is not there. So nobody is offered a form that would
 * post into nowhere, and the day somebody creates the two and switches the
 * first on, the button appears on both platforms with nothing to ship.
 */
function Booking({ st, open }) {
  const { t, fs, rtl } = useApp();
  const [form, setForm] = useState(false);
  const [v, setV] = useState({ name: "", phone: "" });
  const [state, setState] = useState({});
  const [touched, setTouched] = useState(false);

  const it = RAMADAN.itikaf;
  const left = it.places == null ? null : Math.max(0, it.places - (it.taken || 0));
  /* No night, no places set, or the committee is not taking them: the card
     above still says what iʿtikāf is and when it begins. */
  if (!st || open !== true || left === null) return null;

  const okName = v.name.trim().length > 1;
  const okPhone = isPhone(v.phone);
  /* Two things, and there is no third: the booking is the whole of the last
     ten nights, so there is no night to choose. */
  const valid = okName && okPhone;
  const full = left === 0;

  async function send() {
    setTouched(true);
    if (!valid) {
      setState({ error: t("ramadan.fill_in_the_booking",
        "Please give a name and a phone number the office can reach you on.") });
      return;
    }
    setState({ sending: true });
    const r = await rpc("request_itikaf_place", {
      name: v.name.trim(), phone: v.phone.trim(),
    });
    /* Where the function speaks to the person directly — "there are no places
       left" — say what it said rather than an apology over the top of it. */
    if (r.ok) setState({ sent: true, reference: r.data.reference });
    else setState({ error: r.message || t("ramadan.booking_couldnt_send",
      "That didn't send. Please try again, or ring the office on 01204 535 997.") });
  }

  if (state.sent)
    return (
      <Card style={{ gap: 4 }}>
        <Text style={{ fontFamily: F.sansSemi, fontSize: fs(14), color: C.ink,
                       textAlign: rtl ? "right" : "left" }}>
          {t("ramadan.your_place_is_asked_for", "Your place is asked for")}
        </Text>
        <Note>{t("ramadan.the_office_will_ring_you", "The office will ring you to confirm it.")}</Note>
        {!!state.reference && (
          <Text style={{ fontFamily: F.sansSemi, fontSize: fs(12.5), letterSpacing: 0.5,
                         color: C.muted }}>{state.reference}</Text>)}
      </Card>);

  if (full && !form)
    return (
      <Card style={{ gap: 4 }}>
        <Text style={{ fontFamily: F.sansSemi, fontSize: fs(14), color: C.ink,
                       textAlign: rtl ? "right" : "left" }}>
          {t("ramadan.fully_booked", "Fully booked")}
        </Text>
        <Note>{t("ramadan.every_place_is_taken",
                 "Every place is taken. We will call you if one comes free.")}</Note>
        <Submit label={t("ramadan.join_the_waiting_list", "Join the waiting list")}
                onPress={() => { tap(); setForm(true); }} />
      </Card>);

  if (!form)
    return (
      <View style={{ marginTop: 12 }}>
        <Submit label={t("ramadan.book_your_place", "Book your place")}
                onPress={() => { tap(); setForm(true); }} />
      </View>);

  return (
    <Card>
      <Field label={t("ramadan.your_name", "Your name")} value={v.name}
             onChange={x => setV({ ...v, name: x })} bad={touched && !okName} required />
      <Field label={t("ramadan.phone_number", "Phone number")} value={v.phone} type="tel"
             onChange={x => setV({ ...v, phone: x })} bad={touched && !okPhone} required />
      {/* NOT A CHOICE OF NIGHTS. I'tikaf is the last ten nights, entered once
          and kept to the end; nobody books the 23rd and the 27th. So the span
          is STATED, with the dates from the month the timetable published —
          a twenty-nine-day month puts them at 20–29. */}
      <Text style={{ marginTop: 10, paddingHorizontal: 13, paddingVertical: 11, borderRadius: 11,
                     backgroundColor: C.tintPlum, fontFamily: F.sans, fontSize: fs(13),
                     lineHeight: fs(19.5), color: C.ink, textAlign: rtl ? "right" : "left" }}>
        {/* Just what is being booked. It carried the `begins` line too, and
            the two read as a contradiction — "21–30 Ramadan. After Maghrib,
            20 Ramadan." Both are true, because the night of the 21st starts
            at Maghrib on the 20th, but nobody should have to work that out
            from a booking form. The card above has a Begins row already. */}
        {t("ramadan.all_ten_nights_from", "All ten nights, {a}–{b} Ramadan.")
           .replace("{a}", String(Math.max(1, st.total - 9))).replace("{b}", String(st.total))}
      </Text>
      {!!state.error && <ErrorBox>{state.error}</ErrorBox>}
      <Submit label={t("ramadan.send_this_booking", "Send this booking")}
              sending={state.sending} onPress={send} />
    </Card>
  );
}

function Month({ access, now, navigation }) {
  const { t, fs, rtl, khatm, toggleKhatmJuz } = useApp();
  /* Whether the committee is taking iʿtikāf bookings, asked of Postgres
     rather than of a flag in the app so the two platforms cannot disagree.
     It answers false while the database has no such function. */
  const [booking, setBooking] = useState(null);
  useEffect(() => { itikafIsOpen().then(setBooking, () => setBooking(false)); }, []);
  /* "Who leads ›" goes to the rota further down this same screen, which on
     the website is an anchor and here is a measured offset. The ScrollView is
     reached through Screen's `...rest`; the rota reports where it landed. */
  const scroller = useRef(null);
  const rotaY = useRef(0);
  const go = (name, params) => navigation && navigation.navigate(name, params);
  const read = page => { if (page) go("Mushaf", { page }); };
  /* TWO STATES, AND THE DIFFERENCE MATTERS ON ONE MORNING A YEAR. `st` is the
     night being prayed right now, and is null for both states this section is
     deliberately open in without one: the WEEK BEFORE, and the MORNING AFTER.
     `last` keeps the night just kept, which is what puts the Eid times on the
     screen on the morning they are needed. Nothing else uses it: on Eid
     morning there is no taraweeh tonight and no juz to read, so the hero and
     "Tonight" stand down rather than print the thirtieth night over Eid. */
  const last = access.state;
  const st = access.trailing ? null : last;
  /* The reader's own khatm, scoped to this Ramadan year so last year's ticks
     don't carry over. Toggling a juz writes straight to the on-device blob. */
  const juzRead = readSetFor(khatm, st && st.year);
  const toggleJuz = juz => { if (st) toggleKhatmJuz(juz, st.year); };
  const listen = juz => { if (st) go("KhatmListen", { juz, year: st.year }); };
  const days = allDays();
  /* Open EARLY — in the week before the first night — and there is no night
     to be on yet, so the hero and the two computed cards stand down and the
     month's arrangements are all there is to show. That is the whole point of
     opening early: iʿtikāf has to be bookable before Ramadan starts. */
  const iso = st ? st.tonight.iso : null;
  const tm = iso ? ramTimes(iso, days) : {};
  const tbc = t("ramadan.to_be_confirmed", "To be confirmed");
  const pages = st ? juzPages(st.juz) : null;
  const align = rtl ? "right" : "left";

  /* "3 hr 12 min", and nothing at all once Maghrib has gone. */
  let until = null;
  if (iso && tm.iftar) {
    const [h, m] = tm.iftar.split(":").map(Number);
    const at = new Date(iso + "T00:00:00");
    at.setHours(h, m, 0, 0);
    const mins = Math.round((at - now) / 60000);
    if (mins > 0)
      until = mins >= 60
        ? t("ramadan.hr_min", "{h} hr {m} min")
            .replace("{h}", String(Math.floor(mins / 60))).replace("{m}", String(mins % 60))
        : t("ramadan.n_min", "{m} min").replace("{m}", String(mins));
  }

  const it = RAMADAN.itikaf;
  /* Both null reads as pending rather than "0 of 0 left", which would read as
     fully booked — the one wrong answer a blank must not give. */
  const places = it.places == null ? tbc
    : t("ramadan.n_of_m_left", "{a} of {b} left")
        .replace("{a}", String(Math.max(0, it.places - (it.taken || 0))))
        .replace("{b}", String(it.places));

  /* The odd nights of the last ten, which in a 29-day month begin at 21 and
     in a 30-day month at 21 as well — but the TEN begin at 20 or 21, and
     that is counted, never assumed. */
  const odds = st && st.lastTen
    ? Array.from({ length: st.total }, (_, i) => i + 1)
        .filter(n => n > st.total - 10 && n % 2 === 1)
    : [];

  /* Tonight's two times, as a line somebody can send to their family. */
  const share = async () => {
    if (!st) return false;
    const message = [
      t("ramadan.day_n", "Day {n}").replace("{n}", String(st.night)) + " · "
        + shortDate(t, new Date(iso + "T12:00:00")),
      t("ramadan.sehri_ends", "Sehri ends") + " " + (tm.sehri ? pretty(tm.sehri) : "—"),
      t("ramadan.iftar", "Iftar") + " " + (tm.iftar ? pretty(tm.iftar) : "—"),
      "Taiyabah Masjid",
    ].join("\n");
    try { await Share.share({ message }); } catch { /* cancelled is not failed */ }
    return false;
  };

  return (
    <Screen pad={false} ref={scroller}>
      <Hero ring={MOON} lines={[{ k: "ramadan.ramadan", t: "Ramadan", w: "eyebrow" }]}>
        {!!st && (
          <View>
            <View style={{ alignItems: rtl ? "flex-end" : "flex-start", marginTop: 4 }}>
              {!!st.year && (
                <Text style={{ fontFamily: F.sansBold, fontSize: fs(10), letterSpacing: 2.2,
                               textTransform: "uppercase", color: C.gold, opacity: 0.85,
                               marginBottom: 9 }}>
                  {t("ramadan.n_ah", "{n} AH").replace("{n}", String(st.year))}
                </Text>)}
              <Text style={{ fontFamily: F.display, fontSize: fs(30), color: C.cream }}>
                {t("ramadan.day_n", "Day {n}").replace("{n}", String(st.night))}
              </Text>
              <Text style={{ fontFamily: F.sans, fontSize: fs(12.5),
                             color: "rgba(243,239,227,.72)", marginTop: 5 }}>
                {`${shortDate(t, new Date(iso + "T12:00:00"))} · ${st.night} `
                 + t("ramadan.ramadan", "Ramadan")}
              </Text>
            </View>

            {/* The two times the day turns on. Iftar is the lit one: it is the
                time everybody in the masjid is waiting for. */}
            <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
              {[{ lab: t("ramadan.sehri_ends", "Sehri ends"), v: tm.sehri,
                  /* THE DESIGN PUT FAJR ITSELF UNDER "SEHRI ENDS" and the app
                     has been telling people otherwise for a year: the reminder
                     cards say suhūr ends ten minutes before Fajr, which is the
                     masjid's own cushion. Two sehri times in one app is worse
                     than either choice, so the cushion wins and Fajr is
                     printed underneath rather than standing in for it. */
                  sub: t("ramadan.fajr_at", "Fajr {t}")
                         .replace("{t}", tm.fajr ? pretty(tm.fajr) : "—") },
                { lab: t("ramadan.iftar", "Iftar"), v: tm.iftar, lit: true,
                  sub: t("ramadan.maghrib_lbl", "Maghrib") }].map(c => (
                <View key={c.lab}
                      style={{ flex: 1, borderRadius: R.tile, paddingVertical: 13,
                               paddingHorizontal: 13, borderWidth: 1,
                               borderColor: c.lit ? "rgba(220,187,99,.34)" : "rgba(243,239,227,.14)",
                               backgroundColor: c.lit ? "rgba(220,187,99,.13)"
                                                      : "rgba(243,239,227,.045)" }}>
                  <Text style={{ fontFamily: F.sansBold, fontSize: fs(9.5), letterSpacing: 1.9,
                                 textTransform: "uppercase", color: C.gold, textAlign: align }}>
                    {c.lab}
                  </Text>
                  <Text style={{ fontFamily: F.display, fontSize: fs(24), color: C.cream,
                                 marginTop: 4, textAlign: align }}>
                    {c.v ? pretty(c.v) : "—"}
                  </Text>
                  <Text style={{ fontFamily: F.sans, fontSize: fs(11.5),
                                 color: "rgba(243,239,227,.62)", marginTop: 2, textAlign: align }}>
                    {c.sub}
                  </Text>
                </View>))}
            </View>

            {!!until && (
              <View style={{ alignSelf: "center", marginTop: 13, borderRadius: R.pill,
                             paddingVertical: 8, paddingHorizontal: 15,
                             backgroundColor: "rgba(243,239,227,.08)" }}>
                <Text style={{ fontFamily: F.sansMedium, fontSize: fs(12.5), color: C.cream }}>
                  {t("ramadan.iftar_in", "Iftar in {t}").replace("{t}", until)}
                </Text>
              </View>)}
          </View>)}
      </Hero>

      <View style={{ paddingHorizontal: 16 }}>
        {/* NO EXPLAINER HERE. Sixty words stood between the hero and Tonight:
            one paragraph saying what Ramadan is, to people keeping it, and one
            listing what the screen below contains. On a 393pt phone that card
            pushed the isha time and the juz off the bottom of the first
            screen, so the one thing somebody opens this for at five in the
            afternoon needed a scroll to reach.

            A screen does not need to introduce itself. The hero already says
            the month, the day and the date, and a table of contents is what
            the sections underneath ARE. The website's #rmd loses the same card
            in the same commit, because the two are one screen. Both keys stay
            in the catalogue with their three translations intact, so putting
            either back is a line of markup and not a trip to the translators. */}

        {/* ---- tonight ---- */}
        {!!st && (
          <View>
            <Heading tag={t("ramadan.juz_n", "Juz {n}").replace("{n}", String(st.juz))}>
              {t("ramadan.tonight", "Tonight")}
            </Heading>
            {/* The juz used to be a second row here and again, by name, on
                the progress card below — the same two words twice on one
                screen, which reads as a bug rather than as emphasis. It
                belongs on the card that can say more about it than its own
                name. */}
            <RowGroup>
              <RmRow first k={t("ramadan.isha_jamaah", "Isha jamāʿah")}
                     v={tm.isha ? pretty(tm.isha) : tbc} />
            </RowGroup>
            <Progress st={st} read={juzRead} onRead={read} onListen={listen} />
          </View>)}

        {/* Leading, the nudge and the tiles need no night: the week before
            Ramadan is exactly when somebody turns the reminder on, and a
            blank where the switch should be is that week going to waste. */}
        <Leading onAir={onAirNow(tm, now)} onListen={() => go("Live")}
                 onRota={() => scroller.current
                   && scroller.current.scrollTo({ y: Math.max(0, rotaY.current - 12), animated: true })} />
        <Remind />
        <Tiles onTimes={() => go("Timetable")} onZakat={() => go("Zakat")} onShare={share} />

        <Heading>{t("ramadan.on_sighting_the_new_moon", "On sighting the new moon")}</Heading>
        <Dua ar="اللَّهُمَّ أَهْلِلْهُ عَلَيْنَا بِالْيُمْنِ وَالإِيمَانِ وَالسَّلاَمَةِ وَالإِسْلاَمِ رَبِّي وَرَبُّكَ اللَّهُ"
             tr={t("ramadan.allahumma_ahlilhu_alayna_bil_yumni",
                   "Allāhumma ahlilhu ʿalaynā bil-yumni wal-īmāni was-salāmati wal-islām. "
                   + "Rabbī wa Rabbukallāh")}
             en={t("ramadan.o_allah_bring_it_over",
                   "O Allah, bring it over us with blessing and faith, with safety and with "
                   + "Islam. My Lord and your Lord is Allah.")}
             src={t("ramadan.jami_al_tirmidhi", "Jāmiʿ al-Tirmidhī")} />

        <View onLayout={e => { rotaY.current = e.nativeEvent.layout.y; }}>
        <Heading>{t("ramadan.taraweeh", "Taraweeh")}</Heading>
        {/* The second line earns its place next to the rota rather than above
            it: four of the five rows read "To be confirmed" until a month
            before the month starts, and this is the sentence that says why. */}
        <Lead>{t("ramadan.twenty_rak_ahs_each_night",
                 "Twenty rak’ahs each night, led by five. Mufti Faiyaz, the Imam of the masjid, "
                 + "leads the first four rak’ahs, and four students of the masjid lead the rest.")}</Lead>
        <Lead style={{ marginTop: 7 }}>
          {t("ramadan.the_four_students_are_confirmed",
             "The four students are confirmed around a month before Ramadan begins. One juz "
             + "of the Qur’an is read each night, so the whole Qur’an is completed in "
             + "taraweeh by the end of the month.")}</Lead>
        <RowGroup>
          <View style={{ paddingHorizontal: 16, paddingTop: 13, paddingBottom: 2 }}>
            <Text style={{ fontFamily: F.sansBold, fontSize: fs(10.5), letterSpacing: 1.9,
                           textTransform: "uppercase", color: C.goldInk, textAlign: align }}>
              {t("ramadan.who_leads", "Who leads")}
            </Text>
          </View>
          {RAMADAN.taraweeh.leaders.map(l => (
            <RmRow key={l.rakahs} k={l.rakahs} v={l.name || tbc} sub={l.role} first />))}
        </RowGroup>
        </View>
        {!!st && <Journey read={juzRead} onToggle={toggleJuz} onRead={read} onListen={listen} />}

        <Heading>{t("ramadan.bayaan", "Bayaan")}</Heading>
        <Lead>{t("ramadan.two_talks_a_day_one", "Two talks a day, one after Asr and one after Isha.")
               + " " + t("ramadan.changes_are_announced_in_the", "Changes are announced in the app.")}</Lead>
        <RowGroup>
          {RAMADAN.bayaan.slots.map(b => (
            <RmRow key={b.when} k={b.when} v={b.speaker || tbc} sub={b.subject} first />))}
        </RowGroup>

        <Heading>{t("ramadan.i_tikaf", "I’tikaf")}</Heading>
        <Lead>{t("ramadan.staying_in_the_masjid_for",
                 "Staying in the masjid for the last ten nights of Ramadan, brothers only.")
               + " " + t("ramadan.places_are_limited_so_booking",
                         "Places are limited, so booking is asked for — book your place in the app.")}</Lead>
        <RowGroup>
          <RmRow first k={t("ramadan.begins", "Begins")} v={it.begins} />
          <RmRow first k={t("ramadan.who", "Who")} v={it.who} />
          <RmRow first k={t("ramadan.places", "Places")} v={places} />
          <RmRow first k={t("ramadan.book_by", "Book by")} v={it.bookBy || tbc} />
          <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
            <Note>{it.asks}</Note>
          </View>
        </RowGroup>
        <Booking st={st} open={booking} />

        <Heading>{t("ramadan.zakat_al_fitr", "Zakat al-Fitr")}</Heading>
        <Lead>{t("ramadan.due_per_person_in_the",
                 "Due per person in the household, before the Eid prayer.")}</Lead>
        <RowGroup>
          <RmRow first k={t("ramadan.amount", "Amount")} v={RAMADAN.fitrana.amount || tbc} />
          <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
            <Note>{RAMADAN.fitrana.note}</Note>
          </View>
        </RowGroup>
        {/* A Payment Link only the masjid can make. Null draws no button
            rather than a button that goes nowhere — and no amount means there
            is nothing to pay yet, whatever the link says. */}
        {!!(RAMADAN.fitrana.payLink && RAMADAN.fitrana.amount) && (
          <View style={{ marginTop: 12 }}>
            <Submit label={t("ramadan.pay_fitrana", "Pay fitrana")}
                    onPress={() => { tap(); open(RAMADAN.fitrana.payLink); }} />
          </View>)}

        {/* Eid belongs on this screen the morning after the last night, which
            is the whole reason the section stays open a day past the month. */}
        {!!(last && last.nightsToEid <= 0) && (
          <View>
            <Heading>{t("ramadan.eid_al_fitr", "Eid al-Fitr")}</Heading>
            <RowGroup>
              <RmRow k={t("ramadan.jamaah", "Jamāʿah")} v={RAMADAN.eid.jamaats || tbc}
                     sub={RAMADAN.eid.venue} first />
              <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
                <Note>{RAMADAN.eid.note}</Note>
              </View>
            </RowGroup>
          </View>)}

        <Heading>{t("ramadan.parking", "Parking")}</Heading>
        <Card>
          <P>{t("ramadan.the_masjid_car_park_is",
                "The masjid car park is on Draycott Street. Please use it first.")}</P>
          <P>{t("ramadan.when_it_is_full_park",
                "When it is full, park with consideration for our neighbours and the wider "
                + "community — never across a driveway. The masjid sits on a main road, so "
                + "take care pulling out, and keep hold of children.")}</P>
          {/* Somebody reading the parking advice is on their way. The address
              is the masjid's own, not the Centre's. */}
          <Press onPress={() => { tap(); open("https://maps.apple.com/?q=31a+Draycott+Street+Bolton+BL1+8HD"); }}
                 style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 10,
                          paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line }}>
            <Ionicons name="location-outline" size={18} color={C.brand700} />
            <Text style={{ flex: 1, fontFamily: F.sansSemi, fontSize: fs(13.5), color: C.ink,
                           textAlign: rtl ? "right" : "left" }}>
              {t("ramadan.directions", "Directions")}
            </Text>
            <Ionicons name={rtl ? "chevron-back" : "chevron-forward"} size={16} color={C.muted} />
          </Press>
        </Card>

        {/* ---- the last ten nights, once they are the ones being prayed ---- */}
        {!!(st && st.lastTen) && (
          <View>
            <Heading tag={t("ramadan.a_b_ramadan", "{a} – {b} Ramadan")
                          .replace("{a}", String(st.total - 9)).replace("{b}", String(st.total))}>
              {t("ramadan.the_last_ten_nights", "The last ten nights")}
            </Heading>
            <Card>
              <Text style={{ fontFamily: F.sansBold, fontSize: fs(10.5), letterSpacing: 1.9,
                             textTransform: "uppercase", color: C.goldInk, textAlign: align }}>
                {RAMADAN.lastTen.kicker}
              </Text>
              <P>{RAMADAN.lastTen.lead}</P>
              <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: 3 }}>
                {odds.map(n => (
                  <View key={n}
                        style={{ minWidth: 46, borderRadius: 11, paddingVertical: 9,
                                 alignItems: "center",
                                 backgroundColor: n === st.night ? C.gold : C.tintGold,
                                 borderWidth: 1, borderColor: "rgba(198,162,76,.4)" }}>
                    <Text style={{ fontFamily: F.display, fontSize: fs(17),
                                   color: n === st.night ? C.brand900 : C.goldInk }}>{n}</Text>
                  </View>))}
              </View>
            </Card>
          </View>)}

        <Heading>{t("ramadan.on_laylat_al_qadr", "On Laylat al-Qadr")}</Heading>
        <Dua ar="اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي"
             tr={t("ramadan.allahumma_innaka_afuwwun_tuhibbul",
                   "Allāhumma innaka ʿafuwwun tuḥibbul-ʿafwa faʿfu ʿannī")}
             en={t("ramadan.o_allah_you_are_most",
                   "O Allah, You are most forgiving, and You love to forgive, so forgive me.")}
             src={t("ramadan.sunan_ibn_majah", "Sunan Ibn Mājah")} />

        <PageFoot note={t("ramadan.dates_follow_the_masjid_s",
                          "Dates follow the masjid’s own timetable and the sighting of the moon, "
                          + "so the first night can move by a day.")} />
      </View>
    </Screen>
  );
}

/* The open. Entering the Ramadan section plays a short, typographic welcome.
   The screen is a deep plum night lit by one warm pool of light low behind the
   greeting — the mosque's warmth, drawn with layered SVG radial light, not a
   flat block. A discreet Taiyabah mark and a margin hairline settle, رَمَضَان
   كَرِيم rises as the hero on the right and a single soft sheen passes across
   it, then an eyebrow, the English greeting, the attribution and a blessing
   stagger in down the left, before the whole welcome lifts and dissolves into
   the section. No lanterns, no stars, no bounce — lighting, typography and
   restraint carry it. No face anywhere, per the masjid rule; skipped under
   Reduce Motion (the wrapper below reveals the section with a short fade), and
   the section's own header is hidden while it plays so the welcome is
   full-bleed. The bezier is the house ease for quiet entrances; a tap anywhere
   hands off early. */
const CINE_EASE = Easing.bezier(0.16, 1, 0.3, 1);
const CINE = { fadeIn: 60, fadeDur: 700, glowDur: 1500, arIn: 440, arDur: 900, sheenIn: 1120, sheenDur: 1000, textIn: 1320, textDur: 1160, hold: 2920, revealDur: 840 };

const MOON_D = "M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z";
/* Translucent cream / gold for text, the hairline and the sheen — kept as rgba,
   not hex, so they carry the plum ground's warmth and sit outside the
   night-contrast scan (they are never text on a light surface). The warm pool
   and the vignette are drawn from the brand/gold TOKENS, so the whole scene
   tracks the theme. */
const WELCOME_MUTED = "rgba(243,239,227,0.54)";
const WELCOME_HAIR  = "rgba(198,162,76,0.42)";
const WELCOME_SHEEN = "rgba(243,239,227,0.17)";

function RamadanIntro({ year, play, onReveal, onDone }) {
  const { t } = useApp();
  const { width, height } = useWindowDimensions();
  const bg    = useSharedValue(0);  // plum ground, lighting, mark, hairline fade up
  const glow  = useSharedValue(0);  // the warm pool blooms and settles
  const ar    = useSharedValue(0);  // Arabic hero: opacity + a small lift
  const sheen = useSharedValue(0);  // one soft light passes across the Arabic
  const txt   = useSharedValue(0);  // the supporting block, staggered within
  const out   = useSharedValue(0);  // overlay lifts and dissolves away
  const started = useRef(false);
  const revealT = useRef(null);
  const dismissed = useRef(false);

  /* Mounts transparent while the "shown today?" read is in flight; the sequence
     only begins when `play` turns true, so a skip day never flashes a frame. */
  useEffect(() => {
    if (!play || started.current) return;
    started.current = true;
    bg.value    = withDelay(CINE.fadeIn, withTiming(1, { duration: CINE.fadeDur, easing: CINE_EASE }));
    glow.value  = withDelay(CINE.fadeIn, withTiming(1, { duration: CINE.glowDur, easing: CINE_EASE }));
    ar.value    = withDelay(CINE.arIn,   withTiming(1, { duration: CINE.arDur,   easing: CINE_EASE }));
    sheen.value = withDelay(CINE.sheenIn, withTiming(1, { duration: CINE.sheenDur, easing: Easing.inOut(Easing.cubic) }));
    txt.value   = withDelay(CINE.textIn, withTiming(1, { duration: CINE.textDur, easing: CINE_EASE }));
    /* Hand the section its reveal on the same beat the welcome starts to go. */
    revealT.current = setTimeout(() => { if (!dismissed.current) onReveal(); }, CINE.hold);
    out.value = withDelay(CINE.hold, withTiming(1, { duration: CINE.revealDur, easing: CINE_EASE },
      fin => { if (fin) runOnJS(onDone)(); }));
    return () => { clearTimeout(revealT.current); cancelAnimation(bg); cancelAnimation(glow); cancelAnimation(ar); cancelAnimation(sheen); cancelAnimation(txt); cancelAnimation(out); };
  }, [play]);

  /* A tap gives the beat back: cancel the hold, reveal the section now, dissolve
     the welcome out quickly. */
  const dismiss = () => {
    if (dismissed.current || !started.current) return;
    dismissed.current = true;
    clearTimeout(revealT.current);
    cancelAnimation(bg); cancelAnimation(glow); cancelAnimation(ar); cancelAnimation(sheen); cancelAnimation(txt);
    onReveal();
    out.value = withTiming(1, { duration: 300, easing: CINE_EASE }, fin => { if (fin) runOnJS(onDone)(); });
  };

  const overlay  = useAnimatedStyle(() => ({ opacity: 1 - out.value, transform: [{ translateY: interpolate(out.value, [0, 1], [0, -16]) }] }));
  const fadeUp   = useAnimatedStyle(() => ({ opacity: bg.value }));
  const poolStyle = useAnimatedStyle(() => ({ opacity: bg.value, transform: [{ scale: interpolate(glow.value, [0, 1], [1.14, 1]) }] }));
  const arStyle  = useAnimatedStyle(() => ({ opacity: ar.value, transform: [{ translateY: interpolate(ar.value, [0, 1], [12, 0]) }] }));
  const sheenStyle = useAnimatedStyle(() => ({
    opacity: interpolate(sheen.value, [0, 0.12, 0.88, 1], [0, 1, 1, 0], "clamp"),
    transform: [{ translateX: interpolate(sheen.value, [0, 1], [-150, width]) }, { rotate: "18deg" }],
  }));
  const eyeS   = useAnimatedStyle(() => { const p = interpolate(txt.value, [0, 0.30],  [0, 1], "clamp"); return { opacity: p, transform: [{ translateY: interpolate(p, [0, 1], [8, 0]) }] }; });
  const enS    = useAnimatedStyle(() => { const p = interpolate(txt.value, [0.12, 0.48], [0, 1], "clamp"); return { opacity: p, transform: [{ translateY: interpolate(p, [0, 1], [8, 0]) }] }; });
  const fromS  = useAnimatedStyle(() => { const p = interpolate(txt.value, [0.28, 0.66], [0, 1], "clamp"); return { opacity: p, transform: [{ translateY: interpolate(p, [0, 1], [8, 0]) }] }; });
  const blessS = useAnimatedStyle(() => { const p = interpolate(txt.value, [0.44, 0.90], [0, 1], "clamp"); return { opacity: p, transform: [{ translateY: interpolate(p, [0, 1], [8, 0]) }] }; });

  return (
    <Animated.View style={[{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 50 }, overlay]}>
      <Pressable
        onPress={dismiss}
        style={{ flex: 1 }}
        accessibilityRole="button"
        accessibilityLabel={`${t("ramadan.welcome_en", "Ramadan Kareem")}. ${t("ramadan.welcome_from", "from your family at Taiyabah Masjid")}. ${t("ramadan.welcome_bless", "May this blessed month bring your home peace, mercy and barakah.")}`}
        accessibilityHint={t("ramadan.welcome_skip", "Continues to the Ramadan section")}
      >
        {/* the deep plum ground, from the brand tokens so it tracks the theme */}
        <Animated.View style={[{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }, fadeUp]}>
          <LinearGradient colors={[C.brand700, C.brand800, C.brand900]} locations={[0, 0.5, 1]} style={{ flex: 1 }} />
        </Animated.View>

        {/* the warm pool of light, low behind the greeting, blooming and settling;
           and a soft vignette drawing the plum down at the edges — both drawn as
           SVG radial light from the gold / plum tokens, so there is real depth */}
        <Animated.View style={[{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }, poolStyle]} pointerEvents="none">
          <Svg width="100%" height="100%">
            <Defs>
              <RadialGradient id="ramPool" cx="0.72" cy="0.3" rx="0.72" ry="0.6">
                <Stop offset="0" stopColor={C.goldBright} stopOpacity="0.22" />
                <Stop offset="0.5" stopColor={C.goldBright} stopOpacity="0.06" />
                <Stop offset="1" stopColor={C.goldBright} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#ramPool)" />
          </Svg>
        </Animated.View>
        <Animated.View style={[{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }, fadeUp]} pointerEvents="none">
          <Svg width="100%" height="100%">
            <Defs>
              <RadialGradient id="ramVig" cx="0.5" cy="0.42" rx="0.78" ry="0.72">
                <Stop offset="0.5" stopColor={C.brand900} stopOpacity="0" />
                <Stop offset="1" stopColor={C.brand900} stopOpacity="0.55" />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#ramVig)" />
          </Svg>
        </Animated.View>

        {/* the editorial margin hairline */}
        <Animated.View style={[{ position: "absolute", left: 40, top: 150, height: Math.max(140, height - 300), width: 1 }, fadeUp]} pointerEvents="none">
          <LinearGradient colors={["transparent", WELCOME_HAIR, WELCOME_HAIR, "transparent"]} locations={[0, 0.18, 0.82, 1]} style={{ flex: 1 }} />
        </Animated.View>

        {/* Taiyabah identity, discreet, top-left */}
        <Animated.View style={[{ position: "absolute", top: 92, left: 40, flexDirection: "row", alignItems: "center" }, fadeUp]} pointerEvents="none">
          <Svg width={13} height={13} viewBox="0 0 24 24"><Path d={MOON_D} fill="none" stroke={C.gold} strokeWidth={1.4} /></Svg>
          <Text style={{ fontFamily: F.sansSemi, fontSize: 11, letterSpacing: 4.4, color: C.gold, marginLeft: 9 }}>TAIYABAH</Text>
        </Animated.View>

        {/* the Arabic hero, upper-right, with one soft sheen passing across it;
            the sheen is clipped to the greeting's band (overflow hidden) */}
        <Animated.View style={[{ position: "absolute", top: 158, left: 40, right: 40, height: 76, overflow: "hidden" }, arStyle]} pointerEvents="none">
          <Text accessibilityLanguage="ar" style={{ position: "absolute", right: 0, bottom: 2, width: "100%", fontFamily: F.arabic, fontSize: 46, lineHeight: 70, color: C.cream, textAlign: "right" }}>
            رَمَضَان كَرِيم
          </Text>
          <Animated.View style={[{ position: "absolute", top: -20, bottom: -20, width: 130 }, sheenStyle]}>
            <LinearGradient colors={["transparent", WELCOME_SHEEN, "transparent"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
          </Animated.View>
        </Animated.View>

        {/* the supporting block, lower-left against the hairline */}
        <View style={{ position: "absolute", left: 58, right: 40, bottom: 148 }} pointerEvents="none">
          {!!year && (
            <Animated.Text style={[{ fontFamily: F.sansMedium, fontSize: 10, letterSpacing: 3.6, color: C.gold, marginBottom: 14 }, eyeS]}>
              {t("ramadan.n_ah", "{n} AH").replace("{n}", String(year)).toUpperCase()}
            </Animated.Text>
          )}
          <Animated.Text style={[{ fontFamily: F.display, fontSize: 31, lineHeight: 35, color: C.cream, marginBottom: 18 }, enS]}>
            {t("ramadan.welcome_en", "Ramadan Kareem")}
          </Animated.Text>
          <Animated.Text style={[{ fontFamily: F.sansMedium, fontSize: 12.5, letterSpacing: 1.6, color: WELCOME_MUTED, marginBottom: 13 }, fromS]}>
            {t("ramadan.welcome_from", "from your family at Taiyabah Masjid")}
          </Animated.Text>
          <Animated.Text style={[{ fontFamily: F.display, fontSize: 15, lineHeight: 24, color: WELCOME_MUTED, maxWidth: 238 }, blessS]}>
            {t("ramadan.welcome_bless", "May this blessed month bring your home peace, mercy and barakah.")}
          </Animated.Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/* The cine-intro plays the FIRST time the open month is entered on a given day,
   not every time — a ~2.5s title card on every tap would wear thin across a
   Ramadan of taps. The day last shown is kept under one key; the London date is
   the app's own day boundary. */
const INTRO_KEY = "ramadanIntroShownOn";
function ymdLondon() {
  const d = nowLondon();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/* Wrap the open month so the cine-intro can reveal it: the section eases up from
   a touch small and transparent as the overlay's bars draw back, the two timed to
   the same beat. "Ramadan is here" is a claim, so this only ever wraps the OPEN
   month — the pre-Ramadan countdown, which the title would contradict, never gets
   it. Under Reduce Motion the overlay does not mount and the section shows at
   once. This lives here, not at the screen's top, so the open/closed gate below
   is still asked in exactly one place. */
function MonthWithIntro(props) {
  const reduce = useReduceMotion();
  /* deciding → the stored day is still being read, body held under the cover;
     play → first open today, run the welcome; skip → already shown, settle in. */
  const [phase, setPhase] = useState(reduce ? "skip" : "deciding");
  const reveal = useSharedValue(reduce ? 1 : 0);   // body opacity/scale driver
  /* The Hijri year for the welcome's eyebrow, read from the night in hand —
     the same figure the rest of the screen prints as "{n} AH", never typed. */
  const year = props.access && props.access.state && props.access.state.year;
  const nav = props.navigation;
  /* The welcome is full-bleed, so the section's own sheet header is hidden while
     it plays and restored the instant it hands off (and on unmount, so leaving
     mid-welcome never strands a headerless screen). */
  const showHeader = () => { if (nav && nav.setOptions) nav.setOptions({ headerShown: true }); };
  const hideHeader = () => { if (nav && nav.setOptions) nav.setOptions({ headerShown: false }); };
  useEffect(() => () => showHeader(), []);
  useEffect(() => {
    if (reduce) return;
    let alive = true;
    const today = ymdLondon();
    AsyncStorage.getItem(INTRO_KEY).then(last => {
      if (!alive) return;
      if (last === today) {                         // seen today — no welcome
        reveal.value = withTiming(1, { duration: 260, easing: CINE_EASE });
        setPhase("skip");
      } else {                                      // first open today — play it
        AsyncStorage.setItem(INTRO_KEY, today).catch(() => {});
        hideHeader();                               // full-bleed while it plays
        setPhase("play");                           // body stays hidden until the welcome hands off
      }
    }).catch(() => { if (alive) { reveal.value = withTiming(1, { duration: 260, easing: CINE_EASE }); setPhase("skip"); } });
    return () => { alive = false; };
  }, []);
  /* The welcome calls this on its hold beat (or on a tap), and the section eases
     up — opacity and the gentlest scale, no zoom, a near-invisible hand-off — as
     the header returns with it. */
  const revealBody = () => { showHeader(); reveal.value = withTiming(1, { duration: CINE.revealDur, easing: CINE_EASE }); };
  const bodyStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [{ scale: 0.992 + 0.008 * reveal.value }],
  }));
  return (
    <View style={{ flex: 1, backgroundColor: C.brand900 }}>
      <Animated.View style={[{ flex: 1 }, bodyStyle]}>
        <Month {...props} />
      </Animated.View>
      {phase !== "skip" && <RamadanIntro year={year} play={phase === "play"} onReveal={revealBody} onDone={() => setPhase("skip")} />}
    </View>
  );
}

export default function Ramadan({ navigation }) {
  const { t, fs } = useApp();

  /* Re-read the clock every second but only re-render when the MINUTE turns,
     which is the smallest thing on screen. A countdown that set state sixty
     times a minute to redraw the same digits would cost more than it shows. */
  const [now, setNow] = useState(() => nowLondon());
  useEffect(() => {
    const id = setInterval(() => {
      const next = nowLondon();
      setNow(prev =>
        Math.floor(next.getTime() / 60000) === Math.floor(prev.getTime() / 60000) ? prev : next);
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const access = useMemo(() => ramadanAccess(now, allDays()), [now]);

  const view = useMemo(() => {
    const days = allDays();

    /* Open, so the poster is not drawn and there is nothing to count. Said
       here rather than below the hooks: an open month carries no first-night
       date to count to, and firstNightBegins(undefined) is not a thing to
       find out at runtime in Ramadan. */
    if (access.open) return null;

    /* Nothing left to count to: the published year has not arrived and even
       the estimate is behind us. Only then does the screen go wordy. */
    if (access.phase === "awaiting") {
      return { kind: "words",
               phrase: t("ramadan.dates_to_be_confirmed", "Dates to be confirmed"),
               when: t("ramadan.on_the_sighting_of_the", "On the sighting of the moon") };
    }

    const left = countdown(now, firstNightBegins(access.iso, days));
    return {
      kind: "count",
      cells: [
        { n: String(left.days), label: t("ramadan.days", "Days") },
        { n: pad2(left.hours), label: t("ramadan.hours", "Hours") },
        { n: pad2(left.minutes), label: t("ramadan.minutes", "Minutes") },
      ],
      /* An estimated date says so in plainer words than a published one does.
         Both are subject to the sighting; only one of them is the masjid's. */
      when: access.estimated
        ? t("ramadan.subject_to_moon_sighting", "Subject to moon sighting")
        : t("ramadan.on_the_sighting_of_the", "On the sighting of the moon"),
    };
  }, [access, now, t]);

  /* THE GATE, AND THE ONLY PLACE IT IS ASKED. Everything below this line is
     the poster; everything in Month is the month. src/ramadan.js decides
     which, so the rule is tested rather than read. */
  if (access.open) return <MonthWithIntro access={access} now={now} navigation={navigation} />;

  return (
    <Screen scroll={false} pad={false} bg={C.brand900}>
      <LinearGradient
        colors={[C.brand700, C.brand800, C.brand900]}
        locations={[0, 0.44, 1]}
        style={{ flex: 1, alignItems: "center", justifyContent: "space-between",
                 paddingHorizontal: 34, paddingTop: 54, paddingBottom: 40 }}>

        {/* THE MOTIF, AS AN OUTLINE. ui.jsx's Girih fills the star, which at
            this size is a stain across the middle of the screen rather than a
            watermark behind it — the first render had a solid plum star
            swallowing the words. Drawn here instead, hairline and unfilled,
            the way the App Store frames and the widget draw it. */}
        {/* Sized to the phone and centred on the whole poster — ui.jsx
            says why the fixed 560 was wider than the screen. */}
        <StarField gold={C.gold} bright={C.goldBright} />

        {/* 1. the words */}
        <View style={{ alignItems: "center" }}>
          <Text style={{ fontFamily: F.sansBold, fontSize: fs(10.5), color: C.gold,
                         letterSpacing: 3.4, textTransform: "uppercase" }}>
            {t("ramadan.ramadan", "Ramadan")}
          </Text>
          <Text style={{ fontFamily: F.display, fontSize: fs(38), lineHeight: fs(42),
                         color: C.cream, textAlign: "center", marginTop: 14 }}>
            {t("ramadan.ramadan_is_coming", "Ramadan is coming")}
          </Text>
          <View style={{ width: 46, height: 2, backgroundColor: C.gold,
                         opacity: 0.9, marginTop: 20 }} />
          {/* The crescent, breathing — Ramaḍān's own sign, the one thing on the
              poster that moves while the rest holds still. */}
          <View style={{ marginTop: 22 }}>
            <BreathingCrescent size={60} />
          </View>
        </View>

        {/* 2. the count, holding the middle */}
        <View style={{ alignItems: "center", width: "100%" }}>
          {view.kind === "count" ? (
            <View style={{ flexDirection: "row", gap: 9, width: "100%" }}>
              {view.cells.map(c => (
                <View key={c.label}
                      style={{ flex: 1, borderWidth: 1, borderColor: "rgba(220,187,99,0.34)",
                               borderRadius: 18, paddingVertical: 15,
                               backgroundColor: "rgba(243,239,227,0.045)", alignItems: "center" }}>
                  <RollNumber value={c.n} height={fs(44)}
                              style={{ fontFamily: F.display, fontSize: fs(36), color: C.cream, textAlign: "center" }} />
                  <Text style={{ fontFamily: F.sansBold, fontSize: fs(9), color: C.gold,
                                 letterSpacing: 1.9, textTransform: "uppercase", marginTop: 9 }}>
                    {c.label}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={{ fontFamily: F.display, fontSize: fs(34), lineHeight: fs(40),
                           color: C.cream, textAlign: "center" }}>
              {view.phrase}
            </Text>
          )}
          <Text style={{ fontFamily: F.sansMedium, fontSize: fs(12.5),
                         color: "rgba(243,239,227,0.6)", textAlign: "center", marginTop: 22 }}>
            {view.when}
          </Text>
        </View>

        {/* 3. the mark */}
        <View style={{ alignItems: "center" }}>
          <Image source={require("../../assets/logo.png")}
                 style={{ width: 164, height: 116, resizeMode: "contain" }}
                 accessibilityLabel={t("a11y.taiyabah_masjid", "Taiyabah Masjid")} />
          <Text style={{ fontFamily: F.sansSemi, fontSize: fs(8.5),
                         color: "rgba(243,239,227,0.42)", letterSpacing: 2.2,
                         textTransform: "uppercase", marginTop: 16, textAlign: "center" }}>
            {t("app.bolton_central_islamic_society", "Bolton Central Islamic Society")}
          </Text>
        </View>
      </LinearGradient>
    </Screen>
  );
}
