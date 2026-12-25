/* The menu.
 *
 * This is the web app's drawer, row for row: the same five groups in the same
 * order, the same sixteen rows, every one of which goes somewhere, the same
 * social strip, and the footer that now carries the credit. Anything the
 * web app reaches from a tile or a sheet is reached the same way here.
 *
 * ONE ROW IS NOT ON THE WEBSITE: Help. It is here on purpose and it is the only
 * such row, so it is written down rather than left to be discovered. Most of
 * what goes wrong with a phone app cannot go wrong in a browser — Android stops
 * the app in the background, a permission is refused once and never offered
 * again, a compass is thrown off by a magnetic case — and a help page written
 * for the website could not answer any of it. If the website ever grows the
 * same section, these should be reconciled rather than both left to drift.
 *
 * What changed is the mechanism, not the map: it is a screen rather than a
 * drawer, so every row pushes and the platform gives it the slide and the
 * swipe-back.
 */
import React from "react";
import { View, Text } from "react-native";
import Svg, { Path, Circle, Rect, SvgXml } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import { C, F, R } from "../theme";
import { useApp } from "../store";
import { LinearGradient } from "expo-linear-gradient";
import { Screen, Press, TopBar, open, tap, ExtArrow } from "../ui";
import { useTopBar } from "../barstyle";
import DRAWER from "../data/drawer.json";

/* Each drawer row's own drawing, lifted from the website by
 * scripts/extract-drawer.mjs and keyed by the row's translation key, so the
 * markup that names a row also supplies its picture. The nearest glyph in an
 * icon font is not the same thing: it gave Education a rosette where the site
 * has a mortar board, Birth/Marriage/Death a branch diagram where it has a
 * heart, and System Preferences a set of sliders where it has a globe. */
const svgOf = (xml, colour) =>
  xml ? xml.replace("<svg ", `<svg width="16" height="16" color="${colour}" `) : null;

const MAPS = "https://maps.apple.com/?q=Taiyabah+Masjid+Draycott+Street+Bolton+BL1+8HD";
const PORTAL = "https://www.taiyabahmasjid.com/portal/";
/* MasjidOne's own mark (the mosque icon from their brand files), background
   square dropped so it sits inline on the footer. Coloured at render time so it
   follows the theme's gold in light and dark. */
const m1Mark = c => `<svg viewBox="0 0 32 32"><g transform="translate(4 8.85) scale(0.13115)" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="butt"><path d="M92.5 0V20"/><circle cx="92.5" cy="24.5" r="5" fill="${c}" stroke="none"/><path d="M46 80A45.5 45.5 0 0 1 137 80"/><path d="M40.5 80.5H142.5"/><path d="M40.5 80.5V109M142.5 80.5V109"/><path d="M1 32.5A10 10 0 0 1 21 32.5"/><path d="M5 33V109M17 33V109"/><path d="M162.5 32.5A10 10 0 0 1 182.5 32.5"/><path d="M166.5 33V109M178.5 33V109"/></g></svg>`;
const VACANCIES = "https://www.taiyabahmasjid.com/index.html#svc-vacancies";
/* Vacancies is not a website drawer row, so extract-drawer.mjs never lifted a
   glyph for it. Rather than pull a briefcase into the subsetted icon font for
   one row, it carries its own SVG — the same briefcase the web-shell draws —
   so the two menus match stroke for stroke. */
const VAC_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M8.5 7.5V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v1.5"/><path d="M3.5 12.5h17"/></svg>';

