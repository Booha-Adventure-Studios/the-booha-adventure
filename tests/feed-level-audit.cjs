#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const engineSource = fs.readFileSync(path.join(ROOT, 'js/feed_booha_1.js'), 'utf8');
const htmlSource = fs.readFileSync(path.join(ROOT, 'feed_booha.html'), 'utf8');
const cardsSource = fs.readFileSync(path.join(ROOT, 'js/feed-cards.js'), 'utf8');
const context = { window: {}, console };
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/feed-rooms.js'), 'utf8'), context, { filename: 'js/feed-rooms.js' });

const levels = context.window.FEED_BOOHA_LEVELS, rooms = context.window.FEED_ROOMS;
assert.ok(Array.isArray(levels), 'Feed Booha levels must be an array');
assert.strictEqual(levels.length, 30, 'Feed Booha must contain 30 levels');
assert.match(engineSource, /function getActiveRopes\(\) \{ return state\.ropes\.filter\(r => !r\.cut\); \}/,
  'a ticking clasp must hold its rope until it opens');
assert.match(engineSource, /const MAX_CONTINUES\s*=\s*3/,
  'each chapter must provide three continues');
assert.match(engineSource, /CARDS\.miss\(\{ helpers: state\.continuesLeft/, 'failures must present an explicit choice screen');
assert.match(htmlSource, /id="askCard"/, 'exit and starting over must ask first');
assert.match(cardsSource, /press\('pauseExitBtn', 'tap', \(\) => ask\('exit'/, 'leaving a level asks for confirmation');
assert.match(cardsSource, /press\('startOverBtn', 'tap', \(\) => ask\('startOver'/, 'start from level 1 asks for confirmation');
assert.match(htmlSource, /id="menuBtn"/, 'the rooms must be reachable during play');
assert.match(htmlSource, /How to Play \/ あそびかた/, 'help must be bilingual');
assert.match(htmlSource, /Use Helper/, 'the failure card must explain the helper');

assert.match(engineSource, /SAFETY_CATCH_Y\s*=\s*FLOOR_Y\s*-\s*50/,
  'v8 last-second safety catch should remain narrow');
assert.match(engineSource, /if \(c\.x < STAGE\.view\.left \+ c\.r\)/,
  'candy should bounce off the left screen edge');

levels.forEach((level, index) => {
  assert.strictEqual(level.id, `${rooms[Math.floor(index / 6)].id}-${index % 6 + 1}`, `level ${index + 1}: six levels a room, in order`);
  for (const [kind, W, H] of [['wide', 1200, 800], ['tall', 540, 960]]) {
    const layout = level[kind], label = `level ${index + 1} ${kind}`;
    assert.ok(layout && layout.candy && layout.booha, `${label}: candy and Booha are required`);
    const inside = (thing, edge, what) => assert.ok(thing.x >= edge && thing.x <= W - edge && thing.y >= 26 && thing.y <= H - 60, `${label}: ${what} is out of bounds`);
    inside(layout.candy, layout.giant || 26, 'candy');
    inside(layout.booha, 80, 'Booha');
    assert.strictEqual(level.parCuts, layout.ropes.length, `${label}: parCuts should match the number of ropes`);
    if (layout.booha.behavior === 'horizontal') {
      const { range, speed, x } = layout.booha;
      assert.ok(range && speed <= 3 && x >= range.min && x <= range.max && range.min >= 80 && range.max <= W - 80, `${label}: Booha's walk`);
    }
    layout.ropes.forEach((rope, i) => {
      inside(rope.anchor, 30, `rope ${i + 1}`);
      assert.ok(['normal', 'clasp'].includes(rope.type), `${label}: unknown rope ${rope.type}`);
    });
    layout.objects.forEach((object, i) => {
      inside(object, 40, `object ${i + 1}`);
      assert.ok(['bounce', 'fan', 'pendulum'].includes(object.type), `${label}: unknown object ${object.type}`);
      if (object.type === 'bounce') assert.ok(object.width >= 100, `${label}: jelly is too narrow`);
    });
  }
});

console.log(`Feed Booha level audit passed: ${levels.length} levels`);
