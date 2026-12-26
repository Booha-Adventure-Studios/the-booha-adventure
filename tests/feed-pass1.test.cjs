#!/usr/bin/env node
'use strict';
// Feed Booha pass 1: one popup system (js/feed-pop.js), the streak, and no card
// between levels. Plays the real engine with a stand-in page and clock.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const page = read('feed_booha.html'), css = read('theme/arcade-menu.css') + read('theme/feed_theme_1.css'), popSource = read('js/feed-pop.js');

let now = 0, timers = [], nextId = 1;
const listeners = {};
const shown = {};
function element(id) {
  const classes = new Set();
  return {
    id, style: {}, dataset: {}, textContent: '0', width: 0, height: 0,
    classList: { add: c => { classes.add(c); shown[id] = classes; }, remove: c => classes.delete(c),
      toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)), contains: c => classes.has(c) },
    addEventListener: (type, fn) => { listeners[`${id}:${type}`] = fn; },
    setAttribute() {}, append() {}, appendChild() {}, prepend() {}, after() {}, before() {}, insertBefore() {}, replaceChildren() {}, focus() {},
    querySelector: () => element('child'), getBoundingClientRect: () => ({ left: 0, top: 0, width: 540, height: 960 }),
    getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 40 })
      : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } })
  };
}
const nodes = {};
const setTimer = (fn, ms) => { timers.push({ id: nextId, fn, at: now + (ms || 0) }); return nextId++; };
const clearTimer = id => { timers = timers.filter(t => t.id !== id); };
const saved = { stats: {} };
const window = {
  location: { search: '' }, setTimeout: setTimer, clearTimeout: clearTimer, addEventListener() {}, devicePixelRatio: 1, innerWidth: 540, innerHeight: 960,
  matchMedia: () => ({ matches: false }), BOOHA_READY: true,
  BoohaAdventure: { save: { load: () => saved, save: () => true } },
  BoohaScoreSystem: { submit() {}, getHighScore: () => 0 }
};
const box = {
  window, console, Math, Promise, URLSearchParams, navigator: {}, performance: { now: () => now },
  setTimeout: setTimer, clearTimeout: clearTimer, requestAnimationFrame() {}, CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
  Image: class {}, Audio: class { play() { return Promise.resolve(); } },
  document: { getElementById: id => (nodes[id] = nodes[id] || element(id)), createElement: () => element('new'),
    createTextNode: () => ({}), querySelector: () => element('wrap'), addEventListener() {}, dispatchEvent(event) { if (event.type === 'booha:gameEnd') { Object.assign(saved.stats, event.detail.progress.stats); event.detail.saved = true; } }, activeElement: null }
};
box.BoohaAdventure = window.BoohaAdventure;
vm.createContext(box);
for (const f of ['js/feed-stage.js', 'js/feed-reward.js', 'js/feed-props.js', 'js/feed-finale.js', 'js/feed-rooms.js']) vm.runInContext(read(f), box);
let card = null, press = {}, paused = null;
window.ArcadeMenu = { sound() {}, unlocked: () => true, exit: () => ({ url: '' }) };
window.FeedCards = { init(h) { press = h; }, home() { card = 'homeCard'; }, room() { card = 'roomCard'; }, miss() { card = 'missCard'; }, pause(d) { card = 'pauseCard'; paused = d; }, back: () => false, hide() { card = null; }, isOpen: () => !!card, current: () => card };
for (const f of ['js/feed-sound.js', 'js/feed-songs.js', 'js/feed-music.js']) vm.runInContext(read(f), box);
vm.runInContext(popSource, box);
const engine = read('js/feed_booha_1.js');
const at = engine.lastIndexOf('  boot();');
assert.ok(at > 0, 'the engine boots itself');
vm.runInContext(engine.slice(0, at) + 'window.T = { state, update, draw, tryCutRope, startGame, cut: () => state.ropes.map(tryCutRope) };\n' + engine.slice(at), box);
const { T, FeedPop } = window, S = T.state;

function run(ms, stop) {
  for (const end = now + ms; now < end;) {
    now += 16.667;
    timers.filter(t => t.at <= now).forEach(t => { clearTimer(t.id); t.fn(); });
    FeedPop.update(0.016667); T.update(16.667); T.draw();
    if (stop && stop()) return true;
  }
  return false;
}
const cardUp = () => !!card;
function drop(offset) {               // cut, then place the candy above Booha
  run(420);
  T.cut();
  Object.assign(S.candy, { attached: false, x: S.booha.x + offset, y: 690, vx: 0, vy: 5 });
  S.ropes.forEach(r => { r.cut = true; }); S.objects = []; S.lights.forEach(l => { l.x = -999; });
  if (S.booha.speed) S.booha.speed = 0;
}

