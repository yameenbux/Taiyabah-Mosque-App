import React from "react";
import Offline from "./Offline";
import { NavigationContainer, useNavigationContainerRef } from "@react-navigation/native";
import * as ExpoLinking from "expo-linking";
import { BarStyleProvider, useBarStyle } from "./barstyle";
import KeepReminders from "./keep-reminders";
import KeepActivity from "./keep-activity";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { Platform, View, Text, AppState } from "react-native";
import { wokeUp } from "./reach";
import * as Font from "expo-font";
import { StatusBar } from "expo-status-bar";
/* Required, and silently so. Gesture Handler's gestures are recognised by a
   native view that has to be an ancestor of them; on Android, without this at
   the root, a pinch or a double tap simply never fires and nothing in the logs
   says why. The muṣḥaf's zoom is the first thing in the app to depend on it. */
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { C, F, HJ } from "./theme";
import { COLUMN } from "./layout";
import { tabBarFor, LABEL } from "./chrome";
import { AppProvider, useApp } from "./store";
import { LiveAudioProvider } from "./live-audio";
import { RecordingsAudioProvider } from "./recordings-audio";
import { KhatmAudioProvider } from "./khatm-audio";
import RecBar from "./rec-bar";
import OnAirBar from "./on-air";
import { breadcrumb } from "./diagnostics";
import { SheetTop } from "./ui";
import { sheetScreen } from "./Blocks";
import SHEETS from "./data/sheets.json";
import Opening from "./Opening";
import Boundary from "./Boundary";
import FirstRun from "./FirstRun";
import UpdateBanner from "./update-banner";
import ReviewPrompt from "./review-prompt";
import { startPush } from "./push";
import { restoreTimetable, syncTimetable } from "./timetable";

import Home from "./screens/Home";
import PrayerTimes from "./screens/PrayerTimes";
import Timetable from "./screens/Timetable";
import Events from "./screens/Events";
import Notifications from "./screens/Notifications";
import More from "./screens/More";
import Qibla from "./screens/Qibla";
import Ramadan from "./screens/Ramadan";
import Hajj from "./screens/Hajj";
import { branchById } from "./hajj-data";
import HajjCounter from "./screens/HajjCounter";
import HajjBranch from "./screens/HajjBranch";
import HajjJourney from "./screens/HajjJourney";
import Live from "./screens/Live";
import Recordings from "./screens/Recordings";
import RecordingPlayer from "./screens/RecordingPlayer";
import Videos from "./screens/Videos";
import Zakat from "./screens/Zakat";
import Holidays from "./screens/Holidays";
import Marriage from "./screens/Marriage";
import HallHire from "./screens/HallHire";
import Advice from "./screens/Advice";
import Collect from "./screens/Collect";
import Alerts from "./screens/Alerts";
import Prefs from "./screens/Prefs";
import Help from "./screens/Help";
import Quran, { Surahs, Surah, Mushaf } from "./screens/Quran";
import Bukhari, { BukhariBook, BukhariHadith } from "./screens/Bukhari";
import { NewBuild, Giving } from "./screens/Donate";
import { Portal, Privacy } from "./screens/Simple";
import { Athkar, AthkarSet, Duas, Rabbanas } from "./screens/Reader";
import Tasbih from "./screens/Tasbih";
import KhatmListen from "./screens/KhatmListen";
import MembershipScreen from "./screens/Membership";
import Curriculum from "./screens/Curriculum";

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

/* Eighteen screens are the masjid's own prose and nothing else, rendered from
 * the block tree the extractor lifts out of the website. Writing them out by
 * hand would have meant retyping every fee, phone number and funeral step — and
 * the first time the committee changed one, two versions of it. */
