#!/usr/bin/env node
'use strict';

// Millersburg Pass 1 (Dec 2026): the courthouse on the maze at (793,292),
// between the Week 19 and Week 22 checkpoints. It opens only when this month
// has a question bank, today's Daily Check is done (a "Skip today" does not
// count) and nine maze games are done this week in one curriculum. Runs the
// real daily-check, score-system, unlock-system and question code against a
// fake save, plus the entrance module and its door popup on a tiny fake DOM.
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

// held: true runs the file with MILLERSBURG_RELEASED = false (the testing
// hold); otherwise with it true (released). The switch is set explicitly
// either way, so these tests do not depend on what the file ships with.
function world({ checkIn, events, counts, devSession, monthSlug, held }) {
  const store = new Map(devSession ? [['booha_dev_worlds', '1']] : []);
  const sessionStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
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
    sessionStorage,
    CALENDAR: { getTodayKey: () => TODAY, getCurrentCurriculumWeek: () => ({ monthSlug: monthSlug || 'december', weekNumber: 1 }) },
    setInterval() { return 0; },
  };
  const document = {
    body: fakeNode('body'),
    createElement: (tag) => fakeNode(tag),
    getElementById: () => null,
    dispatchEvent() {},
  };
  const ctx = {
    window, document, BoohaAdventure, CALENDAR: window.CALENDAR, console, Date, Math, JSON,
    localStorage: { getItem: () => null, setItem() {} },
    sessionStorage,
    CustomEvent: function CustomEvent() {},
  };
  vm.createContext(ctx);
  for (const file of ['js/daily-check.js', 'js/core/score-system.js', 'js/core/unlock-system.js', 'js/millersburg-questions.js', 'js/core/maze-world-entrances.js']) {
    let src = read(file);
    if (file === 'js/core/maze-world-entrances.js') {
      const SWITCH = /const MILLERSBURG_RELEASED = (true|false);/;
      assert(SWITCH.test(src), 'release switch is present');
      src = src.replace(SWITCH, `const MILLERSBURG_RELEASED = ${held ? 'false' : 'true'};`);
    }
    vm.runInContext(src, ctx, { filename: file });
  }
  // const declarations do not land on the window object inside vm.
  window.BoohaUnlockSystem = vm.runInContext('BoohaUnlockSystem', ctx);
  const entrances = window.BoohaMazeEntrances;
  entrances.init({ makeImage: (src) => { const img = { src }; images.push(img); return img; }, ensureImage: (img) => img });
  return { entrances, images, document, millersburg: entrances.ENTRANCES.find((e) => e.id === 'millersburg') };
}

// Just enough DOM for the door popup: classes, children, text, clicks.
function fakeNode(tag) {
  const node = {
    tagName: tag, children: [], className: '', hidden: false, style: {}, attrs: {}, listeners: {}, offsetWidth: 1,
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); },
    appendChild(child) { this.children.push(child); child.parent = this; return child; },
    click() { (this.listeners.click || []).forEach((f) => f({ target: this })); },
    querySelector(sel) { return this.find((n) => (` ${n.className} `).includes(` ${sel.slice(1)} `)); },
    find(test) { for (const c of this.children) { if (test(c)) return c; const hit = c.find(test); if (hit) return hit; } return null; },
    all(test, out = []) { this.children.forEach((c) => { if (test(c)) out.push(c); c.all(test, out); }); return out; },
  };
  node.classList = {
    add: (...cs) => { const set = new Set(node.className.split(' ').filter(Boolean)); cs.forEach((c) => set.add(c)); node.className = [...set].join(' '); },
    remove: (...cs) => { node.className = node.className.split(' ').filter((c) => c && !cs.includes(c)).join(' '); },
    contains: (c) => node.className.split(' ').includes(c),
  };
  Object.defineProperty(node, 'textContent', {
    get() { return this._text || ''; },
    set(v) { this._text = v; if (v === '') this.children = []; },
  });
  return node;
}

const done = { [TODAY]: { st: 'done', pct: 100, curr: 'pb' } };

