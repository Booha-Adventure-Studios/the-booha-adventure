#!/usr/bin/env node
'use strict';

// Millersburg Pass 1 (Dec 2026): the courthouse on the maze at the old Juku
// tree spot (757,305). It opens only when today's Daily Check is done (a
// "Skip today" does not count) and nine maze games are done this week in one
// curriculum. Runs the real daily-check, score-system and unlock-system code
// against a fake save, plus the entrance module itself.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

const TODAY = '2026-12-04';

function weeklyCompleted(counts) {
  const completedGames = {};
  Object.entries(counts).forEach(([curr, n]) => {
    for (let i = 1; i <= n; i++) completedGames[`${curr}:game${i}`] = true;
  });
  return completedGames;
}

function world({ checkIn, events, counts, devSession }) {
  const save = {
    meta: { checkIn: checkIn || {}, events: events || {} },
    weekly: { completedGames: weeklyCompleted(counts || {}) },
    scores: {},
    unlocks: {},
  };
  const systems = {};
  const BoohaAdventure = {
    save: { load: () => save, patch() {}, patchDeep() {} },
    registerSystem(name, api) { systems[name] = api; },
    get scores() { return systems.scoreSystem; },
  };
  const images = [];
  const window = {
    BoohaAdventure,
    BoohaSaveFile: { load: () => save },
    BOOHA_MEDIA: { audioRoot: 'https://example.test/audio-2027' },
    CALENDAR: { getTodayKey: () => TODAY },
    setInterval() { return 0; },
  };
  const document = {
    body: { appendChild() {} },
    createElement: () => ({ style: {}, setAttribute() {}, addEventListener() {}, classList: { add() {}, remove() {} } }),
    getElementById: () => null,
    dispatchEvent() {},
  };
  const ctx = {
    window, document, BoohaAdventure, CALENDAR: window.CALENDAR, console, Date, Math, JSON,
    localStorage: { getItem: () => null, setItem() {} },
    sessionStorage: { getItem: (k) => (devSession && k === 'booha_dev_worlds' ? '1' : null), setItem() {} },
    CustomEvent: function CustomEvent() {},
  };
  vm.createContext(ctx);
  for (const file of ['js/daily-check.js', 'js/core/score-system.js', 'js/core/unlock-system.js', 'js/core/maze-world-entrances.js']) {
    vm.runInContext(read(file), ctx, { filename: file });
  }
  // const declarations do not land on the window object inside vm.
  window.BoohaUnlockSystem = vm.runInContext('BoohaUnlockSystem', ctx);
  const entrances = window.BoohaMazeEntrances;
  entrances.init({ makeImage: (src) => { const img = { src }; images.push(img); return img; }, ensureImage: (img) => img });
  return { entrances, images, millersburg: entrances.ENTRANCES.find((e) => e.id === 'millersburg') };
}

const done = { [TODAY]: { st: 'done', pct: 100, curr: 'pb' } };

// 1. Spot, art and destination.
{
  const { millersburg } = world({});
  assert(millersburg, 'Millersburg is a maze entrance');
  assert.deepStrictEqual([millersburg.ix, millersburg.iy], [757, 305], 'the courthouse uses the old Juku tree spot');
  assert.strictEqual(millersburg.href, 'millersburg.html?from=maze');
  for (const src of [millersburg.dormantSrc, millersburg.openSrc]) {
    assert(fs.existsSync(path.join(root, src)), `${src} exists`);
  }
  assert(fs.existsSync(path.join(root, 'millersburg.html')), 'millersburg.html exists');
}

