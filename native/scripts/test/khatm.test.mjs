import { test } from "node:test";
import assert from "node:assert/strict";
import { readSetFor, nextKhatmRead, khatmState, nextUnread,
         globalAyah, juzAyahRange, ayahAudioUrl, juzAudioQueue, RECITERS } from "../../src/khatm.js";

test("readSetFor resets across Ramadan years", () => {
  assert.deepEqual(readSetFor({ year: 1447, read: [1, 2, 3] }, 1448), []);
  assert.deepEqual(readSetFor({ year: 1448, read: [1, 2, 3] }, 1448), [1, 2, 3]);
  assert.deepEqual(readSetFor(null, 1448), []);
});

test("nextKhatmRead toggles within the year and resets across years", () => {
  assert.deepEqual(nextKhatmRead({ year: 1448, read: [1, 3] }, 2, 1448), { year: 1448, read: [1, 2, 3] });
  assert.deepEqual(nextKhatmRead({ year: 1448, read: [1, 2, 3] }, 2, 1448), { year: 1448, read: [1, 3] });
  assert.deepEqual(nextKhatmRead({ year: 1447, read: [9] }, 4, 1448), { year: 1448, read: [4] });
});

test("khatmState paces to finish 30 by the 27th night", () => {
  // Night 1: nothing is overdue yet.
  assert.deepEqual(khatmState([], 1), { done: 0, remaining: 30, behind: 0, onTrack: true, complete: false });
  // By night 12 you should have ~12 read (round(30*11/27)); 12 keeps pace.
  assert.deepEqual(khatmState([1,2,3,4,5,6,7,8,9,10,11,12], 12),
    { done: 12, remaining: 18, behind: 0, onTrack: true, complete: false });
  // Nine read on night 12 is three behind that pace.
  assert.equal(khatmState([1,2,3,4,5,6,7,8,9], 12).behind, 3);
  // All 30 read: complete, whatever the night.
  assert.equal(khatmState(Array.from({ length: 30 }, (_, i) => i + 1), 27).complete, true);
  // Past the 27th still short: overdue.
  assert.equal(khatmState([1,2,3], 28).behind, 27);
});

test("nextUnread finds the resume point", () => {
  assert.equal(nextUnread([1, 2, 3]), 4);
  assert.equal(nextUnread([1, 3]), 2);
  assert.equal(nextUnread([]), 1);
  assert.equal(nextUnread(Array.from({ length: 30 }, (_, i) => i + 1)), null);
});

test("global āyah numbering totals 6236", () => {
  assert.equal(globalAyah(1, 1), 1);
  assert.equal(globalAyah(2, 1), 8);                // after al-Fātiḥa's 7
  assert.equal(juzAyahRange(1).endGlobal, 148);     // juzʼ 1 ends 2:141
  assert.equal(juzAyahRange(2).startGlobal, 149);
  assert.equal(juzAyahRange(30).endGlobal, 6236);
});

test("juzʼ ranges are contiguous and cover 1..6236", () => {
  let prev = 0;
  for (let j = 1; j <= 30; j++) {
    const r = juzAyahRange(j);
    assert.equal(r.startGlobal, prev + 1);
    prev = r.endGlobal;
  }
  assert.equal(prev, 6236);
});

test("audio URL shape, queue length, and reciter list", () => {
  assert.equal(ayahAudioUrl("ar.alafasy", 128, 1), "https://cdn.islamic.network/quran/audio/128/ar.alafasy/1.mp3");
  // A juzʼ queue is one URL per āyah across its range, in order.
  const q = juzAudioQueue(1, "ar.alafasy", 128);
  assert.equal(q.length, 148);
  assert.equal(q[0], "https://cdn.islamic.network/quran/audio/128/ar.alafasy/1.mp3");
  assert.equal(q[147], "https://cdn.islamic.network/quran/audio/128/ar.alafasy/148.mp3");
  assert.equal(RECITERS.length, 13);
  assert.ok(RECITERS.every(r => r.id && r.name && r.bitrate));
});

test("every reciter has a unique two-letter monogram", () => {
  // The Listen picker shows a monogram tile per reciter (no faces, per the
  // masjid rule); if two collided the sheet would read as a duplicate.
  assert.ok(RECITERS.every(r => /^[A-Z]{2}$/.test(r.mono)),
    "each reciter needs a 2-uppercase-letter mono");
  assert.equal(new Set(RECITERS.map(r => r.mono)).size, RECITERS.length,
    "monograms must be unique");
});
