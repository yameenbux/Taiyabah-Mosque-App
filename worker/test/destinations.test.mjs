/**
 * Taiyabah Masjid — a notification takes you into the app, not out of it.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * Every send used to carry one `url`, the website's. In a browser that is
 * right: the page is the app. On a phone it is wrong twice over — it throws
 * somebody out of the app they just installed and into a web page, and once
 * the website is retired it opens a dead address. Every janāzah alert, every
 * announcement, for everybody who installed from the App Store.
 *
 * So each send now carries web_url for browser subscribers and app_url for
 * the app. Neither may be confused for the other: an app_url pointing at a
 * website is the original fault wearing a different name.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { reminderPayload, safeLink } from "../worker.js";

const src = fs.readFileSync(path.resolve(import.meta.dirname, "../worker.js"), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, " ")
  .replace(/^\s*\/\/.*$/gm, " ");

test("a reminder names both destinations and neither is the other's", () => {
  const p = reminderPayload("app", { title: "t", body: "b", tagMins: 10, webOnly: true });
  assert.match(p.web_url, /^https:\/\//, "browser subscribers need a web address");
  assert.match(p.app_url, /^taiyabah:\/\//, "the app needs a deep link, not a web address");
  assert.equal("url" in p, false,
    "a bare `url` goes to every platform, which is the fault this replaced");
});

test("no send still addresses the app with the website", () => {
  /* Both spellings. The first version of this test only looked for the literal
     address and sailed straight past `url: `${SITE}/#notices``, which is the
     form the code actually uses — a guard that agrees with the bug. */
  assert.doesNotMatch(src, /\burl:\s*[`"'][^`"'\n]*(taiyabahapp|\$\{SITE\})/,
    "a notification still carries a plain `url` pointing at the website — on a " +
    "phone that opens a browser, and a dead page once the site is retired");
});

test("every notification payload names an app destination", () => {
  /* The count that cannot be fooled by swapping one field for another: every
     payload sent to OneSignal declares app_id, and every one of them must
     also say where the app should go. */
  const payloads = (src.match(/\bapp_id:/g) || []).length;
  const appUrls  = (src.match(/\bapp_url:/g) || []).length;
  assert.ok(payloads > 0, "no OneSignal payloads found — has this file moved?");
  assert.equal(appUrls, payloads,
    `${payloads} notification payloads but ${appUrls} app destinations — one of ` +
    "them sends app users nowhere, or to a web page");
});

test("every send that names one destination names the other", () => {
  const web = (src.match(/\bweb_url:/g) || []).length;
  const app = (src.match(/\bapp_url:/g) || []).length;
  assert.ok(web > 0, "no send has a web destination at all");
  assert.equal(web, app,
    `${web} sends name a web destination and ${app} name an app one — a send ` +
    "with only one of the two silently drops a whole platform");
});

