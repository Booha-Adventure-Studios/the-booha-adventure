#!/usr/bin/env node
'use strict';
// Feed Booha pass 6: jelly, fans and moths, and where older saves go.
// Whether the twelve levels can be won is played in feed-pass3.test.cjs.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const window = {};
const box = { window, Math, Object, Promise, Image: class {}, console };
vm.createContext(box);
for (const f of ['feed-props', 'feed-rooms']) vm.runInContext(read(`js/${f}.js`), box);
const props = window.FeedProps, levels = window.FEED_BOOHA_LEVELS, engine = read('js/feed_booha_1.js');

// Wind: only in front of the fan, in the way it faces.
{
  const fan = { x: 200, y: 400, direction: 'right' };
  assert.ok(props.wind(fan, { x: 400, y: 420 }) > 0);
  for (const at of [{ x: 150, y: 400 }, { x: 400, y: 560 }, { x: 900, y: 400 }]) assert.strictEqual(props.wind(fan, at), 0);
  assert.ok(props.wind({ x: 900, y: 400, direction: 'left' }, { x: 700, y: 400 }) < 0);
}

// Moths: a closed loop from the place in the level list, never off the stage.
for (const level of levels) for (const kind of ['wide', 'tall']) for (const rope of (level[kind] ? level[kind].ropes : [])) {
  if (!rope.moth) continue;
  const at = n => props.mothAt({ home: rope.anchor, moth: rope.moth }, n), wide = kind === 'wide' ? 1200 : 540;
  assert.ok(Math.abs(at(0).x - rope.anchor.x) < 1e-6 && Math.hypot(at(rope.moth.time).x - at(0).x, at(rope.moth.time).y - at(0).y) < 1e-6);
  for (let n = 0; n < rope.moth.time; n++) assert.ok(at(n).x > 60 && at(n).x < wide - 60 && at(n).y > 90, `${level.id} ${kind}: the moth stays in the room`);
}

// Jelly: three bounces, then it is flat. An old pad still gives one.
{
  const body = name => { const at = engine.indexOf(`  function ${name}(`); return engine.slice(at, engine.indexOf('\n  }\n', at) + 5); };
  const drop = pad => {
    const state = { candy: { x: 300, y: 0, vx: 0, vy: 0, r: 26 }, objects: [pad], lastTime: 1, bounceCombo: 0 };
    const quiet = () => new Proxy(function () {}, { get: () => quiet(), apply: () => quiet() });
    const names = { state, Math, navigator: {}, SOUND: quiet(), POP: quiet(), STAGE: quiet() };
    const world = vm.createContext(new Proxy(names, { has: () => true, get: (t, k) => (k in t ? t[k] : k === Symbol.unscopables ? undefined : quiet()) }));
    const run = new Function('world', `with (world) { ${body('sweptBoxHit')} ${body('handleBouncePads')} return handleBouncePads; }`)(world);
    let hits = 0;
    for (let i = 0; i < 900 && !pad.used; i++) {
      const c = state.candy; c.vy += 0.45; c.x += c.vx; c.y += c.vy; const before = pad.hits || 0; run(); if ((pad.hits || 0) > before) hits++;
      if (c.y > 900) break;
    }
    return hits;
  };
  assert.strictEqual(drop({ type: 'bounce', x: 300, y: 500, width: 160, height: 50, bounces: 3 }), 3);
  assert.strictEqual(drop({ type: 'bounce', x: 300, y: 500, width: 80, height: 20 }), 1);
}

// Older saves open the same room again.
{
  const now = window.FEED_LEVEL_NOW, room = i => levels[i].room;
  assert.strictEqual(now(5, 2), 5);
  assert.strictEqual(now(6, 2), 6); assert.strictEqual(room(now(15, 2)), 'pantry');
  assert.strictEqual(now(16, 2), 12); assert.strictEqual(room(now(25, 2)), 'greenhouse');
  assert.strictEqual(now(26, 2), 18); assert.strictEqual(now(45, 2), 29);
  assert.strictEqual(now(17, 3), 17); assert.strictEqual(now(18, 3), 18); assert.strictEqual(room(now(27, 3)), 'clock');
  assert.strictEqual(now(28, 3), 24); assert.strictEqual(now(37, 3), 29);
  assert.strictEqual(now(20, 4), 20, 'a new save stays where it is');
  assert.strictEqual(now(undefined, 1), 0);
}

for (const f of ['jelly', 'fan-still', 'fan-spin', 'moth-open', 'moth-closed']) assert.ok(fs.existsSync(path.join(ROOT, `assets/feed/${f}.webp`)), f);
assert.ok(read('feed_booha.html').indexOf('feed-props.js') < read('feed_booha.html').indexOf('feed_booha_1.js'));

console.log('Feed Booha pass 6 test passed: jelly, fans, moths and older saves');