const SHEET = {
  About: "about", Contact: "contact",
  MarriageDeath: "marriagedeath", Funeral: "funeral", Will: "will", Birth: "birth",
  Education: "education", EduArabic: "eduarabic", EduGhusl: "edughusl",
  Madrasah: "madrasah", Admissions: "madmissions",
  /* Holidays is NOT here any more: the website fills its calendar, its closure
   * list and its Islamic dates with JavaScript, so lifting the markup gave a
   * legend with no colours and three empty cards. It has a real screen now.
   *
   * Nor is Membership. Its sheet said "ring the office and they will tell you
   * whether this year's fee has been received" — true, and still on the
   * screen, but it was all the app could do. The masjid's register is a real
   * table now (db/157-160), so the screen looks a member up, shows every year
   * on their record and takes the fee. */
};

/* The tab bar is the one piece of chrome a person touches all day, so it is the
 * first thing that had to stop feeling like a web page. It is drawn by the
 * platform, keeps clear of the gesture area by itself with no env() guesswork,
 * and answers the finger with a haptic tick before the screen changes. */
const tick = () => { if (Platform.OS !== "web") Haptics.selectionAsync(); };
const icon = name => ({ color, focused }) =>
  <Ionicons name={focused ? name : `${name}-outline`} size={23} color={color} />;

function Tabs() {
  const { t, fs, rtl } = useApp();
  /* What the system has reserved at the bottom: a slim bar under gesture
     navigation, roughly twice that under three buttons, the home indicator on
     iOS, nothing on an old Android. The tab bar has to sit ON it, not under. */
  const insets = useSafeAreaInsets();
  /* Past this size the longest English label, "Prayer Times", no longer fits
     one line of a quarter of a 360px screen. Measured, not guessed: 85px of
     words in 80px of tab at fs(10.5) = 16. */
  const bar = tabBarFor({ rtl, fs, inset: insets.bottom });
  const label = text => ({ color }) => (
    <Text numberOfLines={2}
          /* LABEL, not these numbers again: the bar's height is worked out
             from them, so a size changed here and not there is a clipped
             word or a gap. */
          style={{ fontFamily: rtl ? F.arabic : F.sans, fontSize: fs(LABEL.size(rtl)),
                   lineHeight: fs(LABEL.line(rtl)), marginBottom: rtl ? 10 : 7,
                   includeFontPadding: false, textAlign: "center", color }}>{text}</Text>);
  return (
    <Tab.Navigator
      screenLayout={({ children, route }) => (
        <Boundary screen={route?.name}>{children}</Boundary>)}
      screenListeners={{ tabPress: tick }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.brand600,
        tabBarInactiveTintColor: C.muted,
        /* THE BAR HAS TO GROW WITH THE TEXT. Its height was fixed while the
           label scaled, so at the largest text size every label was sliced
           through the middle — on the one piece of chrome somebody touches
           all day. The base heights are what the design wants at normal size;
           whatever the line gains beyond that is added to the bar. */
        /* The bar follows the column. The website pins .tabbar to the same
           max-width:520px with margin-inline:auto, so on an iPad the tabs sit
           under the content they belong to instead of stretching the full
           width of the glass with four icons marooned in the middle. */
        /* Height and padding both: height alone leaves the icons centred in a
           taller bar, floating above the navigation instead of resting on it.
           Urdu and Arabic glyphs hang well below the baseline, so they get a
           taller bar; a wrapped two-word label gets a second line. The sums,
           and the reason they are not inline any more, are in src/chrome.js. */
        tabBarStyle: { backgroundColor: C.card, borderTopColor: C.line, paddingTop: 6,
                       width: "100%", maxWidth: COLUMN, alignSelf: "center",
                       height: bar.height, paddingBottom: bar.paddingBottom },
        /* The label is drawn here rather than left to React Navigation, which
           puts it on ONE line with no ellipsis: at the largest text size
           "Prayer Times" needed 85px and had 80, so the words were sliced down
           the middle. The website's .tab span is a plain span in a flex column
           with no nowrap — it wraps to "Prayer" over "Times", and .tabbar has
           no fixed height, so the bar grows under it. This does both. */
        sceneContainerStyle: { backgroundColor: C.paper },
      }}>
      <Tab.Screen name="HomeTab"    component={Home}        options={{ title: t("nav.home", "Home"),
                                                                         tabBarLabel: label(t("nav.home", "Home")), tabBarIcon: icon("home") }} />
      <Tab.Screen name="TimesTab"   component={PrayerTimes} options={{ title: t("nav.prayer_times", "Prayer Times"),
                                                                         tabBarLabel: label(t("nav.prayer_times", "Prayer Times")), tabBarIcon: icon("time") }} />
      <Tab.Screen name="EventsTab"  component={Events}      options={{ title: t("nav.events", "Events"),
                                                                         tabBarLabel: label(t("nav.events", "Events")), tabBarIcon: icon("calendar") }} />
      <Tab.Screen name="MoreTab"    component={More}        options={{ title: t("nav.more", "More"),
                                                                         tabBarLabel: label(t("nav.more", "More")), tabBarIcon: icon("ellipsis-horizontal") }} />
    </Tab.Navigator>
  );
}

