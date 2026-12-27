#!/usr/bin/env node
'use strict';

// Karasuki's music (js/karasuki-music.js) and the player it shares with later
// worlds (js/booha-band.js), which works the way the Maze's does: live on the
// shared context, as files in Safari on a Mac, and never a dead end.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));

function page(files = false, session = new Map()) {
  const booked = [], made = [], timers = [], heard = {}, windows = {}, later = [], buttons = [], players = [];
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
  const node = () => ({ gain: param(), frequency: param(), detune: param(), Q: param(), pan: param(), threshold: param(), ratio: param(), knee: param(), attack: param(), release: param(),
    connect() {}, disconnect() {}, start(t) { booked.push(t); }, stop() {} });
  const context = () => {
    const c = { state: 'running', currentTime: 0, sampleRate: 100, destination: node(), asked: 0, level: 0.5,
      resume() { c.asked += 1; return Promise.resolve(); }, suspend: () => Promise.resolve(), close: () => Promise.resolve(),
      createBuffer: (_, n) => ({ getChannelData: () => new Float32Array(n) }),
      createAnalyser: () => Object.assign(node(), { getFloatTimeDomainData: wave => wave.fill(c.level) }),
      startRendering: async () => ({ getChannelData: () => new Float32Array(1) }) };
    ['Gain', 'DynamicsCompressor', 'Convolver', 'Oscillator', 'BiquadFilter', 'BufferSource', 'StereoPanner'].forEach(k => { c[`create${k}`] = node; });
    return c;
  };
  const ac = context(), clock = { now: 1e6 }, media = { denied: false };
  let shared = ac, blobs = 0;
  const w = {
    console: { warn() {} }, Date: { now: () => clock.now }, performance: { now: () => clock.now },
    OfflineAudioContext: function () { return context(); },
    URL: { revokeObjectURL() {} },
    sessionStorage: { getItem: k => session.get(k) ?? null, setItem: (k, v) => session.set(k, String(v)), removeItem: k => session.delete(k) },
    setInterval: f => timers.push(f), setTimeout: (f, ms) => later.push({ f, at: clock.now + ms }), clearTimeout: id => { if (id) later[id - 1].f = null; },
    addEventListener: (t, f) => { windows[t] = f; },
    document: { hidden: false, addEventListener: (t, f) => { heard[t] = f; }, body: { appendChild: b => buttons.push(b) },
      createElement: () => ({ style: {}, hidden: false, setAttribute() {}, addEventListener(t, f) { this[t] = f; } }) },
    BoohaSFX: {
      context: () => shared, renew() { if (made.length >= 3) return false; shared = context(); made.push(shared); return true; },
      filesOnly: () => files, toFile: () => `blob:${++blobs}`,
      playFile(url, o) {
        const el = { currentTime: o.at || 0, volume: o.volume, paused: false };
        const no = () => Object.assign(new Error('blocked'), { name: 'NotAllowedError' });
        const h = { el, loop: !!o.loop, stop() { h.stopped = true; el.paused = true; }, pause() { el.paused = true; },
          resume() { if (media.denied) return Promise.reject(no()); el.paused = false; return Promise.resolve(); } };
        players.push(h);
        Promise.resolve().then(() => { if (media.denied) { h.stop(); if (o.onFail) o.onFail(no()); } else if (o.onStart) o.onStart(); });
        return h;
      },
    },
  };
  w.window = w; vm.createContext(w);
  ['js/booha-band.js', 'js/karasuki-music.js'].forEach(f => vm.runInContext(read(f), w));
  const wait = ms => { for (let i = 0; i < ms; i += 60) {
    clock.now += 60; [ac, ...made].forEach(c => { if (!c.frozen) c.currentTime += 0.06; });
    later.forEach(j => { if (j.f && j.at <= clock.now) { const f = j.f; j.f = null; f(); } });
    timers.forEach(f => f());
  } };
  const settle = async (ticks = 40) => { for (let i = 0; i < ticks; i++) { wait(300); await flush(); } };
  return { w, M: w.KarasukiMusic, ac, made, booked, heard, windows, wait, settle, media, players, buttons, context, session };
}

