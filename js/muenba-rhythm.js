/* Muenba's rhythm rounds: the songs, the music behind them, the clock, and the full screen.
   js/muenba.js runs the round itself (notes, scoring, saving).

   The music is made in code and plays the way the Maze's and Karasuki's does: live
   everywhere, and as audio files in Safari on a Mac, where live sound can be silent.
   The notes a player taps ARE the tune. Each ghost has its own, played on its own
   instrument, with its own trouble in it:
     Tinkley  rings too soon        Fuzzle  a drum fill that stops short
     Glimmer  everything comes back as an echo
     Nibsy    little noises in the wrong places       Twiddle  goes round and turns back

   The round follows the sound, not the other way round: sync() moves the round's own
   startAt so that a note reaches its target when the beat is heard, however late the
   speaker is. learn() adds what no browser tells us, such as slow Bluetooth.

     MuenbaRhythm.song(kind, ghostId, tier)   -> { bpm, chart, lanes, ... }   kind: practice, normal, danger, super
     MuenbaRhythm.prepare(song, opening)      make its files early (Safari on a Mac only)
     MuenbaRhythm.start(round)                round: { song, startAt, travelMs, noteMs, countdownMs }
     MuenbaRhythm.sync(now)                   every frame
     MuenbaRhythm.hit(index, combo)  .learn(ms)  .muddle()  .delay()  .tapTime(event)
     MuenbaRhythm.stop(fadeMs)  .state() */
