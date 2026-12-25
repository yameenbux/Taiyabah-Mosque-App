/**
 * Taiyabah Masjid — the timetable coverage look-ahead.
 *
 * The property that matters: when this year is nearly out but next year is
 * already published, coverage must report next year's end, so the admin banner
 * does not warn the trustees to chase a timetable that is already in place. And
 * next year may only ever extend the coverage, never shorten it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { timetableCoverage, LOOKAHEAD_DAYS } from "../src/timetable.js";

const year = (y) => { const d = []; for (let m = 0; m < 12; m++) for (let day = 1; day <= 28; day++) d.push(`${y}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`); return d; };
const DAYS_2026 = [...year(2026), "2026-12-29", "2026-12-30", "2026-12-31"].sort();
const DAYS_2027 = [...year(2027), "2027-12-29", "2027-12-30", "2027-12-31"].sort();

test("mid-year, with months left, it just reports this year's end", () => {
  const c = timetableCoverage("2026-06-01", DAYS_2026, null);
  assert.equal(c.lastDate, "2026-12-31");
  assert.ok(c.daysLeft > LOOKAHEAD_DAYS);
  assert.equal(c.exhausted, false);
});

test("nearly out with NEXT YEAR published, coverage runs to next year's end", () => {
  /* 24 Dec 2026: 7 days to this year's end — the real case. With 2027 present,
     the banner must stay quiet. */
  const c = timetableCoverage("2026-12-24", DAYS_2026, DAYS_2027);
  assert.equal(c.lastDate, "2027-12-31");
  assert.ok(c.daysLeft > LOOKAHEAD_DAYS, `daysLeft ${c.daysLeft} should clear the banner`);
  assert.equal(c.exhausted, false);
});

test("nearly out with NO next year, it still warns about this year", () => {
  const c = timetableCoverage("2026-12-24", DAYS_2026, null);
  assert.equal(c.lastDate, "2026-12-31");
  assert.equal(c.daysLeft, 7);
  assert.equal(c.exhausted, false);
});

test("next year can only extend coverage, never pull it in", () => {
  /* A stray shorter next-year file must not shorten a healthy this-year. Mid
     year we do not even look, so this year's end stands. */
  const c = timetableCoverage("2026-06-01", DAYS_2026, ["2027-01-01"]);
  assert.equal(c.lastDate, "2026-12-31");
});

test("run out, and nothing next, is exhausted", () => {
  const c = timetableCoverage("2027-01-02", DAYS_2026, null);
  assert.ok(c.daysLeft < 0);
  assert.equal(c.exhausted, true);
});

test("an empty timetable is exhausted, not a crash", () => {
  const c = timetableCoverage("2026-12-24", [], null);
  assert.equal(c.lastDate, null);
  assert.equal(c.exhausted, true);
});
