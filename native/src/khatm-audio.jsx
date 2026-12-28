/**
 * Taiyabah Masjid — the khatm reciter, held above the navigator like the radio.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * This is the third thing in the app that makes sound, after the live stream
 * (src/live-audio.jsx) and the recordings archive (src/recordings-audio.jsx),
 * and it lives in the same place and by the same rules: ONE player, owned by a
 * provider mounted above the whole navigator, never by a screen. A screen that
 * owned the player would tear it down the moment it unmounted — and the Listen
 * screen's whole point is that you can tap through to the muṣḥaf and keep
 * hearing the recitation while you read. So the sound lives up here, and the
 * screen (src/screens/KhatmListen.jsx) only drives it.
 *
 * THE QUEUE. The recitation CDN serves one file per āyah, keyed by the
 * muṣḥaf-wide āyah number; src/khatm.js turns a juzʼ into that ordered list
 * (juzAudioQueue). So the player holds one āyah at a time and, when it finishes,
 * tears down and opens the next — a queue walked file by file.
 *
 * ONE SOUND AT A TIME. Like the other two, this goes through src/audio-bus.js:
 * it claims the output before it starts (stopping the radio or a dars) and
 * releases it when it stops. The stop() handed to the bus is ONE stable
 * function for the app's life — it reads only refs — because the bus matches
 * claim to release by identity.
 *
 * The reciter and speed are remembered in the store (prefs.listen), so a choice
 * made one night is still there the next.
 */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createAudioPlayer } from "expo-audio";
import { claimAudio, releaseAudio } from "./audio-bus";
import { useApp } from "./store";
import { juzAudioQueue, juzAyahRange, RECITERS } from "./khatm";

const Ctx = createContext(null);

