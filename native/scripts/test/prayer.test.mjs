/**
 * Taiyabah Masjid — the prayer arithmetic.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * This is the busiest screen in the app and the one thing a congregation
 * would notice being wrong within minutes. It had no test at all.
 *
 * These exercise the real src/prayer.js, not a copy of it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { nowLondon, londonInstant, pretty, nextJamaah, dayFor, hijriNow } from "../../src/prayer.js";

/* 5 October 2026 is a Monday; the bundled timetable has Zuhr jamāʿah at 13:45
 * and Asr at 17:30, which is what the app showed in every comparison. */
const OCT5 = "2026-10-05";

test("a day's record comes back with both columns", () => {
  const d = dayFor(new Date(2026, 9, 5, 12, 0, 0));
  assert.ok(d, "5 October 2026 should be in the bundled timetable");
  assert.equal(d.begins.fajr, "05:44");
  assert.equal(d.jamaat.zuhr, "13:45");
  /* Maghrib's jamāʿah IS the minute it begins — the masjid's practice, and
     the thing somebody would "fix" without knowing. */
  assert.equal(d.begins.maghrib, d.jamaat.maghrib);
});

test("a date outside the timetable is null, not a guess", () => {
  /* The edge moved when 2027 joined the bundle. The rule did not: a day the
     app does not hold is null, never an invented time. */
  assert.equal(dayFor(new Date(2028, 0, 1, 12, 0, 0)), null);
  assert.equal(dayFor(new Date(2025, 11, 31, 12, 0, 0)), null);
});

test("pretty() is 12-hour with am/pm, and midnight and noon are not confused", () => {
  assert.equal(pretty("05:44"), "5:44 am");
  assert.equal(pretty("13:45"), "1:45 pm");
  assert.equal(pretty("00:30"), "12:30 am");
  assert.equal(pretty("12:00"), "12:00 pm");
  assert.equal(pretty("12:30"), "12:30 pm");
});

test("nextJamaah picks the next one still to come", () => {
  /* 11:00 on 5 Oct: Fajr (06:45) has gone, Zuhr (13:45) is next. */
  const n = nextJamaah(new Date(2026, 9, 5, 11, 0, 0));
  assert.equal(n.key, "zuhr");
  assert.equal(n.tomorrow, false);
});

test("after the last jamāʿah of the day it rolls to tomorrow's Fajr", () => {
  /* 23:30, after Isha. The next one is Fajr, and it must say so — getting
     this wrong shows "Fajr in -5h" or sends somebody to the masjid at
     midnight. */
  const n = nextJamaah(new Date(2026, 9, 5, 23, 30, 0));
  assert.equal(n.key, "fajr");
  assert.equal(n.tomorrow, true);
});

test("the minute a jamāʿah starts, it is no longer next", () => {
  const before = nextJamaah(new Date(2026, 9, 5, 13, 44, 0));
  const after  = nextJamaah(new Date(2026, 9, 5, 13, 46, 0));
  assert.equal(before.key, "zuhr");
  assert.notEqual(after.key, "zuhr");
});

test("londonInstant reads a timetable time as London's clock, not the phone's", () => {
  /* 5 October is inside British Summer Time, so 13:45 London is 12:45 UTC.
     This is the bug that showed a device in Dubai "Fajr in 15 min" when it
     was three hours away. */
  const d = new Date(2026, 9, 5, 12, 0, 0);
  const inst = londonInstant(d, "13:45");
  assert.equal(inst.toISOString(), "2026-10-05T12:45:00.000Z");
});

test("londonInstant handles winter, when London is UTC", () => {
  const d = new Date(2026, 0, 15, 12, 0, 0);
  const inst = londonInstant(d, "13:45");
  assert.equal(inst.toISOString(), "2026-01-15T13:45:00.000Z");
});

test("nowLondon returns London's wall clock", () => {
  const real = new Date("2026-07-01T10:00:00.000Z");   // BST: London is 11:00
  const l = nowLondon(real);
  assert.equal(l.getHours(), 11);
});

