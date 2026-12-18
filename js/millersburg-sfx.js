/* ============================================================
   Millersburg sounds
   js/millersburg-sfx.js

   Small code-made sounds for the horde fight and the listening test:
   no files to download. October's voice lines are recordings, played by
   js/millersburg-fight.js.
   Uses the shared AudioContext from js/booha-sfx.js (which handles the
   iPad audio unlock and resume), or its own if that file is missing.
   Voices (sentences, questions, shared lines) are recordings played by
   js/millersburg.js, not here.
   ============================================================ */
(function () {
  'use strict';

  let own = null;
  let lastShot = 0;
  let noiseBuffer = null;

  function context() {
    const shared = window.BoohaSFX && typeof window.BoohaSFX.context === 'function' ? window.BoohaSFX.context() : null;
    if (shared) return shared;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!own) own = new AC();
    return own;
  }

  function ready() {
    const ctx = context();
    if (!ctx) return null;
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (_) {} }
    return ctx.state === 'closed' ? null : ctx;
  }

  function tone(freq, endFreq, ms, type, volume, delayMs) {
    const ctx = ready();
    if (!ctx) return;
    const t0 = ctx.currentTime + (delayMs || 0) / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + ms / 1000);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + ms / 1000 + 0.02);
  }

  function noise(ms, volume, lowpass) {
    const ctx = ready();
    if (!ctx) return;
    if (!noiseBuffer || noiseBuffer.sampleRate !== ctx.sampleRate) {
      noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass || 1800;
    const gain = ctx.createGain();
    const t0 = ctx.currentTime;
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + ms / 1000 + 0.02);
  }

  const sounds = {
    // October's zaps (Pass 7): short rising "pew-ip" sounds, each a little
    // higher or lower than the last; at most one every 90 ms so fast fire
    // does not get loud.
    shot() {
      const now = Date.now();
      if (now - lastShot < 90) return;
      lastShot = now;
      const k = 0.85 + Math.random() * 0.35;
      tone(1100 * k, 1750 * k, 60, 'sine', 0.045);
      tone(1650 * k, 2300 * k, 45, 'triangle', 0.018, 28);
    },
    hit() { tone(900 + Math.random() * 300, 600, 50, 'square', 0.022); noise(50, 0.05, 1600); },
    // A bright little pop when a scarecrow goes down.
    down() {
      const k = 0.9 + Math.random() * 0.25;
      tone(620 * k, 1240 * k, 90, 'triangle', 0.07);
      tone(1240 * k, 1860 * k, 70, 'sine', 0.035, 40);
      noise(70, 0.06, 2200);
      // the takedown thump and straw crunch under the sparkle
      tone(170 * k, 55, 170, 'sine', 0.09);
      noise(150, 0.07, 900);
    },
    // Booha: the meter is full, he arrives, he smashes, he leaves.
    boohaReady() { tone(784, 0, 160, 'triangle', 0.07); tone(1175, 0, 220, 'triangle', 0.07, 120); },
    summon() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f * 1.02, 160, 'triangle', 0.07, i * 55)); },
    smash() { tone(180 + Math.random() * 60, 620, 160, 'triangle', 0.09); noise(110, 0.08, 1200); tone(150, 50, 180, 'sine', 0.09); },
    helperGone() { tone(880, 330, 380, 'sine', 0.06); },
    wave() { tone(70, 55, 700, 'sawtooth', 0.06); noise(600, 0.05, 300); },
    // The shield breaks: a glassy crack and a soft whoosh outward.
    shield() { tone(1760, 440, 260, 'triangle', 0.08); tone(2640, 880, 180, 'sine', 0.04, 20); noise(260, 0.09, 3200); },
    // The big one walks in: a deep thud and a low rumble. It calls helpers: a short growl.
    boss() { tone(90, 45, 900, 'sawtooth', 0.08); noise(800, 0.07, 260); tone(60, 40, 600, 'sine', 0.1, 120); },
    call() { tone(150, 90, 320, 'sawtooth', 0.05); noise(250, 0.04, 400); },
    caught() { tone(392, 98, 700, 'square', 0.07); noise(300, 0.1, 500); },
    dawn() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0, 380, 'triangle', 0.09, i * 120)); },
    step() { tone(300, 240, 60, 'sine', 0.04); },
    // Listening test: a right answer zaps, its spark charges the meter;
    // a wrong one is a soft low bump (never harsh).
    zap() { tone(660, 1320, 120, 'triangle', 0.06); tone(990, 1980, 90, 'sine', 0.03, 40); },
    // One power pip lighting (n from 0): a note a step higher each time.
    pip(n) { const f = 523.25 * Math.pow(2, (2 * (n || 0)) / 12); tone(f, f * 1.01, 110, 'triangle', 0.06); },
    charge() { [784, 988, 1319].forEach((f, i) => tone(f, 0, 140, 'sine', 0.05, i * 55)); },
    miss() { tone(196, 147, 220, 'sine', 0.07); },
    // Call from a tap so iPads let sound start.
    unlock() { ready(); }
  };

  window.BoohaMillersburgSFX = sounds;
})();
