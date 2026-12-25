#!/usr/bin/env node
'use strict';
// Booha Destruction pass 1, played in the real engine on a clock of its own:
// records survive NEXT, starting over asks first, shots don't drag, and
// Ultimate and Nightmare do what they say.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

// Opens the last line of the engine so the test can reach inside.
function engine() {
  const src = read('js/destruction_1.js'), at = src.lastIndexOf('  boot();\n');
  assert.ok(at > 0, 'the engine still ends with boot()');
  return src.slice(0, at) + `  window.game = { gs, bst, ROSTER, beginCampaign, loadRound, startRound, makeBooha, finishShot,
    advanceRound, rosterProgress, onDown, onMove, onUp, updateRuleTimer, updateFX, updateBlocks, updateBooha, SLING_X, SLING_Y };\n` + src.slice(at);
}

async function open(store) {
  let now = 0, timers = [], ids = 0, seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const anything = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'width' ? 10 : anything(), apply: () => anything(), set: () => true });
  const element = () => ({ style: {}, getContext: anything, addEventListener() {}, appendChild() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }) });
  const math = Object.create(Object.prototype, Object.getOwnPropertyDescriptors(Math)); math.random = random;
  const copy = o => JSON.parse(JSON.stringify(o));
  const window = {
    innerWidth: 1280, innerHeight: 720, addEventListener() {}, matchMedia: () => ({ matches: false }), location: {},
    localStorage: { getItem: () => '1', setItem() {}, removeItem() {} }, BOOHA_CFG: { canvasId: 'c' },
    // The same shallow patch as js/core/save-file.js.
    BoohaAdventure: { save: { key: () => 'k', load: () => copy(store), patch(section, part) { Object.assign(store[section], copy(part)); return true; } } }
  };
  class Image { set src(v) { Promise.resolve().then(() => this.onload && this.onload()); } }
  const context = vm.createContext({
    window, BoohaAdventure: window.BoohaAdventure, Image, Math: math, navigator: { userAgent: 'test', hardwareConcurrency: 8 },
    document: { getElementById: element, createElement: element, body: element(), addEventListener() {} },
    performance: { now: () => now }, requestAnimationFrame() {}, console: { ...console, warn() {} }, fetch: () => Promise.reject(new Error('no sound here')),
    setTimeout: (fn, ms) => { timers.push({ fn, at: now + ms, id: ++ids }); return ids; }, clearTimeout: id => { timers = timers.filter(t => t.id !== id); }
  });
  ['destruction-sound', 'destruction-songs', 'destruction-music', 'destruction-pop', 'destruction_levels_1'].forEach(f => vm.runInContext(read(`js/${f}.js`), context));
  vm.runInContext(engine(), context);
  await new Promise(done => setTimeout(done, 20));
  const g = window.game, gs = g.gs;
  g.tap = (x, y) => g.onDown({ clientX: x, clientY: y, preventDefault() {}, stopPropagation() {} });
  g.step = () => {
    now += 1000 / 60;
    const due = timers.filter(t => t.at <= now); timers = timers.filter(t => t.at > now); due.forEach(t => t.fn());
    if (gs.phase !== 'play') return;
    g.updateRuleTimer(); g.updateFX();
    if (gs.hitStop > 0) gs.hitStop--; else { g.updateBlocks(); g.updateBooha(); }
  };
  g.shoot = (who, angle) => {
    g.bst.unlocked = g.ROSTER.map(() => true); g.startRound();
    g.bst.stocks = g.ROSTER.map(r => r.stock);
    g.bst.sel = g.ROSTER.findIndex(r => r.id === who); gs.booha = g.makeBooha();
    g.tap(g.SLING_X, g.SLING_Y);
    g.onMove({ clientX: g.SLING_X - Math.cos(angle) * 148, clientY: g.SLING_Y + Math.sin(angle) * 148, preventDefault() {} });
    g.onUp({});
    const before = gs.brokenBlocks; let steps = 0;
    while (gs.phase === 'play' && gs.booha && gs.booha.launched && steps < 2000) { g.step(); steps++; }
    return { broke: gs.brokenBlocks - before, steps };
  };
  return g;
}

(async () => {
  const store = { pageState: {}, unlocks: {} };
  const page = () => store.pageState.booha_destruction;
  let g = await open(store);

  // 1) Records survive NEXT, a reopened game, and the end of a run.
  g.beginCampaign(); g.loadRound(0);
  for (let i = 1; i <= 3; i++) {
    g.startRound(); g.gs.blocks.forEach(b => { b.broken = true; }); g.gs.brokenBlocks = g.gs.totalBlocks;
    g.finishShot(); g.advanceRound();
    assert.strictEqual(Object.keys(page().roundRecords).length, i, 'NEXT keeps the round records');
    assert.strictEqual(page().checkpoint.round, i);
  }
  g = await open(store);
  assert.strictEqual(g.rosterProgress().rounds, 3, 'the rounds are still there next time');
  g.beginCampaign(); g.loadRound(3); g.gs.lives = 1; g.startRound(); g.bst.stocks.fill(0); g.finishShot();
  assert.strictEqual(page().checkpoint, null);
  assert.strictEqual(Object.keys(page().roundRecords).length, 3, 'a lost run keeps the records');

  // 2) Starting over asks first; Continue is the big button.
  const title = () => { g.beginCampaign(); g.loadRound(24); g.gs.phase = 'title'; g.gs.titleCheckpoint = { round: 24 }; };
  title(); g.tap(640, 475);
  assert.strictEqual(page().checkpoint.round, 24, 'one tap does not lose the saved place');
  g.tap(547, 411); assert.strictEqual(page().checkpoint.round, 24, 'Cancel keeps it');
  g.tap(640, 405); assert.strictEqual(g.gs.roundN, 25, 'Continue is where Start used to be');
  title(); g.tap(640, 475); g.tap(733, 411);
  assert.strictEqual(page().checkpoint.round, 0, 'Yes starts over');

  // 3) Every ghost on every fifth level.
  const total = {}, time = {}, rows = new Set();
  let count = 0;
  for (let level = 0; level < 50; level += 5) for (let a = 0; a < 6; a++) {
    count++;
    for (const r of g.ROSTER) {
      g.beginCampaign(); g.loadRound(level);
      const shot = g.shoot(r.id, 0.06 + a * 0.1);
      assert.ok(shot.steps < 900, `${r.id} on level ${level + 1} comes to an end`);
      if (g.gs.phase === 'play') assert.ok(!g.gs.blocks.some(b => !b.broken && b.frozen), 'no block stays frozen');
      total[r.id] = (total[r.id] || 0) + shot.broke; time[r.id] = (time[r.id] || 0) + shot.steps / 60;
      if (r.id === 'nightmare') rows.add(`${level}:${shot.broke}`);
    }
  }
  assert.ok(time.booha / count < 3.3, `a plain shot is over in about 3 seconds (${(time.booha / count).toFixed(1)})`);
  assert.ok(total.ultimate > total.booha * 2, 'Ultimate is worth waiting for');
  assert.ok(rows.size > 20, 'where Nightmare is aimed matters');

  console.log('Booha Destruction pass 1 test passed: records, starting over, waits, Ultimate and Nightmare');
})().catch(e => { console.error(e); process.exit(1); });
