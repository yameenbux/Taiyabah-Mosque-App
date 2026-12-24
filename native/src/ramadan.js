/**
 * Where we are in Ramadan — behind, tonight, and still to come.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * WHAT THIS IS FOR. The Ramadan screen shows one night pinned at the top with
 * everything still ahead beneath it, and folds the nights already kept into a
 * single row. Deciding WHICH night that is turns out to be the whole problem,
 * so it lives here, on its own, where it can be tested — rather than inside a
 * screen where it cannot.
 *
 * THE ROLLOVER IS AT FAJR, NOT MIDNIGHT, and this is the reason the module
 * exists. Taraweeh for the twenty-fourth night is prayed on the EVENING of
 * the day the timetable calls 24 Ramadan, and it carries on past midnight for
 * anyone sitting with the Qur'an afterwards. Roll the screen over at midnight
 * and the night folds itself away while people are still in the masjid
 * praying it. So a moment before Fajr still belongs to the night before, and
 * the day the screen is "on" is the day whose fast is about to begin.
 *
 * NOTHING IS IMPORTED ON PURPOSE. It takes `now` and the timetable's own days
 * as arguments, so the tests run the real code under plain Node and a wrong
 * answer is a failing test rather than something somebody notices in Ramadan.
 * The same reason qibla.js is written this way.
 *
 * THE LENGTH OF THE MONTH IS NOT ASSUMED. Ramadan is twenty-nine days or
 * thirty, and which one is the masjid's business, not this file's: the total
 * is counted out of the timetable the committee published. A thirty-day month
 * reads one juz a night and ends on juz 30; a twenty-nine-day month does not,
 * and that is the committee's arrangement to make rather than ours to paper
 * over.
 */

/* The timetable writes "7 Ramadan 1447 AH", but Ramadhan and Ramaḍān both
   turn up in real calendars, so all three are matched.

   The letters are written out rather than stripped of their marks with an
   NFD normalise: a ̀-ͯ range in the source reads, to
   check-glyphs.mjs, as a combining mark the app draws and no bundled font
   has — a false failure on a character that is never drawn at all. This also
   matches how Home.jsx already finds the first of the month. */
const RAMADAN = /^rama[dḍ]h?[aā]n$/i;

export function isRamadanMonth(name) {
  return RAMADAN.test(String(name || "").trim());
}

/* { day, month, year } out of a timetable record's hijri line, or null. */
export function hijriOf(rec) {
  const m = String((rec && rec.hijri) || "").match(/^(\d+)\s+(.+?)\s+(\d+)/);
  if (!m) return null;
  return { day: parseInt(m[1], 10), month: m[2].trim(), year: parseInt(m[3], 10) };
}

const pad = n => String(n).padStart(2, "0");
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/* THE DAY THE SCREEN IS ON. Before Fajr, that is still yesterday — see the
   rollover note above. A day the timetable does not carry, or one with no Fajr
   in it, is left alone rather than guessed at. */
export function activeDate(now, days) {
  const today = isoOf(now);
  const fajr = days && days[today] && days[today].begins && days[today].begins.fajr;
  if (!fajr) return today;
  const [h, mi] = String(fajr).split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(mi)) return today;
  if (now.getHours() * 60 + now.getMinutes() >= h * 60 + mi) return today;
  const y = new Date(now.getTime());
  y.setDate(y.getDate() - 1);
  return isoOf(y);
}

/* Every day of ONE Ramadan, in order. Filtered by the AH year as well as the
   month, because a timetable can hold two of them: the Islamic year is eleven
   days shorter, so a Gregorian year occasionally carries Ramadan twice. */
function monthDays(days, year) {
  return Object.keys(days || {})
    .filter(iso => {
      const h = hijriOf(days[iso]);
      return h && h.year === year && isRamadanMonth(h.month);
    })
    .sort();
}

/* ---- the recitation plan, read from the masjid's own data --------------- *
 *
 * NOT ONE JUZ A NIGHT. The masjid reads about 1¼ juz a night so the Qur'an is
 * completed — the khatm — on the 27th, an odd night and the likeliest Laylat
 * al-Qadr, rather than on the 30th. The plan is the committee's own
 * (`recitation` in ramadan/content.js): `reach` is the muṣḥaf page the
 * recitation REACHES by the end of each pinned night; nights left unpinned are
 * filled evenly between their neighbours, so the committee pins only what the
 * ḥuffāẓ actually fix. Everything here is arithmetic on page numbers — the juz
 * LABEL is the screen's job, from mushaf.json — so this file still imports
 * nothing and the tests run it under plain Node.
 */
