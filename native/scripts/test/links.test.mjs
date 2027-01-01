/**
 * Taiyabah Masjid — every link in the app goes where the website's goes.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The home screen's "Join WhatsApp" tile pointed at https://chat.whatsapp.com/
 * — the bare host, no invite code. It opened WhatsApp and joined nothing, and
 * on a phone it looked exactly like a tile that worked. The website has the
 * whole link. check-links.mjs compares the two sides but matched on the Stripe
 * links, the phone numbers and the addresses; a link that was merely TRUNCATED
 * went through it.
 *
 * So: every http(s) link the app holds has to appear verbatim in the website,
 * unless it is one of the few that cannot.
 *
 * THE WEBSITE IS NOT ONLY index.html. The Hajj section's guidance lives in
 * hajj/content.public.js, which index.html FETCHES at runtime rather than
 * inlining — so the moment a Hajj entry started carrying a link, this test
 * began reporting links that are on the website as missing from it. It read
 * one of the website's two files and concluded the other one did not exist.
 *
 * That is a false alarm, and an expensive one: this test gates the smoke run,
 * and the smoke run gates the Play bundle, so the Android release was blocked
 * on the visa and Nusuk links being present and correct. Reading both files
 * keeps the check exactly as strict — a link the app holds and the website
 * does not still fails — while letting it see the whole website.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const NATIVE = path.resolve(import.meta.dirname, "../..");
/* Both halves of what the website publishes: the page, and the Hajj content
   it loads into that page. Concatenated because every use below is a
   substring test — which file a link is in has never been the question. */
const WEB = [
  path.join(NATIVE, "..", "index.html"),
  path.join(NATIVE, "..", "hajj", "content.public.js"),
].map(f => fs.readFileSync(f, "utf8")).join("\n");

const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
  const f = path.join(d, e.name);
  return e.isDirectory() ? walk(f) : /\.(js|jsx|json)$/.test(e.name) ? [f] : [];
});
const RE = /https?:\/\/[^\s"'<>)\\`]+/g;

/* Links the app has and the website does not, each for a reason:
 *   · the app's own pages on the Pages site (privacy, delete-data) — the
 *     website IS that site and links to them relatively;
 *   · one Stripe link the app reaches with its own client_reference_id;
 *   · the two feeds Zakat reads for metal prices, which the website asks its
 *     own worker for. */
const ALLOWED = [
  "https://taiyabahapp.ysbdesigns.uk",
  "https://donate.stripe.com/aFaeVd37egCs2x8eZEf3a0b?client_reference_id=general",
  "https://www.bullionbypost.co.uk/gold-price/gold-price-per-gram/",
];

const links = new Map();
for (const f of walk(path.join(NATIVE, "src")))
  for (const u of fs.readFileSync(f, "utf8").match(RE) || []) {
    const url = u.replace(/[.,;]+$/, "");
    if (/\$\{/.test(url)) continue;                       // a template, not a link
    if (!links.has(url)) links.set(url, path.relative(NATIVE, f));
  }

test("the app holds the links the website holds", () => {
  const strays = [...links].filter(([u]) =>
    !WEB.includes(u) && !ALLOWED.some(a => u.startsWith(a)));
  assert.deepEqual(strays.map(([u, f]) => `${u}  (${f})`), []);
});

test("every link the app opens is https", () => {
  const plain = [...links].filter(([u]) => u.startsWith("http://"));
  assert.deepEqual(plain.map(([u, f]) => `${u}  (${f})`), []);
});

test("the WhatsApp tile carries an invite code, not just the host", () => {
  const wa = [...links.keys()].filter(u => u.includes("chat.whatsapp.com"));
  assert.equal(wa.length, 1, "exactly one WhatsApp group link");
  assert.match(wa[0], /chat\.whatsapp\.com\/[A-Za-z0-9]{10,}/);
  assert.ok(WEB.includes(wa[0]), "and it is the group the website invites people to");
});

/* ------------------------------------------------------------------
 * The deep links the MASJID'S SERVER sends must be ones this app can route.
 *
 * The Worker sets app_url on every notification so that tapping one opens the
 * app rather than a web page. That is two files in two directories agreeing
 * with each other by nothing but habit: rename a route here, or change a
 * constant there, and the notification still arrives, still looks right, and
 * opens nothing at all. Nobody finds out until somebody taps a janāzah alert.
 * ------------------------------------------------------------------ */
test("every deep link the Worker sends resolves to a screen in this app", () => {
  const worker = fs.readFileSync(
    path.resolve(import.meta.dirname, "../../../worker/worker.js"), "utf8");

  const sent = [...worker.matchAll(/const APP_[A-Z_]+\s*=\s*["'`](taiyabah:\/\/[^"'`]+)["'`]/g)]
    .map(m => m[1]);
  assert.ok(sent.length > 0, "the Worker sends no app deep links at all — see worker.js");

  const app = fs.readFileSync(path.resolve(import.meta.dirname, "../../src/App.jsx"), "utf8");
  const linking = app.slice(app.indexOf("const linking = {"));
  const config = linking.slice(0, linking.indexOf("\n};"));

  for (const link of sent) {
    const route = link.replace("taiyabah://", "").split(/[/?#]/)[0];
    assert.match(config, new RegExp(`["']${route}["']`),
      `the Worker sends ${link}, and "${route}" is not in this app's linking ` +
      "config — tapping that notification would open nothing");
  }
});

/* The £1/day giving push depends on two files agreeing the same way: the
 * deep-link path carries a frequency, and the Giving screen reads it. If a
 * rename drifts them apart, taiyabah://give/daily still opens the screen — on
 * the wrong tab (the silent "once" fallback), which is exactly the failure a
 * donation push cannot afford. */
test("the give/:freq deep link lands on the frequency tab the Giving screen reads", () => {
  const app = fs.readFileSync(path.join(NATIVE, "src/App.jsx"), "utf8");
  const config = app.slice(app.indexOf("const linking = {"));
  assert.match(config, /Giving:\s*["']give\/:freq["']/,
    "Giving must be reachable at give/:freq so taiyabah://give/daily opens it");

  const donate = fs.readFileSync(path.join(NATIVE, "src/screens/Donate.jsx"), "utf8");
  for (const freq of ["daily", "friday", "monthly"])
    assert.ok(donate.includes(`"${freq}"`),
      `the Giving screen no longer recognises "${freq}", so taiyabah://give/${freq} ` +
      "would fall back to the Once tab");
});
