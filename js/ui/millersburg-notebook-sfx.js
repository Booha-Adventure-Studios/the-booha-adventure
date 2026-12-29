/* ============================================================
   Sounds for October's notebook page
   js/ui/millersburg-notebook-sfx.js

   Everything is made in code: a plucked banjo string (Karplus-Strong), a
   rubber stamp, and a farm at night: crickets, frogs, an owl and the wind. Uses
   the shared context from js/booha-sfx.js, which the student's own tap unlocks, so
   nothing plays before the first tap. One switch turns all of it off, and
   the choice is kept on the device.

   Taps are silent (js/ui/sound-day.js): these pages are open in class. The
   big show() plays on the day's first tap; the rest has to be earned.
   ============================================================ */
(function () {
  'use strict';

  const KEY = 'booha_mb_notebook_sound';
  // G major pentatonic, low to high: any two notes sound right together.
  const SCALE = [55, 57, 59, 62, 64, 67, 69, 71, 74, 76, 79, 81, 83, 86, 88];

  let on = true;
  try { on = localStorage.getItem(KEY) !== '0'; } catch (_) {}
  let ctx = null;
  let bus = null;
  let noiseBuffer = null;
  const volume = window.BoohaSoundDay.fader(0.4);
  const strings = new Map();
  const MAX_PLUCKS = 80;   // a whole show is planned at once
  let plucks = 0;

  function ready() {
    if (!on || document.hidden) return null;
    const c = volume.context();   // live, or drawn into a file for Safari on a Mac
    if (!c) return null;
    if (c !== ctx) {
      ctx = c;
      plucks = 0;
      strings.clear();
      noiseBuffer = null;
      const soft = c.createDynamicsCompressor();
      bus = c.createGain();
      volume.attach(c, bus);
      bus.connect(soft);
      soft.connect(c.destination);
    }
    return c;
  }

  const hz = note => 440 * Math.pow(2, (note - 69) / 12);

  // One plucked string, worked out once per note and then reused.
  function stringFor(c, note) {
    if (strings.has(note)) return strings.get(note);
    const rate = c.sampleRate;
    const period = Math.max(2, Math.round(rate / hz(note)));
    const buffer = c.createBuffer(1, Math.floor(rate * 0.9), rate);
    const d = buffer.getChannelData(0);
    for (let i = 0; i < period; i++) d[i] = Math.random() * 2 - 1;
    for (let i = period; i < d.length; i++) d[i] = (d[i - period] + d[i - period + 1]) * 0.4965;
    const fade = Math.floor(rate * 0.08);
    for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade;
    strings.set(note, buffer);
    return buffer;
  }

  function pluck(step, delay, volume) {
    const c = ready();
    if (!c || plucks >= MAX_PLUCKS) return;
    const note = SCALE[((step % SCALE.length) + SCALE.length) % SCALE.length];
    const src = c.createBufferSource();
    const gain = c.createGain();
    const bright = c.createBiquadFilter();
    src.buffer = stringFor(c, note);
    bright.type = 'highpass';
    bright.frequency.value = 180;
    gain.gain.value = volume || 0.4;
    src.connect(bright);
    bright.connect(gain);
    gain.connect(bus);
    plucks++;
    src.onended = () => { plucks--; gain.disconnect(); };
    src.start(c.currentTime + (delay || 0));
  }

  function tone(from, to, seconds, type, volume, delay) {
    const c = ready();
    if (!c) return;
    const t = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(gain);
    gain.connect(bus);
    osc.onended = () => gain.disconnect();
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  function noise(seconds, volume, type, from, to, delay) {
    const c = ready();
    if (!c) return;
    if (!noiseBuffer) {
      noiseBuffer = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = noiseBuffer.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = c.currentTime + (delay || 0);
    const src = c.createBufferSource();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    src.buffer = noiseBuffer;
    src.loop = true;
    filter.type = type;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + seconds);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + (seconds > 1 ? seconds / 2 : Math.min(0.03, seconds / 3)));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    src.onended = () => gain.disconnect();
    src.start(t, Math.random() * 0.4);
    src.stop(t + seconds + 0.02);
  }

  /* A farm at night. */
  function cricket(pitch, delay) { for (let i = 0; i < 4; i++) tone(pitch, pitch * 1.015, 0.045, 'sine', 0.05, delay + i * 0.07); }
  function frog(pitch, delay) { [0, 0.24].forEach((d, k) => { for (let i = 0; i < 6; i++) tone(pitch * (1 + k * 0.35), pitch * (0.92 + k * 0.4), 0.032, 'square', 0.15, delay + d + i * 0.034); }); }
  function owl(delay) { [[0, 0.32], [0.52, 0.16], [0.74, 0.5]].forEach(([d, len]) => { tone(372, 338, len, 'sine', 0.3, delay + d); tone(744, 676, len, 'sine', 0.04, delay + d); }); }

  const TUNE = [2, 4, 5, 7, 5, 4, 5, 9, 7, 5, 4, 2, 4, 5, 7, 10, 9, 7, 5, 7, 4, 5, 2, 2];
  const sounds = {
    isOn: () => on,
    awake: () => on && !document.hidden && volume.awake(),
    set(value) {
      on = !!value;
      volume.power(on);
      try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (_) {}
    },
    // Quiet while a medal or a recording speaks.
    duck: value => volume.duck(value),
    TUNE,
    pluck,
    // A quick roll up the strings.
    roll(from, count, gap) { for (let i = 0; i < count; i++) pluck((from || 0) + i, i * (gap || 0.06), 0.34); },
    stamp() { tone(150, 48, 0.2, 'sine', 0.75); noise(0.09, 0.4, 'lowpass', 1500, 300); },
    tick(step) { tone(700 + (step || 0) * 35, 900 + (step || 0) * 35, 0.035, 'triangle', 0.13); },
    medal() { [5, 7, 9, 10, 12].forEach((n, i) => pluck(n, i * 0.08, 0.42)); tone(1568, 1580, 0.7, 'sine', 0.12, 0.42); tone(2349, 2360, 0.6, 'sine', 0.07, 0.48); },
    // Night falls on the farm, then October picks a tune: a longer one for
    // every sunrise the student has lasted to. Eight to ten seconds.
    show(suns) {
      if (!ready()) return;
      const notes = Math.max(16, Math.min(TUNE.length, 16 + (Number(suns) || 0)));
      const ends = 4.2 + notes * 0.21;
      volume.show(ends + 1);
      noise(4.6, 0.12, 'bandpass', 260, 620);
      noise(4.6, 0.1, 'bandpass', 620, 240, 3.9);
      [4100, 4550, 4320, 4780].forEach((pitch, k) => { for (let t = 0.1 + k * 0.33; t < ends; t += 0.85 + k * 0.17) cricket(pitch, t); });
      owl(0.9);
      [[118, 1.5], [92, 2.5], [138, 3.1], [92, 3.7]].forEach(([pitch, t]) => frog(pitch, t));
      for (let i = 0; i < notes; i++) {
        pluck(TUNE[i], 4.2 + i * 0.21, 0.5);
        if (i % 4 === 0) pluck([0, 3, 1, 3, 0, 1][i / 4], 4.2 + i * 0.21, 0.4);
      }
      [0, 2, 5, 7, 10].forEach((n, i) => pluck(n, ends + 0.1 + i * 0.05, 0.42));
    }
  };

  window.MillersburgNotebookSFX = sounds;
})();
