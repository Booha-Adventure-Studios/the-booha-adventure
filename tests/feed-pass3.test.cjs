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
  const listeners = {}, shelf = {}, records = [];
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
    location: { search: '', reloads: 0, reload() { this.reloads++; } }, setTimeout: setTimer, clearTimeout: clearTimer, devicePixelRatio: 2, innerWidth: width, innerHeight: height,
    matchMedia: () => ({ matches: false }), BOOHA_READY: true, addEventListener: (type, fn) => { listeners[`window:${type}`] = fn; },
    BoohaAdventure: { save: { load: () => JSON.parse(JSON.stringify(saved)), save: data => { Object.assign(saved, JSON.parse(JSON.stringify(data))); return true; } } },
    BoohaScoreSystem: { submit() {}, getHighScore: () => 0 },
    ArcadeMenu: { sound() {}, unlocked: () => true, exit: () => ({ url: '' }) },
    FeedCards: { init(h) { shelf.press = h; shelf.pick = h.pick; }, home(d) { shelf.home = d; shelf.items = null; shelf.card = 'homeCard'; }, room(d) { shelf.room = d; shelf.items = d.items; shelf.card = 'roomCard'; },
      pause(d) { shelf.pause = d; shelf.card = 'pauseCard'; }, miss(d) { shelf.miss = d; shelf.card = 'missCard'; }, end(d) { shelf.end = d; shelf.items = null; shelf.card = 'endCard'; }, hide() { shelf.items = shelf.card = null; }, isOpen: () => !!shelf.card, current: () => shelf.card }
  };
  const box = {
    window, console, Math, URLSearchParams, navigator: {}, performance: { now: () => now }, BoohaAdventure: window.BoohaAdventure,
    setTimeout: setTimer, clearTimeout: clearTimer, requestAnimationFrame() {}, CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } }, Image: class {},
    document: { getElementById: element, createElement: () => element('new'), querySelector: () => null, addEventListener() {}, dispatchEvent(event) {
      if (event.type !== 'booha:gameEnd') return;
      const detail = event.detail, api = window.BoohaAdventure.save, data = api.load();
      Object.assign(data.stats, detail.progress.stats);
      detail.saved = api.save(data);
      if (detail.saved) records.push(detail);
    } }
  };
  vm.createContext(box);
  for (const f of ['feed-sound', 'feed-songs', 'feed-music', 'feed-pop', 'feed-stage', 'feed-reward', 'feed-props', 'feed-finale', 'feed-rooms']) vm.runInContext(read(`js/${f}.js`), box);
  const engine = read('js/feed_booha_1.js'), at = engine.lastIndexOf('  boot();');
  vm.runInContext(engine.slice(0, at) + 'window.T = { state, update, tryCutRope, activateFan, startGame, buildLevel, nextLevel, frame, pauseGame, tickSound };\n' + engine.slice(at), box);
  const step = () => { now += 16.667; timers.filter(t => t.at <= now).forEach(t => { clearTimer(t.id); t.fn(); }); window.T.update(16.667); };
  return { window, T: window.T, S: window.T.state, step, listeners, shelf, saved, records, forget() { timers = []; window.FeedFinale.stop(); } };
}

// Try every moment for the last cut, from one frame to another. The earlier ropes are
// cut at fixed frames; fans are tapped just before the last cut. The level runs once:
// at each moment the game is copied, played to the end, and put back.
// Gives the lights of a win, -1 for a miss, -2 for a candy that never lands.
function sweep(game, index, early, from, to, by, noFans) {
  const { T, S, step } = game, out = [], last = early.length;
  out.untouched = 0;                                   // wins without the jelly or the pendulum
  T.buildLevel(index);
  while (S.enterMs > 0) step();
  for (let f = 0; f < to; f++) {
    early.forEach((at, rope) => { if (at === f) T.tryCutRope(S.ropes[rope]); });
    if (f >= from && (f - from) % by === 0) {
      const before = JSON.stringify(S);
      if (!noFans) S.objects.forEach(o => { if (o.type === 'fan') T.activateFan(o); });
      T.tryCutRope(S.ropes[last]);
      let steps = 0;
      while (!S.won && !S.lost && steps++ < 2500) step();
      out.push(S.won ? S.lightsGot : S.lost ? -1 : -2);
      if (S.won && !S.objects.some(o => o.hits)) out.untouched++;
      game.forget();
      Object.assign(S, JSON.parse(before));
    }
    step();
  }
  return out;
}
const longest = list => { let best = 0, run = 0; for (const ok of list) { run = ok ? run + 1 : 0; best = Math.max(best, run); } return best; };

