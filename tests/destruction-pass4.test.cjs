#!/usr/bin/env node
'use strict';
// Booha Destruction pass 4: one tap in the air sets off a ghost's trick, and
// each of the first five leaves in its own way. Played in the real engine.

const { open, read, assert } = require('./helpers/destruction-player.cjs');

const FIVE = ['booha', 'heavy', 'rock', 'ice', 'fire'];
const store = () => ({ pageState: {}, unlocks: {}, scores: {} });
const block = (x, y, w, h, more) => Object.assign({ x, y, w, h, material: 'wood', hp: 1, maxHp: 1, vx: 0, vy: 0, traits: [], resist: {}, burns: 0, shake: 0, hitFlash: 0, compressY: 0 }, more);
// A small tower of our own instead of the level's.
function field(g, blocks, hand) {
  g.loadRound(3); g.gs.blocks = blocks; g.gs.totalBlocks = blocks.length;
  g.bst.stocks = g.ROSTER.map(r => hand.filter(id => id === r.id).length);
  g.startRound();
}
const far = () => block(1240, 620, 30, 40, { hp: 9, maxHp: 9 });      // keeps the round open
const fly = (g, who, x, y, vx, vy) => { g.release(who, 0.3); Object.assign(g.gs.booha, { x, y, vx, vy, trailTimer: 9 }); g.gs.timeScale = 1; g.gs.tapHint = false; };

// 1) One tap, and only in the air.
let g = open(store(), 11);
for (const who of FIVE) {
  field(g, [far()], [who, who]);
  g.release(who, 0.5); g.tap(); assert.ok(!g.gs.booha.tapped, `${who}: too soon, still at the sling`);
  g.wait(0.25); g.tap(); assert.ok(g.gs.booha.tapped, `${who} is tapped`);
  assert.ok(!g.tricks.tap(g.gs.booha), 'no second tap');
}
field(g, [far()], ['princess', 'booha']); g.release('princess', 0.5); g.wait(0.3); g.tap();
assert.ok(!g.gs.booha.tapped, 'the other five wait for the next pass');
field(g, [far()], ['booha', 'booha']); fly(g, 'booha', 500, 602, 3, 0); g.tap(); assert.ok(!g.gs.booha.tapped, 'not while rolling');

// 2) BOO throws what is near, up and away, and leaves the rest alone.
const left = block(560, 620, 40, 40), right = block(660, 620, 40, 40, { hp: 2, maxHp: 2, material: 'stone' }), away = block(900, 620, 40, 40);
field(g, [left, right, away, far()], ['booha', 'booha']);
fly(g, 'booha', 610, 560, 0, 0); g.tap();
assert.ok(left.vx < 0 && right.vx > 0 && left.vy < 0 && right.falling); assert.ok(!away.falling);
g.wait(1.6); assert.ok(left.broken, 'a thrown block breaks when it lands'); assert.ok(!right.broken && right.hp === 1, 'stone cracks'); assert.ok(!away.broken);
assert.ok(right.x > 670 && !right.falling);

// 3) Heavy drops straight down, through a column.
let column = [0, 1, 2, 3].map(i => block(800, 620 - i * 40, 60, 40));
field(g, [...column, far()], ['heavy', 'heavy']); fly(g, 'heavy', 800, 300, 12, -4); g.tap(); g.wait(1);
assert.ok(column.every(b => b.broken), 'the whole column'); assert.ok(Math.abs(g.gs.booha.x - 800) < 40, 'straight down');

// 4) Rock drills in a line through four blocks, not five; Yellow would bounce.
const row = () => [0, 1, 2, 3, 4].map(i => block(600 + i * 80, 420, 40, 400, { material: 'stone', hp: 2, maxHp: 2 }));
let wall = row(); field(g, [...wall, far()], ['rock', 'rock']); fly(g, 'rock', 560, 420, 14, 0); g.tap(); g.wait(1.2);
assert.strictEqual(wall.filter(b => b.broken).length, 4);
wall = row(); field(g, [...wall, far()], ['booha', 'booha']); fly(g, 'booha', 500, 420, 14, 0); g.wait(1.2);
assert.strictEqual(wall.filter(b => b.broken).length, 0);

