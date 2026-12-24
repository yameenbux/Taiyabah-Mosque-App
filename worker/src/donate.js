// ===========================================================================
//  donate.js — one-off and monthly giving, minted as Checkout Sessions
//  Taiyabah Masjid · Bolton Central Islamic Society · Charity 1041569
//
//  WHY THESE MOVED OFF PAYMENT LINKS. The one-off and monthly tiers used to be
//  static Stripe Payment Links opened in the phone's browser. Two things were
//  wrong with that and neither could be fixed on a Payment Link:
//
//    1. After paying, Stripe redirected to the PWA with no acknowledgement and
//       no way back into the app — a donor who gave from the app was simply
//       dropped on a web page. A Payment Link's redirect is set in the Stripe
//       dashboard, per link, and cannot carry the donor back to the app.
//    2. A Checkout Session can carry success_url and cancel_url the caller
//       chooses, so the app can send its own return address and show a native
//       confirmation; the web gets ?gave= to show a thank-you.
//
//  GIFT AID IS NOT OPTIONAL TO GET RIGHT. giftaid.ts in the webhook records it,
//  and its header documents TWO separate incidents where 25p in every eligible
//  pound was lost silently — once because the field's key could not be set in
//  the dashboard, once because Stripe derives a dropdown's VALUE from its label
//  in a way nobody can see. A Payment Link made in the dashboard is exactly
//  where both bit. A session minted here sets the key AND the option values
//  explicitly ("gift_aid", "yes"/"no"), so the webhook matches by key and
//  reads an unambiguous value — the one place this is safe from both traps.
//  The webhook still audits a missing field, so a mistake here is caught, but
//  it must be TESTED with one real test-mode gift before go-live all the same.
//
//  Pure builders, exported so the whole form can be asserted without Stripe.
// ===========================================================================

export const DONATE_AMOUNTS = ["5", "10", "25", "50", "100"];
export const DONATE_FUNDS = ["general", "sadaqah", "lillah"];

/* WHERE A DONOR MAY BE SENT BACK TO. success_url/cancel_url are attacker-
   influenceable only as far as this allow-list lets them: a caller cannot make
   the masjid's Stripe account redirect a donor to an arbitrary site. The app
   sends one of these; anything else falls back to the PWA. Exact origin, or a
   path under it — never a bare "starts with the string" that "evil.com?x=https
   ://taiyabahapp.ysbdesigns.uk/" would satisfy. */
export const RETURN_ALLOW = [
  "https://taiyabahapp.ysbdesigns.uk",
  "https://www.taiyabahmasjid.com",
];
const DEFAULT_RETURN = "https://taiyabahapp.ysbdesigns.uk/";

export function safeReturn(returnTo, fallback = DEFAULT_RETURN) {
  const s = String(returnTo || "").trim();
  if (!s) return fallback;
  let u;
  try { u = new URL(s); } catch { return fallback; }
  const origin = `${u.protocol}//${u.host}`;
  if (!RETURN_ALLOW.includes(origin)) return fallback;
  /* Keep only origin + path; our own ?gave= is appended by the builder, so a
     caller-supplied query or fragment is dropped rather than carried into it. */
  return origin + (u.pathname === "/" ? "/" : u.pathname);
}

/* The success/cancel pair, with the thank-you marker and anything extra the
   screen needs to name the gift (the first-charge date, say). */
export function returnUrls(base, gave, extra) {
  const q = new URLSearchParams({ gave, ...(extra || {}) }).toString();
  return {
    success_url: `${base}?${q}`,
    cancel_url: `${base}?gave=cancelled`,
  };
}

/* The Gift Aid question, as a Checkout Session custom field. Key and option
   VALUES are set explicitly so the webhook (giftaid.ts) matches by key and
   reads "yes"/"no" directly — never a label Stripe has quietly re-derived. */
export function giftAidParams(i = 0) {
  const p = `custom_fields[${i}]`;
  return {
    [`${p}[key]`]: "gift_aid",
    [`${p}[label][type]`]: "custom",
    [`${p}[label][custom]`]: "Gift Aid: add 25% at no cost to you?",
    [`${p}[type]`]: "dropdown",
    [`${p}[optional]`]: "false",
    [`${p}[dropdown][options][0][label]`]: "Yes — I am a UK taxpayer, claim Gift Aid",
    [`${p}[dropdown][options][0][value]`]: "yes",
    [`${p}[dropdown][options][1][label]`]: "No",
    [`${p}[dropdown][options][1][value]`]: "no",
  };
}

function fundRef(fund) {
  return DONATE_FUNDS.includes(String(fund || "")) ? String(fund) : "general";
}

function nameParams(product, label) {
  return product
    ? { "line_items[0][price_data][product]": product }
    : { "line_items[0][price_data][product_data][name]": label };
}

/**
 * A one-off gift. `amount` is one of DONATE_AMOUNTS, or "other" to let the
 * donor set it at checkout (Stripe's custom_unit_amount, floored at £1).
 */
export function onceCheckoutForm({ amount, fund, returnUrl, product }) {
  const base = safeReturn(returnUrl);
  const amt = String(amount ?? "").trim();
  const other = amt === "other";
  if (!other && !DONATE_AMOUNTS.includes(amt))
    return { error: "That is not one of the amounts offered.", status: 400 };

  const form = {
    mode: "payment",
    submit_type: "donate",
    client_reference_id: fundRef(fund),
    billing_address_collection: "required",
    ...returnUrls(base, "once"),
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "gbp",
    ...nameParams(product, "Taiyabah Masjid — donation"),
    ...giftAidParams(0),
  };
  if (other) {
    form["line_items[0][price_data][custom_unit_amount][enabled]"] = "true";
    form["line_items[0][price_data][custom_unit_amount][minimum]"] = "100";
  } else {
    form["line_items[0][price_data][unit_amount]"] = String(Number(amt) * 100);
  }
  return { form };
}

/**
 * A monthly gift. Fixed tiers only — "other" has never been offered monthly
 * because no Payment Link could, and nothing downstream expects it.
 */
export function monthlyCheckoutForm({ amount, fund, returnUrl, product }) {
  const base = safeReturn(returnUrl);
  const amt = String(amount ?? "").trim();
  if (!DONATE_AMOUNTS.includes(amt))
    return { error: "That is not one of the amounts offered.", status: 400 };

  const form = {
    mode: "subscription",
    client_reference_id: fundRef(fund),
    billing_address_collection: "required",
    ...returnUrls(base, "monthly"),
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "gbp",
    "line_items[0][price_data][unit_amount]": String(Number(amt) * 100),
    "line_items[0][price_data][recurring][interval]": "month",
    ...nameParams(product, "Taiyabah Masjid — monthly donation"),
    ...giftAidParams(0),
  };
  return { form };
}
