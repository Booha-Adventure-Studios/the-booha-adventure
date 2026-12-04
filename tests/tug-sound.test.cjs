#!/usr/bin/env node
'use strict';

// Tug-o-War pass 4 (Dec 2026): loud, funny, code-made sounds
// (js/tug-sfx.js) on the shared booha-sfx.js AudioContext. Countdown beeps
// and PULL!, a rope creak and thunk for each pull (double with honey drips
// on a honey card), Beatrix's buzz (curious, then cross, then the dive and
// ZAP of the sting), the rope snap, the last-seconds tick, sudden death,
// a win fanfare. Each sound is levelled so nothing clips.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'tug_o_war.html'), 'utf8');
const kit = fs.readFileSync(path.join(root, 'js', 'tug-sfx.js'), 'utf8');
const js = fs.readFileSync(path.join(root, 'js', 'tug-o-war.js'), 'utf8');
const rules = fs.readFileSync(path.join(root, 'js', 'tug-rules.js'), 'utf8');

const order = ['./js/booha-sfx.js', 'js/tug-sfx.js', 'js/tug-rules.js', 'js/tug-o-war.js'].map(f => html.indexOf(`<script src="${f}"></script>`));
assert(order.every(i => i > 0) && order.every((v, i) => i === 0 || order[i - 1] < v), 'shared engine, sound kit, rules, game');
assert(!/AudioContext/.test(js), 'the game makes no AudioContext of its own');
assert(!/\.mp3|\.wav|\.ogg/.test(kit.replace('assets/happy_house/happy-house.mp3', '')), 'no new audio files');
assert(/var TRIM = \{[^}]*pull:[^}]*sting:[^}]*snap:/.test(kit), 'the busiest sounds are levelled down');

// ── the kit on a fake AudioContext ──
function param(v) { return { value: v, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} }; }
let made = 0; const peaks = [];
const node = (x) => { made++; return Object.assign({ connect(t) { return t; }, start() {}, stop() {} }, x); };
const gainParam = () => { const p = param(1); p.setValueAtTime = (v) => { peaks.push(v); }; p.exponentialRampToValueAtTime = (v) => { peaks.push(v); }; return p; };
const fake = {
  state: 'running', currentTime: 0, sampleRate: 8000, destination: {},
  createGain: () => node({ gain: gainParam() }),
  createOscillator: () => node({ frequency: param(440), type: 'sine' }),
  createBiquadFilter: () => node({ frequency: param(1000), Q: param(1), type: 'lowpass' }),
  createDynamicsCompressor: () => node({ threshold: param(0), knee: param(0), ratio: param(1), attack: param(0), release: param(0) }),
  createBufferSource: () => node({ buffer: null }),
  createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
};
const vols = [];
class FakeAudio { constructor() { this.paused = true; } play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; } }
const kbox = { window: { BoohaSFX: { context: () => fake, setVolume: (el, v) => vols.push(v) } }, document: { visibilityState: 'visible', addEventListener() {} }, Audio: FakeAudio, Math, Object, Float32Array };
vm.createContext(kbox);
vm.runInContext(kit.replace('(function () {', '(function () { var window = this.window;').replace(/\}\)\(\);\s*$/, '}).call(this);'), kbox);
const K = kbox.window.TugSFX;
const NAMES = ['spell', 'letter', 'tap', 'select', 'whoosh', 'count', 'go', 'pull', 'honeyPull', 'honey', 'buzz', 'angry', 'dizzy', 'sting', 'snap', 'sudden', 'tick', 'win'];
NAMES.forEach(n => {
  assert(K.names.includes(n), `sound ${n}`);
  const before = made; K.play(n); assert(made > before, `${n} builds audio`);
});
// Trim applies while a sound plays and is reset after: a levelled sound's
// gains are smaller than the same voice untrimmed.
peaks.length = 0; K.play('pull'); const pullMax = Math.max(...peaks);
peaks.length = 0; K.play('count'); const countMax = Math.max(...peaks);
assert(pullMax < 0.5 && countMax >= 0.3, 'pull is levelled, count is not');
fake.state = 'suspended';
const before = made; K.play('sting'); assert.strictEqual(made, before, 'silent until unlocked, never throws');
K.play('no-such-sound');
K.music('menu'); K.music('duel'); K.music('results'); K.music('off');
assert.deepStrictEqual(vols, [0.5, 0.14, 0.5], 'music ducks during a duel');

