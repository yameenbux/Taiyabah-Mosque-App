/**
 * Taiyabah Masjid — how far the prayer timetable the reminders read actually
 * runs, and the look-ahead that stops the admin banner crying wolf.
 *
 * The automatic jamāʿah and Sūrah al-Kahf reminders read data/timetable-<year>
 * .json off the Pages site, one year at a time: the current calendar year. The
 * admin "Send a notification" screen shows a banner when that year is nearly
 * out — but it was looking at THIS year alone, so every December it warned the
 * trustees to chase next year's timetable even when next year was already
 * published and sitting right there. On 1 Jan the Worker rolls to the new
 * year's file by itself and the reminders never actually stop.
 *
 * So coverage looks ahead: when this year is nearly done, if next year's file
 * is already there, the timetable really runs to next year's end and the banner
 * should stay quiet. The reminder RUN still reads this year's file for today —
 * only the reported coverage is extended. Pure and tested; the fetching lives
 * in worker.js.
 */

export const TIMETABLE_BASE = "https://taiyabahapp.ysbdesigns.uk/data/timetable-";
export const timetableUrl = (year) => `${TIMETABLE_BASE}${year}.json`;

/* How many days before this year runs out we start looking at next year. Also
   the window the admin banner uses, so the two agree on "nearly out". */
export const LOOKAHEAD_DAYS = 60;

const lastKey = (days) => (Array.isArray(days) && days.length ? days[days.length - 1] : null);
const daysBetween = (fromIso, toIso) =>
  Math.round((Date.parse(toIso + "T12:00:00Z") - Date.parse(fromIso + "T12:00:00Z")) / 86400000);

/**
 * Pure. `days` and `nextDays` are the sorted date-key arrays of this year's and
 * next year's timetables (nextDays null/[] when next year is not published yet).
 * Returns where coverage ends and whether it has run out.
 */
export function timetableCoverage(today, days, nextDays) {
  const thisLast = lastKey(days);
  if (!thisLast) return { lastDate: null, daysLeft: null, exhausted: true };

  let lastDate = thisLast;
  let daysLeft = daysBetween(today, thisLast);

  /* Only bother looking ahead when this year is nearly out — and only let next
     year extend the coverage, never shorten it. */
  if (daysLeft <= LOOKAHEAD_DAYS) {
    const nextLast = lastKey(nextDays);
    if (nextLast) {
      lastDate = nextLast;
      daysLeft = daysBetween(today, nextLast);
    }
  }
  return { lastDate, daysLeft, exhausted: daysLeft < 0 };
}
