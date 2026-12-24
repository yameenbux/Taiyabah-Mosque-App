/* Giving.
 *
 * Two screens in one file because they share the plumbing: the new-build appeal
 * (fixed tiers, one cause) and ṣadaqah/lillāh (a cause, a frequency, an amount).
 *
 * Every link carries client_reference_id. Without it the webhook has no way to
 * tell the masjid what a payment was for, which is how the 42 unattributed
 * payments happened in the first place — so it is not optional here either.
 */
import React, { useState } from "react";
import { View, Text, Pressable, Modal } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Path } from "react-native-svg";
import * as WebBrowser from "expo-web-browser";
import * as Clipboard from "expo-clipboard";
import { C, F, R, SHADOW, dual } from "../theme";
import { LinearGradient } from "expo-linear-gradient";
import { useApp } from "../store";
import { shortDate } from "../dates";
import { Screen, Hero, Heading, Card, P, Note, CTA, Bank, Foot, Pill, Press, DL, open, tap, GLab, GoldCTA, Rich, TopBar, Girih } from "../ui";
import { SHEETS } from "../Blocks";

const BANK = [
  { k: { k: "sheet.account_name", t: "Account name" },
    v: { k: "sheet.bolton_central_islamic_society_bcis", t: "Bolton Central Islamic Society (BCIS)" } },
  { k: { k: "sheet.bank", t: "Bank" }, v: { k: "sheet.hsbc", t: "HSBC" } },
  { k: { k: "sheet.sort_code", t: "Sort code" },        v: { t: "40-04-15" } },
  { k: { k: "sheet.account_number", t: "Account number" }, v: { t: "02320258" } },
];

/* ---------- the new build ------------------------------------------------- */

/* Each tier is NAMED AFTER A METAL and the website colours it accordingly —
   .t-bronze through .t-plat each set their own border and their own ink for
   the name. The app drew all four with the same hairline and the same gold
   ink, so Bronze, Silver, Gold and Platinum were four identical boxes with
   different words in them. */
const TIERS = [
  { amt: "£250",   k: "sheet.bronze",   label: "Bronze",   line: "#D3A47C", ink: "#8E5730",
    href: "https://buy.stripe.com/eVqaEX0Z63PGb3E2cSf3a01?client_reference_id=newbuild" },
  { amt: "£500",   k: "sheet.silver",   label: "Silver",   line: "#C4BFC2", ink: "#6E656B",
    href: "https://buy.stripe.com/3cI7sLgY4fyo2x8eZEf3a02?client_reference_id=newbuild" },
  { amt: "£1,000", k: "sheet.gold",     label: "Gold",     line: "#D8BC72", ink: "#7A5D14",
    href: "https://buy.stripe.com/fZubJ123a4TK5Jk18Of3a03?client_reference_id=newbuild" },
  /* £5,000, as the website says and as the Stripe link charges. This read
   * £2,500 against the same link, so the app was advertising half the amount
   * somebody would actually be asked for. */
  { amt: "£5,000", k: "sheet.platinum", label: "Platinum", line: "#B89FAF", ink: "#7C5E71",
    href: "https://buy.stripe.com/28EbJ1cHOcmc5Jk04Kf3a04?client_reference_id=newbuild" },
];
const ANY = "https://buy.stripe.com/6oU3cvbDK1Hy2x8g3If3a05?client_reference_id=newbuild";
/* What phase 3.3 is actually paying for. Keyed, because a donor reading the
 * app in Urdu should be told what the money buys in Urdu. */
const PHASE = [
  { k: "sheet.tiling",     t: "Tiling" },
  { k: "sheet.carpets",    t: "Carpets" },
  { k: "sheet.heating",    t: "Heating" },
  { k: "sheet.lighting",   t: "Lighting" },
  { k: "sheet.electrical", t: "Electrical" },
  { k: "sheet.decor",      t: "Decor" },
];

