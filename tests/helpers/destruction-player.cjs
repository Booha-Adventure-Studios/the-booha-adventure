'use strict';
// Plays the real Booha Destruction engine in code, on a clock of its own.
// Used by the destruction-pass tests; not a test itself.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '../..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const PARTS = ['destruction-sound', 'destruction-songs', 'destruction-music', 'destruction-pop', 'destruction-blocks', 'destruction-towers', 'destruction-rooms', 'destruction-save', 'destruction-tricks'];

// Opens the last line of the engine so a test can reach inside.
function engine() {
  const src = read('js/destruction_1.js'), at = src.lastIndexOf('  boot();\n');
  assert.ok(at > 0, 'the engine still ends with boot()');
  return src.slice(0, at) + `  window.game = { gs, bst, ROSTER, LEVELS, loadRound, startRound, openLevel, makeBooha, goHome, pause, selectGhost, winLevel,
    onDown, onMove, onUp, tick, damageBlock, maybeReachGoal, updateFX, updateBlocks, updateBooha, SLING_X, SLING_Y };\n` + src.slice(at);
}
const scripts = PARTS.map(f => new vm.Script(read(`js/${f}.js`), { filename: f }));
const main = new vm.Script(engine(), { filename: 'destruction_1' });

// store = the student's save. seen lists every card: ['win', data], ['miss', data]...
function open(store = { pageState: {}, unlocks: {}, scores: {} }, seed = 7) {
  let now = 0, timers = [], ids = 0;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const anything = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'width' ? 10 : anything(), apply: () => anything(), set: () => true });
  const element = () => ({ style: {}, getContext: anything, addEventListener() {}, toDataURL: () => 'data:', getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }) });
  const math = Object.create(Object.prototype, Object.getOwnPropertyDescriptors(Math)); math.random = random;
  const copy = o => JSON.parse(JSON.stringify(o));
  const seen = [], submitted = [], windowEvents = {};
  const window = {
    innerWidth: 1280, innerHeight: 720, addEventListener(type, fn) { windowEvents[type] = fn; }, matchMedia: () => ({ matches: false }), location: { reloads: 0, reload() { this.reloads++; } }, BOOHA_READY: true,
    ArcadeMenu: { unlocked: () => true }, localStorage: { getItem: () => '1', setItem() {}, removeItem() {} }, BOOHA_CFG: { canvasId: 'c' },
    DestructionCards: new Proxy({}, { get: (t, k) => (...args) => { seen.push([k, ...args]); } }),
    // The same shallow patch as js/core/save-file.js.
    BoohaAdventure: {
      save: { key: () => 'k', load: () => copy(store), save(d) { Object.keys(store).forEach(k => delete store[k]); Object.assign(store, copy(d)); return true; },
        patch(section, part) { Object.assign(store[section], copy(part)); return true; } },
      scores: { submit: (...args) => {
        if (!window.BoohaAdventure.save.patch('pageState', args[2].progress.pageState)) return false;
        submitted.push(args);
        return true;
      } }
    }
  };
  class Image { set src(v) {} }
  const context = vm.createContext({
    window, Image, Math: math, navigator: { userAgent: 'test', hardwareConcurrency: 8 },
    document: { getElementById: element, createElement: element, addEventListener() {} },
    performance: { now: () => now }, requestAnimationFrame() {}, console: { ...console, warn() {} },
    setTimeout: (fn, ms) => { timers.push({ fn, at: now + ms, id: ++ids }); return ids; }, clearTimeout: id => { timers = timers.filter(t => t.id !== id); }
  });
  scripts.forEach(s => s.runInContext(context));
  main.runInContext(context);
  const g = window.game, gs = g.gs;
  g.save = window.DestructionSave; g.pop = window.DestructionPop; g.rooms = window.DESTRUCTION_ROOMS; g.tricks = window.DestructionTricks; g.blocks = window.DestructionBlocks; g.towers = window.DESTRUCTION_TOWERS;
  g.window = window; g.seen = seen; g.submitted = submitted; g.random = random; g.windowEvents = windowEvents;
  g.last = kind => { const all = seen.filter(s => s[0] === kind); return all.length ? all[all.length - 1][1] : undefined; };
  g.step = () => {
    now += 1000 / 60;
    if (timers.length) { const due = timers.filter(t => t.at <= now); if (due.length) { timers = timers.filter(t => t.at > now); due.forEach(t => t.fn()); } }
    if (gs.phase !== 'play' || gs.paused) return;
    g.updateFX();
    if (gs.hitStop > 0) gs.hitStop--; else { g.updateBlocks(); g.updateBooha(); }
  };
  g.wait = seconds => { for (let i = 0; i < seconds * 60; i++) g.step(); };
  const at = (x, y) => ({ clientX: x, clientY: y, preventDefault() {}, stopPropagation() {} });
  g.index = id => g.ROSTER.findIndex(r => r.id === id);
  g.release = (who, angle, power = 1) => {
    g.selectGhost(g.index(who));
    g.onDown(at(g.SLING_X, g.SLING_Y));
    g.onMove(at(g.SLING_X - Math.cos(angle) * 148 * power, g.SLING_Y + Math.sin(angle) * 148 * power));
    g.onUp({});
  };
  g.tap = () => g.onDown(at(0, 0));
  // One whole shot; stops when the next ghost is ready or the tower is down.
  // tapAt: how many steps after the release to tap (0 = never).
  g.shoot = (who, angle, power, tapAt = 0) => {
    const before = gs.brokenBlocks; let steps = 0;
    g.release(who, angle, power);
    while (gs.phase === 'play' && !gs.goalReached && !(gs.after && gs.after.lost) && gs.booha && gs.booha.launched && steps < 2000) { g.step(); if (++steps === tapAt) g.tap(); }
    return { broke: gs.brokenBlocks - before, steps };
  };
  g.knockDown = () => { gs.blocks.forEach(b => { b.broken = true; }); gs.brokenBlocks = gs.totalBlocks; gs.pct = 100; };
  return g;
}

module.exports = { open, read, ROOT, assert };
