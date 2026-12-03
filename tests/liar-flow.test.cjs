#!/usr/bin/env node
'use strict';

// Liar Machine pass 1 (Dec 2026): one hand-off, host first, ghost race, and
// no double taps. A tap counts when the finger lands; after each answer the
// buttons lock until the next card is on screen, so a quick second tap can't
// answer the same card twice, skip a card, or answer a card not yet shown.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'liar_machine.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'js', 'liar-machine.js'), 'utf8');
const rules = fs.readFileSync(path.join(root, 'js', 'liar-rules.js'), 'utf8');

// Page: the script lives in files now; the old seven-screen hand-off is gone.
const iRules = html.indexOf('<script src="js/liar-rules.js"></script>');
const iGame = html.indexOf('<script src="js/liar-machine.js"></script>');
assert(iRules > 0 && iRules < iGame, 'rules load before the game');
assert(!/function startDuel|const STORE_KEY/.test(html), 'no game script left inside the page');
['screen-handoff', 'screen-fail', 'screen-readycalc', 'screen-calc'].forEach(id =>
  assert(!html.includes(`id="${id}"`), `${id} is gone`));
assert(html.includes('id="screen-pass"') && html.includes('PASS IT!'), 'one PASS IT! screen');
assert(!/onclick="answer\(|onclick="onAnswer\(/.test(html), 'answers are not click handlers');
assert(!/BELOW 70%|70%未満|70%みまん|ACCURACY COLLAPSED/.test(html + js), 'the 70% rule is gone');
assert(html.includes('id="btn-true"') && html.includes('id="btn-liar"'), 'TRUE and LIAR! buttons');
assert(!/aspect-ratio/.test(html), 'no aspect-ratio (older classroom iPads)');

// Host first; 1-player races the Machine's ghost; records keep the trophy fields.
assert(/beginTurn\(1, STATE\.runs\.p2\)/.test(js) && /beginTurn\(1, null\)/.test(js), 'the device holder always plays first');
assert(/beginTurn\(2, STATE\.runs\.p1\)/.test(js), 'the classmate races the holder\'s ghost');
['totalDuels', 'p1Wins', 'p2Wins', 'draws', 'best', 'recentRuns'].forEach(k => assert(js.includes(k), `record keeps ${k}`));
assert(/timeMs: run\.timeMs, accuracy: LiarRules\.accuracy\(run\)/.test(js), 'recent runs keep timeMs and accuracy for the trophy');
assert(/vsCpu \? CPU_NAME : CLASSMATE_LABEL/.test(js), 'records call the classmate CLASSMATE');

// ── runtime: the answer lock ───────────────────────────────────────────────
function el() {
  const cls = new Set(); const ls = {};
  return {
    style: {}, dataset: {}, textContent: '', innerHTML: '', className: '', disabled: false, offsetWidth: 1,
    classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)), contains: c => cls.has(c) },
    setAttribute() {}, addEventListener: (t, f) => { (ls[t] = ls[t] || []).push(f); },
    fire(t) { const e = { pointerType: 'touch', button: 0, preventDefault() {}, stopPropagation() {} }; (ls[t] || []).forEach(f => f(e)); },
    querySelectorAll: () => [],
  };
}
const els = {}; const get = (id) => (els[id] = els[id] || el());
let now = 0; let timers = [];
const box = {
  document: { getElementById: get, querySelectorAll: () => [], addEventListener: (t, f) => { if (t === 'DOMContentLoaded') box._ready = f; } },
  localStorage: { getItem: () => null, setItem() {} },
  performance: { now: () => now },
  setTimeout: (f, ms) => { timers.push({ at: now + ms, f }); return timers.length; },
  setInterval: () => 1, clearInterval() {}, clearTimeout() {}, console, alert() {}, Math, Date, JSON, String, Number, Array, Object,
};
box.window = box; box.window.PointerEvent = function () {};
vm.createContext(box);
vm.runInContext(rules, box);
vm.runInContext(js + '\n;this.__api = { STATE, onAnswer, showCard };', box);
box._ready();
const { STATE } = box.__api;
const advance = (ms) => { const end = now + ms; timers.sort((a, b) => a.at - b.at); while (timers.length && timers[0].at <= end) { const t = timers.shift(); now = t.at; t.f(); timers.sort((a, b) => a.at - b.at); } now = end; };

STATE.deck = Array.from({ length: 18 }, (_, i) => ({ en: 'w' + i, jp: 'j' + i, hira: '', isLiar: i % 2 === 1 }));
STATE.run = box.LiarRules.newRun('HANA');
STATE.current = 1; STATE.startTime = 0; STATE.cardIndex = 0;
box.__api.showCard();
// card 0 is true: tap TRUE twice, fast
get('btn-true').fire('pointerdown');
get('btn-true').fire('pointerdown');
assert.strictEqual(STATE.run.answered, 1, 'a quick second tap is ignored');
assert.strictEqual(STATE.cardIndex, 1, 'moved on exactly one card');
get('btn-liar').fire('pointerdown');
assert.strictEqual(STATE.run.answered, 1, 'no answering the next card before it is on screen');
advance(300);
assert.strictEqual(get('disp-en').textContent, 'w1', 'next card shown');
get('btn-liar').fire('pointerdown');   // card 1 is a lie
assert.strictEqual(STATE.run.caught, 1, 'lie caught');
advance(300);
// a mistake: buttons stay locked through the gloat, then one card on
get('btn-liar').fire('pointerdown');   // card 2 is true -> false alarm
get('btn-true').fire('pointerdown');
assert.strictEqual(STATE.run.answered, 3, 'mistake + fast correction counts once');
advance(900);
assert.strictEqual(STATE.cardIndex, 3, 'no skipped card after a mistake');

console.log('Liar flow test passed: one hand-off, host first, ghost race, answer lock (no double taps or skipped cards).');
