#!/usr/bin/env node
'use strict';

// Snap pass 3 (Dec 2026): loud, funny, code-made sounds (js/snap-sfx.js)
// on the shared booha-sfx.js AudioContext. Each game moment has its own
// sound (drumroll, TAP!, SNAP pop, slide whistle, last-seconds ticks, coin,
// sad trombone, clown HONK, boing, kazoo, streak, Mister Happy's chuckle
// and laugh, fanfare), and Happy House music ducks under play.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'mister_happys_snap.html'), 'utf8');
const kit = fs.readFileSync(path.join(root, 'js/snap-sfx.js'), 'utf8');

// ── static ─────────────────────────────────────────────────────────────────
const iShared = html.indexOf('<script src="./js/booha-sfx.js"></script>');
const iKit = html.indexOf('<script src="./js/snap-sfx.js"></script>');
const iGame = html.indexOf("const STORE_KEY = 'booha_snap_test_records';");
assert(iShared > 0 && iShared < iKit && iKit < iGame, 'shared engine, then the sound kit, then the game');
assert(!/\bbeep\(/.test(html), 'old oscillator beeps are gone');
assert(!/new \(window\.AudioContext/.test(html), 'the game makes no AudioContext of its own');
assert(/\.\.\. no audio files|no audio files/.test(kit), 'kit is code-made');
assert(!/\.mp3|\.wav|\.ogg/.test(kit.replace("assets/happy_house/happy-house.mp3", '')), 'only the existing House music is loaded');

// ── the kit plays every sound on a fake AudioContext ─────────────────────────
function param(v) { return { value: v, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} }; }
let made = 0;
function node(extra) { made++; return Object.assign({ connect(t) { return t; }, start() {}, stop() {} }, extra); }
const fakeCtx = {
  state: 'running', currentTime: 0, sampleRate: 8000, destination: {},
  createGain: () => node({ gain: param(1) }),
  createOscillator: () => node({ frequency: param(440), type: 'sine' }),
  createBiquadFilter: () => node({ frequency: param(1000), Q: param(1), type: 'lowpass' }),
  createDynamicsCompressor: () => node({ threshold: param(0), knee: param(0), ratio: param(1), attack: param(0), release: param(0) }),
  createBufferSource: () => node({ buffer: null }),
  createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
};
const volumes = [];
class FakeAudio { constructor(src) { this.src = src; this.paused = true; } play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; } }
const kitBox = {
  window: { BoohaSFX: { context: () => fakeCtx, setVolume: (el, v) => volumes.push(v) } },
  document: { visibilityState: 'visible', addEventListener() {} },
  Audio: FakeAudio, Math, Object, Float32Array,
};
kitBox.window.window = kitBox.window;
vm.createContext(kitBox);
vm.runInContext(kit.replace('(function () {', '(function () { var window = this.window;').replace(/\}\)\(\);\s*$/, '}).call(this);'), kitBox);
const SnapSFX = kitBox.window.SnapSFX;
const needed = ['tap', 'select', 'ready', 'roll', 'go', 'snap', 'yourTurn', 'tick', 'tickHigh', 'correct', 'wrong',
  'honk', 'timeup', 'noSnap', 'streak', 'chuckle', 'laugh', 'fanfare', 'draw'];
needed.forEach(n => {
  assert(SnapSFX.names.includes(n), `sound ${n} exists`);
  const before = made;
  SnapSFX.play(n, { ms: 800 });
  assert(made > before, `sound ${n} builds audio nodes`);
});
SnapSFX.stopRoll();
fakeCtx.state = 'suspended';
const before = made;
SnapSFX.play('honk');
assert.strictEqual(made, before, 'silent (and no throw) until the first tap unlocks audio');
SnapSFX.play('nope');
SnapSFX.music('menu'); SnapSFX.music('game'); SnapSFX.music('off');
assert.deepStrictEqual(volumes, [0.5, 0.14], 'music: menu level, then ducked low for the match');

// ── the game asks for the right sound at each moment ────────────────────────
// ── runtime: run the game script against a tiny fake DOM ─────────────────
const start = html.indexOf('<script>', html.indexOf('js/calendar.js'));
const script = html.slice(start + 8, html.indexOf('</script>', start));

let now = 0;
let timers = [];
let nextId = 1;
const setTimeoutFake = (fn, ms) => { const id = nextId++; timers.push({ id, at: now + (ms || 0), fn }); return id; };
const clearTimeoutFake = (id) => { timers = timers.filter(t => t.id !== id); };
function advance(ms) {
  const end = now + ms;
  for (;;) {
    timers.sort((a, b) => a.at - b.at);
    const t = timers[0];
    if (!t || t.at > end) break;
    timers.shift();
    now = t.at;
    t.fn();
  }
  now = end;
}