const GROUPS = [
  { k: "menu.resources", t: "Resources", rows: [
    { to: "Timetable", icon: "calendar-outline",   k: "menu.timetable",        t: "Full prayer timetable" },
    { to: "Ramadan",   icon: "moon-outline",        k: "ramadan.ramadan", t: "Ramadan" },
  ]},
  { k: "marriage.madrasah", t: "Madrasah", rows: [
    { to: "Admissions", icon: "clipboard-outline",  k: "adm.admissions_fees",  t: "Admissions & Fees" },
    /* NOT A WEBSITE DRAWER ROW. The Deeni Children's Programme used to be a
       Google Form linked from a poster; the app now owns the registration
       (db/190 → register_for_child_class), and the app is the only public
       surface — the portal is admin-only. So this row has no twin in the
       website drawer and no DRAWER glyph; it carries its own Ionicon and
       falls through Row()'s svg→DRAWER→icon chain to it, exactly as Vacancies
       does. Added deliberately, and written down, like the Help row below. */
    { to: "ChildClasses", icon: "clipboard-outline", k: "childclass.childrens_classes", t: "Children’s classes",
      note: { k: "childclass.register_note", t: "Register for the Deeni Children’s Programme" } },
    { to: "Holidays",   icon: "calendar-outline",   k: "hol.holiday_planner",  t: "Holiday Planner" },
    { to: "Portal",     icon: "log-in-outline",     k: "portals.madrasah_portal", t: "Madrasah Portal",
      note: { k: "portals.madrasah_signin", t: "Sign in with your madrasah account" },
      external: true },
  ]},
  { k: "marriage.the_masjid", t: "The masjid", rows: [
    { to: "About",      icon: "information-circle-outline", k: "menu.about",  t: "About us" },
    { to: "Membership", icon: "card-outline",       k: "member.membership",        t: "Membership" },
    { href: MAPS,       icon: "location-outline",   k: "menu.location",       t: "Find us", external: true },
    { to: "Contact",    icon: "call-outline",       k: "menu.contact",          t: "Contact us" },
  ]},
  { k: "marriage.our_services", t: "Our services", rows: [
    { to: "MarriageDeath", icon: "git-branch-outline", k: "marriage.birth_marriage_death", t: "Birth, Marriage & Death" },
    { to: "Advice",     icon: "chatbubbles-outline", k: "marriage.imams_advice", t: "Imams’ Advice" },
    { to: "Education",  icon: "ribbon-outline",      k: "marriage.education",   t: "Education" },
    { href: VACANCIES, svg: VAC_ICON,               k: "menu.vacancies",       t: "Vacancies", external: true },
  ]},
  { k: "menu.settings", t: "Settings", rows: [
    /* "Notification settings", not "Notifications". The bell now opens a
       Notifications screen — what the masjid has actually sent — and this
       row opens the switches that decide which of those arrive. Two rows
       called the same thing, one of them a list and one of them settings,
       is the kind of thing somebody taps twice and gives up on. */
    { to: "Alerts",     icon: "notifications-outline", k: "menu.notification_settings", t: "Notification settings" },
    /* The privacy notice is a sheet on the website and a screen here — the
       app has had one all along, and System Preferences already pushed to it.
       This row sent you out to the browser instead, so the same notice was
       reached two different ways and one of them left the app. */
    { to: "Privacy",    icon: "shield-checkmark-outline", k: "privacy.privacy_notice", t: "Privacy notice" },
    { to: "Prefs",      icon: "options-outline",     k: "marriage.system_preferences", t: "System Preferences" },
    { to: "Help",       icon: "help-circle-outline", k: "help.title",             t: "Help" },
  ]},
];

const SOCIAL = [
  { href: "https://www.instagram.com/taiyabahmasjid/", label: "Instagram", mark: "instagram" },
  { href: "https://twitter.com/TaiyabahMasjid", label: "X", mark: "x" },
  { href: "https://www.youtube.com/channel/UCIJm0mh5SFn1-esTJpdazSw", label: "YouTube", mark: "youtube" },
];