(async () => {
  // ── The tune: 48 bars of six, and every game adds a player ─────────────
  {
    const p = page(), { TUNE, BARS, tune, JOINS } = p.M;
    assert.strictEqual(BARS.length, 48); assert.strictEqual(TUNE.length, 48);
    TUNE.forEach((bar, i) => assert.strictEqual(bar.length, 6, `bar ${i + 1}`));
    assert.strictEqual(tune.STEPS % tune.PIECE, 0);
    assert.deepStrictEqual(Object.values(JOINS).slice().sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const kit = tune.build(p.ac, p.ac.destination);
    let last = 0;
    for (let games = 0; games <= 9; games++) {
      p.booked.length = 0;
      for (let n = 0; n < tune.STEPS; n++) tune.step(kit, n, n, games);
      assert.ok(p.booked.length > last, `${games} games: a bigger band`);
      last = p.booked.length;
    }
  }
  // ── Live: a tap starts it, voices silence it, popups lower it ──────────
  {
    const p = page(); let loud = 1;
    p.M.follow(() => loud);
    p.ac.state = 'suspended';
    p.M.play(() => 4); p.wait(1500);
    assert.strictEqual(p.M.state().blocked, true);
    assert.strictEqual(p.buttons.length, 0, 'no button yet: students tap to walk anyway');
    p.wait(2500);
    assert.strictEqual(p.buttons[0].hidden, false, 'still silent: the button shows');
    p.heard.click(); assert.ok(p.ac.asked > 0, 'the tap wakes the sound');
    p.ac.state = 'running'; p.wait(300);
    assert.strictEqual(p.M.state().playing, true); assert.strictEqual(p.buttons[0].hidden, true);
    loud = 0.5; p.wait(120); assert.strictEqual(p.M.state().loud, 0.5);
    loud = 0; p.wait(120); assert.strictEqual(p.M.state().playing, false, 'silent under a voice');
    loud = 1; p.wait(120); assert.strictEqual(p.M.state().playing, true);
    p.w.document.hidden = true; p.wait(120); assert.strictEqual(p.M.state().playing, false, 'silent in the background');
    p.w.document.hidden = false; p.ac.state = 'interrupted'; p.booked.length = 0; p.wait(600);
    assert.strictEqual(p.booked.length, 0, 'an interrupted iPad books nothing');
  }
  // ── The safety net, as in the Maze ─────────────────────────────────────
  {
    const fine = page(); fine.M.play(() => 4); fine.wait(60000);
    assert.strictEqual(fine.made.length, 0, 'never replaced while it works');
    const frozen = page(); frozen.ac.frozen = true; frozen.M.play(() => 4); frozen.wait(4000);
    assert.strictEqual(frozen.made.length, 1); assert.strictEqual(frozen.M.state().playing, true);
    const silent = page(); silent.ac.level = 0; silent.M.play(() => 4); silent.wait(6000);
    assert.strictEqual(silent.made.length, 1, 'notes play but nothing comes out');
  }
  // ── Sounds rest, and never lock ────────────────────────────────────────
  {
    const p = page();
    for (const [name, s] of Object.entries(p.M.tune.SOUNDS)) {
      assert.strictEqual(p.M.sound(name), true, name); assert.strictEqual(p.M.sound(name), false);
      p.wait(s.ms + (s.rest === undefined ? 400 : s.rest) + 60); assert.strictEqual(p.M.sound(name), true, `${name} again`);
    }
    const asked = ['js/karasuki-steps.js', 'js/karasuki-woke.js'].flatMap(f => [...read(f).matchAll(/sound\('(\w+)'\)/g)].map(m => m[1]));
    assert.deepStrictEqual(asked.sort(), ['light', 'step', 'woke']);
    asked.forEach(name => assert.ok(p.M.tune.SOUNDS[name], name));
  }
  // ── Safari on a Mac: files, the band grows, and it comes back in place ─
  {
    const p = page(true); let games = 0;
    p.M.play(() => games); await p.settle();
    assert.strictEqual(p.M.state().how, 'files'); assert.strictEqual(p.booked.length > 0, true);
    for (games = 1; games <= 9; games += 4) { await p.settle(); assert.strictEqual(p.M.state().file.size, games); assert.ok(p.M.state().cachedBands <= 2); }
    const band = p.players.filter(h => h.loop && !h.stopped);
    assert.strictEqual(band.length, 1, 'one band at a time');
    band[0].el.currentTime = 17;
    p.M.park(); assert.strictEqual(p.M.state().playing, false);
    assert.ok(!band[0].stopped, 'leaving keeps the player the browser has allowed');
    p.windows.pagehide(); p.windows.pageshow({ persisted: true });
    p.M.play(undefined, true); await p.settle(10);
    assert.strictEqual(p.M.state().playing, true); assert.strictEqual(p.M.state().file.at, 17);
    p.M.park();
    // A fresh page that may not play until a tap.
    const q = page(true, p.session);
    q.media.denied = true; q.M.play(() => 0, true); await q.settle();
    assert.strictEqual(q.M.state().blocked, true); assert.strictEqual(q.buttons[0].hidden, false);
    q.media.denied = false; q.buttons[0].click(); await q.settle();
    assert.strictEqual(q.M.state().playing, true); assert.strictEqual(q.M.state().file.at, 17); assert.strictEqual(q.buttons[0].hidden, true);
  }
  // ── Wiring ─────────────────────────────────────────────────────────────
  const html = read('karasuki.html'), world = read('js/karasuki.js');
  const at = f => html.indexOf(`<script src="js/${f}"></script>`);
  assert.ok(at('booha-sfx.js') > 0 && at('booha-sfx.js') < at('booha-band.js') && at('booha-band.js') < at('karasuki-music.js') && at('karasuki-music.js') < at('karasuki.js'), 'script order');
  assert.strictEqual((world.match(/MUSIC\.park\(\);/g) || []).length, 5, 'four worlds and the Maze');
  assert.doesNotMatch(world, /karasuki-music\.mp3|musicStarted/);
  assert.match(world, /voiceOn \? 0 : staticFrameOverlayOpen\(\) \? 0\.5 : 1/);
  console.log('karasuki-music: ok');
})().catch(error => { console.error(error); process.exitCode = 1; });
