/* The sound of catching a ghost: the band, each ghost's own sound and the dark are made here in code; the
   voices are recordings (js/muenba-stories.js). js/muenba-catch.js decides what happens.

   Each part of the song is mixed ahead of time into one piece (a "take"), so the drums and
   her voice can never drift apart. The same piece is played live, or as a file in Safari on
   a Mac, where live sound can be silent (js/booha-sfx.js, as in the Maze and Karasuki).
   A recording that does not come is left out; the band plays on and the words are written.

     MuenbaCatchSound.load(story, level)  -> did the voices come? (true / false)
       .lineTake .gapTake .questionTake .songTake (d, ...)   -> { ready, dur, drop(), ... }
       .begin(take, at)  -> { raw(), stop() }     .play(name)  .say(clip)  .hush()  .awake()
       .cry(story or 'thump', level, pan)  .calls(story, level, pan)     -> seconds, 0 if not ready     .quiet()  ends them
       .loadNuppi()  .say('nuppi/hello')  .seconds(clip) */
(function (root) {
  'use strict';
  if (!root.BoohaSFX) return;
  const window = root, S = root.BoohaSFX, FILES = S.filesOnly(), B = 0.6, RATE = 24000;      // the voices were recorded at 24000 too     // B: one beat, 100 a minute
  let who = 'tinkley';
  // One note of the ghost's own instrument: in the dark, under the words, and when a word is tapped.
  const VOICE = {
    tinkley: (k, t, m, l) => k.bell(t, m, l),
    fuzzle: (k, t, m, l) => { k.tone(t, hz(m - 29), .32, l * 1.7, { from: hz(m - 12), slide: .06 }); k.tone(t, hz(m), .5, l * .8, { type: 'triangle', open: 2600, shut: 500 }); k.noise(t, .07, l * .8, 1100); },
    glimmer: (k, t, m, l) => [0, 1, 2].forEach(n => k.tone(t + n * .17, hz(m + 12), .7, l * Math.pow(.48, n), { type: 'triangle', open: 5600, pan: n ? (n % 2 ? .6 : -.6) : 0 })),
    nibsy: (k, t, m, l) => { k.tone(t, hz(m + 12), .22, l, { from: hz(m), slide: .05 }); k.tone(t, hz(m), .6, l * .6, { type: 'triangle', open: 3000 }); k.noise(t, .04, l * .7, 3600, { q: 4 }); },
    twiddle: (k, t, m, l) => { k.tone(t, hz(m), .6, l, { type: 'triangle', from: hz(m + 2), slide: .07, open: 4200, shut: 900 }); k.tone(t, hz(m + 12), .3, l * .35, { type: 'triangle' }); },
  };
  const EVEN = { tinkley: 1, fuzzle: 1.5, glimmer: 2.1, nibsy: 2.3, twiddle: 2.2 };      // so all five sound equally loud
  const own = (k, t, m, l) => (VOICE[who] || VOICE.tinkley)(k, t, m, l * (EVEN[who] || 1));
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const CHORDS = { Am: [45, 72, 76, 81], F: [41, 72, 77, 81], Dm: [38, 74, 77, 81], E: [40, 71, 76, 80] };

  /* ── the instruments ── */
  function kit(ac) {
    const mix = ac.createGain(), end = ac.createDynamicsCompressor(), wet = ac.createGain(), echo = ac.createConvolver();
    const n = Math.floor(ac.sampleRate * 2.4), tail = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { y += ((Math.random() * 2 - 1) - y) * .35; d[i] = y * Math.pow(1 - i / n, 3); } }
    echo.buffer = tail; wet.gain.value = .55;
    end.threshold.value = -7; end.ratio.value = 12; end.attack.value = .003; end.release.value = .15;
    mix.connect(end); echo.connect(wet); wet.connect(end); const out = ac.createGain(); out.gain.value = .8; end.connect(out); out.connect(ac.destination);
    const band = ac.createGain(), send = ac.createGain(); band.connect(mix); band.connect(send); send.gain.value = .3; send.connect(echo);
    const hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), g = hiss.getChannelData(0); for (let i = 0; i < g.length; i++) g[i] = Math.random() * 2 - 1;
    function pan(node, v) { if (v && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = v; node.connect(p); return p; } return node; }
    function tone(t, f, len, level, o = {}) {
      const s = ac.createOscillator(), e = ac.createGain(), l = ac.createBiquadFilter();
      s.type = o.type || 'sine'; s.frequency.setValueAtTime(o.from || f, t); if (o.from) s.frequency.exponentialRampToValueAtTime(f, t + (o.slide || .08));
      if (o.detune) s.detune.value = o.detune;
      l.type = 'lowpass'; l.frequency.setValueAtTime(o.open || 9000, t); if (o.shut) l.frequency.exponentialRampToValueAtTime(o.shut, t + len);
      const up = o.attack || .004; e.gain.setValueAtTime(.0001, t); e.gain.linearRampToValueAtTime(level, t + up); if (o.hold) e.gain.setValueAtTime(level, t + Math.max(up, len - o.hold)); e.gain.exponentialRampToValueAtTime(.0001, t + len);
      s.connect(l); l.connect(e); pan(e, o.pan).connect(o.out || band); s.start(t); s.stop(t + len + .02);
    }
    function noise(t, len, level, f, o = {}) {
      const s = ac.createBufferSource(), e = ac.createGain(), b = ac.createBiquadFilter();
      s.buffer = hiss; s.loop = true; b.type = o.type || 'bandpass'; b.Q.value = o.q || 1; b.frequency.setValueAtTime(f, t); if (o.to) b.frequency.exponentialRampToValueAtTime(o.to, t + len);
      e.gain.setValueAtTime(.0001, t); e.gain.linearRampToValueAtTime(level, t + (o.attack || .003)); e.gain.exponentialRampToValueAtTime(.0001, t + len);
      s.connect(b); b.connect(e); pan(e, o.pan).connect(band); s.start(t, Math.random() * .5); s.stop(t + len + .02);
    }
    // Her bell: small, old, a little cracked.
    function bell(t, m, level) {
      const f = hz(m);
      tone(t, f, 1.9, level); tone(t, f * 1.006, 1.5, level * .45); tone(t, f * 2.41, .9, level * .42); tone(t, f * 3.9, .45, level * .26); tone(t, f * 6.3, .14, level * .2);
      noise(t, .02, level * .5, 5200);
    }
    // A recorded voice. hole: [from, to] seconds of the clip to leave silent.
    function voice(name, t, level, o = {}) {
      const buf = clip(name); if (!buf) return;
      const s = ac.createBufferSource(), v = ac.createGain(), skip = o.s && buf.duration - o.s > .03 ? .046 : 0;     // some browsers keep the silence an mp3 starts with
      const at = Math.max(0, t), cut = skip + (at - t);
      s.buffer = buf; v.gain.setValueAtTime(level, 0);
      if (o.hole) { const [a, b] = o.hole; v.gain.setValueAtTime(level, Math.max(0, t + a - .03)); v.gain.linearRampToValueAtTime(0, t + a + .01); v.gain.setValueAtTime(0, t + b - .01); v.gain.linearRampToValueAtTime(level, t + b + .03); }
      s.connect(v); v.connect(mix); const w = ac.createGain(); w.gain.value = o.far || .12; v.connect(w); w.connect(echo); s.start(at, cut);
    }
    return { tone, noise, bell, voice };
  }

  /* ── the band. level 0 a heartbeat, 1 bones and bass, 2 plucks, 3 strings, 4 everyone ── */
  function groove(k, from, beats, level, chords) {
    for (let b = 0; b < beats; b += .5) {
      const t = (from + b) * B, on = b % 1 === 0, i = b % 4, c = CHORDS[chords[Math.floor(b / 4) % chords.length]];
      const heart = v => { k.tone(t, 50, .3, v, { from: 120, slide: .06 }); k.tone(t, 105, .09, v * .35, { from: 210 }); k.tone(t + .19, 46, .26, v * .55, { from: 95, slide: .06 }); };
      if (level === 0) { if (i === 0 || i === 2) heart(i ? .3 : .4); if (i === 3.5) k.noise(t, .5, .012, 900, { attack: .3 }); continue; }
      if (on && (level > 1 || i % 2 === 0)) { k.tone(t, 48, .3, i ? .42 : .56, { from: 150, slide: .06 }); k.tone(t, 110, .08, .2, { from: 240 }); }
      if (level > 1 && (i === 1 || i === 3)) { k.noise(t, .07, .13, 1900, { q: 3, pan: .2 }); k.tone(t, 820, .05, .07, { type: 'triangle', from: 1250, pan: .2 }); }      // bones
      if (!on) { k.noise(t, .035, level > 2 ? .055 : .035, 6200, { q: 2, pan: -.35 }); k.tone(t, 1480, .03, .02, { type: 'triangle', pan: -.35 }); }
      if (i === 0 || i === 1.5 || (level > 1 && i === 2.5)) { const m = c[0] + (i === 2.5 ? 7 : 0); k.tone(t, hz(m), .42, .2, { type: 'triangle', open: 900, shut: 200 }); k.tone(t, hz(m + 12), .3, .1, { type: 'sawtooth', open: 700, shut: 160 }); }
      if (level > 1 && !on) [1, 2].forEach(n => k.tone(t, hz(c[n] - 12), .17, .055, { type: 'triangle', open: 2600, shut: 500, pan: .3 - n * .2 }));
      if (level > 2 && i === 0) [1, 2, 3].forEach(n => [-8, 8].forEach(d => k.tone(t, hz(c[n] - 12), 4 * B, .012, { type: 'sawtooth', detune: d, open: 1100, attack: .4, hold: .5, pan: d / 14 })));
      if (level > 3) { if (on) k.tone(t, hz(c[1 + (b % 3)] + 12), .5, .022, { pan: .5 }); if (i === 3.5) k.noise(t, .12, .06, 3200, { q: 1 }); if (i === 0 && b % 8 === 0) k.noise(t, 1.3, .05, 5000, { type: 'highpass' }); }
    }
  }
  const FIRST = ['Am', 'F'], SECOND = ['Dm', 'E'];
  function pitch(chords, beat, j) { const c = CHORDS[chords[Math.floor(beat / 4) % chords.length]]; return c[1 + ((j + (beat >= 4 ? 1 : 0)) % 3)]; }
  const four = b => Math.ceil(b / 4) * 4;

  /* ── mixing ahead ── */
  function mix(seconds, write) {
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext, o = new Off(2, Math.ceil(seconds * RATE), RATE);
    write(kit(o));
    return new Promise((done, fail) => { o.oncomplete = e => done(e.renderedBuffer); const p = o.startRendering(); if (p && p.then) p.then(done, fail); });
  }
  function take(beats, write, more) {
    const t = Object.assign({ dur: beats * B, buf: null, url: '' }, more);
    t.ready = mix(beats * B + .1, write).then(b => { if (t.gone) return t; t.buf = b; if (FILES) t.url = S.toFile(b); return t; });
    t.drop = () => { t.gone = true; if (t.url) URL.revokeObjectURL(t.url); t.buf = null; t.url = ''; };
    t.ready.catch(() => {});
    return t;
  }

  const turn = l => (l.beats[l.beats.length - 1] > 7 ? 12 : 8);      // beats a line needs

  /* One line: hear it in the dark, see it said on the beat, then the player's turn. */
  function lineTake(d, l, i) {
    const hear = four(2 + l.say / B + 1.5), n = turn(l), watch = hear, tap = hear + n, end = tap + n;
    return take(end, k => {
      groove(k, 0, hear, 0, FIRST); groove(k, watch, n, 1 + Math.min(1, i), FIRST); groove(k, tap, n, 2 + Math.min(1, i), FIRST);
      k.voice(`${d.file}-${i + 1}-say`, 2 * B, 1.35, { far: .5 });
      k.voice(`${d.file}-${i + 1}-beat`, watch * B - l.lead, 1.5, { s: l.s });
      l.beats.forEach((b, j) => own(k, (watch + b) * B, pitch(FIRST, b, j), .07));
      k.noise((tap - 1) * B, B, .07, 500, { to: 4200, attack: B * .9 });
    }, { hear, watch, tap, beats: l.beats, again: watch * B - l.lead - .35, pitches: l.beats.map((b, j) => pitch(FIRST, b, j)) });
  }
  /* The line again with one word missing. */
  function gapTake(d, l, i) {
    const strong = l.t.split(' ').map((w, n) => (w[0] === '*' ? n : -1)).filter(n => n >= 0), at = l.at === undefined ? l.beats[strong.indexOf(l.gap[0])] : l.at, pre = at < 2 ? 8 : 4, n = turn(l);
    return take(pre + n, k => {
      groove(k, 0, pre + n, 2 + Math.min(1, i), SECOND);
      k.voice(`${d.file}-${i + 1}-beat`, pre * B - l.lead, 1.5, { s: l.s, hole: l.w[l.gap[0]] });
    }, { start: pre, target: (pre + at) * B, fall: 6 * B });
  }
  function questionTake(d) {
    const asked = four(2 + d.qs / B + 1), target = asked + 8;
    return take(target + 3, k => {
      groove(k, 0, asked, 0, SECOND); groove(k, asked, 8, 1, SECOND); k.tone(target * B, 50, .9, .5, { from: 160 });
      k.voice(`${d.file}-question`, 2 * B, 1.45, { far: .3 });
    }, { asked, target: target * B, fall: 8 * B });
  }
  function songTake(d) {
    const starts = [4, 12, 20], last = turn(d.lines[2]), final = 20 + last, notes = [];      // only the last line may be a long one
    d.lines.forEach((l, i) => l.beats.forEach((b, j) => notes.push({ beat: starts[i] + b, line: i, j, m: pitch(i === 1 ? SECOND : FIRST, b, j) })));
    return take(final + 4, k => {
      groove(k, 0, 4, 2, ['Am']); groove(k, 4, 8, 4, FIRST); groove(k, 12, 8, 4, SECOND); groove(k, 20, last, 4, FIRST);
      d.lines.forEach((l, i) => k.voice(`${d.file}-${i + 1}-beat`, starts[i] * B - l.lead, 1.5, { s: l.s }));
      notes.forEach(n => own(k, n.beat * B, n.m, .035));
      [69, 76, 81, 84].forEach((m, i) => k.bell((final + i * .25) * B, m, .16)); k.tone(final * B, 55, 1.8, .5, { from: 160 }); k.noise(final * B, 1.8, .07, 4000, { type: 'highpass' });
    }, { starts, final, notes });
  }

  /* ── short sounds, mixed once in one go and cut apart ── */
  let short = {}, urls = {};
  const sets = {};
  const SHORT = {
    b71: [2], b72: [2], b74: [2], b76: [2], b77: [2], b80: [2], b81: [2],
    plip: [.5, (k, t) => { k.tone(t, 1750, .12, .6, { from: 760, slide: .05 }); k.tone(t + .14, 1500, .1, .4, { from: 700, slide: .05 }); }],
    creak: [.7, (k, t) => k.tone(t, 330, .5, .32, { type: 'sawtooth', from: 190, slide: .42, open: 1500, attack: .06 })],
    cough: [.5, (k, t) => { k.noise(t, .09, .5, 620, { q: 2 }); k.noise(t + .15, .12, .42, 520, { q: 2 }); }],
    tok: [.3, (k, t) => { k.tone(t, 170, .09, .3, { type: 'triangle', from: 300 }); k.noise(t, .05, .12, 900); }],
    right: [1.8, (k, t) => [76, 81, 84, 88].forEach((m, i) => k.bell(t + i * .06, m, .17))],
    bad: [1, (k, t) => { k.tone(t, 98, .7, .2, { type: 'sawtooth', from: 208, slide: .5, open: 900 }); k.tone(t, 104, .7, .16, { type: 'sawtooth', from: 220, slide: .5, open: 900 }); }],
    breath: [1.6, (k, t) => { k.noise(t, .7, .3, 380, { attack: .35, q: 2 }); k.noise(t + .75, .7, .22, 240, { attack: .2, q: 2 }); k.tone(t, 52, 1.4, .24, { type: 'sawtooth', open: 220, attack: .4, hold: .4 }); }],
    boom: [2.4, (k, t) => { k.noise(t, .5, .2, 300, { to: 3600, attack: .45 }); k.tone(t + .5, 41, 1.7, .6, { from: 140 }); k.noise(t + .5, .5, .2, 260, { type: 'lowpass' }); [69, 72, 76].forEach((m, i) => k.bell(t + .55 + i * .12, m, .14)); }],
    drip: [1.4, (k, t) => { k.tone(t, 1250, .08, .05, { from: 620 }); k.noise(t, 1.2, .014, 700, { attack: .5 }); }],
  };
  // The notes, on the instrument of the ghost of the moment.
  Object.keys(SHORT).forEach(n => { if (/^b\d/.test(n)) { const m = +n.slice(1); SHORT[n][1] = (k, t) => own(k, t, m, .33); } });
  function makeShort() {
    const mine = {}; let at = .05; const where = {};
    Object.keys(SHORT).forEach(n => { where[n] = at; at += SHORT[n][0] + .1; });
    return mix(at, k => Object.keys(SHORT).forEach(n => SHORT[n][1](k, where[n]))).then(all => {
      Object.keys(SHORT).forEach(n => { mine[n] = cut(all, where[n], SHORT[n][0]); }); return mine;
    });
  }
  function cut(buf, from, len) {
    const r = buf.sampleRate, n = Math.floor(len * r), out = S.context().createBuffer(buf.numberOfChannels, n, r), fade = Math.floor(.006 * r);
    for (let c = 0; c < buf.numberOfChannels; c++) { const a = buf.getChannelData(c), b = out.getChannelData(c), o = Math.floor(from * r); for (let i = 0; i < n; i++) b[i] = (a[o + i] || 0) * Math.min(1, i / fade + .2, (n - i) / fade); }
    return out;
  }
  // One word of hers, for the moment the player catches it.
  function word(d, l, i) {
    const buf = clip(`${d.file}-${i + 1}-beat`), [a, b] = l.w[l.gap[0]]; if (!buf) return;
    short.word = cut(buf, a + (buf.duration - l.s > .03 ? .046 : 0), b - a + .04); if (urls.word) { URL.revokeObjectURL(urls.word); delete urls.word; }
  }

  function start(buf, url, o) {          // plays now; returns { stop, raw } with raw() = seconds into it
    if (FILES) { let on = false; const h = S.playFile(url, { volume: Math.min(1, o.level || 1), at: o.at || 0, onStart() { on = true; }, onFail() { on = null; }, onEnd() { on = 'over'; } });      // after its end the player may already play something else
      return { stop: h.stop, raw: () => (on === null ? NaN : on === 'over' ? buf.duration : on ? h.el.currentTime : -1) }; }
    const ac = S.context(), s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; g.gain.value = o.level == null ? 1 : o.level; s.connect(g);
    let end = g; if (o.pan && ac.createStereoPanner) { end = ac.createStereoPanner(); end.pan.value = o.pan; g.connect(end); } end.connect(ac.destination);
    const t0 = ac.currentTime + (o.later || 0), late = Math.min(.25, ac.outputLatency || ac.baseLatency || 0); s.start(t0, o.at || 0);
    return { stop() { try { g.gain.setTargetAtTime(0, ac.currentTime, .03); s.stop(ac.currentTime + .15); } catch (_) {} }, raw: () => (ac.state === 'running' ? ac.currentTime - t0 - late + (o.at || 0) : NaN) };
  }
  function play(name, level = 1, pan = 0) { const b = short[name]; if (!b) return; if (FILES && !urls[name]) urls[name] = S.toFile(b); try { return start(b, urls[name], { level, pan }); } catch (_) {} }
  /* ── the walk through the cemetery (js/muenba-hunt.js): what is heard from afar, one short
     piece each, made when first asked for. Returns its length, or 0 while it is being made. ── */
  const WALK = {
    thump: [.7, (k, t) => { k.tone(t, 50, .3, .8, { from: 120, slide: .06 }); k.tone(t, 105, .1, .34, { from: 210 }); k.tone(t + .2, 46, .28, .5, { from: 95, slide: .06 }); k.tone(t + .2, 98, .08, .2, { from: 180 }); }],
    breath: SHORT.breath,
    wind: [4, (k, t) => { k.noise(t, 3.4, .16, 380, { to: 900, attack: 1.6, q: 1.6 }); k.noise(t + .6, 2.8, .05, 2100, { attack: 1.2, q: 3 }); }],
  };
  const walk = {}, sides = {}; let making = Promise.resolve();
  function piece(what) {
    if (typeof what === 'string') return WALK[what];
    let long = 0; const at = what.hear.map(([, rest]) => { const t = long; long += rest; return t; });
    return [long + 1, (k, t) => what.hear.forEach(([n], i) => { const m = /^b(\d+)$/.exec(n); if (m) VOICE[what.folder](k, t + at[i], +m[1], .33 * EVEN[what.folder]); else SHORT[n][1](k, t + at[i]); })];
  }
  // All equally loud: the loudest third of a second comes to 0.14, without passing full volume.
  function even(b) {
    const n = Math.floor(b.sampleRate * .33), sides = []; let top = 0, peak = 0;
    for (let c = 0; c < b.numberOfChannels; c++) sides.push(b.getChannelData(c));
    for (let i = 0; i + n <= b.length; i += n >> 1) { let e = 0; sides.forEach(d => { for (let j = i; j < i + n; j++) { e += d[j] * d[j]; peak = Math.max(peak, Math.abs(d[j])); } }); top = Math.max(top, Math.sqrt(e / n / sides.length)); }
    const gain = top ? Math.min(.14 / top, .95 / peak) : 1;
    sides.forEach(d => { for (let i = 0; i < d.length; i++) d[i] *= gain; }); return b;
  }
  function cry(what, level = 1, pan = 0) {
    const name = typeof what === 'string' ? what : what.folder;
    if (!(name in walk)) {
      const [len, make] = piece(what); walk[name] = null;
      making = making.then(() => mix(len + .1, k => make(k, .05))).then(b => { walk[name] = even(b); }, () => { root.setTimeout(() => { delete walk[name]; }, 5000); });
    }
    return sound(name, walk[name], level, pan);
  }
  // Her recorded call, if it has come.
  const asked = {};
  function calls(story, level = 1, pan = 0) {
    const name = `muenba/${story.folder}/call`, b = S.buffer(name), now = Date.now();
    // Not here yet: ask, and if it does not come, ask again a little later.
    if (!b && now > (asked[name] || 0)) { asked[name] = now + 12000; try { Promise.resolve(S.load(name, address(`${story.folder}/call`))).catch(() => {}); } catch (_) {} }
    return sound(name, b, level, pan);
  }
  // What is sounding from afar now; quiet() ends it (a window opens, the page is put away).
  let far = [];
  function keep(h, long) { const now = Date.now(); far = far.filter(x => x.until > now); far.push({ stop: h.stop, until: now + long * 1000 }); }
  function quiet() { const now = Date.now(); far.forEach(x => { if (x.until > now) x.stop(); }); far = []; }
  function sound(name, b, level, pan) {
    if (!b) return 0;
    try {
      if (!FILES) { if (!S.isRunning()) return 0; keep(start(b, '', { level, pan }), b.duration); return b.duration; }
      // A file cannot be moved to one side while it plays, so there is one for each side.
      const p = pan < -.3 ? -1 : pan > .3 ? 1 : 0, own = sides[name] = sides[name] || {};
      if (!own[p]) own[p] = S.toFile({ numberOfChannels: 2, length: b.length, sampleRate: b.sampleRate, getChannelData(c) { const d = Float32Array.from(b.getChannelData(Math.min(c, b.numberOfChannels - 1))); if (p && (c ? 1 : -1) !== p) for (let i = 0; i < d.length; i++) d[i] *= .2; return d; } });
      keep(start(b, own[p], { level }), b.duration); return b.duration;
    } catch (_) { return 0; }
  }

  function say(name, level = 1.3) {       // a recorded line by itself; resolves when it has ended
    const b = clip(name); if (!b) return new Promise(r => setTimeout(r, 1500));      // time to read it instead
    if (FILES && !urls[name]) urls[name] = S.toFile(b);
    let h = start(b, urls[name], { level }); speaking = h;
    // Followed to its end, however late it starts. Safari can lose a file that starts right after
    // another one stopped: once more, then. One that still does not come, or stands still, is
    // stopped for good, so it can never be heard after this is over.
    return new Promise(r => {
      let seen = 0, moved = Date.now(), again = FILES;
      const end = () => { if (speaking === h) speaking = null; r(); };
      (function look() {
        if (speaking !== h) { r(); return; }      // hushed, or someone else speaks
        const now = Date.now(), said = h.raw();
        if (said >= b.duration - .03) { root.setTimeout(() => { h.stop(); end(); }, 120); return; }
        if (said > seen) { seen = said; moved = now; }
        else if (!seen && again && (now - moved > 1500 || Number.isNaN(said))) { again = false; moved = now; h.stop(); h = speaking = start(b, urls[name], { level }); }
        else if (now - moved > (seen ? 2500 : 5000)) { h.stop(); end(); return; }
        root.setTimeout(look, 50);
      })();
    });
  }
  let speaking = null;
  /* ── the recordings: muenba/<ghost>/<clip>.mp3, a sibling of the lessons' audio folder ── */
  let folder = '';
  const place = name => (name.includes('/') ? name : name.startsWith('hunt-') ? `nuppi/${name}` : `${folder}/${name}`);
  const clip = name => S.buffer(`muenba/${place(name)}`);
  const address = name => new URL(`../muenba/${place(name)}.mp3`, String((root.BOOHA_MEDIA && root.BOOHA_MEDIA.audioRoot) || '').replace(/\/+$/, '') + '/').href;
  // Asked for as soon as she is near, so she can speak at once when she is found.
  function load(story, level) {
    folder = who = story.folder; const f = level.file, mine = folder;
    const names = [story.hunt, 'found', 'again', 'wrong', 'thanks', `${f}-question`, `${f}-reveal`];
    [1, 2, 3].forEach(i => names.push(`${f}-${i}-say`, `${f}-${i}-beat`));
    sets[mine] = sets[mine] || makeShort().catch(e => { delete sets[mine]; throw e; });
    let all;
    try { all = Promise.all(names.map(n => S.load(`muenba/${place(n)}`, address(n)))); } catch (_) { all = Promise.resolve([false]); }
    return Promise.all([all, sets[mine]]).then(([got, notes]) => { if (who === mine && short !== notes) { Object.values(urls).forEach(u => URL.revokeObjectURL(u)); urls = {}; short = Object.assign({}, notes); } return got.every(Boolean); });
  }
  // Nuppi's own lines, for js/muenba-nuppi.js.
  const NUPPI = ['hello', 'danger', 'return', 'thanks', 'all-five', 'hunt-tinkley', 'hunt-fuzzle', 'hunt-glimmer', 'hunt-nibsy', 'hunt-twiddle'];
  function loadNuppi(name) {
    const names = name ? [name] : NUPPI.map(n => `nuppi/${n}`);
    try { return Promise.all(names.map(n => S.load(`muenba/${n}`, address(n)))).then(got => got.every(Boolean)); } catch (_) { return Promise.resolve(false); }
  }
  const heard = name => !!clip(name);
  const seconds = name => { const b = clip(name); return b ? b.duration : 0; };
  async function awake() { S.unlock(); for (let i = 0; i < 12 && !S.isRunning(); i++) await new Promise(r => setTimeout(r, 60)); return S.isRunning(); }

  root.MuenbaCatchSound = Object.freeze({ B, FILES, load, loadNuppi, heard, seconds, address, awake, play, say, cry, calls, quiet, has: name => !!walk[name], awakeNow: () => FILES || S.isRunning(), hush() { if (speaking) speaking.stop(); speaking = null; }, begin: (t, at) => start(t.buf, t.url, { at, later: .06, level: 1 }), lineTake, gapTake, questionTake, songTake, word });
})(typeof window !== 'undefined' ? window : globalThis);
