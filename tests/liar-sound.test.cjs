#!/usr/bin/env node
'use strict';

// Liar Machine pass 4 (Dec 2026): loud, funny, code-made sounds
// (js/liar-sfx.js) on the shared booha-sfx.js AudioContext. The ticket
// printer clatters, a caught lie is a BOOT (thump, clang, fairy-light
// tinkle), a true card a knock, being fooled gets the Machine's cackle and
// a heart crack, and wrecking it clangs and powers down.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'liar_machine.html'), 'utf8');
const kit = fs.readFileSync(path.join(root, 'js', 'liar-sfx.js'), 'utf8');
const js = fs.readFileSync(path.join(root, 'js', 'liar-machine.js'), 'utf8');
const rules = fs.readFileSync(path.join(root, 'js', 'liar-rules.js'), 'utf8');

const order = ['./js/booha-sfx.js', 'js/liar-sfx.js', 'js/liar-rules.js', 'js/liar-machine.js'].map(f => html.indexOf(`<script src="${f}"></script>`));
assert(order.every(i => i > 0) && order.every((v, i) => i === 0 || order[i - 1] < v), 'shared engine, sound kit, rules, game');
assert(!/AudioContext/.test(js), 'the game makes no AudioContext of its own');
assert(!/\.mp3|\.wav|\.ogg/.test(kit.replace('assets/happy_house/happy-house.mp3', '')), 'no new audio files');

// ── the kit on a fake AudioContext ──
function param(v) { return { value: v, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} }; }
let made = 0;
const node = (x) => { made++; return Object.assign({ connect(t) { return t; }, start() {}, stop() {} }, x); };
const fake = {
  state: 'running', currentTime: 0, sampleRate: 8000, destination: {},
  createGain: () => node({ gain: param(1) }),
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
const K = kbox.window.LiarSFX;
['tap', 'select', 'whoosh', 'ready', 'print', 'boot', 'knock', 'steam', 'cackle', 'huh', 'heart', 'combo', 'wrecked', 'gloat', 'fanfare', 'draw'].forEach(n => {
  assert(K.names.includes(n), `sound ${n}`);
  const before = made; K.play(n); assert(made > before, `${n} builds audio`);
});
fake.state = 'suspended';
const before = made; K.play('boot'); assert.strictEqual(made, before, 'silent until unlocked, never throws');
K.music('menu'); K.music('game'); K.music('off');
assert.deepStrictEqual(vols, [0.5, 0.14], 'music ducks during a run');

// ── the game plays the right sound at each moment ──
function el() {
  const cls = new Set(); const ls = {};
  return { style: {}, dataset: {}, textContent: '', innerHTML: '', offsetWidth: 1, disabled: false,
    classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)), contains: c => cls.has(c) },
    setAttribute() {}, addEventListener: (t, f) => { (ls[t] = ls[t] || []).push(f); }, querySelectorAll: () => [],
    fire(t) { (ls[t] || []).forEach(f => f({ pointerType: 'touch', button: 0, preventDefault() {} })); } };
}
const els = {}; const get = (id) => (els[id] = els[id] || el());
let timers = [];
const played = [];
const box = {
  document: { getElementById: get, querySelectorAll: () => [], querySelector: () => null, addEventListener: (t, f) => { if (t === 'DOMContentLoaded') box._ready = f; } },
  localStorage: { getItem: () => null, setItem() {} }, performance: { now: () => 0 },
  setTimeout: (f) => { timers.push(f); return 1; }, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
  console, Math, Date, JSON, String, Number, Array, Object,
};
box.window = box; box.PointerEvent = function () {};
box.LiarSFX = { play: (n) => played.push(n), music: (l) => played.push('music:' + l) };
vm.createContext(box);
vm.runInContext(rules, box);
vm.runInContext(js + '\n;this.__api = { STATE, showCard };', box);
box._ready();
const { STATE, showCard } = box.__api;
const flush = () => { const t = timers; timers = []; t.forEach(f => f()); };
STATE.deck = [{ en: 'a', jp: 'x', isLiar: true }, { en: 'b', jp: 'y', isLiar: false }, { en: 'c', jp: 'z', isLiar: true }, { en: 'd', jp: 'w', isLiar: false }];
STATE.run = box.LiarRules.newRun('HANA'); STATE.cardIndex = 0;
showCard();
assert(played.includes('print'), 'the ticket printer clatters each card out');
get('btn-liar').fire('pointerdown');
assert(played.includes('boot'), 'a caught lie is a BOOT');
showCard(); get('btn-true').fire('pointerdown');
assert(played.includes('knock'), 'a true card is a knock');
showCard(); get('btn-true').fire('pointerdown'); flush();
assert(played.includes('cackle') && played.includes('heart'), 'fooled: the Machine cackles and a heart cracks');
showCard(); get('btn-liar').fire('pointerdown');
assert(played.includes('huh'), 'false alarm: "huh?"');

console.log('Liar sound test passed: printer, BOOT, knock, cackle, heart crack, wreck; silent until unlocked; music ducks.');
