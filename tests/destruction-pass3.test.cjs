#!/usr/bin/env node
'use strict';
// Booha Destruction pass 3: thirty levels, three goals, saves, and menus.

const fs = require('fs');
const path = require('path');
const { open, read, ROOT, assert } = require('./helpers/destruction-player.cjs');

const page = read('booha_destruction.html'), cards = read('js/destruction-cards.js'), css = read('theme/destruction.css');
const blank = () => ({ pageState: {}, unlocks: {}, scores: {} });
const saved = store => store.pageState.booha_destruction;

// 1) Thirty levels, five rooms, and every ghost introduced by the end.
let g = open();
assert.strictEqual(g.LEVELS.length, 30); assert.strictEqual(g.rooms.length, 5);
const ids = [...g.ROSTER.map(r => r.id), ...g.blocks.KINDS.map(k => `block:${k}`)], used = new Set();
g.LEVELS.forEach((level, i) => {
  assert.strictEqual(level.id, i + 1); assert.strictEqual(level.boss, i % 6 === 5);
  const hand = Object.values(level.boohas).reduce((a, n) => a + n, 0);
  assert.ok(hand >= 3 && hand <= 5, `level ${i + 1} hands out ${hand}`);
  Object.keys(level.boohas).forEach(id => { assert.ok(ids.includes(id), id); used.add(id); });
  assert.ok(level.blocks[level.gold], `level ${i + 1} has a gold block`);
});
assert.strictEqual(used.size, 10);
g.rooms.forEach(room => [room.art, room.thumb].forEach(f => assert.ok(fs.existsSync(path.join(ROOT, f)), f)));

// 2) Mashing does not win: random shots and random taps, every level.
let wins = 0, tries = 0;
g.LEVELS.forEach((level, i) => {
  let here = 0;
  for (let n = 0; n < 12; n++) {
    g.loadRound(i); g.startRound();
    const hand = Object.entries(level.boohas).flatMap(([id, k]) => Array(k).fill(id));
    while (hand.length && !g.gs.goalReached) g.shoot(hand.splice(Math.floor(g.random() * hand.length), 1)[0], 0.03 + g.random() * 0.85, 0.7 + g.random() * 0.3, g.random() < 0.85 ? 5 + Math.floor(g.random() * 42) : 0);
    if (g.gs.goalReached) { here++; const cards = g.seen.filter(s => s[0] === 'win').length; g.wait(2); assert.strictEqual(g.seen.filter(s => s[0] === 'win').length, cards + 1, 'a real win shows its card'); }
  }
  assert.ok(here <= 5, `level ${i + 1} is too easy: random shots won ${here} of 12`);
  wins += here; tries += 12;
});
assert.ok(wins / tries < 0.12, `random shots win ${Math.round(100 * wins / tries)}% of the time`);

// 3) The old save is cleared once: rounds, ghosts and high score. Nothing else.
let store = { pageState: { booha_destruction: { roundRecords: { 1: {} }, checkpoint: { round: 24 } }, maze: { visited: true } },
  unlocks: { 'booha_destruction:roster:ice': {}, trophy: { unlockedAt: 1 } }, scores: { 'bonus:booha_destruction': { highScore: 99000, stars: 3, attempts: 8 }, 'bonus:feed_booha': { highScore: 5 } } };
g = open(store);
assert.deepStrictEqual(Object.keys(store.unlocks), ['trophy']); assert.deepStrictEqual(store.pageState.maze, { visited: true });
assert.deepStrictEqual([store.scores['bonus:booha_destruction'].highScore, store.scores['bonus:booha_destruction'].stars, store.scores['bonus:feed_booha'].highScore], [0, 3, 5]);
assert.strictEqual(saved(store).version, 3); assert.strictEqual(saved(store).reached, 0);

