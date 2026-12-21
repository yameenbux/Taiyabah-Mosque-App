/**
 * Taiyabah Masjid — Feed Bolton: a one-off gift to the Taiyabah Masjid Food
 * Bank, given in MEALS and charged as meals × £3.
 *
 * WHY A WORKER ROUTE AND NOT A PAYMENT LINK. The card offers 1 / 2 / 5 meals
 * and "other", i.e. £3 / £6 / £15 / any. No static Payment Link exists for
 * those amounts, and a single "customer chooses" link cannot be pre-set to a
 * meal count from the card. A Checkout Session can carry an exact unit_amount,
 * which is what this builds — the same shape friday.js/daily.js already use.
 *
 * THE TAG. client_reference_id is hardcoded to "ramadan_foodbank" (not taken
 * from the caller): this route only ever funds the Food Bank. That tag is the
 * one the webhook's PURPOSES list and db/189's donations.purpose CHECK were
 * widened to accept; a gift under any other tag would be stored with no
 * designation and never counted on the card.
 *
 * GIFT AID. friday.js/daily.js create sessions with no Gift Aid field, so
 * their recurring gifts are recorded as "no". Here the affirmative option is
 * given an explicit VALUE of "yes" — a server-created custom field can set the
 * value directly, unlike a dashboard Payment Link, which DERIVES the value
 * from the label and was the cause of a real unclaimed-Gift-Aid bug (see
 * stripe-webhook/giftaid_test.mjs). The webhook's readGiftAid matches the
 * field by its key (/gift.?aid/) and treats a value starting with "yes" as a
 * claim, so "yes" here round-trips to a claimed donation. MUST be confirmed
 * with one real test checkout before go-live.
 */

/** £3 a meal, in pence. Shared with the card maths so the two cannot drift. */
export const MEAL_PRICE_P = 300;

/** A caller may buy between 1 and 10,000 meals; anything else is refused. */
const MIN_MEALS = 1;
const MAX_MEALS = 10000;

/**
 * Pure: the form body for Stripe's Checkout Session, or an error to return.
 *
 * @param {{ meals:number|string, product?:string|null, returnUrl?:string|null }} args
 * @returns {{ form: Record<string,string> } | { error: string, status: number }}
 */
export function foodbankCheckoutForm({ meals, product, returnUrl }) {
  const n = Number(meals);
  if (!Number.isInteger(n) || n < MIN_MEALS || n > MAX_MEALS) {
    return { error: "That is not a whole number of meals.", status: 400 };
  }

  const site = returnUrl || "https://taiyabahapp.ysbdesigns.uk/";
  const form = {
    mode: "payment",
    client_reference_id: "ramadan_foodbank",
    success_url: site + "?gave=foodbank",
    cancel_url: site + "?gave=cancelled",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "gbp",
    "line_items[0][price_data][unit_amount]": String(n * MEAL_PRICE_P),

    // Gift Aid, with explicit option values the webhook reads directly.
    "custom_fields[0][key]": "giftaid",
    "custom_fields[0][label][type]": "custom",
    "custom_fields[0][label][custom]": "Add Gift Aid? (25% more, no cost to you)",
    "custom_fields[0][type]": "dropdown",
    "custom_fields[0][optional]": "false",
    "custom_fields[0][dropdown][options][0][label]": "Yes, claim Gift Aid on my donation",
    "custom_fields[0][dropdown][options][0][value]": "yes",
    "custom_fields[0][dropdown][options][1][label]": "No",
    "custom_fields[0][dropdown][options][1][value]": "no",
  };

  if (product) form["line_items[0][price_data][product]"] = product;
  else form["line_items[0][price_data][product_data][name]"] = "Taiyabah Masjid Food Bank — Feed Bolton";

  return { form };
}
