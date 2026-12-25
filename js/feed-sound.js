/* Feed Booha: every sound effect, made in code (no audio files).

   The engine says what happened: FeedSound.play('cut', { x, pitch }). This file
   decides what that sounds like and puts it left or right, where x is.
   Two instruments do nearly everything: note() is a pitched voice that can
   slide, hiss() is shaped noise (wind, crunch, thuds).

   Every tuned sound (popup letters, chimes, fanfare) is played in the key of the
   song that is running, so rewards always fit the music: setHome().
   Songs are in feed-songs.js, the band in feed-music.js. */
(function () {
  'use strict';

  const VOLUME = { master: 1.2, effects: 1, front: 2.5, music: 0.95 };
  const MAX_VOICES = 48;             // old iPads get a ceiling

  let ac = null, out = null, effects = null, front = null, bus = null, music = null, noise = null;
  let stageW = 540, voices = 0, muted = false, home = 0, whistle = null;
  const last = {};

  const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const now = () => (ac ? ac.currentTime : 0);

  // The app's shared context: it wakes on a tap, comes back after a phone call,
  // and plays with the iPad's silent switch on.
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
      return true;
    } catch (_) { return false; }
  }

  function build(context) {
    ac = context;
    const limiter = ac.createDynamicsCompressor();
    limiter.threshold.value = -12; limiter.ratio.value = 10; limiter.knee.value = 8;
    limiter.attack.value = 0.003; limiter.release.value = 0.14;
    out = ac.createGain(); out.gain.value = muted ? 0 : VOLUME.master;
    out.connect(limiter); limiter.connect(ac.destination);
    effects = ac.createGain(); effects.gain.value = VOLUME.effects; effects.connect(out);
    front = ac.createGain(); front.gain.value = VOLUME.front; front.connect(out);
    bus = effects;
    music = ac.createGain(); music.gain.value = VOLUME.music; music.connect(out);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  // ── The two instruments ────────────────────────────────────
  // when = clock time, at = seconds after it, x = place on the stage, out = bus.
  function finish(source, gain, o, start, dur) {
    let end = gain;
    if (o.x != null && ac.createStereoPanner) {
      const pan = ac.createStereoPanner();
      pan.pan.value = clamp((o.x / stageW) * 2 - 1, -1, 1) * 0.6;
      gain.connect(pan); end = pan;
    }
    end.connect(o.out || bus);
    voices++;
    source.onended = () => { voices = Math.max(0, voices - 1); try { end.disconnect(); } catch (_) {} };
    source.start(start);
    source.stop(start + dur + 0.03);
  }
  function envelope(g, start, dur, level, attack) {
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), start + Math.min(attack, dur * 0.7));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  }
  function note(o) {
    // The band steps aside first when things get crowded.
    if (!ac || voices >= (o.out ? MAX_VOICES - 14 : MAX_VOICES)) return;
    const start = (o.when == null ? now() : o.when) + (o.at || 0), dur = o.dur || 0.12;
    const osc = ac.createOscillator(), g = ac.createGain();
    osc.type = o.type || 'triangle';
    osc.frequency.setValueAtTime(Math.max(20, o.f), start);
    if (o.via) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.via), start + dur * 0.35);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), start + dur);
    if (o.wobble) {                    // [times per second, Hz up and down]
      const lfo = ac.createOscillator(), depth = ac.createGain();
      lfo.frequency.value = o.wobble[0]; depth.gain.value = o.wobble[1];
      lfo.connect(depth); depth.connect(osc.frequency);
      lfo.start(start); lfo.stop(start + dur + 0.03);
    }
    envelope(g, start, dur, o.g || 0.1, o.attack || 0.005);
    if (o.mouth) {                     // a filter that opens and closes like a mouth
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = o.q || 5;
      lp.frequency.setValueAtTime(o.mouth, start);
      if (o.mouthTo) lp.frequency.exponentialRampToValueAtTime(o.mouthTo, start + dur);
      osc.connect(lp); lp.connect(g);
    } else osc.connect(g);
    finish(osc, g, o, start, dur);
  }
  function hiss(o) {
    if (!ac || voices >= (o.out ? MAX_VOICES - 14 : MAX_VOICES)) return;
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
  function bell(midi, o) {             // a music box note and its glassy top
    const g = (o && o.g) || 0.1;
    note(Object.assign({ dur: 0.3 }, o, { f: hz(midi), g }));
    note(Object.assign({}, o, { f: hz(midi) * 3.01, dur: 0.09, type: 'sine', g: g * 0.3 }));
  }

  // Step n of a scale that can't sound wrong, in the song's own key.
  const SAFE = [0, 2, 4, 7, 9];
  const step = n => 72 + home + 12 * Math.floor(n / 5) + SAFE[((n % 5) + 5) % 5];
  function chord(at, dur, g) { [0, 4, 7, 12].forEach(up => note({ f: hz(60 + home + up), dur, at, type: 'sawtooth', mouth: 2000, g })); }

  // ── What each thing sounds like ────────────────────────────
  const SFX = {
    // The rope
    cut(o) {                           // snip, then the rope twangs; long ropes are lower
      const f = clamp(38000 / (o.length || 130), 170, 560);
      hiss({ f: 5200, to: 2400, dur: 0.035, g: 0.22, x: o.x });
      note({ f: f * 1.35, to: f, dur: 0.34, type: 'sawtooth', mouth: 2600, mouthTo: 300, wobble: [26, f * 0.05], g: 0.17, x: o.x });
    },
tick(o) {                          // clockwork: tick, tock, tick, each a little higher
      const f = [1500, 1150, 1900][o.n] || 1500;
      note({ f, to: f * 0.8, dur: 0.05, type: 'square', mouth: 3400, g: 0.2, x: o.x }); hiss({ f: 4200, dur: 0.018, g: 0.2, x: o.x });
      note({ f: f * 0.5, dur: 0.03, type: 'square', mouth: 1800, g: 0.09, at: 0.08, x: o.x });
    },
    clasp(o) { hiss({ f: 5200, to: 2200, dur: 0.05, g: 0.3, x: o.x }); [1730, 2590, 3480].forEach((f, i) => note({ f, dur: 0.35 - i * 0.08, type: 'sine', g: 0.08, x: o.x })); note({ f: 260, to: 120, dur: 0.08, type: 'square', mouth: 1500, g: 0.2, x: o.x }); },
    gong(o) {                          // the brass disc
      const g = 0.14 + 0.2 * o.hard;
      [[131, 1.1, 1], [196.5, 0.9, 0.6], [354, 0.7, 0.42], [527, 0.5, 0.28], [811, 0.35, 0.18]].forEach(([f, dur, k]) => note({ f, to: f * 0.992, dur, type: 'sine', g: g * k, x: o.x }));
      hiss({ f: 1800, to: 700, dur: 0.06, g, x: o.x });
    },
    // The ending
    giant(o) { SFX.gulp(o); note({ f: 300, to: 48, dur: 0.6, type: 'sine', g: 0.42, at: 0.1, x: o.x }); [0.34, 0.5, 0.66].forEach(at => note({ f: 120, via: 260, to: 110, dur: 0.14, type: 'sine', g: 0.3, at, x: o.x })); },
    swell(o) {                         // a balloon that is much too full
      note({ f: 70, to: 210, dur: 2.5, type: 'sawtooth', mouth: 260, mouthTo: 1100, wobble: [9, 7], g: 0.2, attack: 0.6, x: o.x });
      for (let i = 0; i < 16; i++) note({ f: 420 + i * 45 + rand(-30, 30), via: 560 + i * 55, to: 400 + i * 45, dur: 0.09, type: 'sawtooth', mouth: 1500, q: 8, g: 0.05, at: 0.3 + i * (0.19 - i * 0.004), x: o.x });
    },
    bigburp(o) {
      [0, 0.02].forEach((late, i) => {
        note({ f: 78 + i * 39, via: 128 + i * 60, to: 40 + i * 20, dur: 1.7, type: i ? 'square' : 'sawtooth', mouth: 760, mouthTo: 300, q: 6, wobble: [26 + i * 5, 26], g: i ? 0.13 : 0.45, at: late, x: o.x });
      });
      hiss({ f: 420, to: 130, dur: 0.95, g: 0.3, x: o.x }); note({ f: 60, to: 28, dur: 1.2, type: 'sine', g: 0.4 });
    },
    patter(o) { bell(step(3 + Math.floor(rand(0, 9))), { g: 0.02 + 0.035 * o.hard, dur: 0.12, x: o.x }); },
    ending() {                         // the longest fanfare in the game
      SFX.fanfare({ at: 0 }); SFX.fanfare({ at: 1.25 });
      [0, 2, 4, 5, 7, 9, 10, 12, 14, 15].forEach((n, i) => bell(step(n), { g: 0.09, at: 2.4 + i * 0.09, dur: 0.5 }));
      [-12, 0, 4, 7, 12].forEach(up => note({ f: hz(60 + home + up), dur: 1.6, at: 3.2, type: 'sawtooth', mouth: 2400, mouthTo: 700, g: 0.055 }));
    },
    creak(o) { note({ f: 210, via: 330, to: 240, dur: 0.16, type: 'sawtooth', mouth: 900, q: 9, wobble: [47, 40], g: 0.028, x: o.x }); },
    levelIn() { hiss({ f: 500, to: 2600, dur: 0.26, g: 0.07, attack: 0.16 }); [0, 0.06, 0.12].forEach((at, i) => note({ f: 340 + i * 90, dur: 0.05, type: 'square', mouth: 1300, g: 0.03, at: 0.2 + at })); },

    // On the way down
    bounce(o) {                        // boi-oi-oing, higher for each pad in a row
      const up = Math.pow(1.19, Math.min(5, (o.combo || 1) - 1));
      note({ f: 150 * up, via: 430 * up, to: 230 * up, dur: 0.36, wobble: [17, 70], g: 0.3, x: o.x });
      note({ f: 450 * up, via: 1290 * up, to: 690 * up, dur: 0.3, type: 'sine', wobble: [17, 200], g: 0.12, x: o.x });
      note({ f: 95, to: 60, dur: 0.09, type: 'sine', g: 0.3, x: o.x });
    },
    bonk(o) { note({ f: 330, to: 170, dur: 0.08, type: 'square', mouth: 1100, g: 0.13, x: o.x }); hiss({ f: 900, dur: 0.03, g: 0.13, x: o.x }); },
    fan(o) {                           // a rattly old fan
      hiss({ f: 420, to: 1500, dur: 0.6, g: 0.42, attack: 0.12, x: o.x });
      for (let i = 0; i < 7; i++) note({ f: 118 + i * 9, dur: 0.045, type: 'sawtooth', mouth: 1300, g: 0.17, at: i * 0.07, x: o.x });
    },
    breeze(o) { hiss({ f: 600, to: 1100, dur: 0.62, g: 0.2, attack: 0.25, x: o.x }); for (let i = 0; i < 4; i++) note({ f: 150 + i * 4, dur: 0.05, type: 'sawtooth', mouth: 900, g: 0.045, at: i * 0.12, x: o.x }); },
    ooh(o) { note({ f: 430, via: 690, to: 640, dur: 0.2, type: 'sawtooth', mouth: 700, mouthTo: 1300, g: 0.07, attack: 0.03, x: o.x }); },

    // Booha eats: one sound for each popup word
    yum(o) { [0, 0.11, 0.22].forEach((at, i) => { note({ f: 250 - i * 14, via: 330, to: 215, dur: 0.1, type: 'sawtooth', mouth: 500, mouthTo: 1500, g: 0.2, at, x: o.x }); hiss({ f: 1300, dur: 0.03, g: 0.1, at, x: o.x }); }); },
    chomp(o) { [0, 0.13].forEach((at, i) => { for (let k = 0; k < 4; k++) hiss({ f: rand(1400, 3600), dur: 0.035, g: 0.24, at: at + k * 0.014, x: o.x }); note({ f: 230 - i * 40, to: 90, dur: 0.09, type: 'square', mouth: 1200, g: 0.17, at, x: o.x }); }); },
    gulp(o) { note({ f: 520, to: 120, dur: 0.17, type: 'sine', g: 0.32, x: o.x }); note({ f: 150, via: 420, to: 260, dur: 0.15, type: 'sine', g: 0.28, at: 0.17, x: o.x }); note({ f: 900, to: 500, dur: 0.04, type: 'sine', g: 0.1, at: 0.31, x: o.x }); },
    tasty(o) { hiss({ f: 700, to: 3000, dur: 0.2, g: 0.24, q: 3, attack: 0.09, x: o.x }); [0.2, 0.32].forEach(at => { hiss({ f: 2500, dur: 0.035, g: 0.36, q: 3, at, x: o.x }); note({ f: 700, to: 1500, dur: 0.06, type: 'sine', g: 0.22, at, x: o.x }); }); },
    light(o) {                         // each light rings higher than the last
      bell(step(3 + o.n * 2), { g: 0.15, dur: 0.45, x: o.x });
      bell(step(5 + o.n * 2), { g: 0.09, dur: 0.5, at: 0.06, x: o.x });
      for (let i = 0; i < 4; i++) note({ f: rand(3200, 5600), dur: 0.09, type: 'sine', g: 0.03, at: i * 0.03, x: o.x });
    },
    lit(o) { SFX.gulp(o); [5, 7, 9, 10, 12, 14].forEach((n, i) => bell(step(n), { g: 0.085, at: 0.12 + i * 0.05 })); },
    perfect(o) { SFX.gulp(o); for (let i = 0; i < 9; i++) note({ f: hz(step(5 + i)), dur: 0.16, type: 'sine', g: 0.05, at: 0.1 + i * 0.035 }); },
    hot(o) { SFX.chomp(o); hiss({ f: 400, to: 3800, dur: 0.5, g: 0.16, attack: 0.3 }); },
    boo() {                            // the ghost himself
      note({ f: 210, via: 390, to: 170, dur: 0.75, type: 'sawtooth', mouth: 420, mouthTo: 900, wobble: [7, 13], g: 0.34, attack: 0.05 });
      note({ f: 315, via: 588, to: 255, dur: 0.7, type: 'sawtooth', mouth: 700, wobble: [6, 15], g: 0.16, attack: 0.07 });
      hiss({ f: 500, to: 1500, dur: 0.6, g: 0.12, attack: 0.1 });
    },
    rush(o) { SFX.yum(o); for (let i = 0; i < 14; i++) hiss({ f: rand(3500, 8000), dur: 0.03, g: 0.09, at: 0.1 + i * 0.035 + rand(0, 0.02) }); note({ f: 300, to: 1700, dur: 0.5, type: 'sawtooth', mouth: 2400, g: 0.08, at: 0.12 }); },
    booha(o) { SFX.boo(o); SFX.fanfare({ at: 0.35 }); },
    wild(o) { SFX.rush(o); SFX.fanfare({ at: 0.2 }); },
    chapter(o) { SFX.gulp(o); SFX.burp({ at: 1.2, x: o.x }); SFX.fanfare({ at: 1.95 }); },
    burp(o) {
      const at = o.at || 0;
      note({ f: 92, via: 124, to: 58, dur: 0.75, type: 'sawtooth', mouth: 640, q: 6, wobble: [31, 24], g: 0.5, at, x: o.x });
      note({ f: 184, via: 240, to: 120, dur: 0.7, type: 'square', mouth: 900, wobble: [27, 20], g: 0.12, at, x: o.x });
      hiss({ f: 340, to: 150, dur: 0.65, g: 0.14, at, x: o.x });
    },
    fanfare(o) { const at = (o && o.at) || 0; [0, 0.13, 0.26].forEach(t => chord(at + t, 0.11, 0.05)); chord(at + 0.4, 0.7, 0.06); [5, 7, 9, 10].forEach((n, i) => bell(step(n), { at: at + 0.4 + i * 0.07, g: 0.09 })); },

    star(o) {                          // slam! each one higher
      note({ f: 190 + o.i * 30, to: 62, dur: 0.14, type: 'sine', g: 0.2, x: o.x }); hiss({ f: 2200, dur: 0.05, g: 0.08, x: o.x });
      bell(step(4 + o.i * 2), { g: 0.1, dur: 0.4, x: o.x }); bell(step(6 + o.i * 2), { g: 0.05, dur: 0.4, at: 0.04, x: o.x });
    },
    reward(o) {                        // a short tune: more stars, more of it; a streak lifts it
      const up = Math.min(3, Math.floor((o.streak - 1) / 2));
      const tune = [[0, 2], [0, 2, 5], [0, 2, 3, 5, 7], [0, 2, 3, 5, 7, 8, 10]][o.stars];
      const gap = o.stars === 3 ? 0.075 : 0.1;
      tune.forEach((n, i) => { const last = i === tune.length - 1; bell(step(n + up), { at: i * gap, g: last ? 0.11 : 0.085, dur: last ? 0.8 : 0.2 }); });
      if (o.stars > 1) chord(tune.length * gap - gap, 0.6, 0.02);
      if (o.stars === 3) { chord(0, 0.16, 0.02); for (let i = 0; i < 8; i++) note({ f: rand(2600, 5200), dur: 0.12, type: 'sine', g: 0.014, at: 0.5 + i * 0.045 }); }
    },
    stamp() { note({ f: 150, to: 48, dur: 0.26, type: 'sine', g: 0.5 }); hiss({ f: 900, to: 200, dur: 0.16, g: 0.3, kind: 'lowpass' }); [0, 2, 3, 5].forEach(n => bell(step(n), { g: 0.08, at: 0.08, dur: 0.7 })); },
    clack(o) { const g = 0.12 + 0.3 * o.hard; hiss({ f: 3400, to: 1500, dur: 0.03, g, x: o.x }); note({ f: 1250, to: 760, dur: 0.05, type: 'square', mouth: 2600, g: g * 0.5, x: o.x }); [0, 1, 2].forEach(i => hiss({ f: rand(3000, 6500), dur: 0.02, g: g * 0.4, at: 0.03 + i * 0.025, x: o.x })); },

    // Misses
    splat(o) { hiss({ f: 1100, to: 260, dur: 0.13, g: 0.3, kind: 'lowpass', x: o.x }); note({ f: 190, to: 70, dur: 0.12, type: 'sine', g: 0.3, x: o.x }); note({ f: 800, to: 300, dur: 0.05, type: 'sine', g: 0.1, at: 0.09, x: o.x }); },
    close(o) { SFX.splat(o); note({ f: 560, via: 620, to: 330, dur: 0.55, type: 'sawtooth', mouth: 1100, mouthTo: 500, wobble: [6, 9], g: 0.13, at: 0.12, attack: 0.05 }); },
    miss(o) { SFX.splat(o); [0, 0.2, 0.4].forEach((at, i) => note({ f: hz(64 + home - i), to: hz(63 + home - i - (i === 2 ? 5 : 0)), dur: i === 2 ? 0.55 : 0.18, type: 'sawtooth', mouth: 500, mouthTo: 1300, wobble: [i === 2 ? 7 : 5, i === 2 ? 14 : 4], g: 0.13, at: 0.12 + at })); },
    streakLost() { for (let i = 0; i < 6; i++) note({ f: hz(step(7 - i)), to: hz(step(7 - i) - 2), dur: 0.09, g: 0.07, at: 0.05 + i * 0.055 }); },

    // Popup words (feed-pop.js): letters climb, the finished word thumps
    letter(o) { bell(step(o.sad ? Math.max(-4, 2 - o.i) : Math.min(14, o.i + (o.pitch || 0))), { g: o.quiet ? 0.04 : 0.12, dur: 0.16 }); },
    word(o) {
      const k = o.quiet ? 0.35 : 1;
      note({ f: 230, to: 68, dur: 0.18, type: 'sine', g: 0.3 * k }); hiss({ f: 700, dur: 0.04, g: 0.12 * k });
      if (!o.sad && !o.quiet) [0, 2, 3, 5].forEach(n => note({ f: hz(step(n)), dur: 0.36, g: 0.055 }));
    },

    // Buttons
    click() { note({ f: 620, to: 780, dur: 0.045, g: 0.1 }); },
    confirm() { bell(step(2), { g: 0.1, dur: 0.12 }); bell(step(5), { g: 0.1, at: 0.07 }); }
  };
  // Rewards play up front, well over everything else: eating is the point of the game.
  const UP_FRONT = ['yum', 'chomp', 'gulp', 'tasty', 'perfect', 'lit', 'hot', 'rush', 'wild', 'star', 'reward', 'giant', 'bigburp'];
  const GAPS = { creak: 0.55, bonk: 0.08, bounce: 0.08, fan: 0.12, click: 0.06, confirm: 0.1, ooh: 0.4, cut: 0.03, gong: 0.12, patter: 0.05 };

  function play(kind, options) {
    if (muted || !SFX[kind] || !wake() || !effects) return;
    const t = now();
    if (GAPS[kind] && t - (last[kind] == null ? -9 : last[kind]) < GAPS[kind]) return;
    last[kind] = t;
    bus = UP_FRONT.includes(kind) ? front : effects;
    try { SFX[kind](options || {}); } catch (_) {}
    bus = effects;
  }

  // One long whistle that follows the candy: high at the top, low at the floor.
  function fall(x, y) {
    if (muted || !ac || ac.state !== 'running') { endFall(); return; }
    const t = now(), f = clamp(1750 - y * 1.55, 330, 1600);
    if (!whistle) {
      const osc = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain();
      osc.type = 'sine'; osc.frequency.value = f;
      lfo.frequency.value = 7; depth.gain.value = 14;
      lfo.connect(depth); depth.connect(osc.frequency);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.032, t + 0.09);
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
  // Leaving the app: nothing may ring on. (The music stops with the game's frames.)
  if (document.addEventListener) document.addEventListener('visibilitychange', () => { if (document.hidden) endFall(); });

  window.FeedSound = {
    play, fall, endFall, wake, setMuted, note, hiss, bell, hz, now,
    setHome(n) { home = ((n % 12) + 12) % 12; if (home > 6) home -= 12; },
    setWidth(w) { stageW = w; },
    isMuted: () => muted, isRunning: () => !!ac && ac.state === 'running',
    context: () => ac, musicBus: () => music,
    kinds: Object.keys(SFX), voices: () => voices, falling: () => !!whistle,
    build                               // tests and previews bring their own context
  };
})();
