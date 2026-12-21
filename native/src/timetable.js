/* Where the prayer times come from.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * THE TIMETABLE USED TO BE A FILE INSIDE THE APP and nothing else, which gave
 * it a hard stop: 365 days, 1 January to 31 December 2026, and on New Year's
 * Day 2027 the app has no prayer times at all. Fixing that meant a new
 * release, a Play review, and every single person updating — anybody who did
 * not would simply have no times.
 *
 * The committee's own database has held the published timetable all along —
 * prayer_year() is the same call the website makes — so the app asks for it
 * instead. The committee uploads next year once from the admin side, presses
 * publish, and every phone has it the next time it has signal. Nobody is
 * waiting on a release and nobody is left behind.
 *
 * The bundled file stays as the floor, not the ceiling: a phone that has
 * never had signal still shows 2026 correctly, exactly as it does today. The
 * downloaded year is laid OVER it, so this can only ever be an improvement on
 * what is already there.
 */
import BUNDLED_2026 from "./data/timetable-2026.json";
import BUNDLED_2027 from "./data/timetable-2027.json";

/* BOTH YEARS SHIP. The bundle used to be 2026 alone, which meant a phone that
 * had never had signal — a new install in a dead spot, a phone with data off —
 * had prayer times until 31 December 2026 and a blank screen on New Year's
 * Day. The downloaded year fixes that for everybody who connects, and the
 * bundle is exactly the floor for everybody who does not.
 *
 * Later years are laid over earlier ones, so a year present in both takes the
 * later file. They do not overlap today; the spread order is what makes that
 * safe if one ever carries a correction to the other. */
const BUNDLED = {
  days: { ...BUNDLED_2026.days, ...BUNDLED_2027.days },
};
import { call, MASJID } from "./supabase";

/* Required where it is used rather than at the top, so that importing this
 * module — and so prayer.js, and so anything that needs the prayer arithmetic
 * — does not drag a native storage module in with it. A module that reads
 * from disk should do it when asked, not when loaded, and it is what lets the
 * tests run the real code under plain Node. */
const store = () => require("@react-native-async-storage/async-storage").default;

const CACHE = "timetable.years";       // { [year]: { days, at, tried } }
const MAX_AGE_DAYS = 400;              // a year is still a year; older is stale

/* HOW OFTEN A PHONE IS ALLOWED TO ASK.
 *
 * syncTimetable() runs on every launch and fetchYear() used to go to the
 * database every single time, cache or no cache. One year is 45KB, it asks
 * for two, and a congregation of five thousand opening the app four times a
 * day is around 27GB a month — against a free allowance of five. The app
 * would have stopped being able to fetch anything within the first week of
 * being announced, and the failure would arrive as prayer times quietly not
 * updating.
 *
 * A published timetable does not change. It is re-checked weekly so that a
 * correction by the committee still reaches people, which is three orders of
 * magnitude less traffic than asking on every launch. A year that is not
 * published yet answers empty — cheap, but not free — so that is asked for
 * twice a day rather than every time the app opens. */
const HOLD_DAYS = 7;                   // we already have it: re-check weekly
const RETRY_HOURS = 12;                // not published yet: ask again later

/* The day map everything reads, seeded from the file that ships with the app.
 * Downloaded years are merged in on top, so a year we have both ways takes the
 * committee's current version rather than the one frozen at build time. */
let DAYS = { ...BUNDLED.days };

const listeners = new Set();
const announce = () => { for (const fn of listeners) { try { fn(); } catch {} } };

/* Screens read the timetable synchronously, so when a download lands they have
 * to be told to look again. */
