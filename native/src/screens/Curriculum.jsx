/* What is taught — the madrasah curriculum.
 *
 * This screen used to be rendered straight from the website's markup through the
 * generic sheet renderer. It is now its own screen because the content is the
 * masjid's, drawn from the Parents' Handbook rather than the website: the
 * handbook is the authority for what the children are actually taught, and the
 * two had drifted (the old list named a qāʾidah and a tajwīd series the
 * madrasah does not use, and omitted Urdu, the practical ʿibādah and the
 * ʿĀlimiyyah and Hifz pathways entirely).
 *
 * Everything the reader sees — English, Arabic, the item subtitles — lives in
 * data/sheets.json under "curriculum", so the three translations keep working
 * and no Arabic is hard-written into this file. The section icons are single
 * stroke SVGs in curriculum-icons.js, tinted to the theme's gold the same way
 * Ring and the social glyphs are. No human figure or face appears in any of
 * them (CLAUDE.md, "No faces").
 */
import React from "react";
import { View, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SvgXml } from "react-native-svg";
import { C, F, R } from "../theme";
import SHEETS from "../data/sheets.json";
import { useApp } from "../store";
import { Screen, Hero, Foot } from "../ui";
import { CUR_ICONS } from "../curriculum-icons";

const GOLD_LINE = "rgba(198,162,76,.34)";
const GOLD_FAINT = "rgba(220,187,99,.14)";
const GOLD_EDGE = "rgba(220,187,99,.30)";
const ON_PLUM = "rgba(243,239,227,.72)";
const PLUM_LINE = "rgba(243,239,227,.14)";

function Badge({ g, fs, dark }) {
  const tint = dark ? GOLD_FAINT : C.tintGold;
  const edge = dark ? GOLD_EDGE : GOLD_LINE;
  const glyph = dark ? C.goldBright : C.goldInk;
  return (
    <View style={{ width: 44, height: 44, borderRadius: 13, backgroundColor: tint,
                   borderWidth: 1, borderColor: edge, alignItems: "center", justifyContent: "center" }}>
      {g.badgeText
        ? <Text accessibilityLanguage="ar" style={{ fontFamily: F.arabic, fontSize: fs(17), color: glyph }}>{g.badgeText}</Text>
        : <SvgXml xml={CUR_ICONS[g.art]} width={24} height={24} color={glyph} />}
    </View>
  );
}

function Group({ g }) {
  const { tx, fs, rtl } = useApp();
  const items = g.items || [];
  const wide = items.length < 2;
  return (
    <View style={{ backgroundColor: C.card, borderRadius: R.card, borderWidth: 1, borderColor: C.line,
                   padding: 16, marginTop: 12 }}>
      <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 12 }}>
        <Badge g={g} fs={fs} />
        <View style={{ flex: 1 }}>
          <Text accessibilityLanguage="ar" style={{ fontFamily: F.arabic, fontSize: fs(14.5), color: C.gold, lineHeight: fs(22), textAlign: rtl ? "left" : "right" }}>{g.ar}</Text>
          <Text style={{ fontFamily: F.display, fontSize: fs(18), color: C.ink, marginTop: 2, textAlign: rtl ? "right" : "left" }}>{tx(g.title)}</Text>
        </View>
      </View>

      <View style={{ width: 46, height: 2, borderRadius: 1, backgroundColor: C.gold,
                     marginTop: 11, marginBottom: 6, alignSelf: rtl ? "flex-end" : "flex-start" }} />

      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", marginTop: 6 }}>
        {items.map((it, i) => (
          <View key={i} style={{ width: wide ? "100%" : "48%",
                                 flexDirection: rtl ? "row-reverse" : "row", alignItems: "flex-start",
                                 gap: 9, marginBottom: 12 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.gold, marginTop: fs(7) }} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.sansSemi, fontSize: fs(14), lineHeight: fs(19), color: C.ink, textAlign: rtl ? "right" : "left" }}>{tx(it)}</Text>
              {it.sub
                ? <Text style={{ fontFamily: F.sans, fontSize: fs(11.5), lineHeight: fs(16), color: C.muted, marginTop: 2, textAlign: rtl ? "right" : "left" }}>{tx(it.sub)}</Text>
                : null}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function Advanced({ adv }) {
  const { tx, fs, rtl } = useApp();
  return (
    <View style={{ backgroundColor: C.brand900, borderRadius: R.card, padding: 18, marginTop: 16 }}>
      <Text style={{ fontFamily: F.sansBold, fontSize: fs(11), letterSpacing: 1.4, textTransform: "uppercase",
                     color: C.goldBright, textAlign: rtl ? "right" : "left" }}>{tx(adv.title)}</Text>
      {(adv.items || []).map((it, i) => (
        <View key={i} style={{ flexDirection: rtl ? "row-reverse" : "row", gap: 14, alignItems: "flex-start",
                               marginTop: 14, paddingTop: i ? 14 : 0,
                               borderTopWidth: i ? 1 : 0, borderTopColor: PLUM_LINE }}>
          <Badge g={it} fs={fs} dark />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.display, fontSize: fs(16.5), color: C.cream, textAlign: rtl ? "right" : "left" }}>{tx(it.title)}</Text>
            <Text style={{ fontFamily: F.sans, fontSize: fs(12.5), lineHeight: fs(19), color: ON_PLUM, marginTop: 3, textAlign: rtl ? "right" : "left" }}>{tx(it.desc)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export default function Curriculum() {
  const { tx, fs, rtl } = useApp();
  const cur = SHEETS.curriculum;
  if (!cur) return null;
  return (
    <Screen pad={false}>
      <Hero lines={cur.hero} align="center" ring={cur.ring} />
      <View style={{ paddingHorizontal: 16 }}>
        {(cur.groups || []).map((g, i) => <Group key={i} g={g} />)}
        {cur.advanced ? <Advanced adv={cur.advanced} /> : null}

        {cur.note ? (
          <View style={{ flexDirection: rtl ? "row-reverse" : "row", gap: 10, alignItems: "flex-start",
                         backgroundColor: C.tintGold, borderWidth: 1, borderColor: GOLD_LINE,
                         borderRadius: R.card, padding: 14, marginTop: 16 }}>
            <Ionicons name="information-circle-outline" size={18} color={C.goldInk} style={{ marginTop: 1 }} />
            <Text style={{ flex: 1, fontFamily: F.sans, fontSize: fs(13), lineHeight: fs(20), color: C.tintGoldInk, textAlign: rtl ? "right" : "left" }}>{tx(cur.note)}</Text>
          </View>
        ) : null}

        {cur.foot ? <Foot lines={[cur.foot]} /> : null}
      </View>
    </Screen>
  );
}
