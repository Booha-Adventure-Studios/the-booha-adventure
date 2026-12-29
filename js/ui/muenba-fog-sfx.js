/* ============================================================
   Sounds for Muenba's ghost ledger
   js/ui/muenba-fog-sfx.js   (muenba-profile.html)

   Spooky but soft, all made in code: wobbly ghost voices, glass orbs and
   little bells, with an echo so everything seems to come from the fog. Uses
   the shared context from js/booha-sfx.js, which the student's own tap
   unlocks, so nothing plays before the first tap. One switch turns all of it
   off, and the choice is kept on the device.

   Taps are silent (js/ui/sound-day.js): these pages are open in class. The
   big show() plays on the day's first tap; the rest has to be earned.
   ============================================================ */
(function () {
  'use strict';

  const KEY = 'booha_muenba_fog_sound';
  // E minor pentatonic: a little lonely, and any two notes sound right.
  const SCALE = [52, 55, 57, 59, 62, 64, 67, 69, 71, 74, 76, 79, 81, 83, 86, 88];
  const MAX_VOICES = 220;   // a whole show is planned at once

  let on = true;
  try { on = localStorage.getItem(KEY) !== '0'; } catch (_) {}
  const volume = window.BoohaSoundDay.fader(0.55);
  let ctx = null, bus = null, noiseBuffer = null, voices = 0;

  function ready() {
    if (!on || document.hidden) return null;
    const c = volume.context();   // live, or drawn into a file for Safari on a Mac
    if (!c) return null;
    if (c !== ctx) {
      ctx = c;
      voices = 0;
      noiseBuffer = null;
      const level = c.createDynamicsCompressor();
      const echo = c.createDelay(1), again = c.createGain(), far = c.createBiquadFilter(), wet = c.createGain();
      bus = c.createGain();
      volume.attach(c, bus);
      echo.delayTime.value = 0.27;
      again.gain.value = 0.34;
      far.type = 'lowpass';
      far.frequency.value = 1900;
      wet.gain.value = 0.4;
      bus.connect(level);
      bus.connect(echo);
      echo.connect(far);
      far.connect(again);
      again.connect(echo);
      far.connect(wet);
      wet.connect(level);
      level.connect(c.destination);
    }
    return c;
  }
  const hz = note => 440 * Math.pow(2, (note - 69) / 12);
  const step = n => hz(SCALE[((n % SCALE.length) + SCALE.length) % SCALE.length]);

  function voice(c, first, last, t, seconds, volume, attack, extra) {
    if (voices >= MAX_VOICES) return;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + Math.min(attack, seconds / 2));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    last.connect(gain);
    gain.connect(bus);
    voices++;
    first.onended = () => { voices--; gain.disconnect(); };
    [first].concat(extra || []).forEach(node => { node.start(t); node.stop(t + seconds + 0.03); });
  }
  function tone(from, to, seconds, type, volume, delay) {
    const c = ready();
    if (!c) return;
    const t = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
    voice(c, osc, osc, t, seconds, volume, 0.012);
  }
  // A ghost's voice: slides to its note and wobbles there, "wooOOoo".
  function woo(from, to, seconds, volume, delay, wobble) {
    const c = ready();
    if (!c) return;
    const t = c.currentTime + (delay || 0);
    const osc = c.createOscillator(), lfo = c.createOscillator(), depth = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + seconds * 0.4);
    osc.frequency.exponentialRampToValueAtTime(from * 0.94, t + seconds);
    lfo.frequency.value = wobble || 6;
    depth.gain.value = to * 0.022;
    lfo.connect(depth);
    depth.connect(osc.frequency);
    voice(c, osc, osc, t, seconds, volume, 0.09, [lfo]);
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
    voice(c, src, filter, t, seconds, volume, 0.03);
  }
  const bell = (f, delay, volume) => { tone(f, f, 0.9, 'sine', volume, delay); tone(f * 2.76, f * 2.76, 0.35, 'sine', volume * 0.35, delay); };

  // Each ghost sounds like its own line in js/muenba-data.js.
  const GHOSTS = {
    // Practices a different scare every time.
    fuzzle(d) { const f = 230 + Math.random() * 170; woo(f, f * 1.9, 0.75, 0.4, d, 7); },
    // Polishes every sparkle until it runs away.
    glimmer(d) { [9, 11, 12, 14, 15].forEach((n, i) => bell(step(n) * 2, d + i * 0.065, 0.1)); },
    // Collects tiny noises.
    nibsy(d) { for (let i = 0; i < 7; i++) { const f = 500 + Math.random() * 1500; tone(f, f * (0.6 + Math.random()), 0.05, 'triangle', 0.26, d + i * 0.075); } },
    // Rings invisible bells at the worst possible moment.
    tinklet(d) { bell(1319, d, 0.24); bell(1568, d + 0.16, 0.2); bell(1319, d + 0.62, 0.24); },
    // Turns in circles.
    twiddle(d) { [0, 1, 2, 3].forEach(i => { tone(420, 760, 0.12, 'sine', 0.28, d + i * 0.22); tone(760, 420, 0.12, 'sine', 0.28, d + i * 0.22 + 0.11); }); }
  };

  // A title letter: one ghost note with a breath of fog.
  function letter(n, d) { const f = step(n + 4); woo(f * 0.84, f, 0.95, 0.3, d); noise(0.6, 0.05, 'bandpass', 500, 1300, d); }
  // Nuppi: a low, warm hum. Not a voice.
  function nuppi(d) { [[196, 233], [220, 196], [196, 262]].forEach(([a, b], i) => { tone(a, b, 0.19, 'triangle', 0.36, d + i * 0.17); }); }
  // A Jerk: a rude little raspberry.
  function jerk(d) { tone(150, 88, 0.42, 'sawtooth', 0.42, d); tone(158, 80, 0.42, 'square', 0.18, d); noise(0.3, 0.07, 'bandpass', 800, 300, d); }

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
    ghosts: Object.keys(GHOSTS),
    // The fog rolls in: ghost notes, all five ghosts one by one, Nuppi, a jar
    // of orbs, and one rude Jerk who spoils the ending. About nine seconds.
    show() {
      if (!ready()) return;
      volume.show(9.6);
      noise(4.6, 0.16, 'bandpass', 260, 820);
      noise(4.6, 0.13, 'bandpass', 820, 240, 4.4);
      [0, 3, 2, 5].forEach((n, i) => letter(n, 0.25 + i * 0.42));
      sounds.ghosts.forEach((id, i) => GHOSTS[id](2.2 + i * 0.9));
      nuppi(6.7);
      for (let i = 0; i < 9; i++) bell(step(6 + i) * 2, 7.25 + i * 0.07, 0.11);
      jerk(8.2);
      bell(1319, 8.9, 0.22);
    }
  };

  window.MuenbaFogSFX = sounds;
})();
