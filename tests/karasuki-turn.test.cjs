#!/usr/bin/env node
'use strict';

// The turn-your-device screen (js/karasuki-turn.js): it follows the shape of
// the window, so large iPads held upright get it, and it wakes up before it
// lets go of the world.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const source = read('js/karasuki-turn.js');

function open(width, height, calm) {
  const listeners = {}, timers = new Map(), attrs = {};
  let id = 0;
  const img = { getAttribute: k => attrs[k] || null, setAttribute: (k, v) => { attrs[k] = v; } };
  const made = [];
  const window = {
    innerWidth: width, innerHeight: height,
    matchMedia: () => ({ matches: !!calm }),
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    setTimeout: (fn, ms) => { timers.set(++id, { fn, ms }); return id; },
    clearTimeout: n => timers.delete(n),
    document: {
      head: { appendChild() {} }, body: { appendChild() {} },
      createElement: tag => { const el = { tag, className: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, querySelector: () => img }; made.push(el); return el; },
    },
  };
  vm.runInNewContext(source, { window });
  let room = 'room_03.webp';
  const turn = window.KarasukiTurn.start({ picture: () => room });
  const el = made.find(e => e.id === 'rotate-overlay');
  return {
    turn, el, timers, attrs, setRoom: r => { room = r; },
    resize(w, h) { window.innerWidth = w; window.innerHeight = h; listeners.resize.forEach(fn => fn()); },
    finish() { const all = [...timers.values()]; timers.clear(); all.forEach(t => t.fn()); return all.map(t => t.ms); },
  };
}

for (const [w, h] of [[320, 568], [390, 844], [768, 1024], [1024, 1366], [1032, 1376]]) {
  const p = open(w, h);
  assert.strictEqual(p.turn.isAsleep(), true, `${w}x${h} upright must be asked to turn`);
  assert.strictEqual(p.attrs.src, 'room_03.webp', 'it shows the room the player is in');
  p.resize(h, w);
  assert.strictEqual(p.el.className, 'is-waking', 'turning wakes it instead of cutting it off');
  assert.ok(p.turn.isOpen() && !p.turn.isAsleep(), 'the world is drawn again while it wakes');
  assert.deepStrictEqual(p.finish(), [1650]);
  assert.strictEqual(p.turn.isOpen(), false, 'then it is gone');
}

const wide = open(844, 390);
assert.strictEqual(wide.turn.isOpen(), false, 'landscape never sees it');
wide.setRoom('room_08.webp');
wide.resize(390, 844);
assert.ok(wide.turn.isAsleep(), 'turning upright during play brings it back');
assert.strictEqual(wide.attrs.src, 'room_08.webp', 'with the room the player walked to');
wide.resize(844, 390);
wide.resize(390, 844);
assert.strictEqual(wide.timers.size, 0, 'turning back halfway cancels the waking');
assert.ok(wide.turn.isAsleep());
wide.resize(400, 844);
assert.ok(wide.turn.isAsleep(), 'a browser bar moving changes nothing');

const calm = open(390, 844, true);
calm.resize(844, 390);
assert.deepStrictEqual(calm.finish(), [350], 'reduced motion gets a short fade');

assert.match(source, /森<rt>もり<\/rt>/, 'the Japanese line keeps its furigana');
assert.match(source, /prefers-reduced-motion:reduce/);

const page = read('karasuki.html');
const at = file => page.indexOf(`<script src="js/${file}"></script>`);
assert.ok(at('karasuki-turn.js') > 0 && at('karasuki-turn.js') < at('karasuki.js'), 'it loads before js/karasuki.js');
const world = read('js/karasuki.js');
assert.ok(!/max-width:1023px\)\{#rotate-overlay/.test(world), 'the old width rule is gone');
assert.match(world, /function staticFrameOverlayOpen\(\) \{\s*return \(turn && turn\.isAsleep\(\)\)/, 'the covered world is not drawn');
assert.match(world, /if \(turn && turn\.isOpen\(\)\) \{ window\.setTimeout\(\(\) => maybeShowOddityPopup\(tries\), 800\); return; \}/, 'the oddity clue waits for the turn');

console.log('Karasuki turn-your-device screen passed: every upright size, waking, turning back, and the world underneath.');
