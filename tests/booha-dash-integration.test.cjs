#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const SAVE_ID = 'bonus:booha_dash';

function coreFixture(existingUnlock = false) {
  const key = 'booha_save:v3:dash-test-student';
  const week = '2026-12-20|december-w3';
  let stored = {
    version: 3, scores: {}, unlocks: {},
    meta: { lastWeeklyKey: week, allTimeStars: 0 },
    weekly: { unlockedBonusGames: existingUnlock ? { booha_invaders: true } : {}, gameStars: {} }
  };
  const localStorage = {
    getItem(k) { if (k === 'booha_userid') return 'dash-test-student'; if (k === key) return JSON.stringify(stored); return null; },
    setItem(k, text) { if (k === key) stored = JSON.parse(text); },
    removeItem() {}
  };
  const listeners = {};
  const document = {
    readyState: 'loading',
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    dispatchEvent(e) { (listeners[e.type] || []).forEach(fn => fn(e)); }
  };
  class Event { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } }
  const calendar = {
    getCurrentCurriculumWeek: () => ({ weekId: 'december-w3', weekStart: '2026-12-20', occurrenceKey: week }),
    getCurriculumWeekOccurrenceKey: () => week,
    getTodayKey: () => '2026-12-25'
  };
  const sync = { checkpoints: 0, checkpoint(blob) { assert.equal(blob, 'adventure'); this.checkpoints++; } };
  const ctx = { window: { CALENDAR: calendar, BoohaSync: sync }, document, localStorage, CALENDAR: calendar, BoohaSync: sync, Event, CustomEvent: Event, console: { log() {}, warn() {}, error: console.error }, Date, setTimeout, clearTimeout };
  vm.createContext(ctx);
  for (const file of ['adventure-core', 'save-file', 'game-registry', 'score-system', 'unlock-system']) {
    vm.runInContext(read('js/core/' + file + '.js'), ctx, { filename: file + '.js' });
  }
  const BA = ctx.window.BoohaAdventure;
  BA.init();
  return { BA, sync };
}

// An existing arcade unlock must fill today's missing Dash entry immediately.
const alreadyUnlocked = coreFixture(true);
assert.ok(alreadyUnlocked.BA.unlocks.isBonusGameUnlocked('booha_dash'));

const { BA, sync } = coreFixture();
const registry = BA.registry;
const dash = registry.getBonusGames().find(g => g.id === 'booha_dash');
assert.equal(dash.file, 'booha-dash/play.html');
assert.equal(dash.saveId, SAVE_ID);
assert.equal(registry.getBonusGames().at(-1).id, 'family_room');
assert.equal(registry.getForCurriculum('pb').length, 9);
assert.ok(!BA.unlocks.isBonusGameUnlocked('booha_dash'));

function profileCard() {
  const host = { children: [], appendChild(node) { this.children.push(node); } };
  const document = {
    addEventListener() {}, getElementById() { return null; },
    createElement(tag) { return { tag, style: { setProperty() {} }, setAttribute(name, value) { this[name] = value; } }; }
  };
  const ctx = { window: { BoohaAdventure: BA }, BoohaAdventure: BA, document };
  vm.createContext(ctx);
  vm.runInContext(read('js/ui/bonus-games.js'), ctx);
  ctx.window.BoohaBonusGames.render(host);
  return host.children.find(node => node['aria-label'].startsWith('Booha Dash:'));
}
assert.equal(profileCard().tag, 'div');
for (const game of registry.getForCurriculum('pb').slice(0, 8)) BA.scores.submit(game.saveId, 75, { completed: true });
assert.ok(!BA.unlocks.isBonusGameUnlocked('booha_dash'));
BA.scores.submit(registry.getForCurriculum('pb')[8].saveId, 75, { completed: true });
assert.ok(BA.unlocks.isBonusGameUnlocked('booha_dash'));
assert.equal(profileCard().href, dash.file);

