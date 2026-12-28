#!/usr/bin/env node
'use strict';

// Muenba's band and rhythm sounds (js/muenba-music.js), its place in the world
// (js/muenba.js), and the screams in Safari on a Mac (js/utsu-sfx.js). The player
// they share, js/booha-band.js, is tested in karasuki-music.test.cjs.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));

function page(files = false) {
  const booked = [], timers = [], later = [], players = [], decoded = [];
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
  const node = () => ({ gain: param(), frequency: param(), detune: param(), Q: param(), pan: param(), threshold: param(), ratio: param(), knee: param(), attack: param(), release: param(), playbackRate: param(),
    connect() {}, disconnect() {}, start(t) { booked.push(t); }, stop() {} });
  const buffer = n => { const d = new Float32Array(n).fill(0.5); return { length: n, duration: 2, sampleRate: 100, numberOfChannels: 1, getChannelData: () => d }; };
  const context = () => {
    const c = { state: 'running', currentTime: 0, sampleRate: 100, destination: node(), resume: () => Promise.resolve(), suspend: () => Promise.resolve(),
      createBuffer: (_, n) => buffer(n), createAnalyser: () => Object.assign(node(), { getFloatTimeDomainData: wave => wave.fill(0.5) }),
      startRendering: async () => buffer(1), decodeAudioData: (_, ok) => { decoded.push(1); ok(buffer(200)); } };
    ['Gain', 'DynamicsCompressor', 'Convolver', 'Oscillator', 'BiquadFilter', 'BufferSource', 'StereoPanner'].forEach(k => { c[`create${k}`] = node; });
    return c;
  };
  let ac = context(); const clock = { now: 1e6 }, made = [];
  const w = {
    console: { warn() {} }, Date: { now: () => clock.now }, performance: { now: () => clock.now }, OfflineAudioContext: function () { return context(); }, AudioContext: function () { return ac; },
    URL: { revokeObjectURL() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, fetch: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }),
    setInterval: f => timers.push(f), setTimeout: (f, ms) => later.push({ f, at: clock.now + ms }), clearTimeout: id => { if (id) later[id - 1].f = null; }, addEventListener() {},
    document: { hidden: false, addEventListener() {}, body: { appendChild() {} }, createElement: () => ({ style: {}, setAttribute() {}, addEventListener() {} }) },
    BoohaSFX: {
      context: () => ac, renew: () => false, filesOnly: () => files, toFile: b => { made.push(b); return `blob:${made.length}`; },
      playFile(url, o) { const h = { url, o, el: { currentTime: o.at || 0, volume: o.volume, paused: false }, stop() { h.stopped = true; h.el.paused = true; }, pause() { h.el.paused = true; }, resume() { h.el.paused = false; return Promise.resolve(); } };
        players.push(h); Promise.resolve().then(() => { if (o.onStart) o.onStart(); }); return h; },
    },
  };
  w.window = w; vm.createContext(w);
  ['js/booha-band.js', 'js/muenba-music.js', 'js/utsu-sfx.js'].forEach(f => vm.runInContext(read(f), w));
  const wait = ms => { for (let i = 0; i < ms; i += 60) { clock.now += 60; ac.currentTime += 0.06; players.forEach(h => { if (h.o.loop && !h.stopped && !h.el.paused && !h.stalled) h.el.currentTime += .06; }); later.forEach(j => { if (j.f && j.at <= clock.now) { const f = j.f; j.f = null; f(); } }); timers.forEach(f => f()); } };
  const settle = async (n = 30) => { for (let i = 0; i < n; i++) { wait(300); await flush(); } };
  return { w, M: w.MuenbaMusic, U: w.UtsuSfx, booked, players, made, wait, settle, clock, get ac() { return ac; }, swap() { ac = context(); } };
}

