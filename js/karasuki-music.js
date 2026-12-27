/* Karasuki's waltz and forest sounds, made in code (no audio files).

   An original tune, 3/4, 120 beats a minute, 48 bars with no gap: it starts in
   C minor and keeps landing in E flat major. One more player joins for each
   game cleared this week, in step with what wakes in the forest
   (js/karasuki-steps.js). js/booha-band.js plays it, the way the Maze does,
   so it is heard in Safari on a Mac too.

     KarasukiMusic.play(() => games, returning)   start, or carry on
     KarasukiMusic.park()                         leaving Karasuki
     KarasukiMusic.sound('light')                 see SOUNDS
     KarasukiMusic.follow(() => 0 to 1)           how loud: quieter under a popup, silent under a voice
     KarasukiMusic.state()                        in the console: which way it plays */
(function (root) {
  'use strict';

  const EIGHTH = 60 / 120 / 2, BAR = 6, VOLUME = 0.62;
  // How many games must be cleared before each player joins.
  const JOINS = { glint: 1, strings: 2, heart: 3, cello: 4, feet: 5, voice: 6, bells: 7, choir: 8, drums: 9 };

  const LETTERS = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
  function midi(word) {                         // 'Eb4' -> 63
    const m = /^([A-G]b?)(\d)$/.exec(word);
    return LETTERS[m[1]] + 12 * (Number(m[2]) + 1);
  }
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  // The root, then the three notes the plucks and strings share.
  const CHORDS = {
    Cm: 'C2 G3 C4 Eb4', Fm: 'F2 Ab3 C4 F4', Ab: 'Ab1 Ab3 C4 Eb4',
    G: 'G1 G3 B3 F4', Eb: 'Eb2 G3 Bb3 Eb4', Bb: 'Bb1 F3 Bb3 D4',
  };
  Object.keys(CHORDS).forEach(k => { CHORDS[k] = CHORDS[k].split(' ').map(midi); });
  const A = 'Cm Cm Ab Eb Fm Cm G G Cm Cm Ab Eb Fm Bb Eb Eb', B = 'Eb Eb Bb Bb Ab Ab Eb Eb Fm Fm Eb Cm Ab Bb Eb G';
  const notes = text => text.split('|').map(bar => bar.trim().split(/ +/).map(word => (word === '.' ? 0 : midi(word))));
  const TUNE_A = notes('C5 . Eb5 . G5 .|. . G5 . Ab5 G5|Eb5 . C5 . Eb5 .|Bb4 . . . . .|Ab4 . C5 . F5 .|Eb5 . . . C5 .|D5 . B4 . D5 .|G5 . . . . .|' +
    'C5 . Eb5 . G5 .|. . C6 . Bb5 G5|Ab5 . Eb5 . C5 .|Eb5 . . G5 . .|F5 . Ab5 . C6 .|Bb5 . Ab5 . F5 .|Eb5 . G5 . Eb5 .|. . . . . .');
  const TUNE_B = notes('G5 . . . F5 .|Eb5 . . . Bb4 .|D5 . . . F5 .|Bb5 . . . . .|C6 . . . Bb5 .|Ab5 . . . C5 .|Eb5 . . G5 . .|Bb5 . . . . .|' +
    'Ab5 . . . G5 .|F5 . . . C5 .|G5 . . . Eb5 .|C5 . . Eb5 . .|C5 . Eb5 . Ab5 .|F5 . D5 . Bb4 .|Eb5 . . . . .|. . B4 . D5 .');
  const BARS = `${A} ${B} ${A}`.split(' '), TUNE = TUNE_A.concat(TUNE_B, TUNE_A), STEPS = BARS.length * BAR;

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
    echo.buffer = tail; wet.gain.value = 0.5; mix.gain.value = 1.75; end.gain.value = VOLUME;
    mix.connect(limiter); mix.connect(echo); echo.connect(wet); wet.connect(limiter); limiter.connect(end);
    // Nothing gets past full volume, even a sound on top of the whole band.
    const guard = ac.createDynamicsCompressor();
    guard.threshold.value = -4; guard.ratio.value = 20; guard.knee.value = 2; guard.attack.value = 0.001; guard.release.value = 0.1;
    end.connect(guard); guard.connect(destination);
    const ear = ac.createAnalyser(); ear.fftSize = 2048; guard.connect(ear);      // for the safety net
    const music = ac.createGain(), effects = ac.createGain();
    effects.gain.value = 0.75;
    music.connect(mix); effects.connect(mix);
    const hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), grain = hiss.getChannelData(0);
    for (let i = 0; i < grain.length; i++) grain[i] = Math.random() * 2 - 1;

    // One note. from: slides up from there. wobble: how much it sings, in cents.
    function tone(out, t, f, len, level, o = {}) {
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
      if (o.pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = o.pan; env.connect(p); p.connect(out); } else env.connect(out);
      if (o.wobble) {
        const lfo = ac.createOscillator(), depth = ac.createGain();
        lfo.frequency.value = o.rate || 5.4;
        depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(o.wobble, t + Math.min(0.5, len * 0.5));
        lfo.connect(depth); depth.connect(osc.detune); lfo.start(t); lfo.stop(t + len);
      }
      osc.start(t); osc.stop(t + len + 0.02);
    }
    function noise(out, t, len, level, f, o = {}) {
      const src = ac.createBufferSource(), env = ac.createGain(), band = ac.createBiquadFilter();
      src.buffer = hiss; src.loop = true;
      band.type = o.type || 'bandpass'; band.Q.value = o.q || 1; band.frequency.setValueAtTime(f, t);
      if (o.to) band.frequency.exponentialRampToValueAtTime(o.to, t + len);
      env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(level, t + (o.attack || 0.005)); env.gain.exponentialRampToValueAtTime(0.0001, t + len);
      src.connect(band); band.connect(env); env.connect(out);
      src.start(t, Math.random() * 0.5); src.stop(t + len + 0.02);
    }
    // A music box: little metal teeth, two high ones that die sooner.
    const box = (out, t, m, level, pan) => { const f = hz(m); tone(out, t, f, 1.7, level, { pan }); tone(out, t, f * 4.02, 0.5, level * 0.28, { pan }); tone(out, t, f * 9.1, 0.12, level * 0.12, { pan }); };
    return { ac, music, effects, ear, tone, noise, box, off: () => guard.disconnect() };
  }

  /* ── One step of the tune ─────────────────────────────── */
  function step(kit, n, t, games) {
    const bar = Math.floor(n / BAR) % BARS.length, i = n % BAR, chord = CHORDS[BARS[bar]], out = kit.music;
    const mid = bar >= 16 && bar < 32, on = player => games >= JOINS[player], long = EIGHTH * 6.6;
    if (i === 0) {
      kit.tone(out, t, hz(chord[0]), 1.3, 0.30, { type: 'triangle', open: 900, shut: 160 });
      kit.tone(out, t, hz(chord[0] + 12), 0.8, 0.10, { type: 'triangle', open: 1400, shut: 300 });      // for iPad speakers, which lose low notes
      if (on('strings')) [1, 2, 3].forEach(k => [-7, 7].forEach(d => kit.tone(out, t, hz(chord[k]), long, mid ? 0.020 : 0.013, { type: 'sawtooth', detune: d, open: mid ? 1300 : 850, attack: 0.5, hold: 0.7, pan: d / 12 })));
      if (on('cello')) kit.tone(out, t, hz(chord[0] + 12), long, 0.045, { type: 'sawtooth', open: 420, attack: 0.25, hold: 0.6, wobble: 9, rate: 4.8, from: hz(chord[0] + 12) * 0.985, slide: 0.2, pan: 0.15 });
      if (on('choir')) [1, 3].forEach(k => kit.tone(out, t, hz(chord[k] + 12), EIGHTH * 6.8, 0.020, { type: 'triangle', attack: 0.7, hold: 0.8, wobble: 14, rate: 4.6, open: 1500, pan: k === 1 ? -0.5 : 0.5 }));
      if (on('drums') && (mid || bar % 4 === 0)) { kit.tone(out, t, 46, 1.1, 0.42, { from: 95, slide: 0.07 }); kit.noise(out, t, 0.5, 0.05, 180, { type: 'lowpass' }); }
    }
    if (i === 2 || i === 4) {
      [1, 2, 3].forEach((k, late) => kit.tone(out, t + late * 0.012, hz(chord[k]), 0.16, 0.058, { type: 'triangle', open: 2600, shut: 500, pan: i === 2 ? -0.3 : 0.3 }));
      if (on('feet')) { kit.noise(out, t + 0.01, 0.09, 0.05, 520, { type: 'lowpass' }); kit.noise(out, t + 0.03, 0.05, 0.016, 2600); }      // someone walking behind
    }
    if (on('glint') && i === 5 && bar % 2 === 0) kit.tone(out, t, hz(chord[2 + bar / 2 % 2] + 24), 0.9, 0.020, { pan: bar % 4 ? -0.6 : 0.6 });      // a firefly
    if (on('heart') && bar % 2 === 0 && i < 2) kit.tone(out, t, 48, 0.24, i ? 0.20 : 0.30, { from: 78, slide: 0.05 });
    const note = TUNE[bar][i];
    if (note && !(mid && on('voice'))) kit.box(out, t, note, 0.13, i % 2 ? 0.25 : -0.2);
    if (note && mid && on('voice')) {                     // in the middle part, somebody sings it
      let len = 1;
      while (i + len < BAR && !TUNE[bar][i + len]) len++;
      kit.tone(out, t, hz(note), EIGHTH * (len + 0.6), 0.072, { from: hz(note) * 0.985, slide: 0.14, attack: 0.09, hold: 0.22, wobble: 14, open: 2600 });
      kit.box(out, t, note, 0.05, -0.2);
    }
    if (on('bells') && i === 3 && bar % 2) kit.box(out, t, chord[3] + 24, 0.045, 0.55);
    if (on('bells') && mid && i === 5) kit.box(out, t, chord[2] + 24, 0.032, -0.55);
  }

  /* ── The forest's sounds ──────────────────────────────────
     ms: how long it sounds, then it rests. tail: what the echo adds. */
  // Meeting a Wanderer: the breath in, the drop, then a chord that is his.
  const meet = chord => ({ ms: 3300, tail: 0.8, rest: 0, make: (k, t) => {
    k.noise(k.effects, t, 0.55, 0.20, 300, { to: 3800, attack: 0.5 }); k.tone(k.effects, t, 420, 0.55, 0.05, { from: 70, slide: 0.54, attack: 0.4 });
    k.tone(k.effects, t + 0.56, 41, 1.9, 0.5, { from: 130, slide: 0.09 }); k.noise(k.effects, t + 0.56, 0.5, 0.2, 260, { type: 'lowpass' });
    chord.forEach((m, i) => { k.box(k.effects, t + 0.62 + i * 0.13, m + 12, 0.15, i / 2.5 - 0.8); k.tone(k.effects, t + 0.6, hz(m), 2.6, 0.035, { type: 'sawtooth', open: 900, attack: 0.3, detune: i * 4 - 8 }); });
  } });
  const ring = (notes, gap, level) => (k, t) => notes.forEach((m, i) => k.box(k.effects, t + i * gap, m, level, i ? 0.25 : -0.25));
  const SOUNDS = {
    light: { ms: 500, rest: 700, make: (k, t) => k.noise(k.effects, t, 0.5, 0.09, 1500, { to: 240 }) },          // the light goes out near Booha
    step: { ms: 90, rest: 150, tail: 0.25, make: (k, t) => k.noise(k.effects, t, 0.08, 0.07, 420, { to: 160, type: 'lowpass' }) },      // a footprint
    woke: { ms: 1900, make: (k, t) => { k.noise(k.effects, t, 1.1, 0.07, 260, { to: 1500, attack: 0.8 }); [51, 58, 63, 67, 70, 75].forEach((m, i) => k.box(k.effects, t + 0.9 + i * 0.09, m + 12, 0.075, i / 3 - 0.8)); } },
    meet1: meet([55, 60, 63, 67, 74]), meet2: meet([54, 60, 63, 69, 72]), meet3: meet([51, 58, 61, 65, 70]),
    meet4: meet([56, 60, 63, 67, 75]), meet5: meet([53, 60, 65, 68, 72]), meet6: meet([55, 59, 62, 65, 71]),
    bubble: { ms: 300, rest: 60, tail: 0.9, make: ring([79, 84], 0.07, 0.09) },      // he says something
    hello: { ms: 600, rest: 60, make: ring([75, 79, 82, 87], 0.09, 0.09) },          // the first time this week
    page: { ms: 160, rest: 40, tail: 0.7, make: (k, t) => { k.noise(k.effects, t, 0.2, 0.08, 2600, { to: 900, attack: 0.05 }); k.box(k.effects, t + 0.06, 72, 0.05); } },
    bell: { ms: 520, rest: 1300, tail: 0.6, make: (k, t) => { [[640, 0.045, 0.5], [952, 0.022, 0.3], [1540, 0.009, 0.16]].forEach(([f, level, long]) => { k.tone(k.effects, t, f, long, level); k.tone(k.effects, t + 0.19, f * 0.985, long * 0.8, level * 0.6); }); } },      // Jinguru Kan is walking
    whistle: { ms: 620, rest: 2500, tail: 0.9, make: (k, t) => { k.tone(k.effects, t, 1480, 0.26, 0.028, { from: 1180, slide: 0.2, attack: 0.04 }); k.tone(k.effects, t + 0.3, 1180, 0.34, 0.024, { from: 1660, slide: 0.28, attack: 0.03 }); } },      // Whistler is somewhere else
    leave: { ms: 350, rest: 0, tail: 0.5, make: (k, t) => { k.tone(k.effects, t, 150, 0.35, 0.10, { from: 330, slide: 0.3, type: 'triangle' }); k.noise(k.effects, t, 0.3, 0.06, 1300, { to: 250 }); } },
  };

  const tune = { name: 'karasuki-music', key: 'booha_karasuki_music_position', build, step, STEPS, LENGTH: EIGHTH, BAR, PIECE: 36, TAIL: 4.4, SOUNDS, FIRST: ['step', 'light', 'bubble', 'page', 'leave', 'hello', 'woke'] };
  let loudness = () => 1;

  /* Browsers wait for a tap before they play. Any tap will do, and students tap
     at once to walk, so the button comes only if it is still silent after a while. */
  let button = null, waiting = 0;
  function blocked(yes) {
    root.clearTimeout(waiting);
    if (button) button.hidden = true;
    if (yes) waiting = root.setTimeout(showButton, 2500);
  }
  function showButton() {
    if (!button) {
      button = root.document.createElement('button');
      button.id = 'karaMusicResume'; button.type = 'button';
      button.setAttribute('aria-label', '音楽を再開 / Resume music');
      button.textContent = '♪ おんがくを さいかい / Resume music';
      button.style.cssText = 'position:fixed;right:calc(12px + env(safe-area-inset-right,0px));bottom:calc(10px + env(safe-area-inset-bottom,0px));z-index:8100;min-height:44px;padding:0 14px;border:1px solid #d9b877;border-radius:22px;color:#fdf0cf;background:rgba(8,11,14,.92);font:700 14px/1.25 system-ui,sans-serif;cursor:pointer;';
      button.addEventListener('click', () => band.play());
      root.document.body.appendChild(button);
    }
    button.hidden = false;
  }

  const band = root.BoohaBand && root.document ? root.BoohaBand.create(Object.assign({ level: () => loudness(), blocked }, tune)) : null;

  root.KarasukiMusic = Object.freeze(Object.assign({
    play() {}, stop() {}, park() {}, sound: () => false, state: () => ({ how: 'none' }),
  }, band, { follow(fn) { loudness = fn; }, tune, JOINS, TUNE, BARS }));
})(typeof window !== 'undefined' ? window : globalThis);
