#!/usr/bin/env node
'use strict';
// Booha Destruction pass 5: the tap tricks and exits of Princess, Rainbow,
// Nightmare, Monster and Ultimate. Played in the real engine.

const { open, read, assert } = require('./helpers/destruction-player.cjs');

const FIVE = ['princess', 'rainbow', 'nightmare', 'monster', 'ultimate'];
const store = () => ({ pageState: {}, unlocks: {}, scores: {} });
const block = (x, y, w, h, more) => Object.assign({ x, y, w, h, material: 'wood', hp: 1, maxHp: 1, vx: 0, vy: 0, traits: [], resist: {}, burns: 0, shake: 0, hitFlash: 0, compressY: 0 }, more);
function field(g, blocks, hand) {
  g.loadRound(3); g.gs.blocks = blocks; g.gs.totalBlocks = blocks.length;
  g.bst.stocks = g.ROSTER.map(r => hand.filter(id => id === r.id).length);
  g.startRound();
}
const far = () => block(1240, 620, 30, 40, { hp: 9, maxHp: 9 });
const fly = (g, who, x, y, vx, vy) => { g.release(who, 0.3); Object.assign(g.gs.booha, { x, y, vx, vy, trailTimer: 9 }); g.gs.timeScale = 1; g.gs.tapHint = false; };
const steps = (g, n) => { for (let i = 0; i < n; i++) g.step(); };
let g = open(store(), 11);

// 1) Princess: three of them, only when tapped, spread out.
field(g, [far()], ['princess', 'princess']); fly(g, 'princess', 400, 300, 14, 0); g.tap();
assert.strictEqual(g.gs.minis.length, 2); steps(g, 12);
const [up, down] = g.gs.minis; assert.ok(up.y < g.gs.booha.y - 30 && down.y > g.gs.booha.y + 30, 'one above, one below');
field(g, [block(700, 560, 200, 160, { hp: 9, maxHp: 9 }), far()], ['princess', 'princess']); fly(g, 'princess', 600, 560, 14, 0); steps(g, 10); assert.strictEqual(g.gs.minis.length, 0, 'not by herself');

// 2) Rainbow: near blocks float up in bubbles, then pop. Proof ones and far ones stay.
const stone = block(600, 620, 60, 40, { material: 'stone', hp: 3, maxHp: 3 }), proof = block(680, 620, 50, 40, { traits: ['convertimmune'] }), away = block(900, 620, 50, 40);
field(g, [stone, proof, away, far()], ['rainbow', 'rainbow']); fly(g, 'rainbow', 620, 540, 0, 0); g.tap();
assert.ok(stone.bubble && !proof.bubble && !away.bubble); g.gs.booha.x = 300; steps(g, 30);
assert.ok(stone.y < 610 && !stone.broken, 'floating'); g.wait(1); assert.ok(stone.broken && !proof.broken && !away.broken);
// A bubble under a tower: what stood on it comes down.
const low = block(600, 620, 60, 40), top = block(600, 560, 60, 80, { traits: ['convertimmune'], hp: 9, maxHp: 9 });
field(g, [low, top, far()], ['rainbow', 'rainbow']); g.tricks.bubble(low); g.release('rainbow', 1.3); g.wait(1.2);
assert.ok(low.broken && top.y > 575 && !top.falling, 'the tower drops');

// 3) Nightmare: gone after one tap, back after two, from the other side.
const front = block(600, 600, 40, 80), behind = block(720, 600, 40, 80, { material: 'stone', hp: 2, maxHp: 2 });
field(g, [front, behind, far()], ['nightmare', 'nightmare']); fly(g, 'nightmare', 520, 560, 24, 0); g.tap();
assert.ok(g.gs.booha.gone); g.tap(); assert.ok(g.gs.booha.gone, 'too quick for the second');
for (let i = 0; i < 70 && g.gs.booha.x < 790; i++) g.step();
assert.ok(!front.broken && !behind.broken && g.gs.booha.x >= 790, 'straight through');
g.gs.booha.y = 585; g.tap(); assert.ok(!g.gs.booha.gone && g.gs.booha.vx < 0, 'and back again'); g.wait(0.4);
assert.ok(behind.broken && front.broken); assert.ok(!g.tricks.tap(g.gs.booha), 'no third tap');
field(g, [front, far()].map(b => Object.assign(b, { broken: false })), ['nightmare', 'nightmare']); fly(g, 'nightmare', 500, 300, 10, 0); g.tap(); g.wait(2.5);
assert.ok(!g.gs.booha || !g.gs.booha.gone, 'he never stays away');

