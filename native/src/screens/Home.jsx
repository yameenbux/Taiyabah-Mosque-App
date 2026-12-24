/* The home screen, laid out the way the web app lays it out.
 *
 * Same order, same groupings, same words, same twelve tiles in the same
 * sequence: salām, the date, the next jamāʿah, the Friday call, Today,
 * Listen, the new build appeal, Services, the footer. Somebody who has used
 * the web app
 * for a year should find everything where they left it — the only differences
 * should be the ones native makes better.
 */
import React, { useEffect, useState } from "react";
import { View, Text, Pressable } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTopBar } from "../barstyle";
import Svg, { Path, Polygon, Circle, Rect } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withTiming, withDelay } from "react-native-reanimated";
import { C, F, R, SHADOW, dual } from "../theme";
import { useApp } from "../store";
import { useReduceMotion, Appear, GrowBar, SPRING, EASE } from "../motion";
import { Screen, Girih, Press, Rich, TopBar, PageFoot, open, tap } from "../ui";
import { PrayerIcon } from "../prayer-icons";
import { LINKS as GIVING_LINKS } from "./Donate";
import { dayFor, nextJamaah, pretty, nowLondon, isJumuah, nameFor, hijriNow, NAMES, ORDER } from "../prayer";
import { shortDate, hijri } from "../dates";
import { dayRecord, allDays, onTimetable } from "../timetable";
import { ramadanCard } from "../ramadan";
import RAMADAN from "../data/ramadan.json";

/* Ramadan on the home screen — a single card that follows the season through
 * three states (teaser → tappable → night N), all decided in ramadan.js off
 * the timetable's own hijri column and the section's own open gate, so the
 * home card and the Ramadan screen can never disagree about whether it is open.
 * The old countdown band that lived here read the hijri column directly and
 * said only "begins in about N days"; ramadanCard() is its replacement and the
 * single source of truth, which is why that band and its helper are gone. */

/* The twelve tiles, in the web app's order. Not alphabetical, not grouped by
 * kind — this is the order the committee settled on, so it is the order here. */
const TILES = [
  { to: "Quran",    k: "tiles.holy_quran",         t: "Holy Qurʼan",          icon: "quran" },
  { to: "Athkar",   k: "tiles.daily_adhkar",       t: "Daily Adhkār",         icon: "beads" },
  { to: "Videos",   k: "marriage.videos_bayaans",  t: "Videos & bayaans",     icon: "vids" },
  { to: "Qibla",    k: "tiles.qibla",              t: "Qibla",                icon: "compass" },
  { to: "Hajj",     k: "marriage.hajj_umrah",      t: "Hajj / Umrah",         icon: "hajj" },
  { to: "Madrasah", k: "tiles.madrasah",           t: "Madrasah",             icon: "cap" },
  { to: "Marriage", k: "tiles.nikah_services",     t: "Nikāḥ Services",       icon: "rings" },
  { to: "Funeral",  k: "tiles.funeral_services",   t: "Funeral Services",     icon: "grave" },
  { to: "HallHire", k: "tiles.hall_booking",       t: "Hall Booking",         icon: "hall" },
  { to: "Zakat",    k: "menu.zakat",               t: "Zakat calculator",     icon: "zakat" },
  { to: "NewBuild", k: "tiles.donate",             t: "Donate",               icon: "heart" },
  { to: "Giving",   k: "giving.sadaqah_lillah",    t: "Sadaqah & Lillah",     icon: "box" },
  { to: "Collect",  k: "collect.charity_collections", t: "Charity Collections", icon: "tin" },
  /* THE WHOLE LINK, invite code and all. Without it this opened WhatsApp's own
     front page and joined nothing — the one tile on the home screen that did
     not work, and it looked identical to one that did. Same group as the
     website's WHATSAPP_URL; if that changes, both change. */
  { href: "https://chat.whatsapp.com/GUU82kvhjNmCXNksk5iRwm", k: "tiles.join_whatsapp", t: "Join WhatsApp", icon: "whatsapp" },
];

/* The three amount pills on the home-screen appeal card.
 *
 * EACH PILL IS A CHECKOUT PAGE. The masjid asked for a journey of tap, pay,
 * receipt, so a pill opens Stripe's hosted checkout directly and no screen of
 * ours sits in between. Only the headline and the gold disc go to the appeal,
 * for somebody who wants to give more or to pay by bank transfer.
 *
 * THE LINKS ARE THE EVERYDAY GIVING ONES, tagged for the new build — the same
 * GIVING_LINKS.once the Sadaqah & Lillah screen opens, imported rather than
 * copied. The fund rides on client_reference_id rather than each fund having
 * links of its own, which is how the rest of the app already works: tagged
 * newbuild a £5 gift lands on the appeal, tagged general it lands on the
 * general fund, and untagged the webhook cannot account for it at all.
 *
 * SO THE AMOUNTS ARE THE LADDER THOSE LINKS OFFER: 5, 10, 25, 50, 100. The
 * masjid asked for £5, £10 and £20; £20 has no link, so this is £5, £10 and
 * £25 until one exists. Never point a £20 pill at the £25 link — the donor
 * would be charged £25, which is the mistake that costs a donor rather than
 * a pound. A new link goes in Donate.jsx's LINKS and in index.html, and the
 * amount below. */
const NB_TIERS = ["5", "10", "25"].map(k => ({
  amt: `\u00a3${k}`,
  a11y: `a11y.donate_${k}_to_the_new_build`,
  href: `${GIVING_LINKS.once[k]}?client_reference_id=newbuild`,
}));

/* The web app draws its own tile glyphs rather than using an icon set, and they
 * are part of how it looks — a prayer-bead tasbīḥ, two rings, a collection tin.
 * They are redrawn here from the same paths rather than swapped for the nearest
 * thing in Ionicons.
 *
 * A FUNCTION rather than a map of elements: WhatsApp's mark is a filled shape,
 * so it is the one glyph that names a colour, and a JSX element built at module
 * scope evaluates its props once at import — the plum would freeze to light and
 * the mark would stay dark plum on a dark page. */