// 5) Ice makes a lump that hangs together until something hits it, even the next ghost.
const lump = [block(700, 620, 50, 40), block(700, 580, 50, 40), block(750, 600, 40, 80, { material: 'stone', hp: 2, maxHp: 2 })], proof = block(650, 620, 40, 40, { traits: ['iceproof'] });
field(g, [...lump, proof, far()], ['ice', 'booha', 'booha']); fly(g, 'ice', 700, 505, 0, -13); g.tap();
assert.ok(lump.every(b => b.clump)); assert.ok(!proof.clump, 'iceproof stays dry');
g.gs.booha.x = 400; g.gs.booha.vx = 0; g.wait(3.5);
assert.ok(lump.every(b => !b.broken && b.clump), 'it waits'); assert.ok(!g.gs.booha.launched, 'and the next ghost is ready');
fly(g, 'booha', 640, 560, 12, 0); g.wait(0.3); assert.ok(lump.every(b => b.broken), 'one hit, all of it');

// 6) Fire sticks and climbs, block to block, and goes round fireproof ones.
column = [0, 1, 2, 3, 4].map(i => block(700, 620 - i * 40, 50, 40)); const safe = block(752, 620, 50, 40, { traits: ['fireproof'] });
field(g, [...column, safe, far()], ['fire', 'fire']); fly(g, 'fire', 620, 615, 10, -1); g.gs.booha.y = 590; g.tap(); g.wait(0.2);
assert.ok(g.gs.booha.stuck, 'he holds on'); g.wait(3); assert.ok(column.every(b => b.broken), 'all the way up'); assert.ok(!safe.broken);

// 7) A well-timed tap is worth far more than mashing.
for (const who of FIVE) {
  let none = 0, mash = 0, best = 0;
  for (let level = 0; level < 30; level += 5) for (let a = 0; a < 5; a++) {
    const play = tapAt => { g.loadRound(level); g.bst.stocks = g.ROSTER.map(() => 1); g.startRound(); return g.shoot(who, 0.08 + a * 0.13, 1, tapAt).broke; };
    none += play(0); mash += play(4); best += Math.max(...[10, 16, 22, 28, 34, 40].map(play));
  }
  assert.ok(best > none * 1.4 && best > mash * 1.4, `${who}: best ${best}, no tap ${none}, mashed ${mash}`);
}

// 8) Five different exits, then the next ghost.
for (const who of FIVE) {
  field(g, [far()], [who, who]); fly(g, who, 600, 600, 0, 0);
  const looks = new Set(); let gone = 0;
  for (let i = 0; i < 240 && g.gs.booha.launched; i++) { g.step(); const b = g.gs.booha; if (b.leaving && b.look) looks.add(Object.keys(b.look).sort().join() + (b.look.sink ? 'sink' : '')); if (b.leaving) gone++; }
  assert.ok(looks.size && gone > 25 && gone < 60, `${who} leaves in style (${gone} steps)`); assert.ok(!g.gs.booha.launched, 'next one');
}

// 9) TAP! shows until two tricks are tapped, then once for each new ghost.
const s = store(); g = open(s, 5); g.save.meet(g.ROSTER.map(r => r.id));
const hinted = who => { field(g, [far()], [who, who]); g.release(who, 0.5); return g.gs.tapHint; };
assert.ok(hinted('booha')); g.wait(0.6); g.tap(); assert.ok(!g.gs.tapHint && g.gs.booha.tapped);
assert.ok(hinted('booha')); g.wait(0.6); g.tap();
assert.ok(!hinted('booha'), 'twice is enough'); assert.ok(hinted('heavy'), 'a new trick'); assert.ok(!hinted('heavy'));
assert.strictEqual(s.pageState.booha_destruction.taps.done, 2);
g = open(s, 5); assert.ok(!hinted('booha'), 'remembered next time');
g = open(store(), 5); g.save.meet(['booha']); assert.deepStrictEqual([1, 2, 3, 4, 5, 6].map(() => hinted('booha')), [true, true, true, true, false, false], 'never for ever');

assert.match(read('booha_destruction.html'), /destruction-tricks\.js"><\/script>\s*<script src="\.\/js\/destruction_1\.js/);
console.log('Booha Destruction pass 4 test passed: five tap tricks, five exits and the TAP! hint');
