/**
 * Taiyabah Masjid — notification sender (Cloudflare Worker)
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * Holds the OneSignal REST API key so it never reaches a browser. That key can
 * message the entire congregation, so it lives only in Worker secrets.
 *
 * Endpoints
 *   GET  /api/health
 *   POST /api/login   { password }            -> { token }
 *   POST /api/send    { topic, title, body }  -> { ok, id, recipients }
 *
 * Secrets (wrangler secret put ...)
 *   ONESIGNAL_APP_ID, ONESIGNAL_REST_API_KEY, ADMIN_PASSWORD_HASH, SESSION_SECRET
 * Vars (wrangler.toml)
 *   ALLOWED_ORIGIN
 */

/* Counting what the app is used for, without counting anybody. The rules and
   the reasoning are in src/usage.js; the promise it keeps is the privacy
   notice's "no tracking of any kind". */
import { note, flush, due } from "./src/usage.js";
import { nextFridayAnchor, describeAnchor, fridayCheckoutForm } from "./src/friday.js";
import { dailyCheckoutForm, monthlyPence } from "./src/daily.js";
import { onceCheckoutForm, monthlyCheckoutForm } from "./src/donate.js";
import { timetableUrl, timetableCoverage, LOOKAHEAD_DAYS } from "./src/timetable.js";
import { RECORDINGS_BASE, parseRecordings, parseCategories,
         isCategoryPath, categoryName, DEFAULT_CATEGORIES } from "./src/recordings.js";


const SESSION_HOURS = 8;

/* Diagnostic reports congregants send in. Capped so one report cannot fill a
   KV value, and expiring so old ones do not accumulate unattended. */
const REPORT_MAX = 12000;
const REPORT_TTL_SECONDS = 60 * 60 * 24 * 60;   // two months

/* ---------------- preferences as a single tag ----------------

   A tag per category is what this app used to write, and OneSignal refused it:

     409 entitlements-tag-limit — "The tags for this user exceed the limit for
     this organization's plan."

   Five categories, fewer tag slots than that, so nothing was stored and every
   targeted send matched nobody. The 409s once blamed on overlapping writes
   were this same limit.

   So all preferences live in ONE tag: four flags in a fixed order, then the
   reminder minutes zero padded.

     p = "1101010"  ->  jamaah on, janazah on, announcements off, events on,
                        Sūrah al-Kahf on, remind 10 minutes before

   Tag filters only test a value for equality, so targeting a category means
   listing every value in which its flag is set and OR-ing them. Verbose to
   send, but it holds within a one-tag plan, which nothing keyed per category
   can do.

   PREF_ORDER IS POSITIONAL AND APPEND-ONLY. Every subscriber's stored value is
   read back by position, so inserting or reordering a name silently rewrites
   what everybody asked for — announcements would start arriving as janāzah
   alerts, and nothing would look wrong anywhere. Add to the end, never the
   middle. A release check enforces this.

   Widths: values written before Sūrah al-Kahf was added carry four flags, and
   those phones keep them until the app next writes its preferences. So the
   four original categories are targeted at BOTH widths, and al-Kahf only at
   the new one — a four-flag value holds no al-Kahf preference to honour. */
const PREF_TAG = "p";
const PREF_ORDER = ["jamaah", "janazah", "announcements", "events", "kahf"];
const LEGACY_FLAGS = 4;          // the width in the wild before al-Kahf
const PREF_MINUTES = ["05", "10", "15"];

/* Tags from older builds, cleared on write so they stop occupying slots a
   tight plan cannot spare. server_test is left over from /api/force-tag. */
const LEGACY_TAGS = ["jamaah", "jamaah_mins", "janazah", "announcements", "events", "server_test"];

const pad2 = m => String(m).padStart(2, "0");

function encodePrefs(t) {
  return PREF_ORDER.map(k => (t[k] === "1" ? "1" : "0")).join("") + pad2(t.jamaah_mins);
}

function decodePrefs(v) {
  if (typeof v !== "string" || !/^[01]{4,5}(05|10|15)$/.test(v)) return null;
  const flags = v.slice(0, v.length - 2);
  const out = {};
  // A narrower value simply predates the flags on the end; they read as off.
  PREF_ORDER.forEach((k, i) => { out[k] = flags[i] === "1" ? "1" : "0"; });
  out.jamaah_mins = String(parseInt(v.slice(-2), 10));
  return out;
}

/* Every encoded value whose `index` flag is set, optionally pinned to one
   reminder offset. */
function prefValues(index, mins) {
  const want = mins == null ? null : pad2(mins);
  const out = [];
  // Both widths for a category that existed before al-Kahf; only the new width
  // for al-Kahf itself, since a four-flag value never carried that answer.
  const widths = index < LEGACY_FLAGS ? [LEGACY_FLAGS, PREF_ORDER.length] : [PREF_ORDER.length];
  for (const width of widths) {
    for (let bits = 0; bits < (1 << width); bits++) {
      const flags = [];
      for (let i = 0; i < width; i++) flags.push((bits >> (width - 1 - i)) & 1);
      if (flags[index] !== 1) continue;
      for (const m of PREF_MINUTES) {
        if (want && m !== want) continue;
        out.push(flags.join("") + m);
      }
    }
  }
  return out;
}

/* OneSignal ORs adjacent filters only when an explicit operator sits between
   them; without it they AND, which would match nobody. */
function anyOfFilter(values) {
  const f = [];
  values.forEach((v, i) => {
    if (i) f.push({ operator: "OR" });
    f.push({ field: "tag", key: PREF_TAG, relation: "=", value: v });
  });
  return f;
}

const TOPICS = {
  janazah:       { idx: 1, label: "Janāzah" },
  jamaah:        { idx: 0, label: "Jamāʿah reminders" },
  announcements: { idx: 2, label: "Announcements" },
  events:        { idx: 3, label: "Events & talks" },
  kahf:          { idx: 4, label: "Sūrah al-Kahf" },
};

/* Named exports alongside the Worker's own default export, so test/prefs.test.mjs
   can check THESE functions rather than a copy of them. A copy is what would
   drift, and what decides who a notification reaches is not a thing to test by
   resemblance. Cloudflare ignores named exports it was not asked for. */
export { PREF_TAG, PREF_ORDER, PREF_MINUTES, LEGACY_FLAGS, TOPICS,
         encodePrefs, decodePrefs, prefValues, anyOfFilter, safeLink };

/* ---------------- helpers ---------------- */
const enc = new TextEncoder();
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf)))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = s => Uint8Array.from(
  atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const hex2buf = h => Uint8Array.from(h.match(/.{2}/g).map(b => parseInt(b, 16)));

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/* PBKDF2-SHA256 — available in Workers; scrypt is not */
async function verifyPassword(password, stored) {
  const [saltHex, keyHex, iterStr] = String(stored).split(":");
  if (!saltHex || !keyHex) return false;
  // Workers refuse PBKDF2 above 100,000 iterations — clamp rather than throw,
  // so an older hash still verifies instead of taking the whole login down.
  const iterations = Math.min(parseInt(iterStr || "100000", 10) || 100000, 100000);
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: hex2buf(saltHex), iterations, hash: "SHA-256" }, key, 256);
  return timingSafeEqual(new Uint8Array(bits), hex2buf(keyHex));
}

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", key, enc.encode(data));
}
/* The member's session token, hashed the same way the membership edge function
   stored it (sha256 hex of the raw token), so the Worker can ask Supabase what
   this member owes WITHOUT the raw token ever travelling in the database call. */
async function sha256hex(s) {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(s));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function issueToken(secret) {
  const payload = b64url(enc.encode(JSON.stringify({ exp: Date.now() + SESSION_HOURS * 3600e3 })));
  return `${payload}.${b64url(await hmac(secret, payload))}`;
}
async function validToken(token, secret) {
  if (!token || !token.includes(".")) return false;
  const [payload, sig] = token.split(".");
  const expect = b64url(await hmac(secret, payload));
  if (!timingSafeEqual(enc.encode(sig), enc.encode(expect))) return false;
  try {
    return JSON.parse(new TextDecoder().decode(fromB64url(payload))).exp > Date.now();
  } catch { return false; }
}

/* Best-effort rate limiting. Workers isolates are short-lived and there may be
   several, so this slows abuse rather than guaranteeing a ceiling. The password
   plus an 8-hour session is the real control. */
const hits = new Map();
/* ---------------- gold and silver, for the zakat nisab ----------------

   WHY THIS IS HERE AND NOT ONLY IN THE APP. The calculator asked each phone
   to call three bullion APIs itself. When they all refuse — and a phone on
   mobile data is refused far more often than a server is, by user-agent
   filtering, by a captive portal, by an operator's DNS — the screen can only
   say "couldn't fetch today's price, please enter it below", which is the
   one thing that screen exists to save somebody doing.

   Asking once from here fixes both halves of that. A Worker is not a browser
   with an unusual user agent, so it is not filtered like one; and the answer
   is kept, so a provider having a bad afternoon costs nobody their nisab —
   this morning's price is still this morning's price.

   The app keeps its own direct routes as a fallback, so this being down is
   no worse than before it existed. */
const TROY_OZ_G = 31.1034768;

/* Wide enough for years of movement, narrow enough to catch a provider that
   has changed its units or started answering with an error page that happens
   to parse as a number. The app's own copy of these is in native/src/metals.js
   and they are meant to agree. */
