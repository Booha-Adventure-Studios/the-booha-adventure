#!/usr/bin/env node
'use strict';
// Booha Destruction pass 1, played in the real engine: shots don't drag, and
// Ultimate and Nightmare do what they say. (Its records and lives are gone;
// pass 3 tests the saves that replaced them.)

const { open, assert } = require('./helpers/destruction-player.cjs');

const g = open(), total = {}, time = {}, rows = new Set();
let count = 0;
for (let level = 0; level < 30; level += 3) for (let a = 0; a < 6; a++) {
  count++;
  for (const r of g.ROSTER) {
    g.loadRound(level); g.bst.stocks = g.ROSTER.map(() => 1); g.startRound();
    const shot = g.shoot(r.id, 0.06 + a * 0.1);
    assert.ok(shot.steps > 20 && shot.steps < 900, `${r.id} on level ${level + 1} comes to an end (${shot.steps})`);
    assert.ok(!g.gs.blocks.some(b => !b.broken && b.frozen), 'no block stays frozen');
    total[r.id] = (total[r.id] || 0) + shot.broke; time[r.id] = (time[r.id] || 0) + shot.steps / 60;
    if (r.id === 'nightmare') rows.add(`${level}:${shot.broke}`);
  }
}
assert.ok(time.booha / count < 3.3, `a plain shot is over in about 3 seconds (${(time.booha / count).toFixed(1)})`);
assert.ok(total.ultimate > total.booha * 1.5, 'Ultimate is worth waiting for');
assert.ok(rows.size > 20, 'where Nightmare is aimed matters');

console.log('Booha Destruction pass 1 test passed: waits, Ultimate and Nightmare');
