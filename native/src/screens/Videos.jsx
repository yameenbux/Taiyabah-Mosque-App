/* Bayaans and the new-build films.
 *
 * Playback hands off to YouTube rather than embedding a player: the app does not
 * have to carry a WebView, the viewer gets the controls and the quality
 * settings they already know, and nobody is watching a 480p iframe in a box.
 *
 * THUMBNAILS ARE PULLED LIVE FROM YOUTUBE (i.ytimg.com), on purpose. Two of the
 * channel's thumbnails show a speaker's face, so this is the one screen in the
 * app where a face can appear. The masjid has accepted that here: these are the
 * channel's own published thumbnails, not artwork the app ships, and a branded
 * placeholder tile for the whole list was weighed and declined in favour of the
 * real thumbnail. See the "No faces" note in CLAUDE.md. Do not swap these back
 * to generated tiles without checking that decision still stands.
 */
import React from "react";
import { View, Text, Image, Pressable } from "react-native";
import { C, F, SHADOW } from "../theme";
import { useApp } from "../store";
import { Screen, PanelLink, PageFoot, open } from "../ui";

const VIDEOS = [
  { id: "gC7H_60vPFU", t: "New Build Update 2026",                        d: "New build",  c: "newbuild" },
  { id: "N7wFXynmLHM", t: "Taiyabah Masjid — our story",                  d: "History",    c: "history"  },
  { id: "hnrxkmeSmHs", t: "Qari Rashid Musa — message for the new build",  d: "Message",    c: "message"  },
  { id: "3t3ut3FZp2A", t: "Syed Aziz ur Rehman Shah at Taiyabah Masjid",   d: "Bayaan",     c: "bayaan"   },
  { id: "mjNi1DoEyR8", t: "Construction update — December 2018",           d: "New build",  c: "newbuild" },
  { id: "m8Z3KJUTR0c", t: "Fundraiser — mixed grill platter",             d: "Fundraiser", c: "fundraiser" },
];
const CHANNEL = "https://www.youtube.com/channel/UCIJm0mh5SFn1-esTJpdazSw/videos";

/* A colour per category, light-theme and dark-theme variants. Kept as rgba
   rather than hex and out of theme.js on purpose: these are decorative
   category accents, not part of the core palette, and the light values clear
   the cream card while the dark values clear the plum card. */
const CAT = {
  newbuild:   { l: "rgba(140,105,20,1)",  d: "rgba(220,187,99,1)"  },
  history:    { l: "rgba(108,66,134,1)",  d: "rgba(198,160,214,1)" },
  message:    { l: "rgba(31,110,107,1)",  d: "rgba(120,200,196,1)" },
  bayaan:     { l: "rgba(150,74,34,1)",   d: "rgba(224,150,110,1)" },
  fundraiser: { l: "rgba(150,45,78,1)",   d: "rgba(216,120,150,1)" },
};

export default function Videos() {
  const { t, fs, rtl, theme } = useApp();
  const dark = theme === "dark";
  return (
    <Screen pad={false}>
      {/* No hero on the website: the sheet header carries the title and the
          list starts immediately. */}
      <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 11 }}>
        {VIDEOS.map(v => {
          const accent = (CAT[v.c] || CAT.newbuild)[dark ? "d" : "l"];
          const title = t(`video.${v.id}.t`, v.t);
          return (
            <Pressable key={v.id} onPress={() => open(`https://www.youtube.com/watch?v=${v.id}`)}
              accessibilityRole="link" accessibilityLabel={title}
              style={({ pressed }) => [{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center",
                                         gap: 12, padding: 8, borderRadius: 16, borderWidth: 1,
                                         borderColor: C.line, backgroundColor: C.card,
                                         opacity: pressed ? 0.92 : 1 }, SHADOW]}>
              <View style={{ width: 118, aspectRatio: 16 / 9, borderRadius: 11, overflow: "hidden",
                             backgroundColor: C.brand900, alignItems: "center", justifyContent: "center" }}>
                <Image source={{ uri: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg` }}
                       accessibilityIgnoresInvertColors
                       style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }} />
                {/* a thin category stripe down the leading edge */}
                <View style={{ position: "absolute", top: 0, bottom: 0, width: 4,
                               [rtl ? "right" : "left"]: 0, backgroundColor: accent }} />
                {/* a cream play button, centred */}
                <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(243,239,227,.95)",
                               alignItems: "center", justifyContent: "center",
                               shadowColor: "#000", shadowOpacity: 0.4, shadowRadius: 4,
                               shadowOffset: { width: 0, height: 1 } }}>
                  <View style={{ width: 0, height: 0, borderLeftWidth: 11, borderTopWidth: 7, borderBottomWidth: 7,
                                 borderLeftColor: C.brand900, borderTopColor: "transparent",
                                 borderBottomColor: "transparent", marginLeft: 3 }} />
                </View>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 6 }}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: accent }} />
                  <Text style={{ fontFamily: F.sansBold, fontSize: fs(11), letterSpacing: 0.9,
                                 textTransform: "uppercase", color: accent,
                                 textAlign: rtl ? "right" : "left" }}>
                    {t(`video.${v.id}.d`, v.d)}</Text>
                </View>
                <Text style={{ fontFamily: F.sansSemi, fontSize: fs(13.5), lineHeight: fs(18.5), color: C.ink,
                               textAlign: rtl ? "right" : "left" }}>
                  {title}</Text>
              </View>
            </Pressable>);
        })}

        <PanelLink label={t("vids.see_the_full_channel_on", "See the full channel on YouTube ›")} href={CHANNEL} />

        <PageFoot />
      </View>
    </Screen>
  );
}
