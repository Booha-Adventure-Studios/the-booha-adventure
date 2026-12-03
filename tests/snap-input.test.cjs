#!/usr/bin/env node
'use strict';

// Snap input pass (Dec 2026): taps count on touch-down (first touch wins,
// two players can touch at once), the result toast never blocks taps, and
// YES / NO only accept a tap after the "SNAPPED!" beat and a short lock, so
// fingers still mashing from the race can't answer by accident.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'mister_happys_snap.html'), 'utf8');

// ── static checks ──────────────────────────────────────────────────────────
assert(!/onclick="playerHit\(/.test(html), 'halves no longer wait for a click (finger lift)');
assert(!/onclick="answer\(/.test(html), 'answer buttons no longer use click');
const toastRule = html.slice(html.indexOf('  .toast {'), html.indexOf('  .toast.show'));
assert(/pointer-events:\s*none/.test(toastRule), 'the toast never catches taps');
assert(/\.half\s*\{[^}]*touch-action:\s*none/.test(html), 'halves take touches with no gesture delay');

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

function freshRound(isDifferent = false) {
  timers = [];
  STATE.vsCpu = false;
  STATE.round = 0; STATE.p1 = 0; STATE.p2 = 0;
  STATE.pairs = Array.from({ length: 15 }, () => ({ en: 'cat', jp: 'ねこ', hira: '', isDifferent }));
  STATE.stats = { snaps:{1:0,2:0}, attempts:{1:0,2:0}, correct:{1:0,2:0}, tooFast:{1:0,2:0} };
  nextRound();
  advance(1500);   // past the longest arming delay → live
  assert.strictEqual(STATE.phase, 'live', 'round goes live');
}

// Touch-down snaps: the first finger to land wins, the second is ignored.
freshRound();
halfEl(2).fire('pointerdown');
halfEl(1).fire('pointerdown');
assert.strictEqual(STATE.phase, 'answering');
assert.strictEqual(STATE.activePlayer, 2, 'first touch wins the snap');
assert.strictEqual(STATE.answersOpen, false, 'YES / NO are closed right after the snap');
assert(halfEl(2).classList.contains('announce'), 'winner sees the SNAPPED! beat first');

// Mashing during the beat and the lock does nothing.
yesBtn(2).fire('pointerdown');
advance(700);
assert(halfEl(2).classList.contains('answers-locked'), 'card shows with buttons locked');
noBtn(2).fire('pointerdown');
assert.strictEqual(STATE.phase, 'answering', 'locked buttons ignore leftover taps');
assert.strictEqual(STATE.p1 + STATE.p2, 0, 'no point from mashing');

// After the lock, a real tap answers.
advance(300);
assert.strictEqual(STATE.answersOpen, true, 'buttons open after the lock');
yesBtn(2).fire('pointerdown');
assert.strictEqual(STATE.phase, 'feedback');
assert.strictEqual(STATE.p2, 1, 'a real answer scores');

// The other player's buttons never answer for the active player.
freshRound();
halfEl(1).fire('pointerdown');
advance(1000);
yesBtn(2).fire('pointerdown');
assert.strictEqual(STATE.phase, 'answering', "the waiting player can't answer");

// Touching during arming is still TOO FAST.
timers = [];
STATE.round = 0; STATE.p1 = 0; STATE.p2 = 0;
nextRound();
halfEl(1).fire('pointerdown');
assert.strictEqual(STATE.p2, 1, 'jumping the gun gives the other player the point');

// The toast is cleared after its animation, so nothing stays on screen.
getEl('toast').classList.add('show');
getEl('toast').fire('animationend');
assert(!getEl('toast').classList.contains('show'), 'toast clears after its animation');

console.log('Snap input test passed: touch-down snaps, first touch wins, answer lock, toast never blocks.');
