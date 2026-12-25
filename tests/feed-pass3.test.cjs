#!/usr/bin/env node
'use strict';
// Feed Booha pass 3: two stages, rooms, and the rebuilt levels. Every rebuilt
// layout is played by the real engine: it can be won, won with all three
// lights, with time to react, and just as well after a long wait.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

function boot(width, height, stats) {
  let now = 0, timers = [], nextId = 1;
  const listeners = {}, shelf = {};
  const anything = extra => new Proxy(function () {}, {
    get: (t, k) => (extra && k in extra ? extra[k] : k === Symbol.toPrimitive ? () => '0' : k === 'width' || k === 'height' ? 0 : anything()),
    set: () => true, apply: () => anything()
  });
  const element = id => anything({
    textContent: '0', style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener: (type, fn) => { listeners[`${id}:${type}`] = fn; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }),
    getContext: () => anything({ measureText: () => ({ width: 40 }) })
  });
  const setTimer = (fn, ms) => { timers.push({ id: nextId, fn, at: now + (ms || 0) }); return nextId++; };
  const clearTimer = id => { timers = timers.filter(t => t.id !== id); };
  const saved = { stats: stats ? { feed_booha: stats } : {} };
  const window = {
    location: { search: '' }, setTimeout: setTimer, clearTimeout: clearTimer, devicePixelRatio: 2, innerWidth: width, innerHeight: height,
    matchMedia: () => ({ matches: false }), BOOHA_READY: true, addEventListener: (type, fn) => { listeners[`window:${type}`] = fn; },
    BoohaAdventure: { save: { load: () => saved, save: () => true } },
    FeedCards: { init(h) { shelf.press = h; shelf.pick = h.pick; }, home(d) { shelf.home = d; shelf.items = null; shelf.card = 'homeCard'; }, room(d) { shelf.room = d; shelf.items = d.items; shelf.card = 'roomCard'; },
      miss(d) { shelf.miss = d; shelf.card = 'missCard'; }, hide() { shelf.items = shelf.card = null; }, isOpen: () => !!shelf.card, current: () => shelf.card }
  };
  const box = {
    window, console, Math, URLSearchParams, navigator: {}, performance: { now: () => now }, BoohaAdventure: window.BoohaAdventure,
    setTimeout: setTimer, clearTimeout: clearTimer, requestAnimationFrame() {}, CustomEvent: class {}, Image: class {},
    document: { getElementById: element, createElement: () => element('new'), querySelector: () => null, addEventListener() {}, dispatchEvent() {} }
  };
  vm.createContext(box);
  for (const f of ['feed-sound', 'feed-songs', 'feed-music', 'feed-pop', 'feed-stage', 'feed-reward', 'feed-props', 'feed_booha_levels_1', 'feed-rooms']) vm.runInContext(read(`js/${f}.js`), box);
  const engine = read('js/feed_booha_1.js'), at = engine.lastIndexOf('  boot();');
  vm.runInContext(engine.slice(0, at) + 'window.T = { state, update, tryCutRope, activateFan, startGame, buildLevel, nextLevel, frame };\n' + engine.slice(at), box);
  const step = () => { now += 16.667; timers.filter(t => t.at <= now).forEach(t => { clearTimer(t.id); t.fn(); }); window.T.update(16.667); };
  return { window, T: window.T, S: window.T.state, step, listeners, shelf, saved };
}

// Cut the ropes in order at these frames (counted from when the level has swung in).
// Fans are tapped just before the last cut.
function play(game, index, cuts, noFans) {
  const { T, S, step } = game;
  T.buildLevel(index);
  while (S.enterMs > 0) step();
  for (let f = 0; f < 6000; f++) {
    if (!noFans && f === cuts[cuts.length - 1]) S.objects.forEach(o => { if (o.type === 'fan') T.activateFan(o); });
    cuts.forEach((at, rope) => { if (at === f) T.tryCutRope(S.ropes[rope]); });
    step();
    if (S.won) return S.lightsGot;
    if (S.lost) return -1;
  }
  return -2;
}
const longest = list => { let best = 0, run = 0; for (const ok of list) { run = ok ? run + 1 : 0; best = Math.max(best, run); } return best; };

const report = [];
for (const [kind, w, h] of [['wide', 1180, 820], ['tall', 390, 844]]) {
  const game = boot(w, h), levels = game.window.FEED_BOOHA_LEVELS;
  game.S.started = true;
  levels.forEach((level, index) => {
    if (!level.wide) return;
    const layout = level[kind], ropes = layout.ropes.length, name = `${level.id} ${kind}`;
    const stage = kind === 'wide' ? { W: 1200, H: 800 } : { W: 540, H: 960 };
    assert.strictEqual(layout.lights.length, 3, `${name}: three lights`);
    layout.lights.forEach(l => assert.ok(l.x > 40 && l.x < stage.W - 40 && l.y > 100 && l.y < layout.booha.y - 60, `${name}: lights are in reach`));
    if (kind === 'wide') assert.ok((layout.booha.range ? layout.booha.range.min : layout.booha.x) >= 250, `${name}: Booha stays clear of the corner buttons`);
    // Time the last cut; earlier cuts come at a comfortable moment.
    const cuts = t => (ropes === 1 ? [t] : ropes === 2 ? [5, 5 + t] : [5, 60, 60 + t]);
    const sweep = (from, to, by = 1) => { const out = []; for (let t = from; t < to; t += by) out.push(play(game, index, cuts(t))); return out; };
    const moves = layout.booha.range || layout.ropes[0].moth, first = sweep(1, moves ? 700 : 260);
    assert.ok(!first.includes(-2), `${name}: the candy always lands`);
    const win = longest(first.map(n => n >= 0)), full = longest(first.map(n => n === 3)), some = first.filter(n => n >= 0);
    assert.ok(win >= 8, `${name}: at least 8 frames to win in (${win})`);
    assert.ok(full >= 5, `${name}: at least 5 frames for all three lights (${full})`);
    assert.ok(some.some(n => n < 3), `${name}: a careless win misses a light`);
    if (ropes === 1) assert.ok(sweep(2400, moves ? 3100 : 2660, 3).some(n => n === 3), `${name}: still perfect after 40 seconds of waiting`);
    // The thing in the room matters: hardly any cut wins without it.
    if (layout.objects.length) {
      const jelly = layout.objects.some(o => o.type === 'bounce');
      let wins = 0, without = 0;
      for (let t = 1; t < (moves ? 700 : 260); t += 4) {
        if (jelly) { if (play(game, index, cuts(t)) >= 0) { wins++; if (!game.S.objects.some(o => o.hits)) without++; } }
        else { if (first[t - 1] >= 0) wins++; if (play(game, index, cuts(t), true) >= 0) without++; }
      }
      assert.ok(without <= wins * 0.5, `${name}: needs its ${jelly ? 'jelly' : 'fan'} (${without} without, ${wins} with)`);
    }
    report.push(`${name} ${win}/${full}`);
  });
}