function makeEl(id, extra = {}) {
  const classes = new Set();
  const listeners = {};
  return Object.assign({
    id,
    style: {},
    dataset: {},
    textContent: '',
    innerHTML: '',
    className: '',
    offsetWidth: 1,
    classList: {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      toggle: (c, on) => { (on === undefined ? !classes.has(c) : on) ? classes.add(c) : classes.delete(c); },
      contains: (c) => classes.has(c),
    },
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    fire(type, ev = {}) {
      const e = Object.assign({ pointerType: 'touch', button: 0, stopPropagation() { e.stopped = true; }, preventDefault() {} }, ev);
      (listeners[type] || []).forEach(fn => fn(e));
      return e;
    },
  }, extra);
}

const els = {};
const getEl = (id) => (els[id] = els[id] || makeEl(id));
const buttons = [];
for (const p of ['1', '2']) for (const yes of ['1', '0']) {
  const b = makeEl(`ans-${p}-${yes}`);
  b.dataset = { player: p, yes };
  buttons.push(b);
}
const docListeners = {};
const document = {
  getElementById: getEl,
  querySelectorAll: (sel) => sel.startsWith('.answer-btn') ? buttons
    : sel === '.screen' ? ['title', 'setup', 'game', 'result', 'records'].map(n => getEl('screen-' + n)) : [],
  addEventListener: (type, fn) => { (docListeners[type] = docListeners[type] || []).push(fn); },
};
const store = {};
const sandbox = {
  document,
  window: { PointerEvent: function () {} },
  localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
  setTimeout: setTimeoutFake,
  clearTimeout: clearTimeoutFake,
  alert: () => {},
  console,
  Math, Date, JSON, String, Number, Array, Object, Set, Promise,
};
vm.createContext(sandbox);
vm.runInContext(script + '\n;globalThis.__api = { STATE, nextRound, half, other };', sandbox);
(docListeners.DOMContentLoaded || []).forEach(fn => fn());
const { STATE, nextRound } = sandbox.__api;
const halfEl = (p) => getEl('p' + p + '-half');
const yesBtn = (p) => buttons.find(b => b.dataset.player === String(p) && b.dataset.yes === '1');
const noBtn = (p) => buttons.find(b => b.dataset.player === String(p) && b.dataset.yes === '0');


const played = [];
sandbox.window.SnapSFX = { play: (n) => played.push(n), stopRoll: () => played.push('(stopRoll)'), music: (l) => played.push('music:' + l) };
const last = () => played[played.length - 1];

function freshRound(isDifferent = false) {
  timers = [];
  STATE.vsCpu = false;
  STATE.round = 0; STATE.p1 = 0; STATE.p2 = 0;
  STATE.roundWinners = []; STATE.streak = { p: 0, count: 0 };
  STATE.pairs = Array.from({ length: 15 }, () => ({ en: 'cat', jp: 'ねこ', hira: '', isDifferent }));
  STATE.stats = { snaps:{1:0,2:0}, attempts:{1:0,2:0}, correct:{1:0,2:0}, tooFast:{1:0,2:0}, fastest:{1:null,2:null} };
  played.length = 0;
  nextRound();
}

freshRound();
assert.strictEqual(played[0], 'roll', 'drumroll while arming');
halfEl(1).fire('pointerdown');
assert(played.includes('(stopRoll)') && last() === 'honk', 'jumping the gun: roll stops, clown HONK');

freshRound();
advance(1500);
assert(played.includes('go'), 'TAP! sound when live');
halfEl(2).fire('pointerdown');
assert.strictEqual(last(), 'snap', 'SNAP pop');
advance(1000 + 4500 - 2000);
assert(played.includes('tick'), 'ticks in the last seconds');
advance(1500);
assert(played.includes('tickHigh'), 'faster/higher ticks in the final second');
advance(600);
assert(played.includes('timeup'), 'boing when time runs out');
advance(500);
assert(played.includes('yourTurn'), 'slide whistle when the question passes');

freshRound();
advance(1500); halfEl(1).fire('pointerdown'); advance(1000); yesBtn(1).fire('pointerdown');
assert.strictEqual(last(), 'correct', 'coin ding on a right answer');
freshRound();
advance(1500); halfEl(1).fire('pointerdown'); advance(1000); noBtn(1).fire('pointerdown');
assert.strictEqual(last(), 'wrong', 'sad trombone on a wrong answer');
freshRound();
advance(1500 + 4000);
assert(played.includes('noSnap'), 'kazoo when nobody snaps');

console.log('Snap sound test passed: every moment has its sound, silent until unlocked, music ducks under play.');
