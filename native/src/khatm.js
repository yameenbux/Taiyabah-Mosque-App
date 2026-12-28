// Personal Ramadan khatm tracker — pure logic, no imports on purpose so it
// runs identically under Metro and the node:test harness. The screen owns the
// data (the read set, the night the month is on); these functions only reason
// about it. The read set is a plain array of juzʼ numbers (1..30) the user has
// marked read; it is scoped to one Ramadan year and resets when the year turns.

// This year's read juzʼ, or [] when the stored record is for another year.
export function readSetFor(khatm, year) {
  if (!khatm || khatm.year !== year) return [];
  return Array.isArray(khatm.read) ? khatm.read : [];
}

// Toggle a juzʼ in this year's read set, returning the next {year, read}.
// A record from an earlier year is dropped — the new juzʼ starts a fresh khatm.
export function nextKhatmRead(khatm, juz, year) {
  const current = readSetFor(khatm, year);
  const read = current.includes(juz)
    ? current.filter((j) => j !== juz)
    : [...current, juz].sort((a, b) => a - b);
  return { year, read };
}

// Progress and pacing for the khatm. The masjid completes the Qur'an on the
// 27th night (the last nights are the leader's own), so the goal is 30 juzʼ by
// night `finishBy`, a little over one a night — not one a night across the
// whole month. `due` is how many juzʼ you should have finished entering tonight.
export function khatmState(read, night, total = 30, finishBy = 27) {
  const done = read.length;
  const due = Math.min(total, Math.round((total * (night - 1)) / finishBy));
  const behind = Math.max(0, due - done);
  return {
    done,
    remaining: total - done,
    behind,
    onTrack: behind === 0,
    complete: done >= total,
  };
}

// The first juzʼ (1..total) not yet read — the reader's resume point — or null
// once the khatm is complete.
export function nextUnread(read, total = 30) {
  for (let j = 1; j <= total; j++) if (!read.includes(j)) return j;
  return null;
}
