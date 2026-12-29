/* ============================================================
   Sounds for the arcade's prize counter
   js/ui/arcade-counter-sfx.js   (arcade-profile.html)

   Old arcade machine sounds, all made in code: square-wave blips, a coin,
   neon buzzing, the claw's motor and a popping capsule. Uses the shared
   context from js/booha-sfx.js, which the student's own tap unlocks, so
   nothing plays before the first tap. One switch turns all of it off, and
   the choice is kept on the device.

   Taps are silent (js/ui/sound-day.js): these pages are open in class. The
   big show() plays on the day's first tap; the rest has to be earned.
   ============================================================ */
(function () {
  'use strict';

  const KEY = 'booha_arcade_counter_sound';
  // C major pentatonic: any two notes sound right together.
  const SCALE = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96];
  const MAX_VOICES = 220;   // a whole show is planned at once

  let on = true;
  try { on = localStorage.getItem(KEY) !== '0'; } catch (_) {}
  const volume = window.BoohaSoundDay.fader(0.5);
  let ctx = null, bus = null, noiseBuffer = null, voices = 0;

  function ready() {
    if (!on || document.hidden) return null;
    const c = volume.context();   // live, or drawn into a file for Safari on a Mac
    if (!c) return null;
    if (c !== ctx) {
      ctx = c;
      voices = 0;
      noiseBuffer = null;
      // Square waves are harsh on a small speaker: take the edge off all of it.
      const soft = c.createBiquadFilter(), level = c.createDynamicsCompressor();
      soft.type = 'lowpass';
      soft.frequency.value = 5200;
      bus = c.createGain();
      volume.attach(c, bus);
      bus.connect(soft);
      soft.connect(level);
      level.connect(c.destination);
    }
    return c;
  }
  const hz = note => 440 * Math.pow(2, (note - 69) / 12);
  const step = n => SCALE[((n % SCALE.length) + SCALE.length) % SCALE.length];

  function voice(c, source, t, seconds, volume) {
    if (voices >= MAX_VOICES) return;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.012, seconds / 4));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    source.last.connect(gain);
    gain.connect(bus);
    voices++;
    source.first.onended = () => { voices--; gain.disconnect(); };
    source.first.start(t);
    source.first.stop(t + seconds + 0.02);
  }
  function tone(from, to, seconds, type, volume, delay) {
    const c = ready();
    if (!c) return;
    const t = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
    voice(c, { first: osc, last: osc }, t, seconds, volume);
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
    const src = c.createBufferSource(), filter = c.createBiquadFilter();
    src.buffer = noiseBuffer;
    src.loop = true;
    filter.type = type;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + seconds);
    src.connect(filter);
    voice(c, { first: src, last: filter }, t, seconds, volume);
  }
  const blip = (n, delay, seconds, volume) => { const f = hz(step(n)); tone(f, f, seconds || 0.11, 'square', volume || 0.13, delay); };

  // A neon tube: its note with a little electric buzz under it.
  function neon(n, delay) { const f = hz(step(n)); blip(n, delay, 0.3, 0.14); tone(f * 2, f * 2.01, 0.22, 'triangle', 0.09, delay + 0.03); noise(0.08, 0.05, 'highpass', 3000, 4200, delay); }
  function coin(delay) { const d = delay || 0; tone(988, 988, 0.07, 'square', 0.13, d); tone(1319, 1319, 0.34, 'square', 0.13, d + 0.07); }
  // The claw: the motor along, down, and back up.
  function motor(seconds, delay, up) { tone(up ? 96 : 122, up ? 150 : 104, seconds, 'sawtooth', 0.12, delay); noise(seconds, 0.05, 'bandpass', 500, up ? 900 : 420, delay); }
  // The capsule: a pop, then a sparkle.
  function pop(delay) { const d = delay || 0; tone(280, 1100, 0.09, 'sine', 0.4, d); [7, 9, 10, 12].forEach((n, i) => blip(n, d + 0.09 + i * 0.055, 0.12, 0.1)); }
  function prize(delay) { const d = delay || 0; [5, 7, 8, 10, 8, 10, 12].forEach((n, i) => blip(n, d + i * 0.075, i === 6 ? 0.42 : 0.1, 0.13)); tone(1568, 2093, 0.6, 'triangle', 0.09, d + 0.45); }

  const TUNE = [5, 7, 8, 10, 8, 7, 5, 3, 5, 7, 8, 10, 12, 10, 8, 10, 12, 10, 8, 7, 8, 10, 8, 5, 7, 8, 10, 12, 13, 12, 10, 12];
  const BASS = [0, 3, 1, 4, 0, 3, 4, 5];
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
    coin, motor, pop, prize,
    grab() { tone(190, 70, 0.1, 'square', 0.18); noise(0.05, 0.2, 'highpass', 1800, 2600); },
    // The arcade switches on: hum, six neon letters, two coins, every machine
    // playing at once, and a prize. About nine seconds.
    show() {
      if (!ready()) return;
      volume.show(9);
      noise(0.9, 0.09, 'bandpass', 160, 2400);
      tone(55, 110, 1.6, 'sawtooth', 0.09);
      for (let i = 0; i < 6; i++) neon(i * 2, 0.35 + i * 0.22);
      coin(1.8);
      coin(2.1);
      TUNE.forEach((n, i) => {
        const t = 2.6 + i * 0.14;
        blip(n, t, 0.12, 0.11);
        if (i % 4 === 0) { const f = hz(step(BASS[i / 4])) / 2; tone(f, f, 0.34, 'triangle', 0.34, t); }
        if (i % 2) noise(0.04, 0.07, 'highpass', 3200, 4200, t);
        if (i % 8 === 6) blip(n + 3, t + 0.07, 0.06, 0.07);
      });
      motor(0.5, 6.9, true);
      pop(7.35);
      prize(7.75);
    }
  };

  window.ArcadeCounterSFX = sounds;
})();