/* ---- the Hijri date turns over at sunset, not midnight ------------------- *
 * 5 Oct 2026 is "24 Rabi al-Thani" by day; Maghrib enters at 18:42, after
 * which it is 25 Rabi al-Thani — the next row's printed value. 6 Oct is
 * "25 Rabi al-Thani". These check the live Hijri date follows the masjid's
 * printed calendar and the sunset rule, not the Gregorian midnight. */
test("the Hijri date is today's before Maghrib", () => {
  assert.equal(hijriNow(new Date(2026, 9, 5, 12, 0, 0)), "24 Rabi al-Thani 1448 AH");
  /* One minute before Maghrib (18:42) it has not turned yet. */
  assert.equal(hijriNow(new Date(2026, 9, 5, 18, 41, 0)), "24 Rabi al-Thani 1448 AH");
});

test("the Hijri date rolls to the next day once Maghrib has entered", () => {
  /* At Maghrib and after, it is the next row's date — 25 Rabi al-Thani —
     while the Gregorian day is still 5 October. */
  assert.equal(hijriNow(new Date(2026, 9, 5, 18, 42, 0)), "25 Rabi al-Thani 1448 AH");
  assert.equal(hijriNow(new Date(2026, 9, 5, 22, 0, 0)), "25 Rabi al-Thani 1448 AH");
  /* And it matches what 6 October shows by day, so the two never disagree. */
  assert.equal(hijriNow(new Date(2026, 9, 6, 12, 0, 0)), "25 Rabi al-Thani 1448 AH");
});

test("after Maghrib on the last held day it does not invent a Hijri date", () => {
  /* 31 Dec 2027 is the last day the bundle holds. After Maghrib the next row
     is off the end of the timetable, so rather than guess, it stays on the
     day's own printed Hijri date. */
  const d = dayFor(new Date(2027, 11, 31, 12, 0, 0));
  const mg = d.begins.maghrib.split(":").map(Number);
  const after = new Date(2027, 11, 31, mg[0], mg[1] + 1, 0);
  assert.equal(hijriNow(after), d.hijri);
});

test("hijriNow is empty off the timetable, so the line simply omits it", () => {
  assert.equal(hijriNow(new Date(2028, 0, 1, 12, 0, 0)), "");
});

/* ---- the year the timetable runs out ------------------------------------ *
 * The bundle covers 2026 and 2027 and the masjid publishes one year at a time,
 * so at midnight on 31 December the app is asked a question it cannot answer.
 * The timetable now comes from the database with this file as the floor, which
 * removes the cliff — but only if somebody uploads next year. These check the
 * app is HONEST on the morning nobody has, rather than guessing a time and
 * sending the congregation to the masjid an hour early.
 */
test("31 December still answers, including the roll into tomorrow", () => {
  const nye = new Date(2027, 11, 31, 11, 0, 0);   /* the last day the bundle holds */
  const n = nextJamaah(nye);
  assert.ok(n, "the last day of the bundled year must still work");
  assert.equal(n.tomorrow, false);
});

test("the last night of the year does not invent 1 January", () => {
  /* 23:30 on 31 December: every jamāʿah has gone, so the code rolls to
     tomorrow — and tomorrow is not in the timetable. It must come back null,
     which is what Home and Prayer Times turn into "that date is outside the
     published timetable". Returning a guess here would put a wrong time on
     the busiest screen in the app on New Year's Day. */
  assert.equal(nextJamaah(new Date(2027, 11, 31, 23, 30, 0)), null);
});

test("1 January 2028 is null, not a crash and not a guess", () => {
  /* Was 2027, which the bundle now holds. The year in this test is always the
     first one PAST the bundle: that is the morning the app has to be honest
     on, and it moves every time a year is added. */
  for (const h of [0, 6, 13, 23]) {
    assert.equal(nextJamaah(new Date(2028, 0, 1, h, 0, 0)), null,
      `1 Jan 2028 at ${h}:00 should be null until the year is published`);
    assert.equal(dayFor(new Date(2028, 0, 1, h, 0, 0)), null);
  }
});
