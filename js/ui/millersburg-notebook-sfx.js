/* ============================================================
   Sounds for October's notebook page
   js/ui/millersburg-notebook-sfx.js

   Everything is made in code: a plucked banjo string (Karplus-Strong), a
   rubber stamp, paper, straw, and crickets behind it all. Uses the shared
   context from js/booha-sfx.js, which the student's own tap unlocks, so
   nothing plays before the first tap. One switch turns all of it off, and
   the choice is kept on the device.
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
  let cricketTimer = null;
  let ducked = false;
  const strings = new Map();
  const MAX_PLUCKS = 14;
  let plucks = 0;

  function ready() {
    if (!on || document.hidden) return null;
    const S = window.BoohaSFX;
    const c = S && typeof S.context === 'function' ? S.context() : null;
    if (!c || c.state !== 'running') return null;
    if (c !== ctx) {
      ctx = c;
      strings.clear();
      noiseBuffer = null;
      const soft = c.createDynamicsCompressor();
      bus = c.createGain();
      bus.gain.value = 0.6;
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
    filter.type = type;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + seconds);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.03, seconds / 3));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    src.onended = () => gain.disconnect();
    src.start(t, Math.random() * 0.4);
    src.stop(t + seconds + 0.02);
  }

  /* Crickets: two of them, a few soft chirps every second or two. */
  function chirp() {
    if (ducked || !ready()) return;
    const pitch = Math.random() < 0.5 ? 4100 : 4550;
    const count = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) tone(pitch, pitch * 1.015, 0.045, 'sine', 0.018, i * 0.075);
  }
  function crickets() {
    if (cricketTimer || !on) return;
    cricketTimer = setInterval(() => { if (Math.random() < 0.7) chirp(); }, 1500);
  }
  function hush() {
    clearInterval(cricketTimer);
    cricketTimer = null;
  }

  const sounds = {
    isOn: () => on,
    set(value) {
      on = !!value;
      try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (_) {}
      if (on) { crickets(); pluck(5); pluck(9, 0.09); } else hush();
    },
    crickets,
    // Quiet while one of October's recordings plays.
    duck(value) { ducked = !!value; },
    pluck,
    // A quick roll up the strings.
    roll(from, count, gap) { for (let i = 0; i < count; i++) pluck((from || 0) + i, i * (gap || 0.06), 0.34); },
    stamp() { tone(150, 48, 0.2, 'sine', 0.75); noise(0.09, 0.4, 'lowpass', 1500, 300); },
    paper() { noise(0.24, 0.16, 'bandpass', 900, 3800); },
    straw() { [0, 0.05, 0.11].forEach(d => noise(0.07, 0.2, 'highpass', 2400, 3400, d)); tone(210, 120, 0.12, 'triangle', 0.25); },
    // October talking: a few friendly blips, not a voice.
    talk() { [0, 0.07, 0.15, 0.21].forEach(d => { const f = 330 + Math.random() * 150; tone(f, f * 1.12, 0.055, 'triangle', 0.16, d); }); },
    tick(step) { tone(700 + (step || 0) * 35, 900 + (step || 0) * 35, 0.035, 'triangle', 0.13); },
    medal() { [5, 7, 9, 10, 12].forEach((n, i) => pluck(n, i * 0.08, 0.42)); tone(1568, 1580, 0.7, 'sine', 0.12, 0.42); tone(2349, 2360, 0.6, 'sine', 0.07, 0.48); },
    got() { pluck(7, 0, 0.4); pluck(10, 0.09, 0.42); }
  };

  window.MillersburgNotebookSFX = sounds;
})();
