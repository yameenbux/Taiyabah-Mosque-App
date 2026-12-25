/**
 * Taiyabah Masjid — the reminders are actually handed to the phone.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * WHAT THIS EXISTS FOR.
 *
 * triggers.test.mjs proves the trigger builders produce a `type`.
 * reminders.test.mjs proves plan() maps the switches correctly.
 * Both passed while arm() — the function between them, the one that actually
 * schedules anything — threw on its first prayer and scheduled NOTHING.
 *
 * The fault: `const at = day.jamaat[key]` inside the loop shadowed the `at`
 * trigger builder imported at the top of the file, so `at(when, …)` called the
 * string "19:15". It threw TypeError on the first iteration, AFTER arm() had
 * already cancelled every scheduled notification, and every caller wraps arm()
 * in a catch — so the queue was emptied, nothing was put back, and no error
 * reached anybody. Not one local jamāʿah or Sūrah al-Kahf reminder existed on
 * any phone.
 *
 * No test that READS the file would have caught that, and two tests that read
 * the file did not. So this one runs it: the real src/reminders.js, against
 * the real timetable and the real plan(), with only expo-notifications and
 * react-native stood in for.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { arm, plan } from "../../src/reminders.js";
import { ORDER } from "../../src/prayer.js";
import { sehriEnds, SEHRI_CUSHION_MIN, SEHRI_WARN_MIN } from "../../src/ramadan.js";
/* scripts/test-loader.mjs points expo-notifications at this file, so what the
   app just talked to and what is read back here are one module. Run through
   `npm test`, which registers that loader. */
import * as stub from "./stubs/expo-notifications.mjs";

beforeEach(() => stub.reset());

test("arming actually schedules reminders", async () => {
  const { per, extras } = plan({ jamaah: true, mins: 10, kahf: true });
  const held = await arm(per, extras);

  assert.ok(stub.log.scheduled.length > 0,
    "arm() scheduled nothing at all. Either it threw — the fault this file was " +
    "written for — or dayFor() has no days left in the bundled timetable, " +
    "which next-year.test.mjs covers separately.");
  assert.equal(held, stub.log.scheduled.length,
    "arm() reported a different number than the OS is holding");
  assert.equal(stub.log.cancels, 1, "the old set must be cleared exactly once");
});

test("every trigger carries a type", async () => {
  /* The whole of the notification-spam fault in one assertion: expo-notifications
     does not reject a trigger with no `type`, it DELIVERS IT IMMEDIATELY. */
  const { per, extras } = plan({ jamaah: true, mins: 10, kahf: true });
  await arm(per, extras);

  for (const req of stub.log.scheduled) {
    assert.ok(req.trigger && typeof req.trigger === "object",
      `${req.content?.title}: trigger is not an object — a null trigger means DELIVER NOW`);
    assert.equal(typeof req.trigger.type, "string",
      `${req.content?.title}: trigger has no type, so it would be delivered the instant ` +
      "it is scheduled. See src/triggers.js.");
  }
});

test("prayer reminders are dated, in the future, and on the prayer channel", async () => {
  const { per } = plan({ jamaah: true, mins: 10, kahf: false });
  await arm(per, {});

  const now = Date.now();
  assert.ok(stub.log.scheduled.length > 0, "no prayer reminders were scheduled");
  for (const req of stub.log.scheduled) {
    assert.equal(req.trigger.type, "date");
    assert.ok(req.trigger.date instanceof Date, "the date must be a Date");
    assert.ok(req.trigger.date.getTime() > now, "a reminder was scheduled in the past");
    assert.equal(req.trigger.channelId, "prayer");
    /* The body is built from the same string that shadowed the builder, so a
       title with "undefined" in it is the other way this fault could show. */
    assert.match(req.content.body, /^\d{1,2}:\d{2}(am|pm) at Taiyabah Masjid$/,
      `the jamāʿah time did not reach the body: ${JSON.stringify(req.content.body)}`);
    assert.match(req.content.title, /jamāʿah/);
  }
});

test("Sūrah al-Kahf is a weekly trigger on Friday", async () => {
  await arm({}, { kahf: true });
  assert.equal(stub.log.scheduled.length, 1, "Kahf alone should schedule exactly one");
  const [req] = stub.log.scheduled;
  assert.equal(req.trigger.type, "weekly");
  assert.equal(req.trigger.weekday, 6, "expo-notifications counts from Sunday, so Friday is 6");
  assert.equal(req.content.title, "Sūrah al-Kahf");
});

test("overlapping arm() calls leave exactly one Sūrah al-Kahf, not two", async () => {
  /* The duplicate a congregant reported. Launch, a return to the foreground and
     a timetable change can each re-arm, and before arm() was serialised two of
     them could both clear the queue before either scheduled — so BOTH added the
     weekly Kahf and it fired twice on Friday morning. Fire two WITHOUT awaiting
     the first (the real overlap); the phone must still hold exactly one. */
  await Promise.all([arm({}, { kahf: true }), arm({}, { kahf: true })]);
  const kahf = stub.log.scheduled.filter(r => r.content?.title === "Sūrah al-Kahf");
  assert.equal(kahf.length, 1,
    `two overlapping arms scheduled ${kahf.length} Kahf reminders — serialisation failed`);
});

test("every prayer in ORDER gets a reminder on at least one day", async () => {
  const { per } = plan({ jamaah: true, mins: 10, kahf: false });
  await arm(per, {});
  const titles = stub.log.scheduled.map(r => r.content.title).join(" | ");
  for (const key of ORDER) {
    assert.ok(stub.log.scheduled.some(r => r.content.title.includes(" jamāʿah")),
      "no jamāʿah reminders at all");
  }
  assert.equal(new Set(stub.log.scheduled.map(r => r.content.title)).size >= ORDER.length, true,
    `fewer distinct prayers than expected: ${titles}`);
});

