#!/usr/bin/env node
'use strict';

// Button-mash guards for the two games game-angry.js leaves alone (it never
// counts Booha's keyboard or drawing pads):
//   Echo: the box holds the answer plus 2 slips (more keys buzz), 8 letters
//     inside 1 s trips "Booha is angry", a held-down key types once and its
//     repeats count toward mashing.
//   Vowel Pop: one letter's worth of strokes and ink; going past it is a
//     scribble (pad cleared, no try used), scribbles never bring the vowel
//     buttons, and a second scribble on a card is a miss.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const fnOf = (src, name) => {
  const start = src.search(new RegExp(`function ${name}\\(`));
  assert.ok(start >= 0, `${name} exists`);
  const open = src.indexOf('{', src.indexOf(')', start));
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(start, i + 1);
  }
  throw new Error(`unterminated ${name}`);
};
const constOf = (src, name) => {
  const m = src.match(new RegExp(`const ${name} = [^;]+;`));
  assert.ok(m, `${name} is set`);
  return m[0];
};

// ── Echo ─────────────────────────────────────────────────────────────────
const ECHO = read('games/echo.js');
function echoGame(answer) {
  const clock = { t: 10000 };
  const ctx = {
    clock, trips: [], buzzes: 0,
    order: [{ en: answer }], idx: 0, typed: '', restartWord: false, done: false,
    Date: { now: () => clock.t }, Math, String,
  };
  ctx.window = { BoohaAngry: { trip: why => { ctx.trips.push(why); } } };
  vm.createContext(ctx);
  vm.runInContext(`
    ${constOf(ECHO, 'MAX_TYPED')}
    ${constOf(ECHO, 'ROOM_EXTRA')}
    ${constOf(ECHO, 'KEY_MASH')}
    const keyTimes = [];
    function fullBuzz() { buzzes++; }
    function showTyped() {}
    function stillMotion() { return true; }
    function submit() {}
    ${fnOf(ECHO, 'roomFor')}
    ${fnOf(ECHO, 'noteKey')}
    ${fnOf(ECHO, 'onKey')}
    this.onKey = onKey;
  `, ctx);
  const type = (text, gapMs) => text.split('').forEach(k => { ctx.onKey(k); clock.t += gapMs; });
  return { ctx, type };
}
{
  const g = echoGame('cat');
  g.type('catxxxxxxx', 400);                       // slow, so no mashing
  assert.strictEqual(g.ctx.typed, 'catxx', 'the box holds the answer plus 2');
  assert.strictEqual(g.ctx.buzzes, 5, 'every key past that buzzes');
  assert.deepStrictEqual(g.ctx.trips, [], 'slow typing never trips Booha');
  g.ctx.onKey('back');
  assert.strictEqual(g.ctx.typed, 'catx', 'backspace still works when full');
}
{
  const g = echoGame('Where is the rug?');
  g.type('Where is the rug?', 180);                 // a quick, honest typist
  assert.strictEqual(g.ctx.typed, 'Where is the rug?');
  assert.deepStrictEqual(g.ctx.trips, [], 'quick honest typing never trips Booha');
}
{
  const g = echoGame('cat');
  g.type('asdfghjk', 60);                           // 8 letters in under 1 s
  assert.deepStrictEqual(g.ctx.trips.slice(0, 1), ['mashing'], '8 letters inside 1 s is mashing');
}
{
  const g = echoGame('cat');
  g.ctx.restartWord = true; g.ctx.typed = 'catxx';  // after a wrong try the next letter starts again
  g.ctx.onKey('c');
  assert.strictEqual(g.ctx.typed, 'c', 'a full wrong try is still replaced by the next letter');
}
// A held-down physical key types once; its repeats only count toward mashing.
{
  const kd = ECHO.slice(ECHO.indexOf("document.addEventListener('keydown'"));
  assert.match(kd.slice(0, 600), /if \(e\.repeat && k !== 'back'\) \{ if \(k !== 'ok'\) noteKey\(\); return; \}\s*keys\.tap\(k\);/);
}
assert.match(ECHO, /\.ec-input\.is-full\{animation:ecShake/, 'a full box shakes');
assert.match(ECHO, /\.ec-input\.is-drop \.ec-tile,\.ec-input\.is-full\{animation:none !important\}/, 'reduced motion: no shake');

// ── Vowel Pop ────────────────────────────────────────────────────────────
const VP = read('games/vowel-pop.js');
assert.match(VP, /const MAX_STROKES = 4;/, 'four strokes: the most any vowel template uses');
assert.match(VP, /const INK_PER_WIDTH = 3\.5;/);
// Every template letter fits the stroke and ink budget. Templates are drawn
// in a box one letter tall; a letter is at most as tall as the pad, and the
// pad is at least 1.25× as wide as it is tall (5:4), so the budget is at
// least 3.5 × 1.25 = 4.375 letter heights. A wobbly hand adds 40%.
const vpCtx = { window: {}, console };
vpCtx.window.window = vpCtx.window;
vm.createContext(vpCtx);
vm.runInContext(VP, vpCtx, { filename: 'games/vowel-pop.js' });
setTimeout(() => {
  const ctx = { T: vpCtx.window.VowelPopLogic.TEMPLATE_STROKES };
  const len = st => st.reduce((a, s) => a + s.slice(1).reduce((b, p, i) => b + Math.hypot(p.x - s[i].x, p.y - s[i].y), 0), 0);
  Object.keys(ctx.T).forEach(letter => ctx.T[letter].forEach(st => {
    assert.ok(st.length <= 4, `${letter}: ${st.length} strokes fit`);
    assert.ok(len(st) * 1.4 < 3.5 * 1.25, `${letter}: ink ${len(st).toFixed(2)} (wobbly ×1.4) fits`);
  }));
  console.log('Mash guards passed: Echo holds the answer + 2 (more keys buzz), 8 letters in 1 s or a held key trips Booha; Vowel Pop allows one letter of strokes and ink, scribbles never bring the vowel buttons, and a second scribble on a card is a miss.');
}, 0);
// Pointer wiring: the stroke limit is checked before a stroke starts, ink is
// added up as it is drawn, and going past either is a scribble.
{
  const down = VP.slice(VP.indexOf("pad.addEventListener('pointerdown'"), VP.indexOf("pad.addEventListener('pointermove'"));
  assert.match(down, /if \(!canDraw\(\)\) return;\s*e\.preventDefault\(\);\s*if \(strokes\.length >= MAX_STROKES\) \{ scribble\(\); return; \}/);
  const move = VP.slice(VP.indexOf("pad.addEventListener('pointermove'"), VP.indexOf('function endStroke'));
  assert.match(move, /ink \+= Math\.hypot\(p\.x - last\.x, p\.y - last\.y\);/);
  assert.match(move, /if \(ink > INK_PER_WIDTH \* pad\.getBoundingClientRect\(\)\.width\) scribble\(\);/);
  assert.match(fnOf(VP, 'clearPad'), /ink = 0;/, 'a clear pad has no ink');
  assert.match(fnOf(VP, 'showCard'), /scribbles = 0;/, 'scribbles count per card');
  assert.doesNotMatch(fnOf(VP, 'nextSlot'), /scribbles = 0/, 'not per letter');
}
// scribble(): a warning first, then a miss; never touches the unread count.
{
  const ctx = {
    log: [], fb: { className: '', textContent: '', innerHTML: '' },
    padWrap: { classList: { add() {}, remove() {} }, offsetWidth: 0 },
    cardEl: { classList: { add() {}, remove() {} }, offsetWidth: 0 },
    slotEl: () => ({ classList: { add() {}, remove() {} }, textContent: '' }),
    rounds: [{ round: { slots: [{ letter: 'e' }] } }], idx: 0, slot: 0, slotTries: [null],
    drawing: [1], autoTimer: 0, scribbles: 0, unread: 0, busy: false, cardMissed: false, perfectRun: 3,
    U: { playSFX: s => ctx.log.push('sfx:' + s) }, POP: { wrong() {} },
    run: { miss: () => ctx.log.push('miss') },
    clearTimeout() {},
  };
  vm.createContext(ctx);
  vm.runInContext(`
    function canDraw() { return !busy; }
    function clearPad() { log.push('clear'); }
    function nextSlot() { log.push('next'); }
    function later(fn) { pending = fn; }
    var pending = null;
    ${fnOf(VP, 'scribble')}
    ${fnOf(VP, 'scribbleMiss')}
    this.scribble = scribble;
  `, ctx);
  ctx.scribble();
  assert.strictEqual(ctx.scribbles, 1);
  assert.strictEqual(ctx.drawing, null, 'the ink stops');
  assert.strictEqual(ctx.busy, true, 'the pad rests while it clears');
  assert.match(ctx.fb.textContent, /One letter only!/);
  assert.deepStrictEqual(ctx.log, [], 'the first scribble is a warning: no try, no miss');
  ctx.pending();
  assert.strictEqual(ctx.busy, false); assert.deepStrictEqual(ctx.log, ['clear']);
  ctx.scribble();
  assert.ok(ctx.log.includes('miss') && ctx.log.includes('sfx:fart'), 'the second scribble is a miss');
  assert.strictEqual(ctx.slotTries[0], 0, 'the letter counts as missed');
  assert.match(ctx.fb.innerHTML, /Too messy! It’s <b>e<\/b>/);
  ctx.pending();
  assert.ok(ctx.log.includes('next'), 'and the game moves on');
  assert.strictEqual(ctx.unread, 0, 'scribbles never count toward the vowel buttons');
}