// Exercise the real Dash controller through its normal input and frame loop,
// using the real engine/scores and lightweight DOM, view and sound fixtures.
function controller(search = '') {
  function load(file) {
    const m = { exports: {} };
    new Function('module', 'window', read('booha-dash/' + file))(m, undefined);
    return m.exports;
  }
  const Course = load('dash-course.js');
  const Engine = load('dash-engine.js');
  const classes = new Set(['bonus-checking']);
  const listeners = {};
  const elements = {};
  for (const id of ['stage','start','over','pause','pauseBtn','score','mult','fill','night','startBest','practiceNote','fullRun','overTitle','overScore','overBest','muteBtn']) {
    elements[id] = { style: {}, addEventListener() {}, setAttribute() {}, blur() {}, hidden: false };
  }
  const document = {
    documentElement: { classList: { contains: name => classes.has(name) } },
    getElementById: id => elements[id] || null,
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    querySelectorAll: () => [],
  };
  let now = 0, frame;
  const music = { context: null, muted: false, start() { this.context = { state:'running' }; }, straighten() {}, hello() {}, pause() {}, tick() {}, event() {}, setMuted(v) { this.muted = v; } };
  const window = { BoohaAdventure: BA, BoohaSync: sync, BOOHA_READY: true, BoohaDashCourse: Course, BoohaDashEngine: Engine, BoohaDashMusic: { createMusic: () => music }, BoohaDashDraw: { createView: () => ({ reset() {}, draw() {}, event() {}, resize() {} }) }, location: { search }, addEventListener() {} };
  const ctx = { window, document, URLSearchParams, Date, console, performance: { now: () => now }, requestAnimationFrame(fn) { frame = fn; } };
  vm.createContext(ctx);
  vm.runInContext(read('booha-dash/dash-main.js'), ctx);
  const dash = window.BoohaDash;
  function tap() { listeners.pointerdown.forEach(fn => fn({ isPrimary: true, target: { closest: () => false }, cancelable: false })); }
  function step(n = 1) { for (let i = 0; i < n; i++) { now += 50; frame(now); } }
  function finish(score) { dash.run.state.score = score; dash.run.state.status = 'dead'; step(14); assert.equal(dash.screen, 'over'); }
  return { dash, classes, music, tap, step, finish };
}

const game = controller();
game.tap();
assert.equal(game.dash.screen, 'start', 'locked page ignores taps');
assert.equal(game.music.context, null);
game.classes.delete('bonus-checking');
game.tap();
assert.equal(game.dash.screen, 'play');
game.finish(8000);
game.step(30);
assert.equal(BA.scores.getEntry(SAVE_ID).attempts, 1, 'one submission per run');
assert.equal(BA.scores.getEntry(SAVE_ID).highScore, 8000);
assert.equal(BA.save.load().weekly.gameScores[SAVE_ID], 8000);
assert.equal(BA.scores.getEntry(SAVE_ID).recentRuns.length, 1);
assert.ok(sync.checkpoints > 0);
assert.match(profileCard().innerHTML, /HI 8,000|HI 8000/);

game.tap();
game.finish(1000);
assert.equal(BA.scores.getEntry(SAVE_ID).attempts, 2);
assert.equal(BA.scores.getEntry(SAVE_ID).highScore, 8000);

for (const query of ['?door=giant', '?week=1234']) {
  const practice = controller(query);
  practice.classes.delete('bonus-checking');
  practice.tap();
  practice.finish(999999);
  assert.equal(BA.scores.getEntry(SAVE_ID).attempts, 2, 'debug runs never submit');
  assert.equal(BA.scores.getEntry(SAVE_ID).highScore, 8000);
}
BA.save.resetWeekly('2026-12-27|december-w4');
assert.ok(!BA.unlocks.isBonusGameUnlocked('booha_dash'), 'Sunday rollover relocks Dash');
assert.equal(BA.scores.getEntry(SAVE_ID).highScore, 8000, 'permanent high score survives rollover');

const portal = read('js/karasuki.js');
assert.match(portal, /id:'booha_dash',\s*roomId:'room_11',\s*x:506,\s*y:416,\s*r:44,\s*url:'booha-dash\/play\.html\?from=karasuki'/);
const page = read('booha-dash/play.html');
assert.match(page, /isBonusGameUnlocked\('booha_dash'\)/);
assert.doesNotMatch(page, /data-door=/);
assert.doesNotMatch(page, /day-record\.js/);
assert.match(read('booha-dash/index.html'), /url=play\.html/);
const serviceWorker = read('sw.js');
for (const name of fs.readdirSync(path.join(ROOT,'booha-dash/art'))) {
  assert.ok(serviceWorker.includes('/booha-dash/art/' + name), name + ' must be precached');
}
console.log('Booha Dash integration: weekly qualification and backfill, profile cabinet, gate/one score per run, practice exclusion, rollover, portal and cache passed.');
