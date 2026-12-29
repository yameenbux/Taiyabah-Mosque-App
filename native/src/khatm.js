// Personal Ramadan khatm tracker — pure logic. The only import is the static
// sūrah index (āyah counts), which the test harness resolves exactly as Metro
// does, so these functions still run identically under node:test. The screen
// owns the mutable data (the read set, the night the month is on); these
// functions only reason about it. The read set is a plain array of juzʼ numbers
// (1..30) the user has marked read; it is scoped to one Ramadan year and resets
// when the year turns.
import quranIndex from "./data/quran-index.json";

// This year's read juzʼ, or [] when the stored record is for another year.
export function readSetFor(khatm, year) {
  if (!khatm || khatm.year !== year) return [];
  return Array.isArray(khatm.read) ? khatm.read : [];
}

// Toggle a juzʼ in this year's read set, returning the next {year, read}.
// A record from an earlier year is dropped — the new juzʼ starts a fresh khatm.
export function nextKhatmRead(khatm, juz, year) {
  const current = readSetFor(khatm, year);
  const read = current.includes(juz)
    ? current.filter((j) => j !== juz)
    : [...current, juz].sort((a, b) => a - b);
  return { year, read };
}

// Progress and pacing for the khatm. The masjid completes the Qur'an on the
// 27th night (the last nights are the leader's own), so the goal is 30 juzʼ by
// night `finishBy`, a little over one a night — not one a night across the
// whole month. `due` is how many juzʼ you should have finished entering tonight.
export function khatmState(read, night, total = 30, finishBy = 27) {
  const done = read.length;
  const due = Math.min(total, Math.round((total * (night - 1)) / finishBy));
  const behind = Math.max(0, due - done);
  return {
    done,
    remaining: total - done,
    behind,
    onTrack: behind === 0,
    complete: done >= total,
  };
}

// The first juzʼ (1..total) not yet read — the reader's resume point — or null
// once the khatm is complete.
export function nextUnread(read, total = 30) {
  for (let j = 1; j <= total; j++) if (!read.includes(j)) return j;
  return null;
}

// ── Listen: juzʼ → āyah ranges → recitation audio ───────────────────────────

// Cumulative āyah count before each sūrah, built once at module load.
// OFFSET[s-1] = Σ(āyāt of sūrahs 1..s-1); the whole muṣḥaf is 6236 āyāt.
const OFFSET = (() => {
  const out = [];
  let sum = 0;
  for (const s of quranIndex.surahs) { out.push(sum); sum += s.ayahs; }
  return out;
})();

// The muṣḥaf-wide (1..6236) number of a given sūrah:āyah — the id the audio
// CDN keys every recitation file by.
export function globalAyah(surah, ayah) {
  return OFFSET[surah - 1] + ayah;
}

// The sūrah:āyah each juzʼ begins at — the standard thirty boundaries.
export const JUZ_START = [
  [1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148], [5, 82], [6, 111],
  [7, 88], [8, 41], [9, 93], [11, 6], [12, 53], [15, 1], [17, 1], [18, 75],
  [21, 1], [23, 1], [25, 21], [27, 56], [29, 46], [33, 31], [36, 28], [39, 32],
  [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1],
];

// The global-āyah span of a juzʼ: from where it starts to just before the next
// juzʼ starts; the thirtieth runs to the end of the muṣḥaf.
export function juzAyahRange(juz) {
  const startGlobal = globalAyah(...JUZ_START[juz - 1]);
  const endGlobal = juz >= 30 ? 6236 : globalAyah(...JUZ_START[juz]) - 1;
  return { startGlobal, endGlobal };
}

// The reciters offered on the Listen screen, each an AlQuran Cloud audio
// edition. `bitrate` is the one the CDN actually serves that edition at, probed
// against cdn.islamic.network (not every edition carries 128).
/* `mono` is the two-letter monogram the Listen picker tiles each reciter with —
   no faces, per the masjid rule. Drawn from the name each reciter is known by
   and kept unique by hand (a unit test guards both). `bitrate` is the pinned
   stream quality: 128 kbps shows an "HD" badge, 64 does not. */
export const RECITERS = [
  { id: "ar.alafasy", name: "Mishary Rashid Alafasy", bitrate: 128, mono: "AF" },
  { id: "ar.husary", name: "Mahmoud Khalil Al-Husary", bitrate: 128, mono: "HU" },
  { id: "ar.minshawi", name: "Mohamed Siddiq Al-Minshawi", bitrate: 128, mono: "MN" },
  { id: "ar.mahermuaiqly", name: "Maher Al-Muaiqly", bitrate: 128, mono: "MU" },
  { id: "ar.hudhaify", name: "Ali Al-Hudhaify", bitrate: 128, mono: "HD" },
  { id: "ar.muhammadayyoub", name: "Muhammad Ayyoub", bitrate: 128, mono: "AY" },
  { id: "ar.ahmedajamy", name: "Ahmed Al-Ajamy", bitrate: 128, mono: "AJ" },
  { id: "ar.shaatree", name: "Abu Bakr Ash-Shaatree", bitrate: 128, mono: "SH" },
  { id: "ar.abdulbasitmurattal", name: "Abdul Basit (Murattal)", bitrate: 64, mono: "AB" },
  { id: "ar.abdurrahmaansudais", name: "Abdur-Rahman As-Sudais", bitrate: 64, mono: "SU" },
  { id: "ar.saoodshuraym", name: "Saʿood Al-Shuraym", bitrate: 64, mono: "SR" },
  { id: "ar.hanirifai", name: "Hani Ar-Rifai", bitrate: 64, mono: "RF" },
  { id: "ar.abdullahbasfar", name: "Abdullah Basfar", bitrate: 64, mono: "BF" },
];

// One recitation file's URL. A template literal on purpose: links.test.mjs
// allows an https literal in src only when it interpolates, and this one does.
export function ayahAudioUrl(edition, bitrate, globalAyahNumber) {
  return `https://cdn.islamic.network/quran/audio/${bitrate}/${edition}/${globalAyahNumber}.mp3`;
}

// Every āyah of a juzʼ as an ordered list of recitation URLs — the play queue.
export function juzAudioQueue(juz, edition, bitrate) {
  const { startGlobal, endGlobal } = juzAyahRange(juz);
  const out = [];
  for (let n = startGlobal; n <= endGlobal; n++) out.push(ayahAudioUrl(edition, bitrate, n));
  return out;
}
