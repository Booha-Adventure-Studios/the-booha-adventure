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
  let ac = null, out = null, noise = null, hushed = false;

  function build(context) {
    ac = context;
    const limiter = ac.createDynamicsCompressor();
    limiter.threshold.value = -10; limiter.ratio.value = 12; limiter.knee.value = 6;
    limiter.attack.value = 0.003; limiter.release.value = 0.15;
    out = ac.createGain();
    out.gain.value = VOLUME;
    out.connect(limiter); limiter.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  // Call from inside a tap. Safe to call any number of times.
  function wake() {
    try {
      const shared = window.BoohaSFX;
      if (shared && typeof shared.unlock === 'function') shared.unlock();
      // A stuck context was replaced: play on the new one.
      if (shared && shared.check) shared.check();
      if (ac && shared && shared.context && shared.context() && shared.context() !== ac) ac = null;
      if (!ac) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        const found = (shared && shared.context && shared.context()) || (Ctor ? new Ctor() : null);
        if (!found) return;
        build(found);
      }
      if (ac.state !== 'running' && ac.state !== 'closed') {
        const p = ac.resume();
        if (p && p.catch) p.catch(() => {});
      }
    } catch (_) {}
  }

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
  }

  const SOUNDS = {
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

  function play(name, value) {
    if (hushed || !SOUNDS[name]) return false;
    wake();
    if (!ac || ac.state !== 'running') return false;      // never book a sound that would burst out later
    try { SOUNDS[name](value); return true; } catch (_) { return false; }
  }

  // For js/hub-sound.js: the same bells and wind, for its own sounds. Not
  // hushed by quiet(), which belongs to the check. The first tap on a page may
  // still be waking the audio up, so wait a moment for it, never longer.
  function voices(make) {
    wake();
    if (!ac) return false;
    const ring = () => { try { make({ bell, note, gust }); } catch (_) {} };
    if (ac.state === 'running') { ring(); return true; }
    const asked = Date.now();
    try { ac.resume().then(() => { if (ac.state === 'running' && Date.now() - asked < 250) ring(); }).catch(() => {}); } catch (_) {}
    return true;
  }

  function quiet(on) { hushed = !!on; }

  window.DailyCheckSound = { wake, play, voices, quiet, isQuiet: () => hushed, names: Object.keys(SOUNDS) };
})();
