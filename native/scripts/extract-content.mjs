/**
 * Taiyabah Masjid — content extractor
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * Reads the web app's index.html in a real browser and turns each of its
 * sheets into a block tree the native app renders. Doing it through the DOM
 * rather than with regexes is the only way this stays honest: the prose, the
 * nesting and — critically — every data-i18n key come across exactly as the
 * web app has them, so the Urdu, Gujarati and Arabic packs keep working
 * without a single string being retyped.
 *
 *   node scripts/extract-content.mjs
 */
import { requirePlaywright } from "./lib/playwright.mjs";
const pw = await requirePlaywright("extract-content.mjs");
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const OUT  = path.resolve(import.meta.dirname, "../src/data");

/* The sheets worth lifting wholesale. Anything with real logic — the zakat
 * calculator, the mushaf, the forms, the compass — is hand-written native and
 * deliberately absent from this list. */
const SHEETS = [
  "about", "membership", "contact", "marriagedeath", "funeral", "will", "birth",
  "education", "eduarabic", "edughusl", "curriculum", "advice",
  "madrasah", "madmissions", "holidays", "giving", "collect", "hallhire",
  /* The nikāḥ and hall-hire screens are hand-written native forms, so only the
   * prose above the form comes across — stop at the heading where it starts. */
  { id: "marriage", stopKey: "nikah.request_a_date" },
  /* System Preferences is a hand-written screen — the settings are the app's
     own, not the website's prose — but its hero carries the globe medallion,
     and the only honest place to get that drawing is the website itself. */
  { id: "sysprefs", stopKey: "sysprefs.language" },
  /* The Qurʾān and the adhkār are four views in one sheet — a mode picker, a
     list, a reader, the muṣḥaf — and only the first is markup worth lifting;
     the rest is built by script and is a native screen here. `only` takes the
     hero plus that one subtree, so the mode rows come across with the
     website's own drawings instead of being retyped with the nearest glyph in
     an icon font. */
  { id: "quran",  only: "#qd-mode-view" },
  { id: "athkar", only: "#ak-mode-view" },
];

const browser = await pw.chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
const page = await browser.newPage();
/* Stop the app's own boot code from running — we only want the markup. */
await page.route("**/*", r => (r.request().resourceType() === "script" ? r.abort() : r.continue()));
await page.goto("file://" + path.join(ROOT, "index.html"), { waitUntil: "domcontentloaded" });

