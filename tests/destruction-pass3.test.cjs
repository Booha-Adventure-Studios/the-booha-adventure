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

// The final block commits the result immediately, including the first-shot
// gold goal if that block is the last one. The celebration only shows it.
{
  const store = blank(), g = open(store);
  g.loadRound(0); g.startRound(); g.release('heavy', 0.4);
  const gold = g.gs.blocks.findIndex(b => b.gold);
  g.gs.blocks.forEach((block, i) => { if (i !== gold) { block.broken = true; g.gs.brokenBlocks++; } });
  const block = g.gs.blocks[gold];
  g.damageBlock(block, block.hp, block.x, block.y, 20, gold);
  assert.ok(g.gs.goalReached);
  assert.strictEqual(saved(store).goals[1], 7, 'all goals survive closing during the animation');
  assert.strictEqual(g.submitted.length, 1);
  g.wait(2);
  assert.strictEqual(g.last('win').earned, 7);
  assert.strictEqual(g.submitted.length, 1, 'the card does not submit again');
  const resumed = open(store);
  assert.strictEqual(resumed.save.current(), 1);
  assert.strictEqual(resumed.save.stars(), 3);
}
{
  const store = blank(), g = open(store);
  g.loadRound(0); g.startRound(); g.knockDown(); g.maybeReachGoal();
  g.goHome(); g.wait(2);
  assert.strictEqual(open(store).save.stars(), 2, 'leaving before the victory card keeps the win');
  assert.strictEqual(g.submitted.length, 1);
}

// Replays and older checkpoints cannot move the Continue button backwards.
{
  const store = blank(), g = open(store);
  for (let i = 0; i < 6; i++) g.save.win(i, 1);
  assert.strictEqual(g.save.current(), 6);
  g.loadRound(0); g.startRound();
  assert.strictEqual(g.save.current(), 6);
  g.save.win(0, 7);
  assert.strictEqual(g.save.current(), 6);
  assert.strictEqual(g.submitted.at(-1)[2].totalScoreDelta, 2000);
  g.save.win(0, 7);
  assert.strictEqual(g.submitted.at(-1)[2].totalScoreDelta, 0, 'a replay with no new goals adds no lifetime points');
  assert.strictEqual(g.submitted.at(-1)[1], 8000, 'the cumulative high score remains available for weekly records');
  saved(store).current = 1;
  assert.strictEqual(open(store).save.current(), 6, 'repair an older rolled-back checkpoint');
}

// Cancellation and blur lower the sling without consuming a ghost.
{
  const g = open(); g.loadRound(0); g.startRound();
  const at = (x, y) => ({ clientX:x, clientY:y, preventDefault() {}, stopPropagation() {} });
  const initial = g.bst.left();
  for (const type of ['touchcancel', 'blur']) {
    g.onDown(at(g.SLING_X, g.SLING_Y));
    g.onMove(at(g.SLING_X - 100, g.SLING_Y + 40));
    assert.ok(g.gs.dragging);
    g.windowEvents[type]({ type });
    g.onUp({});
    assert.ok(!g.gs.dragging && !g.gs.booha.launched);
    assert.strictEqual(g.bst.left(), initial);
    assert.strictEqual(g.gs.shotsUsed, 0);
    assert.strictEqual(g.gs.booha.x, g.SLING_X);
    assert.strictEqual(g.gs.booha.y, g.SLING_Y);
  }
  g.release('heavy', 0.4);
  assert.ok(g.gs.booha.launched);
  assert.strictEqual(g.bst.left(), initial - 1);
}

// Space remains available for native button activation and a paused flight.
{
  const g = open(); g.loadRound(0); g.startRound(); g.release('heavy', 0.8); g.wait(0.2);
  assert.ok(g.tricks.canTap(g.gs.booha));
  const key = (target, repeat = false) => {
    let prevented = false;
    g.windowEvents.keydown({ code:'Space', target, repeat, preventDefault() { prevented = true; } });
    return prevented;
  };
  assert.ok(!key({ closest:() => ({}) }), 'a focused button receives its native keypress');
  assert.ok(!g.gs.booha.tapped);
  assert.ok(key(null, true), 'held Space prevents scrolling but does not repeat the trick');
  assert.ok(!g.gs.booha.tapped);
  g.pause();
  assert.ok(!key(null), 'the paused page receives Space normally');
  assert.ok(!g.gs.booha.tapped);
  g.gs.paused = false;
  assert.ok(key(null));
  assert.ok(g.gs.booha.tapped);
}
assert.match(cards, /Gold on first shot/, 'the goal describes the existing first-shot rule');

