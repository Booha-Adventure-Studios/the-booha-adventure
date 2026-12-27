#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const performanceSource = fs.readFileSync(
  path.join(__dirname, '..', 'js/core/adventure-performance.js'),
  'utf8'
);
const performanceModule = { exports: {} };
vm.runInNewContext(performanceSource, { module: performanceModule, console });
const performance = performanceModule.exports;

let downgraded = 0;
let promoted = 0;
const monitor = performance.create({
  poorAverageFps: 40,
  poorLongFrameMs: 100,
  onTierChange: tier => { if (tier === 'low') downgraded += 1; if (tier === 'high') promoted += 1; },
});
let now = 0;
monitor.sample(now);
for (let i = 0; i < 240; i += 1) { now += 50; monitor.sample(now); }
assert.strictEqual(monitor.getTier(), 'high', 'one poor rolling window does not downgrade');
assert.strictEqual(monitor.metrics().windowFps, 20, 'the completed window exposes its measured FPS');
assert.strictEqual(Math.round(monitor.metrics().recentFps), 20, 'recent FPS uses the most recent frame intervals');
for (let i = 0; i < 240; i += 1) { now += 50; monitor.sample(now); }
assert.strictEqual(monitor.getTier(), 'low', 'two consecutive poor windows downgrade');
assert.strictEqual(downgraded, 1, 'downgrade fires once');
assert(monitor.shouldRender(now), 'low mode renders an eligible frame');
assert(!monitor.shouldRender(now + 1), 'low mode intentionally skips an in-between frame');
for (let window = 0; window < 4; window += 1) {
  for (let i = 0; i < 600; i += 1) { now += 20; monitor.sample(now); }
}
assert.strictEqual(monitor.getTier(), 'high', 'four consecutive healthy windows promote a dynamic downgrade');
assert.strictEqual(promoted, 1, 'promotion fires once after recovery hysteresis');
monitor.pause();
monitor.sample(now + 10000);
assert.strictEqual(monitor.getTier(), 'high', 'pause/resume preserves the recovered tier');

const telemetryOnly = performance.create({ poorAverageFps: 40, poorLongFrameMs: 100 });
let telemetryNow = 0;
telemetryOnly.sample(telemetryNow);
for (let window = 0; window < 2; window += 1) {
  for (let i = 0; i < 240; i += 1) { telemetryNow += 50; telemetryOnly.sample(telemetryNow, { countForTier: false }); }
}
assert.strictEqual(telemetryOnly.getTier(), 'high', 'telemetry-only celebration windows cannot downgrade the device');
assert.strictEqual(telemetryOnly.metrics().windowFps, 20, 'telemetry-only windows still report their FPS');

const intentionalLow = performance.create({ lowPowerHint: true, poorAverageFps: 40 });
let lowNow = 0;
intentionalLow.sample(lowNow);
for (let window = 0; window < 4; window += 1) {
  for (let i = 0; i < 600; i += 1) { lowNow += 20; intentionalLow.sample(lowNow); }
}
assert.strictEqual(intentionalLow.getTier(), 'low', 'devices intentionally starting low never promote');

// Two canvases on one page: each has its own turn. (With one shared time the
// atmosphere took every turn and Booha was never drawn on a slow device.)
const two = performance.create({ lowPowerHint: true });
const drawn = { air: 0, world: 0 };
for (let i = 0; i < 120; i += 1) {
  const at = 1000 + i * (1000 / 60);
  if (two.shouldRender(at, 'air', 50)) drawn.air += 1;
  if (two.shouldRender(at)) drawn.world += 1;
}
assert.ok(drawn.world >= 58 && drawn.world <= 61, `the world draws 30 times a second (${drawn.world} in 2 s)`);
assert.ok(drawn.air >= 38 && drawn.air <= 41, `the atmosphere 20 times (${drawn.air} in 2 s)`);
const karasuki = fs.readFileSync(path.join(__dirname, '..', 'js/karasuki.js'), 'utf8');
assert.match(karasuki, /worldPerf\.shouldRender\(now, 'air', 50\)/, 'Karasuki gives its atmosphere its own clock');
assert.match(karasuki, /worldPerf\.shouldRender\(now\)\) drawFrame\(now\)/);


