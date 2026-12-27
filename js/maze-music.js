/* The Maze's music and sounds, made in code (no audio files).

   Music: an original tune, low and sneaky, about 117 beats a minute, the bass
   walking between B and F sharp. One more player joins as the light on the
   path grows, so all nine games cleared is the whole band. It loops with no
   gap, waits while the Daily Check is open, and goes quiet under a voice.

   Sounds: exploring is never punished, so there are only cooldowns. Each sound
   plays to its end and rests before it can play again; taps always work.

     BoohaMazeMusic.play(() => games)   start, or carry on
     BoohaMazeMusic.stop()              leaving the Maze
     BoohaMazeMusic.sound('open')       see SOUNDS
     BoohaMazeMusic.cue.play() .stop()  the opening's piece (js/core/intro-stings.js)
   Uses the shared audio context (js/booha-sfx.js), which the first tap wakes.
   A stuck or dead one is noticed by check() and replaced for the whole page.
   On desktop Safari, where that sound can run and still not be heard, the same
   tune and sounds are rendered into audio files and those are played ("Sound
   as files" below). BoohaMazeMusic.state() says which way is in use. */
(function (root) {
  'use strict';

  const HALF = 60 / 117 / 2, SWING = 0.055;     // half a beat; the late off-beats
  const AHEAD = 0.25, TICK_MS = 60;             // notes booked in advance, so a slow frame is not heard
  const VOLUME = 0.62;
  const REST_MS = 400;

  const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function midi(word) {                         // 'F#4' -> 66
    const m = /^([A-G])(#|b)?(\d)$/.exec(word);
    return LETTERS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (Number(m[3]) + 1);
  }
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  // Bass note, its fifth, and two plucked notes.
  const CHORDS = {
    Bm: ['B1', 'F#2', 'D4', 'F#4'], F7: ['F#1', 'C#2', 'E4', 'A#4'], G: ['G1', 'D2', 'D4', 'G4'],
    Em: ['E2', 'B1', 'E4', 'G4'], C: ['C2', 'G1', 'E4', 'G4'], B: ['B1', 'F#2', 'D#4', 'F#4'],
  };
  Object.keys(CHORDS).forEach(k => { CHORDS[k] = CHORDS[k].map(midi); });
  const BARS = ('Bm Bm F7 F7 Bm G F7 Bm  Bm B Em Em C Bm F7 Bm  ' +
    'G G Bm Bm C C F7 F7  Bm Bm F7 F7 Em C F7 Bm').split(/ +/);
  const TUNE = [
    'B3 . D4 . F#4 . . F4', 'F#4 . D4 . B3 . . .', 'A#3 . C#4 . E4 . . D#4', 'E4 . C#4 . A#3 . . .',
    'B3 D4 F#4 . B4 . A#4 .', 'G4 . . F#4 E4 . D4 .', 'C#4 . E4 . A#3 . C#4 .', 'B3 . . . F#3 . B3 .',
    'F#4 . . G4 F#4 . D4 .', 'D#4 . F#4 . A4 . . .', 'G4 . . A4 G4 . E4 .', 'B4 . . . G4 . . .',
    'C5 . B4 . G4 . E4 .', 'D4 . F#4 . B4 . . .', 'A#4 . . B4 A#4 . F#4 .', 'B4 . . . . . . .',
    '. . D5 . . . B4 .', '. . G4 . . . . .', '. . D5 . . . F#4 .', '. . B4 . . . . .',
    '. . E5 . . . C5 .', '. . G4 . . . B4 .', 'A#4 . . . C#5 . . .', 'E5 . . . F#4 . . .',
    'B3 . D4 . F#4 . . F4', 'F#4 . B4 . D5 . . .', 'C#5 . A#4 . E4 . . D#4', 'E4 . F#4 . A#4 . . .',
    'G4 . . F#4 E4 . B3 .', 'E4 . G4 . C5 . . .', 'B4 . A#4 . F#4 . E4 .', 'D4 . F#4 . B3 . . .',
  ].map(bar => bar.split(' ').map(word => (word === '.' ? 0 : midi(word))));
  const STEPS = BARS.length * 8;

  /* ── The room everything plays in ─────────────────────── */
  function build(ac, destination) {
    const mix = ac.createGain(), limiter = ac.createDynamicsCompressor(), end = ac.createGain();
    mix.gain.value = 2.1; end.gain.value = VOLUME;
    limiter.threshold.value = -14; limiter.ratio.value = 6; limiter.attack.value = 0.004; limiter.release.value = 0.18;
    // A short, dark echo, like a hedge at night.
    const echo = ac.createConvolver(), wet = ac.createGain();
    const length = Math.floor(ac.sampleRate * 1.5), tail = ac.createBuffer(2, length, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = tail.getChannelData(c);
      let y = 0;
      for (let i = 0; i < length; i++) { y += ((Math.random() * 2 - 1) - y) * 0.35; data[i] = y * Math.pow(1 - i / length, 3.2); }
    }
    echo.buffer = tail; wet.gain.value = 0.55;
    mix.connect(limiter); mix.connect(echo); echo.connect(wet); wet.connect(limiter); limiter.connect(end);
    // Nothing gets past full volume, even a sound on top of the whole band.
    const guard = ac.createDynamicsCompressor();
    guard.threshold.value = -4; guard.ratio.value = 20; guard.knee.value = 2; guard.attack.value = 0.001; guard.release.value = 0.1;
    end.connect(guard); guard.connect(destination);
    const ear = ac.createAnalyser(); ear.fftSize = 2048; guard.connect(ear);      // for check()
    const music = ac.createGain(), effects = ac.createGain();
    effects.gain.value = 1.8;
    music.connect(mix); effects.connect(mix);
    const noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), grain = noise.getChannelData(0);
    for (let i = 0; i < grain.length; i++) grain[i] = Math.random() * 2 - 1;

    const place = (node, pan, out) => {
      if (!pan || !ac.createStereoPanner) { node.connect(out); return; }
      const p = ac.createStereoPanner(); p.pan.value = pan; node.connect(p); p.connect(out);
    };
    // A plucked or held note. to: slide there. open, shut: how the tone closes.
    function tone(out, t, f, len, level, o = {}) {
      const osc = ac.createOscillator(), env = ac.createGain(), soft = ac.createBiquadFilter(), rise = o.attack || 0.005;
      osc.type = o.type || 'triangle';
      osc.frequency.setValueAtTime(f * (o.bend || 1), t);
      osc.frequency.exponentialRampToValueAtTime(o.to || f, t + (o.to ? len : 0.03));
      if (o.vibrato) {
        const lfo = ac.createOscillator(), depth = ac.createGain();
        lfo.frequency.value = 5.2; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(f * 0.007, t + len * 0.6);
        lfo.connect(depth); depth.connect(osc.frequency); lfo.start(t); lfo.stop(t + len + 0.05);
      }
      soft.type = 'lowpass';
      soft.frequency.setValueAtTime(o.open || f * 7, t);
      soft.frequency.exponentialRampToValueAtTime(o.shut || Math.max(120, f * 1.6), t + len);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(level, t + rise);
      if (o.hold) env.gain.setValueAtTime(level, t + Math.max(rise, len * 0.65));
      env.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(soft); soft.connect(env); place(env, o.pan, out);
      osc.start(t); osc.stop(t + len + 0.05);
    }
    // Breath, snaps and wind. to: slide there. swell: rises first, then falls.
    function hiss(out, t, len, level, f, q, o = {}) {
      const src = ac.createBufferSource(), band = ac.createBiquadFilter(), env = ac.createGain();
      src.buffer = noise; src.loop = true;
      band.type = 'bandpass'; band.Q.value = q; band.frequency.setValueAtTime(f, t);
      if (o.to) band.frequency.exponentialRampToValueAtTime(o.to, t + len);
      env.gain.setValueAtTime(o.swell ? 0.0001 : level, t);
      if (o.swell) env.gain.exponentialRampToValueAtTime(level, t + len * 0.4);
      env.gain.exponentialRampToValueAtTime(0.0001, t + len);
      src.connect(band); band.connect(env); place(env, o.pan, out);
      src.start(t, Math.random() * 0.7); src.stop(t + len + 0.02);
    }
    return { ac, music, effects, tone, hiss, ear, off: () => guard.disconnect() };
  }

  /* ── One step of the tune ─────────────────────────────── */
  function step(kit, n, at, level) {
    const tone = (t, m, len, g, o) => kit.tone(kit.music, t, hz(m), len, g, o);
    const hiss = (t, len, g, f, q, pan) => kit.hiss(kit.music, t, len, g, f, q, { pan });
    // The octave above lets iPad speakers, which lose low notes, still play the feet.
    const bass = (t, m, len, g) => { tone(t, m, len, g, { open: 900, shut: 90 }); tone(t, m + 12, len * 0.8, g * 0.6, { open: 1500, shut: 160 }); };
    const bar = Math.floor(n / 8) % BARS.length, i = n % 8, [low, fifth, ...two] = CHORDS[BARS[bar]];
    const hush = bar >= 16 && bar < 24;          // the middle part: the feet stop
    const t = i % 2 ? at + SWING : at, note = TUNE[bar][i];

    if (!hush) {
      if (i === 0) bass(t, low, 0.42, 0.34);
      if (i === 4) bass(t, fifth, 0.36, 0.29);
      if (i === 7 && bar % 2) bass(t, low + 11, 0.16, 0.18);
    } else if (i === 0 && bar % 2 === 0) tone(t, low, 1.8, 0.26, { open: 300, shut: 80, attack: 0.05 });
    if (note) { tone(t, note, 0.36, 0.36, { open: hz(note) * 6, shut: hz(note) * 1.1, pan: -0.12, bend: 1.012 }); hiss(t, 0.02, 0.05, 1500, 1, -0.12); }

    const off = i === 2 || i === 6;
    if (level >= 1 && off && !hush) two.forEach((m, k) => tone(t + k * 0.012, m, 0.17, 0.1, { open: 1600, shut: 300, pan: 0.3 }));                    // 1: plucks
    if (level >= 2 && off) hiss(t, 0.07, 0.16, 2100, 2.4, 0.22);                                                                                    // 2: finger snaps
    if (level >= 3 && hush && i === 4) two.forEach((m, k) => tone(t + k * 0.04, m + 12, 0.5, 0.045, { type: 'sine', open: 4000, shut: 1500, pan: 0.35 }));
    if (level >= 3 && !hush && i === 3 && bar % 2 === 0) tone(t, two[1] + 12, 0.22, 0.07, { open: 2600, shut: 500, pan: 0.4 });                       // 3: an answer, high up
    if (level >= 4 && note && !hush) tone(t, note - 12, i % 4 === 0 ? 0.5 : 0.3, 0.1, { type: 'square', open: 760, shut: 380, attack: 0.03, hold: true, vibrato: true, pan: 0.12 });   // 4: a reed
    if (level >= 5 && !hush && i % 2) hiss(t, 0.035, 0.045, 5200, 1.2, -0.35);                                                                      // 5: shaker
    if (level >= 6 && (hush ? i % 2 === 0 : i === 3 || i === 7)) tone(t, two[(i >> 1) % 2] + 24, 0.7, 0.05, { type: 'sine', open: 6000, shut: 3000, pan: (i - 4) / 6 });   // 6: music box
    if (level >= 7 && !hush && (i === 0 || i === 4)) kit.tone(kit.music, t, 96, 0.13, 0.3, { type: 'sine', to: 46, open: 600, shut: 200 });          // 7: a soft drum
    if (level >= 8 && i === 0) [...two, low].forEach(m => tone(t, m, HALF * 8, 0.035, { type: 'sawtooth', open: 700, shut: 500, attack: 0.35, hold: true, pan: -0.25 }));   // 8: strings
    if (level >= 9 && bar % 8 === 7 && i >= 4) tone(t, 78 + [0, 1, 4, 5][i - 4], 0.3, 0.06, { type: 'sine', open: 5000, shut: 2000 });              // 9: a little run home
  }

  /* ── The sounds ───────────────────────────────────────────
     ms: how long it sounds. always: it happens once, so never dropped. */
  const run = (s, notes, gap, len, level, o) => notes.forEach((m, i) => s.tone(i * gap, m, len, level, Object.assign({ pan: (i - (notes.length - 1) / 2) / 4 }, o)));
  const WARM = { open: 2400, shut: 500 }, ICE = { type: 'sine', open: 7000, shut: 3000 };
  const SOUNDS = {
    // Booha takes off, and lands.
    fly: { ms: 620, make: s => { s.hiss(0, 0.6, 0.12, 420, 1, { to: 1500, swell: true }); s.tone(0.02, 62, 0.5, 0.09, { type: 'sine', to: hz(74), open: 2400, shut: 1200, attack: 0.08 }); } },
    land: { ms: 420, make: s => run(s, [66, 71], 0.06, 0.36, 0.13, WARM) },
    // What opens when he gets there.
    week: { ms: 780, make: s => run(s, [59, 66, 71, 74], 0.055, 0.6, 0.12, WARM) },
    practice: { ms: 950, make: s => run(s, [71, 76, 83], 0.07, 0.8, 0.08, ICE) },
    karasuki: { ms: 1500, make: s => { s.hiss(0, 1.4, 0.1, 300, 2.5, { to: 160, swell: true }); s.tone(0, 47, 1.4, 0.16, { open: 500, shut: 120, attack: 0.25 }); s.tone(0.12, 53, 1.3, 0.09, { open: 700, shut: 160, attack: 0.3, vibrato: true }); run(s, [77, 76], 0.3, 0.7, 0.035, ICE); } },
    door: { ms: 1150, make: s => { s.tone(0, 38, 0.6, 0.12, { type: 'sawtooth', to: hz(45), open: 900, shut: 500, attack: 0.1 }); [59, 63, 66, 71].forEach((m, i) => s.tone(0.35 + i * 0.05, m, 0.7, 0.1, WARM)); } },
    locked: { ms: 700, make: s => { [0, 0.2].forEach(at => { s.tone(at, 43, 0.2, 0.2, { to: hz(31), open: 500, shut: 90 }); s.hiss(at, 0.05, 0.08, 420, 1.2); }); s.tone(0.34, 54, 0.34, 0.07, { open: 900, shut: 200 }); } },
    // Buttons.
    close: { ms: 420, make: s => run(s, [71, 66], 0.07, 0.34, 0.1, WARM) },
    choose: { ms: 480, make: s => run(s, [66, 71], 0.06, 0.4, 0.15, WARM) },
    leave: { ms: 460, always: true, make: s => run(s, [59, 66, 71], 0.07, 0.32, 0.14, WARM) },      // over before the next page loads
    // The opening's wind.
    sweep: { ms: 3000, make: s => { s.hiss(0, 2.9, 0.09, 240, 0.9, { to: 900, swell: true, pan: -0.3 }); s.hiss(0.5, 2.4, 0.06, 900, 1.2, { to: 320, swell: true, pan: 0.3 }); } },
    // The light reaches the next game (n: 1 to 8), and the whole maze.
    lit: { ms: 480, rest: 0, make: (s, n) => { for (let i = 0; i < 7; i++) s.hiss(i * 0.06, 0.08, 0.05 + Math.random() * 0.07, 700 + Math.random() * 1900, 1.6, { pan: Math.random() - 0.5 }); s.tone(0.03, [59, 62, 66, 71, 74, 78, 83, 86][Math.max(1, Math.min(8, n || 1)) - 1], 0.5, 0.09, { open: 3200, shut: 700 }); } },
    all: { ms: 3300, always: true, make: s => { [47, 59, 66, 71, 75, 78, 83, 87].forEach((m, i) => s.tone(i * 0.09, m, 2.6, 0.1, { open: 4200, shut: 500, pan: (i - 4) / 6 })); for (let i = 0; i < 6; i++) s.hiss(0.7 + i * 0.03, 1.6, 0.025, 900 + i * 700, 0.8, { pan: Math.random() - 0.5 }); } },
  };

  /* ── Playing ──────────────────────────────────────────── */
  let kit = null, wanted = false, games = () => 0;
  let n = 0, nextAt = null, loud = 0, checkOpen = false, parked = false, pageAway = false, liveWaitAt = null;
  const freeAt = {};

  function wake() {
    const shared = root.BoohaSFX, ac = shared && shared.context();
    if (!ac) return null;
    if (kit && kit.ac !== ac) drop();
    if (!kit) { try { kit = build(ac, ac.destination); kit.music.gain.value = 0.0001; } catch (_) { return null; } }
    return ac;
  }
  function drop() {
    if (kit) try { kit.off(); } catch (_) {}
    kit = null; loud = 0; nextAt = null;
  }

  /* ── The safety net ───────────────────────────────────────
     Twice a second while the music should be playing:
       it says it runs but its clock stands still   wake it, then replace it
       it will not wake, even after a tap           replace it at the next tap
       notes are playing but nothing comes out      rebuild, then replace it */
  let fresh = 0, tapped = false, freshOnTap = false;
  const heart = { at: 0, clock: -1, stuck: 0, asleep: 0, silent: 0, rebuilt: 0, wave: new Float32Array(2048), peak: 0 };
  const calm = () => { heart.clock = -1; heart.stuck = heart.asleep = heart.silent = 0; };
  function wakeUp(ac) {
    try { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
  }
  function startFresh() {
    freshOnTap = false; calm();
    if (!root.BoohaSFX.renew || !root.BoohaSFX.renew()) return;      // it stops after a few
    fresh += 1; heart.rebuilt = 0;
    drop();
  }
  function check(ac) {
    const now = root.performance.now();
    if (now < heart.at) return;
    heart.at = now + 500;
    if (ac.state !== 'running') {
      heart.clock = -1; heart.stuck = heart.silent = 0;
      if (!tapped) return;                                  // it may not start before a tap
      wakeUp(ac);
      if (++heart.asleep >= 4) { heart.asleep = 0; freshOnTap = true; }
      return;
    }
    heart.asleep = 0; freshOnTap = false;
    heart.stuck = ac.currentTime === heart.clock ? heart.stuck + 1 : 0;
    heart.clock = ac.currentTime;
    if (heart.stuck === 2) { try { ac.suspend().then(() => ac.resume()).catch(() => {}); } catch (_) {} }
    if (heart.stuck >= 5) { startFresh(); return; }
    if (!kit || heart.stuck || nextAt === null || loud < 1) { heart.silent = 0; return; }
    kit.ear.getFloatTimeDomainData(heart.wave);
    let broken = false; heart.peak = 0;
    for (const v of heart.wave) { if (!Number.isFinite(v)) { broken = true; break; } heart.peak = Math.max(heart.peak, Math.abs(v)); }
    heart.silent = broken ? 3 : heart.peak === 0 ? heart.silent + 1 : 0;
    if (heart.silent < 3) return;
    heart.silent = 0;
    if (heart.rebuilt++) startFresh(); else drop();
  }
  // Inside a tap, the only moment Safari is sure to let sound start.
  function onTap() {
    tapped = true;
    if (FILES) { if (wanted) { setBlocked(false); tick(); } return; }
    if (!wanted) return;
    setBlocked(false);
    liveWaitAt = null;
    if (freshOnTap) { startFresh(); return; }
    const ac = wake();
    if (ac && ac.state !== 'running') wakeUp(ac);
  }

  function fade(to, seconds) {
    if (!kit || loud === to) return;
    loud = to;
    const g = kit.music.gain, now = kit.ac.currentTime;
    g.cancelScheduledValues(now); g.setTargetAtTime(Math.max(0.0001, to), now, seconds / 3);
  }
  // A letter being read, or the Talk Time House's show, is heard over the music.
  const level = () => (checkOpen || document.querySelector('.th-show') ? 0 : document.querySelector('.th-letter-play.is-on') ? 0.16 : 1);

  /* ── Sound as files ───────────────────────────────────────
     The same tune and sounds, rendered once and played by <audio>. One file
     for each size of band; a bigger band takes over at the same spot. */
  const FILES = !!(root.BoohaSFX && root.BoohaSFX.filesOnly && root.BoohaSFX.filesOnly());
  const RATE = 32000, TAIL = 2.5, LOUD = 0.82, SETTLED_MS = 1200;
  const PIECE = 32;                        // steps rendered at a time: many short ones are far quicker than one long one
  const ready = new Map();                 // name -> promise of a file's address
  const readySounds = new Map();
  const lines = { music: Promise.resolve(), sound: Promise.resolve() };      // each made one at a time
  let band = null, going = [], blocked = false, asked = -1, askedAt = 0, starting = false, startingSize = null;
  let pendingBand = null, startEpoch = 0, resuming = false, resumeEpoch = 0;
  function setBlocked(value) {
    if (blocked === value) return;
    blocked = value;
    if (root.CustomEvent && document.dispatchEvent) {
      document.dispatchEvent(new root.CustomEvent('booha:mazeMusicBlocked', { detail: { blocked } }));
    }
  }
  function render(seconds, fill) {
    const Offline = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    const ac = new Offline(2, Math.ceil(seconds * RATE), RATE);
    fill(build(ac, ac.destination));
    const job = ac.startRendering();
    return job && job.then ? job : new Promise(resolve => { ac.oncomplete = e => resolve(e.renderedBuffer); });
  }
  function file(name, make, kind) {
    if (!ready.has(name)) {
      const job = lines[kind].then(make);
      lines[kind] = job.catch(() => {});
      ready.set(name, job);
      job.catch(e => { ready.delete(name); console.warn('[maze-music] Could not make', name, e && e.message); });
    }
    return ready.get(name);
  }
  // Each piece's tail is laid over the next, and the last one's over the first,
  // so it loops with no seam.
  const musicFile = size => file(`music ${size}`, async () => {
    const length = Math.round(STEPS * HALF * RATE), sides = [new Float32Array(length), new Float32Array(length)];
    for (let from = 0; from < STEPS; from += PIECE) {
      const buffer = await render(PIECE * HALF + TAIL, k => { for (let i = 0; i < PIECE; i++) step(k, from + i, i * HALF, size); });
      const at = Math.round(from * HALF * RATE);
      sides.forEach((side, c) => { const data = buffer.getChannelData(c); for (let i = 0; i < data.length; i++) side[(at + i) % length] += data[i]; });
    }
    const url = root.BoohaSFX.toFile({ numberOfChannels: 2, length, sampleRate: RATE, getChannelData: c => sides[c] });
    done.set(size, url);
    pruneMusicFiles();
    return url;
  }, 'music');
  const soundKey = (name, value) => name === 'lit' ? `lit ${value}` : name;
  const soundFile = (name, value) => file(soundKey(name, value), async () => {
    const buffer = await render(SOUNDS[name].ms / 1000 + 1.2, k => {
      SOUNDS[name].make(hands(k, 0.01), value);
    });
    const url = root.BoohaSFX.toFile(buffer);
    readySounds.set(soundKey(name, value), url);
    return url;
  }, 'sound');
  const done = new Map();                  // sizes that are ready to play
  function pruneMusicFiles() {
    // Keep the fallback, the requested band, and anything still playing or starting.
    const keep = new Set([0, asked, startingSize, band?.size, ...going.map(p => p.size)]);
    done.forEach((url, size) => {
      if (keep.has(size)) return;
      root.URL.revokeObjectURL(url);
      done.delete(size);
      ready.delete(`music ${size}`);
    });
  }
  function finishStart() { starting = false; startingSize = null; pendingBand = null; }
  function cancelStart() {
    if (!starting) return;
    startEpoch++;
    pendingBand?.sound?.stop();
    finishStart();
  }
  const canPlay = () => wanted && !parked && !pageAway && !document.hidden && !!level();
  function start(size, at) {
    const epoch = ++startEpoch;
    starting = true; startingSize = size;
    const begin = url => {
      if (epoch !== startEpoch) return;
      if (!canPlay() || blocked) { finishStart(); return; }
      const mine = { size, volume: 0, sound: null };
      pendingBand = mine;
      // The band that is playing stays until the new one is really heard.
      mine.sound = root.BoohaSFX.playFile(url, { volume: 0, loop: true, at: band ? band.sound.el.currentTime : at,
        onStart: () => {
          if (epoch !== startEpoch) { mine.sound?.stop(); return; }
          if (!canPlay()) { mine.sound?.stop(); finishStart(); return; }
          finishStart();
          if (band) { going.push(band); try { mine.sound.el.currentTime = band.sound.el.currentTime; } catch (_) {} }
          band = mine;
          setBlocked(false);
        },
        onFail: e => {
          if (epoch === startEpoch && pendingBand === mine) finishStart();
          else if (band !== mine && !going.includes(mine)) return;
          if (band === mine) band = null;
          going = going.filter(p => p !== mine);
          if (canPlay()) setBlocked(true);
        } });
    };
    if (done.has(size)) begin(done.get(size));
    else musicFile(size).then(begin, () => { if (epoch === startEpoch) finishStart(); });
  }
  let place = 0;                           // where the tune was when it was last put away
  const RETURN_POSITION_KEY = 'booha_maze_music_position';
  function rememberPosition() {
    try {
      const at = FILES ? (band ? band.sound.el.currentTime : place) : n * HALF;
      if (Number.isFinite(at)) root.sessionStorage.setItem(RETURN_POSITION_KEY, String(at));
    } catch (_) {}
  }
  function restorePosition() {
    try {
      const saved = root.sessionStorage.getItem(RETURN_POSITION_KEY);
      root.sessionStorage.removeItem(RETURN_POSITION_KEY);
      if (saved === null || band) return;
      const at = Number(saved);
      if (!Number.isFinite(at) || at < 0) return;
      place = at % (STEPS * HALF);
      if (!FILES) n = Math.floor(place / HALF) % STEPS;
    } catch (_) {}
  }
  function pauseFiles() {
    cancelStart();
    if (resuming) { resumeEpoch++; resuming = false; }
    if (band) {
      band.volume = 0;
      band.sound.el.volume = 0;
      if (!band.sound.el.paused) band.sound.pause();
    }
    going.forEach(p => p.sound.stop());
    going = [];
    pruneMusicFiles();
  }
  function putAway() {
    cancelStart();
    if (resuming) { resumeEpoch++; resuming = false; }
    if (band) { place = band.sound.el.currentTime || 0; band.sound.stop(); band = null; }
    going.forEach(p => p.sound.stop());
    going = [];
    pruneMusicFiles();
  }
  function resumeBand() {
    const mine = band, epoch = ++resumeEpoch;
    resuming = true;
    const success = () => {
      if (epoch !== resumeEpoch) { if (band === mine && !canPlay()) mine.sound.pause(); return; }
      resuming = false;
      if (band !== mine) return;
      if (!canPlay()) { mine.sound.pause(); return; }
      setBlocked(false);
    };
    const failure = error => {
      if (epoch !== resumeEpoch) return;
      resuming = false;
      if (band !== mine || !canPlay()) return;
      if (error?.name === 'NotAllowedError') setBlocked(true);
      else { mine.sound.stop(); band = null; }
    };
    try { Promise.resolve(mine.sound.resume()).then(success, failure); }
    catch (error) { failure(error); }
  }
  function tickFiles() {
    if (parked || pageAway || document.hidden) {
      loud = 0;
      pauseFiles();
      return;
    }
    const want = wanted ? level() : 0;
    loud = want;
    const move = (p, to) => { p.volume += Math.max(-0.12, Math.min(0.08, to - p.volume)); p.sound.el.volume = Math.max(0, Math.min(1, p.volume)) * LOUD; };
    going = going.filter(p => { move(p, 0); if (p.volume > 0.001) return true; p.sound.stop(); return false; });
    if (band) {
      if (want && band.sound.el.paused) {
        if (!blocked && !resuming) resumeBand();
      } else move(band, want);
      if (!want && band.volume <= 0.001) putAway();
    }
    if (!want || blocked || starting || resuming) { pruneMusicFiles(); return; }
    const size = Math.max(0, Math.min(9, games() || 0)), t = root.performance.now();
    if (size !== asked) { asked = size; askedAt = t; }
    pruneMusicFiles();
    // The full size may still be in the making: a smaller band plays until it is ready.
    const settled = t - askedAt > SETTLED_MS;
    if (settled && !done.has(size)) musicFile(size).catch(() => {});
    if (!band) start(done.has(size) ? size : 0, place);
    else if (size !== band.size && done.has(size) && settled) start(size);
  }

  function tick() {
    if (FILES) { tickFiles(); return; }
    if (!wanted || parked || pageAway || document.hidden) { fade(0, 0.3); nextAt = null; liveWaitAt = null; calm(); return; }
    if (wake()) check(kit.ac);
    const ac = wake();
    if (!ac || ac.state !== 'running') {
      nextAt = null;
      if (level()) {
        const now = root.performance.now();
        if (liveWaitAt === null) liveWaitAt = now;
        else if (now - liveWaitAt >= 500) setBlocked(true);
      }
      return;      // a fresh document may need another tap
    }
    liveWaitAt = null;
    setBlocked(false);
    const want = level();
    fade(want, want < loud ? 0.25 : 0.9);
    if (!want) { nextAt = null; return; }
    const now = ac.currentTime;
    if (nextAt === null || nextAt < now - 0.1) {     // start, or carry on, at the top of a bar
      nextAt = now + 0.06;
      n = Math.ceil(n / 8) * 8 % STEPS;
    }
    while (nextAt < now + AHEAD) {
      step(kit, n, nextAt, Math.max(0, Math.min(9, games() || 0)));
      n = (n + 1) % STEPS;
      nextAt += HALF;
    }
  }

  function play(count, returning = false) {
    if (returning) restorePosition();
    if (typeof count === 'function') games = count;
    wanted = true; parked = false; pageAway = false;
    setBlocked(false);
    tick();
  }
  function stop() { wanted = false; parked = false; setBlocked(false); tick(); }

  // Preserve the authorized media element and its position for history returns.
  function park() {
    rememberPosition();
    wanted = false; parked = true;
    setBlocked(false);
    tick();
  }

  // The two instruments as a sound uses them: times from its own start, notes by number.
  const hands = (k, t) => ({
    tone: (at, m, len, g, o) => k.tone(k.effects, t + at, hz(m), len, g, o),
    hiss: (at, len, g, f, q, o) => k.hiss(k.effects, t + at, len, g, f, q, o),
  });
  // false: still sounding or resting.
  function sound(name, value) {
    const s = SOUNDS[name];
    if (!s || document.hidden) return false;
    const now = Date.now();
    if (now < (freeAt[name] || 0) && !s.always) return false;
    if (FILES) {
      freeAt[name] = now + s.ms + (s.rest === undefined ? REST_MS : s.rest);
      const readyUrl = readySounds.get(soundKey(name, value));
      if (readyUrl) root.BoohaSFX.playFile(readyUrl, { volume: LOUD });
      else soundFile(name, value).then(url => { if (Date.now() - now < 400) root.BoohaSFX.playFile(url, { volume: LOUD }); }).catch(() => {});
      return true;
    }
    const ac = wake();
    if (!ac) return false;
    const ring = () => s.make(hands(kit, kit.ac.currentTime + 0.01), value);
    freeAt[name] = now + s.ms + (s.rest === undefined ? REST_MS : s.rest);
    if (ac.state === 'running') { ring(); return true; }
    // The first tap may still be waking the audio: wait a moment, never longer.
    try { ac.resume().then(() => { if (ac.state === 'running' && Date.now() - now < 250) ring(); }).catch(() => {}); } catch (_) {}
    return true;
  }

  /* ── The opening's piece ──────────────────────────────────
     Made ahead by prepare(). play() belongs in the tap. A piece that is ready
     late joins at the right place, so it still ends where the music begins. */
  let piece = null, cueTurn = 0, cueSound = null, cueRefused = false, cueAsleep = false;
  const cue = Object.freeze({
    prepare() {
      if (!piece && root.BoohaIntroStings) {
        piece = root.BoohaIntroStings.render('maze').then(buffer => ({ buffer, url: FILES ? root.BoohaSFX.toFile(buffer) : null }));
        piece.catch(e => { piece = null; console.warn('[maze-music] No opening piece:', e && e.message); });
      }
      return piece || Promise.resolve(null);
    },
    play() {
      cue.stop();
      cueRefused = cueAsleep = false;
      const turn = ++cueTurn, from = root.performance.now();
      const live = () => turn === cueTurn && !document.hidden;
      const late = () => { const s = (root.performance.now() - from) / 1000; return s > 0.12 ? s : 0; };
      cue.prepare().then(async made => {
        if (!made || !live() || late() > 4) return;
        if (FILES) { cueSound = root.BoohaSFX.playFile(made.url, { at: late(), volume: LOUD, onFail: () => { if (live()) cueRefused = true; } }); return; }
        const ac = wake();
        if (!ac) return;
        if (ac.state !== 'running') { cueAsleep = true; await ac.resume(); cueAsleep = false; if (!live() || late() > 4) return; }
        const src = ac.createBufferSource(), out = ac.createGain();
        src.buffer = made.buffer; src.connect(out); out.connect(ac.destination);
        src.start(0, late());
        cueSound = { stop() {
          out.gain.setTargetAtTime(0.0001, ac.currentTime, 0.06);
          try { src.stop(ac.currentTime + 0.4); } catch (_) {}
        } };
      }).catch(() => { if (live()) cueRefused = true; });
    },
    // The browser would not play it, so the opening isn't counted as seen.
    wasRefused: () => cueRefused || cueAsleep,
    stop() { cueTurn++; if (cueSound) cueSound.stop(); cueSound = null; },
  });

  if (root.document && root.setInterval) {
    root.setInterval(tick, TICK_MS);
    document.addEventListener('visibilitychange', () => { if (document.hidden) cue.stop(); });
    ['pointerdown', 'touchend', 'click', 'keydown'].forEach(name => document.addEventListener(name, onTap, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', tick);
    root.addEventListener('pagehide', () => {
      if (wanted || parked) rememberPosition();
      pageAway = true;
      if (FILES) pauseFiles();
      if (kit) fade(0, 0.05); nextAt = null;
    });
    root.addEventListener('pageshow', () => { pageAway = false; tick(); });
    document.addEventListener('booha:dailyCheckVisibility', e => { checkOpen = !!(e.detail && e.detail.open); tick(); });
  }

  // Made ahead, so the first tap is answered at once: the sounds a student meets first, then the rest.
  if (FILES) {
    ['sweep', 'lit', 'fly', 'land', 'week', 'close', 'leave'].forEach(name => (name === 'lit' ? [1, 2, 3, 4, 5, 6, 7, 8].forEach(v => soundFile('lit', v)) : soundFile(name)));
    musicFile(0).catch(() => {});
    Object.keys(SOUNDS).filter(name => name !== 'lit').forEach(name => soundFile(name));
  }

  root.BoohaMazeMusic = Object.freeze({
    play, stop, park, sound, cue, names: Object.keys(SOUNDS), SOUNDS, STEPS, HALF, TUNE, BARS, build, step,
    state: () => ({ wanted, n, loud, playing: FILES ? !!band && !band.sound.el.paused : nextAt !== null, how: FILES ? 'files' : 'live', fresh,
      cachedBands: done.size, file: band ? { size: band.size, at: band.sound.el.currentTime, volume: band.sound.el.volume, paused: band.sound.el.paused } : null, blocked,
      context: kit ? kit.ac.state : 'none', clock: kit ? kit.ac.currentTime : 0, rate: kit ? kit.ac.sampleRate : 0, peak: heart.peak }),
  });
})(typeof window !== 'undefined' ? window : globalThis);