(async () => {
  const { MUENBA_DATA } = (() => { const w = {}; w.window = w; vm.runInNewContext(read('js/muenba-data.js'), w); return w; })();
  // ── The tune, and one more player for every ghost ──────────────────────
  {
    const p = page(), { tune, party, finale, planFor, partAt, GHOSTS, BARS, TUNE } = p.M;
    assert.strictEqual(TUNE.length * 2, BARS.length); assert.strictEqual(tune.STEPS % tune.PIECE, 0); assert.strictEqual(party.STEPS % party.PIECE, 0);
    TUNE.forEach((line, i) => line.forEach(([at]) => assert.ok(at >= 0 && at < 16, `line ${i + 1} stays in its two bars`)));
    assert.deepStrictEqual(Object.keys(GHOSTS).sort(), Array.from(MUENBA_DATA.ghosts, g => g.id).sort(), 'every ghost in the hunt has an instrument');
    const kit = tune.build(p.ac, p.ac.destination), count = (size, who) => { p.M.follow({ ghosts: () => who }); p.booked.length = 0; for (let n = 0; n < tune.STEPS; n++) tune.step(kit, n, n, size); return p.booked.length; };
    const all = Object.keys(GHOSTS); let last = 0;
    for (let size = 0; size <= 6; size++) { const n = count(size, all); assert.ok(n > last, `size ${size}: a bigger band`); last = n; }
    assert.notStrictEqual(count(2, ['tinklet']), count(2, ['twiddle']), 'who came first decides who plays');
    assert.strictEqual(count(3, ['tinklet', 'stranger']), count(2, ['tinklet']), 'a ghost without an instrument is quiet, not an error');
    // The show: the parts fill the music exactly, and everyone who is home has a solo, the newest last.
    for (let n = 0; n <= 5; n++) {
      const ids = all.slice(0, n), parts = planFor(ids), stage = n >= 5 ? finale : party, bars = parts.reduce((sum, x) => { assert.strictEqual(x.from, sum); assert.ok(x.bars > 0); return sum + x.bars; }, 0);
      assert.strictEqual(bars * stage.BAR, stage.STEPS, `${n} ghosts`); assert.strictEqual(stage.STEPS % stage.PIECE, 0);
      assert.deepStrictEqual(Array.from(parts.filter(x => x.what === 'solo'), x => x.who), ids); assert.strictEqual(partAt(parts, bars - .1).what, 'bow');
      p.M.follow({ ghosts: () => ids }); for (let bar = 0; bar < bars; bar++) { p.booked.length = 0; for (let i = 0; i < 8; i++) stage.step(kit, bar * 8 + i, i); assert.ok(p.booked.length > 5, `${n} ghosts, bar ${bar + 1} is heard`); }
    }
    assert.ok(planFor(all).some(x => x.what === 'epic'));
  }
  // ── In the world: the heart alone on the way back, the party, the hits ─
  {
    const p = page(); let ghosts = ['nibsy'], carrying = false, loud = 1;
    p.M.follow({ level: () => loud, ghosts: () => ghosts, carrying: () => carrying });
    p.M.play(true); p.wait(300);
    assert.strictEqual(p.M.state().playing, true); assert.strictEqual(p.M.state().players, 2);
    carrying = true; assert.strictEqual(p.M.state().players, 0, 'only the heart');
    carrying = false; ghosts = ['nibsy', 'fuzzle']; assert.strictEqual(p.M.state().players, 3);
    p.M.dance(true); p.wait(300); assert.strictEqual(p.M.state().playing, false, 'the party plays instead of the cemetery'); assert.ok(p.M.danceAt() < 1, 'from the top');
    p.booked.length = 0; p.wait(2600); assert.ok(p.booked.length > 20, 'and it is heard');
    p.M.dance(false); p.wait(300); assert.strictEqual(p.M.state().playing, true);
    loud = 0; p.wait(300); assert.strictEqual(p.M.state().playing, false, 'silent in a rhythm round');
    for (const run of [1, 2, 6, 40, 0, undefined]) { p.booked.length = 0; assert.strictEqual(p.M.hit(run), true, `run ${run}`); assert.ok(p.booked.length > 0, 'a hit is heard even then'); }
    assert.strictEqual(p.M.hit(3) && p.M.hit(3) && p.M.miss() && p.M.miss() && p.M.fake(), true, 'fast notes are never swallowed');
    p.M.park(); p.wait(300); assert.strictEqual(p.M.state().playing, false);
  }
  // ── Safari on a Mac ────────────────────────────────────────────────────
  {
    const p = page(true); p.M.follow({ ghosts: () => [] });
    p.M.play(); await p.settle();
    assert.strictEqual(p.M.state().how, 'files'); assert.strictEqual(p.M.state().file.size, 1);
    const before = p.players.length; assert.strictEqual(p.M.hit(1), true); await flush(); assert.strictEqual(p.players.length, before + 1);
    p.M.follow({ ghosts: () => ['nibsy'] }); p.M.prepareDance(); await p.settle(4); const ready = p.made.length; p.M.dance(true); await p.settle(4); assert.ok(p.M.danceAt() !== null); assert.strictEqual(p.made.length, ready, 'made before it is needed'); assert.strictEqual(p.players.filter(h => h.o.loop && !h.stopped).length, 1, 'one band at a time');
    p.M.dance(false);
    // Another ghost alone is another file, even if the band is as big. And a change while it is being made does not mix them.
    const shows = () => p.players.filter(h => h.o.loop).at(-1).url, before1 = shows(); await p.settle(3); p.M.follow({ ghosts: () => ['fuzzle'] }); p.M.dance(true); await p.settle(6); const other = shows(); assert.notStrictEqual(other, before1, 'not the last ghost\'s music'); p.M.dance(false); await p.settle(3);
    let who = ['glimmer']; p.M.follow({ ghosts: () => who }); p.M.prepareDance(); await flush(); who = ['twiddle']; p.M.dance(true); await p.settle(8); assert.ok(p.M.danceAt() !== null, 'the right one plays'); p.M.dance(false); await p.settle(3);
    p.M.follow({ ghosts: () => ['fuzzle'] }); p.M.dance(true); await p.settle(6); assert.ok(p.M.danceAt() !== null); p.M.dance(false); p.M.park();
    // A scream is a file too: full volume, its own pitch, and it stops when told.
    await p.U.preloadDangerScreamSamples(); const n = p.players.length, booked = p.booked.length;
    const scream = p.U.playDangerScreamSample({ gain: 2.05, minPitch: 1.05, maxPitch: 1.05 });
    assert.strictEqual(p.players.length, n + 1); assert.strictEqual(p.booked.length, booked, 'nothing live');
    assert.strictEqual(p.players[n].o.volume, 1); assert.strictEqual(p.players[n].o.rate, 1.05);
    assert.ok(p.made.at(-1).getChannelData(0)[0] > 0.7, 'as loud as the live one'); assert.ok(scream);
    p.U.stopDangerScreamSamples(); assert.strictEqual(p.players[n].stopped, true);
  }
  // Safari can stop advancing, lose playback, or unexpectedly end the loop after a solo.
  for (const interruption of ['stall', 'error', 'end']) {
    const p = page(true), ghosts = ['tinklet', 'fuzzle', 'glimmer', 'nibsy', 'twiddle'];
    p.M.follow({ ghosts: () => ghosts, level: () => 0 });
    p.M.prepareDance(); await p.settle(12); p.M.dance(true); await p.settle(8);
    const current = () => p.players.filter(h => h.o.loop && !h.stopped).at(-1);
    const original = current(); original.el.currentTime = 4.8; original.stalled = true;
    p.wait(60);        // the player has heard the first solo
    if (interruption !== 'stall') {
      original.stop(); original.el.currentTime = 0;       // a released Safari element loses its clock
      if (interruption === 'error') original.o.onFail({ name: 'MediaError' }); else original.o.onEnd();
    }
    await p.settle(10);
    const recovered = current(); assert.ok(recovered && recovered !== original, `${interruption}: the finale restarts`);
    assert.ok(original.stopped && Math.abs(recovered.o.at - 4.8) < .1, `${interruption}: resume after the first solo (${recovered.o.at})`);
    assert.ok(p.M.danceAt() > 2, 'music advances again');
    assert.strictEqual(p.players.filter(h => h.o.loop && !h.stopped).length, 1, 'never two finales at once');
    p.M.dance(false); await p.settle(4);
    assert.strictEqual(p.players.filter(h => h.o.loop && !h.stopped).length, 0, 'recovery does not restart a completed show');
  }
  // A denied autoplay needs a visible, user-activated way to resume the same performance.
  {
    const p = page(true), ghosts = ['tinklet', 'fuzzle', 'glimmer', 'nibsy', 'twiddle'];
    let button, click; p.w.document.createElement = () => (button = { style: {}, setAttribute() {}, addEventListener(type, fn) { if (type === 'click') click = fn; } });
    p.M.follow({ ghosts: () => ghosts, level: () => 0 }); p.M.prepareDance(); await p.settle(12); p.M.dance(true); await p.settle(8);
    const active = p.players.filter(h => h.o.loop).at(-1); active.el.currentTime = 4.8; active.stalled = true; p.wait(60);
    active.stop(); active.o.onFail({ name: 'NotAllowedError' }); await p.settle(4);
    assert.ok(button && !button.hidden && click, 'a Safari-denied finale exposes Resume music');
    click(); await p.settle(4);
    const resumed = p.players.filter(h => h.o.loop && !h.stopped).at(-1);
    assert.ok(resumed && Math.abs(resumed.o.at - 4.8) < .1 && button.hidden, 'the gesture resumes the finale, not cemetery music');
    p.M.dance(false); await p.settle(4);
  }
  // ── Everywhere else a scream is live, on whichever context is alive ────
  {
    const p = page(); await p.U.preloadDangerScreamSamples();
    p.booked.length = 0; p.U.playDangerScreamSample({}); assert.strictEqual(p.booked.length, 1); assert.strictEqual(p.players.length, 0);
    p.swap(); let used = 0; const make = p.ac.createDynamicsCompressor; p.ac.createDynamicsCompressor = () => { used += 1; return make(); };
    p.U.playDangerScreamSample({}); assert.strictEqual(used, 1, 'after a stuck context is replaced, screams move to the new one');
  }
  // ── Wiring ─────────────────────────────────────────────────────────────
  const html = read('muenba.html'), world = read('js/muenba.js'), at = f => html.indexOf(`<script src="js/${f}"></script>`);
  assert.ok(at('booha-sfx.js') > 0 && at('booha-sfx.js') < at('booha-band.js') && at('booha-band.js') < at('muenba-music.js') && at('muenba-music.js') < at('muenba.js'), 'script order');
  assert.match(world, /band\.carrying = Number\(weekly\.orbsPending\) > 0;/); assert.match(world, /band\.screaming \? 0\.16/);
  assert.ok(Math.abs(Number(/MUENBA_DANCE_MS = (\d+);/.exec(world)[1]) % 2400) === 0, 'the party ends on a bar');
  console.log('muenba-music: ok');
})().catch(error => { console.error(error); process.exitCode = 1; });
