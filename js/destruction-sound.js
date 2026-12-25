/* Booha Destruction: every sound effect, made in code (no audio files).

   The engine says what happened: DestructionSound.play('break', { mat, n, x }).
   This file decides what that sounds like and puts it left or right, where x is.
   Two instruments do nearly everything: note() is a pitched voice that can
   slide, hiss() is shaped noise (crunch, whoosh, thuds).

   Rewards ring in the key of the song that is running: setHome(). The more
   blocks one shot breaks, the higher the bells climb.
   check() rebuilds the sound if it dies. Songs are in destruction-songs.js,
   the band in destruction-music.js. */
(function () {
  'use strict';

  const VOLUME = { master: 0.95, effects: 2.1, music: 0.62 };
  const MAX_VOICES = 44, KEPT_FOR_MUSIC = 10;      // old iPads get a ceiling
  const STAGE_W = 1280;

  let ac = null, out = null, effects = null, music = null, ear = null, noise = null;
  let voices = 0, muted = false, home = 0, whistle = null;
  const last = {}, watchers = [];

  const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const now = () => (ac ? ac.currentTime : 0);
  const times = (n, fn) => { for (let i = 0; i < n; i++) fn(i); };

  // The app's shared context: it wakes on a tap, comes back after a phone call,
  // and plays with the iPad's silent switch on. Nothing is booked while it is
  // held up, or it would all burst out later.
  let woke = false;
  function wake() {
    try {
      if (!ac) {
        const shared = window.BoohaSFX && window.BoohaSFX.context();
        const Ctor = window.AudioContext || window.webkitAudioContext;
        const found = shared || (Ctor ? new Ctor() : null);
        if (!found) return false;
        build(found);
      }
      if (ac.state !== 'running' && ac.state !== 'closed') {
        const p = ac.resume();
        if (p && p.catch) p.catch(() => {});
      }
      if (ac.state === 'running') woke = true;
      return ac.state === 'running' || !woke;
    } catch (_) { return false; }
  }

  function limiter(threshold, ratio, knee, release) {
    const l = ac.createDynamicsCompressor();
    l.threshold.value = threshold; l.ratio.value = ratio; l.knee.value = knee;
    l.attack.value = 0.003; l.release.value = release;
    return l;
  }
  // Effects and music have a limiter each, so a collapse can't push the band
  // down. No filter may live in this shared path (see invaders-sound.js).
  function build(context) {
    ac = context;
    Object.keys(last).forEach(k => { delete last[k]; });
    const end = limiter(-3, 20, 0, 0.1);
    out = ac.createGain(); out.gain.value = muted ? 0 : VOLUME.master;
    out.connect(end); end.connect(ac.destination);
    effects = ac.createGain(); effects.gain.value = VOLUME.effects;
    const fx = limiter(-12, 10, 8, 0.14);
    effects.connect(fx); fx.connect(out);
    music = ac.createGain(); music.gain.value = VOLUME.music;
    const band = limiter(-12, 6, 8, 0.2);
    music.connect(band); band.connect(out);
    ear = ac.createAnalyser ? ac.createAnalyser() : null;
    if (ear && ear.getFloatTimeDomainData) { ear.fftSize = 2048; end.connect(ear); } else ear = null;
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  // ── The safety net ─────────────────────────────────────────
  // Twice a second: is the sound still alive? If not, build it again.
  const heart = { nextAt: 0, wave: null, dead: 0, ends: [], clock: -1, stuck: 0 };
  function check(wall) {                 // wall = seconds on the page's own clock
    if (!ac || !out || ac.state !== 'running') { heart.clock = -1; heart.stuck = heart.dead = 0; return; }
    if (wall < heart.nextAt) return;
    heart.nextAt = wall + 0.5;
    heart.stuck = ac.currentTime === heart.clock ? heart.stuck + 1 : 0;
    heart.clock = ac.currentTime;
    if (heart.stuck >= 3) {              // says it runs, but its clock stands still
      heart.stuck = 0;
      try { ac.suspend().then(() => ac.resume()).catch(() => {}); } catch (_) {}
      return;
    }
    heart.ends = heart.ends.filter(t => t > now());     // voices that never said goodbye
    if (voices > heart.ends.length + 4) voices = heart.ends.length;
    if (!ear || muted) { heart.dead = 0; return; }
    heart.wave = heart.wave || new Float32Array(ear.fftSize);
    ear.getFloatTimeDomainData(heart.wave);
    let broken = false, silent = true;
    for (const v of heart.wave) { if (!Number.isFinite(v)) { broken = true; break; } if (v !== 0) silent = false; }
    heart.dead = !broken && silent && voices > 2 ? heart.dead + 1 : 0;
    if (broken || heart.dead >= 3) rebuild();
  }
  function rebuild() {
    heart.dead = 0; endFall();
    [out, effects, music].forEach(old => { try { old.disconnect(); } catch (_) {} });
    voices = 0; heart.ends = [];
    build(ac);
    watchers.forEach(fn => fn());        // the band joins the new sound
  }

  // ── The two instruments ────────────────────────────────────
  // when = clock time, at = seconds after it, x = place on the stage, out = bus.
  function finish(source, gain, o, start, dur) {
    let end = gain;
    if (o.x != null && ac.createStereoPanner) {
      const pan = ac.createStereoPanner();
      pan.pan.value = clamp((o.x / STAGE_W) * 2 - 1, -1, 1) * 0.7;
      gain.connect(pan); end = pan;
    }
    end.connect(o.out || effects);
    voices++; heart.ends.push(start + dur + 0.03);
    source.onended = () => { voices = Math.max(0, voices - 1); try { end.disconnect(); } catch (_) {} };
    source.start(start);
    source.stop(start + dur + 0.03);
  }
  function envelope(g, start, dur, level, attack) {
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), start + Math.min(attack, dur * 0.7));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  }
  const full = o => voices >= MAX_VOICES - (o.out ? 0 : KEPT_FOR_MUSIC);
  function note(o) {
    if (!ac || full(o)) return;
    const start = (o.when == null ? now() : o.when) + (o.at || 0), dur = o.dur || 0.12;
    const osc = ac.createOscillator(), g = ac.createGain();
    osc.type = o.type || 'triangle';
    osc.frequency.setValueAtTime(Math.max(20, o.f), start);
    if (o.via) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.via), start + dur * 0.35);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), start + dur);
    if (o.wobble) {                      // [times per second, Hz up and down]
      const lfo = ac.createOscillator(), depth = ac.createGain();
      lfo.frequency.value = o.wobble[0]; depth.gain.value = o.wobble[1];
      lfo.connect(depth); depth.connect(osc.frequency);
      lfo.start(start); lfo.stop(start + dur + 0.03);
    }
    envelope(g, start, dur, o.g || 0.1, o.attack || 0.005);
    if (o.mouth) {                       // a filter that opens and closes like a mouth
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = o.q || 5;
      lp.frequency.setValueAtTime(o.mouth, start);
      if (o.mouthTo) lp.frequency.exponentialRampToValueAtTime(o.mouthTo, start + dur);
      osc.connect(lp); lp.connect(g);
    } else osc.connect(g);
    finish(osc, g, o, start, dur);
  }
  function hiss(o) {
    if (!ac || full(o)) return;
    const start = (o.when == null ? now() : o.when) + (o.at || 0), dur = Math.min(0.95, o.dur || 0.1);
    const src = ac.createBufferSource(), band = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noise;
    band.type = o.kind || 'bandpass'; band.Q.value = o.q || 0.8;
    band.frequency.setValueAtTime(o.f, start);
    if (o.to) band.frequency.exponentialRampToValueAtTime(o.to, start + dur);
    envelope(g, start, dur, o.g || 0.1, o.attack || 0.004);
    src.connect(band); band.connect(g);
    finish(src, g, o, start, dur);
  }
  function bell(midi, o) {               // a music box note and its glassy top
    const g = (o && o.g) || 0.1;
    note(Object.assign({ dur: 0.3 }, o, { f: hz(midi), g }));
    note(Object.assign({}, o, { f: hz(midi) * 3.01, dur: 0.09, type: 'sine', g: g * 0.3 }));
  }
  // Step n of a scale that can't sound wrong, in the song's own key.
  const SAFE = [0, 2, 4, 7, 9];
  const step = n => 72 + home + 12 * Math.floor(n / 5) + SAFE[((n % 5) + 5) % 5];
  const chord = (at, dur, g) => [0, 4, 7, 12].forEach(up => note({ f: hz(60 + home + up), dur, at, type: 'sawtooth', mouth: 2000, g }));
  // A ghost's vowel: a buzzing throat behind an opening mouth.
  const sing = (f, via, to, dur, o) => note(Object.assign({ f, via, to, dur, type: 'sawtooth', mouth: 600, mouthTo: 1300, g: 0.24, attack: 0.02 }, o));

  // ── The ghosts ─────────────────────────────────────────────
  // What each one shouts as it leaves the sling...
  const SHOUT = {
    booha(x) { sing(300, 420, 280, 0.16, { x }); sing(430, 560, 470, 0.3, { x, at: 0.17, mouth: 900, mouthTo: 1700 }); hiss({ f: 1500, dur: 0.05, g: 0.06, at: 0.16, x }); },
    heavy(x) { sing(120, 135, 66, 0.4, { x, mouth: 420, mouthTo: 700, g: 0.4 }); note({ f: 60, to: 45, dur: 0.4, type: 'square', mouth: 300, g: 0.16, x }); },
    rock(x) { sing(96, 120, 84, 0.42, { x, wobble: [38, 26], mouth: 800, g: 0.32 }); times(5, i => hiss({ f: rand(500, 1300), dur: 0.05, g: 0.13, at: i * 0.07, x })); },
    ice(x) { times(6, i => note({ f: 1500 + i * 210, dur: 0.16, type: 'sine', wobble: [23, 60], g: 0.06, at: i * 0.035, x })); sing(620, 700, 610, 0.3, { x, wobble: [19, 40], g: 0.1 }); },
    fire(x) { hiss({ f: 300, to: 2800, dur: 0.5, g: 0.34, attack: 0.18, x }); sing(170, 330, 520, 0.42, { x, wobble: [27, 24], g: 0.18, mouthTo: 2200 }); },
    princess(x) { [0, 0.09, 0.18, 0.3].forEach((at, i) => sing(720 + i * 90, 1000 + i * 110, 860 + i * 90, 0.09, { x, at, mouth: 1500, mouthTo: 2600, g: 0.12 })); },
    rainbow(x) { times(8, i => bell(step(i), { at: i * 0.036, g: 0.09, dur: 0.22, x })); },
    nightmare(x) { sing(90, 74, 62, 0.8, { x, attack: 0.4, mouth: 300, g: 0.3 }); sing(127, 105, 88, 0.8, { x, attack: 0.45, mouth: 420, g: 0.16 }); hiss({ f: 2600, to: 300, dur: 0.6, g: 0.09, attack: 0.4, x }); },
    monster(x) { sing(105, 175, 88, 0.55, { x, wobble: [31, 28], mouth: 700, mouthTo: 420, q: 7, g: 0.4 }); },
    ultimate(x) { [0, 4, 7, 12, 16].forEach((up, i) => sing(hz(48 + home + up), hz(60 + home + up), hz(60 + home + up), 0.6, { x, at: i * 0.03, g: 0.075, attack: 0.14, mouthTo: 2600 })); }
  };
  // ...and how each one leaves. Only Ultimate sounds like a bomb.
  const LEAVE = {
    booha(x) { sing(260, 440, 190, 0.5, { x, wobble: [7, 12], g: 0.24 }); hiss({ f: 900, to: 2600, dur: 0.22, g: 0.16, at: 0.3, x }); },
    heavy(x) { note({ f: 150, to: 34, dur: 0.5, type: 'sine', g: 0.62, x }); hiss({ f: 420, to: 90, dur: 0.34, kind: 'lowpass', g: 0.4, x }); [0.12, 0.2, 0.31].forEach(at => note({ f: rand(120, 200), to: 70, dur: 0.07, type: 'square', mouth: 700, g: 0.12, at, x })); },
    rock(x) { times(11, i => { const f = rand(320, 900) * (1 - i * 0.045); note({ f, to: f * 0.6, dur: 0.05, type: 'square', mouth: 1400, g: 0.16 - i * 0.01, at: i * i * 0.006 + rand(0, 0.02), x }); }); hiss({ f: 700, to: 200, dur: 0.35, g: 0.2, x }); },
    ice(x) { hiss({ f: 6500, to: 3000, dur: 0.12, g: 0.22, x }); times(9, i => note({ f: rand(1800, 4600), dur: 0.22, type: 'sine', g: 0.06, at: i * 0.045, x })); },
    fire(x) { note({ f: 130, to: 50, dur: 0.3, type: 'sine', g: 0.4, x }); hiss({ f: 1700, to: 240, dur: 0.6, g: 0.34, x }); times(8, i => hiss({ f: rand(1800, 5200), dur: 0.025, g: 0.16, at: 0.1 + i * 0.07, x })); },
    princess(x) { [0, 2, 4, 5, 7, 9].forEach((n, i) => { bell(step(n), { at: i * 0.06, g: 0.09, dur: 0.4, x }); note({ f: 900 + i * 120, to: 1600 + i * 120, dur: 0.05, type: 'sine', g: 0.08, at: 0.3 + i * 0.07, x }); }); },
    rainbow(x) { [0, 2, 4, 5, 7, 9, 10].forEach((n, i) => note({ f: hz(step(n)), via: hz(step(n) + 0.4), to: hz(step(n)), dur: 0.7 - i * 0.05, type: 'sine', g: 0.075, at: i * 0.03, x })); hiss({ f: 1200, to: 6500, dur: 0.6, g: 0.08, attack: 0.3, x }); },
    nightmare(x) { hiss({ f: 220, to: 3600, dur: 0.46, g: 0.34, attack: 0.42, x }); note({ f: 60, to: 420, dur: 0.46, type: 'sawtooth', mouth: 500, mouthTo: 1800, g: 0.16, attack: 0.4, x }); note({ f: 98, to: 40, dur: 0.5, type: 'sine', g: 0.5, at: 0.48, x }); note({ f: 139, to: 57, dur: 0.6, type: 'sawtooth', mouth: 600, g: 0.16, at: 0.48, x }); },
    monster(x) { sing(120, 96, 150, 0.22, { x, mouth: 400, g: 0.2, attack: 0.1 }); sing(88, 150, 58, 0.5, { x, at: 0.23, wobble: [27, 34], mouth: 620, mouthTo: 1100, q: 6, g: 0.55, attack: 0.02 }); note({ f: 170, via: 130, to: 74, dur: 0.46, type: 'square', mouth: 700, wobble: [23, 30], g: 0.2, at: 0.23, x }); hiss({ f: 420, to: 160, dur: 0.4, g: 0.24, at: 0.23, x }); },
    ultimate(x) { note({ f: 190, to: 26, dur: 1.1, type: 'sine', g: 0.8, x }); hiss({ f: 3200, to: 110, dur: 0.95, kind: 'lowpass', g: 0.6, x }); hiss({ f: 700, to: 90, dur: 0.8, g: 0.34, at: 0.07, x }); chord(0.05, 0.9, 0.07); times(7, i => bell(step(12 - i), { at: 0.25 + i * 0.07, g: 0.06, x })); }
  };

  // ── The blocks ─────────────────────────────────────────────
  // The six kinds are in destruction-blocks.js. hard = 0 to 1.
  const HIT = {
    cracker(o) { const g = 0.2 + 0.3 * o.hard; times(3, i => hiss({ f: rand(1300, 3400), dur: 0.032, g, at: i * 0.016, x: o.x })); note({ f: 240 * o.k, to: 110, dur: 0.07, type: 'square', mouth: 1100, g: g * 0.8, x: o.x }); },
    bell(o) { const g = 0.1 + 0.16 * o.hard, f = hz(55 + home) * o.k; [[1, 0.7, 1], [2.02, 0.5, 0.5], [2.98, 0.32, 0.36], [4.2, 0.2, 0.2]].forEach(([m, dur, k]) => note({ f: f * m, to: f * m * 0.99, dur, type: 'sine', g: g * k, x: o.x })); hiss({ f: 1900, dur: 0.025, g, x: o.x }); },
    bubble(o) { const g = 0.1 + 0.12 * o.hard; note({ f: 1250 * o.k, to: 2100 * o.k, dur: 0.06, type: 'sine', g, x: o.x }); note({ f: 2600 * o.k, dur: 0.16, type: 'sine', g: g * 0.4, at: 0.03, x: o.x }); },
    jelly(o) { const g = 0.16 + 0.18 * o.hard; note({ f: 170 * o.k, via: 360 * o.k, to: 210 * o.k, dur: 0.3, wobble: [19, 60], g, x: o.x }); note({ f: 520 * o.k, via: 1000 * o.k, to: 640 * o.k, dur: 0.24, type: 'sine', wobble: [19, 150], g: g * 0.35, x: o.x }); },
    whoopee(o) { note({ f: 150 * o.k, to: 105, dur: 0.12, type: 'square', mouth: 520, wobble: [34, 26], g: 0.2, x: o.x }); },
    hiccup(o) { note({ f: 320 * o.k, via: 520 * o.k, to: 300 * o.k, dur: 0.14, wobble: [26, 40], g: 0.24, x: o.x }); }
  };
  const BREAK = {
    cracker(x) { times(7, i => hiss({ f: rand(900, 4200), dur: 0.045, g: 0.42 - i * 0.04, at: i * 0.017 + rand(0, 0.012), x })); note({ f: 210, to: 70, dur: 0.13, type: 'square', mouth: 1000, g: 0.24, x }); },
    bell(x) { const f = hz(48 + home); [[1, 0.9, 0.26], [2.4, 0.6, 0.13], [3.9, 0.4, 0.08], [5.4, 0.25, 0.05]].forEach(([m, dur, g]) => note({ f: f * m, to: f * m * 0.94, dur, type: 'sine', g, x })); hiss({ f: 800, to: 180, dur: 0.24, g: 0.34, x }); },
    bubble(x) { times(8, i => { const f = rand(700, 1900); note({ f, to: f * 1.9, dur: 0.045, type: 'sine', g: 0.13, at: i * 0.024 + rand(0, 0.015), x }); }); hiss({ f: 5600, dur: 0.05, g: 0.12, x }); },
    jelly(x) { note({ f: 420, to: 90, dur: 0.2, type: 'sine', g: 0.36, x }); note({ f: 120, via: 300, to: 160, dur: 0.22, type: 'sine', wobble: [24, 50], g: 0.26, at: 0.09, x }); hiss({ f: 1100, to: 350, dur: 0.12, kind: 'lowpass', g: 0.24, x }); },
    whoopee(x) { hiss({ f: 900, to: 300, dur: 0.12, g: 0.2, x }); },
    hiccup(x) { note({ f: 300, via: 720, to: 120, dur: 0.24, type: 'sine', g: 0.3, x }); times(4, i => note({ f: 500 + i * 210, to: 260, dur: 0.06, type: 'square', mouth: 1500, g: 0.12, at: 0.04 + i * 0.03, x })); }
  };
  const of = (table, mat) => table[mat] || table.cracker;

  // ── Everything else ────────────────────────────────────────
  const SFX = {
    // The sling
    grab() { note({ f: 190, via: 250, to: 210, dur: 0.12, type: 'sawtooth', mouth: 900, g: 0.12, x: 190 }); },
    stretch(o) { const f = 150 + 300 * o.k; note({ f, via: f * 1.35, to: f * 1.1, dur: 0.09, type: 'sawtooth', mouth: 700 + 900 * o.k, q: 9, wobble: [47, 24], g: 0.05 + 0.07 * o.k, x: 190 }); },
    letgo() { note({ f: 300, to: 120, dur: 0.13, g: 0.16, x: 190 }); },
    twang(o) {
      const f = 210 + 160 * (o.k || 0);
      hiss({ f: 600, to: 3200, dur: 0.2, g: 0.24, attack: 0.03, x: 260 });
      note({ f: f * 1.4, to: f * 0.7, dur: 0.36, type: 'sawtooth', mouth: 2800, mouthTo: 300, wobble: [28, f * 0.07], g: 0.22, x: 190 });
    },
    shout(o) { (SHOUT[o.who] || SHOUT.booha)(o.x == null ? 260 : o.x); },
    leave(o) { (LEAVE[o.who] || LEAVE.booha)(o.x); },

    // Blocks
    hit(o) { of(HIT, o.mat)({ x: o.x, hard: clamp(o.hard, 0, 1), k: rand(0.94, 1.08) }); },
    break(o) {                           // the block, and a bell for the count so far
      of(BREAK, o.mat)(o.x);
      const n = Math.min(14, (o.n || 1) - 1);
      bell(step(n), { g: 0.11, dur: 0.34, at: 0.03, x: o.x });
      if (o.n >= 5) bell(step(n + 2), { g: 0.07, dur: 0.3, at: 0.09, x: o.x });
    },
    rubble() { times(9, i => { const f = rand(90, 260), x = rand(700, 1200); note({ f, to: f * 0.55, dur: 0.07, type: 'square', mouth: 900, g: 0.15, at: i * 0.05 + rand(0, 0.03), x }); hiss({ f: rand(300, 1100), dur: 0.05, g: 0.13, at: i * 0.05, x }); }); },
    land(o) { const h = clamp(o.hard, 0, 1); note({ f: 150 + 60 * h, to: 46, dur: 0.14 + 0.1 * h, type: 'sine', g: 0.2 + 0.34 * h, x: o.x }); hiss({ f: 500, to: 160, dur: 0.09, kind: 'lowpass', g: 0.12 + 0.2 * h, x: o.x }); },
    bounce(o) { const h = clamp(o.hard, 0, 1), f = 130 + 130 * h; note({ f, via: f * 2.3, to: f * 1.3, dur: 0.16 + 0.16 * h, wobble: [18, 40], g: 0.16 + 0.2 * h, x: o.x }); note({ f: 90, to: 50, dur: 0.1, type: 'sine', g: 0.3 * h + 0.1, x: o.x }); },
    roll(o) { note({ f: 95 + 50 * o.k, to: 70, dur: 0.05, type: 'sine', g: 0.05 + 0.09 * o.k, x: o.x }); hiss({ f: 380 + 500 * o.k, dur: 0.04, g: 0.03 + 0.05 * o.k, x: o.x }); },
    // The weird ones
    ring(o) { const n = step((o.n - 1) * 2); [[1, 0.9, 0.2], [2.76, 0.5, 0.08], [5.4, 0.25, 0.04]].forEach(([m, dur, g]) => note({ f: hz(n) * m, to: hz(n) * m * 0.997, dur, type: 'sine', g, x: o.x })); if (o.n >= 3) [2, 4, 7].forEach((up, i) => bell(step((o.n - 1) * 2 + up), { at: 0.05 + i * 0.05, g: 0.09, dur: 0.6, x: o.x })); },
    boing(o) { note({ f: 150, via: 420, to: 210, dur: 0.42, type: 'sawtooth', mouth: 1100, wobble: [15, 90], g: 0.24, x: o.x }); note({ f: 300, via: 840, to: 420, dur: 0.36, type: 'sine', wobble: [15, 160], g: 0.12, x: o.x }); },
    pfft(o) { const f = rand(88, 128); note({ f, via: f * 1.25, to: f * 0.62, dur: rand(0.42, 0.62), type: 'sawtooth', mouth: 620, mouthTo: 1300, q: 5, wobble: [31, f * 0.36], g: 0.5, x: o.x }); note({ f: f * 2.02, to: f * 1.2, dur: 0.4, type: 'square', mouth: 900, wobble: [27, f * 0.5], g: 0.16, x: o.x }); hiss({ f: 700, to: 240, dur: 0.44, g: 0.2, x: o.x }); },
    hic(o) { sing(260, 620, 540, 0.13, { x: o.x, mouth: 700, mouthTo: 1900, g: 0.42, attack: 0.01 }); note({ f: 180, to: 60, dur: 0.05, type: 'square', mouth: 900, g: 0.2, at: 0.12, x: o.x }); note({ f: 240, via: 700, to: 420, dur: 0.24, type: 'sine', g: 0.16, at: 0.1, x: o.x }); },
    nope(o) { [0, 0.09].forEach((at, i) => note({ f: 230 - i * 60, to: 190 - i * 60, dur: 0.09, type: 'square', mouth: 1200, g: 0.2, at, x: o.x })); note({ f: 1900, dur: 0.12, type: 'sine', g: 0.07, x: o.x }); },

    // Tricks
    freeze(o) { hiss({ f: 2500, to: 7500, dur: 0.28, g: 0.17, attack: 0.1, x: o.x }); times(5, i => note({ f: 1400 + i * 330, dur: 0.13, type: 'sine', g: 0.06, at: i * 0.03, x: o.x })); },
    ignite(o) { hiss({ f: 500, to: 2600, dur: 0.26, g: 0.2, attack: 0.07, x: o.x }); times(3, i => hiss({ f: rand(2500, 5000), dur: 0.02, g: 0.13, at: 0.1 + i * 0.06, x: o.x })); },
    colors(o) { times(6, i => note({ f: hz(step(i * 2)), dur: 0.2, type: 'sine', g: 0.07, at: i * 0.028, x: o.x })); },
    split(o) { [0, 0.06, 0.12].forEach((at, i) => note({ f: 500 + i * 160, to: 1200 + i * 240, dur: 0.09, type: 'sine', g: 0.17, at, x: o.x })); },
    vanish(o) { note({ f: 1500, to: 90, dur: 0.26, type: 'sawtooth', mouth: 2600, mouthTo: 300, g: 0.18, x: o.x }); hiss({ f: 3000, to: 260, dur: 0.3, g: 0.2, x: o.x }); },
    grow(o) { const f = 90 + 14 * o.n; note({ f, via: f * 1.9, to: f * 1.5, dur: 0.22, type: 'sawtooth', mouth: 700, wobble: [22, 16], g: 0.2, x: o.x }); },
    fuse(o) { times(5, i => note({ f: 700 + i * 190, dur: 0.035, type: 'square', mouth: 2600, g: 0.13, at: i * 0.052, x: o.x })); note({ f: 80, to: 380, dur: 0.5, type: 'sawtooth', mouth: 500, mouthTo: 2200, g: 0.18, attack: 0.3, x: o.x }); },

    boo(o) {                             // the tap tricks (destruction-tricks.js)
      sing(230, 450, 180, 0.6, { x: o.x, mouth: 420, mouthTo: 1000, wobble: [7, 14], g: 0.42, attack: 0.03 });
      sing(345, 670, 270, 0.55, { x: o.x, mouth: 700, wobble: [6, 16], g: 0.2, attack: 0.04 });
      hiss({ f: 500, to: 1900, dur: 0.4, g: 0.26, attack: 0.05, x: o.x }); note({ f: 170, to: 50, dur: 0.26, type: 'sine', g: 0.4, x: o.x });
    },
    anvil(o) { note({ f: 1500, to: 190, dur: 0.42, type: 'sine', g: 0.2, x: o.x }); note({ f: 760, to: 95, dur: 0.42, g: 0.13, x: o.x }); },
    slam(o) { note({ f: 130, to: 30, dur: 0.5, type: 'sine', g: 0.75, x: o.x }); [523, 1318, 2210].forEach((f, i) => note({ f, to: f * 0.985, dur: 0.5 - i * 0.12, type: 'sine', g: 0.13 - i * 0.03, x: o.x })); hiss({ f: 900, to: 120, dur: 0.3, kind: 'lowpass', g: 0.5, x: o.x }); },
    drill(o) { note({ f: 118, to: 150, dur: 0.17, type: 'sawtooth', mouth: 1500, wobble: [55, 34], g: 0.24, x: o.x }); hiss({ f: 1900, to: 2700, dur: 0.16, g: 0.16, x: o.x }); },
    shatter(o) { hiss({ f: 7000, to: 2600, dur: 0.3, g: 0.34, x: o.x }); times(12, i => { const f = rand(1300, 4600); note({ f, to: f * 0.9, dur: 0.18, type: 'sine', g: 0.085, at: i * 0.026, x: o.x }); }); note({ f: 210, to: 60, dur: 0.2, type: 'sine', g: 0.4, x: o.x }); },
    flare(o) { hiss({ f: 260, to: 3000, dur: 0.42, g: 0.36, attack: 0.12, x: o.x }); note({ f: 120, to: 420, dur: 0.34, type: 'sawtooth', mouth: 700, mouthTo: 2400, wobble: [24, 18], g: 0.18, x: o.x }); },
    bubbles(o) { times(9, i => { const f = 420 + i * 120 + rand(0, 90); note({ f, to: f * 1.8, dur: 0.09, type: 'sine', g: 0.13, at: i * 0.036, x: o.x }); }); bell(step(7), { at: 0.12, g: 0.07, dur: 0.5, x: o.x }); },
    pop(o) { const f = rand(620, 980); note({ f, to: f * 2.3, dur: 0.05, type: 'sine', g: 0.24, x: o.x }); hiss({ f: 4200, dur: 0.02, g: 0.12, at: 0.03, x: o.x }); },
    appear(o) { hiss({ f: 300, to: 3400, dur: 0.12, g: 0.3, x: o.x }); sing(180, 520, 240, 0.4, { x: o.x, at: 0.06, mouth: 600, mouthTo: 1700, wobble: [9, 18], g: 0.36, attack: 0.02 }); note({ f: 150, to: 42, dur: 0.32, type: 'sine', g: 0.5, at: 0.06, x: o.x }); },
    open(o) { sing(110, 240, 200, 0.45, { x: o.x, wobble: [24, 18], mouth: 380, mouthTo: 1500, q: 6, g: 0.36 }); },
    chomp(o) { hiss({ f: 2600, to: 700, dur: 0.05, g: 0.36, x: o.x }); note({ f: 150 - o.n * 9, to: 62, dur: 0.12, type: 'square', mouth: 900, g: 0.3, x: o.x }); note({ f: 300 - o.n * 22, via: 170, to: 330 - o.n * 22, dur: 0.12, type: 'sine', g: 0.24, at: 0.07, x: o.x }); },
    pull(o) { hiss({ f: 200, to: 4200, dur: 0.72, g: 0.4, attack: 0.6, x: o.x }); note({ f: 55, to: 330, dur: 0.72, type: 'sawtooth', mouth: 300, mouthTo: 2400, wobble: [13, 16], g: 0.24, attack: 0.5, x: o.x }); times(8, i => bell(step(i + 2), { at: i * 0.085, g: 0.06, dur: 0.12, x: o.x })); },
    climb(o) { note({ f: hz(step(o.n * 2) - 12), via: hz(step(o.n * 2)), to: hz(step(o.n * 2)), dur: 0.16, type: 'sawtooth', mouth: 1700, g: 0.13, x: o.x }); hiss({ f: 900 + o.n * 350, to: 2600, dur: 0.18, g: 0.18, attack: 0.05, x: o.x }); },

    // The round
    start() { hiss({ f: 400, to: 2600, dur: 0.28, g: 0.11, attack: 0.18 }); [0, 2, 5].forEach((n, i) => bell(step(n), { g: 0.09, at: 0.1 + i * 0.07 })); },
    boss() { [0, 0.22, 0.44].forEach((at, i) => { note({ f: 72 - i * 6, to: 50, dur: 0.24, type: 'sawtooth', mouth: 420, g: 0.36, at }); hiss({ f: 260, dur: 0.12, kind: 'lowpass', g: 0.3, at }); }); sing(110, 98, 55, 0.9, { at: 0.66, wobble: [6, 5], g: 0.2 }); },
    lastone() { [0, 0.16].forEach(at => note({ f: 88, to: 58, dur: 0.12, type: 'sine', g: 0.5, at })); [0.4, 0.56].forEach(at => note({ f: 88, to: 58, dur: 0.12, type: 'sine', g: 0.4, at })); },
    win() {
      [0, 0.13, 0.26].forEach(t => chord(t, 0.11, 0.055)); chord(0.4, 0.95, 0.065);
      [0, 2, 3, 5, 7, 8, 10].forEach((n, i) => bell(step(n), { at: 0.4 + i * 0.075, g: 0.1, dur: 0.5 }));
      note({ f: hz(36 + home), dur: 0.9, type: 'sawtooth', mouth: 500, g: 0.2, at: 0.4 });
    },
    finale() { SFX.win(); [0, 0.13, 0.26].forEach(t => chord(1.4 + t, 0.11, 0.055)); chord(1.8, 1.7, 0.06); times(14, i => bell(step(i), { at: 1.8 + i * 0.07, g: 0.09, dur: 0.6 })); },
    lose() { [0, 0.2, 0.4].forEach((at, i) => note({ f: hz(64 + home - i), to: hz(63 + home - i - (i === 2 ? 5 : 0)), dur: i === 2 ? 0.6 : 0.18, type: 'sawtooth', mouth: 500, mouthTo: 1300, wobble: [6, i === 2 ? 14 : 4], g: 0.2, at })); },
    close() { sing(520, 640, 300, 0.7, { wobble: [6, 9], g: 0.2 }); },
    gold(o) { [0, 2, 4, 7].forEach((n, i) => bell(step(5 + n), { at: i * 0.055, g: 0.12, dur: 0.5, x: o.x })); times(6, i => note({ f: rand(3000, 5600), dur: 0.1, type: 'sine', g: 0.03, at: 0.1 + i * 0.04, x: o.x })); },
    star(o) {                            // slam! each one higher
      note({ f: 190 + o.i * 30, to: 62, dur: 0.14, type: 'sine', g: 0.24 }); hiss({ f: 2200, dur: 0.05, g: 0.1 });
      bell(step(4 + o.i * 2), { g: 0.13, dur: 0.45 }); bell(step(6 + o.i * 2), { g: 0.07, dur: 0.4, at: 0.04 });
    },
    miss() { hiss({ f: 3000, to: 500, dur: 0.3, g: 0.16, attack: 0.05 }); note({ f: 420, to: 250, dur: 0.22, type: 'sawtooth', mouth: 700, g: 0.12, at: 0.2 }); },
    unlock() { times(8, i => bell(step(i + (i % 2) * 2), { at: i * 0.08, g: 0.1, dur: 0.4 })); chord(0.66, 0.8, 0.05); },

    // Popup words (destruction-pop.js): letters climb, the finished word thumps
    letter(o) { bell(step(o.sad ? Math.max(-4, 2 - o.i) : Math.min(14, o.i + (o.pitch || 0))), { g: 0.06, dur: 0.15 }); },
    word(o) { note({ f: 230, to: 62, dur: 0.2, type: 'sine', g: 0.34 }); hiss({ f: 700, dur: 0.04, g: 0.13 }); if (!o.sad) [0, 2, 3, 5].forEach(n => note({ f: hz(step(n)), dur: 0.34, g: 0.05 })); },

    // Buttons
    click() { note({ f: 620, to: 780, dur: 0.045, g: 0.12 }); },
    pick(o) { bell(step(o.n || 0), { g: 0.11, dur: 0.14 }); },
    confirm() { bell(step(2), { g: 0.12, dur: 0.12 }); bell(step(5), { g: 0.12, at: 0.07 }); }
  };
  // Seconds before the same sound may play again. Breaks are short on purpose:
  // a whole tower going at once becomes a quick run up the scale.
  const GAPS = { hit: 0.09, break: 0.028, land: 0.045, bounce: 0.07, roll: 0.075, stretch: 0.05, rubble: 0.26, ignite: 0.12, freeze: 0.1, colors: 0.1, nope: 0.1, grow: 0.1, pop: 0.03, chomp: 0.05, ring: 0.05, boing: 0.08, pfft: 0.12, hic: 0.12, click: 0.05 };

  function play(kind, options) {
    if (muted || !SFX[kind] || !wake() || !effects) return;
    const t = now();
    if (GAPS[kind] && t - (last[kind] == null ? -9 : last[kind]) < GAPS[kind]) return;
    last[kind] = t;
    try { SFX[kind](options || {}); } catch (_) {}
  }

  // One whistle that follows a flying ghost: high up in the air, low by the grass.
  function fly(x, y, deep) {
    if (muted || !ac || ac.state !== 'running') { endFall(); return; }
    const t = now(), f = clamp((1500 - y * 1.7) * (deep ? 0.5 : 1), 150, 1700);
    if (!whistle) {
      const osc = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain();
      osc.type = deep ? 'triangle' : 'sine'; osc.frequency.value = f;
      lfo.frequency.value = 7; depth.gain.value = f * 0.015;
      lfo.connect(depth); depth.connect(osc.frequency);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(deep ? 0.07 : 0.034, t + 0.09);
      osc.connect(g); g.connect(effects); osc.start(); lfo.start();
      osc.onended = () => { try { g.disconnect(); } catch (_) {} };
      whistle = { osc, g, lfo };
    }
    whistle.osc.frequency.setTargetAtTime(f, t, 0.03);
  }
  function endFall() {
    if (!whistle) return;
    const { osc, g, lfo } = whistle, t = now();
    whistle = null;
    try {
      g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0.0001, t, 0.015);
      osc.stop(t + 0.1); lfo.stop(t + 0.1);
    } catch (_) {}
  }

  function setMuted(on) {
    muted = !!on;
    if (muted) endFall();
    if (out) out.gain.setTargetAtTime(muted ? 0.0001 : VOLUME.master, now(), 0.02);
  }
  if (document.addEventListener) document.addEventListener('visibilitychange', () => { if (document.hidden) endFall(); });

  window.DestructionSound = {
    play, fly, endFall, wake, check, setMuted, note, hiss, bell, hz, now,
    setHome(n) { home = ((n % 12) + 12) % 12; if (home > 6) home -= 12; },
    onRebuild(fn) { watchers.push(fn); },
    isMuted: () => muted, isRunning: () => !!ac && ac.state === 'running',
    context: () => ac, musicBus: () => music,
    kinds: Object.keys(SFX), ghosts: Object.keys(SHOUT), leaves: Object.keys(LEAVE),
    voices: () => voices, flying: () => !!whistle,
    build                                // tests and previews bring their own context
  };
})();
