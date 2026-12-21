/* Feed Bolton this Ramadan — the card's maths and figures, in one place.
 *
 * Giving is counted in MEALS at £3 each, toward a 2,000-meal goal. The live
 * total comes from the DB as paid pence (ramadan_foodbank_total, db/189); the
 * card turns it into whole meals and a goal percentage. MEAL_PRICE_P must match
 * the Worker's unit_amount (worker/src/foodbank.js) — the same £3, so the
 * number shown and the amount charged cannot drift. Committee figures. */

export const MEAL_PRICE_P = 300;   // £3 a meal
export const GOAL_MEALS   = 2000;  // the season's goal (= £6,000)

/** Whole meals funded by a paid pence total. Floored: £10 is three meals. */
export function mealsFunded(penceTotal) {
  const p = Number(penceTotal);
  if (!Number.isFinite(p) || p <= 0) return 0;
  return Math.floor(p / MEAL_PRICE_P);
}

/** Progress toward the goal as 0..100, clamped (over-goal reads 100, not 125). */
export function goalPct(meals) {
  const m = Number(meals);
  if (!Number.isFinite(m) || m <= 0) return 0;
  return Math.min(100, Math.round((m / GOAL_MEALS) * 100));
}

/** The POST body for the Worker's /api/donate/foodbank route. */
export function foodbankBody(meals) {
  return { meals };
}
