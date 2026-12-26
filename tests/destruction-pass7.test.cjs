#!/usr/bin/env node
'use strict';
// Booha Destruction pass 7: the ending (once all thirty are down, again with all
// ninety stars), ten ghosts with a line each, and no trace of the old levels.

const fs = require('fs');
const path = require('path');
const { open, read, ROOT, assert } = require('./helpers/destruction-player.cjs');

const store = { pageState: {}, unlocks: {}, scores: {} };
let g = open(store, 5); const S = g.save;

// 1) The ending comes with the thirtieth level cleared, whichever that is.
for (let i = 0; i < 30; i++) if (i !== 12) { const r = S.win(i, 1); assert.ok(!r.all && !r.perfect); }
assert.ok(!S.allCleared()); let r = S.win(12, 1); assert.ok(r.all && !r.perfect && S.allCleared()); assert.ok(!S.win(12, 1).all, 'only once');
for (let i = 0; i < 29; i++) S.win(i, 7);
assert.ok(!S.allStars()); r = S.win(29, 6 + 1); assert.ok(r.perfect && !r.all && S.allStars() && S.stars() === 90); assert.ok(!S.win(29, 7).perfect);
g = open(store, 5); assert.ok(g.save.allCleared() && g.save.allStars(), 'saved');

// 2) A real win passes it on to the win card.
g = open(undefined, 5); for (let i = 0; i < 29; i++) g.save.win(i, 1);
g.save.meet([...g.ROSTER.map(x => x.id), ...g.blocks.KINDS.map(k => `block:${k}`)]);
g.openLevel(29); g.release('ice', 0.4); g.knockDown(); g.winLevel(); assert.ok(g.last('win').all && g.last('win').last);

// 3) Everybody has something to say, and every ghost and block is used in the levels.
const lines = g.ROSTER.map(x => x.says); assert.ok(lines.every(l => /^[A-Z, ]+!$/.test(l))); assert.strictEqual(new Set(lines).size, 10);
const used = new Set(g.LEVELS.flatMap(l => Object.keys(l.boohas))); assert.strictEqual(used.size, 10);
assert.strictEqual(new Set(g.LEVELS.map(l => l.blocks)).size, 30, 'thirty different towers');

// 4) The page: the card, its buttons, and nothing left of the old levels.
const page = read('booha_destruction.html'), cards = read('js/destruction-cards.js');
['endCard', 'endCrew', 'endLine', 'endStars', 'endPaper', 'endBtn', 'endingBtn'].forEach(id => { assert.ok(page.includes(`id="${id}"`), id); assert.ok(cards.includes(`'${id}'`), id); });
assert.ok(!fs.existsSync(path.join(ROOT, 'js/destruction_levels_1.js')) && !page.includes('destruction_levels_1'));
console.log('Booha Destruction pass 7 test passed: the ending, for thirty towers and for ninety stars');