// 1) A level announces itself, and can't be cut until it has swung in.
T.startGame();
assert.strictEqual(FeedPop.state().active, 'room', 'a new room says its name');
T.cut();
assert.strictEqual(S.cutCount, 0, 'no cutting while the level swings in');

// 2) Feeding Booha moves on by itself: no card, streak up, points up with it.
drop(2);
assert.ok(run(900, () => S.won), 'the candy is caught');
assert.strictEqual(FeedPop.state().active, 'perfect', 'a catch in the middle of the mouth is PERFECT');
assert.strictEqual(S.campaignScore, 1000, 'no lights, no stars');
run(2100);
assert.strictEqual(S.levelIndex, 1, 'the next level starts without a tap');
assert.ok(!cardUp(), 'no card between levels');
drop(30); assert.ok(run(900, () => S.won));
assert.strictEqual(FeedPop.state().streak, 2);
assert.ok(['yum', 'chomp', 'gulp', 'tasty'].includes(FeedPop.state().active), 'an ordinary catch gets a snack word');
assert.strictEqual(S.campaignScore, 1000 + 1100, 'the streak adds points');
run(2100);
drop(2); assert.ok(run(900, () => S.won));
assert.strictEqual(FeedPop.state().active, 'hot', 'three in a row beats PERFECT');

// 3) The restart button can't replay a level that is already won.
press.restart();
assert.ok(S.won, 'a won level stays won');
run(2100);

// 4) Restarting after a cut is a miss; restarting before one is not.
press.restart();
assert.strictEqual(S.streak, 3, 'restarting an untouched level keeps the streak');
run(420); T.cut();
press.restart();
assert.strictEqual(S.streak, 0, 'restarting after a cut loses the streak');

// 5) A miss: SO CLOSE or OOPS, streak gone, then the card.
drop(90);
assert.ok(run(1500, () => S.lost));
assert.strictEqual(FeedPop.state().active, 'close', 'a miss beside Booha is SO CLOSE');
run(1600);
assert.ok(cardUp(), 'a miss brings up Retry and the Helper');
assert.strictEqual(saved.stats.feed_booha.bestStreak, 3, 'the best streak is saved');

// 5b) Pause: the candy hangs still, and between two levels it holds the next one back.
press.retry(); run(420);
listeners['pauseBtn:click']();
assert.strictEqual(card, 'pauseCard'); assert.strictEqual(paused.risk, false, 'nothing is cut yet');
press.resume(); assert.ok(!cardUp());
drop(2); assert.ok(run(900, () => S.won));
{
  const level = S.levelIndex;
  run(300); listeners['pauseBtn:click'](); run(4000);
  assert.strictEqual(S.levelIndex, level, 'the next level waits'); assert.strictEqual(card, 'pauseCard');
  press.resume(); assert.strictEqual(S.levelIndex, level + 1); assert.ok(S.running && !cardUp());
}
run(420); T.cut(); S.streak = 2;
listeners['pauseBtn:click'](); assert.strictEqual(paused.risk, true, 'leaving now would lose the streak');
press.resume();

// 6) Milestone words.
assert.deepStrictEqual([3, 5, 7, 10, 15, 20].map(n => FeedPop.wordForCatch(n, true)), ['hot', 'boo', 'rush', 'booha', 'wild', 'wild']);
assert.strictEqual(FeedPop.wordForCatch(11, true), 'perfect');

// 7) One big message at a time; the level number waits its turn.
FeedPop.clear(); FeedPop.say('yum'); FeedPop.say('level', { number: 9 });
assert.strictEqual(FeedPop.state().active, 'yum');
assert.strictEqual(FeedPop.state().waiting.join(), 'level');
for (let i = 0; i < 75; i++) FeedPop.update(1 / 60);
assert.strictEqual(FeedPop.state().active, 'level');

// 8) Popup Japanese uses only letters that are in the cut-down font file.
for (const [kind, e] of Object.entries(FeedPop.EVENTS)) if (kind !== 'room') assert.match(e.jp, /^[ぁ-ゖァ-ヺー！０-９]+$/, `${kind}: Japanese popup words stay in kana`);

// 9) Page and styles.
assert.ok(page.indexOf('js/feed-pop.js') > 0 && page.indexOf('js/feed-pop.js') < page.indexOf('js/feed_booha_1.js'), 'popups load before the engine');
assert.ok(!/googleapis|Fredoka|Nunito/.test(css), 'fonts come from the app');
assert.ok(css.includes('lilita-one-400.woff2') && css.includes('mochiy-pop-one-kana.woff2'));
assert.ok(!/Fewer cuts/.test(page), 'the rules no longer promise stars for fewer cuts');
assert.ok(/\.arc-screen \{\n  position: fixed; inset: 0;/.test(css), 'cards cover the screen, so Start is reachable on a sideways phone');

console.log('Feed Booha pass 1 test passed: popups, streak, and levels that run on');
