/* The prayer engine, ported from the web app's own logic so the two cannot
 * disagree. One timetable, one set of rules.
 *
 * The timetable is the committee's published one, keyed by date. Maghrib's
 * jamāʿah is the same minute it begins — that is the masjid's practice, not a
 * rounding error, and the data says so explicitly in `notes`.
 */
/* Not the bundled file directly any more: timetable.js seeds itself from it
 * and lays the committee's published year over the top, so this reads whatever
 * is current without knowing or caring where it came from. */
import { dayRecord, yearsHeld } from "./timetable";

/* EVERY TIME IN THIS APP IS LONDON'S, not the phone's.
 *
 * Ported from the web app, which learned it the hard way: a device in Dubai
 * showed Fajr "in 15 min" when it was three hours away, and one in New York
 * showed the previous day's timetable altogether. The published timetable is
 * London wall-clock with BST baked in, so the question "what time is it" has
 * to be asked of London.
 *
 * nowLondon() returns an instant whose ordinary local getters read as London's
 * wall clock, so everything downstream — the day key, the next jamāʿah, the
 * countdown — works unchanged. On a phone already set to London the shift is
 * exactly zero, so nothing changes for almost everyone. */
function londonParts(real) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London", hour12: false,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(real);
  const g = t => Number(parts.find(x => x.type === t).value);
  return { y: g("year"), mo: g("month"), d: g("day"),
           /* some engines hand back 24 at midnight */
           h: g("hour") % 24, mi: g("minute"), s: g("second") };
}

/* The instant is a parameter with a default, so a test can ask what London's
 * clock said at a given moment. Every caller passes nothing and gets exactly
 * what it got before. */
export function nowLondon(real = new Date()) {
  try {
    const p = londonParts(real);
    const asUTC = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
    return new Date(asUTC + real.getTimezoneOffset() * 60000);
  } catch { return new Date(); }   // no Intl timezone data: fall back rather than break
}

/* The real instant at which a London wall-clock time on a London calendar day
 * occurs — which is what an alarm has to be set for. Only the reminders need
 * this; everything on screen works in London's own terms. */
export function londonInstant(date, hhmm) {
  const [h, mi] = hhmm.split(":").map(Number);
  const guess = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), h, mi, 0);
  try {
    const p = londonParts(new Date(guess));
    const offset = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - guess;
    return new Date(guess - offset);
  } catch { const x = new Date(date); x.setHours(h, mi, 0, 0); return x; }
}

export const NAMES = {
  fajr:    { en: "Fajr",    ar: "الفجر" },
  sunrise: { en: "Sunrise", ar: "الشروق" },
  zuhr:    { en: "Zuhr",    ar: "الظهر" },
  asr:     { en: "Asr",     ar: "العصر" },
  maghrib: { en: "Maghrib", ar: "المغرب" },
  isha:    { en: "Isha",    ar: "العشاء" },
};
export const ORDER = ["fajr", "zuhr", "asr", "maghrib", "isha"];

/* THE MIDDAY PRAYER IS NAMED BY THE DAY IT FALLS ON. On a Friday the jamāʿah
   is Jumuʿah — that is what the board outside says, what the khaṭīb says, and
   what a message arriving on somebody's phone should say.

   isJumuah() below answers that for the NEXT prayer, which is what the home
   card and the Dynamic Island need, and they have said Jumuʿah correctly for
   months. Everything else read NAMES[key] directly and so said "Zuhr" every
   Friday: the prayer-times list, the strip on the home screen, and — the one
   that actually reached people — the local reminder, which announced "Zuhr
   jamāʿah in 10 min" at the exact moment the masjid was filling for Jumuʿah.
   The web push from worker/worker.js had the rule; the app's own did not, so
   the same event arrived under two different names depending on which path
   delivered it.

   This answers it for a prayer on a GIVEN DAY, which is what a list of five
   and a reminder queued three days ahead both need. `k` is the i18n suffix,
   so a caller does t(`prayer.${n.k}`, n.en) and gets the Friday name
   translated like any other. */
export function nameFor(key, when = nowLondon()) {
  if (key === "zuhr" && new Date(when).getDay() === 5)
    return { k: "jumuah", en: "Jumuʿah", ar: "الجمعة" };
  return { k: key, ...NAMES[key] };
}

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function dayFor(date = nowLondon()) {
  return dayRecord(iso(date));
}

/* The Islamic date right now — which is NOT the same question as "which
 * Gregorian day is it".
 *
 * The Hijri day turns over at sunset, not midnight: once Maghrib has entered,
 * the date is already the next day's, while the Gregorian date holds until
 * 00:00. The congregation asked for this directly — a notice posted "after
 * ʿIshāʾ tonight" belongs to tomorrow's Hijri date, and showing today's until
 * midnight reads as a day behind.
 *
 * The published timetable lists each Gregorian row's Hijri date for THAT day's
 * daytime (5 Oct → 24 Rabī al-Thānī, 6 Oct → 25), so after today's Maghrib the
 * current Hijri date is simply the next row's string — no second calculation
 * that could drift from the printed calendar. Before Maghrib, and whenever the
 * next day is off the end of the timetable, it is today's row unchanged.
 *
 * This is for the LIVE date only. A screen browsing a chosen day still wants
 * that day's printed Hijri date as it stands, so it reads `.hijri` directly. */
export function hijriNow(now = nowLondon()) {
  const today = dayFor(now);
  if (!today) return "";
  const mg = today.begins && today.begins.maghrib;
  if (mg && (now.getHours() * 60 + now.getMinutes()) >= mins(mg)) {
    const t = new Date(now); t.setDate(t.getDate() + 1);
    const tom = dayFor(t);
    if (tom && tom.hijri) return tom.hijri;
  }
  return today.hijri || "";
}

/* The years the app can actually answer for, so a screen with no times for
 * today can say WHICH years it has rather than just failing. */
export { yearsHeld };

const mins = hhmm => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/* 24h to the way people actually say it. */
export function pretty(hhmm) {
  let [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, "0")} ${suffix}`;
}

/* Which jamāʿah is next, and how long until it.
 * After the last one of the day it rolls to tomorrow's Fajr, because "next"
 * has to mean something at 11pm too. */
export function nextJamaah(now = nowLondon()) {
  const today = dayFor(now);
  if (!today) return null;
  const nowM = now.getHours() * 60 + now.getMinutes();

  for (const key of ORDER) {
    const at = today.jamaat[key];
    if (at && mins(at) > nowM) {
      return { key, at, minutesAway: mins(at) - nowM, begins: today.begins[key], tomorrow: false };
    }
  }
  const t = new Date(now); t.setDate(t.getDate() + 1);
  const tom = dayFor(t);
  if (!tom) return null;
  return {
    key: "fajr", at: tom.jamaat.fajr, begins: tom.begins.fajr, tomorrow: true,
    minutesAway: 24 * 60 - nowM + mins(tom.jamaat.fajr),
  };
}

/* On Friday the midday jamāʿah is Jumuʿah, and saying "Zuhr" on the one day
 * it is not Zuhr is the sort of thing a masjid gets told about.
 *
 * The rule was written inline on the home screen. It is here because the
 * Dynamic Island has to say the same word as the screen behind it, and two
 * copies of a rule about Fridays is one that will be right on one of them. */
export function isJumuah(next, now = nowLondon()) {
  if (!next || next.key !== "zuhr") return false;
  const day = new Date(now);
  if (next.tomorrow) day.setDate(day.getDate() + 1);
  return day.getDay() === 5;
}

/* The countdown lives in dates.js now: it is the one string on the home screen
 * that is built from a number, and it has to be sayable in four languages. */