// 4) Monster: five bites, any material, bigger each time; then the burp.
const row = [0, 1, 2, 3, 4, 5].map(i => block(560 + i * 44, 400, 36, 420, { material: 'stone', hp: 3, maxHp: 3 }));
field(g, [...row, far()], ['monster', 'monster']); fly(g, 'monster', 500, 420, 17, 0); g.tap(); const thin = g.gs.booha.radius; g.wait(0.5);
const eaten = row.filter(b => b.eaten).length; assert.ok(eaten >= 3 && eaten <= 5, `${eaten} bites`); assert.ok(g.gs.booha.radius > thin * 1.3);
let bits = 0; for (let i = 0; i < 600 && g.gs.booha && g.gs.booha.launched; i++) { g.step(); bits = Math.max(bits, g.gs.damageConfetti.length); }
assert.ok(bits > 5, 'he burps the pieces out');

// 5) Ultimate: pulls in, then BOOM; without a tap a smaller one where he hits.
const ring = [[560, 620], [640, 620], [760, 620], [700, 480], [540, 520]].map(([x, y]) => block(x, y, 40, 40, { material: 'stone', hp: 3, maxHp: 3 })), out = block(1000, 620, 40, 40, { hp: 9, maxHp: 9 });
field(g, [...ring, out, far()], ['ultimate', 'ultimate']); fly(g, 'ultimate', 660, 540, 9, 0); g.tap(); const x = ring[4].x; steps(g, 30);
assert.ok(ring[4].x > x + 20 && ring.every(b => !b.broken), 'closer and closer'); g.wait(1); assert.ok(ring.every(b => b.broken) && !out.broken, 'BOOM, though bits fly further');
assert.ok(!g.gs.blocks.some(b => b.held && !b.broken), 'nothing left hanging');

// 6) Timing beats mashing for these five too.
for (const who of FIVE) {
  let none = 0, mash = 0, best = 0;
  for (let level = 0; level < 30; level += 5) for (let a = 0; a < 5; a++) {
    const play = (...taps) => {
      g.loadRound(level); g.bst.stocks = g.ROSTER.map(() => 1); g.startRound();
      const before = g.gs.brokenBlocks; g.release(who, 0.08 + a * 0.13);
      for (let i = 1; i < 900 && g.gs.phase === 'play' && !g.gs.goalReached && g.gs.booha && g.gs.booha.launched; i++) { g.step(); if (taps.includes(i)) g.tap(); }
      return g.gs.brokenBlocks - before;
    };
    none += play(); mash += play(4, 11);
    const tries = who === 'nightmare' ? [8, 14, 20, 26].flatMap(t => [10, 18, 28].map(u => [t, t + u])) : [10, 16, 22, 28, 34, 40].map(t => [t]);
    best += Math.max(...tries.map(t => play(...t)));
  }
  assert.ok(best > none * 1.4 && best > mash * 1.4, `${who}: best ${best}, no tap ${none}, mashed ${mash}`);
}

// 7) Everybody leaves in a way of their own; only Ultimate explodes.
for (const who of FIVE) {
  field(g, [far()], [who, who]); fly(g, who, 600, 600, 0, 0);
  let gone = 0, tell = 0;
  for (let i = 0; i < 400 && g.gs.booha.launched; i++) { g.step(); if (g.gs.booha.leaving) gone++; if (g.gs.booha.tell) tell++; }
  assert.ok(who === 'ultimate' ? tell > 10 && !gone : gone > 25 && gone < 60 && !tell, `${who}: ${gone} ${tell}`); assert.ok(!g.gs.booha.launched, 'next one');
}

// 8) TAP! comes up twice for Nightmare: once to go, once to come back.
g = open(store(), 5); g.save.meet(g.ROSTER.map(r => r.id));
field(g, [far()], ['nightmare', 'nightmare']); g.release('nightmare', 0.6); assert.ok(g.gs.tapHint); g.wait(0.6);
g.tap(); assert.ok(g.gs.tapHint && g.gs.booha.gone); g.wait(0.2); g.tap(); assert.ok(!g.gs.tapHint && g.gs.timeScale === 1);

assert.ok(!/setTimeout\(/.test(read('js/destruction-tricks.js')), 'tricks run on the game clock');
console.log('Booha Destruction pass 5 test passed: the other five tap tricks and exits');
