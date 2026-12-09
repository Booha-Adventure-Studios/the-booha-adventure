#!/usr/bin/env node
'use strict';

// Talk Time mash guard (Dec 2026). Talk Time is not on game.html, so
// "Booha is angry" never sees it; it keeps its own tap guard:
//   8 taps inside 2 s is mashing: a 3 s "ゆっくりね" pause (buttons dim,
//   sound stops); slips wait 0.5 s between taps, あ 0.3 s; Next, Back and
//   the other screen changes share a 0.45 s lock (no double-tap skipping
//   the optional feeling step); a voice button ignores taps while its own
//   clip plays; the ✕ always works. Also: the step footer's dark fade sits
//   at the screen's bottom edge (no band partway down a tall screen).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'js/talk-time.js'), 'utf8');
const ctx = { window: {}, URL, console, setTimeout, clearTimeout };
vm.createContext(ctx);
vm.runInContext(SRC, ctx, { filename: 'js/talk-time.js' });
const { makeTapGuard, TAP } = ctx.window.BoohaTalkTime._guard;

assert.deepStrictEqual({ ...TAP }, { mashTaps: 8, mashWindowMs: 2000, calmMs: 3000, slipMs: 500, meanMs: 300, navMs: 450 });

const clock = { t: 1000 };
const fresh = () => { clock.t = 1000; return makeTapGuard(() => clock.t); };

// A slip waits half a second between taps.
let g = fresh();
assert.strictEqual(g.tap('slip:a', TAP.slipMs), 'ok');
clock.t += 200;
assert.strictEqual(g.tap('slip:a', TAP.slipMs), 'wait', 'a second tap on the same slip within 0.5 s waits');
assert.strictEqual(g.tap('slip:b', TAP.slipMs), 'ok', 'another slip is free');
clock.t += 600;
assert.strictEqual(g.tap('slip:a', TAP.slipMs), 'ok');

// Next and Back share one lock: a double tap on Next moves one step.
g = fresh();
assert.strictEqual(g.tap('nav', TAP.navMs), 'ok');
clock.t += 120;
assert.strictEqual(g.tap('nav', TAP.navMs), 'wait', 'a double tap on Next is one step');
clock.t += 400;
assert.strictEqual(g.tap('nav', TAP.navMs), 'ok');

// Honest pace never pauses: 7 taps in 2 s, and a tap every 300 ms for a minute.
g = fresh();
for (let i = 0; i < 7; i++) { assert.notStrictEqual(g.tap(`slip:${i}`, TAP.slipMs), 'mash'); clock.t += 280; }
g = fresh();
for (let i = 0; i < 200; i++) { assert.notStrictEqual(g.tap(`slip:${i % 5}`, TAP.slipMs), 'mash', `tap ${i}`); clock.t += 300; }

// Mashing: the 8th tap inside 2 s starts the pause; taps during it do nothing.
g = fresh();
const results = [];
for (let i = 0; i < 8; i++) { results.push(g.tap('slip:a', TAP.slipMs)); clock.t += 100; }
assert.strictEqual(results[7], 'mash', '8 taps in under 2 s is mashing');
assert.deepStrictEqual(results.slice(1, 5), ['wait', 'wait', 'wait', 'wait'], 'taps that had to wait still count toward mashing');
assert.strictEqual(g.calming(), true);
assert.strictEqual(g.tap('nav', TAP.navMs), 'calm', 'nothing works during the pause');
clock.t += 1500;
assert.strictEqual(g.tap('say', 0), 'calm');
clock.t += 1500;
assert.strictEqual(g.calming(), false, 'the pause lasts 3 s');
assert.strictEqual(g.tap('nav', TAP.navMs), 'ok', 'then everything works again');

// Wiring: every button but ✕ goes through the guard.
const clicks = SRC.match(/addEventListener\('click', [^\n]*/g);
const unguarded = clicks.filter((l) => !/guarded\(/.test(l));
assert.deepStrictEqual(unguarded, ["addEventListener('click', (e) => { if (e && e.target === pop) closePopup(); });", "addEventListener('click', close);", "addEventListener('click', open);"],
  'only ✕, a tap outside a popup (closing it) and the entry button skip the guard');
assert.match(SRC, /btn\.addEventListener\('click', guarded\('nav', TAP\.navMs, \(\) => pick\(btn\.dataset\.group\)\)\)/, 'tiles open with the screen lock');
assert.match(SRC, /guarded\(`slip:\$\{el\.dataset\.id\}`, TAP\.slipMs, \(\) => choose\(el\.dataset\.id\)\)/);
assert.match(SRC, /b\.querySelector\('\.tt-next'\)\.addEventListener\('click', guarded\('nav', TAP\.navMs, next\)\)/);
assert.match(SRC, /guarded\('play', 0, \(\) => \{ if \(!seqBusy\) playNews\(false, true\); \}\)/, 'Listen to it all ignores taps while the page is read');
assert.match(SRC, /if \(clip && playingId && playingId === \(clip\.id \|\| String\(clip\)\) && !seqBusy\) return;/, 'a voice button ignores taps on its own playing clip');
assert.match(SRC, /function sfx\(name\) \{\n    if \(guard\.calming\(\)\) return;/, 'no sound effects during the pause');
assert.match(SRC, /function calmDown\(\) \{[\s\S]{0,80}cancelPlayback\(\);/, 'the pause stops the voice');
assert.match(SRC, /guard = makeTapGuard\(\(\) => Date\.now\(\)\);\n    rootEl = document\.createElement/, 'each opening starts with a fresh guard');
assert.match(SRC, /if \(!was && !counted\.includes\(id\)\) \{ counted\.push\(id\); recordEdit\(\); \}/, 'only the first pick of a slip is practice');

// The background band: the body fills the screen and the foot sits at its bottom.
assert.match(SRC, /\.tt-body\{display:flex;flex-direction:column;align-items:center;width:100%;flex:1 0 auto;\}/);
assert.match(SRC, /\.tt-foot\{position:sticky;[^}]*margin-top:auto;/);
assert.match(SRC, /\.tt-root\.tt-calm \.tt-body\{opacity:\.35;[^}]*pointer-events:none;/, 'buttons cannot be pressed during the pause');

console.log('Talk Time guard passed: slips wait 0.5 s, screen changes lock 0.45 s, 8 taps in 2 s starts a 3 s pause, honest pace never pauses, playing clips ignore re-taps, picks count once, the ✕ always works, no background band.');