const METAL_SANE = {
  goldOz: [500, 20000], silverOz: [3, 500], fx: [0.4, 1.6],
  goldG: [15, 700], silverG: [0.05, 20],
};
const METALS_KEY = "metals:last";
const METALS_FRESH_MS = 15 * 60e3;      // serve the stored figure rather than refetch
const METALS_MAX_AGE_MS = 7 * 864e5;    // older than this is not today's price

const inMetalRange = (v, [lo, hi]) => Number.isFinite(v) && v >= lo && v <= hi;

/* Pure: whatever the providers answered, in pounds per GRAM, or null if none
   of it is believable. Separated from the fetching so it can be tested —
   getting a unit wrong here would quietly put the nisab out by a factor of
   thirty-one. */
export function gramPrices({ gbp, goldOz, silverOz, rate }) {
  if (gbp) {
    const gold = Number(gbp.xauPrice) / TROY_OZ_G;
    const silver = Number(gbp.xagPrice) / TROY_OZ_G;
    if (inMetalRange(gold, METAL_SANE.goldG) && inMetalRange(silver, METAL_SANE.silverG))
      return { gold, silver, source: "goldprice.org" };
  }
  if (inMetalRange(goldOz, METAL_SANE.goldOz) &&
      inMetalRange(silverOz, METAL_SANE.silverOz) &&
      inMetalRange(rate, METAL_SANE.fx)) {
    const gold = (goldOz / TROY_OZ_G) * rate;
    const silver = (silverOz / TROY_OZ_G) * rate;
    if (inMetalRange(gold, METAL_SANE.goldG) && inMetalRange(silver, METAL_SANE.silverG))
      return { gold, silver, source: "gold-api.com" };
  }
  return null;
}

function limit(key, max, windowMs) {
  const now = Date.now();
  const rec = hits.get(key) || { n: 0, reset: now + windowMs };
  if (now > rec.reset) { rec.n = 0; rec.reset = now + windowMs; }
  rec.n++; hits.set(key, rec);
  return rec.n <= max;
}

function cors(origin, allowed) {
  const list = (allowed || "").split(",").map(s => s.trim()).filter(Boolean);
  const h = {
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  };
  if (origin && list.includes(origin)) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Vary"] = "Origin";
  }
  return h;
}
const json = (data, status, headers) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });

/* ---------------- worker ---------------- */
export default {
  async fetch(request, env, ctx) {
    // Always answer with CORS headers — a thrown error would otherwise return a
    // Cloudflare error page with none, which the browser reports only as an
    // opaque CORS failure and hides the real cause.
    const ch0 = cors(request.headers.get("Origin"), env.ALLOWED_ORIGIN);

    /* Before anything else, and never in the way of anything. note() counts
       only the handful of paths that are the congregation using the app, adds
       nothing to the request, records no identifier, and swallows its own
       errors — a number nobody reads in real time must never cost somebody
       their page. */
    try { note(env, ctx, request, supaRpc); } catch { /* never */ }

    try {
      return await handle(request, env);
    } catch (err) {
      return json({ error: "Server error: " + (err && err.message ? err.message : String(err)) }, 500, ch0);
    }
  },

  /* Fires every minute (Cron Trigger, set in wrangler.toml). Checks whether
     any prayer's jamāʿah time is due — or due in 5/10/15 minutes, matching
     each subscriber's own preference — and sends if so. */
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runJamaahReminders(env));
    ctx.waitUntil(runKahfReminder(env));
    ctx.waitUntil(runPrune(env));
    /* A quiet evening can leave a handful of counts held in an isolate that
       never reaches the flush threshold. This only sees the tally if the cron
       happens to run in the same isolate, which is why it is a tidy-up and
       not the mechanism. */
    if (due()) ctx.waitUntil(flush(env, supaRpc));
  },
};

/* ================= the nightly tidy ================= */

/* Crash reports are already well bounded in number — the same fault from a
   hundred phones is one row, and a trigger caps new faults at forty an hour
   per masjid — but nothing has ever bounded them in TIME. Every distinct
   fault the app has had is kept for ever, including ones from versions nobody
   runs and ones somebody marked fixed months ago. Slow and small rather than
   dangerous, which is exactly the sort of thing noticed only when the
   database is already full.

   Done from here rather than with pg_cron so it is visible in code that gets
   read and tested, and so it does not depend on an extension being enabled.
   The rules themselves are in db/148_prune_app_crashes.sql. */
const PRUNE_LOCAL_TIME = "03:10";

/* Pure, so which minute owns the daily run can be checked without a database
   and without waiting until ten past three. */
export function shouldPrune(hm) { return hm === PRUNE_LOCAL_TIME; }

async function runPrune(env) {
  const { date, hm } = londonNow();
  if (!shouldPrune(hm)) return { skipped: `not ${PRUNE_LOCAL_TIME}` };
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY)
    return { skipped: "no Supabase service key" };

  /* Once a day, not once a minute, and marked BEFORE the call: a prune that
     fails is not worth retrying sixty times before four o'clock. */
  const key = `prune:${date}`;
  if (await env.SENT_KV.get(key)) return { skipped: true };
  await env.SENT_KV.put(key, "1", { expirationTtl: DEDUP_TTL_SECONDS });

  try {
    const res = await fetch(`${supaBaseUrl(env)}/rest/v1/rpc/prune_app_crashes`, {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_SERVICE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.log("crash prune failed", res.status, JSON.stringify(body));
      return { ok: false, error: `prune ${res.status}` };
    }
    console.log("crash prune", date, JSON.stringify(body));
    return { ok: true, ...body };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

/* ================= scheduled jamāʿah reminders ================= */

/* The year is derived, not pinned. This was a constant naming the 2026 file,
   which does not fail on 1 January — the file still exists, so the fetch
   succeeds, today's date is simply not in it, and the run returns
   { skipped: "no timetable entry for ..." } every minute, for ever, telling
   nobody. A run that asks for the year it is in gets a 404 it can report. */
/* Read the dataset and say where it ends. Used by the reminder run and by
   /api/health, so "when do the reminders stop" has an answer somebody can go
   and look at rather than a date in a README.

   COVERAGE LOOKS AHEAD. When this year is nearly out, it checks whether next
   year's timetable is already published and, if it is, reports coverage running
   to next year's end — because on 1 January the run rolls to that file by
   itself and the reminders never actually stop. Without this the admin banner
   warned every December about a timetable that was already in place. The run
   still reads THIS year's `data` for today; only the reported coverage extends.
   See src/timetable.js. */
async function timetableState() {
  const { date } = londonNow();
  const year = Number(date.slice(0, 4));
  try {
    const res = await fetch(timetableUrl(year), { cf: { cacheTtl: 0 } });
    if (res.status === 404)
      return { year, missing: true, note: `data/timetable-${year}.json does not exist — the reminders have stopped` };
    if (!res.ok) return { year, error: `timetable fetch ${res.status}` };
    const data = await res.json();
    const days = Object.keys(data.days || {}).sort();
    if (!days.length) return { year, error: "timetable has no days in it" };

    /* Peek at next year only when this one is nearly out, so a normal day does
       not pay for a second fetch. A failure to read it just means no look-ahead
       — this year's figure stands. */
    let nextDays = null;
    const thisLeft = Math.round((Date.parse(days[days.length - 1] + "T12:00:00Z") - Date.parse(date + "T12:00:00Z")) / 86400000);
    if (thisLeft <= LOOKAHEAD_DAYS) {
      try {
        const nres = await fetch(timetableUrl(year + 1), { cf: { cacheTtl: 0 } });
        if (nres.ok) nextDays = Object.keys(((await nres.json()).days) || {}).sort();
      } catch { /* next year not reachable — fall back to this year's figure */ }
    }

    const cov = timetableCoverage(date, days, nextDays);
    return { year, lastDate: cov.lastDate, daysLeft: cov.daysLeft, exhausted: cov.exhausted, today: date, data };
  } catch (e) {
    return { year, error: e.message };
  }
}
const PRAYER_NAMES = { fajr: "Fajr", zuhr: "Zuhr", asr: "Asr", maghrib: "Maghrib", isha: "Isha" };
const OFFSETS = [5, 10, 15];      // must match the choices in the app's UI
const DEDUP_TTL_SECONDS = 60 * 60 * 26;   // a little over a day — always covers the next run

function londonNow() {
  // Cron Triggers always fire on UTC wall-clock; converting per run sidesteps
  // BST entirely rather than trying to compute the offset ourselves.
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date());
  const get = t => parts.find(p => p.type === t).value;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, hm: `${get("hour")}:${get("minute")}` };
}

function minusMinutes(hm, n) {
  const [h, m] = hm.split(":").map(Number);
  let v = h * 60 + m - n;
  if (v < 0) v += 1440;
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
}

/* WHO A SCHEDULED REMINDER IS FOR — by platform as well as by tag.
 *
 * The app schedules its jamāʿah and Sūrah al-Kahf reminders on the phone
 * itself. That is the whole reason they arrive with no signal, and it is what
 * the app's own Notifications screen promises: "Jamāʿah and Sūrah al-Kahf
 * reminders are set on this phone and arrive with no signal." So a push for
 * the same prayer is not a reminder, it is a second copy of one the person
 * already has — the same words twice, a minute apart.
 *
 * A browser subscriber cannot schedule anything locally. Nothing wakes a web
 * page to say Asr is in ten minutes, which is the reason this scheduler was
 * written at all. For them the push IS the reminder, and on 14 October 2026
 * they were the majority: of fifteen devices on the jamāʿah reminder, nine
 * were Safari or Chrome and six were the app. So the push cannot simply be
 * switched off.
 *
 * `webOnly` therefore sends to browser subscriptions only, and is set on both
 * scheduled reminders, because the app arms both of them itself. Everybody
 * still gets their 5/10/15-minute reminder — app users from their own phone,
 * browser users from here — and nobody gets it twice.
 *
 * It is NOT set on janāzah, announcements or events: nothing schedules those
 * locally and they must reach every subscriber.
 *
 * SEQUENCING, and it matters: an app older than the build that fixed arm()
 * has NO working local reminders. Deploying this before that build is live
 * leaves those phones with neither copy. See REMINDERS.md.
 */