test("an app destination is always the app's own scheme", () => {
  /* The value is read to the end of the line, not as a single token, because
     an app_url is allowed to CHOOSE between deep links and most of them do:
     `app_url: topic === "events" ? APP_EVENTS : APP_NOTICES`. Matching one
     identifier captured `topic` out of the middle of that ternary and failed
     on it, which is a test failing on correct code — the worst kind, because
     the obvious way to make it pass is to change the code.
     
     What is checked is each BRANCH the expression can evaluate to, with the
     condition dropped: "events" in the test above is something compared, not
     somewhere the app is sent. A web address in either branch is still
     caught, which is the whole point of the rule. */
  for (const m of src.matchAll(/\bapp_url:\s*([^\n,}]+)/g)) {
    let expr = m[1].trim();
    /* A send MAY put an explicit office link first: `link || <deeplink>`.
       That link is the one sanctioned way a push sends someone out of the app
       — admin-only, and https-validated by safeLink() before it is ever sent.
       Only the identifier `link` may precede the deep link here; a hardcoded
       address in its place would be an unvetted destination, the original
       fault wearing yet another name. The deep-link branch is still checked in
       full below, so a link that is dropped leaves the app pointed home. */
    const alt = /^([A-Za-z_$][\w$]*)\s*\|\|\s*([\s\S]+)$/.exec(expr);
    if (alt) {
      assert.equal(alt[1], "link",
        `app_url falls back through "${alt[1]}" — only the validated office link (link) may precede the deep link`);
      expr = alt[2].trim();
    }
    /* Split the ternary on ":" — but a deep link CONTAINS one, so the string
       literals are set aside first and put back after. Splitting the raw text
       tore `"taiyabah://notices"` into `"taiyabah` and `//notices"` and then
       failed it for not starting with the scheme: a false positive again,
       one layer further down. */
    const lits = [];
    const masked = expr.replace(/[`"'][^`"'\n]*[`"']/g, l => `\u0000${lits.push(l) - 1}\u0000`);
    const back = b => b.replace(/\u0000(\d+)\u0000/g, (_, i) => lits[Number(i)]);
    const q = masked.indexOf("?");
    const branches = (q === -1 ? [masked] : masked.slice(q + 1).split(":"))
      .map(b => back(b.trim()).trim());
    for (const b of branches) {
      if (/^[`"']/.test(b)) {
        assert.match(b.slice(1, -1), /^taiyabah:\/\//,
          `app_url can be ${b} — a web address here opens a browser from inside the app`);
      } else {
        /* A constant: it must be one of the APP_ ones, asserted below. */
        assert.match(b, /^APP_/, `app_url can be ${b}, which is not an APP_ deep-link constant`);
      }
    }
  }
});

test("the deep-link constants are deep links", () => {
  for (const m of src.matchAll(/const (APP_[A-Z_]+)\s*=\s*["'`]([^"'`]+)["'`]/g))
    assert.match(m[2], /^taiyabah:\/\/[a-z]+$/, `${m[1]} is not a deep link`);
});

/* The office link is the deliberate exception: a send can carry a live-stream
   URL and the tap opens it, on every platform. The exception is only as safe
   as what safeLink() lets through — so it lets through a full https address
   and nothing else. */
test("safeLink accepts a full https address and refuses everything else", () => {
  assert.equal(safeLink("https://youtube.com/live/abc"), "https://youtube.com/live/abc");
  assert.equal(safeLink("  https://m.youtube.com/watch?v=xYz  "),
    "https://m.youtube.com/watch?v=xYz", "it trims surrounding space");
  assert.equal(safeLink("http://youtube.com/live"), null, "plain http is refused — it is not secure");
  assert.equal(safeLink("taiyabah://notices"), null, "a custom app scheme is not a web link");
  assert.equal(safeLink("javascript:alert(1)"), null, "a script URL is refused");
  assert.equal(safeLink("data:text/html,x"), null, "a data URL is refused");
  assert.equal(safeLink("youtube.com/live"), null, "a bare host with no scheme does not parse");
  assert.equal(safeLink("not a link"), null);
  assert.equal(safeLink(""), null);
  assert.equal(safeLink("   "), null);
  assert.equal(safeLink(undefined), null);
  assert.equal(safeLink("https://x.test/" + "a".repeat(500)), null, "an absurd length is refused");
});

test("an office link overrides BOTH destinations, never just one", () => {
  /* A live-stream push that opened the stream in the browser but dropped the
     app audience in the Notices tab would be the worst of both. In sendNotice
     the link must take precedence on web_url AND app_url. */
  const i = src.indexOf("async function sendNotice");
  assert.ok(i >= 0, "sendNotice has moved — update this test");
  const body = src.slice(i, src.indexOf("if (imageUrl)", i));
  assert.match(body, /web_url:\s*link\s*\|\|/, "the office link must override web_url");
  assert.match(body, /app_url:\s*link\s*\|\|/, "the office link must override app_url");
});
