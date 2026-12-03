#!/usr/bin/env node
'use strict';

// Snap pass 2 (Dec 2026): the game screen. The device holder (持ち主, gold)
// sits at the bottom facing the screen; the classmate (悪役 VILLAIN, magenta)
// sits across with their half turned. 15 marquee bulbs light in the colour
// of each round's winner; reaction-time and 3-in-a-row badges; SAME /
// DIFFERENT cards. In 1-player mode Mister Happy's half faces the student,
// he reacts to points, and a human can't tap or answer for him.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'mister_happys_snap.html'), 'utf8');

// ── static checks ──────────────────────────────────────────────────────────
const game = html.slice(html.indexOf('<div id="screen-game"'), html.indexOf('<!-- ═══ RESULT'));
const iP2 = game.indexOf('id="p2-half"'), iStrip = game.indexOf('class="center-strip"'), iP1 = game.indexOf('id="p1-half"');
assert(iP2 < iStrip && iStrip < iP1, 'classmate on top, bulbs in the middle, device holder at the bottom');
assert(/\.half\.p2 \{[^}]*transform: rotate\(180deg\)/.test(html), 'top half turns to face the far side');
assert(!/\.half\.p1 \{[^}]*rotate/.test(html), 'device holder half is never upside down');
assert(/\.arena\.vs-cpu \.half\.p2 \{ transform: none; \}/.test(html), '1-player: Mister Happy faces the student');
assert(game.includes('悪役') && game.includes('VILLAIN'), 'in-game classmate is the villain');
assert(game.includes('持') && game.includes('主'), 'device holder is labelled 持ち主');
assert((game.match(/>SAME<span>おなじ/g) || []).length === 2 && (game.match(/>DIFFERENT<span>ちがう/g) || []).length === 2,
  'both halves answer SAME / DIFFERENT');
assert(game.includes('assets/happy_house/mister_happy-1.webp'), 'Mister Happy appears in his half');
assert(/--p1:\s*#ffc93c/.test(html) && /--p2:\s*#ff4fa3/.test(html), 'gold host, magenta villain');
assert(!/aspect-ratio|^\s*scale:/m.test(html), 'no aspect-ratio or standalone scale (older classroom iPads)');
assert(!game.includes('—'), 'no em dashes on the game screen');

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


function freshRound(isDifferent = false, vsCpu = false) {
  timers = [];
  STATE.vsCpu = vsCpu;
  STATE.round = 0; STATE.p1 = 0; STATE.p2 = 0;
  STATE.roundWinners = []; STATE.streak = { p: 0, count: 0 };
  STATE.pairs = Array.from({ length: 15 }, () => ({ en: 'cat', jp: 'ねこ', hira: '', isDifferent }));
  STATE.stats = { snaps:{1:0,2:0}, attempts:{1:0,2:0}, correct:{1:0,2:0}, tooFast:{1:0,2:0}, fastest:{1:null,2:null} };
  nextRound();
}
function playRound(p) {        // p snaps and answers correctly
  advance(1500);
  halfEl(p).fire('pointerdown');
  advance(1000);
  yesBtn(p).fire('pointerdown');
  advance(1000);               // next round
}

// Bulbs light in the winner's colour; the current round is marked.
freshRound();
playRound(1);
playRound(2);
assert.deepStrictEqual(STATE.roundWinners.slice(0, 2), [1, 2], 'round winners recorded');
const bulbs = getEl('bulbs').innerHTML;
assert(/^<i class="bulb w1"><\/i><i class="bulb w2"><\/i><i class="bulb now"><\/i>/.test(bulbs), 'bulbs show gold, magenta, then the current round');
assert.strictEqual((bulbs.match(/class="bulb/g) || []).length, 15, '15 bulbs');

// Reaction time and fastest snap are recorded; the snapper gets a speed badge.
freshRound();
advance(1500);
halfEl(1).fire('pointerdown');
assert(/^\d+\.\d\ds!$/.test(getEl('p1-badge').textContent), 'speed badge reads like 0.34s!');
assert(getEl('p1-badge').className.includes('speed'), 'speed badge style');
assert(typeof STATE.stats.fastest[1] === 'number', 'fastest snap stored for the results screen');

// Three in a row shows a streak badge.
freshRound();
playRound(1); playRound(1); playRound(1);
assert.strictEqual(STATE.streak.count, 3);
assert.strictEqual(getEl('p1-badge').textContent, '3 IN A ROW!', 'streak badge at three');

// Toasts face the player they concern: turned for the villain, never in 1-player.
freshRound();
advance(1500);
halfEl(2).fire('pointerdown'); advance(1000); yesBtn(2).fire('pointerdown');
assert.strictEqual(getEl('toast-inner').style.transform, 'rotate(180deg)', "villain's toast faces the villain");

// 1-player: a human touch on Mister Happy's half does nothing.
freshRound(false, true);
timers = timers.filter(() => false);           // silence his own timers for this check
halfEl(2).fire('pointerdown');                  // arming: would be TOO FAST
assert.strictEqual(STATE.p1, 0, "tapping Mister Happy's half can't make him jump the gun");
nextRound(); timers = [];
STATE.phase = 'live'; STATE.liveAt = 0;
halfEl(2).fire('pointerdown');
assert.strictEqual(STATE.phase, 'live', "a human can't snap for Mister Happy");
halfEl(1).fire('pointerdown');
assert.strictEqual(STATE.activePlayer, 1, 'the student can still snap');

console.log('Snap game test passed: host bottom / villain top, bulbs, speed + streak badges, SAME/DIFFERENT, Mister Happy guarded.');
