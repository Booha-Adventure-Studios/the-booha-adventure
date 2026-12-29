/* ============================================================
   Sounds for Muenba's ghost ledger
   js/ui/muenba-fog-sfx.js   (muenba-profile.html)

   Spooky but soft, all made in code: wobbly ghost voices, glass orbs and
   little bells, with an echo so everything seems to come from the fog. Uses
   the shared context from js/booha-sfx.js, which the student's own tap
   unlocks, so nothing plays before the first tap. One switch turns all of it
   off, and the choice is kept on the device.
   ============================================================ */
(function () {
  'use strict';

  const KEY = 'booha_muenba_fog_sound';
  // E minor pentatonic: a little lonely, and any two notes sound right.
  const SCALE = [52, 55, 57, 59, 62, 64, 67, 69, 71, 74, 76, 79, 81, 83, 86, 88];
  const MAX_VOICES = 24;

  let on = true;
  try { on = localStorage.getItem(KEY) !== '0'; } catch (_) {}
  let ctx = null, bus = null, noiseBuffer = null, voices = 0;

  function ready() {
    if (!on || document.hidden) return null;
    const S = window.BoohaSFX;
    const c = S && typeof S.context === 'function' ? S.context() : null;
    if (!c || c.state !== 'running') return null;
    if (c !== ctx) {
      ctx = c;
      noiseBuffer = null;
      const level = c.createDynamicsCompressor();
      const echo = c.createDelay(1), again = c.createGain(), far = c.createBiquadFilter(), wet = c.createGain();
      bus = c.createGain();
      bus.gain.value = 0.55;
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
    fuzzle() { const f = 230 + Math.random() * 170; woo(f, f * 1.9, 0.75, 0.4, 0, 7); },
    // Polishes every sparkle until it runs away.
    glimmer() { [9, 11, 12, 14, 15].forEach((n, i) => bell(step(n) * 2, i * 0.065, 0.1)); },
    // Collects tiny noises.
    nibsy() { for (let i = 0; i < 7; i++) { const f = 500 + Math.random() * 1500; tone(f, f * (0.6 + Math.random()), 0.05, 'triangle', 0.26, i * 0.075); } },
    // Rings invisible bells at the worst possible moment.
    tinklet() { bell(1319, 0, 0.24); bell(1568, 0.16, 0.2); bell(1319, 0.62, 0.24); },
    // Turns in circles.
    twiddle() { [0, 1, 2, 3].forEach(i => { tone(420, 760, 0.12, 'sine', 0.28, i * 0.22); tone(760, 420, 0.12, 'sine', 0.28, i * 0.22 + 0.11); }); }
  };

  const sounds = {
    isOn: () => on,
    set(value) {
      on = !!value;
      try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (_) {}
      if (on) sounds.letter(4);
    },
    // A title letter: one ghost note with a breath of fog.
    letter(n) { const f = step(n + 4); woo(f * 0.84, f, 0.95, 0.34); noise(0.6, 0.05, 'bandpass', 500, 1300); },
    ghost(id) { (GHOSTS[id] || GHOSTS.fuzzle)(); },
    ghosts: Object.keys(GHOSTS),
    // Still hiding: a small giggle and a whoosh back into the fog.
    hide() { [0, 0.1, 0.2].forEach((d, i) => tone(720 - i * 70, 560 - i * 60, 0.08, 'sine', 0.26, d)); noise(0.45, 0.09, 'bandpass', 1500, 380, 0.24); },
    // Nuppi: a low, warm hum. Not a voice.
    nuppi() { [[196, 233], [220, 196], [196, 262]].forEach(([a, b], i) => { tone(a, b, 0.19, 'triangle', 0.36, i * 0.17); }); },
    // Orbs in the jar: glass, and more of it when there are more orbs.
    jar(count) {
      if (!count) { tone(330, 318, 0.35, 'triangle', 0.16); return; }
      const n = Math.min(9, 2 + Math.floor(count / 6));
      for (let i = 0; i < n; i++) bell(step(6 + Math.floor(Math.random() * 9)) * 2, i * 0.07, 0.11);
    },
    // A Jerk: a rude little raspberry.
    jerk() { tone(150, 88, 0.42, 'sawtooth', 0.42); tone(158, 80, 0.42, 'square', 0.18); noise(0.3, 0.07, 'bandpass', 800, 300); },
    torch() { tone(1500, 900, 0.025, 'square', 0.3); tone(700, 1100, 0.03, 'square', 0.26, 0.06); },
    file() { noise(0.2, 0.28, 'bandpass', 900, 2400); tone(210, 260, 0.12, 'triangle', 0.26, 0.05); },
    word(n) { bell(step(8 + n % 6), 0, 0.2); }
  };

  window.MuenbaFogSFX = sounds;
})();
