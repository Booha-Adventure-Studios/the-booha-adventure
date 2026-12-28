/* Muenba's music and rhythm sounds, made in code. js/booha-band.js plays them, live
   or as files in Safari on a Mac.

   The cemetery is a band. The heartbeat is always there. The cemetery's own tune
   lies over it, and every ghost whose energy Nuppi has this week joins with its own
   instrument, in the order they came:
     Tinkley  her bell            Fuzzle   drums, and a fill that finally finishes
     Glimmer  echoes              Nibsy    drips, creaks and other little noises
     Twiddle  a tune that turns round
   While Booha carries energy back, the band stops and only the heart is left.

     MuenbaMusic.play(returning)         start, or carry on
     MuenbaMusic.park()                  leaving Muenba
     MuenbaMusic.follow({ level, ghosts, carrying })   three functions: how loud (0 to 1),
                                         the ids of this week's ghosts, is energy on the way;
                                         busy: true puts off making music files
     MuenbaMusic.dance(true / false)     the show when the energy is home; .prepareDance() before it,
                                         .program() its parts, .danceAt() how many bars in
     MuenbaMusic.hit(run)  .miss()  .fake()   the rhythm game: run is the combo
     MuenbaMusic.beat()                  the beat heard now (4.5: half way between), or null
     MuenbaMusic.state()                 in the console: which way it plays */