const GLYPH = () => ({
  quran:   <><Path d="M12 6.5c2.4-1.7 5-1.7 7.4 0v11.8c-2.4-1.7-5-1.7-7.4 0-2.4-1.7-5-1.7-7.4 0V6.5c2.4-1.7 5-1.7 7.4 0z" /><Path d="M12 6.5v11.8" /></>,
  /* A CLOSED VOLUME WITH A RIBBON, not the old shape: that one's corner tail
     made it read as a speech bubble, and it sat two tiles from the Qur'an's
     open book. A reference work should not look like a chat. */
  book:    <><Rect x="6.3" y="3.4" width="12.2" height="17.2" rx="1.7" /><Path d="M9.4 3.4v17.2" /><Path d="M13.6 3.4v6.6l1.9-1.5 1.9 1.5V3.4" /></>,
  compass: <><Circle cx="12" cy="12" r="8.5" /><Path d="M15.2 8.8 13.4 13.4 8.8 15.2 10.6 10.6 15.2 8.8Z" /></>,
  cap:     <><Path d="M2.5 9.5 12 5l9.5 4.5L12 14 2.5 9.5Z" /><Path d="M6 11.5v4.7c0 1 2.7 2.3 6 2.3s6-1.3 6-2.3v-4.7" /></>,
  rings:   <><Circle cx="9" cy="14" r="5.4" /><Circle cx="15" cy="14" r="5.4" /></>,
  grave:   <><Path d="M6.5 20.5v-8.6a5.5 5.5 0 0 1 11 0v8.6" /><Path d="M3.5 20.5h17" /><Path d="M15 13.64A3.04 3.04 0 0 1 10.96 9.6a3.08 3.08 0 1 0 4.04 4.04Z" /></>,
  hall:    <><Path d="M4 21V9l8-5 8 5v12" /><Path d="M4 21h16" /><Path d="M10 21v-6h4v6" /></>,
  heart:   <Path d="M11.9 20.2S5 15.9 5 10.7a4.4 4.4 0 0 1 6.9-3.6 4.4 4.4 0 0 1 6.9 3.6c0 5.2-6.9 9.5-6.9 9.5Z" />,
  box:     <><Path d="M4.3 11.2h15.4a1 1 0 0 1 1 1v7.3a1 1 0 0 1-1 1H4.3a1 1 0 0 1-1-1v-7.3a1 1 0 0 1 1-1Z" /><Path d="M9.5 15h5" /><Circle cx="12" cy="6" r="2.8" /></>,
  /* AN OPEN HAND AND A FLOATING COIN, the masjid's own idea, replacing a tin
     that read as a battery. Drawn from the side so the palm is unmistakably a
     hand: a circle over a symmetrical curve — which is what the front-on and
     two-handed versions came out as — reads as a face, which is the one thing
     this app may never draw. */
  tin:     <><Circle cx="12.6" cy="6.3" r="2.9" /><Path d="M3.4 14.1 6 11.7a2 2 0 0 1 1.4-.6h3.4a1.3 1.3 0 0 1 0 2.6H8.4" /><Path d="M3.4 14.1l2 2.3a2.6 2.6 0 0 0 2.8.7l9.2-3.4a1.4 1.4 0 0 0-1-2.6l-5.1 1.9" /></>,
  /* A tasbīḥ: nine beads around a loop, the thread, and the tassel bead. */
  beads:   <>{[[12,14.8],[15.34,13.58],[17.12,10.5],[16.5,7],[13.78,4.71],[10.22,4.71],[7.5,7],[6.88,10.5],[8.66,13.58]]
    .map(([x,y],i)=><Circle key={i} cx={x} cy={y} r={0.95} />)}
    <Path d="M12 15.9v1.3" /><Circle cx="12" cy="18.7" r="1.5" /></>,
  /* The three the masjid asked for, drawn from the same paths index.html
     uses so the tile looks the same on both platforms.

     THE KAʿBAH IS A CUBE IN PERSPECTIVE, not a flat square. A square with a
     band on it reads as a box or a filing tray at 23px; the top face and the
     near vertical edge are what make it the Kaʿbah. The masjid picked this
     one out of six. */
  hajj:    <><Path d="M12 2.8 19.2 6.4 12 10 4.8 6.4Z" /><Path d="M4.8 6.4v11.2L12 21.2l7.2-3.6V6.4" /><Path d="M12 10v11.2" /><Path d="M4.8 9.2 12 12.8l7.2-3.6" /></>,
  vids:    <><Rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><Path d="M10 9.3v5.4l4.5-2.7L10 9.3Z" /></>,
  /* The keypad is six FILLED dots, as the website draws it. They name the
     colour because a filled dot cannot inherit the Svg's stroke. */
  zakat:   <><Rect x="5" y="3.5" width="14" height="17" rx="2" /><Path d="M8 7.5h8" />
    {[[8.4, 12], [12, 12], [15.6, 12], [8.4, 15.6], [12, 15.6], [15.6, 15.6]].map(([cx, cy]) =>
      <Circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={0.9} fill={C.brand600} stroke="none" />)}</>,
  whatsapp: <Path fill={C.brand600} stroke="none" d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.23-.64.08-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.91-2.2-.25-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.87 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.7.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.18-1.42-.08-.12-.27-.2-.57-.35M12.05 21.8a9.87 9.87 0 0 1-5.03-1.38l-.36-.22-3.74.99 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.89-9.89 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.89 7c0 5.45-4.44 9.88-9.89 9.88m8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.69 1.45c6.55 0 11.89-5.34 11.89-11.9 0-3.17-1.24-6.16-3.48-8.4Z" />,
});

function TileIcon({ name }) {
  return (
    <Svg width={23} height={23} viewBox="0 0 24 24" fill="none" stroke={C.brand600}
         strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      {GLYPH()[name]}
    </Svg>
  );
}

const TilePressable = Animated.createAnimatedComponent(Pressable);

/* One service tile. It keeps the flex sizing it always had, and adds two
 * things: it rises and fades into place on first paint, staggered down the
 * grid, and it dips to 97% on the house spring when pressed. Both are off
 * under Reduce Motion, where the tile is just there and the press is a plain
 * tap. A component, not a wrapper, so the flexBasis stays on the pressable
 * itself and the grid does not reflow. */
function Tile({ x, i, navigation }) {
  const { t, fs } = useApp();
  const reduce = useReduceMotion();
  const enter = useSharedValue(reduce ? 1 : 0);
  const press = useSharedValue(1);
  useEffect(() => {
    if (reduce) { enter.value = 1; return; }
    enter.value = withDelay(500 + i * 55, withTiming(1, { duration: 480, easing: EASE }));
  }, []);
  const st = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ translateY: (1 - enter.value) * 12 }, { scale: press.value }],
  }));
  return (
    <TilePressable onPress={() => { tap(); x.to ? navigation.navigate(x.to) : open(x.href); }}
      accessibilityRole={x.to ? "button" : "link"}
      onPressIn={() => { if (!reduce) press.value = withSpring(0.97, SPRING); }}
      onPressOut={() => { if (!reduce) press.value = withSpring(1, SPRING); }}
      style={[{ flexBasis: "30.5%", flexGrow: 1, alignItems: "center", gap: 8, backgroundColor: C.card,
                borderWidth: 1, borderColor: C.line, borderRadius: 15, paddingTop: 15, paddingBottom: 13,
                paddingHorizontal: 6, ...SHADOW }, st]}>
      <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: "center",
                     justifyContent: "center", backgroundColor: "rgba(119,33,87,.07)" }}>
        <TileIcon name={x.icon} />
      </View>
      <Text style={{ fontFamily: F.sansSemi, fontSize: fs(11.5), color: C.ink, textAlign: "center" }}>
        {t(x.k, x.t)}</Text>
    </TilePressable>
  );
}