export function reminderPayload(appId, { title, body, idx = 0, tagMins, webOnly }) {
  const payload = {
    app_id: appId,
    headings: { en: title },
    contents: { en: body },
    filters: anyOfFilter(prefValues(idx, tagMins == null ? null : tagMins)),
    /* These are web-only today, so app_url is never used — it is set anyway,
       so that the day somebody lifts the platform restriction this does not
       quietly start sending app users to a web page again. */
    web_url: `${SITE}/`,
    app_url: APP_TIMES,
  };
  if (webOnly) {
    /* Named one by one rather than trusting isAnyWeb alone to imply the rest.
       A platform flag that quietly defaults to "true" is how this would turn
       back into a duplicate without anybody touching it. */
    payload.isAnyWeb  = true;
    payload.isIos     = false;
    payload.isAndroid = false;
    payload.isHuawei  = false;
    payload.isAdm     = false;
  }
  return payload;
}

async function sendReminder(env, { key, idx = 0, tagMins, title, body, webOnly }) {
  const already = await env.SENT_KV.get(key);
  if (already) return { skipped: true };

  // Advance reminders target one offset group (5/10/15). The "jamāʿah is
  // now" alert has no offset — it goes to everyone who has jamāʿah
  // reminders switched on, since that preference is about how much warning
  // they want, not whether they want to know it has started.
  // the chosen topic switched on, and — for jamāʿah — this exact offset
  const values = prefValues(idx, tagMins == null ? null : tagMins);
  /* Every value has to be listed separately because tag filters only test
     equality, and the list grew when al-Kahf widened the encoding. If this
     ever gets long enough for OneSignal to refuse it, the send fails loudly
     here rather than quietly reaching nobody. */
  if (values.length > 120) {
    return { sent: false, error: `filter too large: ${values.length} values` };
  }

  const res = await fetch("https://api.onesignal.com/notifications", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Key ${env.ONESIGNAL_REST_API_KEY}` },
    body: JSON.stringify(reminderPayload(env.ONESIGNAL_APP_ID, { title, body, idx, tagMins, webOnly })),
  });
  const data = await res.json().catch(() => ({}));

  // Mark as sent even on failure — a bad send retried every minute for the
  // rest of the window is worse than one missed reminder.
  await env.SENT_KV.put(key, "1", { expirationTtl: DEDUP_TTL_SECONDS });

  if (!res.ok || data.errors) {
    const msg = Array.isArray(data.errors) ? data.errors.join(", ") : `OneSignal ${res.status}`;
    return { sent: false, error: msg };
  }
  return { sent: true, recipients: data.recipients ?? 0 };
}

/* The app displays times embedded in index.html; this scheduler reads
   data/timetable-2026.json. They are generated from the same source and
   must always agree — but if an annual refresh ever updated one and not
   the other, notifications would fire at times the app doesn't show.
   That failure would be silent and would undermine the one thing people
   trust this app for, so the scheduler verifies a match before sending
   and stays quiet rather than announcing a time nobody can see. */
async function timetableMatchesApp(rec, date) {
  try {
    const res = await fetch("https://taiyabahapp.ysbdesigns.uk/index.html", { cf: { cacheTtl: 0 } });
    if (!res.ok) return { ok: true, note: "app unreachable, proceeding" };
    const html = await res.text();
    const m = html.match(/"\d{4}-\d{2}-\d{2}"\s*:\s*\{[^}]*\}[^}]*\}[^}]*\}/g);
    if (!m) return { ok: true, note: "couldn't parse app data, proceeding" };
    // find this date's block in the app's embedded data
    const block = m.find(b => b.startsWith('"' + date + '"'));
    if (!block) return { ok: true, note: "date not in app data, proceeding" };
    for (const [prayer, t] of Object.entries(rec.jamaat)) {
      if (!block.includes('"' + t + '"')) {
        return { ok: false, note: `${prayer} jamāʿah ${t} not found in the app's own timetable` };
      }
    }
    return { ok: true };
  } catch (e) {
    return { ok: true, note: "check failed, proceeding: " + e.message };
  }
}

/* ================= Sūrah al-Kahf, Friday =================

   The window for reciting al-Kahf runs from Maghrib on Thursday to Maghrib on
   Friday. A single reminder on Friday morning sits well inside it and still
   leaves the whole day; an evening one would reach people with an hour left.

   Nothing here reads the timetable. Tying it to Fajr would be neater, but Fajr
   is before five in midsummer and a notification then is an unkindness, not a
   reminder. A fixed civil time is the honest choice. */
const KAHF_LOCAL_TIME = "09:00";
const KAHF_TOPIC_IDX = PREF_ORDER.indexOf("kahf");

function londonWeekday() {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London", weekday: "long",
  }).format(new Date());
}

async function runKahfReminder(env) {
  const { date, hm } = londonNow();
  if (londonWeekday() !== "Friday") return { skipped: "not Friday" };
  if (hm !== KAHF_LOCAL_TIME) return { skipped: `not ${KAHF_LOCAL_TIME}` };

  return sendReminder(env, {
    key: `kahf:${date}`,
    idx: KAHF_TOPIC_IDX,
    tagMins: null,                       // nothing to offset against
    webOnly: true,                       // the app arms this one itself
    title: "Sūrah al-Kahf",
    body: "It is Jumuʿah. Whoever reads Sūrah al-Kahf today has a light between this Friday and the next.",
  });
}

/* A data URL in, a public HTTPS URL out. Supabase Storage is addressed
   directly rather than through a client library, because a Worker should not
   carry one for three lines of REST. */
/* Posters are served THROUGH this Worker, not straight off Supabase Storage.
 *
 * Supabase's free tier allows 5GB of egress a month. A poster is downloaded
 * once by every phone that opens the notice, so at five thousand congregants
 * a single 1MB poster is 5GB — the whole month, one announcement. The office
 * cannot be expected to think about that before posting a janāzah notice.
 *
 * So the stored URL points here, and this fetches from Supabase with
 * `cacheEverything`, which puts the image in Cloudflare's cache. Supabase then
 * serves each poster a handful of times no matter how many people look at it,
 * and Cloudflare — whose bandwidth is not metered — serves the rest. The
 * response also carries an immutable year-long Cache-Control, so each phone
 * fetches a given poster once ever.
 *
 * The name is generated here and never comes from a person, but it arrives
 * back as a path segment, so it is checked rather than trusted: a bucket is
 * not a thing to let a URL wander around in. */
export function posterName(pathname) {
  const name = pathname.slice("/api/poster/".length);
  return /^[0-9]{10,16}-[0-9a-f]{8}\.(jpg|png|webp)$/.test(name) ? name : null;
}

const POSTER_CACHE_SECONDS = 30 * 86400;

/* WHERE A NOTIFICATION TAKES YOU, which is not the same place on a phone as
 * in a browser.
 *
 * Every send used to carry one `url`, the website's. On a browser that is
 * right — the page IS the app. On a phone it is wrong twice over: it throws
 * somebody out of the app they just installed and into a web page, and once
 * the website is retired it opens a dead address. Every janāzah alert, every
 * announcement.
 *
 * OneSignal takes the two separately. `web_url` goes to browser subscribers
 * and `app_url` to the app, where it is a deep link the app already knows how
 * to route — see the `linking` config in native/src/App.jsx, which exists for
 * exactly this. The Notices tab lists newest first, so the notice that was
 * just announced is the one at the top: opening that tab is opening the thing
 * the notification is about. */
const SITE = "https://taiyabahapp.ysbdesigns.uk";
/* WHERE A TAPPED NOTIFICATION LANDS.
   The Notices tab became two screens in November 2026: Events, which is the
   calendar and the posters, and Notifications, which is what the masjid has
   said. An event notification should open the calendar; a janāzah should
   not, because a janāzah is today and a month grid is the wrong thing to
   put in front of somebody reading one.
   `notices` STAYS ROUTABLE in the app and still means Notifications, because
   every notification already delivered to a phone carries this URL and those
   do not get rewritten. links.test.mjs checks both of these resolve. */
const APP_NOTICES = "taiyabah://notices";
const APP_EVENTS  = "taiyabah://events";
const APP_TIMES   = "taiyabah://times";

async function uploadPoster(env, dataUrl, origin) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) return { error: "The poster must be a JPEG, PNG or WebP image." };

  const bytes = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0));
  /* The office's own page shrinks a poster to about 1600px before it gets
     here, which turns a 5MB photograph into a few hundred KB. This ceiling is
     therefore not a normal limit somebody bumps into — it is the alarm for a
     browser where that shrinking did not happen, and it is deliberately low
     enough to go off rather than quietly fill the bucket. */
  if (bytes.length > 2 * 1024 * 1024)
    return { error: "The poster is over 2 MB after resizing, which should not happen. Try a smaller image." };

  const ext = m[1] === "image/png" ? "png" : m[1] === "image/webp" ? "webp" : "jpg";
  const name = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const base = supaBaseUrl(env);

  const res = await fetch(`${base}/storage/v1/object/notices/${name}`, {
    method: "POST",
    headers: {
      apikey: env.SUPABASE_SERVICE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
      "Content-Type": m[1],
      "Cache-Control": "public, max-age=31536000, immutable",
    },
    body: bytes,
  });
  if (!res.ok) return { error: `Poster upload failed (${res.status})` };
  /* Through this Worker, for the reason above. Taken from the request rather
     than written down, so this keeps working if the Worker ever moves. */
  return { url: `${origin}/api/poster/${name}` };
}

