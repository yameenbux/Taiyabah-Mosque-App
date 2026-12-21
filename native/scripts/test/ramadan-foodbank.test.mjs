/* Feed Bolton — the card's maths, kept pure and shared so the number on screen
 * and the amount charged cannot drift. £3 a meal (300p), goal 2,000 meals. */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MEAL_PRICE_P, GOAL_MEALS, mealsFunded, goalPct, foodbankBody,
} from "../../src/ramadan-foodbank.js";

test("the figures are £3 a meal and a 2,000-meal goal", () => {
  assert.equal(MEAL_PRICE_P, 300);
  assert.equal(GOAL_MEALS, 2000);
});

test("meals funded is whole meals, floored", () => {
  assert.equal(mealsFunded(900), 3);
  assert.equal(mealsFunded(1000), 3);   // £10 buys three whole meals, not 3.3
  assert.equal(mealsFunded(0), 0);
  assert.equal(mealsFunded(299), 0);
});

test("goal percent is 0..100, clamped", () => {
  assert.equal(goalPct(0), 0);
  assert.equal(goalPct(1000), 50);
  assert.equal(goalPct(2000), 100);
  assert.equal(goalPct(2500), 100);     // over goal still reads 100%, never 125
});

test("the give body carries the meal count the Worker expects", () => {
  assert.deepEqual(foodbankBody(2), { meals: 2 });
});
