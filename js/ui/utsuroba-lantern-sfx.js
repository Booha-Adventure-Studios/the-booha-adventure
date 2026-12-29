/* ============================================================
   Sounds for Utsuroba's memory archive
   js/ui/utsuroba-lantern-sfx.js   (utsuroba-profile.html)

   A quiet night at an old temple, all made in code: a great bronze bell, a
   koto, wooden clappers, a match and a lantern flame, with a long echo. Uses
   the shared context from js/booha-sfx.js, which the student's own tap
   unlocks, so nothing plays before the first tap. One switch turns all of it
   off, and the choice is kept on the device.

   Taps are silent (js/ui/sound-day.js): these pages are open in class. The
   big show() plays on the day's first tap; the rest has to be earned.
   ============================================================ */
(function () {
  'use strict';

  const KEY = 'booha_utsuroba_lantern_sound';
  // The old koto tuning (D, E flat, G, A, B flat): lonely, but never harsh.
  const SCALE = [50, 51, 55, 57, 58, 62, 63, 67, 69, 70, 74, 75, 79, 81, 82, 86];
  const MAX_VOICES = 260;   // a whole show is planned at once

  let on = true;
  try { on = localStorage.getItem(KEY) !== '0'; } catch (_) {}
  const volume = window.BoohaSoundDay.fader(0.43);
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
      echo.delayTime.value = 0.38;
      again.gain.value = 0.36;
      far.type = 'lowpass';
      far.frequency.value = 1600;
      wet.gain.value = 0.34;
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

  function voice(c, first, last, t, seconds, loud, attack) {
    if (voices >= MAX_VOICES) return;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(loud, t + Math.min(attack, seconds / 2));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    last.connect(gain);
    gain.connect(bus);
    voices++;
    first.onended = () => { voices--; gain.disconnect(); };
    first.start(t);
    first.stop(t + seconds + 0.03);
  }
  function tone(from, to, seconds, type, loud, delay, attack) {
    const c = ready();
    if (!c) return;
    const t = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + Math.min(seconds, 0.18));
    voice(c, osc, osc, t, seconds, loud, attack || 0.005);
  }
  function noise(seconds, loud, type, from, to, delay, attack) {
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
    voice(c, src, filter, t, seconds, loud, attack || 0.01);
  }

  // The temple bell: two tones a hair apart, so it slowly beats.
  function gong(d, loud) {
    [[116, 1, 3.6], [117.2, 0.8, 3.6], [233, 0.5, 2.4], [321, 0.32, 1.7], [478, 0.16, 0.9]].forEach(([f, part, len]) => tone(f, f, len, 'sine', loud * part, d));
    noise(0.12, loud * 0.5, 'lowpass', 500, 120, d);
  }
  // A koto string: a bright pluck that settles onto its note.
  function koto(n, d, loud) {
    const f = hz(SCALE[n] + 12);
    tone(f * 1.018, f, 1.3, 'triangle', loud, d);
    tone(f * 2, f * 2, 0.5, 'sine', loud * 0.35, d);
    noise(0.025, loud * 0.4, 'bandpass', 2600, 1800, d);
  }
  const clack = (d, loud) => { tone(1250, 980, 0.07, 'triangle', loud, d, 0.002); tone(2300, 1900, 0.04, 'sine', loud * 0.5, d, 0.002); };
  const chime = (f, d, loud) => { tone(f, f, 1.2, 'sine', loud, d); tone(f * 2.74, f * 2.74, 0.4, 'sine', loud * 0.3, d); };

  const sounds = {
    isOn: () => on,
    awake: () => on && !document.hidden && volume.awake(),
    set(value) {
      on = !!value;
      volume.power(on);
      try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (_) {}
    },
    // Quiet while a medal speaks.
    duck: value => volume.duck(value),
    // The bell rings in the dark, four koto notes find the name, a match is
    // struck and the lantern catches. Then the memories rise, the three echoes
    // answer, and the wind touches a glass chime. Ten seconds. The page's
    // pictures (js/ui/utsuroba-lantern.js) follow the same times.
    show() {
      if (!ready()) return;
      volume.show(10);
      gong(0, 0.5);
      noise(5, 0.09, 'bandpass', 240, 620, 0.1, 1.6);                              // night wind
      [0.75, 1.0, 1.18, 1.31, 1.4, 1.47].forEach((d, i) => clack(d, 0.2 + i * 0.02));   // clappers, faster and faster
      [5, 6, 8, 7].forEach((n, i) => koto(n, 1.8 + i * 0.34, 0.34));                    // う つ ろ ば
      noise(0.32, 0.3, 'highpass', 2200, 5200, 3.4);                               // the match
      noise(1.1, 0.26, 'lowpass', 260, 1100, 3.7, 0.18);                           // the flame catches
      for (let i = 0; i < 7; i++) noise(0.03, 0.12, 'bandpass', 1500 + i * 260, 1200, 4 + i * 0.13 + Math.random() * 0.05);
      for (let i = 0; i < 12; i++) koto(3 + i, 4.45 + i * 0.075, 0.2 + i * 0.008);      // memories rise
      [0, 1, 2].forEach(echo => [12, 10, 11].forEach((n, i) => koto(n - 5, 5.7 + echo * 0.8 + i * 0.2, 0.32 / (1 + echo * 0.75))));
      [[2349, 8], [2794, 8.14], [3136, 8.34], [2349, 8.62], [3520, 8.8]].forEach(([f, d]) => chime(f, d, 0.09));
      gong(8.9, 0.2);
    }
  };

  window.UtsurobaLanternSFX = sounds;
})();
