/*
 * Intro sounds made in code: the Hub, the Maze's opening (js/maze-music.js
 * plays it), Muenba, Millersburg, Grimmerglen, Utsuroba, Akiya, Talk Time House. Each is built with WebAudio and rendered once, offline,
 * into an AudioBuffer, so the intro player plays it exactly like a recorded
 * cue. To replace one with a recording, give the world an `audio` file in
 * js/core/intro-config.js instead of its `sting`.
 *
 * BoohaIntroStings.render(name) -> Promise<AudioBuffer> (stereo; 6.2 s, or the
 * outro's own length in LENGTHS)
 */
(function (root) {
  'use strict';

  const SR = 44100;
  const LENGTH = 6.2;
  const LENGTHS = Object.freeze({ invadersOutro: 31.5 });
  // As loud as what is heard around them: the game before the outro, the Maze's music.
  const GAIN = Object.freeze({ invadersOutro: 1.7, hub: 2.1, maze: 1.7, muenba: 1.5, grimmerglen: 1.4, utsuroba: 1.5 });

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

  const note = m => 440 * Math.pow(2, (m - 69) / 12);

  const STINGS = {
    // The Hub: a music box in the forest at night. E minor, and one strange
    // chord in the middle that makes you look twice.
    hub(c, out) {
      const box = (t, m, p) => {
        const f = note(m);
        tone(c, out, { t, f, a: 0.003, p, d: 1.25 });
        tone(c, out, { t, f: f * 2.002, a: 0.002, p: p * 0.2, d: 0.6 });
        tone(c, out, { t, f: f * 5.4, a: 0.001, p: p * 0.07, d: 0.09 });     // the comb's little click
      };
      const step = 0.176, from = 0.56;
      const line = [76, 83, 88, 79, 83, 78,  76, 79, 83, 91, 88, 83,  75, 79, 87, 83, 79, 75,  72, 79, 84, 88, 83, 79,  78, 83, 88];
      line.forEach((m, i) => box(from + i * step + (i % 3 === 1 ? 0.008 : 0), m, 0.105 * (i < 3 ? 0.7 + i * 0.1 : i > 20 ? Math.max(0.35, 1 - (i - 20) * 0.1) : i % 6 ? 0.88 : 1.12)));
      // Something low hums under each half: Em, then the strange one, then home.
      [[0.7, [52, 59]], [2.67, [51, 59]], [3.75, [48, 55]], [4.75, [52, 59]]].forEach(([t, notes], i) =>
        notes.forEach(m => tone(c, out, { t, f: note(m), type: 'triangle', lp: 420, a: 0.45, p: 0.036, d: i === 3 ? 0.75 : 1.5 })));
      band(c, out, 0, 5.8, 420, 760, 0.8, 0.035);
      // A bell as the title opens.
      [1, 2.76, 5.4].forEach((k, i) => tone(c, out, { t: 0.82, f: note(64) * k, p: [0.06, 0.022, 0.008][i], d: [2.6, 1.3, 0.6][i] }));
      tone(c, out, { t: from + 27 * step + 0.12, f: note(95), a: 0.004, p: 0.028, d: 0.5 });
    },
    // The Maze: sneaking feet and plucked strings at the Maze music's own
    // speed and key, ending on the chord that leads into it.
    maze(c, out) {
      const half = 60 / 117 / 2, at = i => 0.05 + i * half + (i % 2 ? 0.05 : 0);
      const pluck = (i, m, p = 0.3, d = 0.62) => {
        tone(c, out, { t: at(i), f: note(m), type: 'triangle', lp: note(m) * 6, lp2: note(m) * 1.1, lpt: d * 0.8, a: 0.004, p, d });
        band(c, out, at(i), 0.03, 1500, 1500, 1, p * 0.2);
      };
      const foot = (i, m, p = 0.3) => {
        tone(c, out, { t: at(i), f: note(m), type: 'triangle', lp: 900, lp2: 130, lpt: 0.5, p, d: 0.72 });
        tone(c, out, { t: at(i), f: note(m + 12), type: 'triangle', lp: 1500, lp2: 200, lpt: 0.45, p: p * 0.55, d: 0.6 });
      };
      const snap = i => band(c, out, at(i), 0.08, 2300, 1900, 2.2, 0.16);
      [[0, 35], [4, 42], [8, 31], [12, 30], [15, 34], [16, 30], [19, 37]].forEach(([i, m]) => foot(i, m));
      [[2, 66], [3, 67], [4, 66], [6, 62], [7, 61], [9, 59], [10, 62], [11, 65], [12, 66], [14, 70], [15, 69], [16, 66], [17, 64], [18, 61], [19, 58]]
        .forEach(([i, m]) => pluck(i, m));
      [2, 6, 10, 14, 18].forEach(snap);
      // The title: a thump, and strings that hold their breath.
      tone(c, out, { t: at(4), f: 110, f2: 42, glide: 0.25, p: 0.2, d: 0.5 });
      [[at(4), [59, 62, 66], 1.9], [at(12), [58, 61, 64], 1.7]].forEach(([t, notes, d]) =>
        notes.forEach(m => tone(c, out, { t, f: note(m), type: 'sawtooth', lp: 820, a: 0.4, p: 0.034, d })));
      // Three drops of a music box, up in the hedge.
      [[7.5, 86], [13, 85], [20, 82]].forEach(([i, m]) => tone(c, out, { t: at(i), f: note(m), p: 0.035, d: 0.8 }));
      band(c, out, 0, 5.6, 300, 520, 0.8, 0.04);
    },
    // Muenba: the first line of the cemetery band's own tune (js/muenba-music.js),
    // same speed and key, over the heart. It lands on the title, but Tinkley's
    // bell can't wait and rings just before it.
    muenba(c, out) {
      const eighth = 0.3, at = i => 0.4 + i * eighth;
      const box = (t, m, p = 0.2, d = 1.7) => { tone(c, out, { t, f: note(m), a: 0.003, p, d }); tone(c, out, { t, f: note(m) * 4.02, a: 0.002, p: p * 0.22, d: 0.4 }); };
      const bell = (t, m, p) => [[1, 1, 2], [1.006, 0.45, 1.6], [2.41, 0.42, 1], [3.9, 0.26, 0.45], [6.3, 0.18, 0.14]].forEach(([k, l, d]) => tone(c, out, { t, f: note(m) * k, a: 0.002, p: p * l, d }));
      const heart = (t, p) => [[0, 1], [0.19, 0.55]].forEach(([late, l]) => {
        tone(c, out, { t: t + late, f: 140, f2: 48, glide: 0.07, p: p * l, d: 0.32 });
        tone(c, out, { t: t + late, f: 230, f2: 105, glide: 0.05, p: p * l * 0.4, d: 0.1 });      // for small speakers
      });
      band(c, out, 0, 6.1, 260, 620, 0.9, 0.16);                                  // wind in the cedars
      [[45, 0], [45, 9], [33, 0]].forEach(([m, det]) => tone(c, out, { t: 0, f: note(m), det, type: 'sawtooth', lp: 300, a: 1.6, p: 0.085, d: 4.4 }));
      [0, 4, 12, 16].forEach((i, n) => heart(at(i), [0.3, 0.42, 0.42, 0.3][n]));
      [[0, 76], [3, 72], [6, 74]].forEach(([i, m]) => box(at(i), m));
      band(c, out, at(3), eighth * 5, 300, 3800, 1.1, 0.13);                      // something breathes in
      bell(at(8) - 0.33, 88, 0.075);                                               // too soon!
      // The title.
      tone(c, out, { t: at(8), f: 120, f2: 38, glide: 0.4, p: 0.4, d: 1.5 });
      band(c, out, at(8), 0.5, 900, 260, 0.7, 0.3);
      box(at(8), 69, 0.2, 2.4); [57, 64, 72].forEach(m => bell(at(8), m, 0.07));
      // High up, two notes a half step apart; then something moans, and is gone.
      [81, 82].forEach(m => tone(c, out, { t: at(8), f: note(m), a: 1.2, p: 0.016, d: 1.7 }));
      const moan = tone(c, out, { t: at(11), f: 415, f2: 247, glide: 1.5, type: 'triangle', lp: 900, a: 0.45, p: 0.075, d: 1.2 }), shake = c.createOscillator(), deep = c.createGain();
      shake.frequency.value = 5.4; deep.gain.value = 9; shake.connect(deep); deep.connect(moan.frequency); shake.start(at(11)); shake.stop(at(17.5));
      [[13, 77], [16, 76]].forEach(([i, m]) => box(at(i), m, 0.13, i === 16 ? 0.7 : 1.3));
    },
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
    // Pastel glen: a rising breath, a music box up to the title, then the first
    // notes of a tune that stops too early: "I had a..." (js/grimmerglen-sound.js).
    grimmerglen(c, out) {
      [52, 56, 59, 66].forEach(m => [-7, 7].forEach(det => tone(c, out, { t: 0, f: note(m), det, type: 'sawtooth', lp: 720, a: 1.9, p: 0.022, d: 4.3 })));
      const box = (t, m, p) => {
        const f = note(m), det = (Math.random() - 0.5) * 7;
        tone(c, out, { t, f, det, a: 0.003, p, d: 1.9 }); tone(c, out, { t, f: f * 2.002, det, a: 0.003, p: p * 0.24, d: 1.1 });
        tone(c, out, { t, f: f * 5.42, a: 0.003, p: p * 0.13, d: 0.32 });     // the high ring of the tooth
      };
      band(c, out, 0, 2.5, 400, 3600, 1, 0.035);
      [[0.3, 76], [0.65, 80], [1, 83], [1.35, 88], [1.7, 87], [2.05, 92], [2.4, 95]].forEach(([t, m]) => box(t, m, 0.11));
      [64, 68, 71, 76, 80, 83, 88].forEach((m, i) => box(2.8 + i * 0.03, m, 0.12));
      tone(c, out, { t: 2.8, f: note(52), f2: note(40), glide: 0.05, type: 'triangle', lp: 400, p: 0.3, d: 3 });
      [[3.9, 81], [4.5, 85], [5.15, 83]].forEach(([t, m]) => box(t, m, 0.11));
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
    // Booha Invaders outro: a music box tells the story. Sleepy at first,
    // tiptoeing at the hint, a burst of candy, then the game's march, happy
    // at last (invaders-songs.js, "party") under the title.
    invadersOutro(c, out) {
      const hz = m => 440 * Math.pow(2, (m - 69) / 12);
      const box = (t, m, p = 0.12, d = 1.3) => { tone(c, out, { t, f: hz(m), type: 'triangle', p, d }); tone(c, out, { t, f: hz(m) * 3.01, p: p * 0.22, d: d * 0.35 }); };
      const pad = (t, notes, d, p = 0.035) => notes.forEach(m => [-5, 5].forEach(det => tone(c, out, { t, f: hz(m), det, type: 'sawtooth', lp: 900, a: 1.1, p, d })));
      const low = (t, m, p = 0.2, d = 0.6) => tone(c, out, { t, f: hz(m), type: 'triangle', lp: 900, p, d });
      band(c, out, 0, 24, 900, 1400, 0.6, 0.03);
      // Wow, that was wild. Do you know why?
      pad(0.1, [50, 57, 62, 66], 4); pad(4.4, [47, 55, 62, 67], 4.2);
      [[0.5, 78], [1.0, 81], [1.5, 86], [2.5, 83], [3.0, 81], [3.5, 78], [4.6, 79], [5.1, 83], [5.6, 86], [6.6, 85], [7.1, 81], [7.6, 76]].forEach(([t, m]) => box(t, m));
      [[8.3, 81], [8.6, 85]].forEach(([t, m]) => box(t, m, 0.1, 0.8));
      // You'll never guess: cheeky plucks. A hint: tiptoe.
      for (let i = 0; i < 12; i++) low(9.6 + i * 0.29, i % 2 ? 57 : [50, 50, 55, 55, 57, 57][i >> 1], 0.19, 0.22);
      [74, 78, 81, 78, 79, 83, 79, 76, 73, 76, 69].forEach((m, i) => box(9.75 + i * 0.29, m, 0.1, 0.5));
      for (let i = 0; i < 8; i++) { low(13.3 + i * 0.36, [50, 51, 52, 53, 54, 55, 56, 57][i], 0.2, 0.18); box(13.48 + i * 0.36, 74 + i, 0.05, 0.25); }
      // Look at the ground: it slows, it shines... candy!
      pad(16.4, [49, 57, 64, 69], 3.4, 0.045);
      for (let i = 0; i < 16; i++) box(17 + i * 0.17, 73 + [0, 3, 6, 8][i % 4] + 12 * (i >> 3), 0.05 + i * 0.003, 0.6);
      tone(c, out, { t: 20, f: 120, f2: 40, glide: 0.4, p: 0.45, d: 0.6 });
      [62, 66, 69, 74, 78, 81, 86].forEach((m, i) => tone(c, out, { t: 20 + i * 0.03, f: hz(m), type: 'sawtooth', lp: 2600, p: 0.07, d: 1.6 }));
      for (let i = 0; i < 26; i++) tone(c, out, { t: 20.1 + i * 0.11, f: 1700 + Math.random() * 2600, p: 0.05, d: 0.22 });
      // Friends: the march in a good mood.
      const tune = [74, 0, 78, 76, 74, 0, 69, 0, 71, 0, 74, 0, 79, 0, 74, 0, 76, 0, 79, 0, 73, 0, 76, 0, 74, 0, 0, 0, 86, 0, 0, 0];
      const chords = [[38, 62, 66, 69], [43, 62, 67, 71], [45, 61, 64, 69], [38, 62, 66, 69]];
      tune.forEach((m, i) => {
        const t = 23.5 + i * 0.205, ch = chords[i >> 3], s = i % 8;
        if (m) box(t, m, 0.15, 0.7);
        if (s === 0 || s === 4) { low(t, ch[0] + (s ? 7 : 12), 0.26, 0.35); tone(c, out, { t, f: 150, f2: 55, glide: 0.1, p: 0.25, d: 0.12 }); }
        if (s === 2 || s === 6) ch.slice(1).forEach(n => tone(c, out, { t, f: hz(n), type: 'square', lp: 1600, p: 0.035, d: 0.14 }));
      });
      [62, 66, 69, 74].forEach(m => tone(c, out, { t: 29.9, f: hz(m), type: 'triangle', a: 0.02, p: 0.08, d: 1.3 }));
    },
    // Utsuroba: one temple bell in the dark, strings asking a question in A
    // minor, a ghost that slides up to the name, and a warm E major: come in.
    utsuroba(c, out) {
      const pad = (t, d, p, notes) => notes.forEach(m => [-6, 6].forEach(det => tone(c, out, { t, f: note(m), det, type: 'sawtooth', lp: 750, a: 0.7, p, d })));
      const string = (t, m, p) => { tone(c, out, { t, f: note(m) * 1.015, f2: note(m), glide: 0.05, type: 'triangle', p, d: 0.9 }); tone(c, out, { t, f: note(m) * 2, p: p * 0.3, d: 0.3 }); };
      band(c, out, 0, 5.6, 260, 620, 0.8, 0.05);
      [[1, 0.17, 3.4], [1.01, 0.12, 3.4], [2.02, 0.09, 2.4], [2.76, 0.06, 1.7], [4.1, 0.03, 0.9]].forEach(([m, p, d]) => tone(c, out, { t: 0.25, f: 110 * m, p, d }));
      pad(0.3, 2.1, 0.03, [45, 52, 57, 60]);
      [[0.9, 64], [1.1, 69], [1.3, 72], [1.5, 76], [1.9, 74], [2.1, 71]].forEach(([t, m]) => string(t, m, 0.15));
      tone(c, out, { t: 2.65, f: 82.4, f2: 41.2, glide: 0.4, p: 0.42, d: 1.1 });
      pad(2.65, 2.3, 0.036, [40, 52, 56, 59, 64]);
      const ghost = tone(c, out, { t: 2.35, f: note(71), f2: note(80), glide: 0.55, p: 0.15, a: 0.25, d: 2.3 }), l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = 5.6; lg.gain.value = 13; l.connect(lg); lg.connect(ghost.detune); l.start(2.9); l.stop(5);
      [64, 68, 71, 76, 80, 83].forEach((m, i) => string(2.7 + i * 0.09, m, 0.12));
      [[3.9, 88], [4.15, 92]].forEach(([t, m]) => tone(c, out, { t, f: note(m), p: 0.05, d: 0.9 }));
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
    const rate = LENGTHS[name] ? SR / 2 : SR;     // a long one is made at half rate, for old iPads
    const c = new OAC(2, Math.round(rate * (LENGTHS[name] || LENGTH)), rate);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3; comp.connect(c.destination);
    const dry = c.createGain(); dry.gain.value = 0.85; dry.connect(comp);
    const rv = c.createConvolver(); rv.buffer = ir(c, name === 'akiya' || name === 'grimmerglen' ? 2.2 : 3.2, name === 'grimmerglen' ? 2.6 : 3);
    const wet = c.createGain(); wet.gain.value = name === 'grimmerglen' ? 0.42 : 0.32;
    rv.connect(wet); wet.connect(comp);
    const bus = c.createGain(); bus.gain.value = GAIN[name] || 1;
    bus.connect(dry); bus.connect(rv);
    build(c, bus);
    const done = c.startRendering();
    if (done && typeof done.then === 'function') return done;
    return new Promise(resolve => { c.oncomplete = e => resolve(e.renderedBuffer); });
  }

  root.BoohaIntroStings = Object.freeze({ NAMES: Object.freeze(Object.keys(STINGS)), LENGTHS, render });
})(typeof window !== 'undefined' ? window : globalThis);