export default function Home({ navigation }) {
  const bar = useTopBar();
  const { t, fs, rtl, homeLayout } = useApp();
  /* "times" leads the home screen with today's five prayer times as a list,
     chosen in System Preferences; "greeting" (the default) opens on the salām
     and the next jamāʿah. Only the top of the screen changes — everything from
     Listen down is the same either way. */
  const timesFirst = homeLayout === "times";
  const [now, setNow] = useState(nowLondon());

  /* Tick on the half minute: the only thing that changes is the countdown, and
   * a per-second timer is a battery cost for nothing. */
  useEffect(() => {
    const id = setInterval(() => setNow(nowLondon()), 30000);
    return () => clearInterval(id);
  }, []);
  const ramCard = ramadanCard(now, allDays(), RAMADAN.recitation);

  /* Re-read when a downloaded year lands. */
  const [ttTick, setTtTick] = useState(0);
  React.useEffect(() => onTimetable(() => setTtTick(n => n + 1)), []);

  const day = dayFor(now);
  const next = nextJamaah(now);
  const friday = now.getDay() === 5;
  /* The rule itself lives in prayer.js, because the Dynamic Island has to say
     the same word as this screen does. */
  const friJum = isJumuah(next, now);

  const gap = (() => {
    if (!next || next.tomorrow) return 0;
    const [bh, bm] = next.begins.split(":").map(Number);
    const [jh, jm] = next.at.split(":").map(Number);
    const total = (jh * 60 + jm) - (bh * 60 + bm);
    return total > 0 ? Math.max(0, Math.min(1, 1 - next.minutesAway / total)) : 0;
  })();

  const countdown = (() => {
    if (!next) return "—";
    const h = Math.floor(next.minutesAway / 60), m = next.minutesAway % 60;
    return h > 0
      ? t("count.hours_minutes", "in {h}h {m}m").replace("{h}", h).replace("{m}", String(m).padStart(2, "0"))
      : t("count.minutes", "in {m} min").replace("{m}", m);
  })();

  return (
    <Screen pad={false} topColor={C.brand900} onScroll={bar.onScroll} scrollEventThrottle={bar.scrollEventThrottle}>
      {/* ---- hero ------------------------------------------------------- */}
      {/* TWO gradients, as the website has them, not one spread over both.
          .topbar runs brand-900 to brand-800 over its own height; .hero then
          STARTS AGAIN at brand-800 and runs down to brand-900. Merging them
          into a single 900-800-900 meant the top of the hero was still near
          brand-900 where the site is already at brand-800 — measurably
          #400c2d against the website's #491034 — which also made the girih
          stand out, because it was being drawn on a darker ground. */}
      <LinearGradient onLayout={bar.onLayout} colors={[C.brand900, C.brand800]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
        style={{ alignSelf: "stretch" }}>
        {/* No onBell override. Home used to pass its own, pointing at
            NoticesTab, and when that tab was renamed to EventsTab the
            override went on calling a route that no longer existed — so the
            bell on the one screen everybody opens first did nothing at all,
            silently. TopBar's own default is the single rule now. */}
        <TopBar navigation={navigation} />
      </LinearGradient>
      <LinearGradient colors={[C.brand800, C.brand900]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
        /* The website's own hero box: padding 26px 22px 30px. The top 26 was
           missing here, and overflow:hidden is right above it — it is what
           clips the girih — so the salām's line box began exactly at the clip
           and the fatḥa, shadda and sukūn above the letters were sliced off.
           Arabic diacritics sit higher than any Latin ascender, so this is the
           one place where a missing top padding shows as damaged text rather
           than as tight spacing. */
        style={{ paddingTop: 26, paddingBottom: 30, overflow: "hidden",
                 alignItems: rtl ? "flex-end" : "flex-start" }}>
        <Girih style={{ right: -46, top: -40 }} size={230} />

        <View style={{ paddingHorizontal: 22, alignSelf: "stretch",
                       alignItems: rtl ? "flex-end" : "flex-start" }}>
        {/* The FULL salām, Arabic alone, as the web app sets it.
            It was the short form on one line beside a transliteration. Two
            things changed together: the masjid asked for the whole greeting,
            and the line beside it went. That line was never an English
            TRANSLATION — nothing told the reader what the words mean — and in
            Arabic and Urdu the pack rendered it back into Arabic script, so
            those readers met the same greeting twice, once vocalised and once
            not.
            ONE RUN OF TEXT, at the size it always had, wrapping wherever the
            width puts it. An earlier version split it after ʿalaykum to
            balance the two lines; the masjid wants it whole, so the break
            belongs to the layout again.

            LINE HEIGHT IS 42 AND MUST STAY THERE. It was cut to 35 on the
            reasoning that 42 was only room for one line's descenders and made
            too big a gap between two. That was wrong, and it shipped: on a
            phone the ḍamma and shadda above السَّلَامُ came out sliced off
            along the top edge. Fully vocalised Arabic carries its marks far
            higher than any Latin ascender, so 42 was never slack — it is the
            headroom those marks need.

            WHERE IT BITES IS NOT EVERY DEVICE, which is the trap. The smoke
            run's Android emulator, at the default font scale, drew the marks
            at 35 with 107 clear rows above them — no clipping at all. The
            fault appeared on a real handset. So the clipping depends on the
            platform's text engine and the reader's own font-size setting, and
            a single clean screenshot proves nothing about the rest.

            42 is not a guess at a safe number: it is the value the SHORT
            greeting carried, at this same fs(23), through every release the
            app has shipped — the same shadda, the same ḍamma, the same face —
            without one report of a clipped mark. 35 is the only value that
            has ever cut them.

            The react-native-web export cannot answer this question either
            way, because CSS lets text overflow its line box rather than
            cutting it. It is the right place to see that a screen builds and
            renders; it is the wrong place to trust vertical metrics.

            If the greeting wraps on a narrow phone the two lines sit further
            apart than they strictly need to. That is the price, and a clipped
            greeting is not. */}
        {/* The salām settles in on open — a short fade and rise, ending exactly
            where it sits now, so the diacritics are never pushed above the
            clip. Still under Reduce Motion. */}
        {/* The full salām, Arabic alone. It leads the greeting-first home at
            full size; on the times-first home it sits a little smaller just
            above the date, so the greeting is never lost — the prayer list
            still leads below it. The line height stays generous (≈1.8×) in
            both sizes, because fully vocalised Arabic carries its marks far
            higher than any Latin ascender and the hero clips its overflow. */}
        <Appear rise={8} duration={560}>
          <Text accessibilityLanguage="ar" style={{ fontFamily: F.arabic,
                         fontSize: fs(timesFirst ? 20 : 23), lineHeight: fs(timesFirst ? 36 : 42),
                         color: C.goldBright, writingDirection: "rtl" }}>
            السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ وَبَرَكَاتُهُ</Text>
        </Appear>

        <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 7,
                       borderWidth: 1, borderColor: "rgba(243,239,227,.18)", borderRadius: R.pill,
                       paddingHorizontal: 12, paddingVertical: 6, marginTop: 12 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.goldBright }} />
          <Text style={{ fontFamily: F.sans, fontSize: fs(12), color: "#D0BFCA" }}>
            {/* The Gregorian date is `now`'s; the Hijri date comes from
                hijriNow(), which rolls to the next day once Maghrib has entered
                — the Islamic day turns over at sunset, not midnight. */}
            {shortDate(t, now)}{(h => h ? ` · ${hijri(t, h)}` : "")(hijriNow(now))}</Text>
        </View>

        {/* The Ramadan card no longer lives here, under the date — it sits with
            Listen Live below, the slim gold-on-plum pill the masjid asked for,
            so Prayer Times keeps the top of the home to itself. See RamadanCard
            just above the Listen hairline. */}

        {/* The big next-jamāʿah countdown belongs to the greeting-first home.
            In the times-first home the next prayer is the highlighted row at
            the top of the list, so this block steps aside there. */}
        {!timesFirst && (next ? (
          <Appear delay={240} rise={10} duration={560} style={{ alignSelf: "stretch", alignItems: rtl ? "flex-end" : "flex-start" }}>
            <Text style={{ fontFamily: F.sansSemi, fontSize: fs(11), letterSpacing: 1.5,
                           color: C.goldBright, marginTop: 20, textTransform: "uppercase" }}>
              {t("app.next_jama_ah", "Next Jamāʿah")}</Text>
            <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "baseline", gap: 10, marginTop: 2 }}>
              <Text style={{ fontFamily: F.display, fontSize: fs(29), color: C.cream }}>
                {friJum ? t("prayer.jumuah", "Jumuʿah") : t(`prayer.${next.key}`, NAMES[next.key].en)}</Text>
              <Text accessibilityLanguage="ar" style={{ fontFamily: F.arabic, fontSize: fs(22), color: C.cream }}>
                {friJum ? "الجمعة" : NAMES[next.key].ar}</Text>
            </View>
            <Text style={{ fontFamily: F.sansSemi, fontSize: fs(50), color: "#fff", marginTop: 2 }}>
              {pretty(next.at)}</Text>

            <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 12,
                           marginTop: 10, flexWrap: "wrap" }}>
              <View style={{ borderWidth: 1, borderColor: "rgba(220,187,99,.45)", borderRadius: R.pill,
                             paddingHorizontal: 13, paddingVertical: 6 }}>
                <Text style={{ fontFamily: F.sansSemi, fontSize: fs(13), color: C.goldBright }}>{countdown}</Text>
              </View>
              <Rich style={{ fontFamily: F.sans, fontSize: fs(13), color: "#D0BFCA" }}>
                {t("times.beginning_time", "Beginning time *{t}*").replace("{t}", pretty(next.begins)) +
                 (next.tomorrow ? ` · ${t("times.tomorrow", "tomorrow")}` : "")}
              </Rich>
            </View>

            {/* The progress toward the next jamāʿah draws itself in from the
                left as the hero settles. */}
            <View style={{ alignSelf: "stretch", marginTop: 16 }}>
              <GrowBar frac={gap} color={C.goldBright} delay={620} />
            </View>
          </Appear>
        ) : (
          <Text style={{ fontFamily: F.sans, fontSize: fs(14), color: "#D0BFCA", marginTop: 20 }}>
            {t("times.no_further_dates", "The loaded timetable has no further dates.")}</Text>
        ))}

        {/* The Friday call, inside the hero exactly as the web app has it. */}
        {friday && (
          <View style={{ alignSelf: "stretch", marginTop: 18, borderRadius: R.card, padding: 15,
                         backgroundColor: "rgba(220,187,99,.12)", borderWidth: 1,
                         borderColor: "rgba(220,187,99,.3)", alignItems: "center", gap: 5 }}>
            <Text accessibilityLanguage="ar" style={{ fontFamily: F.arabic, fontSize: fs(17), lineHeight: fs(32), color: C.goldBright,
                           textAlign: "center", writingDirection: "rtl" }}>
              خَيْرُ يَوْمٍ طَلَعَتْ عَلَيْهِ الشَّمْسُ يَوْمُ الْجُمُعَةِ</Text>
            <Text style={{ fontFamily: F.sans, fontSize: fs(13), lineHeight: fs(21), color: C.cream,
                           textAlign: "center" }}>
              {t("app.the_best_day_on_which", "“The best day on which the sun has risen is Friday.”")}</Text>
            <Text style={{ fontFamily: F.sans, fontSize: fs(11), color: "rgba(243,239,227,.6)" }}>
              {t("app.sahih_muslim_854", "Ṣaḥīḥ Muslim 854")}</Text>
            {/* FRIDAY PAY, NOT THE NEW BUILD. This used to push NewBuild — the
                appeal's four fixed tiers, all one-off — under a button that
                reads "Give this Jumuʿah". Friday Pay is the weekly Jumuʿah
                gift, anchored to the next Friday by the Worker, and it is
                what the card is for. The fund changes with it: Friday Pay
                takes general, sadaqah or lillah and has no newbuild
                designation, so this lands on the general fund unless the
                donor picks another. The new-build appeal keeps its own row
                in Donate and its button in About. */}
            <Pressable onPress={() => { tap(); navigation.navigate("Giving", { freq: "friday" }); }}
              accessibilityRole="button"
              style={({ pressed }) => ({ marginTop: 8, borderRadius: R.pill, backgroundColor: C.goldBright,
                                         paddingHorizontal: 20, paddingVertical: 11,
                                         opacity: pressed ? 0.88 : 1 })}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: fs(14), color: C.brand900 }}>
                {t("app.give_this_jumu_ah", "Give this Jumuʿah")}</Text>
            </Pressable>
            <Text style={{ fontFamily: F.sans, fontSize: fs(11.5), color: "rgba(243,239,227,.66)", marginTop: 2 }}>
              {t("app.a_weekly_gift_taken_every", "A weekly gift, taken every Jumuʿah")}</Text>
          </View>)}
        </View>
      </LinearGradient>

      <View style={{ paddingHorizontal: 16 }}>
        {/* ---- Today ---------------------------------------------------- */}
        <SecH t={t} fs={fs} rtl={rtl} title={t("home.today", "Today")}
              tag={t("home.beginning_jamaah", "Beginning & jamāʿah")} />
        {/* GREETING-FIRST draws today's times as the compact five-column strip
            the website has. TIMES-FIRST draws them as the vertical agenda just
            below, built from the same `day`, so the two can never disagree
            about which day they are showing. */}
        {!timesFirst && !!day && (
          <View style={{ flexDirection: "row", backgroundColor: C.card, borderRadius: R.card, borderWidth: 1,
                         ...SHADOW,
                         borderColor: C.line, overflow: "hidden" }}>
            {ORDER.map((k, i) => {
              const isNext = next && k === next.key && !next.tomorrow;
              return (
                <View key={k} style={{ flex: 1, alignItems: "center", paddingVertical: 13,
                                       borderLeftWidth: i ? 1 : 0, borderLeftColor: C.line,
                                       /* .pcol[data-next="1"] on the website is plum at 7%,
                                          not gold at 10%. Gold reads as a warm cream panel
                                          and makes the strip look like it is marking
                                          something else entirely. */
                                       backgroundColor: isNext ? "rgba(119,33,87,.07)" : "transparent" }}>
                  {/* Five glyphs, not one sun and a moon — see src/prayer-icons.jsx,
                     which the website shares a check with so the two cannot drift. */}
                  <PrayerIcon k={k} size={15} color={C.gold} />
                  <Text style={{ fontFamily: F.sans, fontSize: fs(10.5), color: C.muted, marginTop: 5 }}>
                    {(n => t(`prayer.${n.k}`, n.en))(nameFor(k, now))}</Text>
                  <Text style={{ fontFamily: F.sansSemi, fontSize: fs(14), color: C.ink, marginTop: 3 }}>
                    {pretty(day.begins[k]).replace(/ (am|pm)$/, "")}</Text>
                  <View style={{ backgroundColor: "rgba(119,33,87,.09)", borderRadius: R.pill,
                                 paddingHorizontal: 7, paddingVertical: 2, marginTop: 5 }}>
                    <Text style={{ fontFamily: F.sansSemi, fontSize: fs(10.5), color: C.brand600 }}>
                      {pretty(day.jamaat[k]).replace(/ (am|pm)$/, "")}</Text>
                  </View>
                </View>);
            })}
          </View>)}

        {/* TIMES-FIRST: the same five prayers as a vertical agenda, with the
            next one raised into a highlighted row carrying the countdown the
            greeting-first hero shows at the top. Style B of the two the
            committee compared; the website offers the same list. */}
        {timesFirst && !!day && (
          <TimesAgenda t={t} fs={fs} rtl={rtl} day={day} next={next}
                       friJum={friJum} countdown={countdown} now={now} gap={gap} />)}

        {/* SUNRISE GOES UNDER THE STRIP, NOT IN IT. It is not a prayer and has
            no jamāʿah, so a sixth column would promise a beginning and a
            jamāʿah and leave the second half empty. What a reader wants from
            sunrise is when Fajr stops, and that is a sentence rather than a
            column. Drawn from the same `day` the strip was, so the two cannot
            disagree about which day they are showing. */}
        {!!day && !!day.begins.sunrise && (
          <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center",
                         justifyContent: "center", gap: 7, marginTop: 9,
                         paddingVertical: 7, paddingHorizontal: 10, borderRadius: 10,
                         backgroundColor: C.tintGold, borderWidth: 1, borderColor: "rgba(198,162,76,.28)" }}>
            <PrayerIcon k="sunrise" size={14} color={C.gold} />
            <Text style={{ fontFamily: F.sansSemi, fontSize: fs(12), color: C.ink }}>
              {t("prayer.sunrise", "Sunrise")} {pretty(day.begins.sunrise).replace(/ (am|pm)$/, "")}</Text>
            <Text style={{ fontFamily: F.sans, fontSize: fs(12), color: C.muted }}>
              — {t("home.fajr_ends", "Fajr ends")}</Text>
          </View>)}

        {/* WHEN THERE ARE NO TIMES FOR TODAY, SAY SO. The timetable runs a
            year at a time, and on the first morning of a year the masjid has
            not published yet this card simply was not drawn — the prayer
            times vanished off the home screen with no word of explanation,
            which is the one thing this app must never do silently. Prayer
            Times has said it all along; Home did not. */}
        {!day && (
          <View style={{ backgroundColor: C.card, borderRadius: R.card, borderWidth: 1,
                         borderColor: C.line, padding: 15, ...SHADOW }}>
            <Text style={{ fontFamily: F.sans, fontSize: fs(13.5), lineHeight: fs(21),
                           color: C.muted, textAlign: rtl ? "right" : "left" }}>
              {t("times.off_timetable", "That date is outside the published timetable.")}</Text>
            <Text style={{ fontFamily: F.sans, fontSize: fs(13.5), lineHeight: fs(21),
                           color: C.muted, marginTop: 7, textAlign: rtl ? "right" : "left" }}>
              {t("home.times_coming", "The masjid publishes one year at a time. Times appear here as soon as the new timetable is out — please check at the masjid meanwhile.")}</Text>
          </View>)}

        <Press onPress={() => { tap(); navigation.navigate("Timetable"); }}
          accessibilityRole="button"
          /* 11px of padding on a 13px line is a 35pt target, under the 44 both
             platforms ask for. hitSlop grows what the finger hits without
             moving the link away from the figures it sits under. */
          hitSlop={{ top: 5, bottom: 5, left: 12, right: 12 }}
          style={{ alignSelf: rtl ? "flex-start" : "flex-end", paddingVertical: 11, paddingHorizontal: 4,
                   flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 4 }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: fs(13), color: C.brand600 }}>
            {t("home.full_timetable", "Full timetable ›").replace(/\s*›\s*$/, "")}</Text>
          <Ionicons name={rtl ? "chevron-back" : "chevron-forward"} size={14} color={C.brand600} />
        </Press>

        {/* ---- Ramadan at Taiyabah ---------------------------------------
            The seasonal card the masjid asked for: quick access straight to
            the Ramadan screen, shown only in its window and never otherwise.
            ramadanCard() (ramadan.js) decides the state off the timetable and
            the section's own gate, so the three faces here are only a reading
            of that one decision:

              • teaser — a fortnight out, a non-tappable pill naming the day
                         the section opens (Shab-e-Barāt). A banner, not a
                         button, so the gold "Opens …" chip stands in for the
                         chevron to say as much.
              • open   — on Shab-e-Barāt it turns tappable, chevron and all,
                         the same moment the section itself opens.
              • day    — inside the month it carries tonight's night in the
                         medallion, counted out of the timetable, never "of N".

            It wears Listen Live's exact chrome — the same plum gradient, the
            same 40px gold-wash tile, the same 15/15 — because the masjid asked
            for a pill "about the size of Listen Live", and sharing the chrome
            is how the two read as the same height rather than merely close. */}
        {ramCard.show && (() => {
          const tappable = ramCard.mode !== "teaser";
          const od = ramCard.opensIso
            ? (p => new Date(p[0], p[1] - 1, p[2]))(ramCard.opensIso.split("-").map(Number))
            : null;
          /* On the teaser the subtitle carries the moon-sighting caveat, the
             same pairing the website's home band makes (the open day is itself
             subject to sighting), and the same key the website declares there —
             so the two homes stay in step and the pill stays one line tall. */
          const sub = ramCard.mode === "teaser"
            ? t("app.subject_to_moon_sighting", "Subject to moon sighting")
            : ramCard.mode === "day" && ramCard.lastTen
              ? t("ramadan.the_last_ten_nights", "The last ten nights")
              : t("ramadan.card_sub", "Taraweeh, iʿtikāf and the nightly khatm");
          const inner = (
            <LinearGradient colors={[C.brand800, C.plumFill]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.2 }}
              style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 13,
                       paddingHorizontal: 15, paddingVertical: 15, overflow: "hidden" }}>
              <View style={{ width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center",
                             backgroundColor: "rgba(220,187,99,.18)" }}>
                {/* Crescent and a single sparkle, drawn inline — a new Ionicon
                    glyph would not be in the subsetted font and check-icons
                    would fail it. No xmlns, which the https-link test reads as
                    a stray http link. */}
                <Svg width={22} height={22} viewBox="0 0 24 24">
                  <Path d="M20.6 15.4A8.5 8.5 0 1 1 10.9 3.1a6.7 6.7 0 1 0 9.7 12.3Z" fill={C.goldBright} />
                  <Path d="M18.4 2.8l.78 2.2 2.2.78-2.2.78-.78 2.2-.78-2.2-2.2-.78 2.2-.78z" fill={C.gold} />
                </Svg>
              </View>
              <View style={{ flex: 1 }}>
                {/* One line always, and the masjid's name never clipped: on a
                    narrow phone, with the chip or the medallion taking the
                    right, the title shrinks a touch rather than becoming
                    "Rama…". adjustsFontSizeToFit is a no-op on the web export,
                    which has more width anyway. */}
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}
                      style={{ fontFamily: F.display, fontSize: fs(15.5), color: C.cream,
                               textAlign: rtl ? "right" : "left" }}>
                  {t("ramadan.ramadan_at_taiyabah", "Ramadan at Taiyabah")}</Text>
                <Text numberOfLines={1} style={{ fontFamily: F.sans, fontSize: fs(12), marginTop: 2,
                               color: "rgba(243,239,227,.7)", textAlign: rtl ? "right" : "left" }}>
                  {sub}</Text>
              </View>
              {ramCard.mode === "teaser" ? (
                <View style={{ borderWidth: 1, borderColor: "rgba(220,187,99,.5)", borderRadius: R.pill,
                               paddingHorizontal: 10, paddingVertical: 5 }}>
                  <Text style={{ fontFamily: F.sansSemi, fontSize: fs(11), color: C.goldBright }}>
                    {t("ramadan.opens_on", "Opens {d}").replace("{d}", od ? shortDate(t, od) : "")}</Text>
                </View>
              ) : ramCard.mode === "day" ? (
                <View style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 1.5,
                               borderColor: "rgba(220,187,99,.55)", backgroundColor: "rgba(220,187,99,.1)",
                               alignItems: "center", justifyContent: "center" }}
                      accessibilityLabel={t("ramadan.night_n", "Night {n}").replace("{n}", String(ramCard.day))}>
                  <Text style={{ fontFamily: F.sansBold, fontSize: fs(7.5), letterSpacing: 1,
                                 color: "rgba(243,239,227,.7)", marginBottom: -1 }}>
                    {t("ramadan.day_upper", "DAY")}</Text>
                  <Text style={{ fontFamily: F.display, fontSize: fs(18), color: C.goldBright, marginTop: -1 }}>
                    {ramCard.day}</Text>
                </View>
              ) : (
                <Ionicons name={rtl ? "chevron-back" : "chevron-forward"} size={18} color={C.goldBright} />
              )}
            </LinearGradient>
          );
          return (
            <View>
              <View style={{ height: 1, backgroundColor: C.line,
                             marginTop: 12, marginBottom: 12, marginHorizontal: 4 }} />
              {tappable ? (
                <Press onPress={() => { tap(); navigation.navigate("Ramadan"); }}
                  accessibilityRole="button"
                  accessibilityLabel={t("ramadan.ramadan_at_taiyabah", "Ramadan at Taiyabah")}
                  style={{ borderRadius: R.card, overflow: "hidden" }}>
                  {inner}
                </Press>
              ) : (
                <View style={{ borderRadius: R.card, overflow: "hidden" }}>{inner}</View>
              )}
            </View>
          );
        })()}

        {/* ---- Listen, and the appeal under it ---------------------------
            NO HEADING OVER THESE TWO, A RULE INSTEAD. "Listen" laboured a
            single banner whose own first line reads LISTEN LIVE, so it spent
            a line of the home screen repeating the button beneath it; and
            with the appeal beside it, one heading would have to cover both a
            radio stream and a building fund, which is vaguer than no heading
            at all. So the pair gets the heading's hairline without the
            heading's word, and the Services heading's own rule closes the
            group underneath.

            The same hairline SecH draws (1px of C.line), inset the same 4, so
            the breaker and the heading read as one device.

            EQUAL AIR EITHER SIDE, 12 and 12. It first took SecH's own rhythm,
            which put 26 above the rule and 12 under it, and that reads as a
            hole above the line rather than as a divider between two things. A
            rule is not a heading: a heading is a thing with space around it, a
            rule IS the space, so it wants the same gap on both sides. The
            website measures the same 12 and 12 — index.html's .brk, where the
            wrap carries .tight to give up the padding this margin cannot. */}
        <View style={{ height: 1, backgroundColor: C.line,
                       marginTop: 12, marginBottom: 12, marginHorizontal: 4 }} />
        <Press onPress={() => { tap(); navigation.navigate("Live"); }}
          accessibilityRole="button"
          style={{ borderRadius: R.card, overflow: "hidden" }}>
          {/* .lbanner: linear-gradient(100deg, brand-800, brand-600) — across,
              and ending on the BRIGHTER plum. This had it backwards and on the
              wrong two colours. */}
          <LinearGradient colors={[C.brand800, C.plumFill]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.2 }}
            style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 13,
                     paddingHorizontal: 15, paddingVertical: 15, overflow: "hidden" }}>
            <View style={{ width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center",
                           backgroundColor: "rgba(220,187,99,.18)" }}>
              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={C.goldBright}
                   strokeWidth={1.9} strokeLinecap="round">
                <Path d="M12 3v18" /><Path d="M8 7v10" /><Path d="M16 7v10" /><Path d="M4 10v4" /><Path d="M20 10v4" />
              </Svg>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: fs(13.5), letterSpacing: 1.3,
                             textTransform: "uppercase", color: C.cream,
                             textAlign: rtl ? "right" : "left" }}>
                {t("home.listen_live", "Listen live")}</Text>
              <Text style={{ fontFamily: F.sans, fontSize: fs(12), color: "rgba(243,239,227,.7)", marginTop: 2,
                             textAlign: rtl ? "right" : "left" }}>
                {t("home.tune_in_to_taiyabah", "Tune in to Taiyabah Masjid")}</Text>
            </View>
            {/* the little equaliser the web banner carries */}
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 2, height: 26, opacity: 0.55 }}>
              {[7, 13, 20, 11, 25, 16, 9, 22, 14, 6, 18, 11].map((h, i) => (
                <View key={i} style={{ width: 2.5, height: h, borderRadius: 2, backgroundColor: C.goldBright }} />))}
            </View>
            <Ionicons name={rtl ? "chevron-back" : "chevron-forward"} size={18} color={C.goldBright} />
          </LinearGradient>
        </Press>

        {/* ---- the new build appeal --------------------------------------
            The masjid asked for a donate call on the home screen and picked
            this out of six. The twin of index.html's .nbcta — read that
            stylesheet comment before changing either, because they are meant
            to stay the same card.

            THE GRADIENT IS HARDCODED rather than themed: a donate call that
            goes pale in dark mode stops being a donate call. The gold star
            and the disc do follow the theme, exactly as the website's do.

            THE THREE AMOUNTS ARE THE THREE STRIPE LINKS THE MASJID HAS —
            Bronze, Silver and Gold on the appeal screen, the same Payment
            Links with the same client_reference_id=newbuild, without which
            the webhook cannot account for the money. There is no £25 or £50
            pill because no such link exists, and a pill reading £50 that
            opened a £250 checkout would be a lie. When the masjid creates
            smaller tiers they go here and in index.html, nowhere else. */}
        <View style={{ marginTop: 10, borderRadius: 16, overflow: "hidden" }}>
          <LinearGradient colors={["#2A0C1E", "#3C0B2A", "#1B0613"]} locations={[0, 0.58, 1]}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={{ paddingHorizontal: 14, paddingVertical: 13 }}>
            {/* the same sixteen-point girih the footer and the appeal use,
                bled off the top-right corner at a tenth of its opacity */}
            <View style={{ position: "absolute", right: -34, top: -40, width: 140, height: 140,
                           opacity: 0.1 }} pointerEvents="none">
              <Svg width={140} height={140} viewBox="0 0 100 100">
                <Polygon fill={C.gold} points="50,2 57.3,32.4 83.9,16.1 67.6,42.7 98,50 67.6,57.3 83.9,83.9 57.3,67.6 50,98 42.7,67.6 16.1,83.9 32.4,57.3 2,50 32.4,42.7 16.1,16.1 42.7,32.4" />
              </Svg>
            </View>

            {/* The headline is tappable as well as the disc. It is the biggest
                thing on the card and tapping it to no effect would read as
                broken. */}
            <Press onPress={() => { tap(); navigation.navigate("NewBuild"); }}
              accessibilityRole="button"
              style={{ alignSelf: "stretch" }}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: fs(9.5), letterSpacing: 1.3,
                             textTransform: "uppercase", color: "#E8CC80",
                             textAlign: rtl ? "right" : "left" }}>
                {t("home.the_new_masjid_phase", "The new masjid · Phase 3.3")}</Text>
              <Text style={{ fontFamily: F.display, fontSize: fs(17), lineHeight: fs(21),
                             color: "#F3EFE3", marginTop: 4,
                             textAlign: rtl ? "right" : "left" }}>
                {t("home.build_a_house_in_paradise", "Build a house in Paradise")}</Text>
            </Press>

            <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center",
                           gap: 7, marginTop: 11 }}>
              {NB_TIERS.map(x => (
                <Press key={x.amt} onPress={() => { tap(); open(x.href); }}
                  /* "link" rather than "button": this leaves the app for
                     Stripe's own checkout, and a screen reader says so. */
                  accessibilityRole="link"
                  accessibilityLabel={t(x.a11y, `Donate ${x.amt} to the new build`)}
                  style={{ flex: 1, minWidth: 0, paddingVertical: 9, paddingHorizontal: 2,
                           borderRadius: 10, borderWidth: 1, borderColor: "rgba(220,187,99,.5)",
                           backgroundColor: "rgba(220,187,99,.1)" }}>
                  <Text numberOfLines={1} style={{ fontFamily: F.sansSemi, fontSize: fs(12.5),
                                                   color: "#E8CC80", textAlign: "center" }}>
                    {x.amt}</Text>
                </Press>))}
              <Press onPress={() => { tap(); navigation.navigate("NewBuild"); }}
                accessibilityRole="button"
                accessibilityLabel={t("a11y.give_another_amount", "Give another amount")}
                style={{ width: 38, height: 38, borderRadius: 19, overflow: "hidden" }}>
                <LinearGradient colors={["#E8CC80", C.gold]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                  style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name={rtl ? "arrow-back" : "arrow-forward"} size={18} color="#3C0B2A" />
                </LinearGradient>
              </Press>
            </View>
          </LinearGradient>
        </View>

        {/* ---- Services -------------------------------------------------- */}
        <SecH t={t} fs={fs} rtl={rtl} title={t("home.services", "Quick Links")} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {/* "link" vs "button" (inside Tile) is not decoration: a screen reader
             says "link" for something that leaves the app, which Join WhatsApp
             does — worth the warning before you tap it. */}
          {TILES.map((x, i) => <Tile key={x.k} x={x} i={i} navigation={navigation} />)}
        </View>

        {/* No credit: the home screen closes on the masjid. "Powered by
            MasjidOne" moved to the footer of More. */}
        <PageFoot credit={false} />

      </View>
    </Screen>
  );
}