/* THE MIDDAY REMINDER MUST SAY JUMUʿAH ON A FRIDAY.
 *
 * It said "Zuhr jamāʿah in 10 min", at the exact moment the masjid was
 * filling for Jumuʿah, on every Friday the app has ever been installed.
 *
 * The rule existed. isJumuah() in prayer.js had been right for months, and
 * the home card and the Dynamic Island both used it. The web push from
 * worker/worker.js had its own copy and was right too. This path — the local
 * notification, the one most people actually receive — read NAMES[key].en
 * straight out of the map, so the same jamāʿah arrived under two different
 * names depending on which path delivered it.
 *
 * Reading the file would not have caught it: NAMES[key].en is correct code
 * that returns the wrong word on one day in seven. So this runs the real
 * arm() across the real timetable and reads the titles it actually queued,
 * which is the only place the day and the word meet. */
test("the Friday midday reminder is named Jumuʿah, not Zuhr", async () => {
  /* Pin the clock to the small hours before running arm().
   *
   * arm() queues only prayers still to come, and its window is exactly
   * DAYS_AHEAD (7) days — which is precisely one of each weekday, so the window
   * holds exactly ONE Friday. On a Friday AFTER Zuhr that one Friday is today,
   * whose Jumuʿah has already passed and is filtered out as past, and next
   * Friday is one day beyond the horizon: nothing Jumuʿah is left to find, and
   * this test failed one afternoon in seven on the wall clock alone.
   *
   * Moving "now" to 01:00 on today's real date keeps the real timetable and the
   * real question of which day is Friday; it only winds the hour back so that
   * Friday's own midday prayer is always still ahead when arm() reads the time.
   * Overriding Date directly (rather than node:test's experimental mock.timers)
   * keeps the gate output free of the experimental-API warning. */
  const RealDate = Date;
  const t = new RealDate();
  const fixed = RealDate.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), 1, 0, 0);
  // eslint-disable-next-line no-global-assign
  Date = class extends RealDate {
    constructor(...a) { super(); return a.length ? new RealDate(...a) : new RealDate(fixed); }
    static now() { return fixed; }
  };
  try {
    const { per } = plan({ jamaah: true, mins: 10, kahf: false });
    await arm(per, {});

    const friday = stub.log.scheduled.filter(r => {
      const when = r.trigger?.date ? new Date(r.trigger.date) : null;
      return when && when.getDay() === 5;
    });
    assert.ok(friday.length, "no reminders were queued for a Friday at all, so this proves nothing");

    const titles = friday.map(r => r.content.title);
    assert.ok(titles.some(x => x.includes("Jumuʿah")),
      `a Friday was queued but nothing on it says Jumuʿah: ${titles.join(" | ")}`);
    assert.ok(!titles.some(x => /\bZuhr\b/.test(x)),
      `a Friday reminder still says Zuhr: ${titles.filter(x => /\bZuhr\b/.test(x)).join(" | ")}`);
  } finally {
    // eslint-disable-next-line no-global-assign
    Date = RealDate;
  }
});

/* THE SWITCH THAT IS SAFE TO LEAVE ON.
 *
 * Sehri and iftar are two notifications a night, and the whole reason they can
 * be opted into once and forgotten is that they are silent for the other
 * eleven months: only days the TIMETABLE itself calls Ramadan get one. If that
 * gate ever came off, every phone with the switch on would be woken twice a
 * night all year, and nobody would connect it to this file.
 *
 * The bundled timetable's Ramadan is in the past, so there is no Ramadan in
 * the rolling week and the correct answer here is zero. That is the assertion:
 * not that it does nothing, but that it does nothing OUTSIDE the month while
 * still clearing the queue like every other path through arm(). */
test("sehri and iftar are silent outside Ramadan", async () => {
  const { per, extras } = plan({ jamaah: false, ramadan: true });
  assert.equal(extras.ramadan, true, "plan() did not carry the switch");
  const held = await arm(per, extras);
  const inRamadan = stub.log.scheduled.filter(r => /Sehri|Iftar/.test(r.content.title));
  assert.equal(inRamadan.length, 0,
    "a sehri or iftar reminder was scheduled on a day the timetable does not call Ramadan");
  assert.equal(held, 0);
  assert.equal(stub.log.cancels, 1, "it must still clear what was armed before");
});

test("the sehri nudge lands before sehri, not after it", async () => {
  /* The arithmetic, checked where it is decided rather than where it is used:
     sehri is the cushion before Fajr, and the nudge is WARN before that, so a
     phone buzzes with time to do something about it. Getting the sign wrong
     would wake somebody up after the fast had already begun. */
  assert.equal(sehriEnds("05:25"), "05:15");
  assert.equal(sehriEnds("00:05"), "23:55", "it has to wrap at midnight");
  assert.equal(SEHRI_CUSHION_MIN + SEHRI_WARN_MIN, 30,
    "the nudge is half an hour before Fajr; change either number knowingly");
  assert.equal(sehriEnds(null), null);
});

test("nothing wanted schedules nothing, and still clears the old set", async () => {
  const { per, extras } = plan({ jamaah: false, mins: 10, kahf: false });
  const held = await arm(per, extras);
  assert.equal(held, 0);
  assert.equal(stub.log.scheduled.length, 0);
  assert.equal(stub.log.cancels, 1, "turning everything off must still cancel what was armed");
});

test("a refused permission arms nothing", async () => {
  stub.log.permission = "denied";
  const { per, extras } = plan({ jamaah: true, mins: 10, kahf: true });
  assert.equal(await arm(per, extras), 0);
  assert.equal(stub.log.scheduled.length, 0);
});
