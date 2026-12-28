import { test } from "node:test";
import assert from "node:assert/strict";
import { readSetFor, nextKhatmRead, khatmState } from "../../src/khatm.js";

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

test("khatmState pacing", () => {
  assert.deepEqual(
    khatmState([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 12),
    { done: 11, remaining: 19, behind: 0, onTrack: true, complete: false }
  );
  assert.equal(khatmState([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 15).behind, 3);
  assert.equal(khatmState(Array.from({ length: 30 }, (_, i) => i + 1), 30).complete, true);
});