// 10) Every id the menus use is in the page; Japanese the font can draw; no emoji.
[...cards.matchAll(/(?:\$|press|label\(\$)\('([A-Za-z]+)'/g)].forEach(m => assert.ok(page.includes(`id="${m[1]}"`) || m[1] === 'downFill', `the page has #${m[1]}`));
const body = page.slice(page.indexOf('<body')).replace(/<!--[\s\S]*?-->/g, '');
const roster = read('js/destruction_1.js').match(/(jpName|trickJP):'[^']*'/g).join('');
[body, cards, read('js/destruction-rooms.js'), roster].forEach(text => { assert.deepStrictEqual(text.match(/[一-龯]/g), null, 'Japanese stays in kana'); assert.ok(!/\p{Extended_Pictographic}(?<![☆★])/u.test(text.replace(/[\u25B6\u25C0]/g, ''))); });
assert.match(page, /translate="no"/); assert.match(page, /user-scalable=no/); assert.match(css, /user-select: none/);
assert.ok(!/googleapis|gstatic/.test(page + css));

console.log(`Booha Destruction pass 3 test passed: 30 levels (random shots win ${Math.round(100 * wins / tries)}%), goals, saves, skip and menus`);


// A second finger or a non-primary mouse button cannot release a shot.
{
  const g = open(); g.loadRound(0); g.startRound();
  const first = { identifier: 1, clientX: g.SLING_X, clientY: g.SLING_Y };
  const second = { identifier: 2, clientX: 0, clientY: 0 };
  const touch = (touches, changedTouches) => ({ touches, changedTouches, preventDefault() {}, stopPropagation() {} });
  g.onDown(touch([first], [first]));
  g.onMove(touch([second, { ...first, clientX: g.SLING_X - 100 }], [first]));
  g.onUp(touch([first], [second]));
  assert.ok(g.gs.dragging && !g.gs.booha.launched);
  g.onUp(touch([], [first]));
  assert.ok(g.gs.booha.launched);
  const b = open(); b.loadRound(0); b.startRound();
  const mouse = (x, y) => ({ clientX:x, clientY:y, button:2, preventDefault() {}, stopPropagation() {} });
  b.onDown(mouse(b.SLING_X, b.SLING_Y));
  b.onMove(mouse(b.SLING_X - 100, b.SLING_Y));
  b.onUp(mouse(0, 0));
  assert.equal(b.gs.shotsUsed, 0);
}

// Expired introductions and already-running rounds cannot award stars.
{
  const g = open();
  g.last('init').play(0);
  const meet = g.seen.find(s => s[0] === 'meet');
  g.window.ArcadeMenu.unlocked = () => false;
  meet[2]();
  assert.equal(g.window.location.reloads, 1);
  assert.notEqual(g.gs.phase, 'play');
  const b = open(); b.loadRound(0); b.startRound();
  b.window.ArcadeMenu.unlocked = () => false;
  b.knockDown(); b.maybeReachGoal();
  assert.equal(b.submitted.length, 0);
  assert.equal(b.window.location.reloads, 1);
  const c = open();
  let week = 'one';
  c.window.CALENDAR = { getCurrentCurriculumWeek: () => week, getCurriculumWeekOccurrenceKey: w => w };
  c.loadRound(0); c.startRound(); week = 'two';
  c.tick(1000);
  assert.equal(c.window.location.reloads, 1);
}

// Rotation blocks resume, and a failed save rolls back and can be retried.
{
  const g = open(); g.loadRound(0); g.startRound();
  g.window.innerWidth = 390; g.window.innerHeight = 844;
  g.windowEvents.resize();
  g.last('init').resume();
  assert.ok(g.gs.paused);
  g.window.innerWidth = 1280; g.window.innerHeight = 720;
  g.windowEvents.resize(); g.last('init').resume();
  assert.ok(!g.gs.paused);
  const patch = g.window.BoohaAdventure.save.patch;
  g.window.BoohaAdventure.save.patch = () => false;
  g.knockDown(); g.maybeReachGoal();
  assert.equal(g.save.stars(), 0);
  assert.equal(g.submitted.length, 0);
  assert.ok(g.last('miss').saveFailed);
  g.window.BoohaAdventure.save.patch = patch;
  g.last('init').retry();
  assert.ok(g.save.stars() > 0);
  assert.equal(g.submitted.length, 1);
  assert.ok(g.last('win'));
}


// Skip advancement waits for its corresponding save.
{
  const store = { pageState:{}, unlocks:{}, scores:{} }, g = open(store);
  g.loadRound(0); g.startRound();
  for (let i = 0; i < 5; i++) g.save.miss(g.LEVELS[0].id);
  const patch = g.window.BoohaAdventure.save.patch;
  g.window.BoohaAdventure.save.patch = () => false;
  g.last('init').skip();
  assert.strictEqual(g.gs.round, 0);
  assert.strictEqual(g.save.current(), 0);
  assert.strictEqual(store.pageState.booha_destruction.reached, 0);
  assert.ok(g.last('miss').skipSaveFailed);
  g.window.BoohaAdventure.save.patch = patch;
  g.last('init').skip();
  assert.strictEqual(g.gs.round, 1);
  assert.strictEqual(store.pageState.booha_destruction.reached, 1);
}