export function NewBuild({ navigation }) {
  const { t, fs, rtl } = useApp();
  return (
    <Screen pad={false} topColor={C.brand900}>
      {/* Donate is one of the website's seven PAGES, and its hero is the
          HADITH — the Arabic in gold at 23px, right-aligned, over the English
          in Fraunces and the chain of narration under a gold hairline. The
          app put the appeal in the hero instead and dropped the Arabic
          altogether, so the verse that is the whole reason for the page came
          out as a quiet card below the fold. */}
      <LinearGradient colors={[C.brand900, C.brand800]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
        <TopBar back navigation={navigation} />
      </LinearGradient>
      <LinearGradient colors={[C.brand800, C.brand900]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
        style={{ paddingTop: 26, paddingHorizontal: 22, paddingBottom: 24, overflow: "hidden" }}>
        <Girih style={{ right: -50, top: -44 }} size={220} opacity={0.09} />
        <Text accessibilityLanguage="ar" style={{ fontFamily: F.arabic, fontSize: fs(23), lineHeight: fs(46), color: C.goldBright,
                       textAlign: "right", writingDirection: "rtl", marginBottom: 16 }}>
          مَنْ بَنَى مَسْجِدًا لِلَّهِ بَنَى اللَّهُ لَهُ فِي الْجَنَّةِ مِثْلَهُ</Text>
        <Rich style={{ fontFamily: F.display, fontSize: fs(16.5), lineHeight: fs(25.5), color: "#EDEFE9",
                       textAlign: rtl ? "right" : "left" }}>
          {t("sheet.whoever_builds_a_mosque_for",
            "“Whoever builds a mosque for Allah, Allah will build for him a house like it in Paradise.”")}
        </Rich>
        <Text style={{ fontFamily: F.sans, fontSize: fs(11), letterSpacing: 0.66, color: "#A78F9E",
                       marginTop: 12, paddingTop: 11, borderTopWidth: 1,
                       borderTopColor: "rgba(198,162,76,.25)", textAlign: rtl ? "right" : "left" }}>
          {t("sheet.narrated_by_uthman_ibn_affan",
            "Narrated by ʿUthmān ibn ʿAffān · Ṣaḥīḥ al-Bukhārī 450 · Ṣaḥīḥ Muslim 533")}</Text>
      </LinearGradient>

      <View style={{ paddingHorizontal: 16 }}>
        <Heading>{t("sheet.where_the_build_is_now", "Where the build is now")}</Heading>
        {/* .card.phase — the appeal itself: a 10px uppercase plum tag tracked
            .16em, the phase in Fraunces at 19, the sentence under it, and the
            six needs as GOLD pills inside it. The app had the tag and the
            title up in the hero and the pills loose on the paper, so the card
            that says what the money is for did not exist. */}
        <Card pad={16}>
          <Text style={{ fontFamily: F.sansBold, fontSize: fs(10), letterSpacing: 1.6,
                         textTransform: "uppercase", color: C.brand600, marginBottom: 8,
                         textAlign: rtl ? "right" : "left" }}>
            {t("sheet.current_appeal_phase_3_3", "Current appeal · Phase 3.3")}</Text>
          <Text style={{ fontFamily: F.display, fontSize: fs(19), lineHeight: fs(24), color: C.ink,
                         textAlign: rtl ? "right" : "left" }}>
            {t("sheet.internal_fixtures_fittings", "Internal fixtures & fittings")}</Text>
          <Text style={{ fontFamily: F.sans, fontSize: fs(14), lineHeight: fs(21.5), color: C.muted,
                         marginTop: 8, textAlign: rtl ? "right" : "left" }}>
            {t("sheet.help_make_the_masjid_ready", "Help make the masjid ready for salah, Qur’an and remembrance for generations to come.")}</Text>
          {/* .needs span — a 16% gold fill inside a 30% gold border with the
              label in #4A3B14. They were plum text on a white pill. */}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 13 }}>
            {PHASE.map(x => (
              <View key={x.k} style={{ borderWidth: 1, borderColor: "rgba(198,162,76,.3)",
                                       backgroundColor: "rgba(198,162,76,.16)", borderRadius: R.pill,
                                       paddingHorizontal: 11, paddingVertical: 5 }}>
                <Text style={{ fontFamily: F.sansSemi, fontSize: fs(12), color: dual("#4A3B14", C.goldInk) }}>
                  {t(x.k, x.t)}</Text>
              </View>))}
          </View>
        </Card>

        <Heading tag={t("sheet.apple_google_pay", "Apple & Google Pay")}>{t("sheet.give_now", "Give now")}</Heading>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {TIERS.map(x => (
            <Pressable key={x.label} onPress={() => open(x.href)}
              accessibilityRole="link"
              style={({ pressed }) => ({ flexBasis: "47%", flexGrow: 1, borderRadius: R.card, borderWidth: 1,
                                         borderColor: x.line, backgroundColor: C.card, padding: 15,
                                         alignItems: "center", gap: 3,
                                         transform: [{ scale: pressed ? 0.98 : 1 }] })}>
              {/* .t-amt is the SANS at 20px weight 700, not the serif. */}
              <Text style={{ fontFamily: F.sansBold, fontSize: fs(20), color: C.ink }}>{x.amt}</Text>
              <Text style={{ fontFamily: F.sansBold, fontSize: fs(10.5), letterSpacing: 1.7,
                             /* The tier's own metal either way: `ink` is the dark end,
                                which the website puts on cream, and `line` is the pale end
                                it draws the border with. On the dark card the dark end
                                reads about 3.1:1 — below what a label needs — and the pale
                                end reads 8:1, so Bronze stays bronze and becomes legible
                                rather than becoming grey. */
                             textTransform: "uppercase",
                             color: dual(x.ink, x.line) }}>{t(x.k, x.label)}</Text>
            </Pressable>))}
        </View>

        <CTA label={t("sheet.give_any_other_amount", "Give any other amount")}
             sub={t("sheet.card_apple_pay_google_pay", "Card · Apple Pay · Google Pay")} href={ANY} />
        <View style={{ marginTop: 11 }}>
          <Note>{t("sheet.opens_the_masjids_secure_donation", "Opens the masjid’s secure donation page. Card payments carry a small processing fee — a bank transfer below reaches the masjid in full, if that suits you better.")}</Note>
        </View>

        <Heading tag={t("sheet.tap_to_copy", "Tap to copy")}>{t("sheet.or_transfer_directly", "Or transfer directly")}</Heading>
        <Bank items={BANK} />
        <CopyAll />
        <Foot lines={["Bolton Central Islamic Society · Registered charity 1041569",
                      t("sheet.if_you_are_ever_unsure", "If you are ever unsure about donation details, please confirm them at the masjid office before transferring.")]} />
      </View>
    </Screen>
  );
}

