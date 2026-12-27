#!/usr/bin/env node
'use strict';

// Millersburg courthouse atmosphere on the maze (js/core/maze-world-entrances.js).
// Locked: cold fog, a faint clock glow, a distant storm behind the tower and
// a few autumn leaves. Open: brighter clock, door light down the steps,
// thinner fog, more leaves. Seasonal looks swap leaves for snow.
// Low-performance and reduced-motion keep fog and clock glow only.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const source = read('js/core/maze-world-entrances.js');

function load({ open, look = null, tier = 'high', reduced = false }) {
  const window = {
    __devMillersburg: !!open,
    BoohaSeasonalBackgrounds: { activeLook: () => look, hubSrc: name => `${name}-${look}` },
  };
  const context = { window, Math, Date, console, sessionStorage: { getItem: () => null } };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'maze-world-entrances.js' });
  const api = window.BoohaMazeEntrances;
  const img = { complete: true, naturalWidth: 631, naturalHeight: 600 };
  api.init({ makeImage: () => img, ensureImage() {}, motion: () => ({ performanceTier: tier, reducedMotion: reduced }) });
  return api;
}

function recorder() {
  const fills = [];
  let fillStyle = null;
  let alpha = 1;
  const ctx = {
    save() {}, restore() {}, beginPath() {}, translate() {}, rotate() {},
    ellipse() {}, arc() {},
    drawImage() { fills.push({ kind: 'image', alpha }); },
    fill() { fills.push({ kind: 'fill', style: fillStyle, alpha }); },
    createRadialGradient() {
      const g = { stops: [] };
      g.addColorStop = (at, color) => g.stops.push(color);
      return g;
    },
    set fillStyle(v) { fillStyle = v; }, get fillStyle() { return fillStyle; },
    set globalAlpha(v) { alpha = v; }, get globalAlpha() { return alpha; },
    set strokeStyle(_) {}, set lineWidth(_) {}, set shadowBlur(_) {}, set shadowColor(_) {},
  };
  return { ctx, fills };
}
const colours = fill => (typeof fill.style === 'string' ? [fill.style] : (fill.style && fill.style.stops) || []);
const has = (fills, test) => fills.some(f => f.kind === 'fill' && colours(f).some(test));
const imgToCSS = (ix, iy) => ({ x: ix, y: iy });
const isFog = c => c.startsWith('rgba(150,166,188');
const isClock = c => c.startsWith('rgba(236,243,255');
const isAmber = c => c === '#ffd27a' || c === '#ffcf73';
const isLeaf = c => ['#c9732e', '#a45324', '#d89a4a'].includes(c);
const isSnow = c => c === '#f2f6fb';
const isLightning = c => c.startsWith('rgba(225,235,255');

function frames(api, times) {
  let last = null;
  for (const t of times) { last = recorder(); api.draw(last.ctx, t, imgToCSS, 1); }
  return last.fills;
}

// Locked courthouse, full motion.
let fills = frames(load({ open: false }), [1000, 1100]);
assert.ok(has(fills, isFog), 'locked: fog at the base');
assert.ok(has(fills, isClock), 'locked: a glow on the clock face');
assert.ok(has(fills, isLeaf), 'locked: autumn leaves');
assert.ok(!has(fills, isAmber), 'locked: no door light');
assert.ok(!has(fills, isSnow), 'locked, no seasonal look: no snow');
assert.strictEqual(fills.filter(f => f.kind === 'image')[0].alpha, 0.9, 'locked art stays slightly faded');

// Lightning: none at first, then a flicker behind the tower after 15 s.
assert.ok(!has(fills, isLightning), 'no lightning straight away');
fills = frames(load({ open: false }), [1000, 16100]);
assert.ok(has(fills, isLightning), 'a distant storm flickers behind the tower');

// Open courthouse.
fills = frames(load({ open: true }), [1000, 1100]);
assert.ok(has(fills, isAmber), 'open: door light');
assert.ok(has(fills, isClock) && has(fills, isFog) && has(fills, isLeaf), 'open: clock, fog and leaves stay');
const clockAlpha = f => fills.filter(x => x.kind === 'fill' && colours(x).some(isClock)).map(x => x.alpha)[0];
const openClock = clockAlpha();
fills = frames(load({ open: false }), [1000, 1100]);
assert.ok(openClock > clockAlpha(), 'the clock glows brighter when the door is open');
assert.strictEqual(frames(load({ open: true }), [1000]).filter(f => f.kind === 'image')[0].alpha, 1);

// Seasonal looks: snow instead of leaves.
for (const look of ['christmas', 'new-year', 'winter']) {
  fills = frames(load({ open: false, look }), [1000, 1100]);
  assert.ok(has(fills, isSnow), `${look}: snow falls around the courthouse`);
  assert.ok(!has(fills, isLeaf), `${look}: no autumn leaves`);
}

// Low performance and reduced motion: fog and clock glow only.
for (const options of [{ tier: 'low' }, { reduced: true }]) {
  fills = frames(load({ open: false, ...options }), [1000, 16100, 16200]);
  const label = options.tier ? 'low tier' : 'reduced motion';
  assert.ok(has(fills, isFog) && has(fills, isClock), `${label}: fog and clock glow remain`);
  assert.ok(!has(fills, isLeaf) && !has(fills, isSnow), `${label}: no particles`);
  assert.ok(!has(fills, isLightning), `${label}: no lightning`);
}

// Not Karasuki's purple and green, and not the gold Christmas sparks.
const fxSource = source.slice(source.indexOf('/* ── Courthouse atmosphere'), source.indexOf('  function draw(ctx'));
assert.ok(!/#6600aa|#44ff66|#8833cc|#ddaaff|#aaffcc|#dd99ff/i.test(fxSource), 'no Karasuki tree colours');

// The maze passes its motion settings.
const maze = read('maze.html');
assert.ok(/mazeEntrances\.init\(\{[^}]*motion:\(\)=>\(\{performanceTier:mazePerfTier,reducedMotion:MAZE_REDUCED_MOTION\}\)/.test(maze),
  'maze.html passes the performance tier and reduced-motion setting');

console.log('Millersburg courthouse atmosphere passed: locked and open states, storm flicker, leaves or snow by season, low-tier and reduced-motion limits.');