export default function More({ navigation }) {
  const { t, fs, rtl } = useApp();
  const bar = useTopBar();

  return (
    <Screen pad={false} topColor={C.brand900} onScroll={bar.onScroll} scrollEventThrottle={bar.scrollEventThrottle}>
      {/* THE SAME BAR AS EVERY OTHER PAGE. This drew the wordmark alone, on
          the reasoning that the website's DRAWER opens under a bare wordmark
          — but More is not the website's drawer. It is one of the seven
          pages, and App.jsx says what a page wears in as many words: "the
          logo, the society's name and the bell". Three of the four tabs had
          it and this one did not, so the masthead changed when you moved
          between them.

          The gradient stays: TopBar draws no background of its own, and the
          brand-900 → brand-800 straight down is the website's own. */}
      <LinearGradient onLayout={bar.onLayout} colors={[C.brand900, C.brand800]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
        <TopBar navigation={navigation} />
      </LinearGradient>
      <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>

      {GROUPS.map(g => (
        <View key={g.k} style={{ marginTop: 22 }}>
          <Text style={{ fontFamily: F.sansSemi, fontSize: fs(10.5), letterSpacing: 1.6,
                         textTransform: "uppercase", color: C.muted, marginBottom: 9, marginHorizontal: 3,
                         textAlign: rtl ? "right" : "left" }}>{t(g.k, g.t)}</Text>
          <View style={{ backgroundColor: C.card, borderRadius: R.card, borderWidth: 1, borderColor: C.line,
                         overflow: "hidden" }}>
            {g.rows.map((r, i) => (
              <Row key={r.k} row={r} first={i === 0} nav={navigation} />))}
          </View>
        </View>))}

      {/* wide tinted pills, the shape the drawer uses */}
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 10, marginTop: 24 }}>
        {SOCIAL.map(sx => (
          <Press key={sx.label} onPress={() => open(sx.href)} accessibilityLabel={sx.label}
            style={{ flex: 1, maxWidth: 110, height: 42, borderRadius: 13, alignItems: "center",
                     justifyContent: "center", backgroundColor: "rgba(119,33,87,.07)" }}>
            {/* Ionicons has no X mark, so "logo-twitter" was drawing the old
                bird here — a different company's logo standing in for this
                one. These are the website's own paths. */}
            <SvgXml xml={svgOf(DRAWER.social[sx.mark], C.brand600).replace(/width="16" height="16"/, 'width="19" height="19"')}
                    width={19} height={19} />
          </Press>))}
      </View>

      {/* THE CREDIT LIVES HERE NOW, not under the home screen. It is the
          masjid's app and the home screen should close on the masjid; the
          platform it is built on belongs one level down, among the things a
          reader looks up rather than reads. The radio frequency came off the
          same footer at the same time — it is still on About and Contact,
          which is where somebody goes looking for it. */}
      <View style={{ marginTop: 18, gap: 3, alignItems: "center" }}>
        <Text style={{ fontFamily: F.sans, fontSize: fs(11), color: C.muted, textAlign: "center" }}>
          {t("common.registered_charity", "Bolton Central Islamic Society · Registered charity")} 1041569</Text>
        {/* 11px of type is a 16pt target, so it is given room to grow
            downwards — there is nothing under it. */}
        <Press onPress={() => { tap(); open("https://masjidone.co.uk"); }}
               hitSlop={{ top: 10, bottom: 16, left: 10, right: 10 }}
               style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <Text style={{ fontFamily: F.sans, fontSize: fs(11), color: C.muted }}>
            {t("sheet.app_built_by", "Powered by")}</Text>
          <SvgXml xml={m1Mark(C.gold)} width={15} height={15} />
          <Text style={{ fontFamily: F.sansSemi, fontSize: fs(11), color: C.muted,
                         borderBottomWidth: 1, borderBottomColor: "rgba(124,110,119,.3)" }}>
            {t("sheet.masjidone", "MasjidOne")}</Text>
        </Press>
      </View>
      </View>
    </Screen>
  );
}

function Row({ row, first, nav }) {
  const { t, fs, rtl } = useApp();
  /* Tappability follows the DESTINATION, not the tag. A row with nowhere
     to go is the dead one; a row that is merely unfinished can still have
     a screen that says so. */
  const act = row.to ? () => nav.navigate(row.to) : row.href ? () => open(row.href) : null;
  return (
    <Press onPress={act} disabled={!act} dim={false}
      /* .dr-row — 13/8 of padding with 10px between, not 14/15 with 13. */
      style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 10,
               paddingVertical: 13, paddingHorizontal: 12,
               borderTopWidth: first ? 0 : 1, borderTopColor: C.line }}>
      {/* .dr-ico is a 29px #F0E9ED square at 9px of radius with a 16px
          glyph, not a bare 19px mark on the card. Every row has somewhere to
          go now, so every row has its glyph. */}
      {!!act && (
        <View style={{ width: 29, height: 29, borderRadius: 9, alignItems: "center",
                       justifyContent: "center", backgroundColor: C.tintPlum }}>
          {row.svg
            ? <SvgXml xml={svgOf(row.svg, C.brand600)} width={16} height={16} />
            : DRAWER.rows[row.k]
            ? <SvgXml xml={svgOf(DRAWER.rows[row.k], C.brand600)} width={16} height={16} />
            : <Ionicons name={row.icon} size={16} color={C.brand600} />}
        </View>)}
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.sansSemi, fontSize: fs(14.5), color: act ? C.ink : C.muted,
                       textAlign: rtl ? "right" : "left" }}>{t(row.k, row.t)}</Text>
        {!!row.note && (
          <Text style={{ fontFamily: F.sans, fontSize: fs(12), lineHeight: fs(17.5), color: C.muted,
                         marginTop: 2, textAlign: rtl ? "right" : "left" }}>
            {t(row.note.k, row.note.t)}</Text>)}
      </View>
      {row.external
        ? <ExtArrow size={15} color={C.gold} opacity={1} />
        : <Ionicons name={rtl ? "chevron-back" : "chevron-forward"} size={17} color={C.muted} />}
    </Press>
  );
}