export function onTimetable(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function dayRecord(iso) { return DAYS[iso] || null; }

/* The whole map, for the one caller that has to scan it — Home looking for
   the first of Ramadan. */
export function allDays() { return DAYS; }

/* Which years we can actually answer for — what the "outside the published
 * timetable" message needs in order to say WHICH years are published. */
export function yearsHeld() {
  const ys = new Set();
  for (const k of Object.keys(DAYS)) ys.add(Number(k.slice(0, 4)));
  return [...ys].sort();
}

/* "Official 2027 Salah Timetable (1448–1449 AH)" — built from the figures
 * rather than carried as a string, because the string that shipped with the
 * app names 2026 and would have sat under every year after it saying so. The
 * hijri span comes out of the days themselves. The committee's own note on a
 * year is NOT used: it is an internal record ("Seeded from build-inputs…"),
 * not something to put in front of a congregation. */
export function sourceFor(year) {
  const keys = Object.keys(DAYS).filter(k => k.startsWith(`${year}-`)).sort();
  if (!keys.length) return null;
  const ah = k => (DAYS[k]?.hijri?.match(/(\d+)\s*AH/) || [])[1];
  const a = ah(keys[0]), b = ah(keys[keys.length - 1]);
  const span = a && b ? (a === b ? ` (${a} AH)` : ` (${a}\u2013${b} AH)`) : "";
  return `Official ${year} Salah Timetable${span}`;
}

const pad = n => String(n).padStart(2, "0");

/* prayer_year() hands back one compact array per day, in the column order the
 * table declares. Written out rather than destructured so that a column added
 * to the middle of it one day is a visible break here instead of a silently
 * shifted time. */
function fromRows(year, rows) {
  const days = {};
  for (const r of rows) {
    if (!Array.isArray(r) || r.length < 14) continue;
    const [month, day, hijri,
           fajrB, fajrJ, sunrise,
           zuhrB, zuhrJ, asrB, asrJ,
           maghrib, ishaB, ishaJ, jummah] = r;
    const rec = {
      hijri: hijri || "",
      begins: { fajr: fajrB, sunrise, zuhr: zuhrB, asr: asrB, maghrib, isha: ishaB },
      /* Maghrib's jamāʿah is the minute it begins — the masjid's practice, and
         why the table carries one column for it rather than two. */
      jamaat: { fajr: fajrJ, zuhr: zuhrJ, asr: asrJ, maghrib, isha: ishaJ },
    };
    if (jummah) {
      const [first, second] = String(jummah).split(",").map(s => s.trim());
      if (first) rec.jummah = second ? { first, second } : { first };
    }
    days[`${year}-${pad(month)}-${pad(day)}`] = rec;
  }
  return days;
}

const merge = days => { if (days && Object.keys(days).length) { DAYS = { ...DAYS, ...days }; return true; } return false; };

const readCache = async () => {
  try { return JSON.parse(await store().getItem(CACHE)) || {}; } catch { return {}; }
};

/* Restore what we downloaded last time BEFORE asking for anything. A phone
 * with no signal in January 2027 then still has the year it fetched in
 * December, which is the entire point. */
export async function restoreTimetable() {
  const cache = await readCache();
  let any = false;
  for (const [year, held] of Object.entries(cache)) {
    if (!held?.days) continue;
    if (Date.now() - (held.at || 0) > MAX_AGE_DAYS * 864e5) continue;
    any = merge(held.days) || any;
  }
  if (any) announce();
}

/* Asks for one year and keeps it. An unpublished year comes back empty — the
 * committee uploading next year's figures does not put them in front of
 * anybody until they press publish — so an empty answer is left alone rather
 * than cached over something that works.
 *
 * `force` is for the one caller that means it: somebody pulling to refresh,
 * who is entitled to ignore every interval above. */
export async function fetchYear(year, { force = false } = {}) {
  const cache = await readCache();
  const held = cache[year];
  const have = !!(held && held.days && Object.keys(held.days).length);

  if (!force) {
    const since = Date.now() - Number((have ? held.at : held && held.tried) || 0);
    if (have && since < HOLD_DAYS * 864e5) return false;
    if (!have && held && since < RETRY_HOURS * 36e5) return false;
  }

  try {
    /* The slug is not optional. prayer_year() used to work out the masjid on
       its own; since the database took on more than one it answers 400 to a
       call that does not name one, and call() turns any non-200 into null —
       so a missing slug here reads exactly like an unpublished year. The app
       then sits on the bundled timetable for ever, looking healthy, and the
       first anyone knows is the morning it has no times to show. */
    const rows = await call("prayer_year", { p_masjid: MASJID, p_year: year });
    if (!Array.isArray(rows) || rows.length === 0) {
      /* Remember the ASK, not the answer. Without this an unpublished year is
         requested on every launch for as long as it stays unpublished, which
         for next year's timetable is most of the year. */
      cache[year] = { ...(held || {}), tried: Date.now() };
      await store().setItem(CACHE, JSON.stringify(cache)).catch(() => {});
      return false;
    }

    const days = fromRows(year, rows);
    if (!merge(days)) return false;

    cache[year] = { days, at: Date.now(), tried: Date.now() };
    await store().setItem(CACHE, JSON.stringify(cache)).catch(() => {});
    announce();
    return true;
  } catch {
    return false;                      // no signal is not an error worth showing
  }
}

/* A published timetable is treated as fixed and re-checked only weekly (see
 * HOLD_DAYS). That is right almost always — but a committee DOES occasionally
 * move a jamāʿah time mid-season, and then every phone sits on the old time for
 * up to a week. SYNC_EPOCH is the escape hatch: bump it, ship it over-the-air,
 * and the next launch re-pulls the published timetable ONCE, ignoring the hold,
 * then re-arms the reminders (keep-reminders.jsx listens for the change). It is
 * best-effort — a phone with no signal on that launch falls back to the weekly
 * hold — and it forces exactly once per bump, so it does not undo the hold.
 *
 * 2026-12: Isha jamāʿah moved to 18:30 (6:30pm) until early January. */
const SYNC_EPOCH = "2026-12-21-isha";
const EPOCH_KEY  = "timetable.syncEpoch";

/* This year and next. Next year is asked for ALL year rather than in December,
 * because the phone that matters is the one that will not have signal when it
 * is needed, and the committee publishes when they publish. Before they have,
 * the answer is empty and costs one request. */
export async function syncTimetable(now = new Date()) {
  const y = now.getFullYear();
  let forced = false;
  try { forced = (await store().getItem(EPOCH_KEY)) !== SYNC_EPOCH; } catch {}
  await fetchYear(y, { force: forced });
  await fetchYear(y + 1, { force: forced });
  /* Mark the one-time force done after the attempt. A phone offline this launch
     misses it and the weekly hold still catches the change within the week. */
  if (forced) { try { await store().setItem(EPOCH_KEY, SYNC_EPOCH); } catch {} }
}
