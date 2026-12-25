#!/usr/bin/env node
'use strict';
// Booha Destruction pass 6: the six kinds of block, their "new block" card, and
// towers where nothing hangs in the air. Played in the real engine.

const { open, read, assert } = require('./helpers/destruction-player.cjs');

const store = () => ({ pageState: {}, unlocks: {}, scores: {} });
let g = open(store(), 11);
const block = (kind, x, y, w, h, more) => Object.assign({ x, y, w, h, material: kind, hp: g.blocks.HITS[kind], maxHp: g.blocks.HITS[kind], vx: 0, vy: 0, traits: [], resist: {}, burns: 0, shake: 0, hitFlash: 0, compressY: 0 }, more);
function field(blocks, hand = ['booha', 'booha']) {
  g.loadRound(3); g.gs.blocks = blocks; g.gs.totalBlocks = blocks.length;
  g.bst.stocks = g.ROSTER.map(r => hand.filter(id => id === r.id).length);
  g.startRound();
}
const far = () => block('bell', 1240, 620, 30, 40, { hp: 9, maxHp: 9 });
const fly = (who, x, y, vx, vy) => { g.release(who, 0.3); Object.assign(g.gs.booha, { x, y, vx, vy, trailTimer: 9 }); g.gs.timeScale = 1; g.gs.tapHint = false; };
const steps = n => { for (let i = 0; i < n; i++) g.step(); };

// 1) Bubble: pops at a slow touch, the ghost keeps going, what it held comes down.
let pop = block('bubble', 700, 600, 60, 80), held = block('cracker', 700, 545, 80, 30);
field([pop, held, far()]); fly('booha', 630, 600, 2, 0); for (let i = 0; i < 12 && !pop.broken; i++) g.step(); assert.ok(pop.broken); assert.ok(g.gs.booha.vx > 1.5, 'straight on'); g.wait(0.8); assert.ok(held.y > 600 || held.broken);

// 2) Jelly: two hits, and off you go, faster than Cracker would send you.
const back = kind => { field([block(kind, 760, 560, 60, 160, { hp: 9, maxHp: 9 }), far()]); fly('booha', 660, 560, 14, 0); steps(8); return -g.gs.booha.vx; };
assert.ok(back('jelly') > back('cracker') * 1.4); assert.ok(back('jelly') < 20, 'but not for ever faster');
const drop = block('jelly', 900, 300, 60, 40); field([drop, far()]); drop.falling = true; g.wait(4); assert.ok(!drop.broken && drop.hp === 2 && Math.abs(drop.y - 620) < 2 && !drop.falling, 'falling only makes it bounce');

// 3) Bell: three hits. 4) Cracker: one.
const bell = block('bell', 760, 560, 60, 160), cracker = block('cracker', 760, 560, 60, 160);
field([bell, far()], ['booha', 'booha', 'booha', 'booha']);
[2, 1, 0].forEach(left => { fly('booha', 660, 560, 16, 0); steps(8); assert.strictEqual(Math.max(0, bell.hp), left); g.wait(5); }); assert.ok(bell.broken);
field([cracker, far()]); fly('booha', 660, 560, 14, 0); steps(8); assert.ok(cracker.broken);

// 5) Whoopee: everything beside it slides away and breaks on landing. Two in a row go off together.
const west = block('cracker', 760, 610, 40, 60), east = block('cracker', 930, 610, 40, 60), out = block('cracker', 540, 610, 40, 60), one = block('whoopee', 845, 618, 80, 44), two = block('whoopee', 845, 574, 80, 44);
field([west, east, out, one, two, far()]); fly('booha', 845, 500, 0, 9); g.wait(2);
assert.ok(one.broken && two.broken && west.broken && east.broken && !out.broken); assert.ok(west.x < 750 && east.x > 940);

// 6) Hiccup: one hit starts it; it jumps, hurts what it lands on, and wears itself out.
const hic = block('hiccup', 800, 585, 80, 50), under = block('bell', 800, 625, 100, 30), above = block('cracker', 800, 545, 60, 30);
field([hic, under, above, far()]); fly('booha', 700, 588, 10, 0); steps(8); assert.ok(hic.hp === 2 && hic.hic > 0);
g.gs.booha.x = 300; let top = 999; for (let i = 0; i < 400 && !hic.broken; i++) { g.step(); top = Math.min(top, hic.y); }
g.wait(1); assert.ok(hic.broken && top < 540, 'up it goes'); assert.ok(under.hp < 3, 'the bell under it felt that'); assert.ok(above.broken || above.y !== 545, 'and the one on top');

// 7) New blocks are introduced once, after new ghosts, and remembered.
const s = store(); g = open(s, 5); g.openLevel(0);
const meets = () => g.seen.filter(x => x[0] === 'meet');
assert.ok(!meets()[0][3]); meets()[0][2](); assert.ok(meets()[1][3], 'then the blocks'); assert.strictEqual(meets()[1][1].map(x => x.id).join(), 'block:cracker,block:bubble');
meets()[1][2](); assert.strictEqual(g.gs.phase, 'play'); g.openLevel(0); assert.strictEqual(meets().length, 2, 'only once');
g = open(s, 5); g.openLevel(0); assert.strictEqual(meets().length, 2 - 2, 'remembered');

// 8) Rooms 1 and 2: real towers. Nothing floats, nothing overlaps, nothing moves before the first shot.
for (let n = 0; n < 12; n++) {
  g.loadRound(n); g.startRound(); const all = g.gs.blocks, start = all.map(b => b.y); assert.ok(all.length >= 14, `level ${n + 1}`);
  all.forEach((a, i) => {
    const feet = a.y + a.h / 2; assert.ok(feet <= 641 && a.x - a.w / 2 > 590 && a.x + a.w / 2 < 1270 && a.y - a.h / 2 > 200, `level ${n + 1} block ${i} is on the stage`);
    assert.ok(feet > 634 || all.some(b => b !== a && Math.abs(b.y - b.h / 2 - feet) < 2 && Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2) >= Math.min(a.w, b.w) * 0.42), `level ${n + 1} block ${i} stands on something`);
    all.forEach((b, j) => { if (j > i) assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 - 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2 - 2, `level ${n + 1}: ${i} is inside ${j}`); });
  });
  g.wait(1); assert.ok(all.every((b, i) => b.y === start[i]));
}
const kinds = new Set(g.LEVELS.slice(0, 12).flatMap(l => l.blocks.map(b => b.material))); assert.strictEqual(kinds.size, 6);
assert.ok(g.LEVELS.every(l => l.blocks.every(b => g.blocks.HITS[b.material])), 'no unknown kinds');
assert.match(read('booha_destruction.html'), /destruction-blocks\.js[\s\S]*destruction_levels_1\.js[\s\S]*destruction-towers\.js[\s\S]*destruction-rooms\.js/);
console.log('Booha Destruction pass 6 test passed: six kinds of block and twelve towers that stand up');