const report = [];
for (const [kind, w, h] of [['wide', 1180, 820], ['tall', 390, 844]]) {
  const game = boot(w, h), levels = game.window.FEED_BOOHA_LEVELS;
  game.S.started = true;
  levels.forEach((level, index) => {
    const layout = level[kind], ropes = layout.ropes.length, name = `${level.id} ${kind}`;
    const stage = kind === 'wide' ? { W: 1200, H: 800 } : { W: 540, H: 960 };
    assert.strictEqual(layout.lights.length, 3, `${name}: three lights`);
    layout.lights.forEach(l => assert.ok(l.x > 40 && l.x < stage.W - 40 && l.y > 100 && l.y < layout.booha.y - 60, `${name}: lights are in reach`));
    if (kind === 'wide') assert.ok((layout.booha.range ? layout.booha.range.min : layout.booha.x) >= 250, `${name}: Booha stays clear of the corner buttons`);
    const early = [[], [5], [5, 60]][ropes - 1], start = early.length ? early[early.length - 1] : 0;
    const swings = layout.objects.some(o => o.type === 'pendulum'), moves = layout.booha.range || layout.ropes[0].moth || swings;
    const first = sweep(game, index, early, start + 1, start + (moves ? 700 : 260), 1);
    assert.ok(!first.includes(-2), `${name}: the candy always lands`);
    const win = longest(first.map(n => n >= 0)), full = longest(first.map(n => n === 3)), some = first.filter(n => n >= 0);
    assert.ok(win >= 8, `${name}: at least 8 frames to win in (${win})`);
    assert.ok(full >= 5, `${name}: at least 5 frames for all three lights (${full})`);
    assert.ok(some.some(n => n < 3), `${name}: a careless win misses a light`);
    if (ropes === 1) assert.ok(sweep(game, index, early, 2400, moves ? 3100 : 2660, 1).some(n => n === 3), `${name}: still perfect after 40 seconds of waiting`);
    // The thing in the room matters: hardly any cut wins without it.
    if (layout.objects.length) {
      const jelly = layout.objects.some(o => o.type !== 'fan');      // jelly or pendulum: the candy must touch one
      const wins = some.length, without = jelly ? first.untouched : sweep(game, index, early, start + 1, start + (moves ? 700 : 260), 1, true).filter(n => n >= 0).length;
      assert.ok(without <= wins * 0.6, `${name}: needs its ${jelly ? 'jelly or pendulum' : 'fan'} (${without} without, ${wins} with)`);
    }
    report.push(`${name} ${win}/${full}`);
  });
}

// Rooms: order, pictures, and where each one ends.
{
  const game = boot(1180, 820), { FEED_ROOMS: rooms, FEED_BOOHA_LEVELS: levels } = game.window;
  assert.strictEqual(rooms.length, 5);
  assert.strictEqual(levels.length, 30, 'five rooms of six');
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
  const score = S.campaignScore, next = saved.stats.feed_booha.currentLevel, streak = S.streak;
  shelf.pick(2);
  assert.strictEqual(S.levelIndex, 2); feed(3);
  for (let i = 0; i < 130; i++) step();
  assert.strictEqual(shelf.items && shelf.items[2].stars, 3, 'back on the card with the new stars');
  assert.strictEqual(S.campaignScore, score, 'a second try adds no score');
  assert.strictEqual(S.streak, streak, 'a replay cannot increase the campaign streak');
  assert.strictEqual(saved.stats.feed_booha.bestStreak, streak, 'a replay cannot increase the best streak');
  assert.strictEqual(saved.stats.feed_booha.currentLevel, next, 'and does not move the save back');
  T.nextLevel();
  assert.strictEqual(S.levelIndex, 6, 'Next opens the next room');
}