/* The times-first home's prayer agenda.
 *
 * The same five prayers the greeting-first home shows in its compact strip,
 * laid out instead as a vertical list so each one is a line of its own — which
 * is what the members who asked for this layout wanted, and the pattern a
 * dedicated prayer app uses. The next jamāʿah is raised into a highlighted
 * plum row that carries the countdown the greeting-first hero shows at the top,
 * so nothing the other layout tells you is lost. Built from the same `day`, so
 * the figures cannot disagree with the strip; the website carries the twin. */
function AgendaRow({ t, fs, rtl, k, name, ar, begins, jamaah, isNext, countdown, gap }) {
  const dir = rtl ? "row-reverse" : "row";
  const begT = pretty(begins).replace(/ (am|pm)$/, "");
  const jamT = pretty(jamaah).replace(/ (am|pm)$/, "");

  /* BOTH times, each under its own label — the beginning and the jamāʿah, the
     two the "Beginning & jamāʿah" header names — so there is no doubt which
     figure is which. Jamāʿah leads, since it is the one people act on. Uses the
     masjid's own words for the labels (times.beginning, times.jamaah), already
     translated in every pack. */
  const times = onDark => (
    <View style={{ alignItems: rtl ? "flex-start" : "flex-end", gap: 4 }}>
      <View style={{ flexDirection: dir, alignItems: "baseline", gap: 6 }}>
        <Text style={{ fontFamily: F.sans, fontSize: fs(9.5), letterSpacing: 0.4, textTransform: "uppercase",
                       color: onDark ? C.goldBright : C.muted }}>{t("times.jamaah", "Jamāʿah")}</Text>
        <Text style={{ fontFamily: F.sansSemi, fontSize: fs(isNext ? 20 : 17),
                       color: onDark ? "#fff" : C.ink }}>{jamT}</Text>
      </View>
      <View style={{ flexDirection: dir, alignItems: "baseline", gap: 6 }}>
        <Text style={{ fontFamily: F.sans, fontSize: fs(9.5), letterSpacing: 0.4, textTransform: "uppercase",
                       color: onDark ? "rgba(220,187,99,.8)" : C.muted }}>{t("times.beginning", "Beginning")}</Text>
        <Text style={{ fontFamily: F.sans, fontSize: fs(13),
                       color: onDark ? "rgba(243,239,227,.85)" : C.ink }}>{begT}</Text>
      </View>
    </View>
  );

  if (isNext) {
    return (
      <View style={{ borderRadius: R.card, overflow: "hidden" }}>
        <LinearGradient colors={[C.brand800, C.brand900]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.4 }}
          style={{ gap: 11, paddingVertical: 14, paddingHorizontal: 14 }}>
          <View style={{ flexDirection: dir, alignItems: "center", gap: 12 }}>
            <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center",
                           backgroundColor: "rgba(220,187,99,.18)" }}>
              <PrayerIcon k={k} size={17} color={C.goldBright} />
            </View>
            <View style={{ flex: 1, minWidth: 0, alignItems: rtl ? "flex-end" : "flex-start" }}>
              <View style={{ flexDirection: dir, alignItems: "baseline", gap: 7 }}>
                <Text style={{ fontFamily: F.display, fontSize: fs(16.5), color: C.cream }}>{name}</Text>
                <Text accessibilityLanguage="ar" style={{ fontFamily: F.arabic, fontSize: fs(15), color: C.cream }}>{ar}</Text>
              </View>
              <Text style={{ fontFamily: F.sansSemi, fontSize: fs(11.5), color: C.goldBright, marginTop: 2 }}>
                {t("app.next_jama_ah", "Next Jamāʿah") + " · " + countdown}</Text>
            </View>
            {times(true)}
          </View>
          {/* The thin time-remaining bar the greeting-first hero carries, the
              same `gap` fraction, so the agenda's next row fills toward the
              jamāʿah exactly as the hero does. Only once begins has passed —
              before that there is no elapsed time to show. */}
          {gap > 0 && <GrowBar frac={gap} color={C.goldBright} delay={420} />}
        </LinearGradient>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: dir, alignItems: "center", gap: 12, backgroundColor: C.card,
                   borderRadius: R.card, borderWidth: 1, borderColor: C.line,
                   paddingVertical: 11, paddingHorizontal: 13, ...SHADOW }}>
      <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center",
                     backgroundColor: C.tintPlum }}>
        <PrayerIcon k={k} size={16} color={C.gold} />
      </View>
      <View style={{ flex: 1, minWidth: 0, alignItems: rtl ? "flex-end" : "flex-start" }}>
        <View style={{ flexDirection: dir, alignItems: "baseline", gap: 7 }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: fs(14.5), color: C.ink }}>{name}</Text>
          <Text accessibilityLanguage="ar" style={{ fontFamily: F.arabic, fontSize: fs(13.5), color: C.brand600 }}>{ar}</Text>
        </View>
      </View>
      {times(false)}
    </View>
  );
}

