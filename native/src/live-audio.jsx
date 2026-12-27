/**
 * Taiyabah Masjid — the radio, held above the navigator so it survives it.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The Live screen used to own the sound itself and tidy it away on unmount,
 * which is right for a screen and wrong for a radio: leaving Live stopped the
 * bayaan the moment anybody went to read Qurʼan. So the sound lives up here, in
 * a provider mounted above the whole navigator, which never unmounts until the
 * app does — the lifetime a stream wants. Live is one view onto it; the On air
 * bar is another.
 *
 * NOW ON expo-audio, not expo-av. The move earns the thing a radio in the
 * background most needs and expo-av could not give: controls on the lock screen
 * and in the notification shade, so a bayaan can be paused without reopening the
 * app and hunting for the screen it started from. setActiveForLockScreen() is
 * what puts them there; it needs the exclusive 'doNotMix' audio focus set below,
 * which is also right for a broadcast — you do not want other audio mixed under
 * it. A live stream carries no seek buttons: it is not a thing you scrub.
 *
 * PAUSE AND STOP ARE DIFFERENT THINGS HERE, deliberately.
 *
 *   pause() keeps the player and the lock-screen controls, because that is the
 *   play/pause on the Live screen AND on the lock screen, and somebody tapping
 *   it expects to be back where they were.
 *
 *   stop() tears the player down and clears the lock screen. It is what the On
 *   air bar's square does: finished, not held. It also means the next play
 *   reconnects rather than resuming a buffer that has gone stale — on a LIVE
 *   stream a resumed buffer is the wrong audio, played late.
 *
 * IT RECONNECTS ITSELF. A live stream over a phone drops all the time — a lift,
 * a thick wall, the network handing off between cells — and expo-audio reports
 * every one of those the same way it reports the masjid going off air: a
 * didJustFinish on the player. The old code treated that one event as "the
 * broadcast ended", went idle, and left the listener to notice and tap play
 * again. Over a three-hour event that reads as "it keeps stopping", because it
 * does. So a drop that happens WHILE THE LISTENER STILL WANTS IT PLAYING now
 * tears the player down and builds a fresh one, a few times, with a growing
 * gap between tries — the right move on a live stream, where you want the
 * CURRENT audio back, not a resumed stale buffer. wantPlay.current is the whole
 * distinction: a pause or stop clears it, so a deliberate stop never triggers a
 * reconnect, and only an unwanted drop does. If the stream really is off air the
 * reconnects find nothing, finish at once, and after MAX_RETRIES it gives up to
 * the "Not broadcasting" state rather than hammering the server forever. While
 * it is trying, the state is "loading", which the Live screen and the On air bar
 * already show as "Connecting…" — so the listener sees it working, not dead.
 *
 * TWO SOURCES, eMASJID FIRST. The masjid also broadcasts through eMasjid Live,
 * which its events increasingly use. On play — and on every reconnect — the app
 * asks eMasjid whether a broadcast is on: if it is, it plays eMasjid's stream;
 * if not, it falls back to the masjid's own radio (LIVE_URL). eMasjid is only
 * read to learn the CURRENT stream URL; the audio still plays through the native
 * player here, so lock-screen controls and background playback are the same
 * whichever source is live. eMasjid publishes the live URL into its miniplayer
 * page only while a broadcast is on, so a <source> there is how we know it is
 * live; an offline page, an error or a slow answer all fall back to the radio,
 * and the lookup is capped so pressing play never hangs on it. resolveStreamUrl()
 * is the whole of that choice; forceRadio drops eMasjid for the session if it
 * claims to be live but its stream will not actually play.
 */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { claimAudio, releaseAudio } from "./audio-bus";
import { breadcrumb } from "./diagnostics";

export const LIVE_URL = "https://taiyabahmbolton.radioca.st/;";

/* The masjid also broadcasts through eMasjid Live. RADIO_URL (the line above) is
   the fallback; EMASJID_MINIPLAYER is the page eMasjid renders its live stream
   into while a broadcast is on. The lookup is capped so pressing play never hangs
   on eMasjid being slow or unreachable. */
const RADIO_URL = LIVE_URL;
const EMASJID_MINIPLAYER = "https://emasjidlive.co.uk/miniplayer/taiyabahmasjid";
const SOURCE_TIMEOUT = 3500;

/* How hard it tries to climb back onto a dropped stream before it gives up, and
   how long it waits between tries. The first retry is quick, because most drops
   are a one-second blip and the listener wants the audio straight back; later
   ones back off so a stream that is genuinely off air is not hammered. Roughly
   0.9s, 1.5s, 2.6s, 4.4s, 7.5s, 10s — about half a minute of trying in all. */
const MAX_RETRIES = 6;
const backoff = n => Math.min(10000, Math.round(900 * Math.pow(1.7, n - 1)));

const Ctx = createContext(null);

/* What the lock screen and notification show while the stream plays. English,
   because this provider sits above the language store — "Taiyabah Masjid" reads
   the same in every language, and the lock screen is chrome, not content. */
const LIVE_META = { title: "Taiyabah Masjid", artist: "Live broadcast" };