export function reachByNight(recitation) {
  if (!recitation || !recitation.reach) return null;
  const pinned = recitation.reach;
  const nights = Object.keys(pinned).map(Number);
  const khatm = recitation.khatmNight || (nights.length ? Math.max(...nights) : 0);
  if (!khatm) return null;

  const end = new Array(khatm + 1).fill(null);
  end[0] = 0;
  for (let n = 1; n <= khatm; n++) {
    const v = pinned[n] != null ? pinned[n] : pinned[String(n)];
    if (v != null) end[n] = Number(v);
  }
  if (end[khatm] == null && recitation.totalPages) end[khatm] = Number(recitation.totalPages);

  /* Fill each run of unpinned nights evenly between the known pages either
     side of it (night 0 is page 0, the khatm is the last page). */
  let i = 1;
  while (i <= khatm) {
    if (end[i] != null) { i++; continue; }
    let j = i;
    while (j <= khatm && end[j] == null) j++;
    const lo = end[i - 1], hi = end[j], span = j - (i - 1);
    for (let k = i; k < j; k++) end[k] = Math.round(lo + ((hi - lo) * (k - (i - 1))) / span);
    i = j;
  }
  return { end, khatm };
}

/* Tonight's reading: the page range recited, whether it is the khatm, and
   whether the khatm is already behind us. Pages are null with no plan, or on a
   night past the khatm (the Qur'an is already completed). */
export function recitationForNight(night, recitation) {
  const r = reachByNight(recitation);
  if (!r) return { firstPage: null, lastPage: null, khatm: false, postKhatm: false };
  if (night > r.khatm) return { firstPage: null, lastPage: null, khatm: false, postKhatm: true };
  return {
    firstPage: (r.end[night - 1] || 0) + 1,
    lastPage: r.end[night],
    khatm: night === r.khatm,
    postKhatm: false,
  };
}

/**
 * The whole picture for a moment in Ramadan, or null outside it.
 *
 *   night        which night is being prayed, 1-based
 *   total        how many days this Ramadan has, counted from the timetable
 *   year         the hijri year it belongs to, for the screen to name
 *   khatmNight   the night the Qur'an is completed (from the plan), or null
 *   lastTen      is tonight one of the last ten
 *   odd          is tonight an odd night (only meaningful in the last ten)
 *   nightsToEid  how many nights are left after tonight
 *   past         the nights already kept, oldest first
 *   tonight      { night, iso, firstPage, lastPage, khatm, postKhatm }
 *   ahead        the nights still to come
 *
 * `recitation` is the committee's plan (ramadan/content.js). Without it the
 * nights still carry their date and number; only the pages are absent.
 */
export function ramadanState(now, days, recitation) {
  const iso = activeDate(now, days);
  const rec = days && days[iso];
  const h = hijriOf(rec);
  if (!h || !isRamadanMonth(h.month)) return null;

  const month = monthDays(days, h.year);
  const total = month.length;
  if (!total) return null;

  const night = h.day;
  const r = reachByNight(recitation);
  const entry = n => ({ night: n, iso: month[n - 1] || null, ...recitationForNight(n, recitation) });

  return {
    night,
    total,
    year: h.year,
    khatmNight: r ? r.khatm : null,
    lastTen: night > total - 10,
    odd: night % 2 === 1,
    nightsToEid: total - night,
    past: Array.from({ length: night - 1 }, (_, i) => entry(i + 1)),
    tonight: entry(night),
    ahead: Array.from({ length: total - night }, (_, i) => entry(night + 1 + i)),
  };
}

/* ---- when the section opens, and when it closes again ------------------ */

/**
 * WHY IT OPENS BEFORE THE MONTH DOES.
 *
 * The obvious rule — open on the first night — is wrong, and for one reason:
 * i'tikaf. Places are limited and have to be booked, and a booking screen
 * that appears on the first night gives the committee no lead time and gives
 * the congregation no warning. The taraweeh leaders are settled about a month
 * beforehand, so by then there is a real schedule to read as well.
 *
 * A WEEK is the window, which is the masjid's own call. It was ten days when
 * this was first written and the committee asked for seven: long enough for
 * i'tikaf to be booked and the rota to be read before anybody is fasting,
 * and short enough that the countdown — which by then has been running for
 * months — still gets to do its job. Below thirty days the poster changes
 * its own tune without opening anything.
 *
 * Change it here and nowhere else. index.html reads this number through
 * RAM_OPEN_BEFORE and check-ramadan.mjs asserts the two agree, because a
 * website that opens three days before the app is a section that contradicts
 * itself in public.
 *
 * IT STAYS OPEN ONE DAY PAST THE END, because Eid al-Fitr and the fitrana
 * deadline are on that screen and both matter on the morning after the last
 * night. Then it closes and the poster comes back, counting to next year.
 */
