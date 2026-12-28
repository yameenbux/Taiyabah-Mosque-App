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

// Progress and pacing for the month. `night` is the night the month is on
// (1..30, from ramadanState); one juzʼ a night, so by the start of night N you
// aim to have read N-1 already.
export function khatmState(read, night, total = 30) {
  const done = read.length;
  const expected = Math.min(night, total) - 1;
  const behind = Math.max(0, expected - done);
  return {
    done,
    remaining: total - done,
    behind,
    onTrack: behind === 0,
    complete: done >= total,
  };
}
