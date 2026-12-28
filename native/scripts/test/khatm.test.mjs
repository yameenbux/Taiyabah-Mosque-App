import { test } from "node:test";
import assert from "node:assert/strict";
import { readSetFor, nextKhatmRead, khatmState, nextUnread } from "../../src/khatm.js";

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
