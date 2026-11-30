/* Renders the block tree that scripts/extract-content.mjs lifts out of the web
 * app's own markup.
 *
 * The point of doing it this way: eighteen screens of the masjid's prose — the
 * history, the fees, the funeral steps, the ghusl workshop, every phone number
 * — came across without a word being retyped, and each one kept its data-i18n
 * key, so Urdu, Gujarati and Arabic work on all of it for free. When the
 * committee changes the copy on the website, one script run brings it here.
 */
import React from "react";
import { View, Text } from "react-native";
import { C, F, R } from "./theme";
import SHEETS from "./data/sheets.json";
import { useApp } from "./store";
import {
  Screen, Hero, Heading, Card, P, Note, Sub, DL, KV, Chips, Ticks, Curriculum, Warn, Notice,
  Callout, CTA, Bank, Social, Foot, RowGroup, NavRow, open, Urgent, Rules, Rich, Call, Facts, MenuRow, Advisory, Items, Help, partly } from "./ui";

/* The web app's internal links were element ids, because everything lived on
 * one page. Here they are routes. */
const ROUTE = {
  "ed-arabic": "EduArabic", "ed-ghusl": "EduGhusl",
  "md-birth": "Birth", "md-funeral": "Funeral", "md-marriage": "Marriage", "md-will": "Will",
  "fs-to-will": "Will",
  "ad-to-holidays": "Holidays", "hp-to-admissions": "Admissions",
  "mdr-go-admissions": "Admissions", "mdr-go-curriculum": "Curriculum",
  "mdr-go-holidays": "Holidays", "mdr-go-portal": "Portal",
  /*  NewBuild, not "Donate". There is no screen called Donate and there never
      was — the appeal lives in screens/Donate.jsx and is REGISTERED as
      NewBuild, which is what "Support the new build" at the foot of About us
      should open. navigate("Donate") matched nothing, so the one button on
      that page did nothing at all when pressed. */
  "ab-donate": "NewBuild", "lv-vids": "Videos",
};

/* An icon for each row, chosen by what the row leads to rather than by
 * guessing from its words — so a translated label still gets the right glyph. */
/* A row's glyph comes from where it leads, not from its words — so a translated
 * label still gets the right one, and a phone number never gets the
 * open-in-browser arrow. */
const hrefIcon = href =>
  !href ? null
  : href.startsWith("tel:") ? "call-outline"
  : href.startsWith("mailto:") ? "mail-outline"
  : /maps\.|geo:/.test(href) ? "location-outline"
  : /youtube|youtu\.be/.test(href) ? "logo-youtube"
  : "open-outline";

const ICON = {
  EduArabic: "language-outline", EduGhusl: "water-outline", Birth: "egg-outline",
  Funeral: "flower-outline", Marriage: "heart-outline", Will: "document-text-outline",
  Holidays: "calendar-outline", Admissions: "school-outline", Curriculum: "book-outline",
  Portal: "log-in-outline", NewBuild: "gift-outline", Videos: "play-circle-outline",
};

