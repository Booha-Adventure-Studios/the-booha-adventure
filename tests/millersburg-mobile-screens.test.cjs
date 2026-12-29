#!/usr/bin/env node
'use strict';

// Millersburg on phones (Dec 2026).
// 1. A fight keeps the arena it started with. Turning the device mid-fight
//    holds the fight and asks the student to turn it back.
// 2. The quiz, power and result screens scroll when they are taller than the
//    screen, and the button row stays in reach.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const js = read('js/millersburg.js');
const css = read('theme/millersburg.css');
const page = read('millersburg.html');
const slice = (from, to) => js.slice(js.indexOf(from), js.indexOf(to, js.indexOf(from)));

// Run the real functions against a small fake page.
function rig({ touch = true, wide = true } = {}) {
  const els = {};
  const el = id => els[id] || (els[id] = { hidden: true, textContent: '', classList: { toggle() {} } });
  const window = { innerWidth: 844, innerHeight: 390, BoohaTurn: { face: (e, way) => { e.way = way; } }, matchMedia: q => ({ matches: q.includes('coarse') && touch }) };
  const document = { hidden: false, body: { dataset: { screen: 'fight' } } };
  const world = wide ? { width: 900, height: 600 } : { width: 600, height: 900 };
  const src = `let raf = 0, last = 5, pointer = {}; const keys = new Set(['ArrowUp']);
    const horde = { state: { world } };
    const loop = () => {}; const requestAnimationFrame = () => 7;
    const stopLoop = () => { raf = 0; };
    ${slice('function turnedAway()', 'function startFight()')}
    return { checkTurn, resumeLoop, running: () => raf !== 0, pointer: () => pointer };`;
  const api = new Function('$', 'window', 'document', 'world', src)(el, window, document, world);
  const turn = portrait => { window.innerWidth = portrait ? 390 : 844; window.innerHeight = portrait ? 844 : 390; api.checkTurn(); };
  return { api, els, document, turn };
}

{
  const r = rig();
  r.turn(false);
  assert(r.api.running() && r.els['mb-turn'].hidden, 'a wide fight on a sideways phone just plays');
  r.turn(true);
  assert(!r.api.running() && !r.els['mb-turn'].hidden, 'turned upright: held, with the prompt');
  assert.strictEqual(r.els['mb-turn'].way, 'side');
  assert.strictEqual(r.api.pointer(), null, 'the finger is let go');
  r.api.resumeLoop();
  assert(!r.api.running(), 'nothing restarts the fight while it is turned');
  r.document.hidden = true;
  r.turn(false);
  assert(!r.api.running(), 'a hidden page stays held');
  r.document.hidden = false;
  r.turn(false);
  assert(r.api.running() && r.els['mb-turn'].hidden, 'turned back: plays on');
}
{
  const r = rig({ wide: false });
  r.turn(true);
  assert(r.api.running(), 'a fight started upright plays upright');
  r.turn(false);
  assert(!r.api.running(), 'and is held when turned sideways');
  assert.strictEqual(r.els['mb-turn'].way, 'up');
}
{
  const r = rig({ touch: false });
  r.turn(true);
  assert(r.api.running() && r.els['mb-turn'].hidden, 'a computer window is never held');
}

assert(page.includes('id="mb-turn"'), 'the prompt is on the page');
assert.match(css, /\.mb-center \{[^}]*overflow-y: auto/, 'power and result screens scroll');
assert.match(css, /\.mb-quiz \{[^}]*overflow-y: auto/, 'the quiz scrolls');
assert.match(css, /#mb-power \.mb-row, #mb-result \.mb-row \{[^}]*position: sticky/, 'the buttons stay in reach');

console.log('PASS: Millersburg phone screens (turn prompt, scrolling, buttons in reach).');