// A clasp holds for a second after the cut, then opens.
{
  const game = boot(1180, 820), { T, S, step } = game;
  T.startGame(); T.buildLevel(18);
  while (S.enterMs > 0) step();
  const rope = S.ropes[0];
  assert.strictEqual(T.tryCutRope(rope), true);
  assert.strictEqual(T.tryCutRope(rope), false, 'a second tap does nothing');
  for (let i = 0; i < 60; i++) step();
  assert.ok(S.candy.attached && rope.pending, 'still holding after 60 steps');
  step();
  assert.ok(!S.candy.attached && rope.cut, 'then the candy falls');
}

// The end: the giant candy, the burp, the rain, and the last card. Then a new game.
{
  const game = boot(1180, 820, { version: 4, currentLevel: 29, levelStars: { 'forest-1': 3 }, currentScore: 500 }), { T, S, step, shelf, saved } = game;
  T.startGame();
  assert.ok(S.candy.r > 60, 'the last candy is enormous');
  while (S.enterMs > 0) step();
  S.ropes.forEach(rope => { rope.cut = true; });
  Object.assign(S.candy, { attached: false, x: S.booha.x, y: S.booha.y - 250, vx: 0, vy: 5 });
  while (!S.won) step();
  assert.strictEqual(saved.stats.feed_booha.campaignComplete, true, 'saved before the show starts');
  for (let i = 0; i < 520; i++) step();
  assert.ok(!shelf.end && game.window.FeedFinale.isOn(), 'the show is on');
  for (let i = 0; i < 150; i++) step();
  assert.ok(shelf.card === 'endCard' && shelf.end.all === 90 && shelf.end.stars === saved.stats.feed_booha.totalStars);
  T.startGame();
  assert.ok(S.levelIndex === 0 && !game.window.FeedFinale.isOn(), 'Play starts again from Level 1');
  assert.strictEqual(saved.stats.feed_booha.levelStars['forest-1'], 3, 'and keeps the stars');
}

// Old saves: the right room. Stars of levels that no longer exist don't count.
for (const [before, after] of [[0, 0], [5, 3], [9, 5], [10, 6], [19, 11], [20, 12], [29, 17], [30, 18], [39, 23], [40, 24], [49, 29]]) {
  const { S, saved, T } = boot(1180, 820, { version: 1, currentLevel: before, levelStars: { 1: 3, 32: 3, 'forest-2': 3 }, totalStars: 9 });
  assert.strictEqual(S.levelIndex, after, `old level ${before + 1}`);
  T.startGame();
  assert.strictEqual(saved.stats.feed_booha.version, 4);
  assert.strictEqual(saved.stats.feed_booha.currentLevel, after, 'moved once, not again');
  assert.strictEqual(saved.stats.feed_booha.totalStars, 3);
}

// An earlier room cannot refill the remaining helpers in the current room.
{
  const { T, S, saved, shelf } = boot(1180, 820, { version: 4, currentLevel: 6, furthest: 6, continuesChapter: 2, continuesLeft: 1 });
  T.startGame();
  assert.strictEqual(S.continuesLeft, 1);
  shelf.press.home(); shelf.press.openRoom(0); shelf.pick(0);
  assert.strictEqual(S.continuesLeft, 3);
  shelf.press.home(); T.startGame();
  assert.strictEqual(S.continuesLeft, 1);
  shelf.press.helper();
  assert.strictEqual(S.continuesLeft, 0);
  const resumed = boot(1180, 820, JSON.parse(JSON.stringify(saved.stats.feed_booha)));
  resumed.T.startGame();
  assert.strictEqual(resumed.S.continuesLeft, 0);
}