function TimesAgenda({ t, fs, rtl, day, next, friJum, countdown, now, gap }) {
  return (
    <Appear rise={8} duration={520}>
      <View style={{ gap: 8 }}>
        {ORDER.map(k => {
          const isNext = !!next && k === next.key && !next.tomorrow;
          const label = isNext && friJum
            ? { en: t("prayer.jumuah", "Jumuʿah"), ar: "الجمعة" }
            : (n => ({ en: t(`prayer.${n.k}`, n.en), ar: NAMES[k].ar }))(nameFor(k, now));
          return (
            <AgendaRow key={k} t={t} fs={fs} rtl={rtl} k={k}
                       name={label.en} ar={label.ar}
                       begins={day.begins[k]} jamaah={day.jamaat[k]}
                       isNext={isNext} countdown={countdown} gap={gap} />);
        })}
      </View>
    </Appear>
  );
}

/* The web app's section heading: a title, a rule across the rest of the line,
 * and sometimes a tag on the end. */
function SecH({ t, fs, rtl, title, tag }) {
  return (
    <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 10,
                   marginTop: 22, marginBottom: 11 }}>
      <Text style={{ fontFamily: F.display, fontSize: fs(19), color: C.ink }}>{title}</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
      {!!tag && <Text style={{ fontFamily: F.sans, fontSize: fs(11.5), color: C.muted }}>{tag}</Text>}
    </View>
  );
}

const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