/* eMasjid's stream URL can be absolute, protocol-relative, or site-relative;
   make it a full https URL the player can open either way. */
const absolutize = u =>
  !u ? u
    : u.startsWith("//") ? "https:" + u
    : u.startsWith("/") ? "https://emasjidlive.co.uk" + u
    : u;

/* Ask eMasjid whether it is live and, if so, hand back ITS stream; otherwise the
   masjid's own radio. The miniplayer page is tiny and carries a <source> only
   while a broadcast is on, so a match means live. Any slow answer, error or
   offline page falls back to the radio, and the fetch is capped (SOURCE_TIMEOUT)
   so play() never hangs on it. preferRadio short-circuits to the radio once
   eMasjid has proved unplayable this session. */
async function resolveStreamUrl(preferRadio) {
  if (preferRadio) return { url: RADIO_URL, source: "radio" };
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), SOURCE_TIMEOUT);
    let html = "";
    try {
      const res = await fetch(EMASJID_MINIPLAYER, { signal: ctrl.signal, headers: { Accept: "text/html" } });
      html = await res.text();
    } finally { clearTimeout(timer); }
    const m = html.match(/<source[^>]+src="([^"]+)"/i) || html.match(/<audio[^>]+src="([^"]+)"/i);
    if (m && m[1]) return { url: absolutize(m[1]), source: "emasjid" };
  } catch {}
  return { url: RADIO_URL, source: "radio" };
}