/* DEEP LINKS. app.json already declares the `taiyabah` scheme, so the phone
 * knows which app a taiyabah:// URL belongs to — but without this, every such
 * link merely launches the app and lands on Home. This is what turns one into
 * a screen.
 *
 * It was added so App Store screenshots can be taken without a human: the
 * simulator has no way to tap, so `simctl openurl taiyabah://qibla` is the only
 * way to photograph anything but the first screen. It is not only that, though
 * — it is also what a notification needs to open the thing it is about, which
 * is why it maps the screens people are sent to rather than only the ones that
 * photograph well.
 *
 * Scoped to the custom scheme alone. No https prefix, so nothing this app does
 * starts intercepting ordinary web links, and a URL that matches no route here
 * is ignored rather than guessed at. */
const linking = {
  prefixes: ["taiyabah://"],

  /* Routed through expo-linking rather than left to React Navigation's default,
   * which reads React Native's own Linking module. The generated AppDelegate
   * forwards a URL like this:
   *
   *     return [super application:openURL:options:]
   *         || [RCTLinkingManager application:openURL:options:];
   *
   * and `||` short-circuits. Any Expo or OneSignal subscriber inside `super`
   * that claims the URL first means RCTLinkingManager is never called at all,
   * so React Native's Linking never hears about it and the deep link is lost
   * before any of this file runs. That is consistent with what was measured:
   * the scheme is registered, simctl reported the open as successful, the
   * config resolves `qibla` to Qibla, and the app still sat on Home.
   *
   * expo-linking listens inside the chain `super` walks, so it sees the URL
   * whoever else handles it. */
  async getInitialURL() {
    const url = await ExpoLinking.getInitialURL();
    if (url) console.log(`[deeplink] initial ${url}`);
    return url ?? null;
  },
  subscribe(listener) {
    const sub = ExpoLinking.addEventListener("url", ({ url }) => {
      console.log(`[deeplink] event ${url}`);
      listener(url);
    });
    return () => sub.remove();
  },

  config: {
    screens: {
      Tabs: { screens: { HomeTab: "home", TimesTab: "times",
                         EventsTab: "events", MoreTab: "more" } },
        /* `notices` is kept, pointing at Notifications. Every push already
           on a phone carries taiyabah://notices and nothing rewrites those,
           so dropping the path would turn every delivered notification into
           a tap that opens nothing. links.test.mjs holds this. */
        Notifications: "notices",
      Qibla:     "qibla",
      Ramadan:   "ramadan",
      KhatmListen: "khatm/:juz",
      Hajj:      "hajj",
      HajjCounter: "hajj/counter",
      HajjJourney: "hajj/journey/:journey",
      HajjBranch: "hajj/:branch",
      Quran:     "quran",
      Mushaf:    "mushaf",
      Timetable: "timetable",
      Zakat:     "zakat",
      Live:      "live",
      Alerts:    "alerts",
      Holidays:  "holidays",
      HallHire:  "hall",
      Marriage:  "marriage",
      NewBuild:  "donate",
        /* Opens the Sadaqah & Lillah screen straight on a frequency tab:
           taiyabah://give/daily for "£1 a day", give/friday for Friday Pay,
           give/monthly, give/once. The Giving component reads params.freq and
           falls back to "once" for anything it does not know, so a stale or
           mistyped link still lands on a working screen rather than nothing. */
      Giving:    "give/:freq",
      Portal:    "madrasah",
    },
  },
};

