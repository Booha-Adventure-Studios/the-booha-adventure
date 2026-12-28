#!/usr/bin/env node
'use strict';

// Muenba's rhythm rounds: the songs, their music and their clock (js/muenba-rhythm.js),
// and which note a tap is for (js/muenba.js).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const flush = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve)); };

function page({ files = false, latency = 0, slow = false } = {}) {
  const booked = [], timers = [], players = [], made = [];
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
  const node = () => ({ gain: param(), frequency: param(), detune: param(), Q: param(), pan: param(), threshold: param(), ratio: param(), knee: param(), attack: param(), release: param(),
    connect() {}, disconnect() {}, start(t) { booked.push(t); }, stop() {} });
  const buffer = n => ({ length: n, numberOfChannels: 2, sampleRate: 100, getChannelData: () => new Float32Array(n) });
  const context = () => {
    const c = { state: 'running', currentTime: 5, outputLatency: latency, sampleRate: 100, destination: node(), createBuffer: (_, n) => buffer(n), createAnalyser: node,
      startRendering: () => (slow ? new Promise(() => {}) : Promise.resolve(buffer(1))) };
    ['Gain', 'DynamicsCompressor', 'Convolver', 'Oscillator', 'BiquadFilter', 'BufferSource', 'StereoPanner'].forEach(k => { c[`create${k}`] = node; });
    return c;
  };
  const ac = context(), clock = { now: 1000 };
  const w = {
    console: { warn() {} }, performance: { now: () => clock.now }, OfflineAudioContext: function () { return context(); }, URL: { revokeObjectURL() {} },
    setInterval: f => timers.push(f), clearInterval: id => { if (id) timers[id - 1] = () => {}; }, setTimeout() {}, clearTimeout() {},
    BoohaSFX: { context: () => ac, filesOnly: () => files, toFile: () => { made.push(1); return `blob:${made.length}`; },
      playFile(url, o) { const h = { url, o, el: { currentTime: o.at || 0, volume: o.volume }, stop() { h.stopped = true; } }; players.push(h); return h; } },
  };
  w.window = w; vm.createContext(w);
  ['js/muenba-music.js', 'js/muenba-rhythm.js'].forEach(f => vm.runInContext(read(f), w));
  // Time passes on both clocks, unless one is told to stand still.
  const wait = (ms, { sound = true } = {}) => { for (let i = 0; i < ms; i += 20) { clock.now += 20; if (sound) { ac.currentTime += 0.02; players.forEach(h => { if (h.going && !h.stopped) h.el.currentTime += 0.02; }); } timers.forEach(f => f()); w.MuenbaRhythm.sync(clock.now); } };
  const round = song => ({ song, startAt: clock.now + 1800, countdownMs: 1800, travelMs: 1400, noteMs: 60000 / song.bpm });
  return { w, R: w.MuenbaRhythm, ac, clock, booked, players, made, wait, round };
}

