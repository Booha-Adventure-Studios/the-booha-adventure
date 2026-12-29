/* ============================================================
   Sounds for the Log and the Adventure page
   js/ui/home-shows-sfx.js   (profile.html, adventure-profile.html)

   Two short shows, made in code. The Log is a storybook opening in a wood full
   of fairy lights. The Adventure page is five little Boohas singing on a candy
   moon. Both use the shared context from js/booha-sfx.js, which the student's
   own tap unlocks, so nothing plays before the first tap. One switch covers
   both pages, and the choice is kept on the device.

   Taps are silent (js/ui/sound-day.js): these pages are open in class. Each
   show plays on the day's first tap; the rest has to be earned.
   ============================================================ */
(function () {
  'use strict';

  const KEY = 'booha_home_shows_sound';
  const MAJOR = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91];   // C major pentatonic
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
      const level = c.createDynamicsCompressor(), echo = c.createDelay(1), wet = c.createGain();
      bus = c.createGain();
      volume.attach(c, bus);
      echo.delayTime.value = 0.21;
      wet.gain.value = 0.22;
      bus.connect(level);
      bus.connect(echo);
      echo.connect(wet);
      wet.connect(level);
      level.connect(c.destination);
    }
    return c;
  }
  const hz = note => 440 * Math.pow(2, (note - 69) / 12);

  function voice(c, first, last, t, seconds, loud, attack, extra) {
    if (voices >= MAX_VOICES) return;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(loud, t + Math.min(attack, seconds / 2));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    last.connect(gain);
    gain.connect(bus);
    voices++;
    first.onended = () => { voices--; gain.disconnect(); };
    [first].concat(extra || []).forEach(node => { node.start(t); node.stop(t + seconds + 0.03); });
  }
  function tone(from, to, seconds, type, loud, delay, attack) {
    const c = ready();
    if (!c) return;
    const t = c.currentTime + (delay || 0), osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
    voice(c, osc, osc, t, seconds, loud, attack || 0.006);
  }
  function noise(seconds, loud, from, to, delay) {
    const c = ready();
    if (!c) return;
    if (!noiseBuffer) {
      noiseBuffer = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = noiseBuffer.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = c.currentTime + (delay || 0), src = c.createBufferSource(), filter = c.createBiquadFilter();
    src.buffer = noiseBuffer;
    src.loop = true;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + seconds);
    src.connect(filter);
    voice(c, src, filter, t, seconds, loud, 0.02);
  }

  // A music box tooth, and a tiny light switching on.
  const box = (note, d, loud) => { const f = hz(note); tone(f, f, 0.9, 'sine', loud, d); tone(f * 3, f * 3, 0.25, 'sine', loud * 0.25, d); };
  const spark = (d, loud) => { const f = 2100 + Math.random() * 1900; tone(f, f, 0.35, 'sine', loud, d); };
  const pop = (note, d, loud) => { const f = hz(note); tone(f * 0.55, f, 0.13, 'sine', loud, d); };
  // A small Booha singing "boo": slides up to the note and wobbles a little.
  function boo(note, d, seconds, loud) {
    const c = ready();
    if (!c) return;
    const t = c.currentTime + d, f = hz(note);
    const osc = c.createOscillator(), lfo = c.createOscillator(), depth = c.createGain(), mouth = c.createBiquadFilter();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f * 0.8, t);
    osc.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    lfo.frequency.value = 5.5;
    depth.gain.value = f * 0.012;
    lfo.connect(depth);
    depth.connect(osc.frequency);
    mouth.type = 'lowpass';
    mouth.frequency.setValueAtTime(420, t);
    mouth.frequency.exponentialRampToValueAtTime(1500, t + 0.12);
    osc.connect(mouth);
    voice(c, osc, mouth, t, seconds, loud, 0.04, [lfo]);
  }

  window.HomeShowsSFX = {
    isOn: () => on,
    awake: () => on && !document.hidden && volume.awake(),
    showing: () => volume.showing(),
    set(value) {
      on = !!value;
      volume.power(on);
      try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (_) {}
    },
    // Quiet while a medal speaks.
    duck: value => volume.duck(value),
    // The five singers, low to high. The page gives each one a colour.
    choir: [60, 64, 67, 71, 74],

    // The book opens, a music box plays, the fairy lights come on, the
    // companion hops hello, and the level bar fills up: one note for each
    // tenth of it (steps, 1 to 10). About seven seconds.
    log(steps) {
      if (!ready()) return;
      volume.show(7.2);
      tone(130, 62, 0.22, 'sine', 0.5, 0);
      [0.08, 0.3, 0.48].forEach((d, i) => noise(0.2, 0.2 - i * 0.03, 900, 3800, d));
      [[67, 0], [72, 1], [76, 2], [79, 3], [77, 4.5], [76, 5.2], [74, 6], [79, 7.4]].forEach(([n, beat]) => box(n + 12, 0.75 + beat * 0.21, 0.24));
      [[48, 0], [55, 2], [53, 4], [55, 6]].forEach(([n, beat]) => tone(hz(n + 12), hz(n + 12), 0.7, 'triangle', 0.22, 0.75 + beat * 0.21));
      for (let i = 0; i < 16; i++) spark(0.9 + i * 0.105, 0.05);
      [[2.75, 1], [3.15, 1.25]].forEach(([d, high]) => { tone(210 * high, 520 * high, 0.2, 'sine', 0.36, d); noise(0.07, 0.14, 380, 240, d + 0.32); });
      const count = Math.max(1, Math.min(10, Math.round(steps) || 1));
      for (let i = 0; i < count; i++) pop(MAJOR[2 + i], 3.9 + i * 0.12, 0.34);
      const end = 4.05 + count * 0.12;
      [60, 64, 67, 72, 76].forEach((n, i) => tone(hz(n), hz(n), 1.6, 'triangle', 0.13, end + i * 0.03));
      for (let i = 0; i < 7; i++) spark(end + 0.1 + i * 0.08, 0.07);
    },

    // The moon bounces in, five Boohas sing one by one, then all together,
    // candy rains down, and they shout "Boo!". About seven seconds.
    moon() {
      if (!ready()) return;
      volume.show(7);
      const choir = window.HomeShowsSFX.choir;
      noise(0.5, 0.12, 300, 2600, 0);
      tone(160, 420, 0.24, 'sine', 0.42, 0.1);
      tone(200, 340, 0.16, 'sine', 0.26, 0.42);
      choir.forEach((n, i) => { boo(n, 0.8 + i * 0.36, 0.5, 0.4); pop(n + 24, 0.8 + i * 0.36, 0.1); });
      [2.8, 3.25].forEach((d, k) => choir.forEach(n => boo(n + k * 5, d, k ? 0.95 : 0.36, 0.17)));
      for (let i = 0; i < 18; i++) pop(MAJOR[(i * 5) % 9 + 4], 4.2 + i * 0.075, 0.17);
      for (let i = 0; i < 8; i++) spark(4.3 + i * 0.15, 0.05);
      choir.forEach((n, i) => boo(n + 12, 5.75 + i * 0.012, 0.8, 0.16));
      tone(98, 65, 0.3, 'sine', 0.4, 5.75);
      for (let i = 0; i < 6; i++) spark(5.95 + i * 0.07, 0.06);
    }
  };
})();