function AdaptiveStatusBar() {
  const { style } = useBarStyle();
  return <StatusBar style={style} />;
}

function Root() {
  const { t, tx, fs, lang, shotRoute } = useApp();

  /* WHERE THE PERSON IS, for the On air bar and nothing else.
   *
   * The bar has to know two things that only the navigator can answer: is the
   * Live screen the one on top (it stays away if so — the full player is
   * already there), and is a TAB screen showing (if a pushed screen is, the
   * tab bar is not on the glass and the bar has nothing to rest on). Both are
   * read off the container rather than guessed, because getting the second
   * one wrong leaves the bar floating in the middle of the Qurʼan. */
  const navRef = useNavigationContainerRef();
  const [where, setWhere] = React.useState({ onLive: false, onRec: false, onTabs: true });
  const lastScreen = React.useRef(null);
  const readWhere = React.useCallback(() => {
    let onLive = false, onRec = false, onTabs = true;
    try {
      const name = navRef.getCurrentRoute?.()?.name;
      /* A breadcrumb for the problem log, but only when the screen actually
         changes — onStateChange fires for a great deal more than that, and a
         trail of the same screen twenty times over says nothing. */
      if (name && name !== lastScreen.current) { lastScreen.current = name; breadcrumb("opened " + name); }
      onLive = name === "Live";
      /* The recordings bar shows on the browse screen and everywhere else, so
         the dars can be paused from any of them — it stays off only the full
         player, where the controls are already front and centre. */
      onRec = name === "RecordingPlayer";
      const root = navRef.getRootState?.();
      onTabs = !root || root.routes?.[root.index]?.name === "Tabs";
    } catch {}
    setWhere(w => (w.onLive === onLive && w.onRec === onRec && w.onTabs === onTabs)
      ? w : { onLive, onRec, onTabs });
  }, [navRef]);

  /* OPENING STRAIGHT ONTO A SCREEN, FOR THE STORE SCREENSHOTS ONLY.
   *
   * The listing needs a picture of the mushaf, the qibla and the zakat
   * calculator, and a simulator cannot tap. Deep links looked like the answer
   * and are not: `simctl openurl` does not open an app, it asks iOS to, and
   * iOS puts up "Open in Taiyabah Masjid?" with nobody there to answer. Every
   * screenshot taken that way was the springboard with a dialog over it.
   *
   * So the harness writes one key into the saved preferences before launching,
   * and this reads it. Nothing in the app ever writes shotRoute, nothing offers
   * it, and it defaults to absent — so for everyone who is not a screenshot
   * script this is exactly the app it was before: it opens on Home. Tabs is
   * kept underneath so back behaves normally in the photograph. */
  /* OPENING ON A GIVEN SCREEN, FOR THE STORE SCREENSHOTS ONLY.
   *
   * Two attempts failed before this one, both for the same underlying reason:
   * the linking machinery owns the navigator's initial state. initialState is
   * only consulted when linking supplies none, and navigating in onReady is
   * undone when linking resolves its own state a moment later. Either way the
   * app opened on Home, and a whole set of listing images came out as the home
   * screen under five different headlines.
   *
   * So when a shot route is set, linking is switched off for that launch and
   * initialState is left as the only thing deciding where the app opens.
   * Nothing contends, and there is no timing to lose.
   *
   * For everyone who is not a screenshot harness, shotRoute is absent, linking
   * is on exactly as before, and the app opens on Home. Tabs stays underneath
   * so back behaves normally in the photograph. */
  const shotState = shotRoute
    ? { index: 1, routes: [{ name: "Tabs" }, { name: shotRoute }] }
    : undefined;

  /* EVERY PUSHED SCREEN WEARS THE WEBSITE'S SHEET HEADER.
   *
   * There used to be two presets: `pushed`, a platform header in paper with an
   * ink title, and `bare`, no header at all. Neither is anything the website
   * does. Its sheets — all 28 of them — open under one plum bar carrying the
   * title and a Done pill, and `bare` screens were left drawing a chevron on
   * top of their own hero with no title line at all.
   *
   * The ← appears only when there is a sheet behind this one, which is what
   * navRenderUpBack() decides on the website and what canGoBack() decides
   * here.
   *
   * There used to be a gold "Done" pill on the right as well, closing the sheet
   * the same way the ← does. Two buttons for one action read as clutter on a
   * phone, so the Done pill is gone and the back arrow is the single way out —
   * the arrow it duplicated was always right there beside it. */
  const sheet = {
    header: ({ navigation, options }) => (
      <SheetTop title={options.title || ""}
                canBack={navigation.canGoBack()}
                onBack={() => navigation.goBack()}
                {...(options.sheetNav || {})} />
    ),
    contentStyle: { backgroundColor: C.paper },
  };
  /* Qibla, Alerts, Donate and Live are not sheets on the website: they are
   * four of its seven PAGES, and a page wears the app bar — the logo, the
   * society's name and the bell — not a sheet header. They draw their own. */
  const page = { headerShown: false, contentStyle: { backgroundColor: C.paper } };
  const pushed = sheet, bare = sheet;
  /* Hajj & Umrah is the one dark place in the app, and it is dark whatever
     the phone's theme says — so its screens must not be handed the paper
     background underneath. Without this the push animation slides a cream
     card in and the section paints over it a frame later, which reads as a
     flash every single time the section is opened. */
  const hajj = { ...sheet, contentStyle: { backgroundColor: HJ.ground } };

  return (
    /* The extra View is the On air bar's ground: it is not a screen and must
     * not be inside the navigator, or it would unmount with whatever screen
     * happened to be showing — which is the whole bug this exists to fix. */
    <View style={{ flex: 1 }}>
    {/* Keyed on the language so a switch rebuilds every title, in every stack,
      * rather than leaving yesterday's words in the headers. */}
    <NavigationContainer key={lang} ref={navRef} onReady={readWhere} onStateChange={readWhere}
                         linking={shotRoute ? undefined : linking} initialState={shotState}>
      {/* layout is the one place react-navigation lets a wrapper sit INSIDE
          each screen, which is what makes a fault recoverable: the header and
          the tab bar survive it, so "Try again" has something to go back to.
          Wrapping the navigator instead would take the whole app down with
          whichever screen threw. */}
      <Stack.Navigator
        screenLayout={({ children, route }) => (
          <Boundary screen={route?.name}>{children}</Boundary>)}>
        <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />

        {/* reading */}
        <Stack.Screen name="Quran"     component={Quran}    options={{ ...bare, title: t("quran.qur_an", "Qur'an") }} />
        <Stack.Screen name="Surahs"    component={Surahs}   options={{ ...pushed, title: t("quran.all_114_surahs", "All 114 sūrahs") }} />
        <Stack.Screen name="Surah"     component={Surah}    options={{ ...pushed, title: "" }} />
        <Stack.Screen name="Mushaf"    component={Mushaf}   options={{ ...pushed, title: t("quran.13_line_qur_an", "13-Line Qur'an"),
                                                                       headerStyle: { backgroundColor: "#15060F" },
                                                                       headerTintColor: C.goldBright,
                                                                       headerTitleStyle: { fontFamily: F.display, fontSize: fs(16), color: C.cream } }} />
        <Stack.Screen name="Bukhari"     component={Bukhari}     options={{ ...pushed, title: t("bukhari.title", "Ṣaḥīḥ al-Bukhārī") }} />
        <Stack.Screen name="BukhariBook" component={BukhariBook} options={({ route }) => ({ ...pushed, title: route.params?.name || "" })} />
        <Stack.Screen name="BukhariHadith" component={BukhariHadith} options={({ route }) => ({ ...pushed, title: route.params?.name || "" })} />
        {/* Daily Adhkār draws its own hero over the menu of six, so no header. */}
        <Stack.Screen name="Athkar"    component={Athkar}    options={{ ...sheet, title: t("athkar.daily_athkar", "Daily Athkār") }} />
        <Stack.Screen name="AthkarSet" component={AthkarSet}
          options={({ route }) => ({ ...pushed,
            title: [t("athkar.morning_evening", "Morning & Evening"),
                    t("athkar.after_every_salah", "After Every Ṣalāh"),
                    t("athkar.before_sleep", "Before Sleep")][route.params?.n] || "" })} />
        {/* Its own screen, not a mode of the Hajj counter: the two keep
            separate counts on purpose. See screens/Tasbih.jsx. */}
        <Stack.Screen name="Tasbih"   component={Tasbih}   options={{ ...pushed, title: t("tasbih.tasbih_counter", "Tasbīḥ Counter") }} />
        <Stack.Screen name="Duas"     component={Duas}     options={{ ...pushed, title: t("duas.everyday_du_as", "Everyday Duʿās") }} />
        <Stack.Screen name="Rabbanas" component={Rabbanas} options={{ ...pushed, title: t("rabbanas.40_rabbana", "40 Rabbanā") }} />

        {/* the masjid */}
        <Stack.Screen name="Qibla"     component={Qibla}     options={page} />
        <Stack.Screen name="Live"      component={Live}      options={page} />
        <Stack.Screen name="Recordings" component={Recordings} options={page} />
        {/* The immersive player slides up like a now-playing sheet; its own
            down-chevron dismisses it. It owns no sound, so dismissing it does
            not stop the dars — the player lives above this navigator. */}
        <Stack.Screen name="RecordingPlayer" component={RecordingPlayer}
                      options={{ ...page, presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="Videos"    component={Videos}    options={{ ...sheet, title: t("vids.videos_bayaans", "Videos & bayaans") }} />
        <Stack.Screen name="Timetable" component={Timetable} options={{ ...sheet, title: t("times.monthly_timetable", "Monthly timetable") }} />
        <Stack.Screen name="Zakat"     component={Zakat}     options={{ ...bare, title: t("zakat.zakat_calculator", "Zakat calculator") }} />
        <Stack.Screen name="Ramadan"   component={Ramadan}   options={{ ...bare, title: t("ramadan.ramadan", "Ramadan") }} />
        <Stack.Screen name="KhatmListen" component={KhatmListen} options={{ ...pushed, title: t("listen.listen", "Listen") }} />
        <Stack.Screen name="Hajj"      component={Hajj}      options={{ ...hajj, title: t("marriage.hajj_umrah", "Hajj / Umrah") }} />
        <Stack.Screen name="HajjCounter" component={HajjCounter} options={{ ...hajj, title: t("hajj.the_counters", "The counters") }} />
        <Stack.Screen name="HajjJourney" component={HajjJourney}
                      options={{ ...hajj, title: t("marriage.hajj_umrah", "Hajj / Umrah") }} />
        {/* One screen for every branch, so the title comes from the data
            rather than from eight near-identical route registrations. */}
        <Stack.Screen name="HajjBranch" component={HajjBranch}
          options={({ route }) => ({ ...hajj,
            title: (branchById(route?.params?.branch) || {}).title
                || t("marriage.hajj_umrah", "Hajj / Umrah") })} />
        <Stack.Screen name="Holidays"  component={Holidays}  options={{ ...sheet, title: t("hol.holiday_planner", "Holiday Planner") }} />
        {/* The donate page: one of the website's seven, so it wears the app
            bar rather than a sheet header. */}
        <Stack.Screen name="NewBuild"  component={NewBuild}  options={page} />
        <Stack.Screen name="Giving"    component={Giving}    options={{ ...sheet, title: t("giving.sadaqah_lillah", "Sadaqah & Lillah") }} />

        {/* services with a form behind them */}
        <Stack.Screen name="Marriage"  component={Marriage}  options={{ ...sheet, title: t("marriage.marriage", "Marriage") }} />
        <Stack.Screen name="HallHire"  component={HallHire}  options={{ ...sheet, title: t("hallhire.hall_room_hire", "Hall / Room Hire") }} />
        <Stack.Screen name="Advice"    component={Advice}    options={{ ...sheet, title: t("advice.imams_advice", "Imams’ Advice") }} />
        <Stack.Screen name="Membership" component={MembershipScreen}
                      options={{ ...sheet, title: t("member.membership", "Membership") }} />
        <Stack.Screen name="Collect"   component={Collect}   options={{ ...sheet, title: t("collect.charity_collections", "Charity Collections") }} />

        {/* settings */}
        <Stack.Screen name="Alerts"  component={Alerts}  options={page} />
        {/* Where the bell goes. It used to go to the Notices tab, which was
            the same screen you reached by pressing the tab — two doors onto
            one room. Events took the calendar half; this is the other. */}
        <Stack.Screen name="Notifications" component={Notifications} options={page} />
        <Stack.Screen name="Prefs"   component={Prefs}   options={{ ...sheet, title: t("sysprefs.system_preferences", "System Preferences") }} />
        <Stack.Screen name="Portal"  component={Portal}  options={{ ...sheet, title: t("portals.madrasah_portal", "Madrasah Portal") }} />
        <Stack.Screen name="Privacy" component={Privacy} options={{ ...sheet, title: t("privacy.privacy_notice", "Privacy notice") }} />
        <Stack.Screen name="Help"    component={Help}    options={{ ...sheet, title: t("help.title", "Help") }} />
        <Stack.Screen name="Curriculum" component={Curriculum} options={{ ...sheet, title: tx(SHEETS.curriculum?.title) }} />

        {/* the masjid's own prose, straight from the website */}
        {Object.entries(SHEET).map(([name, id]) => (
          <Stack.Screen key={name} name={name} component={sheetScreen(id)}
            options={{ ...sheet, title: tx(SHEETS[id]?.title) }} />
        ))}
      </Stack.Navigator>
    </NavigationContainer>
    <OnAirBar onLive={where.onLive} onTabs={where.onTabs}
              onGo={() => { try { navRef.navigate("Live"); } catch {} }} />
    {/* The recordings player's away-from-screen control, the twin of the On air
        bar. Only one of the two is ever up: the stream and a recording cannot
        both be playing (src/audio-bus.js), so they never stack. */}
    <RecBar onRec={where.onRec} onTabs={where.onTabs}
            onGo={() => { try { navRef.navigate("RecordingPlayer"); } catch {} }} />
    </View>
  );
}

export default function App() {
  /* THE FONTS ARE BUILT IN, not fetched.
   *
   * They used to be loaded at runtime with useFonts(), which asks expo-asset
   * for each file. In a release build with no expo-updates there is no local
   * asset map, and expo-asset's shortcut for already-present files only covers
   * images — a font has no width or height, so it fell through and tried to
   * DOWNLOAD a bare Android resource name as if it were a URL. Every font in
   * the app failed that way, with one line in the log:
   *
   *     fonts did not load: Call to function 'ExpoAsset.downloadAsync' has
   *     been rejected.
   *
   * The app then drew in whatever the system had — and because every icon in
   * this app is a glyph in a font, that is why no icon existed, the back
   * chevrons included. A timeout was put over the top of this earlier, which
   * stopped the app hanging and let the real fault ship.
   *
   * They are now listed in app.json and copied into the build by the expo-font
   * plugin, so Android registers them before a line of JavaScript runs. A file
   * named ionicons.ttf registers the family @expo/vector-icons asks for, so
   * the icons are simply there — no loading, nothing to fail, and nothing to
   * wait for before the first frame. */
  React.useEffect(() => {
    /* Said out loud so the Android test can assert it rather than take a
     * screenshot's word for it. */
    try { console.log("fonts available: " + Font.getLoadedFonts().join(", ")); } catch {}
    /* Started here and nowhere else. Initialising does NOT ask for permission
     * and does not subscribe anybody — it only makes the SDK ready, so that
     * when somebody does say yes there is something to say yes to. */
    startPush();

    /* Restore what was downloaded last time FIRST, so a phone with no signal
       already has the year it fetched before, then ask for anything newer.
       Neither blocks a frame: the bundled file is in memory from the start,
       so the app always has times to draw while this happens. */
    restoreTimetable().finally(() => { syncTimetable(); });

    /* Coming back to the app is the moment worth asking again whether the
       masjid is reachable. A phone that has been in a pocket has usually been
       somewhere with signal since, and the offline bar should be gone before
       anybody reads it. reach.js only acts on this while the answer is still
       no, so on a working connection it costs nothing. */
    const sub = AppState.addEventListener("change", s => { if (s === "active") wokeUp(); });
    return () => { try { sub.remove(); } catch {} };
  }, []);

  /* Shown only while the settings store answers, which has its own ceiling in
     store.jsx. Expo hides its splash on the first frame, so without this there
     would be a flash of white before the plum. */
  const veil = <View style={{ flex: 1, backgroundColor: C.brand900 }} />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
    <BarStyleProvider>
      {/* Light while a plum header is under the status bar, dark once cream
          has scrolled up to it. See src/barstyle.jsx — there is deliberately no
          band painted behind the clock any more. */}
      <AdaptiveStatusBar />
      {/* The outer one, for a fault outside any screen — in the provider, the
          navigation container, the first-run card. Rarer, and the only thing
          it can offer is a retry, but a retry beats a white screen. */}
      <Boundary>
        <AppProvider fallback={veil}>
          {/* The radio lives here, above the navigator, because a stream that
              is unloaded when a screen unmounts is not a radio. See
              src/live-audio.jsx. */}
          <LiveAudioProvider>
          {/* The recordings player sits under the live one so it inherits the
              app-wide audio mode the live provider sets. The two never sound at
              once — src/audio-bus.js keeps one output between them. */}
          <RecordingsAudioProvider>
          {/* The khatm reciter, under the other two so it inherits the app-wide
              audio mode. It is a provider, not part of the Listen screen, so a
              juzʼ keeps playing when the reader taps through to the muṣḥaf to
              read along. One output between all three — src/audio-bus.js. */}
          <KhatmAudioProvider>
          <Root />
          {/* Over the app, under the first-run card, and never over a sheet it
              would be explaining nothing about. */}
          <Offline />
          {/* A newer native build is in the store — one dismissible bar, over
              the app and under the first-run card, that opens the store. Shows
              nothing unless the installed version is genuinely behind. */}
          <UpdateBanner />
          {/* A gentle, once-in-a-while invitation to review the app — shows
              only after a few opens over a few days, and never nags. */}
          <ReviewPrompt />
          <FirstRun />
          {/* Re-arms the rolling week on launch and on every return to the
              app. Without it the reminders stop after seven days and nothing
              says so — see the header of keep-reminders.jsx. */}
          <KeepReminders />
          <KeepActivity />
          </KhatmAudioProvider>
          </RecordingsAudioProvider>
          </LiveAudioProvider>
        </AppProvider>
      </Boundary>
      {/* Last, so it sits over the app — and only over it. The app is mounted
          and live underneath from the first frame; this never gates it, never
          takes a touch, and takes itself away on a timer whatever happens. */}
      <Opening />
      {/* Inside the provider, because it needs the saved preferences to know
          whether this phone has already been offered reminders. */}
    </BarStyleProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