// 1. Spot, art and destination.
{
  const { millersburg } = world({});
  assert(millersburg, 'Millersburg is a maze entrance');
  assert.deepStrictEqual([millersburg.ix, millersburg.iy], [793, 292], 'the courthouse sits between the Week 19 and Week 22 checkpoints');
  assert.strictEqual(millersburg.href, 'millersburg.html?from=maze');
  for (const src of [millersburg.dormantSrc, millersburg.openSrc, millersburg.lurkerSrc]) {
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

// 2b. A month with no question bank keeps it closed, even with everything done.
{
  const { entrances, millersburg } = world({ checkIn: done, counts: { pb: 9 }, monthSlug: 'march' });
  const state = entrances.gateState(millersburg, true);
  assert.strictEqual(state.open, false, 'no March bank: closed');
  assert.strictEqual(state.monthReady, false);
}

// 2c. The games count shows the best curriculum this week.
{
  const { entrances, millersburg } = world({ checkIn: {}, counts: { pb: 4, br: 6, bc: 2 } });
  assert.strictEqual(entrances.gateState(millersburg, true).gamesDone, 6);
}

// 2d. Testing hold (switch off): students see the courthouse and a "coming
//     soon" door but cannot enter, even with every step done. The console
//     DEV unlock opens it for this tab only; devLock closes it again.
{
  const { entrances, millersburg, document } = world({ checkIn: done, counts: { pb: 9 }, held: true });
  const state = entrances.gateState(millersburg, true);
  assert.strictEqual(state.released, false, 'the hold switch is off');
  assert.strictEqual(state.open, false, 'held: closed to students with every step done');
  entrances.showDoor(millersburg, () => assert.fail('a held door never leaves'));
  const door = document.body.children.find((n) => n.className.includes('mz-door'));
  assert(door.classList.contains('is-locked'));
  assert.strictEqual(door.querySelector('.mz-door-en').textContent, 'Coming soon.');
  assert.strictEqual(door.querySelector('.mz-door-steps').hidden, true, 'no steps while held');
  entrances.closeMessage();

  assert.match(entrances.devUnlock(), /DEV unlock on/);
  assert.strictEqual(entrances.isOpen(millersburg), true, 'devUnlock opens it at once');
  assert.strictEqual(entrances.gateState(millersburg).dev, true);
  assert.match(entrances.devLock(), /DEV unlock off/);
  assert.strictEqual(entrances.isOpen(millersburg), false, 'devLock closes it again');
}
{
  const { entrances, millersburg } = world({ checkIn: {}, counts: {}, held: true });
  entrances.devUnlock();
  assert.strictEqual(entrances.isOpen(millersburg, true), true, 'DEV unlock skips the Daily Check and games too');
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
  assert.strictEqual(entrances.hitAt(793, 292).id, 'millersburg');
  assert.strictEqual(entrances.hitAt(810, 280).id, 'millersburg');
  assert.strictEqual(entrances.hitAt(535, 300), null, 'the Karasuki tree is not Millersburg');
  assert.strictEqual(entrances.hitAt(761, 354), null, 'the Week 19 checkpoint is outside the courthouse target');
  assert.strictEqual(entrances.hitAt(825, 352), null, 'the Week 22 checkpoint is outside the courthouse target');
}

// 5. Art loads with the maze's deferred visuals, not at page load.
{
  const { entrances, images } = world({});
  assert.strictEqual(images.length, 0, 'no entrance art is requested before the maze visuals');
  entrances.requestVisuals();
  assert.deepStrictEqual(images.map((i) => i.src).sort(), [
    'assets/img/millersburg-encounters/portal-dormant.webp',
    'assets/img/millersburg-encounters/portal-open.webp',
    'assets/img/talk-time/house.webp',   // the Talk Time House, open since Dec 2026
  ]);
}

// 5b. Door popup: locked shows the steps and a games count; open shows ENTER,
//     and ENTER checks the gate once more before leaving.
{
  const { entrances, millersburg, document } = world({ checkIn: done, counts: { pb: 6 } });
  entrances.showDoor(millersburg, () => assert.fail('a locked door never leaves'));
  const door = document.body.children.find((n) => n.className.includes('mz-door'));
  assert(door && entrances.isMessageOpen(), 'door popup is showing');
  assert(door.classList.contains('is-locked'));
  assert.strictEqual(door.querySelector('.mz-door-en').textContent, 'The door is locked.');
  assert.strictEqual(door.querySelector('.mz-door-house').src, millersburg.dormantSrc);
  const rows = door.querySelector('.mz-door-steps').children;
  assert.strictEqual(rows.length, 2, 'two steps listed');
  assert.strictEqual(rows[0].className, 'is-done');
  assert.strictEqual(rows[0].querySelector('.mz-door-stamp').textContent, '済');
  assert.strictEqual(rows[1].querySelector('.mz-door-stamp').textContent, '6 / 9');
  assert.strictEqual(rows[1].all((n) => n.tagName === 'i' && n.className === 'on').length, 6, 'six of nine pips lit');
  assert.strictEqual(door.querySelector('.mz-door-secondary').hidden, true, 'locked: one button');
  door.querySelector('.mz-door-primary').click();
  assert.strictEqual(entrances.isMessageOpen(), false, 'OK closes it');
}
{
  const { entrances, millersburg, document } = world({ checkIn: done, counts: { br: 9 } });
  let left = 0;
  entrances.showDoor(millersburg, () => { left++; });
  const door = document.body.children.find((n) => n.className.includes('mz-door'));
  assert(door.classList.contains('is-open'));
  assert.strictEqual(door.querySelector('.mz-door-en').textContent, 'The door is open!');
  assert.strictEqual(door.querySelector('.mz-door-primary').textContent, 'ENTER');
  assert.strictEqual(door.querySelector('.mz-door-steps').hidden, true);
  door.querySelector('.mz-door-primary').click();
  assert.strictEqual(left, 1, 'ENTER leaves for Millersburg');
}
{
  const { entrances, millersburg, document } = world({ checkIn: done, counts: { pb: 9 }, monthSlug: 'march' });
  entrances.showDoor(millersburg, () => {});
  const door = document.body.children.find((n) => n.className.includes('mz-door'));
  assert.strictEqual(door.querySelector('.mz-door-en').textContent, 'The town is asleep this month.');
  assert.strictEqual(door.querySelector('.mz-door-steps').hidden, true, 'no steps when the month is not ready');
}

// 6. maze.html wiring.
{
  const maze = read('maze.html');
  const order = ['js/core/adventure-core.js', 'js/core/save-file.js', 'js/core/score-system.js',
    'js/core/unlock-system.js', 'js/daily-check.js', 'js/millersburg-questions.js', 'js/core/maze-world-entrances.js']
    .map((f) => maze.indexOf(`<script src="./${f}"></script>`));
  assert(order.every((i) => i >= 0), 'maze loads the gate scripts and the entrance module');
  assert.deepStrictEqual([...order].sort((a, b) => a - b), order, 'maze loads them in dependency order');
  assert.match(maze, /const RETIRED_TREE_SPOTS=\[\[979,305\],\[757,305\]\];/,
    'old tree spots stay retired; the courthouse spot (793,292) is not in the list');
  assert.match(maze, /sessionStorage\.setItem\('booha_return_ix',String\(ent\.ix\)\);/, 'leaving saves the entrance as the return spot');
  assert.match(maze, /mazeEntrances\.showDoor\(ent,\(\)=>leaveForEntrance\(ent\)\);/,
    'arrival opens the door popup; ENTER leaves');
  assert.match(maze, /\|\| !!\(mazeEntrances&&mazeEntrances\.isMessageOpen\(\)\)/, 'the closed message blocks maze taps like other popups');
  assert.match(maze, /if\(mazeEntrances\)mazeEntrances\.requestVisuals\(\);/, 'entrance art follows the deferred maze visuals');
}

// 7. World return marker knows Millersburg.
assert.match(read('js/core/world-return.js'), /millersburg: 'millersburg\.html'/);

// 8. Content rules: no em dashes or emoji in the entrance copy; motion can be turned off.
const entranceSrc = read('js/core/maze-world-entrances.js');
assert(!entranceSrc.includes('\u2014'), 'no em dashes in entrance copy');
assert(!/\p{Extended_Pictographic}/u.test(entranceSrc), 'no emoji in entrance copy');
assert.match(read('theme/maze.css'), /@media \(prefers-reduced-motion: reduce\)\{\s*\.mz-door \*/, 'door animations stop for reduced motion');

console.log('Millersburg entrance test passed: courthouse spot, gate (month bank + Daily Check + nine games, skips excluded), hit target, door popup, deferred art, maze wiring.');
