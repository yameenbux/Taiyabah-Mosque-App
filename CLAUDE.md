# Working on this repository

Standing rules for the Taiyabah Masjid website and app. These are the
masjid's decisions, not suggestions — they hold across every change.

## No faces

**No human face appears anywhere in the app or on the website.** Not in a
photograph, not in an illustration, not in an animation, not in a store
asset, not in a diagram. A picture that needs a person must have the face
blurred past recognition, or must not show the face at all.

Blurring is the preferred treatment where the picture is otherwise useful —
`hajj/ihram.jpg` is the worked example: a feathered ellipse over the face at
a blur radius heavy enough that no feature survives, soft enough that it
melts into the hair instead of reading as a rectangle somebody forgot.

There is no automated check for this and there cannot be a reliable one, so
it is on whoever adds the picture. Shipped raster images are few — the app
icons, the wordmark, the girih, the muṣḥaf pages and the Hajj pictures — so
auditing the whole set is a `git ls-files` away.

**The one accepted exception is the Videos & bayaans screen**
(`native/src/screens/Videos.jsx`), which shows the YouTube channel's own
live thumbnails, two of which include a speaker's face. These are the
channel's published thumbnails pulled at runtime, not artwork the app ships,
and the masjid has chosen the real thumbnail over a branded placeholder tile
for that list. This exception covers that screen only; it does not loosen the
rule anywhere else, and it is not a licence to add faces in shipped assets.

## No personal details in anything public

Never use a personal email address, anyone's name, or a home address in
code, commits, store listings, or anything else a reader could reach. The
public contact address is **support@ysbdesigns.uk**.

## The Hajj section asserts no fiqh

Every ruling in `hajj/content.js` is a draft until the `by` field names who
stands behind it. An entry without one is invisible, is held out of the app
bundle and the website's copy by the importer, and cannot open its branch,
whatever the release switch says.

**`by` records who takes responsibility.** Entries carry
`by: "Taiyabah Masjid"` because the trustees publish them on the charity's
authority. An entry opens because somebody has read those words and will be
named for them — never because the material came from a good source.

**The material is the masjid's own, and no source is named anywhere.** The
trustees have confirmed that this section is sourced from within the masjid:
settled by its own ʿulamā, written in its own words. The `source` field is
gone from every entry, the check that used to demand one is gone, and the
header of `hajj/content.js` no longer tracks outside publications or any
question of permission to draw on them, because there is none to track.

An earlier version of this file said the opposite and told you not to delete
that record. The trustees have since instructed otherwise. If you are adding
material that did come from somewhere else, that is a different situation
and it needs saying before it is written, not after.

Seven entries are still held, and all seven are the same kind of thing: their
bodies describe what the entry *ought to contain* rather than saying it —
"The practical table the ʿulamā should supply", "Still open", "Still blank",
"DRAFT FOR REVIEW." They are the three `dam` entries, `i-marry`,
`i-intimacy`, `i-w-hands` and `d-arafah`. Publishing one would put a note
meant for a scholar in front of a pilgrim. **Read the body before naming an
approver on it** — the field is easy to set and a check failure is not a
formality. That mistake has been made on this file already.

`docs/hajj-held-entries-for-the-ulama.md` is the sheet to hand the ʿulamā:
each of the seven, the question it is waiting on, and what is needed back.
Only one of them has proposed wording, and that is the one asserting no
ruling at all.

Everything else is live, including the five days of Hajj, which are Ḥanafī
throughout and consistent with the iḥrām branch on purpose, and which name
three things inside their own text as the ʿulamā's to settle.

A journey tag splits the two trips: anything may carry `journey: "hajj"` or
`journey: "umrah"`, and anything carrying neither belongs to both, which is
the common case. `native/src/hajj.js` owns that rule and every gate function
takes the journey, so no screen decides it alone.

Pictures in that section describe what they show and never which option
passes — `scripts/check-hajj.mjs` enforces all of this, and
`native/src/hajj-art.jsx` explains why.

## Both stores, every time

**A change ships to Google Play and the App Store together.** One React Native
codebase means a change reaches both platforms the moment it is written — but
reaching a phone needs a build and a submission on each, and the two are easy
to let drift. They have drifted twice: iOS build 18 went to Apple without the
timetable fix, and Play spent weeks serving fiqh entries that credited a source
the trustees had already removed.

So a piece of work is not done when `main` is green. It is done when both
stores carry it, at the same `expo.version`. If only one can go — Apple is
reviewing, Play has refused the bundle — say so plainly and say what is on
each, rather than calling the work finished.

## Before pushing

`cd native && npm run check` — the full gate, and it must be green. It now
starts with the unit tests, which it did not: `npm test` was a separate script
nobody ran locally, while CI's smoke run ran it and went red. A gate this file
calls "the full gate" has to be the thing CI actually checks, or a branch sails
through it and fails the moment it is pushed.

It now ENDS with `scripts/check-release.mjs` as well, for the same reason: that
is the script CI's release-checks job runs, and for a while it was the one part
of CI the local gate did not cover. It was held out while two i18n faults were
outstanding — a gate that is red on day one is a gate nobody reads — and went in
the moment they were fixed.
`node scripts/check-everything.mjs` and `node scripts/check-back-button.mjs`
need `python3 -m http.server 8111` running from the repository root.

If a file in the service worker's `SHELL` changes — `index.html`,
`admin.html` and the rest of the list in `sw.js` — bump `CACHE` in the same
commit, or returning visitors keep the old copy.