function Block({ b, nav, inCard }) {
  const { tx, fs, rtl } = useApp();
  switch (b.type) {
    case "hero":    return null;   // the hero is hoisted out of the scroll body
    case "heading": return <Heading tag={b.tag ? tx(b.tag) : null}>{tx(b)}</Heading>;
    case "sub":     return <Sub>{tx(b)}</Sub>;
    case "p":       return <View style={{ marginTop: 9 }}><P center={b.center}>{tx(b)}</P></View>;
    case "note":    return <View style={{ marginTop: 9 }}><Note center={b.center}>{tx(b)}</Note></View>;
    case "warn":    return <Warn>{tx(b)}</Warn>;
    case "notice":  return <Notice>{tx(b)}</Notice>;
    case "chips":   return <Chips items={b.items} />;
    case "ticks":   return <Ticks items={b.items} ordered={b.ordered} />;
    case "curriculum": return <Curriculum groups={b.groups} />;
    case "dl":      return <DL items={b.items} kind={b.kind} />;
    case "bank":    return <Bank items={b.items} />;
    case "social":  return <Social items={b.items} />;
    case "foot":    return <Foot lines={b.lines} />;
    case "callout": return <Callout {...b} />;   // b.tone comes from the extractor
    case "urgent":  return <Urgent {...b} />;
    case "rules":   return <Rules {...b} />;
    case "advisory":
      return <Advisory h={b.h} ps={b.ps} />;

    /* The founders and the ulema. On the website this is .ab-list: each row is
       14.5px at weight 600 with 12px above and below and a hairline between
       them — not a gap. And .ab-now, the "PRESENT IMAM" tag, is a pill on
       #EFE6EC, uppercase and tracked, which this did not draw at all. */
    case "list":
      return (
        <View style={{ marginTop: 2 }}>
          {b.items.map((it, i) => (
            <View key={i} style={{ flexDirection: rtl ? "row-reverse" : "row", alignItems: "center",
                                   gap: 8, flexWrap: "wrap", paddingVertical: 12,
                                   borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
              {/* .ab-list div is a wrapping flex row, so the note sits beside
                  the name with 8px between — "Moulana Mehboob Saheb Chorley".
                  flex:1 on the name pushed it to the far right instead, which
                  made a place-name look like a column of its own. */}
              <Rich style={{ fontFamily: F.sansSemi, fontSize: fs(14.5), flexShrink: 1,
                             lineHeight: fs(21), color: C.ink }}>{tx(it)}</Rich>
              {!!it.note && (it.now
                ? <Text style={{ fontFamily: F.sansBold, fontSize: fs(9.5), letterSpacing: 1,
                                 textTransform: "uppercase", color: C.brand600,
                                 backgroundColor: C.tintPlumPill, borderRadius: R.pill,
                                 paddingHorizontal: 8, paddingVertical: 3, overflow: "hidden" }}>
                    {tx(it.note)}</Text>
                /* .ab-note is one of the five rules the website sets at 500
                   rather than 600 — it is a quiet aside beside a name. */
                : <Text style={{ fontFamily: F.sansMedium, fontSize: fs(11), color: C.muted }}>
                    {tx(it.note)}</Text>)}
            </View>))}
        </View>
      );

    case "card": {
      /* A card that holds rows draws them edge to edge, so the card itself has
       * no padding — which means the prose between them has to carry its own,
       * or it sits flush against the border. */
      const ROW = new Set(["kv", "row", "link"]);
      const hasRows = b.blocks.some(x => ROW.has(x.type));
      return (
        <Card gap={0} pad={hasRows ? 0 : 15}>
          {b.blocks.map((x, i) => (
            <View key={i} style={[
              i && ROW.has(x.type) ? { borderTopWidth: 1, borderTopColor: C.line } : null,
              hasRows && !ROW.has(x.type) ? { paddingHorizontal: 15, paddingVertical: 4 } : null,
            ]}>
              <Block b={x} nav={nav} inCard />
            </View>))}
        </Card>
      );
    }

    case "kv": {
      const row = <KV k={tx(b.k)} v={tx(b.v)} href={b.href} icon={b.icon} kind={b.kind} />;
      return inCard ? row : <RowGroup>{row}</RowGroup>;
    }

    case "items":
      return <Items items={b.items} />;

    case "facts":
      return <Facts items={b.items} />;

    /*  A CALL BLOCK IS NOT ALWAYS A CALL. The website uses the same chip,
        line and chevron for its link from Admissions to the Holiday Planner,
        and the extractor records what it saw — so the id decides. With a
        route behind it this is a row to a screen, with the glyph that screen
        owns; without one it is what it looks like, a number to ring.

        It was neither: a phone handset, on a row that did nothing at all. */
    case "call": {
      const route = b.id && ROUTE[b.id];
      if (route) {
        const label = tx(b.v) || tx(b.k);
        const eyebrow = tx(b.k);
        /*  THE LINE ABOVE THE TITLE IS SOMETIMES WORTH KEEPING AND SOMETIMES
            THE TITLE AGAIN. On a phone row the website sets the small line to
            whatever reads best there, so these three are not alike:

              "Wasiyyah — why and how to prepare one"  over "Importance of an
                 Islamic Will"            — says something the title does not
              "Fees, uniform, attendance" over "Admissions & guidelines"
                                          — likewise
              "Holiday Planner ›"         over "Holiday Planner"
                                          — the title again, with a chevron

            Dropping all three lost two useful subtitles; keeping all three
            printed "Holiday Planner" twice, one above the other. So it is
            kept unless it is the title repeated, and the chevron the website
            puts on the end does not count as a difference. */
        const bare = x => String(x || "").replace(/[\s›>]+$/, "").trim().toLowerCase();
        const sub = eyebrow && bare(eyebrow) !== bare(label) ? eyebrow : null;
        return <MenuRow label={label} sub={sub} icon={ICON[route]}
                        onPress={() => nav?.navigate(route)} />;
      }
      return <Call k={tx(b.k)} v={tx(b.v)} href={b.href} icon={b.icon} />;
    }

    case "row": {
      const route = b.id && ROUTE[b.id];
      const go = route ? () => nav?.navigate(route) : b.href ? () => open(b.href) : null;
      if (b.card)
        return <MenuRow label={tx(b.label)} sub={b.sub ? tx(b.sub) : null} svg={b.svg} ext={b.ext} play={b.play}
                        icon={route ? ICON[route] : hrefIcon(b.href)}
                        soon={b.soon ? tx(b.soon) : null} onPress={go} />;
      const row = (
        <NavRow
          icon={route ? ICON[route] : hrefIcon(b.href)}
          label={tx(b.label)} sub={b.sub ? tx(b.sub) : null}
          soon={b.soon ? tx(b.soon) : null}
          onPress={route ? () => nav?.navigate(route) : b.href ? () => open(b.href) : null} />);
      return inCard ? row : <RowGroup>{row}</RowGroup>;
    }

    case "help":
      return <Help t={tx(b)} link={b.link} />;

    case "link": {
      const row = <NavRow icon={hrefIcon(b.href)} label={b.k2 ? partly(tx, b) : tx(b)}
                          onPress={() => open(b.href)} />;
      return inCard ? row : <RowGroup>{row}</RowGroup>;
    }

    case "cta": {
      const route = b.id && ROUTE[b.id];
      return <CTA label={tx(b)} sub={b.sub ? tx(b.sub) : null}
                  onPress={route ? () => nav?.navigate(route) : b.href ? () => open(b.href) : null} />;
    }

    default: return null;
  }
}

/* Successive rows and key/value pairs read as one grouped list rather than a
 * stack of separate cards — the difference between a settings screen and a
 * web page with a lot of boxes on it.
 *
 * EXCEPT .md-row, which the website really does draw as separate cards, each
 * with its own radius, hairline and lift and 12px of air between. Grouping
 * them was my idea, not the site's, and it overrode the one thing that said
 * otherwise: on Birth/Marriage/Death, Education, the Qurʾān, the madrasah and
 * the adhkār, four to five standalone cards became one bordered list. */
const groupable = b => (b.type === "row" && !b.card) || b.type === "kv" || b.type === "link";

function merge(blocks) {
  const out = [];
  for (const b of blocks) {
    const last = out[out.length - 1];
    if (groupable(b) && last && last.group && last.group[0].type !== "card") { last.group.push(b); continue; }
    if (groupable(b)) { out.push({ group: [b] }); continue; }
    out.push(b);
  }
  return out;
}

export function Blocks({ blocks, nav }) {
  const merged = merge(blocks);
  return merged.map((b, i) =>
    b.group
      ? <RowGroup key={i}>
          {b.group.map((g, j) =>
            g.type === "kv" ? <GroupKV key={j} b={g} /> : <GroupRow key={j} b={g} nav={nav} />)}
        </RowGroup>
      : <Block key={i} b={b} nav={nav} />);
}

/* Grouped rows render without wrapping themselves in a card of their own — the
 * RowGroup above already is the card. */
function GroupKV({ b }) {
  const { tx } = useApp();
  return <KV k={tx(b.k)} v={tx(b.v)} href={b.href} icon={b.icon} kind={b.kind} />;
}
function GroupRow({ b, nav }) {
  const { tx } = useApp();
  const route = b.id && ROUTE[b.id];
  const label = b.type === "link" ? (b.k2 ? partly(tx, b) : tx(b)) : tx(b.label);
  return (
    <NavRow
      icon={route ? ICON[route] : hrefIcon(b.href)}
      label={label} sub={b.sub ? tx(b.sub) : null} soon={b.soon ? tx(b.soon) : null}
      onPress={route ? () => nav?.navigate(route) : b.href ? () => open(b.href) : null} />
  );
}

/* A whole screen from one id in sheets.json. Eighteen of the app's screens are
 * exactly this and nothing else. */
export function sheetScreen(id, { extra } = {}) {
  return function SheetScreen({ navigation }) {
    const sheet = SHEETS[id];
    if (!sheet || sheet.missing) return null;
    const hero = sheet.blocks.find(b => b.type === "hero");
    const body = sheet.blocks.filter(b => b.type !== "hero");
    return (
      <Screen pad={false}>
        {!!hero && <Hero lines={hero.lines} ring={sheet.ring} align={hero.align} />}
        <View style={{ paddingHorizontal: 16 }}>
          {extra?.top ? extra.top({ navigation }) : null}
          <Blocks blocks={body} nav={navigation} />
          {extra?.bottom ? extra.bottom({ navigation }) : null}
        </View>
      </Screen>
    );
  };
}

export { SHEETS };