// 2. Gate: both parts are needed, and a skipped Daily Check does not count.
const cases = [
  { name: 'nothing done', checkIn: {}, counts: { pb: 3 }, open: false, daily: false, weekly: false },
  { name: 'Daily Check only', checkIn: done, counts: { pb: 8 }, open: false, daily: true, weekly: false },
  { name: 'nine games only', checkIn: {}, counts: { pb: 9 }, open: false, daily: false, weekly: true },
  { name: 'both done', checkIn: done, counts: { pb: 9 }, open: true, daily: true, weekly: true },
  { name: 'nine in another curriculum', checkIn: done, counts: { pb: 4, br: 9 }, open: true, daily: true, weekly: true },
  { name: 'nine spread across curricula', checkIn: done, counts: { pb: 5, br: 4 }, open: false, daily: true, weekly: false },
  { name: 'Skip today (event)', checkIn: {}, events: { [TODAY]: [{ day: TODAY, type: 'student_skip', ts: 1 }] }, counts: { pb: 9 }, open: false, daily: false, weekly: true },
  { name: 'Skip today (legacy record)', checkIn: { [TODAY]: { st: 'skip' } }, counts: { pb: 9 }, open: false, daily: false, weekly: true },
  { name: 'done yesterday only', checkIn: { '2026-12-03': { st: 'done', pct: 90 } }, counts: { pb: 9 }, open: false, daily: false, weekly: true },
];
for (const c of cases) {
  const { entrances, millersburg } = world(c);
  const state = entrances.gateState(millersburg, true);
  assert.strictEqual(state.open, c.open, `${c.name}: open is ${c.open}`);
  assert.strictEqual(state.dailyDone, c.daily, `${c.name}: Daily Check part`);
  assert.strictEqual(state.weeklyDone, c.weekly, `${c.name}: nine-games part`);
}

// 3. The dev worlds switch (sessionStorage booha_dev_worlds=1) opens it for
// testing without a Daily Check.
{
  const { entrances, millersburg } = world({ counts: {}, devSession: true });
  assert.strictEqual(entrances.isOpen(millersburg, true), true, 'dev worlds switch opens Millersburg');
}

// 4. Hit target: around the courthouse, not far away.
{
  const { entrances } = world({});
  assert.strictEqual(entrances.hitAt(757, 305).id, 'millersburg');
  assert.strictEqual(entrances.hitAt(770, 290).id, 'millersburg');
  assert.strictEqual(entrances.hitAt(535, 300), null, 'the Karasuki tree is not Millersburg');
  assert.strictEqual(entrances.hitAt(757, 400), null);
}

// 5. Art loads with the maze's deferred visuals, not at page load.
{
  const { entrances, images } = world({});
  assert.strictEqual(images.length, 0, 'no entrance art is requested before the maze visuals');
  entrances.requestVisuals();
  assert.deepStrictEqual(images.map((i) => i.src).sort(), [
    'assets/img/millersburg-encounters/portal-dormant.webp',
    'assets/img/millersburg-encounters/portal-open.webp',
  ]);
}

// 6. maze.html wiring.
{
  const maze = read('maze.html');
  const order = ['js/core/adventure-core.js', 'js/core/save-file.js', 'js/core/score-system.js',
    'js/core/unlock-system.js', 'js/daily-check.js', 'js/core/maze-world-entrances.js']
    .map((f) => maze.indexOf(`<script src="./${f}"></script>`));
  assert(order.every((i) => i >= 0), 'maze loads the gate scripts and the entrance module');
  assert.deepStrictEqual([...order].sort((a, b) => a - b), order, 'maze loads them in dependency order');
  assert.match(maze, /const RETIRED_TREE_SPOTS=\[\[979,305\]\];/,
    '(757,305) is no longer retired, so a return from Millersburg lands at the courthouse');
  assert.match(maze, /sessionStorage\.setItem\('booha_return_ix',String\(ent\.ix\)\);/, 'leaving saves the entrance as the return spot');
  assert.match(maze, /if\(!mazeEntrances\.isOpen\(ent,true\)\)\{mazeEntrances\.showClosed\(ent\);return;\}/,
    'arrival re-checks the gate and explains a closed entrance');
  assert.match(maze, /\|\| !!\(mazeEntrances&&mazeEntrances\.isMessageOpen\(\)\)/, 'the closed message blocks maze taps like other popups');
  assert.match(maze, /if\(mazeEntrances\)mazeEntrances\.requestVisuals\(\);/, 'entrance art follows the deferred maze visuals');
}

// 7. World return marker knows Millersburg.
assert.match(read('js/core/world-return.js'), /millersburg: 'millersburg\.html'/);

// 8. Content rules: no em dashes in the entrance copy.
assert(!read('js/core/maze-world-entrances.js').includes('—'), 'no em dashes in entrance copy');

console.log('Millersburg entrance test passed: courthouse spot, gate (Daily Check + nine games, skips excluded), hit target, deferred art, maze wiring.');
