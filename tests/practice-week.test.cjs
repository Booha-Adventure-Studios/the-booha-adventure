#!/usr/bin/env node
'use strict';
/* Practice weeks (js/core/practice-week.js) and the Maze's three weeks:
   - games opened from last or next week's page never count for this week;
   - the Maze names last, this and next week correctly, also in January;
   - coming back from a practice week lands on that week;
   - a tap goes to the Karasuki tree only when the tree is the closest. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');

const later = [];   // the app's timers, run by hand in end()
class CustomEvt extends Event { constructor(type, init = {}) { super(type, init); this.detail = init.detail; } }

function app(today, page) {
  const kept = { booha_userid: 'student1' };
  const storage = {
    getItem: k => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = String(v); }, removeItem: k => { delete kept[k]; },
    key: i => Object.keys(kept)[i], get length() { return Object.keys(kept).length; },
  };
  const now = new Date(`${today}T12:00:00+09:00`).getTime();
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const document = new EventTarget();
  Object.assign(document, { readyState: 'complete', getElementById: () => null, querySelector: () => null, documentElement: { dataset: {} } });
  const w = new EventTarget();
  Object.assign(w, {
    localStorage: storage, sessionStorage: storage, document, CustomEvent: CustomEvt, Event, Date: Clock, Intl, URLSearchParams,
    location: { pathname: '/game.html', search: `?week=${page}` }, navigator: {}, setTimeout: fn => { later.push(fn); return later.length; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    console: { log() {}, warn() {}, error: console.error }, GAME_CONFIG: { weekParam: page, curriculum: page.slice(0, 2) },
  });
  w.window = w;
  vm.createContext(w);
  for (const file of ['js/calendar.js', 'js/core/adventure-core.js', 'js/core/save-file.js', 'js/core/game-registry.js',
    'js/core/score-system.js', 'js/core/unlock-system.js', 'js/core/day-record.js', 'js/core/practice-week.js', 'js/game-utils.js']) {
    vm.runInContext(read(file), w, { filename: file });
  }
  w.BoohaAdventure.init();
  return w;
}
const end = (w, saveId, score) => {
  later.length = 0;
  vm.runInContext('window.GAME_UTILS', w).emitGameEnd({ saveId, score, completed: score >= 40 });
  later.splice(0).forEach(fn => fn());
};
const plain = value => JSON.parse(JSON.stringify(value));

// This week's page counts as before.
{
  const w = app('2026-12-28', 'pb_dec_w4');
  end(w, 'pb:vocab_tap', 92);
  const save = w.BoohaAdventure.save.load();
  assert.strictEqual(w.BoohaAdventure.scores.weeklyCompletedFor('pb'), 1, "this week's game counts");
  assert.strictEqual(save.scores['pb:vocab_tap'].highScore, 92);
  assert.deepStrictEqual(plain(save.weekly.practice || {}), {}, "this week's game is not practice");
}
// Last week, and next week across New Year, are practice only.
for (const page of ['pb_dec_w3', 'pb_jan_w1']) {
  const w = app('2026-12-28', page);
  end(w, 'pb:vocab_tap', 92);
  end(w, 'pb:vocab_tap', 60);
  const save = w.BoohaAdventure.save.load();
  assert.strictEqual(w.BoohaAdventure.scores.weeklyCompletedFor('pb'), 0, `${page} must not count for this week`);
  assert.deepStrictEqual(plain(save.weekly.gameStars), {}, `${page} gives no weekly stars`);
  assert.deepStrictEqual(plain(save.scores || {}), {}, `${page} changes no lifetime record`);
  assert.deepStrictEqual(plain(save.meta.weekLog), {}, `${page} stays out of the week log`);
  assert.deepStrictEqual(plain(save.meta.dayLog), {}, `${page} stays out of the day log`);
  assert.deepStrictEqual(plain(save.weekly.practice), { [page]: { 'pb:vocab_tap': 92 } }, 'the best practice result is kept');
  w.BoohaAdventure.save.resetWeekly('2027-01-03|january-w1');
  assert.ok(!w.BoohaAdventure.save.load().weekly.practice, 'practice clears with the week');
}
// A fifth Sunday repeats week 4: its page is this week, not practice.
{
  const w = app('2027-01-31', 'br_jan_w4');
  assert.strictEqual(w.BoohaPracticeWeek.isPractice('br_jan_w4'), false);
  assert.strictEqual(w.BoohaPracticeWeek.isPractice('br_feb_w1'), true);
  assert.strictEqual(w.BoohaPracticeWeek.isPractice(''), false, 'no week page: nothing is practice');
}
assert.ok(read('game.html').includes('js/core/practice-week.js'), 'game.html loads the practice rule');

// The Maze.
const maze = read('maze.html');
const cut = (from, to) => { const a = maze.indexOf(from); const b = maze.indexOf(to, a); assert.ok(a >= 0 && b > a, `maze.html: ${from}`); return maze.slice(a, b); };
const weekOf = vm.runInNewContext(`${cut('function weekNumberFrom', 'function restoreMazeFromCheckpoint')};weekNumberFrom`);
assert.strictEqual(weekOf('pb_dec_w3'), 47);
assert.strictEqual(weekOf('bc_jan_w1'), 1);
assert.strictEqual(weekOf('47'), 47);
assert.ok(Number.isNaN(weekOf(null)));

function mazeWeeks(today) {
  const now = new Date(`${today}T12:00:00+09:00`).getTime();
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [now])); } }
  const box = { Date: Clock, Intl, MUSIC: { sound() {} } }; box.window = box; vm.createContext(box);
  vm.runInContext(read('js/calendar.js'), box);
  return vm.runInContext(`${maze.slice(maze.indexOf('const { getCurrentCurriculumWeek'), maze.indexOf('function getBoohaFirstName'))}
    ${cut('const CURRENT_WEEK_DATA', '// Normal travel')}
    [...new Set(OPEN_WEEKS)].map(w => { const cp = { w }; ${cut('const diff =', 'BoohaMazeWeekCard.show(')} return [w, diff, cpWeekData.weekStart]; })`, box);
}
assert.deepStrictEqual(plain(mazeWeeks('2026-12-28')), [[47, -1, '2026-12-20'], [48, 0, '2026-12-27'], [1, 1, '2027-01-03']]);
assert.deepStrictEqual(plain(mazeWeeks('2027-01-05')), [[48, -1, '2026-12-27'], [1, 0, '2027-01-03'], [2, 1, '2027-01-10']]);
assert.deepStrictEqual(plain(mazeWeeks('2027-02-01')), [[4, 0, '2027-01-31'], [5, 1, '2027-02-07']]);
assert.deepStrictEqual(plain(mazeWeeks('2027-02-08')), [[4, -1, '2027-01-31'], [5, 0, '2027-02-07'], [6, 1, '2027-02-14']]);

const hitTree = vm.runInNewContext(`const KR_TREE_IX=535,KR_TREE_IY=300,KR_TREE_HIT_R=52;
  const canvas={getBoundingClientRect:()=>({left:0,top:0})},cssToImg=(x,y)=>({ix:x,iy:y});
  ${cut('function hitKarasukiTree', 'function startGhostTravelToKRTree')};hitKarasukiTree`);
const week1 = { ix: 514, iy: 355 };
assert.strictEqual(hitTree(514, 343, week1), false, 'a tap just above Week 1 is Week 1');
assert.strictEqual(hitTree(535, 310, week1), true, 'a tap on the tree is the tree');
assert.strictEqual(hitTree(535, 310, null), true);

console.log('practice-week: ok');