const out = await page.evaluate(ids => {
  let STOP = null;
  const KEY = el => el.getAttribute("data-i18n") || el.getAttribute("data-i18n-html") || null;
  const clean = s => (s || "").replace(/\s+/g, " ").trim();

  /* Inline markup survives as *bold* / _italic_ — enough for the three or four
   * places the copy leans on emphasis, and trivially renderable natively. */
  const inline = el => {
    let s = "";
    for (const n of el.childNodes) {
      /* HTML wraps its source lines for readability; those newlines are not
       * the author's. Only a <br> is, and it travels as a sentinel so the
       * collapse below cannot eat it. */
      if (n.nodeType === 3) { s += n.nodeValue.replace(/\s+/g, " "); continue; }
      if (n.nodeType !== 1) continue;
      const t = n.tagName.toLowerCase();
      if (t === "br") { s += "\u0001"; continue; }
      if (t === "svg") continue;
      const inner = inline(n);
      if (t === "b" || t === "strong") s += "*" + inner.trim() + "*";
      else if (t === "i" || t === "em") s += "_" + inner.trim() + "_";
      else s += inner;
    }
    return s;
  };
  const txt = el => clean(inline(el)).replace(/ ?\u0001 ?/g, "\n");
  const node = (type, o) => ({ type, ...o });
  const has = (el, c) => el.classList.contains(c);

  /* A text-bearing leaf: keep the key beside the English so a language pack
   * can replace it, and keep the English so a missing key still reads. */
  const isForm = el => {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName.toLowerCase();
    if (/^(input|textarea|select|form|label|option)$/.test(tag)) return true;
    /* A panel that holds a form control IS the form — drop it whole. A plain
     * wrapper that happens to contain one further down is not, or every sheet
     * with a form anywhere in it would come back empty. */
    const names = (el.className || "") + " " + (el.id || "");
    return !!el.querySelector("input,textarea,select") &&
           (/(^|\s)card(\s|$)/.test(el.className || "") ||
            /form|panel|-pay|-field|-btns|-agree|-upload/.test(names));
  };
  const str = el => { const k = KEY(el); const t = txt(el); return k ? { k, t } : { t }; };

  function walk(el, blocks, onlyChild) {
    for (const c of el.children) {
      if (onlyChild && c !== onlyChild) continue;
      const tag = c.tagName.toLowerCase();

      if (tag === "svg" || tag === "script" || tag === "style") continue;
      /* Every form in this app is hand-written native, so the markup for one is
       * not content. (The `hidden` attribute is no help: these panels are
       * revealed by script, and the DOM we read has already lost it.) */
      if (isForm(c)) continue;

      /* heroes ------------------------------------------------------------ */
      if (tag === "section" && /-hero$/.test(c.className.split(" ").find(x => /-hero$/.test(x)) || "")) {
        const hero = { type: "hero", lines: [] };
        for (const k of c.querySelectorAll("div,p,span")) {
          if (k.closest("svg")) continue;
          if (k.children.length && !KEY(k)) continue;
          const t = txt(k); if (!t) continue;
          /* CLASSIFY A HERO LINE BY WHAT THE BROWSER COMPUTES, not by its
             class name. The old rules keyed off suffixes — -en and -lead for
             a title, -eyebrow, -est and -lab for an eyebrow — and the site
             does not follow that pattern: contact's hero is .ct-name over
             .ct-org, so BOTH came through as ordinary sub-lines and the
             masjid's own name rendered at 13.5px in the muted grey.

             A line set in Fraunces is a title. A small uppercase tracked line
             is an eyebrow. Scripture is the Arabic face or a *-ar class.
             Everything else is a sub. And each line carries its own size,
             because the site sets them per hero: .ct-name is 24px, .hh-en 22,
             .mg-en 19, .wl-en and .bt-en 18. */
          const cs = getComputedStyle(k);
          const ts = parseFloat(getComputedStyle(document.documentElement)
            .getPropertyValue("--ts")) || 1;
          const px = Math.round((parseFloat(cs.fontSize) || 0) / ts) || null;
          const weight =
            has(k, "arabic") || /(^|\s)[a-z]{2}-ar$/.test(k.className) ? "arabic" :
            /Fraunces/i.test(cs.fontFamily) ? "title" :
            cs.textTransform === "uppercase" ? "eyebrow" : "sub";
          /* The colour too: .gv-eyebrow is gold and .ct-org is #BBA9B4, so
             one rule for "the small line above the title" would have been
             wrong on one of them whichever colour it picked. */
          const col = (cs.color || "").replace(/\s/g, "");
          hero.lines.push({ ...str(k), w: weight, ...(px ? { px } : {}),
                            ...(col ? { col } : {}) });
        }
        /* Nine of the eleven sheet heroes are centred and .ab-hero is not —
           it has no text-align at all, so About reads left like the page of
           history it is. Centring every hero made that one page look like a
           poster. The alignment travels with the hero rather than being
           assumed. */
        hero.align = getComputedStyle(c).textAlign === "center" ? "center" : "left";
        blocks.push(hero);
        continue;
      }

      /* section heading --------------------------------------------------- */
      if (has(c, "sec-h")) {
        const h = c.querySelector("h2,h3");
        /* Where a hand-written form takes over, the prose ends here. */
        if (STOP && h && KEY(h) === STOP) return "stop";
        const tagEl = c.querySelector(".tag");
        blocks.push(node("heading", { ...(h ? str(h) : { t: "" }), tag: tagEl ? str(tagEl) : null }));
        continue;
      }

      /* callout (label + headline + prose) --------------------------------
       *
       * Three colours, not one. The website paints this same shape plum for an
       * ordinary aside, RED for .fs-urgent — "Ring BCoM first", which somebody
       * is reading at three in the morning — and GOLD for .ia-conf, which is a
       * reassurance about who reads a question. Until 6 October only the plum
       * ones were recognised at all, so the other two reached the app as grey
       * prose: the most urgent box on the site rendered as a paragraph. */
      const CALLOUTS = { "ad-note": "plum", "nk-note": "plum", "bk-note": "plum",
                         "ia-conf": "gold" };
      const calloutClass = Object.keys(CALLOUTS).find(k => has(c, k));
      if (calloutClass) {
        const lab = c.querySelector(".lab, .u-lab");
        const h = c.querySelector("h3,h4");
        const ps = [...c.querySelectorAll("p")].map(str).filter(p => p.t);
        const a = c.querySelector("a[href],button[id]");
        /* WHERE the button sits matters. On admissions the website puts
           "Open the application form" BETWEEN the explanation and "The office
           takes admission queries between 5pm and 7pm", so the closing line
           is the last word before you tap. The button was always appended at
           the end instead, which left that sentence stranded above it. */
        const after = a ? [...c.querySelectorAll("p")]
          .filter(x => x.textContent.trim())
          .findIndex(x => a.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING) : -1;
        blocks.push(node("callout", { lab: lab ? str(lab) : null, h: h ? str(h) : null, ps,
          tone: CALLOUTS[calloutClass],
          ctaAt: after < 0 ? ps.length : after,
          /* The label is the anchor's own span, not the whole anchor: .dr-ext
             holds a ↗ glyph, and taking the anchor's text swept it into the
             words, so the button read "Open the application form ↗" and then
             drew a second arrow of its own at the far end. */
          cta: a ? { ...str(a.querySelector(":scope > span:not(.dr-ext)") || a),
                     href: a.getAttribute("href") || null, id: a.id || null } : null }));
        continue;
      }

      /* definition list --------------------------------------------------- */
      if (tag === "dl") {
        const items = [...c.querySelectorAll("div")].map(d => {
          const dt = d.querySelector("dt"), dd = d.querySelector("dd");
          return dt && dd ? { k: str(dt), v: str(dd) } : null;
        }).filter(Boolean);
        /* .gv-goes styles its own: the term 11.5px bold uppercase in
           BRAND-600 and the definition 14px ink, against the plain list's
           10.5px muted over 13.5. On the giving screen those five plum labels
           are what makes it a list of what the money does. */
        blocks.push(node("dl", { items, card: has(c, "card"),
                                 kind: c.closest(".gv-goes") || has(c, "gv-goes") ? "goes" : "plain" }));
        continue;
      }

      /* bank details (each row copies on tap) ----------------------------- */
      if (has(c, "bank")) {
        const items = [...c.querySelectorAll(".bk")].map(b => ({
          k: str(b.querySelector(".bk-k")), v: str(b.querySelector(".bk-v")),
        }));
        blocks.push(node("bank", { items }));
        continue;
      }

      /* a card is a container: recurse ------------------------------------ */
      /* .fs-grid — the eight things the masjid does for a funeral ----------
       *
       * Each .fs-item is a CARD: a 36px #F0E9ED chip with a hand-drawn glyph,
       * a 14.5px bold title, sometimes a gold "extra cost" tag beside it, and
       * a 13px muted line under it. The walker was flattening them into
       * alternating sub/p blocks, so eight cards became sixteen loose
       * paragraphs — and because the title's two spans were concatenated with
       * nothing between them, one of them read "Feeding & kitchenextra cost".
       */
      if (has(c, "fs-grid")) {
        const items = [...c.querySelectorAll(".fs-item")].map(it => {
          const h = it.querySelector("h4 span:not(.fs-extra)");
          const tag = it.querySelector(".fs-extra");
          const body = it.querySelector("p");
          const ico = it.querySelector(".ic svg");
          return { h: h ? str(h) : null, tag: tag ? str(tag) : null,
                   p: body ? str(body) : null,
                   svg: ico ? ico.outerHTML.replace(/\s+/g, " ").trim() : null };
        }).filter(x => x.h);
        if (items.length) { blocks.push(node("items", { items })); continue; }
      }

      /* the stat strip -----------------------------------------------------
       *
       * .hh-facts: equal columns divided by a hairline, each a 10.5px
       * uppercase label over a 28px brand-600 figure. On hall hire, Arabic
       * classes and the ghusl workshop. As a plain card it came out as two
       * ordinary table rows — "Halls available 3" — and the number, which is
       * the only thing anybody opens that panel to read, was 13.5px grey. */
      if (has(c, "hh-facts")) {
        const items = [...c.querySelectorAll(".hh-row")].map(r => {
          const k = r.querySelector(".hh-k"), v = r.querySelector(".hh-v");
          return { k: k ? str(k) : null, v: v ? str(v) : null,
                   small: !!(v && /font-size:\s*20px/.test(v.getAttribute("style") || "")) };
        }).filter(x => x.k && x.v);
        if (items.length) { blocks.push(node("facts", { items })); continue; }
      }

      /* the madrasah curriculum — ONE document, not twelve blocks -----------
       *
       * The website sets this as a single surface: four sections divided by
       * hairlines, each a discipline's Arabic name over its English heading
       * over its subjects. Walked generically it came apart into a p + sub +
       * ticks for every group — twelve loose blocks the app then drew as a
       * sparse checklist, one short word ("Fiqh") to a full-width ticked row.
       * Kept whole here, the app can set it as the web does: one card, the
       * subjects in two tight columns rather than a column of lonely ticks.
       * The Arabic name travels as plain text (it carries no key — the site
       * hides it when the app itself is in Arabic, where it only repeats the
       * heading); every subject keeps its data-i18n key, so the packs hold. */
      if (has(c, "cu-doc")) {
        const groups = [...c.querySelectorAll(":scope > .cu-g")].map(g => {
          const arEl = g.querySelector(".cu-ar");
          const headEl = g.querySelector(".cu-t");
          return {
            ...(arEl && txt(arEl) ? { ar: txt(arEl) } : {}),
            ...(headEl ? { head: str(headEl) } : {}),
            items: [...g.querySelectorAll(".cu-l > li")].map(str).filter(x => x.t),
          };
        }).filter(g => g.items.length || g.head);
        if (groups.length) { blocks.push(node("curriculum", { groups })); continue; }
      }

      if (has(c, "card")) {
        const inner = [];
        /* a plain list-of-divs card, e.g. the founders */
        const divs = [...c.children].filter(x => x.tagName === "DIV" && !x.children.length ||
                                                (x.tagName === "DIV" && [...x.children].every(y => y.tagName === "SPAN")));
        const anyKV = divs.some(d => d.querySelector('[class$="-k"], :scope > .k, :scope > .n') &&
                                     d.querySelector('[class*="-v"], :scope > .v, :scope > .p'));
        if (divs.length >= 3 && divs.length === c.children.length && !anyKV) {
          inner.push(node("list", {
            items: divs.map(d => {
              const notes = [...d.querySelectorAll(".ab-note,.ab-now")];
              const main = d.querySelector("span:not(.ab-note):not(.ab-now)");
              return { ...(main ? str(main) : str(d)), note: notes.length ? str(notes[0]) : null,
                       now: notes.some(n => n.classList.contains("ab-now")) };
            }),
          }));
        } else if (walk(c, inner) === "stop") { blocks.push(node("card", { blocks: inner })); return "stop"; }
        blocks.push(node("card", { blocks: inner }));
        continue;
      }

      /* chip rows --------------------------------------------------------- */
      if (has(c, "ab-plans") || has(c, "gv-grid") || has(c, "md-chips")) {
        const kids = [...c.children];
        blocks.push(node("chips", {
          items: kids.map(k => {
            const t1 = k.querySelector(".gv-t"), t2 = k.querySelector(".gv-s");
            return t1 ? { ...str(t1), sub: t2 ? str(t2) : null } : str(k);
          }),
        }));
        continue;
      }

      /* a legal advisory: a headline and the warning under it ------------- */
      if (/-advisory$/.test(c.className)) {
        const h = c.querySelector('[class$="-adv-h"], h3, h4');
        blocks.push(node("advisory", { h: h ? str(h) : null,
          ps: [...c.querySelectorAll("p")].map(str).filter(x => x.t) }));
        continue;
      }

      /* "the masjid does not provide this directly" — a standing caveat ---- */
      if (/notprovided|not-provided/.test(c.className)) {
        blocks.push(node("warn", str(c))); continue;
      }

      /* The rules somebody is agreeing to.
       *
       * The website gives these the dark panel it uses for anything meant to
       * be READ rather than skimmed, and that is the point: a tick list in
       * grey on cream, directly above a checkbox saying "I have read and
       * agree", is a consent nobody gave. */
      if (has(c, "cc-rules")) {
        const h = c.querySelector("h3,h4");
        /* .cc-ver — "VERSION 2026-09-14 · YOU ARE AGREEING TO THIS VERSION",
           10.5px uppercase in gold-bright directly under the heading. The
           request sends rules_version, so the screen has to name the same
           thing the record stores: agreeing to "the rules" with no version is
           not a consent to anything in particular. */
        const ver = c.querySelector(".cc-ver");
        blocks.push(node("rules", {
          h: h ? str(h) : null,
          ver: ver ? str(ver) : null,
          items: [...c.querySelectorAll("li")].map(li => {
            const sp = [...li.children].find(x => x.tagName === "SPAN" && !x.classList.contains("tick"));
            return sp ? str(sp) : str(li);
          }).filter(x => x.t),
        }));
        continue;
      }

      /* "If someone has just passed away — ring BCoM first."
       *
       * Not a tinted callout: a solid dark red panel with the numbers in it,
       * and it is the first and loudest thing on the funeral screen because
       * somebody opening that screen at three in the morning needs a phone
       * number rather than an introduction. It carries TWO numbers, which is
       * why it cannot be a callout — a callout keeps one link and the second
       * would be dropped in silence. check-links.mjs caught exactly that. */
      if (has(c, "fs-urgent")) {
        const lab = c.querySelector(".u-lab");
        const h = c.querySelector("h3,h4");
        blocks.push(node("urgent", {
          lab: lab ? str(lab) : null,
          h: h ? str(h) : null,
          ps: [...c.querySelectorAll("p")].map(str).filter(x => x.t),
          nums: [...c.querySelectorAll("a.fs-num, .fs-num")].map(a => ({
            who: a.querySelector(".who") ? str(a.querySelector(".who")) : null,
            no: a.querySelector(".no") ? str(a.querySelector(".no")) : null,
            href: a.getAttribute && a.getAttribute("href") || null,
          })).filter(n => n.href),
        }));
        continue;
      }

      /* prose the website puts in a coloured box. Same words either way, but
       * the box is what says "read this one". */
      if (/\bzk-tip\b|\bcc-paid-note\b/.test(c.className)) {
        blocks.push(node("notice", str(c))); continue;
      }
      if (/\bzk-disclaimer\b|\bcc-req\b/.test(c.className)) {
        blocks.push(node("warn", str(c))); continue;
      }

      /* a boxed notice: an icon and one run of prose ----------------------- */
      if (/-notice$/.test(c.className)) {
        const sp = [...c.children].find(x => x.tagName === "SPAN" && !/-ico$/.test(x.className));
        blocks.push(node("notice", sp ? str(sp) : str(c))); continue;
      }

      /* a ticked list of rules -------------------------------------------- */
      if (tag === "ul" || tag === "ol") {
        blocks.push(node("ticks", {
          ordered: tag === "ol",
          items: [...c.querySelectorAll(":scope > li")].map(li => {
            const sp = [...li.children].find(x => x.tagName === "SPAN" && !x.classList.contains("tick"));
            return sp ? str(sp) : str(li);
          }).filter(x => x.t),
        }));
        continue;
      }

      /* an outbound call to action, with or without a strapline ----------- */
      if ((tag === "a" || tag === "button") &&
          /(donate-cta|ad-apply|hh-cta|cc-cta|bk-cta|nk-cta|fn-cta)/.test(c.className + " " + c.id)) {
        const m = c.querySelector(".dc-main,.hh-cta-m,.bk-cta-m");
        const sub = c.querySelector(".dc-sub,.hh-cta-s,.bk-cta-s");
        blocks.push(node("cta", {
          ...(m ? str(m) : str(c)), sub: sub ? str(sub) : null,
          href: c.getAttribute("href") || null, id: c.id || null,
        }));
        continue;
      }

      /* a key/value row: Address, Telephone, Email, Website, Radio … ------ */
      if (/(^|\s)[a-z-]*-(row|line|r)(\s|$)/.test(c.className)) {
        const k = c.querySelector('[class$="-k"], :scope > .k, :scope > * > .k, :scope > .n');
        const v = c.querySelector('[class*="-v"], :scope > .v, :scope > * > .v, :scope > .p');
        if (k && v) {
          const href = c.getAttribute("href") || null;
          /* THREE DIFFERENT TABLE ROWS, not one.
             .ad-r   — fees and class times: label 13.5px in INK, figure 15px
                       bold in brand-600. The money is the plum thing.
             .bt-row — the birth table: label 13px MUTED, value 15px bold ink.
             .bk-rate-line — the hire tariff and the nikāḥ fees: both sides
                       13.5px in ink, the figure bold, and the hairline runs
                       UNDER the row rather than over it.
             All three drew as one shape here: a muted label with an ink
             value, so on admissions every fee lost its colour and every
             label gained grey it should not have. */
          const kind = has(c, "ad-r") ? "fee" : has(c, "bk-rate-line") ? "rate" : "plain";
          blocks.push(node("kv", {
            k: str(k), v: str(v), href, kind,
            icon: !href ? (/radio|frequency/i.test(k.textContent || "") ? "radio" : null)
                : href.startsWith("tel:") ? "call"
                : href.startsWith("mailto:") ? "mail"
                : /maps\./.test(href) ? "location" : "globe",
            id: c.id || null, static: has(c, "static") || !href,
          }));
          continue;
        }
      }

      /* social icon strip -------------------------------------------------- */
      if (has(c, "dr-social")) {
        blocks.push(node("social", {
          items: [...c.querySelectorAll("a")].map(a => ({
            href: a.getAttribute("href"), label: a.getAttribute("aria-label") || "",
          })),
        }));
        continue;
      }

      /* "ring the office" ---------------------------------------------------
       *
       * Eighteen of these across the site, in five differently-prefixed but
       * otherwise identical flavours: a small uppercase label — MASJID OFFICE
       * 5PM-7PM — over the number itself at 16px bold, in a card of its own.
       * Only the hh- flavour was matched, and it was folded in with .md-row,
       * which is the OPPOSITE shape: a 14.5px title over a muted sub. So the
       * number came out small and grey underneath a large black label. */
      /* .cc-help — ONE card, not two blocks. The question sits at 13px in
         ink at weight 700 and the number three pixels under it, plum and
         bold, with no chip and no chevron: it is a line you can ring, not a
         menu row that takes you somewhere. Falling through to the generic
         handlers split it into a loose paragraph and a full-width navigation
         card, so the quietest thing on the form became the loudest. */
      if (has(c, "cc-help")) {
        const t1 = c.querySelector(".cc-help-t");
        const a = c.querySelector("a");
        const keyed = a && !KEY(a) && a.querySelector("[data-i18n]");
        blocks.push(node("help", {
          ...(t1 ? str(t1) : str(c)),
          /* The anchor is "<keyed>Rafik Patel</keyed> &mdash; <latin>07951
             795 465</latin>": the name translates, the number must not. t2
             is the keyed part's English, so the app can swap just that out
             of the flattened line and leave the digits alone. */
          link: a ? { ...str(a), ...(keyed ? { k2: KEY(keyed), t2: str(keyed).t } : {}),
                      href: a.getAttribute("href") } : null,
        }));
        continue;
      }

      if (/\b(wl|ia|hh|bt|mg)-call\b/.test(c.className || "") || has(c, "hh-addr")) {
        /* $= missed every phone number on the site: .hh-call-v also carries
           .tnum for the lining figures, so the class attribute ends "tnum". */
        const k = c.querySelector('[class*="-call-k"]');
        const v = c.querySelector('[class*="-call-v"]');
        blocks.push(node("call", {
          k: k ? str(k) : str(c), v: v ? str(v) : null,
          href: c.getAttribute("href") || null,
          /*  THE ID, WHICH THIS USED TO THROW AWAY. Not every element wearing
              the call styling is a phone number: the admissions screen
              dresses its link to the Holiday Planner in it, because on the
              website that shape — a chip, a line and a chevron — is exactly
              what the row should look like. Dropping the id left the app with
              a row it could not route, so it drew the hardcoded handset below
              and went nowhere when tapped. Blocks.jsx reads this and sends a
              row to its screen when the id is one the app has a route for. */
          id: c.id || null,
          /* .hh-addr carries a map pin, not the phone handset every other
             one of these has. Guessing from the href gave it the generic
             "opens elsewhere" box instead. */
          /* THE GLYPH COMES FROM WHERE THE ROW GOES, not from the shape it
             wears. This was `hh-addr ? location : call`, so every row in the
             call shape got a telephone handset — including "Email the
             office", which drew a handset beside an email address, and the
             holiday planner, which drew one beside a PDF download. .hh-addr
             keeps an explicit case of its own because a map link is the one
             thing the href cannot always be trusted to show. */
          icon: (() => {
            if (has(c, "hh-addr")) return "location";
            const h = c.getAttribute("href") || "";
            if (/^mailto:/i.test(h)) return "mail";
            if (/^tel:/i.test(h)) return "call";
            if (/^geo:|maps\./i.test(h)) return "location";
            if (/\.pdf($|\?)/i.test(h)) return "document-text";
            return "call";
          })(),
        }));
        continue;
      }

      /* a navigation row ---------------------------------------------------- */
      if (has(c, "md-row") || has(c, "ab-video") || has(c, "dr-row")) {
        const t1 = c.querySelector(".md-t1,.ab-v1");
        const t2 = c.querySelector(".md-t2,.ab-v2");
        /* .md-row is a CARD of its own — 15px of radius, 14 of padding, a
           hairline and the shared lift, 12px below the one before it — not a
           row in a grouped list. And its 40px chip holds a hand-drawn SVG:
           a crib, two wedding bands, a shield with a tick. Twenty of these
           across five screens. */
        const ico = c.querySelector(".md-ico svg, .ab-play svg");
        /* .ab-play is NOT the shared chip. Every other row on the site puts
           its glyph in a 40px #F0E9ED square in plum; this one is a 36px tile
           FILLED brand-800 with the play mark in gold-bright, because it is
           the only row that starts a video. Folded in with the rest it came
           out pale pink, which is the one thing a play button must not be. */
        const play = has(c, "ab-video");
        /* A row that leaves the app ends in .dr-ext — a gold ↗ — and one that
           goes deeper ends in .dr-ch, a muted chevron. The app drew a chevron
           on both, so "Apply for a place" and "Madrasah Portal" gave no sign
           they were about to open a browser. */
        const ext = !!c.querySelector(".dr-ext");
        blocks.push(node("row", {
          label: t1 ? str(t1) : str(c), sub: t2 ? str(t2) : null,
          card: has(c, "md-row") || play, ext, ...(play ? { play: true } : {}),
          svg: ico ? ico.outerHTML.replace(/\s+/g, " ").trim() : null,
          href: c.getAttribute("href") || null, id: c.id || null,
          soon: (() => { const t = c.querySelector(".soon-tag"); return t ? str(t) : (has(c, "soon") ? { t: "Coming soon" } : null); })(),
        }));
        continue;
      }

      /* the big primary action ------------------------------------------- */
      if (tag === "button" && /(-cta|-donate|ab-donate|gv-cta)/.test(c.className + " " + c.id)) {
        blocks.push(node("cta", { ...str(c), id: c.id || null })); continue;
      }
      if (tag === "a" && has(c, "gv-cta")) {
        const m = c.querySelector(".gv-cta-m"), sb = c.querySelector(".gv-cta-s");
        blocks.push(node("cta", { ...(m ? str(m) : str(c)), sub: sb ? str(sb) : null,
                                  href: c.getAttribute("href") || null, id: c.id || null }));
        continue;
      }

      /* footer ------------------------------------------------------------ */
      if (/-foot$/.test(c.className) || has(c, "ab-foot")) {
        blocks.push(node("foot", { lines: txt(c).split("\n").filter(Boolean) })); continue;
      }

      /* a term: a bold line that titles the paragraph under it ------------ */
      if (/(^|\s)[a-z-]*-term(\s|$)/.test(c.className)) {
        const b = c.querySelector("b,strong"), ps = [...c.querySelectorAll("p")].map(str).filter(x => x.t);
        if (b) { blocks.push(node("sub", str(b))); ps.forEach(x => blocks.push(node("note", x))); continue; }
      }

      /* plain prose ------------------------------------------------------- */
      if (tag === "p") {
        const t = txt(c); if (!t) continue;
        const cls = c.className;
        /* Nine of the site's standing notes are CENTRED — .ct-note under the
           contact card, the two .bk-horizon lines under the hall calendar,
           .qfoot, .hh-foot. Taking only the words left every one of them
           ranged left, which on a line that belongs to the card above it
           reads as the start of a new paragraph. Read the real alignment
           rather than guess it from the class. */
        const mid = getComputedStyle(c).textAlign === "center";
        blocks.push(node(/note$/.test(cls) || /hint/.test(cls) ? "note" : "p",
                         { ...str(c), ...(mid ? { center: true } : {}) }));
        continue;
      }
      if (/^h[1-6]$/.test(tag) || tag === "b" || tag === "strong") { blocks.push(node("sub", str(c))); continue; }

      if (tag === "a") {
        /* An anchor whose words are split across spans has no key of its own
           — "Rafik Patel — 07951 795 465" is collect.rafik_patel plus a
           number marked data-i18n-latin. Taking the anchor's text alone left
           that key unused, so the name was untranslatable while the line
           looked complete. Carry the first keyed span's key with it. */
        const keyed = !KEY(c) && c.querySelector("[data-i18n]");
        blocks.push(node("link", { ...str(c), ...(keyed ? { k2: KEY(keyed), t2: str(keyed).t } : {}),
                                   href: c.getAttribute("href") })); continue;
      }

      /* anything else is a wrapper */
      if (c.children.length) { if (walk(c, blocks) === "stop") return "stop"; continue; }
      const t = txt(c);
      if (t) blocks.push(node("p", str(c)));
    }
  }

  const res = {};
  for (const spec of ids) {
    const id = typeof spec === "string" ? spec : spec.id;
    STOP = (typeof spec === "object" && spec.stopKey) || null;
    const sheet = document.getElementById(id);
    if (!sheet) { res[id] = { missing: true }; continue; }
    const title = sheet.querySelector(".sh-top h3");
    /* The medallion above eight of the heroes: a 52px gold-ringed circle with
       a line drawing in it. The drawings are hand-made SVGs — a house, a card,
       a calendar, a globe, a speech bubble, a crib, two rings — and not one of
       them is a glyph in any icon font, so the app renders the website's own
       markup rather than guessing at the nearest lookalike. */
    const ring = sheet.querySelector('[class$="-ring"] svg');
    const only = typeof spec === "object" && spec.only;
    const body = sheet.querySelector(".sh-body");
    const blocks = [];
    if (only) {
      const part = sheet.querySelector(only);
      const hero = body && body.querySelector('section[class$="-hero"]');
      /* The Qurʾān keeps its hero inside the mode view; the adhkār put theirs
         beside it. Walking both unconditionally gave the Qurʾān two heroes. */
      if (hero && !(part && part.contains(hero))) walk(hero.parentElement, blocks, hero);
      if (part) walk(part, blocks);
    } else if (body) walk(body, blocks);
    res[id] = { title: title ? str(title) : { t: id }, blocks };
    if (ring) res[id].ring = ring.outerHTML.replace(/\s+/g, " ").trim();
  }
  return res;
}, SHEETS);

await browser.close();

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, "sheets.json"), JSON.stringify(out, null, 1));

/* A visible tally, because "it ran" is not the same as "it got the content". */
const count = b => b.reduce((n, x) => n + 1 + (x.blocks ? count(x.blocks) : 0), 0);
let keys = 0;
const walkKeys = b => b.forEach(x => {
  for (const v of Object.values(x)) {
    if (v && typeof v === "object") {
      if (v.k) keys++;
      if (Array.isArray(v)) v.forEach(y => { if (y && y.k) keys++; if (y && y.k && y.k.k) keys++; });
    }
  }
  if (x.blocks) walkKeys(x.blocks);
});
for (const spec of SHEETS) {
  const id = typeof spec === "string" ? spec : spec.id;
  const s = out[id];
  if (s.missing) { console.log(id.padEnd(16), "MISSING"); continue; }
  const before = keys; walkKeys(s.blocks);
  console.log(id.padEnd(16), String(count(s.blocks)).padStart(4), "blocks ", String(keys - before).padStart(4), "i18n keys");
}
console.log("\nwrote src/data/sheets.json");