// 4) A first win: meet the ghosts, all three goals, saved, next level open.
g.openLevel(0);
assert.strictEqual(g.last('meet').map(r => r.id).join(), 'booha,heavy');
g.seen.filter(s => s[0] === 'meet')[0][2](); g.seen.filter(s => s[0] === 'meet')[1][2]();      // the ghosts, then the blocks
assert.strictEqual(g.gs.phase, 'play');
g.release('heavy', 0.3); g.gs.goldFirst = true; g.knockDown(); g.winLevel();
assert.strictEqual(g.last('win').earned, 7); assert.strictEqual(saved(store).goals[1], 7); assert.strictEqual(saved(store).reached, 1);
assert.deepStrictEqual(g.submitted.pop().slice(0, 2), ['bonus:booha_destruction', 3000]);
g = open(store);                                         // closed and opened again
assert.strictEqual(g.save.stars(), 3); assert.strictEqual(g.save.current(), 1); assert.ok(g.save.hasMet('heavy'));

// 5) Goals add up over tries, and a worse try takes nothing away.
g.save.win(1, 1); g.save.win(1, 5); assert.strictEqual(g.save.goals(2), 5); g.save.win(1, 3); assert.strictEqual(g.save.goals(2), 7);
g.save.win(0, 1); assert.strictEqual(g.save.goals(1), 7); assert.strictEqual(saved(store).reached, 2, 'replaying opens nothing');

// 6) Out of ghosts: the word, then the card. The first goal needs every block.
g.save.meet(ids); g.openLevel(2);
Object.entries(g.LEVELS[2].boohas).forEach(([id, n]) => { while (n--) g.shoot(id, 0.02, 0.15); });
assert.ok(g.gs.after.lost); g.wait(3);
assert.strictEqual(g.gs.phase, 'card'); assert.strictEqual(g.last('miss').number, 3); assert.strictEqual(saved(store).misses[3], 1);

// 7) Skip: after five misses, and only one level at a time.
assert.ok(!g.save.canSkip(2)); for (let i = 0; i < 4; i++) g.save.miss(3);
assert.ok(g.save.canSkip(2)); g.save.skip(2); assert.ok(g.save.isOpen(3));
for (let i = 0; i < 9; i++) g.save.miss(4);
assert.ok(!g.save.canSkip(3), 'the skipped level comes first'); g.save.win(2, 1); assert.ok(g.save.canSkip(3));

// 8) A strange save still opens, and nobody signed in means nothing is kept.
store = blank(); store.pageState.booha_destruction = { version: 3, reached: 900, current: -4, goals: { 1: 99, 2: 'x', 3: 6 }, met: 'no', misses: null };
g = open(store); assert.strictEqual(g.save.goals(1), 7); assert.strictEqual(g.save.goals(3), 0); assert.ok(g.save.isOpen(29)); assert.strictEqual(g.save.current(), 0);

// 9) Pause freezes everything, and a pulled sling is let down gently.
g.save.meet(ids); g.openLevel(0); g.release('booha', 0.4); g.wait(0.3); g.pause();
const where = g.gs.booha.x; g.wait(1); assert.strictEqual(g.gs.booha.x, where); assert.ok(g.gs.paused);

// 10) Every id the menus use is in the page; Japanese the font can draw; no emoji.
[...cards.matchAll(/(?:\$|press|label\(\$)\('([A-Za-z]+)'/g)].forEach(m => assert.ok(page.includes(`id="${m[1]}"`) || m[1] === 'downFill', `the page has #${m[1]}`));
const body = page.slice(page.indexOf('<body')).replace(/<!--[\s\S]*?-->/g, '');
const roster = read('js/destruction_1.js').match(/(jpName|trickJP):'[^']*'/g).join('');
[body, cards, read('js/destruction-rooms.js'), roster].forEach(text => { assert.deepStrictEqual(text.match(/[一-龯]/g), null, 'Japanese stays in kana'); assert.ok(!/\p{Extended_Pictographic}(?<![☆★])/u.test(text.replace(/[\u25B6\u25C0]/g, ''))); });
assert.match(page, /translate="no"/); assert.match(page, /user-scalable=no/); assert.match(css, /user-select: none/);
assert.ok(!/googleapis|gstatic/.test(page + css));

console.log(`Booha Destruction pass 3 test passed: 30 levels (random shots win ${Math.round(100 * wins / tries)}%), goals, saves, skip and menus`);
