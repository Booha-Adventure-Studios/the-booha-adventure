/* ============================================================
   Sounds for Marietta's memory garden
   js/ui/grimmerglen-garden-sfx.js   (grimmerglen-profile.html)

   A music box, a little harp and Marietta's squeaks, all made in code. Uses
   the shared context from js/booha-sfx.js, which the student's own tap
   unlocks, so nothing plays before the first tap. One switch turns all of it
   off, and the choice is kept on the device.
   ============================================================ */
(function () {
  'use strict';

  const KEY = 'booha_grimmerglen_garden_sound';
  // F major pentatonic: warm, and any two notes sound right together.
  const SCALE = [65, 67, 69, 72, 74, 77, 79, 81, 84, 86, 89, 91, 93, 96, 98, 101];
  const MAX_VOICES = 26;

  let on = true;
  try { on = localStorage.getItem(KEY) !== '0'; } catch (_) {}
  let ctx = null, bus = null, voices = 0;

  function ready() {
    if (!on || document.hidden) return null;
    const S = window.BoohaSFX;
    const c = S && typeof S.context === 'function' ? S.context() : null;
    if (!c || c.state !== 'running') return null;
    if (c !== ctx) {
      ctx = c;
      const level = c.createDynamicsCompressor(), room = c.createDelay(1), again = c.createGain(), wet = c.createGain();
      bus = c.createGain();
      bus.gain.value = 0.55;
      room.delayTime.value = 0.16;
      again.gain.value = 0.22;
      wet.gain.value = 0.25;
      bus.connect(level);
      bus.connect(room);
      room.connect(again);
      again.connect(room);
      room.connect(wet);
      wet.connect(level);
      level.connect(c.destination);
    }
    return c;
  }
  const hz = note => 440 * Math.pow(2, (note - 69) / 12);
  const step = n => hz(SCALE[((n % SCALE.length) + SCALE.length) % SCALE.length]);

  function tone(from, to, seconds, type, volume, delay, attack) {
    const c = ready();
    if (!c || voices >= MAX_VOICES) return;
    const t = c.currentTime + (delay || 0);
    const osc = c.createOscillator(), gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + Math.min(attack || 0.006, seconds / 3));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(gain);
    gain.connect(bus);
    voices++;
    osc.onended = () => { voices--; gain.disconnect(); };
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }
  // One tooth of the music box: a clear note with a tiny metal "tink" on top.
  function box(n, delay, volume) {
    const f = step(n), v = volume || 0.26;
    tone(f, f, 0.95, 'sine', v, delay);
    tone(f * 4, f * 4, 0.16, 'sine', v * 0.3, delay);
  }
  const harp = (n, delay, volume) => { const f = step(n); tone(f, f, 0.6, 'triangle', volume || 0.2, delay); };

  const sounds = {
    isOn: () => on,
    set(value) {
      on = !!value;
      try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (_) {}
      if (on) sounds.letter(4);
    },
    letter(n) { box(n + 3); box(n + 5, 0.09, 0.12); },
    // One flower. Slide across the garden and it plays like a harp.
    flower(n, delay) { harp(n % 16, delay, 0.5); },
    // Marietta: two or three happy squeaks. Not a voice.
    squeak() { [[1150, 1650], [1350, 1900], [1100, 1500]].forEach(([a, b], i) => tone(a, b, 0.09, 'sine', 0.2, i * 0.11, 0.02)); },
    // A word she lost: it wobbles away.
    wibble() { [520, 440, 520, 400].forEach((f, i) => tone(f, f * (i % 2 ? 1.25 : 0.8), 0.15, 'triangle', 0.26, i * 0.13, 0.03)); },
    // The real word comes back.
    found() { [4, 6, 8, 10].forEach((n, i) => box(n, i * 0.085, 0.24)); },
    jar(count) {
      if (!count) { tone(420, 400, 0.3, 'triangle', 0.18); return; }
      const n = Math.min(9, 2 + Math.floor(count / 6));
      for (let i = 0; i < n; i++) box(6 + Math.floor(Math.random() * 9), i * 0.075, 0.15);
    },
    photo(n) { harp(n + 2); harp(n + 5, 0.07); },
    // A daydream bubble floats up.
    bubble() { tone(330, 980, 0.32, 'sine', 0.24, 0, 0.05); box(11, 0.26, 0.16); },
    page() { [0, 2, 4, 7].forEach((n, i) => harp(n + 2, i * 0.045, 0.16)); },
    sticker(won) { if (won) { [5, 8, 10].forEach((n, i) => box(n, i * 0.09)); } else tone(300, 260, 0.14, 'triangle', 0.4); },
    click() { tone(520, 330, 0.08, 'sine', 0.36); }
  };

  window.GlenGardenSFX = sounds;
})();
