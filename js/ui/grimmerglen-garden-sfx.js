/* ============================================================
   Sounds for Marietta's memory garden
   js/ui/grimmerglen-garden-sfx.js   (grimmerglen-profile.html)

   A music box, a little harp and Marietta's squeaks, all made in code. Uses
   the shared context from js/booha-sfx.js, which the student's own tap
   unlocks, so nothing plays before the first tap. One switch turns all of it
   off, and the choice is kept on the device.

   Taps are silent (js/ui/sound-day.js): these pages are open in class. The
   big show() plays on the day's first tap; the rest has to be earned.
   ============================================================ */
(function () {
  'use strict';

  const KEY = 'booha_grimmerglen_garden_sound';
  // F major pentatonic: warm, and any two notes sound right together.
  const SCALE = [65, 67, 69, 72, 74, 77, 79, 81, 84, 86, 89, 91, 93, 96, 98, 101];
  const MAX_VOICES = 220;   // a whole show is planned at once

  let on = true;
  try { on = localStorage.getItem(KEY) !== '0'; } catch (_) {}
  const volume = window.BoohaSoundDay.fader(0.4);
  let ctx = null, bus = null, voices = 0;

  function ready() {
    if (!on || document.hidden) return null;
    const c = volume.context();   // live, or drawn into a file for Safari on a Mac
    if (!c) return null;
    if (c !== ctx) {
      ctx = c;
      voices = 0;
      const level = c.createDynamicsCompressor(), room = c.createDelay(1), again = c.createGain(), wet = c.createGain();
      bus = c.createGain();
      volume.attach(c, bus);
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

  // Marietta: happy squeaks. Not a voice.
  function squeak(d) { [[1150, 1650], [1350, 1900], [1100, 1500]].forEach(([a, b], i) => tone(a, b, 0.09, 'sine', 0.2, d + i * 0.11, 0.02)); }
  // A word she lost wobbles away, and comes back.
  function wibble(d) { [520, 440, 520, 400].forEach((f, i) => tone(f, f * (i % 2 ? 1.25 : 0.8), 0.15, 'triangle', 0.26, d + i * 0.13, 0.03)); }
  function found(d) { [4, 6, 8, 10].forEach((n, i) => box(n, d + i * 0.085, 0.24)); }

  // A slow waltz for the music box; null is a rest.
  const WALTZ = [8, 10, 12, 10, 8, 6, 7, 8, 10, 8, null, null, 5, 7, 8, 10, 8, 7, 6, 5, 3, 5, null, null];
  const BASS = [0, 2, 1, 3, 0, 2, 1, 0];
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
    showing: () => volume.showing(),
    // The garden wakes: a harp, a music box waltz, a word lost and found, and
    // a daydream floating off. About nine seconds.
    show() {
      if (!ready()) return;
      volume.show(9.5);
      for (let i = 0; i < 16; i++) harp(i, i * 0.05, 0.3);
      WALTZ.forEach((n, i) => {
        const t = 1.05 + i * 0.22;
        if (n !== null) box(n, t, 0.24);
        if (i % 3 === 0) harp(BASS[i / 3], t, 0.4);
        else harp(BASS[Math.floor(i / 3)] + 4, t, 0.13);
      });
      squeak(6.4);
      wibble(6.85);
      found(7.5);
      tone(330, 980, 0.32, 'sine', 0.24, 8, 0.05);
      for (let i = 0; i < 7; i++) box(8 + i, 8.2 + i * 0.07, 0.13);
    }
  };

  window.GlenGardenSFX = sounds;
})();