// ── the game plays the right sound at each moment ──
// ── Runtime with a small fake DOM ──
function el(extra) {
  const cls = new Set(); const ls = {}; const kids = {}; const lists = {}; const attrs = {};
  const e = Object.assign({
    style: { setProperty(k, v) { this[k] = v; } }, dataset: {}, textContent: '', innerHTML: '', offsetWidth: 1,
    get className() { return [...cls].join(' '); }, set className(v) { cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => cls.add(c)); },
    classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)), toggle: (c, on) => { if (on === undefined) on = !cls.has(c); on ? cls.add(c) : cls.delete(c); return on; }, contains: c => cls.has(c) },
    getAttribute: k => attrs[k] ?? null, setAttribute: (k, v) => { attrs[k] = String(v); },
    addEventListener: (t, f) => { (ls[t] = ls[t] || []).push(f); },
    fire(t) { const ev = { pointerType: 'touch', button: 0, preventDefault() {}, stopPropagation() {} }; (ls[t] || []).forEach(f => f(ev)); },
    querySelector: sel => (kids[sel] = kids[sel] || el()),
    querySelectorAll: sel => {
      if (!lists[sel]) {
        const n = sel === '.tug-ans' ? 4 : sel === '.tug-pips i' ? 3 : sel === 'div' ? 2 : (sel === '.tug-tile' || sel === '.tug-slot') ? 10 : 0;
        lists[sel] = Array.from({ length: n }, (_, i) => { const k = el(); k.dataset.i = String(i); return k; });
      }
      return sel === '.tug-ans.wrong' ? (lists['.tug-ans'] || []).filter(b => b.classList.contains('wrong')) : lists[sel];
    },
  }, extra || {});
  return e;
}
const els = {}; const get = (id) => (els[id] = els[id] || el());
let notchList = [];
get('tug-notches').querySelectorAll = () => notchList;
const store = { booha_first_name: 'Hana' };
const cardsJson = { cards: ['bag', 'bed', 'back', 'bat', 'cat', 'cake', 'snow', 'sled'].map((w, i) => ({ en: w, jp: 'j' + i, hira: 'h' + i, mp3: w + '.mp3' })) };
let now = 0; let timers = []; let tid = 0;
const box = {
  document: {
    getElementById: get, querySelector: () => null,
    querySelectorAll: (sel) => sel === '#tug-notches .tug-notch' ? notchList : [],
    addEventListener: (t, f) => { if (t === 'DOMContentLoaded') box._ready = f; },
  },
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
  fetch: async () => ({ ok: true, json: async () => cardsJson }),
  performance: { now: () => now },
  setTimeout: (f, ms) => { const id = ++tid; timers.push({ id, at: now + (ms || 0), f }); return id; },
  clearTimeout: (id) => { timers = timers.filter(t => t.id !== id); },
  setInterval: (f, ms) => { const id = ++tid; const rep = () => { f(); timers.push({ id, at: now + ms, f: rep }); }; timers.push({ id, at: now + ms, f: rep }); return id; },
  clearInterval: (id) => { timers = timers.filter(t => t.id !== id); },
  console, Math, Date, JSON, String, Number, Array, Object, Promise,
  Audio: class { play() { box.wordPlays = (box.wordPlays || []).concat(this.src); return Promise.resolve(); } pause() {} constructor(u) { this.src = u; } },
  BOOHA_MEDIA: { audioRoot: 'https://audio.example' },
};
box.window = box; box.window.PointerEvent = function () {};
const played = [];
box.TugSFX = { play: (n) => played.push(n), music: (l) => played.push('music:' + l) };
vm.createContext(box);
vm.runInContext(rules, box);
vm.runInContext(js + '\n;this.__api = { STATE, GAME, startDuel, onAnswer };', box);
box._ready();
const { STATE, GAME } = box.__api;
const R = box.TugRules;
const advance = (ms) => { const end = now + ms; for (;;) { timers.sort((a, b) => a.at - b.at); if (!timers.length || timers[0].at > end) break; const t = timers.shift(); now = t.at; t.f(); } now = end; };
const tick = () => new Promise(r => setImmediate(r));
const half = (who) => get('half-' + who);
const btn = (who, i) => half(who).querySelectorAll('.tug-ans')[i];
const card = () => R.currentCard(STATE.match);
const tapRight = (who) => btn(who, card().answer).fire('pointerdown');
const tapWrong = (who) => btn(who, (card().answer + 1) % 4).fire('pointerdown');
const plainDeck = () => { STATE.match.deck.forEach(c => { c.honey = false; }); };
async function start(vsCpu) {
  STATE.vsCpu = !!vsCpu;
  await box.__api.startDuel(); await tick();
  plainDeck();
  box.__api.GAME.shownId = card().id;
}
const COUNTDOWN = 300 + 4 * 700;


