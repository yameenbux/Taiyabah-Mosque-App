/* The live install/open count, sent from the app itself.
 *
 * The stores count downloads but never in real time, and OneSignal counts only
 * devices that took push. The trustees wanted the live figure that matters —
 * installs that have actually been opened — so the app tells its own database,
 * once a day, through app_seen() (db/185). One anonymous row per device: a
 * random id made on the phone, the platform, the app version, and the country
 * the edge already knows. No name, no account, no device id, nothing that
 * identifies anybody; the table is deny-all and only the definer function writes
 * it. See db/185_app_install_tracking.sql.
 *
 * It is best-effort and completely silent: it never blocks a launch, never shows
 * anything, and swallows every error. A phone with no signal simply counts next
 * time it opens with one.
 */
import { Platform } from "react-native";
import Constants from "expo-constants";
import { call, MASJID } from "./supabase";
import { nowLondon } from "./prayer";
import { due, dayKey, newAnon } from "./install-ping-core";

/* Required where it is used, not at the top, so importing this module does not
 * drag the native storage module in — the same reason timetable.js does it. */
const store = () => require("@react-native-async-storage/async-storage").default;

const ANON_KEY = "install.anon";    // this device's anonymous id, made once
const PING_KEY = "install.lastPing"; // the day key of the last ping sent

export async function pingInstall(now = nowLondon()) {
  /* An install is a phone. The web build is the website in a shell and is
     counted as the website, so only the two native platforms report here. */
  if (Platform.OS !== "ios" && Platform.OS !== "android") return;
  try {
    const S = store();
    let anon = await S.getItem(ANON_KEY);
    if (!anon) { anon = newAnon(); await S.setItem(ANON_KEY, anon); }

    const today = dayKey(now);
    if (!due(await S.getItem(PING_KEY), today)) return;   // already counted today

    const res = await call("app_seen", {
      p_masjid: MASJID,
      p_anon: anon,
      p_platform: Platform.OS,
      p_version: Constants.expoConfig?.version || null,
    });
    /* Only remember the day once the masjid actually answered. call() returns
       null when it could not be reached, and on that we leave PING_KEY alone so
       the next open tries again rather than skipping the day silently. */
    if (res) await S.setItem(PING_KEY, today);
  } catch { /* telemetry must never break a launch */ }
}