(function (root) {
  'use strict';

  const EIGHTH = 60 / 100 / 2, BAR = 8, VOLUME = 0.62;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  // The root, then the three notes the others share.
  const CHORDS = { Am: [45, 57, 60, 64], F: [41, 57, 60, 65], Dm: [38, 57, 62, 65], E: [40, 56, 59, 64], C: [48, 55, 60, 64] };
  const BARS = 'Am Am F F Dm Dm E E Am C F Dm Am F E E F C Dm Am F Dm E E'.split(' '), STEPS = BARS.length * BAR;
  // A music box, two bars to a line: [eighth, note]. It leaves room on purpose.
  const TUNE = [
    [[0, 76], [3, 72], [6, 74], [8, 69]], [[0, 77], [3, 76], [6, 72], [8, 69], [14, 71]],
    [[0, 74], [3, 77], [6, 76], [8, 74]], [[0, 71], [4, 68], [8, 76]],
    [[0, 81], [3, 76], [6, 72], [8, 79], [12, 76]], [[0, 77], [3, 72], [8, 74], [11, 77], [14, 76]],
    [[0, 72], [4, 76], [8, 77], [12, 72]], [[0, 71], [3, 74], [6, 71], [8, 68]],
    [[0, 77], [4, 81], [8, 79], [12, 76]], [[0, 77], [4, 74], [8, 76], [12, 72]],
    [[0, 72], [3, 77], [8, 74], [11, 77]], [[0, 76], [4, 71], [8, 68], [12, 71]],
  ];

  /* ── The room everything plays in ─────────────────────── */
  function build(ac, destination) {
    const mix = ac.createGain(), limiter = ac.createDynamicsCompressor(), end = ac.createGain(), echo = ac.createConvolver(), wet = ac.createGain();
    limiter.threshold.value = -12; limiter.ratio.value = 8; limiter.attack.value = 0.004; limiter.release.value = 0.2;
    const length = Math.floor(ac.sampleRate * 2.6), tail = ac.createBuffer(2, length, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = tail.getChannelData(c);
      let y = 0;
      for (let i = 0; i < length; i++) { y += ((Math.random() * 2 - 1) - y) * 0.3; data[i] = y * Math.pow(1 - i / length, 2.8); }
    }
    echo.buffer = tail; wet.gain.value = 0.5; mix.gain.value = 1.1; end.gain.value = VOLUME;
    mix.connect(limiter); mix.connect(echo); echo.connect(wet); wet.connect(limiter); limiter.connect(end);
    // Nothing gets past full volume, even a hit on top of the whole band.
    const guard = ac.createDynamicsCompressor();
    guard.threshold.value = -4; guard.ratio.value = 20; guard.knee.value = 2; guard.attack.value = 0.001; guard.release.value = 0.1;
    end.connect(guard); guard.connect(destination);
    const ear = ac.createAnalyser(); ear.fftSize = 2048; guard.connect(ear);      // for the safety net
    const music = ac.createGain(), effects = ac.createGain();
    effects.gain.value = 0.9;
    music.connect(mix); effects.connect(mix);
    const hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), grain = hiss.getChannelData(0);
    for (let i = 0; i < grain.length; i++) grain[i] = Math.random() * 2 - 1;
    const place = (node, pan) => { if (!pan || !ac.createStereoPanner) return node; const p = ac.createStereoPanner(); p.pan.value = pan; node.connect(p); return p; };

    // One note. from: slides from there. hold: stays full until that long before the end.
    function tone(out, t, f, len, level, o = {}) {
      const osc = ac.createOscillator(), env = ac.createGain(), soft = ac.createBiquadFilter(), rise = o.attack || 0.004;
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.from || f, t);
      if (o.from) osc.frequency.exponentialRampToValueAtTime(f, t + (o.slide || 0.08));
      if (o.detune) osc.detune.value = o.detune;
      soft.type = 'lowpass'; soft.frequency.setValueAtTime(o.open || 9000, t);
      if (o.shut) soft.frequency.exponentialRampToValueAtTime(o.shut, t + len);
      env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(level, t + rise);
      if (o.hold) env.gain.setValueAtTime(level, t + Math.max(rise, len - o.hold));
      env.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(soft); soft.connect(env); place(env, o.pan).connect(out);
      osc.start(t); osc.stop(t + len + 0.02);
    }
    function noise(out, t, len, level, f, o = {}) {
      const src = ac.createBufferSource(), env = ac.createGain(), band = ac.createBiquadFilter();
      src.buffer = hiss; src.loop = true;
      band.type = o.type || 'bandpass'; band.Q.value = o.q || 1; band.frequency.setValueAtTime(f, t);
      if (o.to) band.frequency.exponentialRampToValueAtTime(o.to, t + len);
      env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(level, t + (o.attack || 0.004)); env.gain.exponentialRampToValueAtTime(0.0001, t + len);
      src.connect(band); band.connect(env); place(env, o.pan).connect(out);
      src.start(t, Math.random() * 0.5); src.stop(t + len + 0.02);
    }
    // Tinkley's bell: small, old, a little cracked.
    function bell(out, t, m, level, pan) {
      const f = hz(m);
      tone(out, t, f, 1.8, level, { pan }); tone(out, t, f * 1.006, 1.4, level * 0.45, { pan }); tone(out, t, f * 2.41, 0.9, level * 0.42, { pan });
      tone(out, t, f * 3.9, 0.4, level * 0.26, { pan }); tone(out, t, f * 6.3, 0.12, level * 0.2, { pan });
    }
    const box = (out, t, m, level, pan) => { const f = hz(m); tone(out, t, f, 1.5, level, { pan }); tone(out, t, f * 4.02, 0.4, level * 0.24, { pan }); };
    const drum = (out, t, f, level, len = 0.3) => { tone(out, t, f, len, level, { from: f * 2.8, slide: 0.06 }); tone(out, t, f * 2.2, 0.08, level * 0.4, { from: f * 4.6 }); };      // the second one is for iPad speakers
    const bones = (out, t, level, pan) => { noise(out, t, 0.06, level, 1900, { q: 3, pan }); tone(out, t, 820, 0.05, level * 0.55, { type: 'triangle', from: 1250, pan }); };
    return { ac, music, effects, ear, tone, noise, bell, box, drum, bones, off: () => guard.disconnect() };
  }

  /* ── What each one plays: k the kit, i the eighth in the bar, bar, c its chord ── */
  function heart(k, t, i) {
    if (i === 0 || i === 4) { k.drum(k.music, t, 50, i ? 0.42 : 0.54); k.drum(k.music, t + 0.19, 46, i ? 0.22 : 0.3, 0.24); }
  }
  function cemetery(k, t, i, bar, c) {
    const out = k.music, phrase = TUNE[Math.floor(bar / 2)], step = bar % 2 * BAR + i;
    if (i === 0) {
      k.tone(out, t, hz(c[0]), EIGHTH * 7.6, 0.125, { type: 'triangle', open: 520, attack: 0.04, hold: 0.7 });
      k.tone(out, t, hz(c[0] + 12), EIGHTH * 7, 0.026, { type: 'sawtooth', open: 420, attack: 0.3, hold: 0.7 });
      [1, 3].forEach(n => [-7, 7].forEach(d => k.tone(out, t, hz(c[n]), EIGHTH * 8.3, 0.011, { type: 'sawtooth', detune: d, open: bar >= 8 && bar < 16 ? 1200 : 750, attack: 0.7, hold: 0.8, pan: d / 11 })));
    }
    if (i === 3 && bar % 2) k.bones(out, t, 0.07, 0.35);
    if (i === 7 && bar % 4 === 1) k.bones(out, t, 0.05, -0.4);
    if (i === 4 && bar % 8 === 6) k.noise(out, t, 2.6, 0.035, 420, { to: 1100, attack: 1.4 });      // wind
    phrase.forEach(([at, note]) => { if (at === step) k.box(out, t, note, 0.095, at % 4 ? 0.2 : -0.15); });
  }
  const GHOSTS = {
    tinklet(k, t, i, bar, c) {
      if (i === 0 || i === 6 || (i === 3 && bar % 2)) k.bell(k.music, t, c[i === 0 ? 3 : i === 6 ? 2 : 1] + (i === 0 && bar % 4 === 0 ? 24 : 12), i ? 0.085 : 0.12, 0.45);
    },
    fuzzle(k, t, i, bar) {
      const out = k.music, fill = bar % 4 === 3;
      if (i === 0 || (i === 5 && bar % 2 === 0)) k.drum(out, t, 48, 0.32);
      if (i === 2 || i === 6) { k.bones(out, t, 0.17, 0.15); k.noise(out, t, 0.1, 0.08, 900); }
      if (i % 2) k.noise(out, t, 0.035, 0.055, 6200, { q: 2, pan: -0.35 });
      if (fill && i >= 4) [0, 0.5].forEach(h => k.drum(out, t + h * EIGHTH, 150 - (i - 4 + h) * 20, 0.22, 0.22));
    },
    glimmer(k, t, i, bar, c) {
      if (i === 2 || i === 5) [0, 1, 2, 3].forEach(n => k.tone(k.music, t + n * EIGHTH * 0.75, hz(c[i === 2 ? 3 : 2] + 24), 0.5, 0.15 * Math.pow(0.6, n), { type: 'triangle', open: 5200, pan: n % 2 ? 0.7 : -0.7 }));
    },
    nibsy(k, t, i, bar) {
      const out = k.music, what = [[1, 'drip'], [6, 'creak'], [3, 'drip'], [7, 'cough'], [5, 'tick'], [2, 'creak'], [1, 'tick'], [4, 'drip']][bar % 8];
      if (i === 5 && bar % 2 === 0) k.noise(out, t, 0.03, 0.2, 3800, { q: 5, pan: -0.6 });
      if (i !== what[0]) return;
      if (what[1] === 'drip') { k.tone(out, t, 1750, 0.09, 0.26, { from: 760, slide: 0.05, pan: 0.6 }); k.tone(out, t + EIGHTH / 2, 1500, 0.08, 0.15, { from: 700, slide: 0.05, pan: 0.6 }); }
      if (what[1] === 'creak') k.tone(out, t, 310, 0.34, 0.12, { type: 'sawtooth', from: 190, slide: 0.3, open: 1500, attack: 0.05, pan: -0.55 });
      if (what[1] === 'cough') { k.noise(out, t, 0.08, 0.36, 620, { q: 2, pan: 0.5 }); k.noise(out, t + 0.13, 0.1, 0.3, 520, { q: 2, pan: 0.5 }); }
      if (what[1] === 'tick') [0, 1, 2].forEach(n => k.tone(out, t + n * EIGHTH / 3, 2300 + n * 260, 0.05, 0.13, { type: 'triangle', pan: -0.6 }));
    },
    twiddle(k, t, i, bar, c) {      // up three steps, back two, round again
      const turn = [1, 2, 3, 2, 1, 2, 3, 1], note = c[turn[(i + (bar % 2 ? 3 : 0)) % 8]];
      k.tone(k.music, t, hz(note + 12), 0.2, i % 4 ? 0.125 : 0.17, { type: 'triangle', open: 3200, shut: 700, pan: Math.sin(i / 8 * Math.PI * 2) * 0.5 });
    },
  };

  /* players: 0 the heart alone, 1 with the cemetery, 2 to 6 with that many ghosts less one. */
  let follow = { level: () => 1, ghosts: () => [], carrying: () => false, busy: () => false };
  const joined = () => follow.ghosts().filter(id => GHOSTS[id]);
  function step(k, n, t, players) {
    const bar = Math.floor(n / BAR) % BARS.length, i = n % BAR, c = CHORDS[BARS[bar]];
    heart(k, t, i);
    if (players < 1) return;
    cemetery(k, t, i, bar, c);
    joined().slice(0, players - 1).forEach(id => GHOSTS[id](k, t, i, bar, c));
  }
  const size = () => (follow.carrying() ? 0 : 1 + joined().length);

  /* ── The show when the energy is home (js/muenba-show.js dances to it) ──
     Everyone found this week plays, and each one has a solo; the newest comes last.
     Four or fewer: eight bars. All five: sixteen, with a finale two notes higher. */
  function program(ids) {
    const n = ids.length, parts = [], add = (what, bars, who) => parts.push({ what, bars, who: who || null, from: parts.reduce((sum, x) => sum + x.bars, 0) });
    add('enter', 1);
    if (n < 2) add('duo', 2);
    ids.forEach(id => add('solo', n < 3 ? 2 : 1, id));
    if (n >= 5) { add('circle', 2); add('wave', 2); add('fly', 2); add('epic', 3); }
    else add('together', 7 - parts.reduce((sum, x) => sum + x.bars, 0));
    add('bow', 1);
    return parts;
  }
  const partAt = (parts, bar) => parts.find(x => bar >= x.from && bar < x.from + x.bars) || parts[parts.length - 1];
  const DANCE_BARS = 'Am F Dm E'.split(' '), RIFF = [[76, 76, 0, 72, 74, 0, 76, 0], [77, 77, 0, 72, 76, 0, 74, 72], [74, 74, 0, 77, 76, 0, 74, 0], [71, 74, 76, 0, 80, 0, 76, 0]];
  // What each one plays alone. up: how many notes higher.
  const SOLO = {
    tinklet(k, t, i, c) { [[0, 3], [1, 2], [2, 3], [3, 1], [4, 3], [5, 2], [6, 3]].forEach(([at, n]) => { if (at === i) k.bell(k.music, t - (i === 4 ? EIGHTH / 3 : 0), c[n] + (i < 4 ? 12 : 24), 0.22, i % 2 ? 0.4 : -0.4); }); },
    fuzzle(k, t, i) { const out = k.music; [0, 0.5].forEach(h => k.drum(out, t + h * EIGHTH, [150, 150, 120, 95, 150, 120, 95, 70][i] * (h ? 0.92 : 1), h && i % 2 === 0 ? 0.2 : 0.42, 0.26)); if (i % 2) k.bones(out, t, 0.24, 0.2); if (i === 7) k.noise(out, t, 0.5, 0.18, 5200, { type: 'highpass' }); },
    glimmer(k, t, i, c) { if (i % 2 === 0) [0, 1, 2, 3, 4].forEach(n => k.tone(k.music, t + n * EIGHTH * 0.5, hz(c[1 + (i / 2) % 3] + 24), 0.6, 0.42 * Math.pow(0.62, n), { type: 'triangle', open: 6000, pan: n % 2 ? 0.8 : -0.8 })); },
    nibsy(k, t, i, c) {
      const out = k.music, what = 'drip tick drip cough creak tick drip cough'.split(' ')[i];
      if (what === 'drip') { k.tone(out, t, hz(c[1 + i % 3] + 24), 0.12, 0.52, { from: hz(c[1] + 8), slide: 0.05, pan: i % 4 ? 0.6 : -0.6 }); k.tone(out, t + EIGHTH / 2, hz(c[2] + 24), 0.1, 0.32, { from: hz(c[1] + 8), slide: 0.05 }); }
      if (what === 'tick') [0, 1, 2].forEach(n => k.tone(out, t + n * EIGHTH / 3, 2300 + n * 260, 0.05, 0.3, { type: 'triangle', pan: -0.6 }));
      if (what === 'cough') { k.noise(out, t, 0.08, 0.62, 620, { q: 2, pan: 0.5 }); k.noise(out, t + 0.13, 0.1, 0.54, 520, { q: 2, pan: 0.5 }); }
      if (what === 'creak') k.tone(out, t, 420, 0.5, 0.26, { type: 'sawtooth', from: 180, slide: 0.45, open: 1700, attack: 0.05, pan: -0.5 });
    },
    twiddle(k, t, i, c) { [0, 0.5].forEach((h, x) => { const n = [1, 2, 3, 2, 1, 2, 3, 2][(i * 2 + x) % 8]; k.tone(k.music, t + h * EIGHTH, hz(c[n] + (i >= 4 ? 24 : 12)), 0.18, 0.38, { type: 'triangle', open: 4200, shut: 900, pan: Math.sin((i + h) / 8 * Math.PI * 2) * 0.7 }); }); },
  };
  function danceStep(k, n, t) {
    const cast = joined(), parts = program(cast), bar = Math.floor(n / BAR), i = n % BAR, part = partAt(parts, bar), up = part.what === 'epic' ? 2 : 0, out = k.music;
    const last = part.what === 'bow', c = (last ? [45, 57, 61, 64].map(x => x + (cast.length >= 5 ? 2 : 0)) : CHORDS[DANCE_BARS[bar % 4]].map(x => x + up));
    if (part.what === 'enter') {
      if (i % 2 === 0) k.drum(out, t, 50, 0.3 + i * 0.035);
      if (i === 0) { k.noise(out, t, EIGHTH * 8, 0.1, 400, { to: 5200, attack: EIGHTH * 7.4 }); k.tone(out, t, hz(45), EIGHTH * 8, 0.14, { type: 'sawtooth', open: 700, attack: 1.4 }); }
      if (i >= 4) k.drum(out, t + EIGHTH / 2, 70 + i * 12, 0.12 + (i - 4) * 0.06, 0.16);
      if (i === 7) k.bell(out, t, 88, 0.1, 0);
      return;
    }
    if (last) {      // one great chord, and the bells fall
      if (i === 0 || i === 3) { [0, 1, 2, 3].forEach(x => k.tone(out, t, hz(c[x]), i ? 3 : 0.7, x ? 0.1 : 0.24, { type: 'triangle', open: 3200 })); k.drum(out, t, 46, 0.6, 0.6); k.noise(out, t, i ? 2 : 0.4, 0.12, 4600, { type: 'highpass' }); k.box(out, t, c[3] + 12, 0.24, 0); }
      if (i >= 4) k.bell(out, t, c[1 + i % 3] + 24, 0.11, i % 2 ? 0.5 : -0.5);
      return;
    }
    const solo = part.what === 'solo', full = part.what === 'epic' || part.what === 'fly';
    if (i % 2 === 0) k.drum(out, t, 50, solo ? (i % 4 ? 0.22 : 0.42) : i % 4 ? 0.42 : 0.58);
    if (!solo && i % 4 === 2) k.noise(out, t, 0.12, 0.16, 1700);
    k.tone(out, t, hz(c[0] + (i % 2 ? 12 : 0)), 0.26, solo ? 0.17 : 0.24, { type: 'triangle', open: 900, shut: 220 }); if (!solo) k.tone(out, t, hz(c[0] + 12), 0.2, 0.1, { type: 'sawtooth', open: 800, shut: 200 });
    if (i % 2) [1, 2, 3].forEach(x => k.tone(out, t, hz(c[x]), 0.14, solo ? 0.05 : 0.09, { type: 'triangle', open: 2800, shut: 600, pan: 0.2 }));
    if (solo) { SOLO[part.who](k, t, i, c); return; }
    cast.forEach(id => GHOSTS[id](k, t, i, bar, c));
    const note = RIFF[bar % 4][i] && RIFF[bar % 4][i] + up;
    if (note) { k.box(out, t, note, 0.2, -0.1); k.bell(out, t, note + 12, 0.075, 0.3); if (full) k.tone(out, t, hz(note), 0.24, 0.12, { type: 'sawtooth', open: 2600, shut: 900 }); }
    if (part.what === 'epic') { if (i === 0) k.noise(out, t, 1.6, 0.14, 5000, { type: 'highpass' }); [1, 2, 3].forEach(x => { if (i === 0) k.tone(out, t, hz(c[x] + 12), EIGHTH * 8, 0.05, { type: 'sawtooth', open: 2400, attack: 0.05, hold: 0.4, detune: x * 5 - 10 }); }); }
  }

  /* ── The rhythm game's sounds. A longer run climbs the scale ── */
  const CLIMB = [69, 72, 76, 81, 84, 88], SOUNDS = {
    miss: { ms: 120, rest: 0, tail: 0.4, always: true, make: (k, t) => { k.tone(k.effects, t, 92, 0.2, 0.2, { type: 'triangle', from: 230, slide: 0.12 }); k.noise(k.effects, t, 0.08, 0.13, 700); } },
    fake: { ms: 160, rest: 0, tail: 0.3, always: true, make: (k, t) => { k.tone(k.effects, t, 220, 0.14, 0.075, { type: 'square', from: 466, slide: 0.13, open: 2400 }); k.tone(k.effects, t, 233, 0.14, 0.05, { type: 'square', from: 494, slide: 0.13, open: 2400 }); } },
    home: { ms: 1800, rest: 0, make: (k, t) => { [69, 72, 76, 81, 84].forEach((m, n) => k.bell(k.effects, t + n * 0.07, m, 0.13, n / 3 - 0.7)); k.drum(k.effects, t, 50, 0.4, 0.8); } },
  };
  CLIMB.forEach((m, n) => { SOUNDS[`hit${n}`] = { ms: 90, rest: 0, tail: 1.1, always: true, make: (k, t) => { k.bell(k.effects, t, m, 0.2, 0); k.noise(k.effects, t, 0.03, 0.12, 2600); } }; });

  const tune = { name: 'muenba-music', key: 'booha_muenba_music_position', build, step, STEPS, LENGTH: EIGHTH, BAR, PIECE: 16, TAIL: 3.6, SOUNDS, CAST: players => joined().slice(0, Math.max(0, players - 1)).join('+'), busy: () => follow.busy(), FIRST: ['hit0', 'miss', 'hit1', 'fake'] };
  const party = { name: 'muenba-dance', key: 'booha_muenba_dance_position', build, step: danceStep, STEPS: 8 * BAR, LENGTH: EIGHTH, BAR, PIECE: 16, TAIL: 3.6, SOUNDS: {}, LAZY: true, RECOVER: true, CAST: () => joined().join('+'), busy: () => follow.busy() };
  const finale = { ...party, name: 'muenba-finale', key: 'booha_muenba_finale_position', STEPS: 16 * BAR };

  /* Any tap starts the music, and students tap at once to walk, so the button comes
     only if it is still silent after a while. */
  let button = null, waiting = 0;
  function blocked(yes) {
    root.clearTimeout(waiting);
    if (button) button.hidden = true;
    if (yes) waiting = root.setTimeout(showButton, dancing ? 500 : 2500);
  }
  function showButton() {
    if (!button) {
      button = root.document.createElement('button');
      button.id = 'muenbaMusicResume'; button.type = 'button';
      button.setAttribute('aria-label', '音楽を再開 / Resume music');
      button.textContent = '♪ おんがくを さいかい / Resume music';
      button.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(10px + env(safe-area-inset-bottom,0px));z-index:8100;min-height:44px;padding:0 14px;border:1px solid #d9b877;border-radius:22px;color:#fdf0cf;background:rgba(8,11,14,.92);font:700 14px/1.25 system-ui,sans-serif;cursor:pointer;';
      button.addEventListener('click', () => { if (dancing && onNow) onNow.play(); else world.play(); });
      root.document.body.appendChild(button);
    }
    button.hidden = false;
  }

  let dancing = false;
  const make = root.BoohaBand && root.document ? root.BoohaBand.create : null;
  const world = make && make(Object.assign({ level: () => (dancing ? 0 : follow.level()), blocked: yes => { if (!dancing) blocked(yes); } }, tune));
  const shows = make && [party, finale].map(tune => make(Object.assign({ level: () => (dancing ? 1 : 0), blocked: yes => { if (dancing) blocked(yes); } }, tune)));
  const show = () => shows[joined().length >= 5 ? 1 : 0];
  let onNow = null;

  root.MuenbaMusic = Object.freeze({
    play(returning) { if (world) world.play(size, returning === true); },
    park() { dancing = false; blocked(false); if (onNow) onNow.stop(); if (world) world.park(); },
    follow(next) { follow = Object.assign({}, follow, next); },
    dance(on) {
      if (dancing === !!on || !world) return;
      dancing = !!on;
      blocked(false);
      if (dancing) { onNow = show(); onNow.rewind(); const size = joined().length; onNow.play(() => size); } else { onNow.stop(); world.sound('home'); }
    },
    // The show's music takes a moment to make as a file: asked for while Booha is still running.
    prepareDance() { if (shows) show().prepare(joined().length); },
    // Bars into the show as heard now, or null while it is silent.
    danceAt() { const t = dancing && onNow ? onNow.at() : null; return t === null ? null : t / (EIGHTH * BAR); },
    program: () => program(joined()), partAt, BAR_MS: EIGHTH * BAR * 1000,
    hit(run) { return !!world && world.sound(`hit${Math.max(0, Math.min(CLIMB.length - 1, (Number(run) || 1) - 1))}`); },
    miss() { return !!world && world.sound('miss'); },
    fake() { return !!world && world.sound('fake'); },
    beat() { const t = world ? world.at() : null; return t === null ? null : t / (EIGHTH * 2); },      // which beat is heard now
    state: () => (world ? Object.assign(world.state(), { players: size(), ghosts: joined(), dancing }) : { how: 'none' }),
    tune, party, finale, planFor: program, GHOSTS, BARS, TUNE,
  });
})(typeof window !== 'undefined' ? window : globalThis);