(async () => {
  const has = (n) => played.includes(n);
  const clear = () => { played.length = 0; };
  STATE.vsCpu = false;
  await box.__api.startDuel(); await tick();
  STATE.match.deck.forEach(c => { c.honey = false; });
  assert(has('music:duel'), 'music ducks for the duel');
  advance(300 + 4 * 700);
  assert.strictEqual(played.filter(n => n === 'count').length, 3, '3, 2, 1');
  assert(has('go'), 'PULL!');
  clear(); tapRight('p1'); assert(has('pull'), 'a right answer pulls'); advance(300);
  clear(); tapWrong('p2'); assert(has('buzz'), 'first miss: Beatrix buzzes over');
  clear(); tapRight('p2'); assert(has('dizzy'), 'a dizzy tap boings');
  advance(1000);
  clear(); tapWrong('p2'); assert(has('angry'), 'second miss: Beatrix is cross');
  advance(1000);
  STATE.match.deck[R.currentCard(STATE.match).id + 1].honey = true;
  clear(); tapRight('p1'); advance(300); assert(has('honey'), 'a honey card chimes');
  clear(); tapRight('p1'); assert(has('honeyPull'), 'a honey pull drips'); advance(300);
  clear(); tapWrong('p2'); assert(has('sting'), 'third miss: the sting');
  assert(!has('buzz') && !has('angry'), 'no buzz over the sting');
  advance(300); assert(has('snap'), 'then the rope snaps');
  advance(2300); assert(has('music:results'), 'results music after the moment');

  // a pulled win gets the fanfare; the last 5 seconds tick
  await box.__api.startDuel(); await tick();
  STATE.match.deck.forEach(c => { c.honey = false; });
  STATE.cards = [{ en: 'family dinner', jp: 'x', mp3: 'a.mp3' }];   // nothing to spell: sudden death
  advance(300 + 4 * 700);
  clear(); advance(R.ROUND_MS - 5500);
  assert(!has('tick'), 'no tick before the last 5 seconds');
  advance(5000);
  assert.strictEqual(played.filter(n => n === 'tick').length, 5, 'one tick a second for the last 5');
  advance(800);
  assert(has('sudden'), 'sudden death is announced');
  advance(1900);
  clear(); tapRight('p1'); assert(has('win'), 'the winner gets the fanfare');

  console.log('Tug-o-War sound test passed: code-made sounds for every moment, levelled, silent until unlocked, music ducks.');
})().catch(e => { console.error(e); process.exit(1); });
