/*
 * Intro sounds for worlds that have no recorded cue yet (Millersburg,
 * Grimmerglen, Akiya, Talk Time House). Each is built with WebAudio and rendered once, offline,
 * into an AudioBuffer, so the intro player plays it exactly like a recorded
 * cue. To replace one with a recording, give the world an `audio` file in
 * js/core/intro-config.js instead of its `sting`.
 *
 * BoohaIntroStings.render(name) -> Promise<AudioBuffer> (6.2 s, stereo)
 */
(function (root) {
  'use strict';

  const SR = 44100;
  const LENGTH = 6.2;

  function ir(c, sec, dec) {
    const n = Math.round(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, dec);
    }
    return b;
  }
  function noise(c, sec) {
    const n = Math.round(c.sampleRate * sec), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = b; return s;
  }
  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone(c, dest, o) {
    const os = c.createOscillator();
    os.type = o.type || 'sine';
    os.frequency.setValueAtTime(o.f, o.t);
    if (o.f2) os.frequency.exponentialRampToValueAtTime(o.f2, o.t + (o.glide || o.d));
    if (o.det) os.detune.value = o.det;
    const g = c.createGain();
    env(g, o.t, o.a || 0.005, o.p || 0.1, o.d);
    let head = os;
    if (o.lp) {
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, o.t);
      if (o.lp2) f.frequency.exponentialRampToValueAtTime(o.lp2, o.t + (o.lpt || 0.3));
      head.connect(f); head = f;
    }
    if (o.bp) {
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = o.bp; f.Q.value = o.q || 2;
      head.connect(f); head = f;
    }
    head.connect(g); g.connect(dest);
    os.start(o.t); os.stop(o.t + (o.a || 0.005) + o.d + 0.05);
    return os;
  }
  function band(c, dest, t, dur, from, to, q, peak) {
    const n = noise(c, dur), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(from, t); f.frequency.linearRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + dur * 0.4); g.gain.linearRampToValueAtTime(0, t + dur);
    n.connect(f); f.connect(g); g.connect(dest); n.start(t);
  }

  const STINGS = {
    // Ohio autumn town: wind, a plucked minor line, two crows, a bell on the title.
    millersburg(c, out) {
      band(c, out, 0, 6.1, 350, 600, 0.8, 0.2);
      [220, 261.6, 329.6, 440, 392, 329.6, 293.7, 329.6].forEach((f, i) =>
        tone(c, out, { t: 0.35 + i * 0.28, f, type: 'sawtooth', lp: 2800, lp2: 500, lpt: 0.25, p: 0.16, d: 1.1 }));
      [1.05, 1.38].forEach(t => {
        const o = tone(c, out, { t, f: 640, f2: 470, glide: 0.16, type: 'sawtooth', bp: 1400, q: 3, p: 0.14, a: 0.01, d: 0.16 });
        const l = c.createOscillator(), lg = c.createGain();
        l.frequency.value = 34; lg.gain.value = 45; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + 0.3);
      });
      [1, 2.01, 2.76, 4.07].forEach((m, i) => tone(c, out, { t: 1.6, f: 196 * m, p: 0.12 / (i + 1), d: 2.8 - i * 0.4 }));
      tone(c, out, { t: 1.6, f: 90, f2: 40, glide: 0.35, p: 0.5, d: 0.45 });
      [110, 164.8, 220, 261.6, 329.6].forEach(f => tone(c, out, { t: 3.9, f, type: 'triangle', lp: 1200, a: 1.0, p: 0.05, d: 1.2 }));
    },
    // Pastel glen: a soft pad, a music-box line, a rising shimmer on the title.
    grimmerglen(c, out) {
      [164.8, 207.7, 246.9, 311.1, 370].forEach(f => [-6, 0, 6].forEach(det =>
        tone(c, out, { t: 0.05, f, det, type: 'sawtooth', lp: 1400, a: 1.6, p: 0.012, d: 4.4 })));
      const P = [659.3, 740, 830.6, 987.8, 1108.7, 1318.5], pat = [0, 2, 4, 3, 5, 4, 2, 3, 1, 4, 5, 3, 2, 4, 3, 5, 4];
      pat.forEach((n, i) => {
        const t = 0.25 + i * 0.19, f = P[n] * (1 + (Math.random() - 0.5) * 0.004);
        tone(c, out, { t, f, p: 0.13, d: 1.1 }); tone(c, out, { t, f: f * 3.01, p: 0.025, d: 0.5 });
      });
      for (let i = 0; i < 14; i++) tone(c, out, { t: 1.2 + i * 0.03, f: 1318.5 * Math.pow(2, i * 2 / 12), p: 0.045, d: 0.4 });
      [1975.5, 2637].forEach((f, i) => tone(c, out, { t: 3.9 + i * 0.12, f, p: 0.05, a: 0.2, d: 1.8 }));
    },
    // Talk Time House: record crackle, a gramophone waltz that wobbles, lamps
    // clicking on, a warm chord on the title, one odd note at the end.
    talkHouse(c, out) {
      band(c, out, 0, 6.1, 2600, 3000, 0.5, 0.035);
      for (let i = 0; i < 46; i++) tone(c, out, { t: Math.random() * 5.8, f: 1800 + Math.random() * 2600, a: 0.001, p: 0.03 + Math.random() * 0.03, d: 0.012 });
      const bass = [130.8, 98, 110, 98], top = [[329.6, 392], [349.2, 392], [329.6, 440], [349.2, 493.9]];
      for (let bar = 0; bar < 4; bar++) {
        const t = 0.3 + bar * 1.05;
        tone(c, out, { t, f: bass[bar], type: 'triangle', lp: 700, p: 0.24, d: 0.6 });
        [1, 2].forEach(beat => top[bar].forEach(f => {
          const o = tone(c, out, { t: t + beat * 0.35, f, type: 'triangle', bp: 1100, q: 0.8, p: 0.13, d: 0.3 });
          const l = c.createOscillator(), lg = c.createGain();
          l.frequency.value = 5.2; lg.gain.value = f * 0.012; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + 1.4);
        }));
      }
      [659.3, 784, 698.5, 659.3, 587.3, 523.3, 587.3, 659.3].forEach((f, i) =>
        tone(c, out, { t: 0.3 + i * 0.525, f, bp: 1500, q: 0.7, type: 'sawtooth', p: 0.07, a: 0.03, d: 0.45 }));
      [1.5, 2.1, 2.6, 3.0, 3.3].forEach((t, i) => {
        tone(c, out, { t, f: 1500 + i * 160, a: 0.001, p: 0.14, d: 0.03 });
        tone(c, out, { t: t + 0.02, f: 880 * Math.pow(2, i / 6), p: 0.05, d: 0.7 });
      });
      [130.8, 196, 261.6, 329.6, 392].forEach(f => tone(c, out, { t: 1.5, f, type: 'triangle', lp: 1500, a: 0.25, p: 0.07, d: 3 }));
      tone(c, out, { t: 5.0, f: 622.3, f2: 554.4, glide: 0.6, p: 0.09, d: 0.9 });
    },
    // Empty house: a low drone, a wind chime, a floor creak, a drum on the title, a sliding door.
    akiya(c, out) {
      [55, 55.8].forEach(f => tone(c, out, { t: 0, f, a: 1.5, p: 0.18, d: 4.6 }));
      const rn = noise(c, 6.2), lp = c.createBiquadFilter(), rg = c.createGain();
      lp.type = 'lowpass'; lp.frequency.value = 140;
      rg.gain.setValueAtTime(0, 0); rg.gain.linearRampToValueAtTime(0.14, 1.2); rg.gain.linearRampToValueAtTime(0, 6.1);
      rn.connect(lp); lp.connect(rg); rg.connect(out); rn.start(0);
      [0.5, 0.62, 3.7].forEach((t, j) => [1, 2.76, 5.4, 8.9].forEach((m, i) =>
        tone(c, out, { t, f: 1760 * m * (j === 1 ? 1.06 : 1), p: [0.06, 0.03, 0.02, 0.01][i] * (j === 1 ? 0.6 : 1), d: [2.4, 1.6, 1, 0.6][i] })));
      tone(c, out, { t: 1.25, f: 80, f2: 130, glide: 0.45, type: 'sawtooth', bp: 700, q: 9, p: 0.3, a: 0.02, d: 0.45 });
      tone(c, out, { t: 2.0, f: 75, f2: 42, glide: 0.5, p: 0.75, d: 0.9 });
      const nb = noise(c, 0.4), f = c.createBiquadFilter(), g = c.createGain();
      f.type = 'lowpass'; f.frequency.value = 600; env(g, 2.0, 0.003, 0.32, 0.16);
      nb.connect(f); f.connect(g); g.connect(out); nb.start(2.0);
      band(c, out, 4.3, 0.6, 1800, 2600, 1.2, 0.14);
    },
  };

  function render(name) {
    const build = STINGS[name];
    const OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    if (!build || !OAC) return Promise.reject(new Error(`no intro sting ${name}`));
    const c = new OAC(2, Math.round(SR * LENGTH), SR);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3; comp.connect(c.destination);
    const dry = c.createGain(); dry.gain.value = 0.85; dry.connect(comp);
    const rv = c.createConvolver(); rv.buffer = ir(c, name === 'akiya' ? 2.2 : 3.2, name === 'grimmerglen' ? 2 : 3);
    const wet = c.createGain(); wet.gain.value = name === 'grimmerglen' ? 0.5 : 0.32;
    rv.connect(wet); wet.connect(comp);
    const bus = c.createGain(); bus.connect(dry); bus.connect(rv);
    build(c, bus);
    const done = c.startRendering();
    if (done && typeof done.then === 'function') return done;
    return new Promise(resolve => { c.oncomplete = e => resolve(e.renderedBuffer); });
  }

  root.BoohaIntroStings = Object.freeze({ NAMES: Object.freeze(Object.keys(STINGS)), render });
})(typeof window !== 'undefined' ? window : globalThis);