export function LiveAudioProvider({ children }) {
  const player = useRef(null);
  const sub = useRef(null);
  /* idle | loading | playing | error — the same four Live has always had.
     "loading" now also covers a reconnect in flight, which reads as "Connecting…". */
  const [state, setState] = useState("idle");
  /* Which source is actually playing right now, for the UI to label: "emasjid"
     while eMasjid's stream is on, "radio" on the fallback, null when silent.
     A state, not the activeSource ref, because the screen has to re-render. */
  const [source, setSource] = useState(null);
  const [vol, setVol] = useState(1);
  const level = useRef(1);

  /* Does the listener want sound right now? Set by play(), cleared by pause()
     and stop(). A drop only reconnects while this is true, so a deliberate stop
     is never fought by the reconnector. */
  const wantPlay = useRef(false);
  /* Consecutive reconnect attempts since audio last actually played; reset to 0
     the moment a status update reports real playback. */
  const attempts = useRef(0);
  const retryTimer = useRef(null);
  /* reconnect lives in a ref so connect()'s status listener can call it without
     the two useCallbacks having to reference each other in a cycle. */
  const reconnectRef = useRef(() => {});

  /* Which source the current player is on ("emasjid" | "radio"), whether eMasjid
     has actually played this session, how many times it was picked but never
     played, and whether to stop trusting it for the rest of this session. */
  const activeSource = useRef("radio");
  const emasjidOk = useRef(false);
  const emasjidFails = useRef(0);
  const forceRadio = useRef(false);

  const clearRetry = () => {
    if (retryTimer.current) { clearTimeout(retryTimer.current); retryTimer.current = null; }
  };

  useEffect(() => {
    /* Set once for the app: play in silent mode, keep going in the background,
       and take exclusive audio focus — the last is what the lock-screen and
       notification controls need ('doNotMix'). The recordings provider mounted
       below inherits this mode. */
    setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: "doNotMix" })
      .catch(() => {});
    /* No cleanup is returned here on purpose: this provider lives for the whole
       life of the app, and a cleanup on its mount effect was the shape of the
       bug that used to stop the radio on navigation. The retry timer is cleared
       wherever it matters — teardown(), stop(), pause(), play() and the
       reconnect scheduler — so it never needs tearing down on unmount. */
  }, []);

  /* Drop the player and its lock-screen controls. Pulled out so stop(), a fresh
     play() and every reconnect share one teardown and none can leave a listener
     or a pending retry behind. */
  const teardown = useCallback(() => {
    if (retryTimer.current) { clearTimeout(retryTimer.current); retryTimer.current = null; }
    try { sub.current?.remove?.(); } catch {}
    sub.current = null;
    const p = player.current;
    player.current = null;
    /* Pause before releasing: expo-audio's remove() frees the JS handle but
       does not reliably stop a player mid-playback, so the square on the bar
       must pause first or the stream carries on after it. */
    try { p?.pause?.(); } catch {}
    try { p?.clearLockScreenControls?.(); } catch {}
    try { p?.remove?.(); } catch {}
  }, []);

  const setVolume = useCallback(v => {
    const clamped = Math.max(0, Math.min(1, v));
    level.current = clamped;
    setVol(clamped);
    try { if (player.current) player.current.volume = clamped; } catch {}
  }, []);

  const stop = useCallback(async () => {
    wantPlay.current = false;
    attempts.current = 0;
    releaseAudio(stop);
    setState("idle");
    setSource(null);
    teardown();
  }, [teardown]);

  /* Build a fresh player on the stream and start it. Used by the first play()
     and by every reconnect — both want a brand-new connection to the LIVE edge,
     never a resumed buffer. State is driven by the status listener, not set
     optimistically here, so the UI shows "Connecting…" until audio truly flows. */
  const connect = useCallback(async () => {
    teardown();
    /* Ask eMasjid first (unless it has already proved unplayable this session),
       falling back to the radio. The lookup is capped, so this adds at most a
       short "Connecting…" before audio, never an open-ended hang. */
    const { url, source } = await resolveStreamUrl(forceRadio.current);
    /* The listener may have paused or stopped during the lookup. */
    if (!wantPlay.current) return;
    activeSource.current = source;
    try {
      const p = createAudioPlayer({ uri: url }, { updateInterval: 500, keepAudioSessionActive: true });
      player.current = p;
      try { p.volume = level.current; } catch {}
      sub.current = p.addListener("playbackStatusUpdate", st => {
        if (!st) return;
        /* Real audio is flowing: clear the retry counter and any pending retry.
           Note that eMasjid actually plays, so a later drop still retries it. */
        if (st.playing) {
          attempts.current = 0;
          if (activeSource.current === "emasjid") emasjidOk.current = true;
          setSource(activeSource.current);
          clearRetry(); setState("playing"); return;
        }
        /* The masjid going off air, OR the connection dropping mid-bayaan — the
           two are indistinguishable here. If the listener still wants it, climb
           back on; only when they have paused/stopped does this mean idle. */
        if (st.didJustFinish) {
          if (wantPlay.current) reconnectRef.current();
          else setState("idle");
          return;
        }
        /* Loaded but not playing is a pause — including a pause pressed on the
           lock screen while the app is in the background. Keep the app in step
           with it so the bar and the Live button are not left saying "playing". */
        if (st.isLoaded) setState(s => (s === "loading" ? "loading" : "idle"));
      });
      p.play();
      try { p.setActiveForLockScreen(true, LIVE_META, { showSeekForward: false, showSeekBackward: false }); } catch {}
    } catch {
      /* Could not even open the player. Treat it as a drop so the backoff takes
         over while the listener wants sound; otherwise surface the error. */
      if (wantPlay.current) reconnectRef.current();
      else setState("error");
    }
  }, [teardown]);

  /* Schedule the next reconnect, or give up. Reassigned every render so it always
     closes over the latest connect(); it only ever touches refs, so that is safe. */
  reconnectRef.current = () => {
    if (!wantPlay.current) return;
    clearRetry();
    /* If eMasjid claimed to be live but its stream never actually played, after a
       couple of tries stop trusting it for the rest of this session and use the
       radio instead. A clean off-air eMasjid needs no help here: its miniplayer
       drops the <source>, so resolveStreamUrl already falls back on its own. */
    if (activeSource.current === "emasjid" && !emasjidOk.current) {
      emasjidFails.current += 1;
      if (emasjidFails.current >= 2) forceRadio.current = true;
    }
    if (attempts.current >= MAX_RETRIES) {
      /* The stream stayed down across every try — stop fighting it and let the
         screen say "Not broadcasting". A later tap of play() starts clean. */
      wantPlay.current = false;
      teardown();
      setState("error");
      breadcrumb("live: gave up reconnecting");
      return;
    }
    attempts.current += 1;
    setState("loading");
    breadcrumb("live: reconnect " + attempts.current);
    retryTimer.current = setTimeout(() => { retryTimer.current = null; connect(); }, backoff(attempts.current));
  };

  const play = useCallback(async () => {
    wantPlay.current = true;
    attempts.current = 0;
    /* A fresh tap starts the source choice over: try eMasjid again, and forget
       any earlier failure that pushed this session onto the radio. */
    emasjidFails.current = 0;
    emasjidOk.current = false;
    forceRadio.current = false;
    clearRetry();
    setState("loading");
    /* Take the phone's one audio output before opening the stream — this stops a
       recording that was playing, through src/audio-bus.js, without this file
       knowing a recordings player exists. */
    claimAudio(stop);
    /* Already loaded — paused rather than torn down — so this is a resume. */
    if (player.current) { try { player.current.play(); } catch {} setState("playing"); return; }
    connect();
    breadcrumb("live: play");
  }, [stop, connect]);

  const pause = useCallback(async () => {
    /* The listener chose silence: stop any reconnect in flight and do not start
       one for the pause's own didJustFinish. Keep the player and the lock-screen
       controls so it can be resumed from either; only stop() tears them down. */
    wantPlay.current = false;
    clearRetry();
    try { player.current?.pause(); } catch {}
    setState("idle");
  }, []);

  const toggle = useCallback(() => {
    if (state === "playing") return pause();
    return play();
  }, [state, pause, play]);

  return (
    <Ctx.Provider value={{ state, playing: state === "playing", source, vol, setVolume, play, pause, stop, toggle }}>
      {children}
    </Ctx.Provider>
  );
}

/**
 * The radio, from anywhere under the provider. Outside it this answers with a
 * dead player rather than throwing — the one thing that must never take the app
 * down is a bar in the corner, and a screen in a test harness has no provider.
 */
const SILENT = { state: "idle", playing: false, source: null, vol: 1, setVolume() {}, play() {}, pause() {}, stop() {}, toggle() {} };
export function useLiveAudio() {
  return useContext(Ctx) || SILENT;
}