(function (root) {
  'use strict';

  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const LANES = ['don', 'kat', 'rim', 'bell'], SHAPES = { don: 'circle', kat: 'diamond', rim: 'triangle', bell: 'star' };

  /* ── The songs ────────────────────────────────────────────
     [beat, note, from which tier]. Four bars, over Am F Dm E. Off-beats (.5) are the point. */
  const TUNES = {
    tinklet: [[0, 81], [1.5, 76], [3, 72], [4, 81], [5.5, 77], [7, 72], [8, 74], [9.5, 77], [11, 81], [12, 80], [13.5, 76], [15, 71],
      [2.5, 76, 1], [6.5, 77, 1], [10.5, 77, 1], [14.5, 74, 1], [0.5, 81, 3], [8.5, 74, 3]],
    fuzzle: [[0, 69], [1, 69], [2, 72], [4, 69], [5, 69], [6, 77], [8, 74], [9, 74], [10, 77], [12, 71], [13.5, 74], [15, 76],
      [2.5, 76, 1], [6.5, 72, 1], [10.5, 81, 1], [14.5, 80, 1], [5.5, 72, 3], [13, 71, 3]],
    glimmer: [[0, 76], [1, 81], [2.5, 81], [4, 77], [5, 81], [6.5, 81], [8, 74], [9, 77], [10.5, 77], [12, 71], [13, 76], [14.5, 76],
      [3.5, 76, 1], [7.5, 77, 1], [11.5, 74, 1], [2, 72, 3], [10, 74, 3]],
    nibsy: [[0.5, 72], [2.5, 76], [4.5, 69], [6, 77], [7.5, 72], [8.5, 77], [10, 74], [11.5, 81], [13, 71], [14.5, 76],
      [1.5, 81, 1], [3.5, 72, 1], [9.5, 69, 1], [12, 80, 1], [5, 72, 3], [14, 74, 3]],
    twiddle: [[0, 72], [1, 74], [2, 76], [3.5, 74], [5, 72], [6, 74], [7, 77], [8, 77], [9, 76], [10, 74], [11.5, 76], [13, 71], [14, 74], [15, 76],
      [2.5, 77, 1], [6.5, 76, 1], [10.5, 72, 1], [14.5, 80, 1], [4, 69, 3], [12, 68, 3]],
  };
  const DANGER = [[0, 81], [1, 80], [2.5, 75], [4, 81], [5, 80], [6.5, 74], [8, 69], [9, 75], [10.5, 81], [12, 80], [13, 74], [14.5, 81], [16, 69]];
  const SUPER = [[0, 69], [1, 72], [2, 75], [3, 81], [4, 69], [5, 75], [6, 72], [7, 81], [8, 69], [9, 75], [10, 72], [11, 81]];
  const PRACTICE = [[0, 69], [1, 76], [2, 69], [3.5, 76], [5, 76], [6, 69], [8, 69]];
  const BPM = [96, 102, 108, 114], DANGER_BPM = [150, 156, 162, 168], LANE_COUNT = [2, 2, 3, 4];

  // Low notes on the left, high notes on the right.
  function lanes(notes, count) {
    const pitches = notes.map(n => n.m);
    return notes.map(n => {
      const below = pitches.filter(m => m < n.m).length, same = pitches.filter(m => m === n.m).length;
      return Object.assign(n, { lane: LANES[Math.min(count - 1, Math.floor((below + same / 2) / pitches.length * count))] });
    });
  }
  // A fake note stands on an empty half beat, and never in a neighbour's lane.
  function fakes(notes, wanted, count) {
    const end = notes[notes.length - 1].beat, made = [];
    wanted.forEach((near, i) => {
      let best = null;
      for (let beat = 2.5; beat < end - 1; beat += 0.5) {
        if (notes.concat(made).some(n => Math.abs(n.beat - beat) < 0.5)) continue;
        if (best === null || Math.abs(beat - near) < Math.abs(best - near)) best = beat;
      }
      if (best === null) return;
      const close = notes.filter(n => Math.abs(n.beat - best) <= 1).map(n => n.lane), lane = LANES.slice(0, count).reverse().find(l => !close.includes(l));
      if (lane) made.push({ beat: best, lane, decoy: true, shape: i % 2 ? 'spiral' : 'skull' });
    });
    return made;
  }

  function song(kind, ghostId, tier = 0) {
    tier = Math.max(0, Math.min(3, Math.floor(tier) || 0));
    const own = TUNES[ghostId] ? ghostId : 'tinklet';
    let notes, bpm, count = 2, chords = ['Am', 'F', 'Dm', 'E'], voice = own;
    const plain = list => list.map(([beat, m]) => ({ beat, m }));
    if (kind === 'practice') { notes = lanes(plain(PRACTICE), 2); bpm = 72; chords = ['Am', 'F']; voice = 'practice'; }
    else if (kind === 'danger') { notes = lanes(plain(DANGER.slice(0, 7 + tier * 2)), 2); bpm = DANGER_BPM[tier]; voice = 'danger'; }
    else if (kind === 'super') {
      count = 4; bpm = 180; voice = 'danger';
      notes = plain(SUPER).map((n, i) => Object.assign(n, { lane: 'don kat rim bell don rim kat bell don rim kat bell'.split(' ')[i] }));
      notes.push({ beat: 2.5, lane: 'bell', decoy: true, shape: 'spiral' }, { beat: 5.5, lane: 'kat', decoy: true, shape: 'skull' });
    } else {
      kind = 'normal'; bpm = BPM[tier]; count = LANE_COUNT[tier];
      const line = TUNES[own].filter(n => (n[2] || 0) <= tier).sort((a, b) => a[0] - b[0]);
      let end = 16;
      notes = plain(line);
      if (tier > 1) { notes.push(...plain(line.filter(n => n[0] < 8)).map(n => Object.assign(n, { beat: n.beat + 16 }))); chords = chords.concat('Am', 'F'); end = 24; }
      notes.push({ beat: end, m: 69 });                 // home at last
      lanes(notes, count);
      const both = [];
      (tier === 3 ? [0, 8, 16] : tier === 2 ? [8, 16] : []).forEach(beat => {      // two pads at once
        const n = notes.find(x => x.beat === beat);
        if (n) both.push({ beat, m: n.m - 12, lane: LANES[(LANES.indexOf(n.lane) + Math.ceil(count / 2)) % count] });
      });
      notes = notes.concat(fakes(notes, tier === 3 ? [5.5, 13.5, 19.5] : tier === 2 ? [7.5, 15.5] : [], count), both);
    }
    notes.sort((a, b) => a.beat - b.beat || LANES.indexOf(a.lane) - LANES.indexOf(b.lane));
    return { kind, tier, voice, bpm, chords, lanes: LANES.slice(0, count), end: notes[notes.length - 1].beat,
      chart: notes.map(n => Object.assign({ shape: SHAPES[n.lane], decoy: false }, n)) };
  }

  /* ── The music behind the notes ───────────────────────────
     k is Muenba's own kit (js/muenba-music.js). n counts half beats from the first note;
     below zero is the count-in. h is half a beat in seconds. */
  const CHORDS = { Am: [45, 57, 60, 64], F: [41, 57, 60, 65], Dm: [38, 57, 62, 65], E: [40, 56, 59, 64] };
  const dice = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };      // odd, but the same every time
  function backing(k, s, n, t, h) {
    const out = k.music, hard = s.kind === 'danger' || s.kind === 'super', on = n % 2 === 0, end = s.end * 2;
    if (n < 0) {                                        // the count-in: four bones
      if (on) { k.bones(out, t, n === -2 ? 0.3 : 0.2, 0); k.tone(out, t, 980, 0.05, 0.08, { type: 'triangle' }); }
      if (n === -2) k.noise(out, t, h * 2, 0.07, 500, { to: 4200, attack: h * 1.8 });
      return;
    }
    if (n > end) return;
    const bar = Math.floor(n / 8), i = n % 8, c = CHORDS[hard || n === end ? 'Am' : s.chords[bar % s.chords.length]];
    if (n === end) {
      k.drum(out, t, 48, 0.55, 0.9); k.noise(out, t, 1.4, 0.05, 4200, { type: 'highpass' });
      [0, 12].forEach(up => k.tone(out, t, hz(c[0] + up), 1.5, 0.12, { type: 'triangle', open: 900 }));
      return;
    }
    // The drum lands where the notes land.
    if (on) k.drum(out, t, 50, i === 0 ? 0.52 : i === 4 ? 0.44 : 0.3);
    if (s.kind !== 'practice' && (i === 2 || i === 6)) k.bones(out, t, 0.16, 0.2);
    if (!on) k.noise(out, t, 0.035, 0.05, 6200, { q: 2, pan: -0.35 });
    if (i === 0) {
      // A drone, and high tones a half step apart that rub against each other.
      const long = Math.min(8, end - n) * h;
      [-9, 9].forEach(d => k.tone(out, t, hz(c[0] + 12), long + 0.1, hard ? 0.05 : 0.034, { type: 'sawtooth', detune: hard ? d * 2.4 : d, open: hard ? 950 : 480, attack: 0.08, hold: 0.25, pan: d / 20 }));
      k.tone(out, t, hz(c[0]), long, 0.13, { type: 'triangle', open: 600, attack: 0.03, hold: 0.25 });
      if (s.kind !== 'practice') [24, 25, hard ? 30 : 31].forEach((up, x) => k.tone(out, t, hz(45 + up), long + 0.2, hard ? 0.014 : 0.011, { attack: 0.5, hold: 0.5, pan: x * 0.6 - 0.6 }));
    }
    if (!hard) {
      if (i === 3 || i === 6) k.tone(out, t, hz(c[0] + (i === 3 ? 12 : 7)), h * 1.7, 0.11, { type: 'triangle', open: 800, shut: 200 });      // the bass answers
      if (s.kind === 'normal' && !on) k.tone(out, t, hz(c[1 + (n >> 1) % 3] + 12), 0.16, 0.034, { type: 'triangle', open: 2400, shut: 500, pan: 0.4 });
      if (s.kind === 'normal' && i === 4 && bar % 2) k.tone(out, t, 330, h * 4, 0.03, { from: 220, slide: h * 4, attack: h * 3 });      // something rises
      return;
    }
    k.noise(out, t, 0.04, on ? 0.17 : 0.08, 2600, { type: 'highpass' });
    k.tone(out, t, hz(33 + (i === 5 ? 1 : i === 7 ? 3 : 0)), h * 0.85, 0.16, { type: 'sawtooth', open: 520, shut: 180 });
    if (!on) k.tone(out, t, hz([81, 82, 87, 84, 75, 78][Math.floor(dice(n) * 6)]), 0.13, 0.035, { type: 'square', open: 3200, pan: dice(n + 9) * 1.4 - 0.7 });      // a broken music box
    if (i === 0) k.tone(out, t, bar % 2 ? 1180 : 1760, h * 8, 0.013, { from: bar % 2 ? 1760 : 1180, slide: h * 7.6, attack: 0.2, hold: 0.2 });      // the whine
    if (s.kind === 'super') {
      if (on) k.drum(out, t + h * 0.45, 46, 0.26, 0.2);
      if (!on && dice(n + 3) < 0.4) k.noise(out, t, 0.07, 0.1, 1800 + dice(n) * 2400, { q: 2.5, pan: dice(n + 5) * 1.6 - 0.8 });
    }
  }
  function write(k, s, n, t, h) {
    backing(k, s, n, t, h);
    // A whisper of the tune, so it can be learned; the player makes it loud.
    s.chart.forEach(note => { if (!note.decoy && note.beat * 2 === n) k.box(k.music, t, note.m, 0.035, 0); });
  }

  /* ── A note, when it is hit ───────────────────────────────── */
  const VOICES = {
    tinklet: (k, o, t, m) => { k.bell(o, t, m, 0.25, 0); k.noise(o, t, 0.02, 0.1, 5200); },
    fuzzle: (k, o, t, m) => { k.drum(o, t, hz(m - 31), 0.4, 0.3); k.box(o, t, m, 0.17, 0); k.noise(o, t, 0.08, 0.16, 1100); },
    glimmer: (k, o, t, m) => [0, 1, 2].forEach(n => k.tone(o, t + n * 0.16, hz(m + 12), 0.6, 0.24 * Math.pow(0.45, n), { type: 'triangle', open: 5600, pan: n ? (n % 2 ? 0.7 : -0.7) : 0 })),
    nibsy: (k, o, t, m) => { k.tone(o, t, hz(m + 12), 0.24, 0.3, { from: hz(m), slide: 0.05 }); k.box(o, t + 0.01, m, 0.14, 0); k.noise(o, t, 0.04, 0.2, 3600, { q: 4 }); },
    twiddle: (k, o, t, m) => { k.tone(o, t, hz(m), 0.5, 0.26, { type: 'triangle', open: 4200, shut: 900, from: hz(m + 2), slide: 0.07 }); k.tone(o, t, hz(m + 12), 0.3, 0.08, { type: 'triangle' }); },
    danger: (k, o, t, m) => { k.tone(o, t, hz(m), 0.26, 0.2, { type: 'square', open: 3600, shut: 600 }); k.tone(o, t, hz(m - 12), 0.3, 0.24, { type: 'sawtooth', open: 1800, shut: 300 }); k.noise(o, t, 0.05, 0.24, 1700); },
    practice: (k, o, t, m) => k.box(o, t, m, 0.3, 0),
  };
  function ring(k, s, m, hot, t) {
    VOICES[s.voice](k, k.effects, t, m);
    if (hot) { k.bell(k.effects, t, m + 12, 0.07, 0.35); k.box(k.effects, t + 0.03, m + 19, 0.06, -0.35); }      // a long run sparkles
  }

  /* ── Playing ──────────────────────────────────────────────── */
  const RATE = 24000, TAIL = 1.6, NOTE_S = 0.75, LEAD = 8, AHEAD = 0.25, LOUD = 0.82, START_MS = 2500, MAKE_MS = 20000, REWIND_MS = 900;
  const SFX = () => root.BoohaSFX;
  const FILES = !!(SFX() && SFX().filesOnly && SFX().filesOnly());
  const build = () => root.MuenbaMusic && root.MuenbaMusic.tune && root.MuenbaMusic.tune.build;
  const clockNow = () => root.performance.now();
  let kit = null, cur = null;

  function wake() {
    const ac = SFX() && SFX().context();
    if (!ac || !build()) return null;
    if (!kit || kit.ac !== ac) { try { kit = build()(ac, ac.destination); } catch (_) { return null; } }
    return ac;
  }
  // From the beginning of the round to its first note, in seconds.
  const opening = r => (r.countdownMs + r.travelMs) / 1000;
  const latency = ac => Math.max(0, Math.min(0.4, Number(ac.outputLatency) || Number(ac.baseLatency) || 0));

  /* Live: half beats booked a little ahead on the audio clock. */
  function pump() {
    if (!cur || cur.how !== 'live') return;
    const r = cur.r, ac = wake();
    if (!ac || ac.state !== 'running') { cur.zero = null; return; }
    if (cur.kit !== kit) { cur.kit = kit; cur.out = null; cur.zero = null; }
    if (!cur.out) { cur.out = ac.createGain(); cur.out.connect(kit.music); }
    const h = r.noteMs / 2000;
    if (cur.zero === null) {
      cur.zero = ac.currentTime + (r.startAt + r.travelMs - clockNow()) / 1000 - latency(ac);
      cur.n = Math.max(-LEAD, Math.ceil((ac.currentTime + 0.01 - cur.zero) / h));
    }
    const k = Object.assign({}, kit, { music: cur.out });
    while (cur.n <= r.song.end * 2 && cur.zero + cur.n * h < ac.currentTime + AHEAD) {
      const t = cur.zero + cur.n * h;
      if (t >= ac.currentTime - 0.02) write(k, r.song, cur.n, Math.max(t, ac.currentTime), h);
      cur.n += 1;
    }
  }

  /* As files: the whole round, and each of its notes, made ahead. */
  const made = new Map();
  let lastMade = 0;
  function render(seconds, fill, dry) {
    const Offline = root.OfflineAudioContext || root.webkitOfflineAudioContext, ac = new Offline(2, Math.ceil(seconds * RATE), RATE);
    if (dry) ac.createConvolver = () => { const none = ac.createGain(); none.gain.value = 0; return none; };      // the echo is half the work
    fill(build()(ac, ac.destination));
    const job = ac.startRendering();
    return job && job.then ? job : new Promise(resolve => { ac.oncomplete = e => resolve(e.renderedBuffer); });
  }
  function forget() {                                   // the last three rounds are enough
    [...made.keys()].slice(0, -3).forEach(name => {
      const old = made.get(name);
      if (cur && cur.set === old) return;
      made.delete(name); old.gone = true;
      [old.url, ...Object.values(old.hits)].forEach(url => { if (url) root.URL.revokeObjectURL(url); });
    });
  }
  function prepare(s, r) {
    if (!FILES || !build()) return null;
    const name = [s.kind, s.voice, s.tier].join(' ');
    if (made.has(name)) return made.get(name);
    const h = 30 / s.bpm, pre = opening(r), from = clockNow(), set = { url: '', hits: {}, gone: false };
    const file = buffer => { const url = SFX().toFile(buffer); if (set.gone) root.URL.revokeObjectURL(url); return url; };
    set.ready = render(pre + s.end * h * 2 + TAIL, k => {
      for (let n = -LEAD; n <= s.end * 2; n++) if (pre + n * h >= 0) write(k, s, n, pre + n * h, h);
    }).then(buffer => { set.url = file(buffer); lastMade = Math.round(clockNow() - from); return set; });
    // All its notes in one go, then cut apart: one at a time kept the page busy for the whole round.
    const pitches = [...new Set(s.chart.filter(n => !n.decoy).map(n => n.m))];
    set.rest = set.ready.then(() => render(pitches.length * NOTE_S, k => pitches.forEach((m, i) => ring(k, s, m, false, i * NOTE_S + 0.005)), true)).then(all => {
      const n = Math.floor(NOTE_S * RATE), fade = Math.floor(0.05 * RATE);
      pitches.forEach((m, i) => {
        const sides = [0, 1].map(c => { const side = all.getChannelData(c).slice(i * n, (i + 1) * n); for (let x = 0; x < fade; x++) side[side.length - 1 - x] *= x / fade; return side; });
        set.hits[m] = file({ numberOfChannels: 2, length: sides[0].length, sampleRate: RATE, getChannelData: c => sides[c] });
      });
    }).catch(() => {});
    set.ready.catch(e => { made.delete(name); console.warn('[muenba-rhythm] Could not make the music:', e && e.message); });
    made.set(name, set);
    forget();
    return set;
  }
  function startFile() {
    const me = cur, r = me.r;
    me.set = prepare(r.song, r);
    if (!me.set) { me.hold = null; return; }
    me.set.ready.then(set => {
      if (cur !== me) return;
      if (me.hold) me.hold.until = clockNow() + START_MS;      // made: now it only has to start
      // Still waiting: from where the round waits. Tired of waiting: join it where it is.
      const at = r.countdownMs + (me.hold ? me.hold.pos : clockNow() - r.startAt);
      me.sound = SFX().playFile(set.url, { volume: LOUD, at: Math.max(0, at / 1000),
        onStart() { if (cur !== me) me.sound.stop(); else me.playing = true; },
        onEnd() { me.playing = false; }, onFail() { me.playing = false; me.hold = null; } });
    }, () => { if (cur === me) me.hold = null; });
  }

  function start(r) {
    stop(60);
    if (!r || !r.song || !(r.noteMs > 0)) return false;
    const now = clockNow();
    cur = { r, how: FILES ? 'files' : 'live', zero: null, n: 0, out: null, kit: null, set: null, sound: null, playing: false, hold: null, seen: -1, timer: 0 };
    if (now - r.startAt > -200) r.startAt += REWIND_MS;      // back in the middle: run up to it again
    if (FILES) { cur.hold = { pos: now - r.startAt, until: now + MAKE_MS }; startFile(); }
    else { pump(); cur.timer = root.setInterval(pump, 25); }
    return true;
  }

  // For teachers in DEV mode: how the sound is made and how fast the screen is drawn.
  let gaugeEl = null, frames = 0, since = 0;
  function gauge(now) {
    frames += 1;
    if (now - since < 1000) return;
    if (!gaugeEl) { gaugeEl = root.document.createElement('div'); gaugeEl.style.cssText = 'position:fixed;right:8px;top:8px;z-index:9999;padding:2px 8px;background:#000;color:#9f9;font:12px monospace;pointer-events:none'; }
    if (!gaugeEl.isConnected) root.document.body.appendChild(gaugeEl);
    gaugeEl.textContent = `${Math.round(frames * 1000 / (now - since))} fps, sound ${cur.how}${cur.how === 'files' ? `, made in ${lastMade} ms, ${cur.playing ? 'playing' : 'not playing'}` : `, ${cur.zero === null ? 'asleep' : 'playing'}`}`;
    frames = 0; since = now;
  }

  /* Every frame. Gently, so the notes never jump. */
  function sync(now) {
    if (!cur) return;
    if (root.__devMuenba) gauge(now);
    const r = cur.r;
    if (cur.how === 'files') {
      const at = cur.sound && cur.playing ? cur.sound.el.currentTime : 0;
      if (at > 0 && at !== cur.seen) {
        cur.seen = at;
        const heard = now - at * 1000 + r.countdownMs, off = heard - r.startAt;
        if (cur.hold || Math.abs(off) > 200) r.startAt = heard; else r.startAt += off * 0.1;
        cur.hold = null;
      } else if (cur.hold) {
        if (now > cur.hold.until) cur.hold = null;      // never wait for ever
        else r.startAt = now - cur.hold.pos;
      }
      return;
    }
    const ac = cur.kit && cur.kit.ac;
    if (cur.zero === null || !ac || ac.state !== 'running' || ac.currentTime === cur.seen) return;
    cur.seen = ac.currentTime;
    const heard = now + (cur.zero + latency(ac) - ac.currentTime) * 1000 - r.travelMs, off = heard - r.startAt;
    if (Math.abs(off) > 450) cur.zero = null;            // the sound stood still: it rejoins the round
    else r.startAt += off * 0.1;
  }

  function hit(index, combo) {
    if (!cur) return false;
    const s = cur.r.song, note = s.chart[index], hot = combo >= 6;
    if (!note || note.decoy) return false;
    if (FILES) {
      const url = cur.set && cur.set.hits[note.m];
      if (url) SFX().playFile(url, { volume: LOUD });
      return !!url;
    }
    const ac = wake();
    if (!ac || ac.state !== 'running') return false;
    ring(kit, s, note.m, hot, ac.currentTime + 0.002);
    return true;
  }

  function stop(fadeMs) {
    const old = cur;
    if (!old) return;
    cur = null; since = 0; if (gaugeEl) gaugeEl.remove();
    root.clearInterval(old.timer);
    const fade = fadeMs || 80;
    if (old.sound) {
      const el = old.sound.el, from = el.volume, steps = Math.max(1, Math.round(fade / 40));
      let n = 0;
      const down = () => { n += 1; if (n >= steps) old.sound.stop(); else { el.volume = from * (1 - n / steps); root.setTimeout(down, 40); } };
      down();
    }
    if (old.out) {
      old.out.gain.setTargetAtTime(0.0001, old.kit.ac.currentTime, fade / 3000);
      root.setTimeout(() => { try { old.out.disconnect(); } catch (_) {} }, fade * 1.5 + 100);
    }
  }

  /* ── The player's own delay ───────────────────────────────
     Someone who is late by the same amount every time is hearing it late. Only steady,
     clean taps count, and never more than 0.15 s. */
  let delay = 0, taps = [];
  function learn(ms) {
    taps.push(ms);
    if (taps.length < 5) return;
    const sorted = taps.sort((a, b) => a - b);
    taps = [];
    if (sorted[3] - sorted[1] > 60) return;
    if (Math.abs(sorted[2] - delay) > 25) delay = Math.max(0, Math.min(150, delay + (sorted[2] - delay) * 0.6));
  }
  // When the finger came down, even if the page was busy just then.
  function tapTime(event) {
    const now = clockNow(), at = event && Number(event.timeStamp);
    return at > 0 && now - at >= 0 && now - at < 250 ? at : now;
  }

  /* ── Full screen: the ghost on one side, the notes on the other ── */
  if (root.document && root.document.head) {
    const O = 'html body #muenba-capture-overlay.muenba-rhythm-mode', P = `${O} .muenba-rhythm-play`, style = root.document.createElement('style');
    style.id = 'muenba-rhythm-screen';
    style.textContent = `
      ${O} .muenba-lobby-box.muenba-rhythm-play { --note:64px; --floor:96px; position:fixed; top:0; right:0; bottom:0; left:0; display:grid; grid-template-columns:minmax(220px,34%) 1fr; gap:14px; width:auto; max-width:none; height:auto; max-height:none; margin:0; overflow:hidden; border:0; border-radius:0; padding:max(12px,env(safe-area-inset-top,0px)) max(14px,env(safe-area-inset-right,0px)) max(12px,env(safe-area-inset-bottom,0px)) max(14px,env(safe-area-inset-left,0px)); }
      ${P}::before, ${P}::after { display:none; }
      ${P} .muenba-rhythm-side { display:flex; flex-direction:column; align-items:center; min-width:0; min-height:0; overflow-x:hidden; overflow-y:auto; }
      ${P} .muenba-rhythm-side::before, ${P} .muenba-rhythm-side::after { content:''; flex:1 1 0; }
      ${P} .muenba-rhythm-side > * { flex:0 0 auto; max-width:100%; }
      ${P} .muenba-rhythm-side > .muenba-rhythm-help-button { position:absolute; top:max(12px,env(safe-area-inset-top,0px)); left:max(14px,env(safe-area-inset-left,0px)); }
      ${P} .muenba-lobby-portrait { width:auto; max-width:none; height:min(54vh,460px); margin:-10vh 0 -9vh; pointer-events:none; object-fit:contain; border:0; border-radius:0; background:radial-gradient(circle,rgba(170,214,255,.3),transparent 58%); box-shadow:none; filter:none; animation:none; will-change:transform; }
      ${P}.muenba-danger-box .muenba-lobby-portrait { background:radial-gradient(circle,rgba(255,60,80,.45),transparent 58%); }
      /* A big desktop screen is ten times a phone: nothing that repaints it while notes fall. Only movement and fading. */
      ${O}.open, ${P} .muenba-rhythm-board { animation:none !important; }
      ${P} .muenba-rhythm-lane, ${P} .muenba-rhythm-lane:hover, ${P} .muenba-rhythm-lane:active, ${P} .muenba-rhythm-lane:focus-visible { filter:none; box-shadow:none; }
      ${P} .muenba-rhythm-receptor.is-pulsing { animation-name:muenbaRhythmBeat; }
      ${P} .muenba-rhythm-receptor { will-change:transform; }
      @keyframes muenbaRhythmBeat { 0%,100% { transform:translate(-50%,50%) scale(1); } 45% { transform:translate(-50%,50%) scale(1.18); } }
      ${P} .muenba-lobby-portrait.is-dancing { animation:muenbaRhythmGhost .36s ease-out; }
      @keyframes muenbaRhythmGhost { 0% { transform:scale(1.07,.93) translateY(3%); } 55% { transform:scale(.97,1.04) translateY(-3%); } 100% { transform:none; } }
      ${P} .muenba-rhythm-status { min-height:3.1em; }
      ${P} .muenba-rhythm-status .muenba-case-direction-en { font-size:clamp(1rem,2.2vw,1.5rem) !important; }
      ${P} .muenba-rhythm-board { height:auto; min-height:0; margin:0; gap:10px; padding:8px; }
      ${P} .muenba-rhythm-lane { height:auto; }
      ${P} .muenba-rhythm-note, ${P} .muenba-rhythm-receptor { width:var(--note); height:var(--note); min-width:0; min-height:0; font-size:calc(var(--note) * .46); }
      ${P} .muenba-rhythm-receptor { bottom:calc(var(--floor) + var(--note) / 2); }
      ${P} .muenba-rhythm-hit-line { top:calc(100% - var(--floor) - var(--note) / 2 - 9px); }
      ${P} .muenba-rhythm-feedback { top:26%; font-size:1.05rem; }
      ${P} .muenba-rhythm-touch-pad { bottom:8px; left:8px; right:8px; height:calc(var(--floor) - 22px); box-sizing:border-box; }
      ${P} .muenba-rhythm-touch-pad strong { font-size:1.35rem; }
      ${P} .muenba-rhythm-touch-pad small { font-size:.86rem; }
      ${P} .muenba-rhythm-lane-label, ${P} .muenba-rhythm-accuracy, ${P} .muenba-rhythm-combo, ${P} .has-fakes > .muenba-rhythm-how:not(.muenba-rhythm-decoy-direction) { display:none; }
      ${P} .muenba-rhythm-note.is-resolved { opacity:0; transition:opacity .2s; }
      ${P} .muenba-dev-capture-tools { position:absolute; top:4px; left:70px; margin:0; }
      ${P} .muenba-lobby-actions { width:100%; margin-top:6px; }
      @media (max-height:560px) {
        ${O} .muenba-lobby-box.muenba-rhythm-play { --note:40px; --floor:62px; }
        ${P} .muenba-lobby-portrait { height:58vh; margin:-13vh 0 -11vh; }
        ${P} .muenba-rhythm-tier, ${P} .muenba-rhythm-how, ${P} h2 + .jp { display:none; }
        ${P} h2 { font-size:.95rem; }
        ${P} .muenba-rhythm-status { min-height:2.4em; }
        ${P} .muenba-lobby-actions button { min-height:44px; padding-top:5px; padding-bottom:5px; }
      }
      @media (orientation:portrait) {
        ${O} .muenba-lobby-box.muenba-rhythm-play { grid-template-columns:1fr; grid-template-rows:auto minmax(0,1fr); gap:8px; }
        ${P} .muenba-lobby-portrait { height:min(34vh,380px); margin:-8vh 0 -7vh; }
        ${P} .muenba-rhythm-tier, ${P} .muenba-rhythm-how { display:none; }
        ${P} .muenba-rhythm-side { overflow:hidden; }
      }
      @media (orientation:portrait) and (max-width:500px) {
        ${O} .muenba-lobby-box.muenba-rhythm-play { --note:54px; --floor:86px; }
        ${P} .muenba-rhythm-board { gap:6px; padding:5px; }
        ${P} h2 + .jp { display:none; }
      }
      @media (prefers-reduced-motion:reduce) { ${P} .muenba-lobby-portrait.is-dancing { animation:none; } }`;
    root.document.head.appendChild(style);
  }

  root.MuenbaRhythm = Object.freeze({
    song, prepare, start, sync, stop, hit, learn, tapTime,
    muddle() { taps = []; }, delay: () => delay,
    state: () => ({ how: FILES ? 'files' : 'live', playing: !!cur && (cur.how === 'files' ? cur.playing : cur.zero !== null), held: !!(cur && cur.hold), making: !!(cur && cur.hold && cur.set && !cur.set.url), madeIn: lastMade, delay }),
    TUNES, write, ring,
  });
})(typeof window !== 'undefined' ? window : globalThis);
