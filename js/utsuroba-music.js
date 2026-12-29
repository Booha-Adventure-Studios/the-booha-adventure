/* Utsuroba's music, made in code (no audio files).

   An original tune, 4/4, 150 beats a minute, 48 bars with no gap. It slides between
   E minor and G sharp minor, two chords that should not be neighbours: that is the
   mystery. Plucked strings run through it, a ghost voice glides from note to note,
   and drums come and go. Every Drifter whose memory has been given back joins for
   good, in the order they came, with an instrument of their own:
     ks  Kurobane   a temple bell and a deep drum     nto  Ned      a candy music box
     cg  Chagrin    a glass echo from the mirror      bh   Bryan    rain on the window
     bk  the badge  a marching drum and a walking bass
     ph  the ribbon a choir that winds round the tune
   js/booha-band.js plays it, so it is heard in Safari on a Mac too.

     UtsurobaMusic.play(returning)               start, or carry on
     UtsurobaMusic.park()                        leaving Utsuroba
     UtsurobaMusic.follow({ level, friends })    two functions: how loud (0 to 1), and
                                                 the ids of the Drifters who are back
     UtsurobaMusic.state()                       in the console: which way it plays */
(function (root) {
  'use strict';

  const EIGHTH = 60 / 150 / 2, BAR = 8, VOLUME = 0.55;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  // The root, then the three notes the others share. From Em to G#m only two of them move, by one step.
  const CHORDS = {
    Em: [40, 55, 59, 64], Gx: [44, 56, 59, 63], C: [36, 55, 60, 64], Am: [45, 57, 60, 64], B: [35, 54, 59, 63],
    Bm: [35, 54, 59, 62], Gm: [43, 55, 58, 62], G: [43, 55, 59, 62], F: [41, 57, 60, 65],
  };
  const BARS = ('Em Gx Em C Em Gx Am B ' +              // the gate: strings alone
    'Em Gx Em C Em Gx Am B ' +                          // the ghost voice
    'Em Gx Em C Em Gx Am B ' +                          // the drums wake
    'Bm Gm Bm G Am F Am B Bm Gm Bm G Am C B B ' +       // it climbs
    'Em Em C C Am Am B B').split(' ');                  // and falls back into the dark
  const STEPS = BARS.length * BAR, DRUMS = [16, 40], FALL = 40;
  // The ghost voice, a line to a bar from bar 9: [eighth, note, how many eighths].
  const TUNE = [
    [[0, 76, 3], [3, 79, 3], [6, 78, 2]], [[0, 75, 6], [6, 71, 2]], [[0, 76, 3], [3, 79, 3], [6, 83, 2]], [[0, 84, 4], [4, 79, 4]],
    [[0, 83, 3], [3, 79, 3], [6, 76, 2]], [[0, 75, 3], [3, 80, 5]], [[0, 81, 4], [4, 76, 2], [6, 72, 2]], [[0, 75, 8]],

    [[0, 76, 2], [2, 78, 1], [3, 79, 3], [6, 83, 2]], [[0, 80, 6], [6, 75, 2]], [[0, 76, 2], [2, 78, 1], [3, 79, 3], [6, 76, 2]], [[0, 72, 4], [4, 79, 4]],
    [[0, 83, 4], [4, 88, 4]], [[0, 87, 3], [3, 83, 5]], [[0, 84, 3], [3, 81, 3], [6, 76, 2]], [[0, 78, 4], [4, 75, 4]],

    [[0, 78, 3], [3, 83, 5]], [[0, 82, 3], [3, 79, 5]], [[0, 78, 3], [3, 83, 3], [6, 86, 2]], [[0, 86, 4], [4, 83, 4]],
    [[0, 84, 3], [3, 81, 3], [6, 76, 2]], [[0, 77, 4], [4, 81, 4]], [[0, 84, 3], [3, 88, 5]], [[0, 87, 6], [6, 83, 2]],
    [[0, 86, 3], [3, 83, 5]], [[0, 82, 3], [3, 86, 5]], [[0, 90, 3], [3, 86, 3], [6, 83, 2]], [[0, 79, 8]],
    [[0, 81, 2], [2, 84, 2], [4, 88, 4]], [[0, 91, 4], [4, 88, 4]], [[0, 87, 4], [4, 90, 4]], [[0, 95, 8]],
  ];
  const sung = bar => TUNE[bar - 8] || [];
  const RUN = [1, 3, 2, 4, 3, 2, 4, 3];       // the strings: 4 is the lowest note again, an octave up

  /* ── The room everything plays in ─────────────────────── */
  function build(ac, destination) {
    const mix = ac.createGain(), limiter = ac.createDynamicsCompressor(), end = ac.createGain(), echo = ac.createConvolver(), wet = ac.createGain();
    limiter.threshold.value = -12; limiter.ratio.value = 8; limiter.attack.value = 0.004; limiter.release.value = 0.2;
    const length = Math.floor(ac.sampleRate * 2.4), tail = ac.createBuffer(2, length, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = tail.getChannelData(c);
      let y = 0;
      for (let i = 0; i < length; i++) { y += ((Math.random() * 2 - 1) - y) * 0.3; data[i] = y * Math.pow(1 - i / length, 2.8); }
    }
    echo.buffer = tail; wet.gain.value = 0.42; mix.gain.value = 1.1; end.gain.value = VOLUME;
    mix.connect(limiter); mix.connect(echo); echo.connect(wet); wet.connect(limiter); limiter.connect(end);
    const guard = ac.createDynamicsCompressor();      // nothing gets past full volume
    guard.threshold.value = -4; guard.ratio.value = 20; guard.knee.value = 2; guard.attack.value = 0.001; guard.release.value = 0.1;
    end.connect(guard); guard.connect(destination);
    const ear = ac.createAnalyser(); ear.fftSize = 2048; guard.connect(ear);      // for the safety net
    const music = ac.createGain(), effects = ac.createGain();
    music.connect(mix); effects.connect(mix);
    const hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), grain = hiss.getChannelData(0);
    for (let i = 0; i < grain.length; i++) grain[i] = Math.random() * 2 - 1;

    // One note. from: slides up or down from there. wobble: how much it sings, in cents.
    function tone(t, f, len, level, o = {}) {
      const osc = ac.createOscillator(), env = ac.createGain(), soft = ac.createBiquadFilter(), rise = o.attack || 0.004;
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.from || f, t);
      if (o.from) osc.frequency.exponentialRampToValueAtTime(f, t + (o.slide || 0.12));
      if (o.detune) osc.detune.value = o.detune;
      soft.type = 'lowpass'; soft.frequency.setValueAtTime(o.open || 9000, t);
      if (o.shut) soft.frequency.exponentialRampToValueAtTime(o.shut, t + len);
      env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(level, t + rise);
      if (o.hold) env.gain.setValueAtTime(level, t + Math.max(rise, len - o.hold));
      env.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(soft); soft.connect(env);
      if (o.pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = o.pan; env.connect(p); p.connect(music); } else env.connect(music);
      if (o.wobble) {
        const lfo = ac.createOscillator(), depth = ac.createGain();
        lfo.frequency.value = o.rate || 5.6;
        depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(o.wobble, t + Math.min(0.4, len * 0.5));
        lfo.connect(depth); depth.connect(osc.detune); lfo.start(t); lfo.stop(t + len);
      }
      osc.start(t); osc.stop(t + len + 0.02);
    }
    function noise(t, len, level, f, o = {}) {
      const src = ac.createBufferSource(), env = ac.createGain(), band = ac.createBiquadFilter();
      src.buffer = hiss; src.loop = true;
      band.type = o.type || 'bandpass'; band.Q.value = o.q || 1; band.frequency.setValueAtTime(f, t);
      if (o.to) band.frequency.exponentialRampToValueAtTime(o.to, t + len);
      env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(level, t + (o.attack || 0.003)); env.gain.exponentialRampToValueAtTime(0.0001, t + len);
      src.connect(band); band.connect(env); env.connect(music);
      src.start(t, Math.random() * 0.5); src.stop(t + len + 0.02);
    }
    // A plucked string that settles onto its note.
    const pluck = (t, m, level, pan) => { const f = hz(m); tone(t, f, 0.5, level, { type: 'triangle', from: f * 1.015, slide: 0.05, open: 4200, shut: 700, pan }); tone(t, f * 2, 0.16, level * 0.3, { pan }); };
    const box = (t, m, level, pan) => { const f = hz(m); tone(t, f, 1.2, level, { pan }); tone(t, f * 4.02, 0.35, level * 0.25, { pan }); };
    return { ac, music, effects, ear, tone, noise, pluck, box, off: () => guard.disconnect() };
  }

  /* ── The Drifters who are back ────────────────────────────
     k: the kit. t: when. i: the eighth, 0 to 7. bar, c: the chord. loud: the drums are in. */
  const FRIENDS = {
    ks(k, t, i, bar, c, loud) {
      if (i === 0 && bar % 4 === 0) [[1, 0.13, 3.2], [2.01, 0.06, 2.2], [2.76, 0.045, 1.6], [4.1, 0.02, 0.8]].forEach(([m, level, len]) => k.tone(t, 123.5 * m, len, level, { pan: -0.2 }));
      if (i === 0 || (i === 6 && bar % 2)) k.tone(t, 52, 0.7, loud ? 0.22 : 0.30, { from: 104, slide: 0.07 });
    },
    nto(k, t, i, bar, c) {
      const line = sung(bar);
      if (line.length) line.forEach(([at, m]) => { if (at === i) k.box(t, m + (m > 84 ? 0 : 12), 0.045, 0.45); });
      else if (i === 0 || i === 3 || i === 5) k.box(t, c[i === 0 ? 3 : i === 3 ? 2 : 1] + 24, 0.055, 0.45);
    },
    cg(k, t, i, bar, c) {
      if (bar % 2 && i > 3) return;
      if (i === 1 || i === 4 || i === 7) [0, 1, 2].forEach(n => k.tone(t + n * EIGHTH * 1.5, hz(c[1 + (i + n) % 3] + 24), 0.9, 0.034 / (1 + n), { pan: n % 2 ? 0.7 : -0.7, attack: 0.01 }));
    },
    bh(k, t, i, bar) {
      const drop = (bar * 5 + i * 3) % 7;
      if (i === 0) k.noise(t, EIGHTH * 9, 0.016, 3600, { attack: EIGHTH * 4, q: 0.6 });
      if (drop < 3) { const f = [1319, 1568, 1976][drop] * (i % 2 ? 1 : 2); k.tone(t + EIGHTH * 0.5, f, 0.07, 0.034, { from: f * 0.6, slide: 0.05, pan: drop * 0.6 - 0.6 }); }
    },
    bk(k, t, i, bar, c, loud) {
      const hit = (at, level) => { k.noise(t + at, 0.07, level, 1900, { q: 0.8 }); };
      if (i % 4 === 2) hit(0, 0.075);
      if (i === 7) { hit(0, 0.04); hit(EIGHTH / 2, 0.055); }
      if (loud && bar % 4 === 3 && i > 3) hit(EIGHTH / 2, 0.02 + i * 0.008);
      if (i % 2 === 0) { const m = c[0] + [12, 19, 24, 19][i / 2]; k.tone(t, hz(m), 0.26, 0.075, { type: 'triangle', open: 900, shut: 300 }); }
    },
    ph(k, t, i, bar, c) {
      if (i % 4) return;
      const m = c[i ? 2 : 3] + 12;
      [-6, 6].forEach(d => k.tone(t, hz(m), EIGHTH * 4.8, 0.024, { type: 'triangle', detune: d, attack: 0.22, hold: 0.3, wobble: 16, rate: 4.7, open: 2200, from: hz(m) * (i ? 1.05 : 0.95), slide: 0.3, pan: d / 12 }));
    },
  };

  let follow = { level: () => 1, friends: () => [] };
  const back = () => [...new Set(follow.friends())].filter(id => FRIENDS[id]);

  /* ── One step of the tune ─────────────────────────────── */
  function step(k, n, t, size) {
    const bar = Math.floor(n / BAR) % BARS.length, i = n % BAR, c = CHORDS[BARS[bar]];
    const loud = bar >= DRUMS[0] && bar < DRUMS[1], high = bar >= 24 && bar < FALL, falling = bar >= FALL, whole = EIGHTH * BAR;
    if (i === 0) {
      k.tone(t, hz(c[0]), whole * (loud ? 0.5 : 1.02), loud ? 0.13 : 0.15, { type: 'triangle', open: 700, shut: 220, hold: 0.2 });
      k.tone(t, hz(c[0] + 12), whole, 0.055, { type: 'triangle', open: 1100, shut: 300, hold: 0.2 });      // for iPad speakers, which lose low notes
      [1, 2, 3].forEach(j => [-8, 8].forEach(d => k.tone(t, hz(c[j]), whole * 1.12, high ? 0.021 : 0.017, { type: 'sawtooth', detune: d, open: high ? 1500 : 950, attack: 0.18, hold: 0.35, pan: d / 11 })));
    }
    if (loud && (i === 3 || i === 6)) k.tone(t, hz(c[0] + (i === 6 ? 12 : 0)), 0.3, 0.17, { type: 'triangle', open: 900, shut: 200 });
    // The strings never stop; they only step back when the ghost sings, and thin out in the dark.
    if (!falling || i % 2 === 0) {
      const at = RUN[i], m = at === 4 ? c[1] + 12 : c[at];
      k.pluck(t, m + 12, (bar < 8 ? 0.15 : falling ? 0.13 : 0.10) * (i % 4 ? 0.8 : 1), i % 2 ? 0.35 : -0.35);
    }
    // The ghost: every note slides in from the one before.
    sung(bar).forEach(([at, m, len], j) => {
      if (at !== i) return;
      const before = j ? sung(bar)[j - 1][1] : (sung(bar - 1).slice(-1)[0] || [0, m - 5])[1], level = 0.135 * (m > 84 ? 0.72 : 1);
      const o = { from: hz(before), slide: 0.13, attack: 0.05, hold: 0.12, wobble: 22, open: 2600 };
      k.tone(t, hz(m), EIGHTH * len + 0.1, level, o);
      k.tone(t, hz(m), EIGHTH * len + 0.1, level * 0.32, Object.assign({}, o, { type: 'triangle', detune: 7 }));
      k.tone(t, hz(m - 12), EIGHTH * len + 0.1, level * 0.28, Object.assign({}, o, { from: hz(before - 12) }));
    });
    // From the top note it falls all the way down, for a bar and a half.
    if (bar === FALL && i === 0) k.tone(t, hz(59), whole * 1.5, 0.085, { from: hz(95), slide: whole * 1.45, attack: 0.02, hold: 0.5, wobble: 40, rate: 6.5, open: 2600 });
    if (falling && bar > FALL + 1 && (i === 0 || i === 5)) k.box(t, c[i ? 2 : 3] + 12, 0.075, i ? 0.4 : -0.4);
    if (loud) {
      if (i === 0 || i === 3 || (i === 6 && bar % 2)) { k.tone(t, 47, 0.26, i ? 0.34 : 0.46, { from: 150, slide: 0.06 }); k.noise(t, 0.02, 0.08, 1800); }
      if (i === 4) { k.noise(t, 0.19, 0.17, 1500, { q: 0.7, to: 900 }); k.tone(t, 170, 0.12, 0.12, { from: 240, slide: 0.05, type: 'triangle' }); }
      k.noise(t, i % 2 ? 0.05 : 0.03, i % 2 ? 0.042 : 0.022, 7200, { type: 'highpass' });
    } else if (bar === DRUMS[0] - 1 && i > 3) k.noise(t, 0.12, 0.03 * (i - 3), 1400, { q: 0.7 });      // here they come
    back().slice(0, size).forEach(id => FRIENDS[id](k, t, i, bar, c, loud));
  }

  const tune = { name: 'utsuroba-music', key: 'booha_utsuroba_music_position', build, step, STEPS, LENGTH: EIGHTH, BAR, PIECE: 32, TAIL: 3.6, SOUNDS: {}, RECOVER: true, CAST: size => back().slice(0, size).join('+') };
  // No button when a browser refuses: students tap to walk, and any tap tries again.
  const band = root.BoohaBand && root.document ? root.BoohaBand.create(Object.assign({ level: () => follow.level(), blocked() {} }, tune)) : null;

  root.UtsurobaMusic = Object.freeze({
    play(returning) { if (band) band.play(() => back().length, returning === true); },
    park() { if (band) band.park(); },
    follow(next) { follow = Object.assign({}, follow, next); },
    state: () => (band ? band.state() : { how: 'none' }),
    tune, TUNE, BARS, CHORDS, FRIENDS: Object.freeze(Object.keys(FRIENDS)),
  });
})(typeof window !== 'undefined' ? window : globalThis);