export function KhatmAudioProvider({ children }) {
  const { listen, setListen } = useApp();
  const reciter = (listen && listen.reciter) || RECITERS[0].id;
  const speed = (listen && listen.speed) || 1;
  const recMeta = RECITERS.find(r => r.id === reciter) || RECITERS[0];

  const player = useRef(null);
  const sub = useRef(null);
  const juzRef = useRef(null);
  const idxRef = useRef(0);
  /* The live reciter/speed as refs, so playAt() stays one stable function for
     the bus and never closes over a stale voice. Kept in step with the store
     by the effects below, and set imperatively the instant a picker is used so
     a reload uses the new voice without waiting for a re-render. */
  const recRef = useRef(recMeta);
  const speedRef = useRef(speed);
  const playingRef = useRef(false);

  const [juz, setJuz] = useState(null);
  const [idx, setIdx] = useState(0);
  const [playing, setPlayingState] = useState(false);
  const [error, setError] = useState(false);

  const setPlaying = useCallback(v => { playingRef.current = v; setPlayingState(v); }, []);

  useEffect(() => { recRef.current = recMeta; }, [recMeta]);
  useEffect(() => { speedRef.current = speed; }, [speed]);

  const teardown = useCallback(() => {
    try { sub.current?.remove?.(); } catch {}
    sub.current = null;
    const p = player.current;
    player.current = null;
    /* Pause before remove(): remove() frees the handle but does not reliably
       silence a player mid-āyah, so without this one āyah plays under the next. */
    try { p?.pause?.(); } catch {}
    try { p?.remove?.(); } catch {}
  }, []);

  const stop = useCallback(() => {
    releaseAudio(stop);
    teardown();
    setPlaying(false);
  }, [teardown, setPlaying]);

  /* onStatus (auto-advance) needs playAt, which is defined after it; this ref
     breaks the cycle. */
  const playAtRef = useRef(() => {});

  const onStatus = useCallback(st => {
    if (!st) return;
    if (st.didJustFinish) { playAtRef.current(idxRef.current + 1); return; }
    /* Keep the button honest: a trailing status event must not leave it saying
       "playing" after a pause — the same correction live-audio and
       recordings-audio make. */
    if (st.playing) setPlaying(true);
    else if (st.isLoaded) setPlaying(false);
  }, [setPlaying]);

  const playAt = useCallback(i => {
    const j = juzRef.current;
    if (!j) return;
    const q = juzAudioQueue(j, recRef.current.id, recRef.current.bitrate);
    if (i < 0) i = 0;
    if (i >= q.length) { stop(); idxRef.current = 0; setIdx(0); return; }
    teardown();
    idxRef.current = i;
    setIdx(i);
    setError(false);
    claimAudio(stop);
    try {
      const p = createAudioPlayer({ uri: q[i] }, { updateInterval: 400, keepAudioSessionActive: true });
      player.current = p;
      try { p.shouldCorrectPitch = true; p.setPlaybackRate(speedRef.current); } catch {}
      sub.current = p.addListener("playbackStatusUpdate", onStatus);
      p.play();
      setPlaying(true);
    } catch {
      /* The file would not open — a reciter the CDN is missing, or no network.
         Say so on the screen; do not skip silently past the āyah. */
      setError(true);
      setPlaying(false);
      releaseAudio(stop);
    }
  }, [teardown, onStatus, stop, setPlaying]);

  useEffect(() => { playAtRef.current = playAt; }, [playAt]);
  /* The provider lives as long as the app; this only matters if it is ever
     unmounted (a full remount), when the slot must be handed back. */
  useEffect(() => () => { releaseAudio(stop); }, [stop]);

  /* Point the player at a juzʼ WITHOUT starting it — the screen calls this on
     open. Re-focusing the juzʼ already loaded is a no-op, so returning to the
     screen while it plays does not restart it. */
  const open = useCallback(j => {
    if (juzRef.current === j) return;
    teardown();
    releaseAudio(stop);
    juzRef.current = j;
    setJuz(j);
    idxRef.current = 0;
    setIdx(0);
    setPlaying(false);
    setError(false);
  }, [teardown, stop, setPlaying]);

  const toggle = useCallback(() => {
    if (playingRef.current) {
      try { player.current?.pause(); } catch {}
      setPlaying(false);
      return;
    }
    if (player.current) {
      claimAudio(stop);
      try { player.current.play(); setPlaying(true); } catch { setError(true); }
      return;
    }
    playAt(idxRef.current);
  }, [playAt, stop, setPlaying]);

  const next = useCallback(() => playAt(idxRef.current + 1), [playAt]);
  const prev = useCallback(() => playAt(idxRef.current - 1), [playAt]);

  /* Choose a reciter: remember it, update the live ref now, and — if something
     is playing — reopen the current āyah in the new voice so the change is
     heard at once. Paused? drop the loaded player so the next play uses it. */
  const pickReciter = useCallback(id => {
    setListen({ reciter: id });
    setError(false);
    recRef.current = RECITERS.find(r => r.id === id) || RECITERS[0];
    if (playingRef.current) playAt(idxRef.current);
    else teardown();
  }, [setListen, playAt, teardown]);

  const pickSpeed = useCallback(s => {
    setListen({ speed: s });
    speedRef.current = s;
    try { if (player.current) { player.current.shouldCorrectPitch = true; player.current.setPlaybackRate(s); } } catch {}
  }, [setListen]);

  const count = juz ? (() => { const r = juzAyahRange(juz); return r.endGlobal - r.startGlobal + 1; })() : 0;

  return (
    <Ctx.Provider value={{
      juz, idx, count, playing, error,
      reciter: recMeta.id, speed,
      open, toggle, next, prev, stop, pickReciter, pickSpeed,
    }}>
      {children}
    </Ctx.Provider>
  );
}

/* A dead context outside the provider, so a screen in a test harness that asks
   for this never throws — the same guarantee the other two players make. */
const SILENT = {
  juz: null, idx: 0, count: 0, playing: false, error: false,
  reciter: RECITERS[0].id, speed: 1,
  open() {}, toggle() {}, next() {}, prev() {}, stop() {}, pickReciter() {}, pickSpeed() {},
};
export function useKhatmAudio() {
  return useContext(Ctx) || SILENT;
}