(async () => {
  // ── The songs ──────────────────────────────────────────────────────────
  {
    const { R, w } = page(), data = {}; data.window = data; vm.runInNewContext(read('js/muenba-data.js'), data);
    const ghosts = Array.from(data.MUENBA_DATA.ghosts, g => g.id);
    assert.deepStrictEqual(Object.keys(R.TUNES).sort(), ghosts.slice().sort(), 'a song for every ghost');
    const shapes = new Set();
    const good = [220, 205, 190, 178];
    const check = (s, name) => {
      const real = s.chart.filter(n => !n.decoy);
      assert.ok(real.length >= 6, `${name}: long enough`);
      s.lanes.forEach(l => assert.ok(real.some(n => n.lane === l), `${name}: every pad is used`));
      s.chart.forEach((n, i) => {
        assert.ok(Number.isInteger(n.beat * 2) && n.beat >= 0 && s.lanes.includes(n.lane) && (n.decoy || n.m > 40), `${name}: note ${i}`);
        assert.ok(!i || n.beat >= s.chart[i - 1].beat, `${name}: in order`);
        s.chart.slice(i + 1).forEach(o => assert.ok(o.beat !== n.beat || o.lane !== n.lane, `${name}: two notes on one spot`));
        if (n.decoy) assert.ok(!s.chart.some(o => o !== n && Math.abs(o.beat - n.beat) < 0.5), `${name}: a fake stands alone`);
      });
      assert.strictEqual(s.end, real[real.length - 1].beat);
    };
    for (const id of ghosts) for (let tier = 0; tier < 4; tier++) {
      const s = R.song('normal', id, tier), again = R.song('normal', id, tier);
      check(s, `${id} ${tier}`);
      assert.deepStrictEqual(s, again, 'the same every time, so it can be learned');
      assert.ok(s.chart.some(n => n.beat % 1), `${id}: off-beats`);
      if (tier === 0) {
        shapes.add(s.chart.map(n => n.beat).join());
        s.chart.forEach((n, i) => assert.ok(!i || (n.beat - s.chart[i - 1].beat) * 60000 / s.bpm > 600 - 1, `${id}: beginners get time between notes`));
      } else assert.ok(s.chart.length > R.song('normal', id, tier - 1).chart.length, `${id}: more to play at level ${tier + 1}`);
      assert.ok(good[tier] > 0);
    }
    assert.strictEqual(shapes.size, 5, 'no two ghosts share a rhythm');
    for (let tier = 0; tier < 4; tier++) check(R.song('danger', 'jerk', tier), `danger ${tier}`);
    check(R.song('super', 'jerk'), 'super'); check(R.song('practice'), 'practice');
    assert.strictEqual(R.song('super').chart.filter(n => n.decoy).length, 2);
    const kit = w.MuenbaMusic.tune.build(page().ac, {});
    for (const kind of ['normal', 'danger', 'super', 'practice']) { const s = R.song(kind, 'nibsy', 3); for (let n = -8; n <= s.end * 2; n++) R.write(kit, s, n, n + 10, 0.3); s.chart.forEach(n => { if (!n.decoy) R.ring(kit, s, n.m, true, 1); }); }
  }

  // ── Live: the notes land when the beat is heard ────────────────────────
  for (const latency of [0, 0.18]) {
    const p = page({ latency }), r = p.round(p.R.song('normal', 'fuzzle', 0)), first = r.startAt + r.travelMs;
    p.R.start(r); p.booked.length = 0; p.wait(3400);
    // Fuzzle's first drum: booked on the audio clock, heard `latency` later.
    const wanted = 5 + (first - 1000) / 1000 - latency;
    assert.ok(p.booked.some(t => Math.abs(t - wanted) < 0.003), 'the drum is booked early enough to be heard on the note');
    assert.ok(Math.abs(r.startAt + r.travelMs - first) < 2, 'and the round stays where it was');
    // A speaker that turns out later than it said: the round follows, gently.
    p.ac.outputLatency = latency + 0.12;
    const before = r.startAt; p.wait(20); assert.ok(r.startAt - before < 30, 'no jump'); p.wait(2000); assert.ok(Math.abs(r.startAt - before - 120) < 5);
    // The sound stands still: the round goes on, and the music joins it again.
    const steady = r.startAt; p.wait(700, { sound: false }); p.booked.length = 0; p.wait(400);
    assert.ok(Math.abs(r.startAt - steady) < 80, `the round did not wait (${r.startAt - steady})`); assert.ok(p.booked.length > 0, 'the music is back');
    p.booked.length = 0; assert.strictEqual(p.R.hit(0, 1), true); assert.ok(p.booked.length > 0);
    p.R.stop(80); p.booked.length = 0; p.wait(1000); assert.strictEqual(p.booked.length, 0, 'stopped is stopped');
    // Back from help in the middle: a little run-up.
    const middle = p.clock.now - 3000; r.startAt = middle; p.R.start(r); assert.strictEqual(r.startAt, middle + 900);
  }
  {
    const p = page(), r = p.round(p.R.song('danger', 'x', 0)); p.ac.state = 'suspended';
    const start = r.startAt; p.R.start(r); p.wait(2000); assert.strictEqual(r.startAt, start, 'no sound: the round plays on time, in silence'); assert.strictEqual(p.R.hit(0, 1), false);
  }

  // ── Safari on a Mac: the same round as a file ──────────────────────────
  {
    const p = page({ files: true }), r = p.round(p.R.song('normal', 'glimmer', 0));
    p.R.prepare(r.song, r); await flush(); await flush(); const files = p.made.length; assert.ok(files > 1, 'made while the player reads');
    p.R.start(r); await flush(); assert.strictEqual(p.players.length, 1);
    assert.strictEqual(p.made.length, files, 'nothing more to make while it is played');
    p.wait(400); assert.ok(Math.abs(r.startAt - p.clock.now - 1800) < 25, 'the count waits until the file is really heard');
    p.players[0].going = true; p.players[0].o.onStart(); p.wait(1000);
    const heard = p.clock.now - p.players[0].el.currentTime * 1000 + 1800; assert.ok(Math.abs(r.startAt - heard) < 5, 'then the notes follow the file');
    await flush(); const n = p.players.length; assert.strictEqual(p.R.hit(0, 1), true); assert.strictEqual(p.players.length, n + 1, 'a hit is a file too');
    p.booked.length = 0; p.wait(200); assert.strictEqual(p.booked.length, 0, 'nothing live');
    p.R.stop(40); assert.strictEqual(p.players[0].stopped, true);
  }
  {
    const p = page({ files: true, slow: true }), r = p.round(p.R.song('normal', 'nibsy', 0));
    p.R.start(r); p.wait(15000); assert.strictEqual(p.R.state().making, true, 'a slow computer: the round waits for its music'); assert.ok(Math.abs(r.startAt - p.clock.now - 1800) < 25);
    p.wait(5300); assert.strictEqual(p.R.state().held, false, 'a file that never comes does not stop the game');
    const at = r.startAt; p.wait(1000); assert.strictEqual(r.startAt, at);
  }

  // ── Always late by the same amount: the sound is late, not the player ──
  {
    const { R } = page(); const late = ms => { for (let i = 0; i < 5; i++) R.learn(ms + i * 4 - 8); };
    late(20); assert.strictEqual(R.delay(), 0); for (let i = 0; i < 6; i++) late(120); assert.ok(R.delay() > 90 && R.delay() <= 125, String(R.delay()));
    for (let i = 0; i < 9; i++) late(400); assert.ok(R.delay() <= 150, 'never more than that');
    const was = R.delay(); [0, 200, 40, -90, 150].forEach(ms => R.learn(ms)); assert.strictEqual(R.delay(), was, 'untidy taps teach nothing');
  }

  // ── Which note a tap is for ────────────────────────────────────────────
  {
    const src = read('js/muenba.js'), from = src.indexOf('  function handleRhythmInput(lane, event) {'), code = src.slice(from, src.indexOf('  function recordRhythmResult', from));
    const advance = src.slice(src.indexOf('  function advanceMissedRhythmNotes(now) {'), src.indexOf('  function updateRhythmNotes(now) {'));
    const { R } = page();
    const play = (song, goodMs, taps) => {
      const w = { now: 0, said: [], ROUND: { tapTime: () => w.now, delay: () => 0, learn() {}, muddle() {} } };
      w.captureSession = { phase: 'playing', rhythm: { chart: song.chart, noteMs: 60000 / song.bpm, goodMs, perfectMs: goodMs / 2, nextIndex: 0, strays: 0, resolvedIndices: new Set(), hits: 0, miss: 0 } };
      w.rhythmExpectedAt = (r, i) => 1000 + r.chart[i].beat * r.noteMs;
      w.showRhythmFeedback = text => w.said.push(text);
      w.markRhythmNote = (result, i) => { const r = w.captureSession.rhythm; if (r.resolvedIndices.has(i)) return; r.resolvedIndices.add(i); if (result === 'miss') r.miss += 1; else if (result !== 'avoid') r.hits += 1; while (r.resolvedIndices.has(r.nextIndex)) r.nextIndex += 1; };
      vm.createContext(w); vm.runInContext(`${advance}\n${code}`, w);
      const list = taps(w.captureSession.rhythm, w.rhythmExpectedAt).sort((a, b) => a[0] - b[0]);
      list.forEach(([t, lane]) => { w.now = t; w.handleRhythmInput(lane); });
      w.advanceMissedRhythmNotes(1e9);
      const r = w.captureSession.rhythm, real = song.chart.filter(n => !n.decoy).length;
      return { acc: Math.round(r.hits / real * 100), said: w.said };
    };
    const good = [220, 205, 190, 178];
    for (const id of Object.keys(R.TUNES)) for (let tier = 0; tier < 4; tier++) {
      const s = R.song('normal', id, tier), all = off => (r, at) => s.chart.map((n, i) => [at(r, i) + off(i), n.lane, n.decoy]).filter(t => !t[2]);
      assert.strictEqual(play(s, good[tier], all(() => 0)).acc, 100);
      for (const off of [-70, 70]) assert.strictEqual(play(s, good[tier], all(() => off)).acc, 100, `${id} ${tier}: a little ${off < 0 ? 'early' : 'late'} is fine, fakes or not`);
      const end = 1000 + s.end * 60000 / s.bpm + 300;
      for (const every of [60, 110, 200]) {
        const mash = lanes => () => { const t = []; for (let at = 0; at < end; at += every) lanes.forEach(l => t.push([at, l])); return t; };
        assert.ok(play(s, good[tier], mash(s.lanes)).acc < 60, `${id} ${tier}: tapping everything never wins`);
        s.lanes.forEach(l => assert.ok(play(s, good[tier], mash([l])).acc < 60, `${id} ${tier}: nor does one pad`));
      }
    }
    const s = R.song('normal', 'fuzzle', 0);
    assert.deepStrictEqual(play(s, 220, (r, at) => [[at(r, 0) + 300, s.chart[0].lane]]).said, ['LATE · TAP SOONER'], 'late is late once, and costs no second note');
  }

  // ── Nothing in Muenba without furigana ─────────────────────────────────
  {
    const kanji = /[\u4e00-\u9fff々]/;
    for (const file of ['js/muenba.js', 'js/muenba-data.js']) read(file).split('\n').forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
      const left = line.replace(/<ruby>.*?<\/ruby>/g, '').replace(/\/\/.*$/, '');
      assert.ok(!kanji.test(left), `${file}:${i + 1} has kanji without furigana: ${left.trim().slice(0, 80)}`);
      assert.ok(!/textContent = .*<ruby>/.test(line), `${file}:${i + 1} would show the <ruby> code itself`);
    });
  }
  console.log('muenba-rhythm: ok');
})().catch(error => { console.error(error); process.exitCode = 1; });