/* SEHRI IS NOT FAJR, AND THE DIFFERENCE IS THE MASJID'S OWN.
 *
 * Ten minutes before Fajr begins, which is what the eve-of-fast reminder
 * cards have said for a year. It was written out as a bare `10` in four
 * places — the reminder cards, the nightly notification, the app's Ramadan
 * screen and the website's — and four copies of a number the masjid could
 * change is four chances for the app to give two different sehri times.
 *
 * WARN is how long before THAT the nightly notification goes: somebody told
 * at the moment sehri ends has been told too late to do anything about it.
 * check-ramadan.mjs asserts the website carries the same two numbers. */
export const SEHRI_CUSHION_MIN = 10;
export const SEHRI_WARN_MIN = 20;

/** "05:25" less n minutes, wrapping at midnight. */
export function minusMins(hhmm, n) {
  const [h, m] = String(hhmm).split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  const mins = (((h * 60 + m - n) % 1440) + 1440) % 1440;
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

/** When sehri ends on a day whose Fajr begins at `fajr`. */
export const sehriEnds = fajr => (fajr ? minusMins(fajr, SEHRI_CUSHION_MIN) : null);

/* WHEN THE SECTION OPENS. Sixteen nights before the first fast, which is
   Shab-e-Barāt (15 Shaʿbān) — the masjid opens the section on that night so
   iʿtikāf can be booked and the taraweeh rota read with real lead time, and
   the home-screen card turns tappable on the same boundary (see ramadanCard).
   A day out here puts booking live on the wrong night, so it is counted off
   the committee's own timetable, never guessed: see ESTIMATE below. The
   website's RAM_OPEN_BEFORE must match; scripts/check-ramadan.mjs fails if it
   drifts. */
export const OPEN_DAYS_BEFORE = 16;
export const OPEN_DAYS_AFTER = 1;
export const NEAR_DAYS = 30;

/* HOW EARLY THE HOME CARD TEASES. The "Opens <date>" pill shows on the home
   screen this many days before the section opens — a fortnight before
   Shab-e-Barāt — and is replaced by the tappable card the moment the section
   itself opens. See ramadanCard. */
export const CARD_LEAD_DAYS = 14;

/**
 * THE ESTIMATE, AND WHAT IT IS ALLOWED TO DO.
 *
 * The bundled timetable covers one Gregorian year, so for most of that year
 * the next Ramadan is simply not in it: today it ends at 22 Rajab 1448 and
 * the first night of 1448 falls weeks past the last row. Refusing to count
 * without a published date therefore does not mean "count later" — it means
 * a countdown screen with nothing counting on it for the months in which a
 * countdown is the whole point.
 *
 * So the estimate may COUNT and may not OPEN. A guess that is a day out puts
 * i'tikaf booking and the taraweeh rota live on the wrong night, which is a
 * real cost; a number with "subject to moon sighting" under it carries none,
 * and is what the website's own home strip has always said. ramadanAccess
 * therefore hands the estimate back as `iso` with `estimated: true`, and the
 * early-open branch above it can only ever be reached from a date that came
 * out of the committee's timetable.
 *
 * It corrects itself. The moment the published year is downloaded, the real
 * first night is found and the estimate is never consulted again — so this
 * date only has to be close, not right. It must stay in step with the
 * website's RAM_FALLBACK; scripts/check-ramadan-estimate.mjs fails if it
 * drifts.
 */
export const ESTIMATE = "2027-02-08";

const DAY = 86400000;
const asDate = iso => { const [Y, M, D] = iso.split("-").map(Number); return new Date(Y, M - 1, D); };
const daysBetween = (a, b) => Math.round((asDate(b) - asDate(a)) / DAY);

/* The first night of the next Ramadan the timetable carries, on or after the
   given day — or null, which is the state the app is in until the committee
   publishes the year Ramadan falls in. */
export function nextFirstNight(now, days) {
  const today = isoOf(now);
  let best = null;
  for (const iso of Object.keys(days || {})) {
    if (iso < today) continue;
    const h = hijriOf(days[iso]);
    if (!h || h.day !== 1 || !isRamadanMonth(h.month)) continue;
    if (!best || iso < best) best = iso;
  }
  return best;
}

/**
 * Whether the Ramadan section is open, and what the guard should say when it
 * is not.
 *
 *   { open: true,  state }                 inside the month (or its edges)
 *   { open: false, phase, daysUntil, iso } outside it
 *
 * `phase` is one of "awaiting" (no date published yet), "close" (within
 * thirty days) or "far". The design carries a fourth, "tonight", for the
 * moment the moon is sighted; nothing here produces it, because by then the
 * section has been open for ten days.
 */
export function ramadanAccess(now, days, recitation) {
  const state = ramadanState(now, days, recitation);
  if (state) return { open: true, state };

  /* Just past the end: Eid and the fitrana deadline are still wanted. */
  for (let back = 1; back <= OPEN_DAYS_AFTER; back++) {
    const then = new Date(now.getTime() - back * DAY);
    const was = ramadanState(then, days, recitation);
    if (was && was.night === was.total) return { open: true, state: was, trailing: true };
  }

  const iso = nextFirstNight(now, days);

  /* No published first night. Count to the estimate instead — but never open
     on it; see ESTIMATE above. Once even the estimate is behind us and still
     nothing has been published, there is nothing honest left to show. */
  if (!iso) {
    const daysUntil = daysBetween(isoOf(now), ESTIMATE);
    if (daysUntil < 0) return { open: false, phase: "awaiting", daysUntil: null, iso: null };
    return { open: false, estimated: true, iso: ESTIMATE, daysUntil,
             phase: daysUntil <= NEAR_DAYS ? "close" : "far" };
  }

  const daysUntil = daysBetween(isoOf(now), iso);
  if (daysUntil <= OPEN_DAYS_BEFORE) return { open: true, state: null, early: true, daysUntil, iso };
  return { open: false, phase: daysUntil <= NEAR_DAYS ? "close" : "far", daysUntil, iso };
}

/**
 * THE HOME-SCREEN CARD. One pill on the home screen that follows Ramadan
 * through three states, every one of them read off the section's own gate
 * (ramadanAccess) so the card and the section can never disagree about whether
 * Ramadan is open:
 *
 *   • teaser  — the fortnight before the section opens. A non-tappable
 *               "Opens <date>" pill. The date is the open boundary itself
 *               (Shab-e-Barāt, OPEN_DAYS_BEFORE nights before the first fast),
 *               the very day the card turns tappable.
 *   • open    — the section is live but the first fast has not begun. A
 *               tappable card with a chevron into the Ramadan screen.
 *   • day     — inside the month. The card plus tonight's night number,
 *               counted out of the timetable. Never "of N": the month is
 *               twenty-nine nights or thirty and which one is the committee's
 *               to settle, not this card's to announce.
 *
 * Hidden otherwise — before the fortnight, and once the month and its one
 * trailing day are past — and hidden while the only date in hand is the
 * estimate, because a teaser names a day and the estimate may not open on one
 * (see ESTIMATE). Pure like the rest of this file: it reads no clock of its
 * own, only `now`, the timetable days and the recitation plan.
 */
export function ramadanCard(now, days, recitation) {
  const access = ramadanAccess(now, days, recitation);
  if (access.open) {
    if (access.state) {
      return { show: true, mode: "day", day: access.state.night, total: access.state.total,
               lastTen: access.state.lastTen, year: access.state.year };
    }
    return { show: true, mode: "open" };
  }
  if (access.estimated || !access.iso || access.daysUntil == null) return { show: false };
  if (access.daysUntil <= OPEN_DAYS_BEFORE + CARD_LEAD_DAYS) {
    const opensIso = isoOf(new Date(asDate(access.iso).getTime() - OPEN_DAYS_BEFORE * DAY));
    const h = hijriOf(days && days[access.iso]);
    return { show: true, mode: "teaser", opensIso, year: h ? h.year : null };
  }
  return { show: false };
}

/**
 * The moment the first night begins.
 *
 * Not midnight, and not Fajr: the first taraweeh is prayed on the EVENING
 * BEFORE the first fast, so the month begins at Maghrib on the eve of
 * 1 Ramadan. A countdown running to midnight would still be showing hours
 * left while the congregation was already standing in prayer.
 *
 * Falls back to the start of the day itself when the eve is not in the
 * timetable, which is what happens when 1 Ramadan is the first day of the
 * published year.
 */
export function firstNightBegins(iso, days) {
  const day = asDate(iso);
  const eveIso = isoOf(new Date(day.getTime() - DAY));
  const maghrib = days && days[eveIso] && days[eveIso].begins && days[eveIso].begins.maghrib;
  if (!maghrib) return day;
  const [h, mi] = String(maghrib).split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(mi)) return day;
  const eve = asDate(eveIso);
  eve.setHours(h, mi, 0, 0);
  return eve;
}

/* Whole days, hours and minutes between now and then — floored, and never
   negative, so a countdown that has run out reads as zero rather than
   counting back up through a minus sign. */
export function countdown(now, then) {
  const ms = Math.max(0, then.getTime() - now.getTime());
  return {
    days: Math.floor(ms / DAY),
    hours: Math.floor((ms % DAY) / 3600000),
    minutes: Math.floor((ms % 3600000) / 60000),
    done: ms === 0,
  };
}