// Rooms: order, pictures, and where each one ends.
{
  const game = boot(1180, 820), { FEED_ROOMS: rooms, FEED_BOOHA_LEVELS: levels } = game.window;
  assert.strictEqual(rooms.length, 5);
  assert.strictEqual(levels.length, 38, 'three rebuilt rooms of six, then the old levels from 31 on');
  assert.deepStrictEqual([...new Set(levels.map(l => l.room))], rooms.map(r => r.id).join().split(','), 'rooms come in order');
  for (const room of rooms) {
    for (const kind of ['wide', 'tall']) assert.ok(fs.existsSync(path.join(ROOT, room.art[kind])), room.art[kind]);
    assert.match(room.jp, /^[ぁ-ゖァ-ヺー]+$/, `${room.id}: the Japanese name stays in kana`);
  }
}

// The stage: a wide level on a wide screen, and a click lands where it looks.
{
  const game = boot(844, 390), { T, S, window: win, listeners } = game, stage = win.FeedStage;
  T.startGame();
  assert.strictEqual(stage.kind, 'wide');
  const mid = stage.point({ clientX: 422, clientY: 390 });
  assert.ok(Math.abs(mid.x - 600) < 1e-6 && Math.abs(mid.y - 800) < 1e-6, 'the stage stands in the middle, on the bottom edge');
  assert.ok(stage.view.left < -100 && stage.view.right > 1300, 'the candy can use the whole screen');
  // Turn the device: an untouched level is laid out again, a cut one is not.
  win.innerWidth = 390; win.innerHeight = 844; listeners['window:resize']();
  assert.strictEqual(stage.kind, 'tall');
  while (S.enterMs > 0) game.step();
  T.tryCutRope(S.ropes[0]);
  win.innerWidth = 844; win.innerHeight = 390; listeners['window:resize']();
  assert.strictEqual(stage.kind, 'tall', 'turning the screen cannot undo a cut');
}

// The room card: play a level again for stars, without adding to the score.
{
  const game = boot(1180, 820), { T, S, step, shelf, saved } = game;
  const feed = lights => {
    while (S.enterMs > 0) step();
    S.lights.forEach((l, i) => { l.got = i < lights; }); S.lightsGot = lights;
    S.lights.forEach(l => { l.x = -999; });
    S.ropes.forEach(r => { r.cut = true; });
    Object.assign(S.candy, { attached: false, x: S.booha.x, y: S.booha.y - 150, vx: 0, vy: 5 });
    while (!S.won) step();
  };
  T.startGame();
  S.levelIndex = 5; T.buildLevel(5); feed(1);
  for (let i = 0; i < 190; i++) step();
  assert.strictEqual(shelf.items.length, 6, 'the card shows the six Forest levels');
  assert.strictEqual(shelf.items[5].stars, 1);
  const score = S.campaignScore, next = saved.stats.feed_booha.currentLevel;
  shelf.pick(2);
  assert.strictEqual(S.levelIndex, 2); feed(3);
  for (let i = 0; i < 130; i++) step();
  assert.strictEqual(shelf.items && shelf.items[2].stars, 3, 'back on the card with the new stars');
  assert.strictEqual(S.campaignScore, score, 'a second try adds no score');
  assert.strictEqual(saved.stats.feed_booha.currentLevel, next, 'and does not move the save back');
  T.nextLevel();
  assert.strictEqual(S.levelIndex, 6, 'Next opens the next room');
}

// Old saves: the right room. Stars of levels that no longer exist don't count.
for (const [before, after] of [[0, 0], [5, 3], [9, 5], [10, 6], [19, 11], [20, 12], [29, 17], [30, 18], [49, 37]]) {
  const { S, saved, T } = boot(1180, 820, { version: 1, currentLevel: before, levelStars: { 1: 3, 12: 3, 32: 3 }, totalStars: 9 });
  assert.strictEqual(S.levelIndex, after, `old level ${before + 1}`);
  T.startGame();
  assert.strictEqual(saved.stats.feed_booha.version, 3);
  assert.strictEqual(saved.stats.feed_booha.currentLevel, after, 'moved once, not again');
  assert.strictEqual(saved.stats.feed_booha.totalStars, 3);
}

console.log(`Feed Booha pass 3 test passed (frames to win / for all lights): ${report.join(', ')}`);