/* .copyall — a FULL-WIDTH brand-700 to brand-800 button at 13px of radius
 * with the label 15px bold in cream and the shared lift. It was a small
 * outlined pill centred under the panel, which on the one screen where the
 * details matter looked like a footnote rather than the thing to press. */
function CopyAll() {
  const { t, fs } = useApp();
  const [done, setDone] = useState(false);
  const all = BANK.map(b => `${b.k.t}: ${b.v.t}`).join("\n");
  return (
    <Pressable accessibilityRole="button"
      onPress={async () => { tap(); await Clipboard.setStringAsync(all); setDone(true); setTimeout(() => setDone(false), 2000); }}
      style={({ pressed }) => [{ marginTop: 12, borderRadius: 13, overflow: "hidden",
                                 opacity: pressed ? 0.9 : 1 }, SHADOW]}>
      <LinearGradient colors={[C.ctaTop, C.ctaBot]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
        style={{ paddingVertical: 14, alignItems: "center" }}>
        <Text style={{ fontFamily: F.sansBold, fontSize: fs(15), color: C.cream }}>
          {done ? t("ui.copied", "Copied") : t("sheet.copy_all_details", "Copy all details")}</Text>
      </LinearGradient>
    </Pressable>
  );
}

/* ---------- ṣadaqah & lillāh --------------------------------------------- */

/* EXPORTED because the home screen's appeal card offers three of these same
 * one-off amounts, tagged for the new build. One table, so a link cannot be
 * corrected here and left stale there. */
export const LINKS = {
  once: { 5: "https://donate.stripe.com/3cI6oH8ry5XO2x84l0f3a09", 10: "https://donate.stripe.com/cNi7sL7nu71S8Vw3gWf3a0a",
          25: "https://donate.stripe.com/aFaeVd37egCs2x8eZEf3a0b", 50: "https://donate.stripe.com/eVq3cvfU03PG8VwdVAf3a0c",
          100: "https://donate.stripe.com/28EcN5cHOcmc7Rs4l0f3a0d", other: "https://donate.stripe.com/6oU00j7nueuk2x8bNsf3a0o" },
  monthly: { 5: "https://donate.stripe.com/dRmcN523aeukc7I6t8f3a0f", 10: "https://donate.stripe.com/4gMcN55fm71S0p018Of3a0e",
             25: "https://donate.stripe.com/14A8wPgY4gCs9ZAeZEf3a0g", 50: "https://donate.stripe.com/5kQ00jdLScmc9ZAaJof3a0h",
             100: "https://donate.stripe.com/dRm9ATgY4bi86NocRwf3a0i", other: "" },
  friday: { 5: "https://donate.stripe.com/28E5kD8ry2LCdbM04Kf3a0j", 10: "https://donate.stripe.com/5kQfZhdLSbi81t418Of3a0k",
            25: "https://donate.stripe.com/dRm3cv5fm71S9ZA9Fkf3a0l", 50: "https://donate.stripe.com/dRmaEX37e9a0b3E8Bgf3a0m",
            100: "https://donate.stripe.com/3cIaEXfU0cmc2x8dVAf3a0n", other: "" },
};
const AMOUNTS = ["5", "10", "25", "50", "100", "other"];

/* Daily giving. ASKED FOR AS "£1 A DAY", TAKEN AS ONE CHARGE A MONTH, and
 * both numbers must match worker/src/daily.js, which is what Stripe is
 * actually told. That file carries the arithmetic; the short version is that
 * Stripe's 20p per transaction costs about £78 a year on a pound a day billed
 * daily against about £8 billed monthly, so the interval is worth more to the
 * masjid than any other decision in this screen. The donor is shown both
 * figures — on the tier, on the button and in the note — before they commit. */
const PER_DAY = ["1", "2", "3"];
const DAYS_PER_MONTH = 30;

/* The same Worker push.js and metals.js talk to. Friday Pay goes through it
 * rather than opening a Payment Link — see the comment on the CTA below. */
const SENDER = "https://taiyabah-sender.yameenbux.workers.dev";

/* `route` carries an opening frequency, and only the Friday call on the home
   page sends one: "Give this Jumuʿah" has to arrive with Friday Pay already
   chosen or the button has not done what it said. Anything else opens on
   one-off as before, and the donor can change it either way — the parameter
   seeds the screen, it does not lock it. */
export function Giving({ route }) {
  const { t, fs } = useApp();
  const want = route?.params?.freq;
  const [fund, setFund] = useState("general");
  const [freq, setFreq] = useState(
    want === "monthly" || want === "friday" || want === "daily" ? want : "once");
  const [amt, setAmt]   = useState("25");
  const [per, setPer]   = useState("1");          /* pounds a day, daily giving only */
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  /* Set when the donor comes back from a successful checkout, so the app can
     show its own confirmation instead of leaving them on the web. */
  const [gave, setGave] = useState(null);

  const FUNDS = [
    { v: "general",  t: t("giving.the_masjid", "The masjid"), s: t("giving.general", "General"),
      note: t("giving.the_general_fund_upkeep_running", "The general fund — upkeep, running costs, and the masjid’s work in Bolton.") },
    { v: "sadaqah",  t: t("giving.sadaqah", "Sadaqah"), s: t("giving.voluntary", "Voluntary"),
      note: t("giving.voluntary_charity_given_as_and", "Voluntary charity, given as and when you wish.") },
    { v: "lillah",   t: t("giving.lillah", "Lillah"), s: t("giving.for_allah", "For Allah"),
      note: t("giving.given_purely_for_the_sake", "Given purely for the sake of Allah, with nothing expected in return.") },
  ];
  const FREQS = [
    { v: "once",    t: t("giving.one_off", "One-off"), s: t("giving.a_single_gift", "A single gift") },
    { v: "monthly", t: t("giving.monthly", "Monthly"), s: t("giving.until_you_stop", "Until you stop") },
    { v: "friday",  t: t("giving.friday_pay", "Friday Pay"), s: t("giving.jumuah", "Jumuʿah") },
    { v: "daily",   t: t("giving.daily", "Daily"), s: t("giving.from_1_a_day", "From £1 a day") },
  ];
  const daily = freq === "daily";

  const goes = SHEETS.giving?.blocks.find(b => b.type === "dl");
  /* `|| {}` is not defensive padding: daily giving has NO entry in LINKS at
     all, because no Payment Link can say "£1 a day, charged monthly". Without
     it this read threw on undefined the moment Daily was pressed and the whole
     screen fell through to the error boundary — the static checks all passed,
     because nothing static can see it. */
  const base = (LINKS[freq] || {})[amt];
  /* The designation rides on the same link rather than needing its own, exactly
   * as it does on the website, so the masjid's reports do not split in two. */
  const href = base ? base + (base.includes("?") ? "&" : "?") + "client_reference_id=" + encodeURIComponent(fund) : null;
  const every = freq === "monthly" ? " " + t("giving.a_month", "a month")
              : freq === "friday"  ? " " + t("giving.every_friday", "every Friday") : "";
  /* Placeholders rather than concatenation for the daily lines. "Give £1 a
     day" built from three pieces comes out in English word order whatever the
     language, which puts the amount in the wrong place in Urdu and Arabic. */
  const monthOf = n => `£${Number(n) * DAYS_PER_MONTH}`;
  const label = busy ? t("giving.one_moment", "One moment…")
              : daily ? t("giving.give_n_a_day", "Give {n} a day").replace("{n}", `£${per}`)
              : !href ? t("giving.not_available_yet", "Not available yet")
              : amt === "other" ? t("giving.choose_your_amount", "Choose your amount") + every
              : `${t("tiles.donate", "Donate")} £${amt}${every}`;

  /* FRIDAY PAY DOES NOT OPEN A LINK, AND CANNOT.
   *
   * A Stripe Payment Link charges at checkout and then every seven days from
   * that moment. A donor who chose Friday Pay on Sunday 8 November 2026 was
   * charged that Sunday, and would have been every Sunday after, under a
   * button that read "Donate £10 every Friday".
   *
   * The wait to Friday is one day on a Thursday and seven on a Saturday, and a
   * link's trial_period_days is a fixed integer, so no set of links can say it.
   * The Worker makes a Checkout Session anchored to the next Friday instead.
   * One-off and monthly keep their links, which behave correctly.
   *
   * On failure the donor is told and the button comes back. It never falls
   * through to the old link: that takes money today, on the wrong day, which
   * is the entire complaint. */
  /* Daily giving goes the same way and for a related reason: no Payment Link
   * can say "a pound a day, charged monthly" either. Both routes differ only
   * in path and payload, so they share this. */
  /* EVERY gift now goes through the Worker, which mints a Checkout Session the
     app can come back from — rather than once/monthly opening a static Payment
     Link in the browser and the donor never returning. The checkout opens in an
     in-app browser told to hand control back when Stripe redirects to RETURN_TO;
     on success the app parses ?gave= off that redirect and shows its own
     confirmation, so the donor is never dropped on the PWA.

     The checkout's success page is app-return.html (on the allow-list the
     Worker validates — see src/donate.js). That page bounces to taiyabah://,
     because an in-app auth browser only hands control back on a CUSTOM SCHEME,
     never on an https URL. openAuthSessionAsync then closes on that scheme and
     the thank-you is shown natively — the donor never sees a web page. */
  const RETURN_PAGE = "https://taiyabahapp.ysbdesigns.uk/app-return.html";
  const APP_LINK = "taiyabah://donated";
  const give = async () => {
    if (busy) return;
    setBusy(true); setFailed(false);
    try {
      /* Paths written out, not assembled: an interpolated path leaves
         "/api/donate/" as the only literal in the file, which is not a route
         the Worker serves and hides the ones that are. */
      const path = daily ? "/api/donate/daily"
                 : freq === "friday"  ? "/api/donate/friday"
                 : freq === "monthly" ? "/api/donate/monthly"
                 : "/api/donate/once";
      const res = await fetch(`${SENDER}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(daily ? { perDay: per, fund, returnTo: RETURN_PAGE }
                                   : { amount: amt, fund, returnTo: RETURN_PAGE }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || !data.url) { setFailed(true); return; }

      const r = await WebBrowser.openAuthSessionAsync(data.url, APP_LINK);
      /* dismiss = the donor closed the browser; success = Stripe redirected to
         RETURN_TO, which carries ?gave= (and ?on= for Friday). ?gave=cancelled
         is a success redirect too, so it is read, not assumed. */
      if (r.type === "success" && r.url) {
        const g = (r.url.match(/[?&]gave=([^&#]+)/) || [])[1];
        const on = (r.url.match(/[?&]on=([^&#]+)/) || [])[1];
        if (g && g !== "cancelled") {
          setGave({ type: decodeURIComponent(g), on: on ? decodeURIComponent(on) : null });
        }
      }
    } catch { setFailed(true); }
    finally { setBusy(false); }
  };

  return (
    <Screen pad={false}>
      {/* The website's own hero, lifted whole: the eyebrow, صَدَقَة in gold
          between it and the title, and the full standfirst. The Arabic line
          was missing and the standfirst had been cut off halfway — it ends
          "...rests on what the community gives. This page is for the masjid
          itself — its upkeep, its running, and the work it does in Bolton",
          which is the sentence that says what this page is NOT for. */}
      <Hero lines={SHEETS.giving?.blocks.find(b => b.type === "hero")?.lines || []} />
      <View style={{ paddingHorizontal: 16 }}>
        {/* What the money actually pays for, in the masjid's own words. */}
        {!!goes && (
          <>
            <Heading>{t("giving.where_your_giving_goes", "Where your giving goes")}</Heading>
            <DL items={goes.items} kind={goes.kind} />
          </>)}

        {/* "Give online" is one SECTION on the website, with its tag naming
            what it takes, and the three choosers live together inside a
            single card under it. Here each was its own gold-ruled heading, so
            one decision — how much, to what, how often — read as three parts
            of the page. */}
        <Heading tag={t("sheet.apple_google_pay", "Apple & Google Pay")}>
          {t("giving.give_online", "Give online")}</Heading>
        <Card pad={14}>
          <GLab>{t("giving.what_it_is_for", "What it is for")}</GLab>
          <Options options={FUNDS} value={fund} onChange={setFund} />
          <Text style={{ fontFamily: F.sans, fontSize: fs(13.5), lineHeight: fs(21.5), color: C.ink,
                         marginTop: 12 }}>{FUNDS.find(f => f.v === fund).note}</Text>

          {/* .gv-zakat — the masjid saying, in the danger colour, that this is
              not where zakāt goes. It is in the data and in all four language
              packs; this screen simply never drew it, so somebody could give
              their zakāt here and the app would take it. */}
          <View style={{ marginTop: 11, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12,
                         borderWidth: 1, borderColor: "rgba(180,83,47,.3)",
                         backgroundColor: "rgba(180,83,47,.07)" }}>
            <Rich style={{ fontFamily: F.sans, fontSize: fs(13.5), lineHeight: fs(21.5), color: C.danger }}>
              {t("giving.zakat_is_not_taken_here",
                 "*Zakāt is not taken here.* It has its own categories — please ring the office on 01204 535 997.")}
            </Rich>
          </View>

          <GLab>{t("giving.how_often", "How often")}</GLab>
          <Options options={FREQS} value={freq} onChange={setFreq} two />
          {/* The website has shown this note since the screen was built; the
              app never has. A donor picking Friday Pay in the app saw only the
              words "Friday Pay · Jumuʿah" and a button promising every Friday,
              which is how one came to be charged on a Sunday. */}
          {freq !== "once" && (
            <Note>{freq === "monthly"
              ? t("giving.taken_once_a_month_from",
                  "Taken once a month from the day you set it up, until you stop it. You can cancel any time from the receipt Stripe emails you.")
              : daily
              /* The honesty of this note is the point: a daily figure, a
                 monthly charge, and the donor told so before they pay. */
              ? t("giving.a_little_every_day",
                  "A little every day, taken as *one payment a month* — thirty days at a time. One monthly payment instead of thirty daily ones keeps far more of your giving with the masjid, because the card fee is charged per payment. You can stop it any time.")
              : t("giving.a_weekly_gift_for_jumuah",
                  "A weekly gift for Jumuʿah. The first payment is taken on the next Friday, and every Friday after that. Nothing is taken today. You can stop it any time.")}</Note>
          )}

          <GLab>{daily ? t("giving.how_much_a_day", "How much a day")
                        : t("giving.amount", "Amount")}</GLab>
          {/* The two ladders swap places rather than one greying out. Daily
              tiers are £1/£2/£3 and the one-off ladder starts at £5, so
              neither can stand in for the other, and five greyed buttons is
              not a choice. Each daily tier states its monthly charge, worked
              out from DAYS_PER_MONTH so the three can never disagree with it:
              the small print is the button. */}
          {daily ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
          {PER_DAY.map(d => {
            const on = d === per;
            return (
              <Pressable key={d} onPress={() => { tap(); setPer(d); }}
                accessibilityRole="radio" accessibilityState={{ selected: on }}
                accessibilityLabel={t("giving.give_n_a_day", "Give {n} a day").replace("{n}", `£${d}`)}
                style={({ pressed }) => ({ flex: 1, minHeight: 62,
                                           alignItems: "center", justifyContent: "center", gap: 2,
                                           paddingVertical: 11, paddingHorizontal: 7,
                                           borderRadius: 14, borderWidth: 1,
                                           borderColor: on ? dual(C.brand900, C.pick) : C.line,
                                           backgroundColor: on ? C.brand900 : C.card,
                                           opacity: pressed ? 0.85 : 1 })}>
                <Text style={{ fontFamily: F.sansBold, fontSize: fs(14.5), lineHeight: fs(17.5),
                               color: on ? C.cream : C.ink }}>{`£${d}`}</Text>
                <Text style={{ fontFamily: F.sans, fontSize: fs(10), letterSpacing: 0.7,
                               textTransform: "uppercase", lineHeight: fs(12.5), textAlign: "center",
                               color: on ? C.goldBright : C.muted }}>
                  {t("giving.n_a_month", "{n} a month").replace("{n}", monthOf(d))}</Text>
              </Pressable>);
          })}
          </View>
          ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {AMOUNTS.map(a => {
            const off = !(LINKS[freq] || {})[a];
            const on = a === amt;
            return (
              <Pressable key={a} disabled={off} onPress={() => { tap(); setAmt(a); }}
                accessibilityRole="radio" accessibilityState={{ selected: on, disabled: off }}
                style={({ pressed }) => ({ flexBasis: "30%", flexGrow: 1, minHeight: 62,
                                           alignItems: "center", justifyContent: "center", gap: 2,
                                           paddingVertical: 11, paddingHorizontal: 7,
                                           borderRadius: 14, borderWidth: 1,
                                           borderColor: on ? dual(C.brand900, C.pick) : C.line,   /* the ring is what reads as chosen at night */
                                           backgroundColor: on ? C.brand900 : C.card,
                                           opacity: off ? 0.38 : pressed ? 0.85 : 1 })}>
                <Text style={{ fontFamily: F.sansBold, fontSize: fs(14.5), lineHeight: fs(17.5),
                               color: on ? C.cream : C.ink }}>
                  {a === "other" ? t("giving.other", "Other") : `£${a}`}</Text>
                {a === "other" && <Text style={{ fontFamily: F.sans, fontSize: fs(10), letterSpacing: 0.7,
                                                 textTransform: "uppercase", lineHeight: fs(12.5),
                                                 color: on ? C.goldBright : C.muted }}>
                  {t("giving.you_choose", "You choose")}</Text>}
              </Pressable>);
          })}
        </View>
        )}
        {/* Two combinations have no link — a recurring gift of an amount the
            donor types. They grey out rather than vanishing, because a grid that
            changes shape as you switch frequency is a grid people think they
            misclicked. */}

        {/* .gv-cta is GOLD — a gold-bright to gold gradient with near-black
            text, 16px of radius, the amount in Fraunces at 20 over a 10.5px
            uppercase line. It drew as the app's ordinary plum pill, so the
            one button on the screen that takes money looked like every other
            button in the app. */}
        <GoldCTA label={label}
             /* No direct link any more — every gift goes through give(), which
                mints a session the app can return from. href is kept only as
                the "is this amount offered" signal for the non-daily tiers. */
             href={null}
             onPress={daily ? give : href ? give : null}
             disabled={daily ? busy : !href || busy}
             sub={failed ? t("giving.could_not_start_that_donation", "Could not start that donation. Please try again.")
                /* What will actually be charged, under the daily figure. */
                : daily ? t("giving.one_payment_of_n_a_month", "One payment of {n} a month").replace("{n}", monthOf(per))
                : href ? t("sheet.card_apple_pay_google_pay", "Card · Apple Pay · Google Pay")
                       : t("giving.choose_another_amount", "Choose another amount, or use the bank details below")} />
        </Card>

        <Heading tag={t("sheet.tap_to_copy", "Tap to copy")}>{t("sheet.or_transfer_directly", "Or transfer directly")}</Heading>
        <Bank items={BANK} />
        <CopyAll />
        <View style={{ marginTop: 13 }}>
          <Note>{t("giving.please_use_your_surname_as", "Please use your surname as the reference. If you are a UK taxpayer and want the masjid to claim Gift Aid on a transfer, ring the office — a declaration has to be held for it.")}</Note>
        </View>
        <Foot lines={["Bolton Central Islamic Society · Registered charity 1041569"]} />
      </View>
      <GiveThanks gave={gave} onClose={() => setGave(null)} t={t} fs={fs} />
    </Screen>
  );
}

/* THE CONFIRMATION, shown in the app the moment a donor returns from checkout —
 * the whole point of routing the gift through the Worker rather than a Payment
 * Link the browser swallowed. Friday Pay and daily giving are SCHEDULED, not
 * charged today, so they say "set up" and Friday names the first-charge day;
 * one-off and monthly actually took the money, so they say "received". Styles
 * are built in here, at render, so the theme check stays happy. */
function GiveThanks({ gave, onClose, t, fs }) {
  if (!gave) return null;
  const scheduled = gave.type === "friday" || gave.type === "daily";
  let when = "";
  if (gave.type === "friday" && /^\d{4}-\d{2}-\d{2}$/.test(gave.on || "")) {
    const [Y, M, D] = gave.on.split("-").map(Number);
    const d = new Date(Y, M - 1, D);
    if (!isNaN(d)) when = shortDate(t, d);
  }
  /* The backdrop and the card are plain Views, not Pressables: a backdrop that
     swallows a tap is not a control a screen reader can name, and the a11y check
     (rightly) fails it. The modal is dismissed by the Done button below and by
     Android's back button (onRequestClose). */
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "rgba(26,9,20,.55)", alignItems: "center",
                 justifyContent: "center", padding: 22 }}>
        <View style={{ width: "100%", maxWidth: 340, backgroundColor: C.card, borderRadius: 18,
                   borderWidth: 1, borderColor: C.line, padding: 20, alignItems: "center", ...SHADOW }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, marginBottom: 6,
                         alignItems: "center", justifyContent: "center",
                         backgroundColor: "rgba(198,162,76,.14)", borderWidth: 1, borderColor: "rgba(198,162,76,.42)" }}>
            <Svg width={30} height={30} viewBox="0 0 24 24" fill="none" stroke={C.goldBright}
                 strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M20 6 9 17l-5-5" />
            </Svg>
          </View>
          <Text style={{ fontFamily: F.display, fontSize: fs(17), color: C.ink, textAlign: "center" }}>
            {t("giving.jazakallah", "Jazāk Allāhu khayran")}</Text>
          <Text style={{ fontFamily: F.sans, fontSize: fs(13.5), lineHeight: fs(21), color: C.muted,
                         textAlign: "center", marginTop: 9 }}>
            {scheduled ? t("giving.gift_scheduled", "Your regular gift is set up")
                       : t("giving.gift_received", "Your donation has been received")}</Text>
          {!!when && (
            <Text style={{ fontFamily: F.sans, fontSize: fs(12.5), lineHeight: fs(19), color: C.muted,
                           textAlign: "center", marginTop: 7 }}>
              {t("giving.first_charge_on", "First payment on {d} — nothing is taken today").replace("{d}", when)}</Text>)}
          <Pressable onPress={onClose} accessibilityRole="button"
            style={{ alignSelf: "stretch", marginTop: 16, borderRadius: 12, paddingVertical: 13,
                     alignItems: "center", overflow: "hidden" }}>
            <LinearGradient colors={[C.brand700, C.brand800]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
              style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} />
            <Text style={{ fontFamily: F.sansBold, fontSize: fs(15), color: C.cream }}>
              {t("giving.done", "Done")}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/* .gv-opt — a 14px-radius card, 11/7 of padding, at least 62px tall, with the
 * title 14.5px BOLD over a 10px uppercase sub tracked .07em. Chosen, it fills
 * brand-900 with cream and turns its sub GOLD-BRIGHT.
 *
 * Here the chosen one was a 7% plum tint with plum text and a grey sub, which
 * on a screen where the choice decides where the money goes is the difference
 * between "this is selected" and "this is slightly highlighted". */
function Options({ options, value, onChange, two = false }) {
  const { fs } = useApp();
  /* Two by two once there are four. Four across is 80px a column on a small
     phone, which truncates "Friday Pay" and leaves the sub-labels unreadable;
     one alone on a second row reads as an afterthought. */
  return (
    <View style={{ flexDirection: "row", gap: 8, flexWrap: two ? "wrap" : "nowrap" }}>
      {options.map(o => {
        const on = o.v === value;
        return (
          <Pressable key={o.v} onPress={() => { tap(); onChange(o.v); }}
            accessibilityRole="radio" accessibilityState={{ selected: on }}
            style={({ pressed }) => ({ ...(two ? { flexBasis: "47%", flexGrow: 1 } : { flex: 1 }), minHeight: 62, alignItems: "center", justifyContent: "center",
                                       gap: 2, paddingVertical: 11, paddingHorizontal: 7,
                                       borderRadius: 14, borderWidth: 1,
                                       /* The chosen one is a DARK WELL, which is what the
                                          website does and what keeps cream at 17:1 on it.
                                          On the dark page that well is 1.09:1 against the
                                          card, so on its own it would not read as chosen at
                                          all — the ring is what says so, and it is the same
                                          plum as every other chosen control in the app.
                                          Filling it with that plum instead would drop the
                                          gold sub-label to 3.64:1, so the fill stays. */
                                       borderColor: on ? dual(C.brand900, C.pick) : C.line,
                                       backgroundColor: on ? C.brand900 : C.card,
                                       opacity: pressed ? 0.85 : 1 })}>
            <Text style={{ fontFamily: F.sansBold, fontSize: fs(14.5), lineHeight: fs(17.5),
                           textAlign: "center", color: on ? C.cream : C.ink }}>{o.t}</Text>
            <Text style={{ fontFamily: F.sans, fontSize: fs(10), letterSpacing: 0.7, lineHeight: fs(12.5),
                           textTransform: "uppercase", textAlign: "center",
                           color: on ? C.goldBright : C.muted }}>{o.s}</Text>
          </Pressable>);
      })}
    </View>
  );
}
