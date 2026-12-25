#!/usr/bin/env node
'use strict';
// Feed Booha pass 7: clasps, pendulums, the giant candy and the ending.
// The levels themselves, a clasp in play and the whole ending run in feed-pass3.test.cjs.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const window = {}, box = { window, Math, Object, Promise, Image: class {}, console };
vm.createContext(box);
for (const f of ['feed-props', 'feed-finale', 'feed-rooms']) vm.runInContext(read(`js/${f}.js`), box);
const props = window.FeedProps, finale = window.FeedFinale, levels = window.FEED_BOOHA_LEVELS;

// The pendulum knocks the candy away, and never pulls it in or lets it through.
{
  const p = { x: 600, y: 100, length: 300, angle: 0.4, time: 140, start: 0.25 };
  assert.strictEqual(props.knock(p, { x: 200, y: 200, vx: 5, vy: 0, r: 26 }, 0), 0, 'out of reach');
  const at = props.bobAt(p, 0), candy = { x: at.x - 60, y: at.y, vx: 9, vy: 0, r: 26 };
  assert.ok(props.knock(p, candy, 0) > 0 && candy.vx < 0, 'thrown back');
  assert.ok(Math.hypot(candy.x - at.x, candy.y - at.y) >= props.BOB + 26 - 1e-9, 'and outside the disc');
}
// Every pendulum stays in the room and clear of the lights' hooks.
for (const level of levels) for (const kind of ['wide', 'tall']) for (const o of level[kind].objects) {
  if (o.type !== 'pendulum') continue;
  for (let n = 0; n < o.time; n++) { const at = props.bobAt(o, n); assert.ok(at.x > 40 && at.x < (kind === 'wide' ? 1160 : 500) && at.y < level[kind].booha.y - 130, `${level.id} ${kind}`); }
}

// The giant candy is only the last one, in both layouts.
assert.strictEqual(levels.filter(l => l.wide.giant || l.tall.giant).map(l => l.id).join(), 'banquet-6');
assert.ok(levels[29].wide.giant > 60 && levels[29].tall.giant > 50);

// The ending: each part once, in order; the rain comes to rest; stop clears it.
{
  const seen = [], view = { left: 0, right: 1200, top: 0, bottom: 800 };
  finale.begin({ x: 900, y: 650, w: 240, h: 160 }, { swell: () => seen.push('swell'), burp: () => seen.push('burp'), cheer: () => seen.push('cheer'), card: () => seen.push('card') });
  let widest = 0;
  for (let i = 0; i < 760; i++) { finale.step(view, 740); widest = Math.max(widest, finale.size()); }
  assert.deepStrictEqual(seen, ['swell', 'burp', 'cheer', 'card']);
  assert.ok(widest > 2, 'he gets twice as wide');
  assert.ok(finale.seconds() > finale.CARD);
  finale.stop();
  assert.ok(!finale.isOn());
}

const html = read('feed_booha.html'), cards = read('js/feed-cards.js');
assert.match(html, /id="endCard"/);
assert.match(cards, /press\('endMenuBtn', 'ok', \(\) => on\.home\(\)\)/);
assert.match(cards, /press\('endAgainBtn', 'tap', \(\) => ask\('startOver'/, 'starting over asks first here too');
for (const f of ['clasp', 'pendulum', 'giant-candy', 'boo-stuffed']) assert.ok(fs.existsSync(path.join(ROOT, `assets/feed/${f}.webp`)), f);
assert.ok(!fs.existsSync(path.join(ROOT, 'js/feed_booha_levels_1.js')) && !html.includes('feed_booha_levels_1'), 'the old levels are gone');

console.log('Feed Booha pass 7 test passed: clasps, pendulums, the giant candy and the ending');