// A light touched in the same physics tick as the catch is included in the award.
{
  const { T, S, saved, step } = boot(1180, 820);
  T.startGame();
  while (S.enterMs > 0) step();
  S.lights.forEach((l, i) => Object.assign(l, { x: i ? -1000 : S.booha.x, y: S.booha.y - 12, got: false }));
  Object.assign(S.candy, { attached: false, x: S.booha.x, y: S.booha.y - 12, vx: 0, vy: 0 });
  step();
  assert.ok(S.won);
  assert.strictEqual(S.starsWon, 1);
  assert.strictEqual(saved.stats.feed_booha.levelStars['forest-1'], 1);
}

// Resumed runs submit the time already spent plus the final attempt. Old
// campaigns cannot produce a best time when their previous duration is unknown.
for (const elapsed of [12000, null]) {
  const stats = { version: 4, currentLevel: 29, currentScore: 500 };
  if (elapsed !== null) stats.campaignElapsedMs = elapsed;
  const { T, S, records, saved, step } = boot(1180, 820, stats);
  T.startGame();
  while (S.enterMs > 0) step();
  Object.assign(S.candy, { attached: false, x: S.booha.x, y: S.booha.y - 12, vx: 0, vy: 0 });
  step();
  assert.ok(S.won);
  assert.strictEqual(records.length, 1);
  assert.strictEqual(records[0].completed, true);
  if (elapsed === null) assert.strictEqual(records[0].time, null);
  else assert.ok(records[0].time > elapsed && records[0].time < elapsed + 1000);
  assert.strictEqual(records[0].time, saved.stats.feed_booha.campaignElapsedMs === null ? null : Math.round(saved.stats.feed_booha.campaignElapsedMs));
}

// Cancel and lost capture discard the final gesture instead of cutting a rope.
{
  const { T, S, step, listeners, window } = boot(1180, 820);
  T.startGame();
  while (S.enterMs > 0) step();
  const rope = S.ropes[0], stage = window.FeedStage;
  const evt = (x, y, pointerId = 1) => ({ pointerId, button: 0, clientX: (x - stage.view.left) * stage.scale,
    clientY: (y - stage.view.top) * stage.scale, preventDefault() {} });
  const point = evt((rope.anchor.x + S.candy.x) / 2, (rope.anchor.y + S.candy.y) / 2);
  const dispatch = (type, event) => listeners[`gameCanvas:${type}`](event);
  dispatch('pointerdown', point); dispatch('pointercancel', point); dispatch('pointerup', point);
  assert.strictEqual(S.cutCount, 0);
  dispatch('pointerdown', point); dispatch('lostpointercapture', point); dispatch('pointerup', point);
  assert.strictEqual(S.cutCount, 0);
  dispatch('pointerdown', point); dispatch('pointerup', { ...point, pointerId: 2 });
  assert.strictEqual(S.cutCount, 0);
  dispatch('pointerup', point);
  assert.strictEqual(S.cutCount, 1, 'an actual finished tap still cuts');
}

// Helpers survive a rotation, including while paused. A layout change is
// still the same attempt and cannot restart the paused campaign clock.
{
  const { T, S, saved, shelf, window, listeners, step } = boot(1180, 820);
  T.startGame(); shelf.press.helper();
  while (S.enterMs > 0) step();
  T.pauseGame();
  const elapsed = saved.stats.feed_booha.campaignElapsedMs, attempts = saved.stats.feed_booha.attempts;
  assert.ok(S.continueAssist);
  assert.strictEqual(S.continuesLeft, 2);
  window.innerWidth = 390; window.innerHeight = 844; listeners['window:resize']();
  assert.strictEqual(window.FeedStage.kind, 'tall');
  assert.ok(S.continueAssist, 'the spent helper is still active');
  assert.strictEqual(S.continuesLeft, 2);
  assert.strictEqual(S.campaignStartedAt, null);
  assert.strictEqual(saved.stats.feed_booha.campaignElapsedMs, elapsed);
  assert.strictEqual(saved.stats.feed_booha.attempts, attempts);
  shelf.press.resume();
  assert.notStrictEqual(S.campaignStartedAt, null);
}