const supaBaseUrl = (env) =>
  String(env.SUPABASE_URL).trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");

/* Notices are written through publish_notice(), never by inserting into the
   table. The service key holds no table privileges in this project — not on
   notices, not on hall_bookings, not on anything — and the first send from
   the office failed with 42501 because this code assumed otherwise. Bypassing
   RLS is not the same as being granted INSERT.

   That lockdown is the website's pattern rather than an oversight, and it is
   the right one: this key sits in an internet-facing Worker, so the less it
   can do the better. db/002_publish_notice.sql gives it exactly one verb. */
async function supaRpc(env, fn, args) {
  const res = await fetch(`${supaBaseUrl(env)}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: env.SUPABASE_SERVICE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  const txt = await res.text();
  if (!res.ok) return { error: `${res.status} ${txt.slice(0, 200)}` };
  try {
    const parsed = JSON.parse(txt);
    return { data: Array.isArray(parsed) ? parsed[0] : parsed };
  } catch { return { data: null }; }
}

/* If the notice cannot be saved, the poster that was uploaded a moment ago is
   litter nobody will ever look at. Best effort — a failed cleanup must not
   turn one error into two. */
async function deletePoster(env, url) {
  if (!url) return;
  const name = url.split("/object/public/notices/")[1];
  if (!name) return;
  try {
    await fetch(`${supaBaseUrl(env)}/storage/v1/object/notices/${name}`, {
      method: "DELETE",
      headers: {
        apikey: env.SUPABASE_SERVICE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
      },
    });
  } catch { /* the notice failing is the thing worth reporting, not this */ }
}

/* An office-supplied tap-through link — a live-stream URL the masjid wants
   people to open straight from the notification. It must be a full https web
   address: a custom scheme, plain http, javascript:, data: or anything that
   does not parse is refused here rather than pushed to every phone. Returns
   the normalised address, or null. The 400-character ceiling is a sanity
   bound, not a real link length. */
function safeLink(raw) {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (!s || s.length > 400) return null;
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== "https:") return null;
  return u.href;
}

/* The same targeting as any other send, plus the poster. Each platform names
   the field differently and ignores the others, so all three go every time. */
async function sendNotice(env, { topic, title, body, imageUrl, id, link }) {
  const t = TOPICS[topic];
  /* Deep link to the notice itself, not just the tab. Safari web push — which
     is every subscriber while the app is a PWA rather than a wrapped native
     app — will not draw the poster in the banner, so the tap has to do it:
     the app opens that notice and puts the poster on screen. */
  const payload = {
    app_id: env.ONESIGNAL_APP_ID,
    headings: { en: title },
    contents: { en: body },
    filters: anyOfFilter(prefValues(t.idx)),
    /* Normally a tapped notice lands on the app's own ground — the notice's
       page in a browser, the Notifications (or Events) tab in the app. But a
       send MAY carry an explicit office `link`, and then BOTH channels point
       at it. This is the one sanctioned way a push sends someone out of the
       app: it is admin-only, deliberate, and the link is https-validated by
       safeLink() before it ever reaches here. It overrides web_url and app_url
       together, never just one — a live-stream push that reached the browser
       but dumped the app audience in the Notices tab would be the worst of
       both. destinations.test.mjs holds this exception to the deep-link rule. */
    web_url: link || (id ? `${SITE}/#notice=${id}` : `${SITE}/#notices`),
    app_url: link || (topic === "events" ? APP_EVENTS : APP_NOTICES),
  };
  if (imageUrl) {
    payload.big_picture = imageUrl;                 // Android
    payload.ios_attachments = { poster: imageUrl }; // iOS
    payload.chrome_web_image = imageUrl;            // web push
  }
  const res = await fetch("https://api.onesignal.com/notifications", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Key ${env.ONESIGNAL_REST_API_KEY}` },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.errors) {
    return { sent: false, error: Array.isArray(data.errors) ? data.errors.join(", ") : `OneSignal ${res.status}` };
  }
  /* `recipients` is null, not 0, when OneSignal does not give us a count. A
     category (tag-filter) send on api.onesignal.com returns NO recipient count
     in the create response — delivery is computed afterwards — so a 0 here
     never means "nobody is subscribed", and the admin must not say it does. It
     reads the true figure from /api/reach once OneSignal has delivered. The
     notification id is handed back so it can. */
  return { sent: true, recipients: data.recipients ?? null, osid: data.id || null };
}

async function runJamaahReminders(env) {
  const { date, hm } = londonNow();
  const results = [];

  const tt = await timetableState();
  if (tt.missing || tt.error) {
    console.error("reminder run: no usable timetable —", tt.note || tt.error);
    return { error: tt.note || tt.error, year: tt.year };
  }
  const rec = tt.data.days[date];
  if (!rec) {
    /* Running past the end of the dataset is not a skip. A skip is an ordinary
       minute with nothing due; this is every minute from now on, and the
       congregation stops being told about jamāʿah without anybody deciding
       that. It is logged as an error and reported by /api/health, which is
       what the Admin Centre's banner reads. */
    const why = tt.exhausted
      ? `the ${tt.year} timetable ends on ${tt.lastDate} — no reminders will be sent again until a new year is published`
      : `no timetable entry for ${date}`;
    console.error("reminder run HALTED —", why);
    return { halted: "timetable exhausted", detail: why, date };
  }

  // Never announce a time the app itself isn't showing.
  const match = await timetableMatchesApp(rec, date);
  if (!match.ok) {
    console.error("reminder run HALTED — timetable mismatch:", match.note);
    return { halted: "timetable mismatch", detail: match.note, date, hm };
  }

  const isFriday = new Date(date + "T12:00:00Z").getUTCDay() === 5;

  for (const prayer of Object.keys(PRAYER_NAMES)) {
    const jamaat = rec.jamaat[prayer];
    if (!jamaat) continue;

    const isJumuah = isFriday && prayer === "zuhr" && rec.jummah && rec.jummah.first;
    const label = isJumuah ? "Jumuʿah" : PRAYER_NAMES[prayer];
    // On Fridays the Zuhr *jamaat* field already reflects 1st Jumuʿah, so the
    // existing offset math still applies — only the wording changes.

    for (const mins of OFFSETS) {
      if (minusMinutes(jamaat, mins) !== hm) continue;
      const key = `sent:${date}:${prayer}:${mins}`;
      const r = await sendReminder(env, {
        key, tagMins: mins,
        webOnly: true,                   // the app arms this one itself
        title: `${label} Jamāʿah in ${mins} min`,
        body: `${label} jamāʿah is at ${jamaat}.`,
      });
      results.push({ prayer: label, mins, ...r });
    }

    /* THERE IS NO SECOND NOTIFICATION AT THE JAMĀʿAH ITSELF.
     *
     * There used to be: "Jamāʿah Time Now", sent as the prayer began, on top
     * of the advance reminder. The committee's view was that two notifications
     * per prayer — ten a day — is more than people want from a masjid, and
     * they are right. The advance reminder is the one that is useful, because
     * it is the one you can still act on.
     *
     * Removed rather than made optional: a switch for it would be a sixth
     * thing to explain on the Notifications screen in return for a
     * notification nobody asked to keep. If it is ever wanted back it belongs
     * to the phone, not here — a local reminder at the jamāʿah time arrives on
     * time and with no signal, which this never reliably did.
     */
  }
  if (results.length) console.log("reminder run", date, hm, JSON.stringify(results));
  return { date, hm, results };
}

async function handle(request, env) {
  {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const ch = cors(origin, env.ALLOWED_ORIGIN);
    const ip = request.headers.get("CF-Connecting-IP") || "?";

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: ch });

    if (url.pathname === "/api/health") {
      return json({
        ok: true,
        configured: {
          appId: !!env.ONESIGNAL_APP_ID,
          restKey: !!env.ONESIGNAL_REST_API_KEY,
          passwordHash: !!env.ADMIN_PASSWORD_HASH,
          sessionSecret: !!env.SESSION_SECRET,
          /* Notices need Supabase as well. Reported here so "the poster
             didn't send" can be answered by looking, rather than by guessing
             which of two secrets never got added. Names only — never values. */
          supabaseUrl: !!env.SUPABASE_URL,
          supabaseKey: !!env.SUPABASE_SERVICE_KEY,
          allowedOrigin: env.ALLOWED_ORIGIN || null,
        },
        timetable: await (async () => {
          const t = await timetableState();
          return { year: t.year, lastDate: t.lastDate || null, daysLeft: t.daysLeft ?? null,
                   exhausted: !!t.exhausted, missing: !!t.missing, error: t.error || null };
        })(),
        yourOrigin: request.headers.get("Origin") || null,
      }, 200, ch);
    }

    if (url.pathname === "/api/login" && request.method === "POST") {
      if (!limit(`login:${ip}`, 8, 15 * 60e3))
        return json({ error: "Too many attempts. Try again in a few minutes." }, 429, ch);
      let body = {};
      try { body = await request.json(); } catch {}
      if (typeof body.password !== "string" || !(await verifyPassword(body.password, env.ADMIN_PASSWORD_HASH)))
        return json({ error: "Incorrect password" }, 401, ch);
      return json({ token: await issueToken(env.SESSION_SECRET), expiresInHours: SESSION_HOURS }, 200, ch);
    }

    if (url.pathname === "/api/send" && request.method === "POST") {
      const token = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
      if (!(await validToken(token, env.SESSION_SECRET)))
        return json({ error: "Not signed in" }, 401, ch);
      if (!limit(`send:${ip}`, 20, 60 * 60e3))
        return json({ error: "Send limit reached for this hour." }, 429, ch);

      let body = {};
      try { body = await request.json(); } catch {}
      const t = TOPICS[body.topic];
      if (!t) return json({ error: "Unknown topic" }, 400, ch);
      const title = typeof body.title === "string" ? body.title.trim() : "";
      const message = typeof body.body === "string" ? body.body.trim() : "";
      if (!title || title.length > 70)  return json({ error: "Title must be 1–70 characters" }, 400, ch);
      if (!message || message.length > 220) return json({ error: "Message must be 1–220 characters" }, 400, ch);

      const res = await fetch("https://api.onesignal.com/notifications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Key ${env.ONESIGNAL_REST_API_KEY}`,
        },
        body: JSON.stringify({
          app_id: env.ONESIGNAL_APP_ID,
          headings: { en: title },
          contents: { en: message },
          filters: anyOfFilter(prefValues(t.idx)),
          web_url: `${SITE}/#notices`,
          app_url: body.topic === "events" ? APP_EVENTS : APP_NOTICES,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.errors) {
        const message = Array.isArray(data.errors) ? data.errors.join(", ")
          : data.errors ? JSON.stringify(data.errors) : `OneSignal returned ${res.status}`;
        return json({ error: message }, 502, ch);
      }
      return json({ ok: true, id: data.id, recipients: data.recipients ?? null, topic: t.label }, 200, ch);
    }

    /* The real fix: this is now how every device sets its own tags.
       The browser SDK's own tag-write call is unreliable (see /api/force-tag
       above, and github.com/OneSignal/OneSignal-Website-SDK/issues/1093) —
       consistently 409s across every device and browser tested, despite the
       exact same subscription being trivially writable server-to-server.
       So writing tags is moved server-side entirely: the app tells us its
       own OneSignal ID and desired preferences, we do the actual PATCH here
       with the REST key, exactly like the proven-working force-tag test.

       Deliberately PUBLIC — any subscribed device calls this for itself,
       there's no admin login for a congregant turning their own reminders
       on or off. Kept safe by: rate limiting per IP, a shape check on the
       id, and a strict allow-list — this endpoint can only ever set these
       five known keys to their five known valid values. It cannot be used
       to write arbitrary data to a subscription, on this app or any other.
       POST /api/set-my-tags  { id, jamaah, jamaah_mins, janazah, announcements, events } */
    if (url.pathname === "/api/set-my-tags" && request.method === "POST") {
      /* Rate limited per device rather than per address. Everyone on the
         masjid's wifi shares one public IP, so a per-IP cap counts a whole
         congregation as a single caller: ten people opening the app a few
         times each is enough to exhaust it, and the writes that get refused
         leave those devices untagged — indistinguishable from the fault this
         endpoint exists to fix. The per-device cap is what actually bounds
         abuse here; the address cap stays as a backstop, set high enough that
         a room full of people never reaches it.

         SET FOR A CONGREGATION, NOT A ROOM. This was 600/hour, chosen for "a
         room full of people". The masjid has thousands, and the hour after
         the app is announced at Jumuʿah is the one hour when every phone in
         the building writes its tags at once, over one public IP. At 600 the
         six-hundred-and-first person is refused and left untagged — silently
         unreachable by every announcement from then on, with a working app in
         their hand. The failure would look exactly like the app not working
         for "some people", on the single day it matters most.

         A device that is abusing this is still stopped by the per-device cap
         below, which is the one with teeth. */
      const ip = request.headers.get("CF-Connecting-IP") || "?";
      if (!limit(`tags-ip:${ip}`, 20000, 60 * 60e3))
        return json({ error: "Too many attempts from this network. Try again shortly." }, 429, ch);

      let body = {};
      try { body = await request.json(); } catch {}

      const id = typeof body.id === "string" ? body.id : "";
      if (!/^[0-9a-f-]{20,50}$/i.test(id)) return json({ error: "Missing or malformed id" }, 400, ch);

      if (!limit(`tags-id:${id}`, 40, 60 * 60e3))
        return json({ error: "Too many preference updates for this device. Try again shortly." }, 429, ch);

      const bit = v => (v === true || v === "1" || v === 1) ? "1" : "0";
      const mins = ["5", "10", "15"].includes(String(body.jamaah_mins)) ? String(body.jamaah_mins) : "10";
      const tags = {
        jamaah:        bit(body.jamaah),
        jamaah_mins:   mins,
        janazah:       bit(body.janazah),
        announcements: bit(body.announcements),
        events:        bit(body.events),
        kahf:          bit(body.kahf),
      };

      /* Stored as one tag, not five — see the note on PREF_TAG. The app still
         sends the five preferences and still gets them back, so nothing on the
         phone needs to know how they are packed. */
      const encoded = encodePrefs(tags);

      /* The app sends whichever id it can obtain. Usually that is the user id,
         but the Web SDK does not always surface one, in which case it sends
         the subscription id instead — a device with a working subscription
         must never be left untaggable over which identifier came to hand.
         Try it as a user id, and resolve it as a subscription id if that
         record does not exist. */
      const base = `https://api.onesignal.com/apps/${env.ONESIGNAL_APP_ID}`;
      const auth = { Authorization: `Key ${env.ONESIGNAL_REST_API_KEY}` };
      let userId = id, resolvedVia = "id as given";

      const probe = await fetch(`${base}/users/by/onesignal_id/${id}`, { headers: auth });
      if (probe.status === 404) {
        const idRes = await fetch(`${base}/subscriptions/${id}/user/identity`, { headers: auth });
        if (idRes.ok) {
          const idData = await idRes.json().catch(() => ({}));
          const resolved = idData && idData.identity && idData.identity.onesignal_id;
          if (resolved) { userId = resolved; resolvedVia = "resolved from subscription id"; }
        }
      }

      const userUrl = `${base}/users/by/onesignal_id/${userId}`;
      const patch = body => fetch(userUrl, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Key ${env.ONESIGNAL_REST_API_KEY}`,
        },
        body: JSON.stringify({ properties: { tags: body } }),
      });

      /* An empty value deletes a tag, so the same write clears the
         per-category tags older builds left behind. If the plan counts those
         removals against the limit, fall back to writing the one tag alone —
         storing the preference matters more than tidying up. */
      const withCleanup = { [PREF_TAG]: encoded };
      for (const k of LEGACY_TAGS) withCleanup[k] = "";

      let res = await patch(withCleanup);
      const cleaned = res.ok;
      if (!res.ok) res = await patch({ [PREF_TAG]: encoded });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) return json({ error: `OneSignal returned ${res.status}`, tried: userId, via: resolvedVia, detail: data }, 502, ch);

      /* Read back rather than trusting the write: assuming success is exactly
         what hid the tag-limit failure for so long. */
      const check = await fetch(userUrl, { headers: { Authorization: `Key ${env.ONESIGNAL_REST_API_KEY}` } });
      const stored = check.ok
        ? ((await check.json().catch(() => ({}))).properties || {}).tags || {}
        : null;
      const prefs = stored ? decodePrefs(stored[PREF_TAG]) : null;

      if (stored && !prefs)
        return json({ error: "OneSignal did not store the categories", stored }, 502, ch);

      return json({ ok: true, cleaned, via: resolvedVia, tags: prefs || tags, stored }, 200, ch);
    }

    /* A congregant sending their own diagnostics in.

       Every fault this app has had was invisible until someone photographed
       the Having trouble panel and sent it over. This does that properly:
       the panel's own text, plus whatever the person wants to say about it.

       Unauthenticated, because a congregant has no password and the whole
       point is that it works on a phone that is misbehaving. Bounded by a
       size cap, a rate limit, and by storing only the two fields it is sent —
       nothing here is echoed back to any caller, so it cannot be used to keep
       or serve content for anyone else. Reports expire on their own.

       POST /api/report { report, note } */
    if (url.pathname === "/api/report" && request.method === "POST") {
      /* One address, many people. Twenty an hour is four congregants having a
         bad morning, and a diagnostic report that is refused is the one piece
         of evidence nobody can reconstruct later. */
      if (!limit(`report:${ip}`, 400, 60 * 60e3))
        return json({ error: "Too many reports from this network just now." }, 429, ch);

      let body = {};
      try { body = await request.json(); } catch {}

      const report = typeof body.report === "string" ? body.report.slice(0, REPORT_MAX) : "";
      const note   = typeof body.note   === "string" ? body.note.slice(0, 500)         : "";
      if (!report.trim()) return json({ error: "Nothing to send" }, 400, ch);

      const at = new Date().toISOString();
      const ref = at.slice(0, 19).replace(/[:T-]/g, "") + "-" +
                  Math.random().toString(36).slice(2, 6).toUpperCase();

      await env.SENT_KV.put(`report:${ref}`, JSON.stringify({ ref, at, note, report }),
        { expirationTtl: REPORT_TTL_SECONDS });

      /* Email as well, when a sender is configured. Deliberately after the
         store and deliberately not fatal: a report that reached the admin
         screen is not lost because an email provider was down or unset. */
      let emailed = false, emailError = null;
      if (env.RESEND_API_KEY && env.REPORT_EMAIL) {
        try {
          const r = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${env.RESEND_API_KEY}`,
            },
            body: JSON.stringify({
              from: env.REPORT_FROM || "Taiyabah App <onboarding@resend.dev>",
              to: [env.REPORT_EMAIL],
              subject: `Taiyabah app diagnostic ${ref}`,
              text: [note ? `They said:\n${note}\n` : "(no note)\n",
                     `Reference: ${ref}`, `Sent: ${at}`, "", report].join("\n"),
            }),
          });
          emailed = r.ok;
          if (!r.ok) emailError = `Resend returned ${r.status}`;
        } catch (e) { emailError = e && e.message ? e.message : String(e); }
      }

      // the reference is the person's receipt, so they can quote it
      return json({ ok: true, ref, emailed, emailError }, 200, ch);
    }

    /* Reports, newest first. Admin only — these carry device identifiers. */
    /* What the app is used for. Read through the Worker rather than from the
       browser because the office signs in HERE, with a session token, and not
       with a Supabase account — admin.html has no JWT to call a database
       function with. The service key is what reaches Supabase, and
       usage_for_office() is granted to it and to nothing else.

       These are the totals from db/149-153: a date, a feature, a platform and
       a number. There is nothing in them about any individual, because there
       is nothing about any individual anywhere in the table. */
    if (url.pathname === "/api/usage" && request.method === "GET") {
      const token = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
      if (!(await validToken(token, env.SESSION_SECRET))) return json({ error: "Not signed in" }, 401, ch);
      if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY)
        return json({ error: "Usage is not configured: the Worker has no Supabase service key." }, 501, ch);

      const days = Math.min(Math.max(parseInt(url.searchParams.get("days") || "30", 10) || 30, 1), 365);
      const { data, error } = await supaRpc(env, "usage_for_office", { p_days: days });
      if (error) return json({ error: `Could not read the usage totals: ${error}` }, 502, ch);
      return json(data || { ok: true, totals: [], platforms: [], by_day: [] }, 200, ch);
    }

    /* The live install count, read the same way usage is — through the service
       key, from installs_for_office() (db/186), which is granted to service_role
       and to nothing else. Counts only: a total, the platform split, how many
       are active, how many are new this week, and a country breakdown. There is
       no identifier of any kind in the table behind it (db/185). */
    if (url.pathname === "/api/installs" && request.method === "GET") {
      const token = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
      if (!(await validToken(token, env.SESSION_SECRET))) return json({ error: "Not signed in" }, 401, ch);
      if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY)
        return json({ error: "Installs are not configured: the Worker has no Supabase service key." }, 501, ch);

      const { data, error } = await supaRpc(env, "installs_for_office", {});
      if (error) return json({ error: `Could not read the install totals: ${error}` }, 502, ch);
      return json(data || { ok: true, total: 0, ios: 0, android: 0, by_country: [] }, 200, ch);
    }

    if (url.pathname === "/api/reports" && request.method === "GET") {
      const token = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
      if (!(await validToken(token, env.SESSION_SECRET))) return json({ error: "Not signed in" }, 401, ch);

      const list = await env.SENT_KV.list({ prefix: "report:", limit: 60 });
      const items = [];
      for (const k of list.keys) {
        const v = await env.SENT_KV.get(k.name);
        if (v) { try { items.push(JSON.parse(v)); } catch {} }
      }
      items.sort((a, b) => (a.at < b.at ? 1 : -1));
      return json({ ok: true, count: items.length, reports: items }, 200, ch);
    }

    /* Decisive test: writes a tag DIRECTLY via OneSignal's server-to-server
       REST API, completely bypassing the browser SDK, IndexedDB, and every
       client-side code path. If this succeeds where the client always
       409s, the bug is in the client SDK call. If this ALSO 409s, the
       problem is on OneSignal's side for this app/subscription, not ours.
       GET /api/force-tag?id=<onesignal_id> */
    /* GET /api/poster/<name> — a notice poster, cached at the edge.

       Public, because a poster is public the moment it is announced, and the
       app has no credentials to present anyway. See uploadPoster for why this
       is not served straight off Supabase Storage. */
    if (url.pathname.startsWith("/api/poster/") && request.method === "GET") {
      const name = posterName(url.pathname);
      if (!name) return json({ error: "No such poster." }, 404, ch);
      if (!env.SUPABASE_URL) return json({ error: "Storage is not configured." }, 501, ch);

      const upstream = `${supaBaseUrl(env)}/storage/v1/object/public/notices/${name}`;
      let res;
      try {
        res = await fetch(upstream, { cf: { cacheEverything: true, cacheTtl: POSTER_CACHE_SECONDS } });
      } catch {
        return json({ error: "The poster could not be fetched." }, 502, ch);
      }
      if (!res.ok) return json({ error: "No such poster." }, res.status === 404 ? 404 : 502, ch);

      /* A poster never changes — the name carries a timestamp and a random
         tail, and a new one gets a new name — so a phone that has fetched it
         once never needs to again. */
      const headers = new Headers({
        "Content-Type": res.headers.get("Content-Type") || "image/jpeg",
        "Cache-Control": `public, max-age=31536000, immutable`,
        "Access-Control-Allow-Origin": "*",
      });
      const len = res.headers.get("Content-Length");
      if (len) headers.set("Content-Length", len);
      return new Response(res.body, { status: 200, headers });
    }

    /* GET /api/metals — today's gold and silver in pounds per gram.

       Public and unauthenticated: it is a published commodity price, the app
       needs it before anybody has signed in to anything, and the website's
       calculator wants the same figure. */
    if (url.pathname === "/api/metals" && request.method === "GET") {
      /* Also a whole congregation behind one address — and this one answers
         from a cache almost every time, so a high cap costs the providers
         nothing. A published commodity price is not worth rationing. */
      if (!limit(`metals:${ip}`, 20000, 60 * 60e3))
        return json({ error: "Too many price checks from this network." }, 429, ch);

      let cached = null;
      try { cached = await env.SENT_KV.get(METALS_KEY, "json"); } catch { /* no cache, no matter */ }
      const age = cached && cached.at ? Date.now() - cached.at : Infinity;
      if (cached && age < METALS_FRESH_MS)
        return json({ ...cached, stale: false, cached: true }, 200, ch);

      /* An honest user agent rather than a borrowed one. If a provider will
         not serve a masjid's app that says so, that is their answer and the
         next source gets its turn. */
      const head = {
        "User-Agent": "TaiyabahMasjid/2.0 (+https://taiyabahapp.ysbdesigns.uk/)",
        Accept: "application/json",
      };
      const get = async u => {
        try {
          const r = await fetch(u, { headers: head, cf: { cacheTtl: 300 } });
          return r.ok ? await r.json() : null;
        } catch { return null; }
      };

      const [gbp, xau, xag, fx] = await Promise.all([
        get("https://data-asg.goldprice.org/dbXRates/GBP"),
        get("https://api.gold-api.com/price/XAU"),
        get("https://api.gold-api.com/price/XAG"),
        get("https://api.frankfurter.app/latest?from=USD&to=GBP"),
      ]);

      const picked = gramPrices({
        gbp: gbp && gbp.items && gbp.items[0],
        goldOz: xau && Number(xau.price),
        silverOz: xag && Number(xag.price),
        rate: fx && fx.rates && Number(fx.rates.GBP),
      });

      if (picked) {
        const rec = { ...picked, at: Date.now() };
        /* Kept for a month, though anything over a week is refused below. The
           extra three weeks are only so a long outage is visible as a stale
           figure rather than as nothing at all. */
        try { await env.SENT_KV.put(METALS_KEY, JSON.stringify(rec), { expirationTtl: 30 * 86400 }); } catch {}
        return json({ ...rec, stale: false, cached: false }, 200, ch);
      }

      /* Yesterday's price is still a nisab. Nothing at all is not. */
      if (cached && age < METALS_MAX_AGE_MS)
        return json({ ...cached, stale: true, cached: true }, 200, ch);

      return json({ error: "No price source answered." }, 503, ch);
    }

    if (url.pathname === "/api/force-tag" && request.method === "GET") {
      const token = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
      if (!(await validToken(token, env.SESSION_SECRET))) return json({ error: "Not signed in" }, 401, ch);

      const id = url.searchParams.get("id");
      if (!id) return json({ error: "Pass ?id=<OneSignal ID>" }, 400, ch);

      const res = await fetch(`https://api.onesignal.com/apps/${env.ONESIGNAL_APP_ID}/users/by/onesignal_id/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Key ${env.ONESIGNAL_REST_API_KEY}`,
        },
        body: JSON.stringify({ properties: { tags: { server_test: "1" } } }),
      });
      const data = await res.json().catch(() => ({}));
      return json({ status: res.status, ok: res.ok, response: data }, 200, ch);
    }

    /* Ground-truth diagnostic: asks OneSignal's own server what tags it
       actually has stored for a subscription, bypassing the browser SDK,
       its local IndexedDB cache, and any client-side "success" reporting
       entirely. Accepts either the OneSignal ID or the Subscription ID
       shown on the dashboard — whichever was pasted, since telling the two
       apart isn't obvious and getting it wrong wastes time.
       GET /api/check-tags?id=<uuid> */
    if (url.pathname === "/api/check-tags" && request.method === "GET") {
      const token = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
      if (!(await validToken(token, env.SESSION_SECRET))) return json({ error: "Not signed in" }, 401, ch);

      const id = url.searchParams.get("id");
      if (!id) return json({ error: "Pass ?id=<the OneSignal ID or Subscription ID from the dashboard>" }, 400, ch);

      const authHeaders = { Authorization: `Key ${env.ONESIGNAL_REST_API_KEY}` };
      const base = `https://api.onesignal.com/apps/${env.ONESIGNAL_APP_ID}`;

      // try it directly as a OneSignal ID first
      let res = await fetch(`${base}/users/by/onesignal_id/${id}`, { headers: authHeaders });

      if (res.status === 404) {
        // fall back: resolve it as a Subscription ID instead
        const idRes = await fetch(`${base}/subscriptions/${id}/user/identity`, { headers: authHeaders });
        if (idRes.ok) {
          const idData = await idRes.json();
          const resolvedId = idData && idData.identity && idData.identity.onesignal_id;
          if (resolvedId) {
            res = await fetch(`${base}/users/by/onesignal_id/${resolvedId}`, { headers: authHeaders });
          }
        }
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return json({ error: `OneSignal returned ${res.status}`, detail: data }, 502, ch);
      }
      return json({
        ok: true,
        onesignal_id: data.identity && data.identity.onesignal_id,
        tags: (data.properties && data.properties.tags) || {},
        prefs: decodePrefs((((data.properties || {}).tags) || {})[PREF_TAG]),
        subscriptions: (data.subscriptions || []).map(s => ({
          id: s.id, type: s.type, enabled: s.enabled,
        })),
      }, 200, ch);
    }

    /* ------------------------------------------------------------------
       POST /api/notice  { topic, title, body, image?, event_at? }

       One call does three things, in an order chosen so a half-done notice is
       never a notice nobody can find: the poster is uploaded, the notice is
       written, and only then is the notification sent. If the send fails the
       notice still exists and can be pushed again; if the write fails nothing
       was announced and the poster is deleted again, which is the right way
       round.

       `image` is a data URL from the office's file picker. It goes to Supabase
       Storage on the service key — the app's publishable key can neither write
       there nor insert here, because it ships in plain sight.
    ------------------------------------------------------------------ */
    if (url.pathname === "/api/notice" && request.method === "POST") {
      const token = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
      if (!(await validToken(token, env.SESSION_SECRET))) return json({ error: "Not signed in" }, 401, ch);
      if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY)
        return json({ error: "Notices are not configured: the Worker has no Supabase service key." }, 501, ch);

      let body = {};
      try { body = await request.json(); } catch {}

      const topic = TOPICS[body.topic] ? body.topic : "announcements";
      const title = typeof body.title === "string" ? body.title.trim() : "";
      const text  = typeof body.body  === "string" ? body.body.trim()  : "";
      if (!title || title.length > 70)   return json({ error: "Title must be 1–70 characters" }, 400, ch);
      if (!text  || text.length  > 2000) return json({ error: "Message must be 1–2000 characters" }, 400, ch);

      /* A push shows about two lines. The notice keeps the whole thing; the
         notification gets a readable opening rather than a wall cut mid-word. */
      const push = text.length > 180 ? text.slice(0, 177).replace(/\s+\S*$/, "") + "…" : text;

      /* Optional: a live-stream (or any) link the tap should open instead of
         the app. Empty means no link — the normal in-app landing. A non-empty
         value that is not a full https address is a mistake worth catching
         before it goes to every phone, not a silent no-op. */
      const link = safeLink(body.link);
      if (body.link && !link)
        return json({ error: "That link must be a full https:// web address." }, 400, ch);

      let imageUrl = null, dims = {};
      if (typeof body.image === "string" && body.image.startsWith("data:")) {
        const up = await uploadPoster(env, body.image, url.origin);
        if (up.error) return json({ error: up.error }, 400, ch);
        imageUrl = up.url;
        dims = { image_w: body.image_w || null, image_h: body.image_h || null };
      }

      const eventAt = body.event_at ? new Date(body.event_at) : null;
      if (eventAt && isNaN(eventAt)) return json({ error: "That event date could not be read" }, 400, ch);
      /* An event stops being news the day after it happens. A notice with no
         date is the masjid's to retire by hand. */
      const expires = eventAt ? new Date(eventAt.getTime() + 36 * 3600e3) : null;

      const row = await supaRpc(env, "publish_notice", {
        payload: {
          /* NAMED, not left to the database to work out. publish_notice reads
             payload.masjid when it is there and only falls back to "whichever
             masjid is the only one" when it is not — and that fallback raises
             the day a second masjid exists. One word here is the difference
             between the office being able to publish a notice and not. */
          masjid: "taiyabah",
          topic, title, body: text, image_url: imageUrl, ...dims,
          event_at: eventAt ? eventAt.toISOString() : null,
          expires_at: expires ? expires.toISOString() : null,
        },
      });
      if (row.error) {
        await deletePoster(env, imageUrl);
        return json({ error: "Could not save the notice: " + row.error }, 502, ch);
      }

      const sent = await sendNotice(env, {
        topic, title, body: push, imageUrl, link,
        id: row.data && row.data.id,
      });
      return json({ ok: true, notice: row.data, sent }, 200, ch);
    }

    /* How many phones actually got the last send.
     *
     *   GET /api/reach?id=<onesignal notification id>  ->  { successful, ... }
     *
     * A category send does not report its audience in the create response, so
     * the admin cannot know from the send alone whether it reached anyone. This
     * asks OneSignal, server to server (the REST key never leaves here), for the
     * notification's own delivery figure a few seconds later. `successful` is
     * the number of devices that received it — the honest count the admin shows
     * instead of the create response's missing one. */
    if (url.pathname === "/api/reach" && request.method === "GET") {
      const token = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
      if (!(await validToken(token, env.SESSION_SECRET))) return json({ error: "Not signed in" }, 401, ch);
      const osid = url.searchParams.get("id");
      if (!osid) return json({ error: "no id" }, 400, ch);
      const r = await fetch(
        `https://api.onesignal.com/notifications/${encodeURIComponent(osid)}?app_id=${env.ONESIGNAL_APP_ID}`,
        { headers: { Authorization: `Key ${env.ONESIGNAL_REST_API_KEY}` } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return json({ error: `OneSignal ${r.status}` }, 502, ch);
      const remaining = Number(d.remaining || 0);
      return json({
        successful: Number(d.successful || 0),
        failed: Number(d.failed || 0),
        remaining,
        completed: remaining === 0,
      }, 200, ch);
    }

    if (url.pathname === "/api/test-reminders" && request.method === "POST") {
      const token = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
      if (!(await validToken(token, env.SESSION_SECRET))) return json({ error: "Not signed in" }, 401, ch);
      const result = await runJamaahReminders(env);
      return json(result, 200, ch);
    }

    /* A JUMUʿAH DONATION THAT ACTUALLY FALLS ON A FRIDAY.
     *
     *   POST /api/donate/friday  { amount, fund }  ->  { url, firstCharge }
     *
     * The app and the website used to open a static Stripe Payment Link for
     * this. A Payment Link charges at checkout and then every seven days from
     * that moment, so a donor who set one up on Sunday 8 November 2026 was
     * charged that Sunday and would have been charged every Sunday after —
     * under a button that read "Donate £10 every Friday".
     *
     * No link can fix that: the wait to Friday is one day on a Thursday and
     * seven on a Saturday, and a Payment Link's trial_period_days is a fixed
     * integer. A Checkout Session can, because it takes billing_cycle_anchor,
     * which Stripe documents as setting "the day of week for week intervals".
     *
     * proration_behavior MUST be "none". Stripe's default with a future anchor
     * is to charge a part amount for the days in between — which is the very
     * complaint this route exists to answer, only smaller and harder to
     * explain. See test/friday.test.mjs.
     *
     * The amount is not taken on trust. A caller who posts their own number
     * would set the masjid's donation amount from the client, so it has to be
     * one of the amounts the screens actually offer. */
    if (url.pathname === "/api/donate/friday" && request.method === "POST") {
      if (!env.STRIPE_SECRET_KEY)
        return json({ error: "Friday giving is not set up on this server yet." }, 503, ch);
      if (!limit(`fri:${ip}`, 12, 10 * 60e3))
        return json({ error: "Too many attempts. Try again in a few minutes." }, 429, ch);

      let body = {};
      try { body = await request.json(); } catch {}

      const anchor = nextFridayAnchor(new Date());
      const built = fridayCheckoutForm({
        amount: body.amount,
        fund: body.fund,
        anchor,
        product: env.STRIPE_DONATION_PRODUCT || null,
        /* The app sends where to come back to so it can regain control and show
           a native confirmation; the builder validates it against the allow-
           list, so an unknown value falls back to the PWA rather than obeying. */
        returnUrl: body.returnTo || env.DONATE_RETURN_URL || null,
      });
      if (built.error) return json({ error: built.error }, built.status, ch);
      const when = describeAnchor(anchor, new Date());
      const form = new URLSearchParams(built.form);

      const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form,
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.url) {
        /* Stripe says why in plain words; pass that on rather than a status
           code, because the person reading it is the one who set the key up. */
        const why = out?.error?.message || `Stripe answered ${res.status}`;
        return json({ error: "Stripe could not start this donation.", detail: why }, 502, ch);
      }

      return json({ url: out.url, firstCharge: { at: anchor, days: when.days, date: when.date } }, 200, ch);
    }

    /* MEMBERSHIP — pay this year's fee by card, from inside the app.
     *
     *   POST /api/membership_checkout  { token, member, scope }  ->  { url }
     *
     * The same rule as the donation routes, and it matters more here: the amount
     * is NEVER taken from the caller. A client that could name its own figure
     * would settle a £100 membership for a penny. So the app sends only the
     * member's session token and which member it is paying for; the Worker hashes
     * the token the way the membership edge function stored it, and asks Supabase
     * (membership_quote) what that member actually owes. The figure comes back
     * from the register, is put into the Checkout Session here, and the member
     * never sees — and cannot change — a number.
     *
     * metadata carries kind=membership, the member id and the year, so the Stripe
     * webhook records the payment against the right member (membership_record_online,
     * idempotent on the session). One-off (mode=payment), not a subscription —
     * membership is paid once a year, raised by the office, not a standing charge. */
    if (url.pathname === "/api/membership_checkout" && request.method === "POST") {
      if (!env.STRIPE_SECRET_KEY)
        return json({ error: "Card payment is not set up on this server yet." }, 503, ch);
      if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY)
        return json({ error: "Membership payment is not configured on this server." }, 503, ch);
      if (!limit(`mem:${ip}`, 12, 10 * 60e3))
        return json({ error: "Too many attempts. Try again in a few minutes." }, 429, ch);

      let body = {};
      try { body = await request.json(); } catch {}
      const token  = typeof body.token  === "string" ? body.token  : "";
      const member = typeof body.member === "string" ? body.member : "";
      const scope  = body.scope === "all" ? "all" : "current";
      if (token.length < 20 || !/^[0-9a-f-]{20,40}$/i.test(member))
        return json({ error: "Please sign in again." }, 400, ch);

      // Ask the register what is owed — the amount is built server-side.
      const tokenHash = await sha256hex(token);
      const { data: q, error: qErr } = await supaRpc(env, "membership_quote",
        { p_token_hash: tokenHash, p_member: member, p_scope: scope });
      if (qErr) return json({ error: "Could not work out what is owed." }, 502, ch);
      if (!q || !q.ok) return json({ error: "Please sign in again." }, 401, ch);
      if (q.nothing_due || !q.amount_p)
        return json({ error: "Your membership is already paid for this year — there is nothing to pay." }, 400, ch);

      if (!q.reference) return json({ error: "Could not identify your record. Please sign in again." }, 502, ch);

      // Stripe requires an https success/cancel URL (a custom scheme is refused),
      // so this is a web page like the donation routes, not a deep link. The app
      // opened Checkout in an in-app browser and refreshes the record when the
      // member closes it, so where the page lands matters less than that it loads.
      const ret = env.MEMBER_RETURN_URL || "https://taiyabahapp.ysbdesigns.uk/";
      /* The membership money is recorded by the EXISTING stripe-webhook path: an
         MF-YY-NNNN client_reference_id names the member (by ref number), and the
         years list in metadata says what the amount is allocated across. Nothing
         new is needed on the webhook; this is the convention it already parses. */
      const form = new URLSearchParams({
        mode: "payment",
        client_reference_id: q.reference,
        "line_items[0][price_data][currency]": "gbp",
        "line_items[0][price_data][unit_amount]": String(q.amount_p),
        "line_items[0][price_data][product_data][name]": `Taiyabah Masjid membership ${q.year}`,
        "line_items[0][quantity]": "1",
        "metadata[years]": q.years || String(q.year),
        success_url: `${ret}?paid=1`,
        cancel_url: `${ret}?paid=0`,
      });

      const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form,
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.url) {
        const why = out?.error?.message || `Stripe answered ${res.status}`;
        return json({ error: "Stripe could not start this payment.", detail: why }, 502, ch);
      }
      return json({ url: out.url, amount_p: q.amount_p, year: q.year }, 200, ch);
    }

    /* Daily giving — asked for as "£1 a day", taken as one charge a month.
     *
     * The gap between those two is deliberate and src/daily.js explains it at
     * length: billing a pound a day daily would hand Stripe about £78 a year
     * per donor in the 20p transaction fee, against about £8 billed monthly.
     * The donor is told both figures before they commit.
     *
     * Everything else follows the Friday route above, including the two rules
     * that matter: the key has to exist, and the amount is never taken from
     * the caller. See test/daily.test.mjs. */
    if (url.pathname === "/api/donate/daily" && request.method === "POST") {
      if (!env.STRIPE_SECRET_KEY)
        return json({ error: "Daily giving is not set up on this server yet." }, 503, ch);
      if (!limit(`day:${ip}`, 12, 10 * 60e3))
        return json({ error: "Too many attempts. Try again in a few minutes." }, 429, ch);

      let body = {};
      try { body = await request.json(); } catch {}

      const built = dailyCheckoutForm({
        perDay: body.perDay,
        fund: body.fund,
        product: env.STRIPE_DONATION_PRODUCT || null,
        returnUrl: body.returnTo || env.DONATE_RETURN_URL || null,
      });
      if (built.error) return json({ error: built.error }, built.status, ch);

      const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams(built.form),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.url) {
        const why = out?.error?.message || `Stripe answered ${res.status}`;
        return json({ error: "Stripe could not start this donation.", detail: why }, 502, ch);
      }

      /* monthly is sent back so the screen can state what will be charged
         without working the multiplication out a second time and risking a
         different answer from the one the donor is about to be billed. */
      return json({ url: out.url, monthly: monthlyPence(String(body.perDay).trim()) }, 200, ch);
    }

    /* ONE-OFF AND MONTHLY GIVING — minted here, not static Payment Links.
     *
     *   POST /api/donate/once     { amount, fund, returnTo }  -> { url }
     *   POST /api/donate/monthly  { amount, fund, returnTo }  -> { url }
     *
     * These used to be Payment Links opened in the browser, which could neither
     * carry the donor back into the app nor acknowledge the gift. A Checkout
     * Session can, and — see src/donate.js — it also carries the Gift Aid
     * question with a key and values the webhook reads without guessing, which
     * a dashboard Payment Link cannot be trusted to do. `amount` is one of the
     * offered tiers (once also takes "other", donor sets the amount); `fund` is
     * the designation; `returnTo` is validated against the allow-list. */
    for (const kind of ["once", "monthly"]) {
      if (url.pathname === `/api/donate/${kind}` && request.method === "POST") {
        if (!env.STRIPE_SECRET_KEY)
          return json({ error: "Giving is not set up on this server yet." }, 503, ch);
        if (!limit(`${kind}:${ip}`, 12, 10 * 60e3))
          return json({ error: "Too many attempts. Try again in a few minutes." }, 429, ch);

        let body = {};
        try { body = await request.json(); } catch {}

        const make = kind === "once" ? onceCheckoutForm : monthlyCheckoutForm;
        const built = make({
          amount: body.amount,
          fund: body.fund,
          product: env.STRIPE_DONATION_PRODUCT || null,
          returnUrl: body.returnTo || env.DONATE_RETURN_URL || null,
        });
        if (built.error) return json({ error: built.error }, built.status, ch);

        const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams(built.form),
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok || !out.url) {
          const why = out?.error?.message || `Stripe answered ${res.status}`;
          return json({ error: "Stripe could not start this donation.", detail: why }, 502, ch);
        }
        return json({ url: out.url }, 200, ch);
      }
    }

    /* THE MASJID'S OWN RECORDINGS, read off eMasjid Live.
     *
     *   GET /api/recordings            -> { categories: [{ name, path }] }
     *   GET /api/recordings?c=<path>   -> { category, path, items: [...] }
     *
     * src/recordings.js carries the whole of why this exists: the website is a
     * different origin and cannot fetch eMasjid itself (CORS), and keeping the
     * HTML parsing in one server-side place means a change to eMasjid's markup
     * is a one-file fix here, not a re-release of two apps already on phones.
     *
     * Read-only, public, cached at the edge for half an hour. Recordings go up
     * about weekly, so the cache spares eMasjid a fetch for every listener
     * without ever holding a new dars back by more than thirty minutes.
     *
     * It NEVER fails the screen. The live stream is untouched by any of this —
     * it stays on the masjid's RadioCast feed — and if eMasjid is unreachable
     * or its markup has moved, the index falls back to the categories that have
     * carried the archive for years and a category falls back to an empty list,
     * so the app says "nothing right now" rather than showing a broken page. */
    if (url.pathname === "/api/recordings" && request.method === "GET") {
      const headers = { ...ch, "Cache-Control": "public, max-age=1800" };
      const c = url.searchParams.get("c");
      /* The host and path are fixed; only a real category SEGMENT is ever
         appended, so this cannot be turned into a fetch of another host. */
      if (c && !isCategoryPath(c)) return json({ error: "Unknown recordings category." }, 400, ch);
      const ua = { "User-Agent": "TaiyabahMasjidApp" };
      try {
        if (c) {
          const res = await fetch(`${RECORDINGS_BASE}/${c}`,
            { headers: ua, cf: { cacheTtl: 1800, cacheEverything: true } });
          const items = res.ok ? parseRecordings(await res.text(), categoryName(c)) : [];
          return json({ category: categoryName(c), path: c, items }, 200, headers);
        }
        const res = await fetch(RECORDINGS_BASE,
          { headers: ua, cf: { cacheTtl: 1800, cacheEverything: true } });
        const cats = res.ok ? parseCategories(await res.text()) : [];
        return json({ categories: cats.length ? cats : DEFAULT_CATEGORIES }, 200, headers);
      } catch {
        return c ? json({ category: categoryName(c), path: c, items: [] }, 200, ch)
                 : json({ categories: DEFAULT_CATEGORIES }, 200, ch);
      }
    }

    return json({ error: "Not found", receivedPath: url.pathname, receivedMethod: request.method }, 404, ch);
  }
}
