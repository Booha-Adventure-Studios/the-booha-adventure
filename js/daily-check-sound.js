/* Daily Check: every sound effect, made in code (no audio files).

   daily-check.js says what happened: DailyCheckSound.play('turn'). This file
   decides what that sounds like. Soft bells and a little wind, so it belongs in
   the forest. The English voice is not here: it is the lesson, and it plays
   from the recordings.

   Uses the app's shared AudioContext (js/booha-sfx.js), so an iPad that was
   interrupted by a call wakes this up too.
   quiet(true) turns every effect off. That is what "Booha is angry" does. */
(function () {
  'use strict';

  const VOLUME = 0.9;
  let ac = null, live = null, hushed = false;

  function build(context) {
    const ac = context;
    let stopAt = 0;
    const limiter = ac.createDynamicsCompressor();
    limiter.threshold.value = -10; limiter.ratio.value = 12; limiter.knee.value = 6;
    limiter.attack.value = 0.003; limiter.release.value = 0.15;
    const out = ac.createGain();
    out.gain.value = VOLUME;
    out.connect(limiter); limiter.connect(ac.destination);
    const noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // A bell: the note, and a quieter one high above it that fades first.
    function bell(f, at, level, len) {
      const t = ac.currentTime + 0.01 + at;
      [[1, level, len], [2.76, level * 0.28, len * 0.45]].forEach(([ratio, peak, dur]) => {
        const osc = ac.createOscillator(), g = ac.createGain();
        osc.type = 'sine';
        osc.frequency.value = f * ratio;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g); g.connect(out);
        osc.start(t); osc.stop(t + dur + 0.03);
        stopAt = Math.max(stopAt, t + dur + 0.03);
      });
    }
    // A plain note that can slide: thuds, wobbles and growls.
    function note(type, from, to, at, level, len) {
      const t = ac.currentTime + 0.01 + at;
      const osc = ac.createOscillator(), g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + len);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(level, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(g); g.connect(out);
      osc.start(t); osc.stop(t + len + 0.03);
      stopAt = Math.max(stopAt, t + len + 0.03);
    }
    // Wind.
    function gust(from, to, at, level, len) {
      const t = ac.currentTime + 0.01 + at;
      const src = ac.createBufferSource(), band = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = noise; src.loop = true;
      band.type = 'bandpass'; band.Q.value = 1.1;
      band.frequency.setValueAtTime(from, t);
      band.frequency.exponentialRampToValueAtTime(to, t + len);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(level, t + len * 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      src.connect(band); band.connect(g); g.connect(out);
      src.start(t); src.stop(t + len + 0.03);
      stopAt = Math.max(stopAt, t + len + 0.03);
    }

    return { bell, note, gust, duration: () => stopAt };
  }

  // Call from inside a tap. Safe to call any number of times.
  function wake() {
    try {
      const shared = window.BoohaSFX;
      if (shared?.filesOnly?.()) { shared.prime(); return; }
      if (shared && typeof shared.unlock === 'function') shared.unlock();
      // A stuck context was replaced: play on the new one.
      if (shared && shared.check) shared.check();
      if (ac && shared && shared.context && shared.context() && shared.context() !== ac) ac = null;
      if (!ac) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        const found = (shared && shared.context && shared.context()) || (Ctor ? new Ctor() : null);
        if (!found) return;
        ac = found;
        live = build(found);
      }
      if (ac.state !== 'running' && ac.state !== 'closed') {
        const p = ac.resume();
        if (p && p.catch) p.catch(() => {});
      }
    } catch (_) {}
  }

  function sounds({ bell, note, gust }) {
    return {
      tap()     { bell(660, 0, 0.12, 0.22); },
      section() { gust(400, 1800, 0, 0.12, 0.5); [392, 523, 659].forEach((f, i) => bell(f, i * 0.07, 0.13, 0.6)); },
      turn()    { gust(700, 2600, 0, 0.09, 0.22); bell(784, 0.02, 0.17, 0.4); },
      count(n)  { bell([0, 659, 587, 523][n] || 523, 0, 0.12, 0.2); },        // 3, 2, 1: stepping down
      go()      { bell(1047, 0, 0.13, 0.5); },
      ready()   { bell(784, 0, 0.13, 0.5); bell(1175, 0.08, 0.12, 0.7); },
      open()    { bell(988, 0, 0.09, 0.3); },
      warn()    { note('triangle', 210, 150, 0, 0.13, 0.16); },
      angry()   { note('sawtooth', 96, 41, 0, 0.2, 0.9); note('sine', 70, 34, 0.05, 0.5, 1.1); gust(900, 120, 0, 0.35, 1.1); },
      right(n)  { const up = Math.pow(2, Math.min(8, n || 0) / 12); [659, 880, 1109].forEach((f, i) => bell(f * up, i * 0.06, 0.14, 0.5)); },
      wrong()   { note('triangle', 233, 165, 0, 0.13, 0.28); },
      finish()  { gust(300, 2400, 0, 0.16, 0.9); [523, 659, 784, 1047, 1319].forEach((f, i) => bell(f, 0.12 + i * 0.1, 0.15, i === 4 ? 1.8 : 0.9)); }
    };
  }

  const files = new Map(), readyFiles = new Map();
  let rendering = Promise.resolve();
  const names = Object.keys(sounds({}));
  const usesFiles = () => !!window.BoohaSFX?.filesOnly?.();

  function file(key, make) {
    if (!files.has(key)) {
      const pending = rendering.then(async () => {
        const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        const context = new Offline(1, 3 * 32000, 32000);
        const kit = build(context);
        make(kit);
        const buffer = await context.startRendering();
        const length = Math.min(buffer.length, Math.ceil((kit.duration() + 0.03) * buffer.sampleRate));
        return window.BoohaSFX.toFile({
          length, numberOfChannels: buffer.numberOfChannels, sampleRate: buffer.sampleRate,
          getChannelData: channel => buffer.getChannelData(channel).subarray(0, length),
        });
      });
      rendering = pending.catch(() => {});
      files.set(key, pending);
      pending.then(url => readyFiles.set(key, url), error => {
        files.delete(key);
        console.warn('[daily-check-sound] Could not render sound:', key, error);
      });
    }
    return files.get(key);
  }

  function prepare(key, make) {
    if (usesFiles()) file(key, make).catch(() => {});
  }

  function playRendered(key, make, allowed) {
    // A prepared file can start directly in the trusted click handler.
    const ready = readyFiles.get(key);
    if (ready && allowed()) { window.BoohaSFX.playFile(ready); return true; }
    const asked = Date.now();
    file(key, make).then(url => {
      if (allowed() && Date.now() - asked < 400) window.BoohaSFX.playFile(url);
    }).catch(() => {});
    return true;
  }

  function play(name, value) {
    if (hushed || !names.includes(name)) return false;
    const normalized = name === 'right' ? Math.max(0, Math.min(8, Math.floor(Number(value) || 0)))
      : name === 'count' ? Math.max(0, Math.min(3, Math.floor(Number(value) || 0))) : undefined;
    const make = kit => sounds(kit)[name](normalized);
    if (usesFiles()) return playRendered(`check:${name}:${normalized}`, make, () => !hushed);
    wake();
    if (!ac || ac.state !== 'running' || !live) return false;
    try { make(live); return true; } catch (_) { return false; }
  }

  // The Hub uses these same instruments, independently of the check's hush.
  function voices(make, key) {
    if (usesFiles()) return playRendered(key, make, () => true);
    wake();
    if (!ac || !live) return false;
    const ring = () => { try { make(live); } catch (_) {} };
    if (ac.state === 'running') { ring(); return true; }
    const asked = Date.now();
    try { ac.resume().then(() => { if (ac.state === 'running' && Date.now() - asked < 250) ring(); }).catch(() => {}); } catch (_) {}
    return true;
  }

  // Prepare each finite sound variant before the first tap.
  function prepareCheck() {
    names.forEach(name => {
      const values = name === 'right' ? Array.from({ length: 9 }, (_, i) => i)
        : name === 'count' ? [0, 1, 2, 3] : [undefined];
      values.forEach(value => prepare(`check:${name}:${value}`, kit => sounds(kit)[name](value)));
    });
  }

  function quiet(on) { hushed = !!on; }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', prepareCheck, { once: true });
  else prepareCheck();

  window.DailyCheckSound = { wake, play, voices, quiet, isQuiet: () => hushed, prepare, prepareCheck, names };
})();