// Retry and Helper recheck access before building a new attempt or spending
// charges. A catch from an expired run is never submitted or recorded.
for (const action of ['retry', 'helper']) {
  const { T, S, saved, shelf, window } = boot(1180, 820);
  T.startGame();
  const attempts = saved.stats.feed_booha.attempts, helpers = S.continuesLeft;
  window.ArcadeMenu.unlocked = () => false;
  shelf.press[action]();
  assert.strictEqual(window.location.reloads, 1);
  assert.strictEqual(saved.stats.feed_booha.attempts, attempts);
  assert.strictEqual(S.continuesLeft, helpers);
}
{
  const { T, S, saved, records, window, step } = boot(1180, 820);
  T.startGame(); while (S.enterMs > 0) step();
  window.ArcadeMenu.unlocked = () => false;
  Object.assign(S.candy, { attached: false, x: S.booha.x, y: S.booha.y - 12, vx: 0, vy: 0 });
  step();
  assert.strictEqual(records.length, 0);
  assert.strictEqual(saved.stats.feed_booha.currentLevel, 0);
  assert.strictEqual(window.location.reloads, 1);
}
{
  const { T, S, window } = boot(1180, 820);
  let week = 'old-week';
  window.CALENDAR = { getCurrentCurriculumWeek: () => ({}), getCurriculumWeekOccurrenceKey: () => week };
  T.startGame(); week = 'new-week';
  T.frame(1000);
  assert.strictEqual(S.running, false);
  assert.strictEqual(window.location.reloads, 1, 'an active run cannot cross into a new occurrence');
}

// The arcade's high score is the running campaign total, but the lifetime
// total should receive only the points earned in the level that just ended.
{
  const { T, S, records, step } = boot(1180, 820);
  T.startGame();
  for (let i = 0; i < 2; i++) {
    while (S.enterMs > 0) step();
    Object.assign(S.candy, { attached: false, x: S.booha.x, y: S.booha.y - 12, vx: 0, vy: 0 });
    step(); assert.ok(S.won);
    if (i === 0) T.nextLevel();
  }
  assert.strictEqual(records.length, 2);
  assert.strictEqual(records[0].totalScoreDelta, records[0].score);
  assert.strictEqual(records[1].totalScoreDelta, records[1].score - records[0].score);
}

// Pause immediately stops the fall loop and keeps it stopped until play resumes.
{
  const { T, S, shelf, window } = boot(1180, 820);
  let falls = 0, stops = 0;
  window.FeedSound.fall = () => falls++;
  window.FeedSound.endFall = () => stops++;
  T.startGame(); S.candy.attached = false;
  T.tickSound(); assert.strictEqual(falls, 1);
  const before = stops;
  T.pauseGame(); assert.ok(stops > before);
  T.tickSound(); assert.strictEqual(falls, 1);
  shelf.press.resume(); T.tickSound(); assert.strictEqual(falls, 2);
}

console.log(`Feed Booha pass 3 test passed (frames to win / for all lights): ${report.join(', ')}`);


// A catch whose combined save fails waits on the save card and can be
// retried without advancing the campaign, awarding points, or adding a streak.
{
  const { T, S, saved, records, window, shelf, step } = boot(1180, 820);
  T.startGame();
  while (S.enterMs > 0) step();
  const save = window.BoohaAdventure.save.save;
  window.BoohaAdventure.save.save = () => false;
  Object.assign(S.candy, { attached:false, x:S.booha.x, y:S.booha.y - 12, vx:0, vy:0 });
  step();
  assert.ok(shelf.miss.saveFailed);
  assert.strictEqual(saved.stats.feed_booha.currentLevel, 0);
  assert.strictEqual(S.campaignScore, 0);
  assert.strictEqual(S.streak, 0);
  assert.strictEqual(records.length, 0);
  T.nextLevel();
  assert.strictEqual(S.levelIndex, 0);
  window.BoohaAdventure.save.save = save;
  shelf.press.retry();
  assert.strictEqual(records.length, 1);
  assert.strictEqual(saved.stats.feed_booha.currentLevel, 1);
  assert.strictEqual(S.campaignScore, records[0].score);
  assert.strictEqual(S.streak, 1);
}