// ── A student who keeps moving is measured like one who stands still ─────
// play: seconds between interruptions. gap: 'room' (frames that do not count) or 'popup' (pause).
function student(options, { fps, play, gap, seconds, hiccup }) {
  const changes = [], m = performance.create(Object.assign({ poorAverageFps: 40, poorLongFrameMs: 100, onTierChange: t => changes.push(t) }, options));
  let at = 1000, since = 0, second = 0;
  m.sample(at);
  while (at < seconds * 1000) {
    let step = 1000 / fps;
    if (hiccup && Math.floor(at / 1000 / hiccup) > second) { second += 1; step = 120; }
    at += step; since += step;
    m.sample(at);
    if (since < play * 1000) continue;
    since = 0;
    if (gap === 'popup') { m.pause(); at += 4000; m.sample(at); }
    else for (let i = 0; i < 30; i += 1) { at += 90; m.sample(at, { countForTier: false }); }
  }
  return { tier: m.getTier(), changes };
}
for (const gap of ['room', 'popup']) {
  for (const play of [3, 8, 15, 22, 40]) {
    assert.deepStrictEqual(student({}, { fps: 15, play, gap, seconds: 90 }).changes, ['low'], `15 fps, a ${gap} every ${play} s: low mode still comes`);
    assert.strictEqual(student({}, { fps: 60, play, gap, seconds: 300 }).tier, 'high', `60 fps, a ${gap} every ${play} s: a good device stays high`);
  }
}
assert.deepStrictEqual(student({}, { fps: 60, play: 20, gap: 'room', seconds: 300, hiccup: 6 }).changes, [], 'a short hiccup now and then is not a slow device');

// ── Remembered as slow: starts light, and may recover while it is allowed ─
assert.deepStrictEqual(student({ startLow: true }, { fps: 60, play: 8, gap: 'room', seconds: 120 }).changes, ['high'], 'better now: high again, also while walking');
assert.deepStrictEqual(student({ startLow: true, mayRecover: () => false }, { fps: 60, play: 8, gap: 'room', seconds: 120 }), { tier: 'low', changes: [] });
assert.strictEqual(student({ startLow: true, lowPowerHint: true }, { fps: 60, play: 8, gap: 'room', seconds: 120 }).tier, 'low', 'less motion or data saving always stays low');

// Karasuki's own memory of it, run as written: slow, better once, slow again, then no more changes.
{
  const kept = {}, box = { sessionStorage: { getItem: k => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = v; } } };
  const mark = karasuki.match(/const SLOW_KEY = [\s\S]*?const WAS_SLOW = [^\n]*/)[0], change = karasuki.match(/slowMark\(tier === 'high'[^\n]*/)[0], may = karasuki.match(/mayRecover: ([^\n]*),\n/)[1];
  const visit = tiers => vm.runInNewContext(`${mark}; const may = ${may}; const out = [WAS_SLOW, may()]; ${tiers.map(t => `(tier => { ${change} })('${t}');`).join(' ')} out.concat(slowMark())`, Object.assign({}, box)).join();
  assert.strictEqual(visit([]), 'false,true,', 'a new tab starts high');
  assert.strictEqual(visit(['low']), 'false,true,1');
  assert.strictEqual(visit(['high']), 'true,true,2', 'next visit starts light and may recover');
  assert.strictEqual(visit(['low']), 'false,true,3', 'slow again');
  assert.strictEqual(visit([]), 'true,false,3', 'from now on it stays light');
}

// It decides how much is drawn and nothing else.
assert.doesNotMatch(performanceSource, /new Audio|AudioContext|\.volume|\.play\(/, 'the monitor never touches sound');

console.log('Shared performance tests passed: rolling telemetry, excluded celebration windows, two-window downgrade, four-window recovery, pause exclusion, and deliberate 30fps render cadence.');
