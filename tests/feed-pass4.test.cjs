#!/usr/bin/env node
'use strict';
// Feed Booha pass 4: rewards. Ranks and stars, a bite and a tune that are heard
// over the band, Booha filling up, and a missed candy that lands like a candy.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const engine = read('js/feed_booha_1.js'), sound = read('js/feed-sound.js'), css = read('theme/feed_theme_1.css');
const window = {};
vm.runInNewContext(read('js/feed-reward.js'), { window, Math });
const R = window.FeedReward;

// 1) Ranks.
assert.deepStrictEqual([0, 1, 2, 3].map(n => R.rankOf(n).en), ['CRUMBS', 'SNACK', 'YUM!', 'NOM-NOM!']);
assert.deepStrictEqual([0, 3, 4, 9, 15, 17, 18].map(n => R.roomRank(n, 18).en),
  ['CRUMBS', 'CRUMBS', 'SNACK', 'YUM!', 'NOM-NOM!', 'NOM-NOM!', 'LEGENDARY NOM-NOM!']);
for (const rank of [0, 1, 2, 3].map(R.rankOf).concat(R.roomRank(1, 1))) assert.match(rank.jp, /^[ぁ-ゖァ-ヺー！]+$/, 'Japanese ranks stay in kana');
assert.deepStrictEqual([0, 11, 12, 27, 28, 52].map(R.aimStars), [3, 3, 2, 2, 1, 1], 'levels without lights reward good aim');
assert.ok(/REWARD\.aimStars\(/.test(engine), 'and the engine uses it');

// 2) Order of a catch: bite, stars one by one, rank, and time to enjoy it.
const next = Number(/NEXT_LEVEL_MS\s*=\s*(\d+)/.exec(engine)[1]) / 1000, hold = Number(/HOLD_MUSIC_MS\s*=\s*(\d+)/.exec(engine)[1]) / 1000;
assert.ok(R.starAt(0) >= 0.35 && R.starAt(1) > R.starAt(0) && R.starAt(2) > R.starAt(1), 'the bite comes first, then star by star');
assert.ok(R.rankAt(3) > R.starAt(2) && R.rankAt(3) < hold && hold < next, 'the tune starts before the band comes back');
assert.ok(R.rankAt(0) < 0.6, 'no stars, no long wait');

// 3) The bite and the tune are routed up front, and the band steps back for them.
const upFront = /UP_FRONT = \[([^\]]+)\]/.exec(sound)[1];
for (const kind of ['yum', 'chomp', 'gulp', 'tasty', 'perfect', 'lit', 'hot', 'rush', 'wild', 'star', 'reward']) assert.ok(upFront.includes(`'${kind}'`), `${kind} is up front`);
assert.ok(/feast: \[0\.1,/.test(read('js/feed-music.js')) && /return 'feast'/.test(engine));

// 4) Booha fills up over a room, whatever its length.
assert.strictEqual(R.girth(0, 6), 0);
assert.ok(R.girth(6, 6) > R.girth(3, 6) && R.girth(3, 6) > 0);
assert.strictEqual(R.girth(6, 6), R.girth(10, 10));

// 5) A missed candy bounces, rolls, cracks, and comes to rest on the floor.
for (const vx of [-9, 0, 6]) {
  const c = { x: 600, y: 700, vx, vy: 14, r: 26 }, view = { left: 0, right: 1200 };
  let hits = 0;
  for (let i = 0; i < 400; i++) { if (R.rollCandy(c, 740, view)) hits++; assert.ok(c.y <= 740 - 26 + 1e-9, 'never through the floor'); }
  assert.ok(hits >= 2 && hits <= 5, `a few bounces (${hits})`);
  assert.ok(c.vx === 0 && c.vy === 0 && c.y === 714, 'then it lies still');
  assert.ok(c.cracks >= 2);
  if (vx) assert.ok(Math.sign(c.spin) === Math.sign(vx), 'and it rolled the right way');
}
assert.ok(/state\.lost \? 0 : Math\.hypot/.test(engine), 'a missed candy is not stretched');
assert.ok(/state\.trail\.length = 0; +\/\/ it isn't flying/.test(engine), 'and leaves no trail behind');

// 6) The card: every level button fits.
assert.ok(/repeat\(var\(--columns, 3\), minmax\(0, 1fr\)\)/.test(css));
assert.ok(fs.existsSync(path.join(ROOT, 'assets/feed/candy-swirl.webp')) && engine.includes('candy-swirl.webp'));

console.log('Feed Booha pass 4 test passed: ranks, reward order, a full Booha and a cracked candy');
