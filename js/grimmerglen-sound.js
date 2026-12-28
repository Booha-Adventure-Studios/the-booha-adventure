/* Grimmerglen's sound: the music, the typed notes and the small noises are made here in code; only
   Marietta's voice is recorded (js/grimmerglen-stories.js). Played live, or as files in Safari on a
   Mac (js/booha-sfx.js). Each daydream is one phrase of the tune: the phrase is missing until its memory is back.
     GrimmerglenSound.music('tune' or 'tune 1 5' (these phrases missing) | 'bed' | 'whole' | null, level)
       sounding() -> is the music really playing?     .load(memory, level) -> did every line come?     .has(name)     .say(name) -> { sec, done }     .talking()     .play(name) */
(function (root) {
  'use strict';
  if (!root.BoohaSFX || !root.GrimmerglenStories || !(root.OfflineAudioContext || root.webkitOfflineAudioContext)) return;
  const S = root.BoohaSFX, FILES = S.filesOnly(), RATE = 32000, window = root;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  /* Sneaky. chords: the bass, then the notes above it. tune: eight phrases of two bars, [beat, note, length] */
  const E9 = [40, 59, 63, 66, 68], C7 = [36, 59, 64, 66, 67], A9 = [33, 56, 61, 64, 71], Am = [33, 57, 60, 64, 71], G7 = [44, 59, 63, 66, 70], Cs = [37, 56, 59, 63, 64], Fs = [42, 57, 61, 64, 68], Bs = [35, 57, 61, 64, 66], F7 = [41, 57, 60, 64, 71];
  const STYLES = {
    sneaky: { name: 'Sneaky', gain: 1.9, bpm: 92, step: .5, chords: [Cs, Cs, A9, F7, Cs, Cs, Am, Bs, E9, C7, E9, C7, A9, F7, Cs, Bs],
      tune: [[[0, 68, .5], [1.5, 67, .5], [2, 68, .5], [3, 71, 1], [5.5, 64, .5], [6, 63, 1.5]], [[0, 64, .5], [.5, 68, .5], [1.5, 71, .5], [2, 76, 1.4], [4, 77, 1], [5.5, 76, .5], [6, 72, 1.6]], [[0, 68, .5], [1.5, 67, .5], [2, 68, .5], [3, 75, 1], [5.5, 73, .5], [6, 71, 1.5]], [[0, 72, .5], [1.5, 71, .5], [2, 69, 1.5], [4, 68, .5], [5, 66, .5], [6, 63, 1.6]],
        [[0, 75, 1.5], [2, 71, .5], [3, 68, .8], [4, 67, 1.5], [6, 71, 1.5]], [[0, 75, 1.5], [2, 78, .5], [3, 75, .8], [4, 74, 2.6]], [[0, 73, .5], [.5, 71, .5], [1.5, 68, .5], [2, 64, 1.5], [4, 65, 1], [5.5, 69, .5], [6, 72, 1.6]], [[0, 71, .5], [1.5, 70, .5], [2, 71, .5], [3, 68, 1], [5, 66, .5], [6, 63, 1.6]]] },
  };
  let style = 'sneaky'; const beatOf = s => 60 / STYLES[s].bpm, lengthOf = s => 64 * beatOf(s);

  function kit(ac, loud) {
    const mix = ac.createGain(), end = ac.createDynamicsCompressor(), wet = ac.createGain(), echo = ac.createConvolver();
    const n = Math.floor(ac.sampleRate * 2.2), tail = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { y += ((Math.random() * 2 - 1) - y) * .45; d[i] = y * Math.pow(1 - i / n, 2.6); } }
    mix.gain.value = loud || 1; echo.buffer = tail; wet.gain.value = loud ? .7 : .42; end.threshold.value = -6; end.ratio.value = 12; end.attack.value = .003; end.release.value = .15;
    let into = mix;
    if (loud) {                                  // an old tape: the pitch drifts a little
      const tape = ac.createDelay(.1), wow = ac.createOscillator(), deep = ac.createGain(); tape.delayTime.value = .02; wow.frequency.value = .55; deep.gain.value = .0021; wow.connect(deep); deep.connect(tape.delayTime); wow.start(0); mix.connect(tape); into = tape;
    }
    into.connect(end); into.connect(echo); echo.connect(wet); wet.connect(end); end.connect(ac.destination);
    const hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), g = hiss.getChannelData(0); for (let i = 0; i < g.length; i++) g[i] = Math.random() * 2 - 1;
    const pan = (node, v) => { if (v && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = v; node.connect(p); return p; } return node; };
    function tone(t, f, len, level, o = {}) {
      const s = ac.createOscillator(), e = ac.createGain(); let node = s;
      s.type = o.type || 'sine'; s.frequency.setValueAtTime(o.from || f, t); if (o.from) s.frequency.exponentialRampToValueAtTime(f, t + (o.slide || .08)); if (o.detune) s.detune.value = o.detune;
      if (o.open) { const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = o.open; s.connect(l); node = l; }
      const up = o.attack || .003; e.gain.setValueAtTime(.0001, t); e.gain.linearRampToValueAtTime(level, t + up); if (o.hold) e.gain.setValueAtTime(level, t + Math.max(up, len - o.hold)); e.gain.exponentialRampToValueAtTime(.0001, t + len);
      node.connect(e); pan(e, o.pan).connect(mix); s.start(t); s.stop(t + len + .02);
    }
    function noise(t, len, level, f, o = {}) {
      const s = ac.createBufferSource(), e = ac.createGain(), b = ac.createBiquadFilter(); s.buffer = hiss; s.loop = true; b.type = o.type || 'bandpass'; b.Q.value = o.q || 1;
      b.frequency.setValueAtTime(f, t); if (o.to) b.frequency.exponentialRampToValueAtTime(o.to, t + len);
      e.gain.setValueAtTime(.0001, t); e.gain.linearRampToValueAtTime(level, t + (o.attack || .003)); e.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(b); b.connect(e); pan(e, o.pan).connect(mix); s.start(t, Math.random() * .5); s.stop(t + len + .02);
    }
    // A music box: a pure tooth, its high ring, and the small click of the pin.
    function box(t, m, level, p = 0) {
      const f = hz(m), wow = (Math.random() - .5) * 7;
      tone(t, f, 1.9, level, { pan: p, detune: wow }); tone(t, f * 2.002, 1.1, level * .24, { pan: p, detune: wow }); tone(t, f * 5.42, .32, level * .13, { pan: p }); noise(t, .012, level * .22, 5200, { pan: p });
    }
    const pad = (t, notes, len, level, open = 720) => notes.forEach((m, i) => [-7, 7].forEach(d => tone(t, hz(m), len, level, { type: 'sawtooth', detune: d, open, attack: len * .3, hold: len * .35, pan: (i - 1.5) * .3 + d / 40 })));
    // One voice that slides from note to note, like a bowed saw. from: how far into the piece; mouth: a small creature humming
    function slide(from, notes, B, level, o = {}) {
      const s = ac.createOscillator(), vib = ac.createOscillator(), deep = ac.createGain(), g = ac.createGain(), up = o.up || 0; s.type = o.mouth ? 'sawtooth' : 'sine'; vib.frequency.value = o.mouth ? 5.6 : 4.7; deep.gain.value = 0; vib.connect(deep); deep.connect(s.detune); g.gain.value = 0;
      const start = from + notes[0][0] * B, last = notes[notes.length - 1], stop = from + (last[0] + last[2]) * B + .5;
      notes.forEach(([b, m, len], i) => { const t = from + b * B, f = hz(m + up); if (!i) s.frequency.setValueAtTime(f * .94, t); s.frequency.setTargetAtTime(f, t, o.mouth ? .035 : .06); deep.gain.setTargetAtTime(4, t, .02); deep.gain.setTargetAtTime(o.mouth ? 22 : 30, t + .3, .2); g.gain.setTargetAtTime(level, t, .06); g.gain.setTargetAtTime(level * .06, t + len * B * .86, .09); });
      g.gain.setTargetAtTime(0, stop - .4, .08);
      if (o.mouth) [[380, 5, 1], [860, 7, .55], [2500, 9, .1]].forEach(([f, q, v]) => { const p = ac.createBiquadFilter(), w = ac.createGain(); p.type = 'bandpass'; p.frequency.value = f; p.Q.value = q; w.gain.value = v * 2.4; s.connect(p); p.connect(w); w.connect(g); }); else s.connect(g);
      pan(g, o.pan).connect(mix); s.start(start); vib.start(start); s.stop(stop); vib.stop(stop);
    }
    // Sound running backwards: it swells and is gone.
    const back = (t, m, len, level, p) => [[1, 1], [2.01, .3], [3.98, .12]].forEach(([r, v]) => { const s = ac.createOscillator(), g = ac.createGain(); s.frequency.value = hz(m) * r; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(level * v, t + len); g.gain.linearRampToValueAtTime(0, t + len + .05); s.connect(g); pan(g, p).connect(mix); s.start(t); s.stop(t + len + .07); });
    const keysound = (t, m, len, level, p) => { tone(t, hz(m), len, level, { pan: p, attack: .008 }); tone(t, hz(m) * 1.004, len * .8, level * .5, { pan: -p }); tone(t, hz(m) * 2, len * .4, level * .22, { pan: p }); tone(t, hz(m) * 7, .06, level * .08); };
    // A drop of glass: soft, a little late to its own note.
    const glass = (t, m, level, p = 0) => { tone(t, hz(m), 1.7, level, { from: hz(m) * .965, slide: .05, attack: .012, pan: p }); tone(t + .02, hz(m) * 2.76, .5, level * .1, { pan: -p }); tone(t + .19, hz(m), 1.2, level * .28, { attack: .03, pan: -.5 }); };
    const drop = (t, level) => tone(t, 900 + Math.random() * 900, .07, level, { from: 380 + Math.random() * 200, slide: .05, pan: Math.random() * 1.4 - .7 });
    return { tone, noise, box, pad, slide, back, keysound, glass, drop };
  }
  /* kind: 'tune 1 3' without phrases 1 and 3, 'bed' with no tune and only the first chord (while someone types), 'whole' with everyone: the dance */
  function song(k, kind, which) {
    const S1 = STYLES[which], B = beatOf(which), full = kind === 'whole', bed = kind === 'bed', gone = kind.split(' ').slice(1).map(Number), T = .03;
    S1.chords.forEach((c0, bar) => {
      const c = bed ? Cs : c0, t = T + bar * 4 * B, up = c.slice(1);
      {
        const root = c[0] < 38 ? c[0] + 12 : c[0]; [[0, 0], [1.5, 7], [2, 12], [3.5, 11]].forEach(([b, n]) => k.tone(t + b * B, hz(root - 12 + n), .3, .2, { type: 'triangle', open: 520, from: hz(root - 12 + n) * 1.12, slide: .04 }));
        [1, 3].forEach((b, i) => up.slice(0, 3).forEach((m, n) => k.keysound(t + b * B + n * .012, m, .22, .036, i ? .4 : -.4)));
        [0, .66, 1, 1.66, 2, 2.66, 3, 3.66].forEach((b, i) => k.noise(t + b * B, .02, i % 2 ? .012 : .022, i % 2 ? 6400 : 4200, { q: 3, pan: .35 }));
        if (bar % 4 === 3) k.back(t + 3 * B, 88, B, .035, -.5); if (bar % 2 && !bed) k.drop(t + 2.5 * B, .05);
        if (full) { [0, 2].forEach(b => k.tone(t + b * B, 50, .22, .36, { from: 130, slide: .05 })); [1, 3].forEach(b => { k.noise(t + b * B, .09, .08, 1900, { q: 1.4 }); k.tone(t + b * B, 640, .05, .05, { type: 'triangle', from: 900 }); }); }
      }
    });
    if (bed) return;
    S1.tune.forEach((p, i) => {
      if (gone.includes(i)) return; const t = T + i * 8 * B;
      k.slide(t, p, B, .12, { mouth: true, pan: -.1 }); if (full || i > 3) p.forEach(([b, m]) => k.glass(t + b * B, m + 12, .035, .4));
    });
  }
  const NOTES = [80, 83, 88, 85, 83, 80, 78, 76];
  const SHORT = {};
  NOTES.forEach((m, i) => { SHORT['n' + i] = [1.9, k => { k.glass(0, m, .3); k.tone(0, hz(m - 12), .5, .1, { attack: .02 }); }]; });
  Object.assign(SHORT, {
    bark: [.5, k => { k.tone(0, 260, .13, .4, { type: 'sawtooth', from: 520, slide: .1, open: 1500 }); k.tone(0, 190, .12, .3, { type: 'triangle', from: 380 }); k.noise(0, .07, .16, 1300); }],
    snore: [2.2, k => { k.noise(.05, .95, .5, 190, { to: 420, attack: .6, q: 2.2 }); for (let i = 0; i < 22; i++) k.tone(.1 + i * .04, 74 + i * 1.6, .05, .06 + i * .004, { type: 'sawtooth', open: 420 }); k.noise(1.15, .85, .2, 900, { to: 380, attack: .2, q: 1.2 }); k.tone(1.15, 520, .7, .02, { from: 700, slide: .6 }); }],
    snort: [.6, k => { k.noise(0, .22, .5, 420, { to: 900, attack: .05, q: 2 }); k.tone(0, 120, .2, .16, { type: 'sawtooth', from: 85, slide: .15, open: 600 }); }],
    knock: [.7, k => [0, .17].forEach(t => { k.tone(t, 170, .11, .6, { type: 'triangle', from: 330, slide: .03 }); k.tone(t, 420, .05, .2, { from: 640 }); k.noise(t, .03, .3, 1500); })],
    wipe: [.5, k => { k.noise(0, .3, .16, 900, { to: 2600, attack: .08, q: 1.4 }); k.tone(.02, 1250, .2, .02, { from: 760, slide: .18 }); }],
    back: [1.2, k => { k.back(0, 80, .6, .14); k.back(.2, 87, .6, .1, .4); }],
    appear: [2, k => { k.noise(0, .5, .1, 700, { to: 5200, attack: .4 }); [76, 80, 83, 87, 90].forEach((m, i) => k.glass(.34 + i * .05, m, .12, (i - 2) / 4)); k.back(0, 78, .34, .12); k.tone(.34, 82, .7, .28, { from: 170 }); }],
    silly: [1.4, k => { [0, .15, .3].forEach((t, i) => k.tone(t, 300 - i * 45, .2, .22, { type: 'triangle', from: 620 - i * 80, slide: .13, pan: (i - 1) * .4 })); k.tone(.5, 150, .5, .2, { type: 'triangle', from: 90, slide: .3 }); }],
    drip: [.6, k => { k.drop(0, .2); k.drop(.13, .13); }],
    tok: [.3, k => { k.tone(0, 230, .09, .24, { type: 'triangle', from: 410 }); k.noise(0, .04, .1, 1200); }],
    fall: [1.6, k => [83, 79, 76, 72, 68].forEach((m, i) => k.glass(i * .11, m, .1, i / 5 - .5))],
    pop: [.9, k => { k.tone(0, 1500, .07, .3, { from: 420, slide: .05 }); k.noise(0, .06, .3, 2600); for (let i = 0; i < 6; i++) k.tone(.1 + i * .06, 1900 + Math.random() * 1500, .05, .05, { pan: Math.random() * 2 - 1 }); }],
    tap: [.5, k => { k.tone(0, 760, .09, .16, { from: 480 }); k.glass(.03, 87, .06); }],
    pick: [1.6, k => { k.drop(0, .22); k.glass(.05, 80, .16); k.glass(.14, 87, .13, .4); }],
    step: [.7, k => k.noise(0, .5, .1, 300, { to: 1500, attack: .3 })],
    bell: [2.6, k => [0, .34].forEach(t => { [1, 2.76, 5.4].forEach((r, i) => k.tone(t, 1320 * r, 1.6 - i * .5, .12 / (i + 1))); k.noise(t, .02, .1, 6000); })],
    train: [3.2, k => { for (let i = 0; i < 9; i++) { const t = i * (.17 + i * .014); k.noise(t, .1, .13 - i * .008, 420, { q: .8 }); } [523, 659, 784].forEach(f => k.tone(1.7, f, 1.2, .045, { type: 'triangle', attack: .06, hold: .3, open: 1800 })); }],
    rip: [.8, k => { for (let i = 0; i < 14; i++) k.noise(i * .024, .03, .2 + Math.random() * .1, 2400 + Math.random() * 2600, { q: 1 }); }],
  });
  Object.values(root.GrimmerglenStories.MEMORIES).forEach(({ phrase }) => { const p = STYLES.sneaky.tune[phrase]; SHORT['phrase ' + phrase] = [6, k => { p.forEach(([b, m]) => k.glass(b * .45, m + 12, .2, .2)); k.slide(0, p, .45, .14, { mouth: true }); }]; });
  function mix(seconds, write, loud) {
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext, o = new Off(2, Math.ceil(seconds * RATE), RATE); write(kit(o, loud));
    return new Promise((done, fail) => { o.oncomplete = e => done(e.renderedBuffer); const p = o.startRendering(); if (p && p.then) p.then(done, fail); });
  }
  const own = (n, r) => S.context().createBuffer(2, n, r);
  async function loop(kind, which) {            // the last notes ring on over the beginning: no seam
    const L = lengthOf(which), b = await mix(L + 2.6, k => song(k, kind, which), STYLES[which].gain), n = Math.round(L * RATE), out = own(n, RATE);
    for (let c = 0; c < 2; c++) { const a = b.getChannelData(c), d = out.getChannelData(c); for (let i = 0; i < a.length; i++) d[i % n] += a[i]; }
    return out;
  }
  const buf = {}, url = {}, songs = {};
  const fileOf = (name, b) => url[name] || (url[name] = S.toFile(b));
  async function shorts() { for (const n of Object.keys(SHORT)) buf[n] = await mix(SHORT[n][0], SHORT[n][1]); }

  function start(name, b, o = {}) {             // plays now
    if (FILES) { const h = S.playFile(fileOf(name, b), { volume: Math.min(1, o.level == null ? 1 : o.level), loop: !!o.loop, at: o.at || 0, onFail: o.onFail }); return { stop: h.stop, level(v) { h.el.volume = Math.max(0, Math.min(1, v)); }, now: () => h.el.currentTime }; }
    const ac = S.context(), s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.loop = !!o.loop; g.gain.value = o.level == null ? 1 : o.level; s.connect(g); g.connect(ac.destination); s.start(0, o.at || 0);
    const t0 = ac.currentTime - (o.at || 0);
    return { stop() { try { g.gain.setTargetAtTime(0, ac.currentTime, .03); s.stop(ac.currentTime + .2); } catch (_) {} }, level(v) { g.gain.setTargetAtTime(v, ac.currentTime, .12); }, now: () => ac.currentTime - t0 };
  }
  function play(name, level = 1) { if (!buf[name]) return null; try { return start(name, buf[name], { level }); } catch (_) { return null; } }

  /* the music: fades between its three forms at the same place in the tune, and steps back while she speaks */
  let on = null, going = [], want = null, duck = 1, base = .8, line = Promise.resolve();
  const make = (kind, which) => { const id = which + ' ' + kind; return songs[id] || (songs[id] = line = line.catch(() => {}).then(() => loop(kind, which)).catch(e => { delete songs[id]; throw e; })); };      // one at a time
  let wanted = null;                               // the music that should be playing now, for another try
  const sounding = () => !!on && !on.dead && (FILES || on.ac === S.context());
  async function music(kind, level = .8) {
    base = level; const id = kind && style + ' ' + kind; want = id; wanted = kind; if (sounding() && on.id === id) return true;
    const which = style; let b = null;
    if (kind) { try { b = await make(kind, which); } catch (e) { console.warn('[grimmerglen] the music could not be made:', e && e.message); return false; } }
    if (want !== id) return false; if (sounding() && on.id === id) return true;
    const at = sounding() && on.which === which && kind !== 'whole' ? on.h.now() % lengthOf(which) : 0; if (on && !on.dead) going.push(on); on = null; if (!b) return !kind;
    const next = { id, kind, which, v: 0, dead: false, ac: FILES ? null : S.context() };
    try { next.h = start('song ' + id, b, { loop: true, level: 0, at, onFail: () => { next.dead = true; } }); } catch (e) { console.warn('[grimmerglen] the music did not start:', e && e.message); return false; }
    on = next; return true;
  }
  // Music that failed (a refused file, a lost audio context, too little memory) is tried again at the next tap.
  if (root.addEventListener) ['pointerdown', 'keydown'].forEach(type => root.addEventListener(type, () => { if (wanted && !sounding() && !away()) music(wanted, base); }, { capture: true, passive: true }));
  setInterval(() => {
    going = going.filter(m => { m.v -= .05; m.h.level(Math.max(0, m.v)); if (m.v > 0) return true; m.h.stop(); return false; });
    if (on && !on.dead) { const to = away() ? 0 : base * duck; on.v += Math.max(-.09, Math.min(.05, to - on.v)); on.h.level(on.v); }
  }, 60);

  const away = () => !!(root.document && document.hidden);
  if (root.document) document.addEventListener('visibilitychange', () => { if (away() && on) { on.v = 0; on.h.level(0); } });
  if (root.addEventListener) root.addEventListener('pagehide', () => { if (on) { on.h.stop(); on = null; } want = wanted = null; });
  function tidy(keep) { Object.keys(songs).forEach(id => { if (id !== style + ' ' + keep && !(on && on.id === id) && !going.some(m => m.id === id)) { delete songs[id]; if (url['song ' + id]) { URL.revokeObjectURL(url['song ' + id]); delete url['song ' + id]; } } }); }

  /* Her voice. done: the line has really ended. Nothing cuts a line short: a second one waits for the first.
     to: stop there, only where the recording is silent (between two sentences) */
  let speaking = null, ends = 0, voiceNow = null; const shapes = {}, STORIES = root.GrimmerglenStories, key = name => 'gg ' + STORIES.clip(name);
  const talking = () => performance.now() < ends, has = name => !!S.buffer(key(name)), reading = name => Math.max(1.6, .7 + .42 * (STORIES.textOf(name) || '').split(' ').length);      // no voice: time to read the line
  function say(name, o = {}) {
    const b = S.buffer(key(name)), late = Math.max(0, ends - performance.now()), sec = b ? o.to || b.duration : reading(name), hold = late + sec * 1000 + (o.to ? 0 : 140); ends = performance.now() + hold;
    const go = () => { if (!b) return; duck = .3; const h = start('v ' + name, b, { level: FILES ? 1 : 1.25 }); speaking = h; shape(name, b); voiceNow = { name, h, t: performance.now() }; if (o.to) setTimeout(() => h.stop(), sec * 1000); };
    if (late) setTimeout(go, late); else go();
    return { sec, done: new Promise(r => setTimeout(() => { if (!talking()) { speaking = null; duck = 1; } r(); }, hold)) };
  }
  function shape(name, b) { if (!shapes[name]) { const d = b.getChannelData(0), n = Math.floor(b.sampleRate / 25), out = []; let top = .001; for (let i = 0; i < d.length; i += n) { let v = 0; for (let j = i; j < Math.min(d.length, i + n); j += 4) v += d[j] * d[j]; v = Math.sqrt(v / (n / 4)); out.push(v); top = Math.max(top, v); } shapes[name] = out.map(v => v / top); } return shapes[name]; }
  function mouth() { if (!voiceNow || voiceNow.h !== speaking) return 0; return shapes[voiceNow.name][Math.floor((performance.now() - voiceNow.t - 60) / 40)] || 0; }

  const address = clip => new URL(`../grimmerglen/${clip}.mp3`, String((root.BOOHA_MEDIA && root.BOOHA_MEDIA.audioRoot) || '').replace(/\/+$/, '') + '/').href;
  let small = null;
  /* Everything one daydream needs. true only if every line of hers came. */
  async function load(memory, level) {
    small = small || shorts(); const got = Promise.all(STORIES.clips(memory, level).map(clip => S.load('gg ' + clip, address(clip)))); await small; make('bed', style); make('whole', style); return (await got).every(Boolean);
  }
  const fetch = clip => S.load('gg ' + clip, address(clip));      // one more line of hers
  async function awake() { S.unlock(); for (let i = 0; i < 12 && !S.isRunning(); i++) await new Promise(r => setTimeout(r, 60)); return S.isRunning(); }
  root.GrimmerglenSound = { load, fetch, has, awake, prepare: kind => make(kind, style), play, say, talking, sounding, canSpeak: name => has(name) && (!!FILES || S.isRunning()), mouth, music, tidy, beat: () => beatOf(style), NOTES, address, mix, song, lengthOf };
})(typeof window !== 'undefined' ? window : globalThis);
