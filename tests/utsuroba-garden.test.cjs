#!/usr/bin/env node
'use strict';

// The world remembers: the gate can be reached, the garden is voiced, and
// restored Drifters and places show it all week.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const world = read('js/utsuroba.js');
const box = { window: {} };
vm.runInNewContext(read('js/utsuroba-data.js'), box);
const DATA = box.window.UTSUROBA_DATA;
const gate = DATA.readingConvergence;

/* The gate was in the start room, where nothing is drawn, so nobody could
   ever reach it or the garden (Aug to Dec 2026). */
assert.notStrictEqual(gate.gateRoom, DATA.startRoom, 'the gate must not be in the start room');
assert.ok(DATA.rooms[gate.gateRoom], 'the gate is in a real room');
assert.ok(!DATA.roomStandingCoords[gate.gateRoom], 'no Drifter stands where the gate is');
const npp = vm.runInNewContext(`(${world.match(/const NPP = (\{[\s\S]*?\n  \});/)[1]})`);
assert.ok(npp[DATA.startRoom].some(exit => exit.to === gate.gateRoom && exit.dir === 'up'), 'one room up from the start, as the player is told');
const at = { x: gate.x * 1536, y: gate.y * 1024 };
for (const exit of npp[gate.gateRoom]) {
  assert.ok(Math.hypot(exit.x - at.x, exit.y - at.y) > 170, `the gate keeps clear of the ${exit.dir} arrow`);
}
// Seen on a wide phone (top and bottom cut) and an upright iPad (sides cut).
assert.ok(at.y > 240 && at.y < 780 && at.x > 460 && at.x < 1070, 'on screen in every shape');

for (const quote of gate.garden.quotes) {
  assert.ok(quote.jp.text && Object.keys(quote.jp.readings).every(kanji => quote.jp.text.includes(kanji)), `${quote.name} has Japanese`);
}
const { markup } = require('../js/utsuroba-garden.js');
const html = markup(gate.garden, gate.garden.quotes.map(q => ({ drifter: { sprite1: 'a.webp' }, name: q.name, en: q.quote, jpHTML: q.jp.text, ring: '#fff' })));
assert.strictEqual((html.match(/class="memory-garden-quote"/g) || []).length, 3);
assert.match(html, /id="memory-garden-done" disabled/, 'the garden is heard before its button works');
const garden = read('js/utsuroba-garden.js');
assert.match(garden, /if \(result === 'heard'\) d\.markHeard\(/);
assert.match(garden, /if \(people\.every\(free\)\) done\.disabled = false;/);

const Rest = require('../js/utsuroba-restored.js');
const poses = new Set();
for (let t = 0; t < Rest.CYCLE_S; t += 0.1) poses.add(Rest.restedPose(t, false).key);
assert.deepStrictEqual([...poses].sort(), ['sprite2', 'spriteReacting']);
assert.strictEqual(Rest.restedPose(3, true).breath, 1, 'reduced motion: no breathing');
assert.strictEqual(Rest.rgb('#ffd966'), '255,217,102');
const between = (from, to) => world.slice(world.indexOf(from), world.indexOf(to, world.indexOf(from)));
assert.match(between('function drawDrifters(', 'function drawPins('), /hasRestoredMemory && !dance && !useImg2 \? Rest\.restedPose/, 'only this week, and never over a quest');
assert.match(between('function showThankYouPanel(', 'DOM BUILD'), /allRequiredEchoesRestoredThisWeek\(\)\) \{\s*afterDrifterScene = /, 'the third memory tells the player where the gate is');
assert.match(between('function closeMemoryGarden(', 'function openMemoryGarden('), /gardenScene\.close\(\);[\s\S]*duckUtsurobaMusic\(false\)/);
assert.match(world, /closeMemoryConvergence\(\); openMemoryGarden\(\);/, 'the gate leads into the garden');

assert.match(world, /orders\[check\.episodeId\] = deal\(check\.choices\);/, 'a wrong clue answer deals the choices again');
assert.match(world, /finalOrder = deal\(convergence\.choices\);\s*finalFeedback/, 'so does the last question');
assert.doesNotMatch(world, /check\.choices\.map\(\(choice, index\) => `<button/, 'the right answer is not simply listed first');

console.log('Utsuroba garden tests passed.');
