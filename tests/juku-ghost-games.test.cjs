#!/usr/bin/env node
// CommonJS on purpose: the Desktop parent project declares ESM globally.
// Juku ghost games: four modes, the room agrees on the mode, the speed has
// a ceiling, scores are saved nowhere, sound has its own switch and level.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

function storage() {
  const data = new Map();
  return { getItem: k => data.has(k) ? data.get(k) : null, setItem: (k, v) => data.set(k, String(v)),
           removeItem: k => data.delete(k) };
}
let week = { year: 2026, month: 11, monthSlug: 'november', weekNumber: 4,
             weekId: 'november-w4', weekStart: '2026-11-22' };
const context = {
  window: {}, localStorage: storage(), sessionStorage: storage(), console, Date, Intl, Math, JSON,
  document: { dispatchEvent() {}, addEventListener() {} },
  Event: class { constructor(t) { this.type = t; } },
  CustomEvent: class { constructor(t) { this.type = t; } },
  setInterval() { return 1; }, setTimeout, clearTimeout, performance: { now: () => 0 }
};
context.window.window = context.window;
context.window.CALENDAR = { getCurrentCurriculumWeek: () => week };
context.CALENDAR = context.window.CALENDAR;
vm.createContext(context);
for (const f of ['js/core/media-config.js', 'js/juku-config.js', 'js/juku-engine.js', 'js/juku-ghosts.js']) {
  vm.runInContext(read(f), context, { filename: f });
}
const GH = context.window.JUKU_GHOSTS;

assert.strictEqual(JSON.stringify(GH.modes.map(m => m.id)), JSON.stringify(['pop', 'feed', 'bats', 'dance']), 'four game modes');
assert.ok(GH.modes.every(m => m.jp && m.en), 'every mode has a Japanese and an English title');

// The room agrees: same week + venue → same mode on every device.
for (const venue of ['lobby', 'interval', 'order', 'done']) {
  assert.strictEqual(GH.modeFor(venue), GH.modeFor(venue), `${venue} mode is stable`);
}
// …and it varies across the lesson and the weeks.
const seen = new Set();
['january', 'march', 'may', 'july', 'september', 'november'].forEach(m => [1, 2, 3, 4].forEach(n => {
  week = { year: 2026, month: 1, monthSlug: m, weekNumber: n, weekId: `${m}-w${n}`, weekStart: `2026-${n}` };
  ['lobby', 'interval', 'order', 'done'].forEach(v => seen.add(GH.modeFor(v)));
}));
assert.strictEqual(seen.size, 4, 'every mode turns up across the year');

const src = read('js/juku-ghosts.js');
assert.ok(/const speedOf = level => 1 \+ 0\.07 \* \(Math\.min\(level, MAX_LEVEL\) - 1\);/.test(src) &&
  /const MAX_LEVEL = 6;/.test(src), 'rounds speed up with a 1.35× ceiling');
assert.ok(!/localStorage\.setItem|sessionStorage\.setItem|patchWeek|BoohaSync/.test(src),
  'game scores are saved nowhere and never touch the class record');
assert.ok(src.includes("IMG_DIR + 'tree-arch.webp'"), 'the tree stays on its optimized WebP');
['assets/img/seasonal-bat.webp', 'assets/img/boo-moon.webp', 'assets/feed/candy.webp',
 'assets/img/booha_ghost_dance_arms_up.webp', 'assets/img/booha_ghost_dance_sway.webp',
 'assets/img/booha_ghost_dance_wave.webp', 'assets/img/extra-boo-gold.webp'].forEach(f =>
  assert.ok(fs.existsSync(path.join(ROOT, f)), `${f} exists`));
['pop', 'gold', 'chomp', 'burp', 'squeak', 'boing', 'clear', 'kick', 'snare', 'perfect'].forEach(n =>
  assert.ok(GH.sounds.includes(n), `game sound ${n}`));
assert.ok(src.includes("C && C.sound === false") && src.includes('window.JUKU_CONFIG.games'),
  'game sound has its own switch and level');
const cfg = context.window.JUKU_CONFIG;
assert.strictEqual(cfg.games.sound, true);
assert.ok(cfg.games.volume > cfg.sound.volume, 'games are louder than the test cues (earbuds)');
assert.ok(src.includes('prefers-reduced-motion'), 'calmer motion when the device asks for it');

// Games only appear in waiting states.
const tests = read('js/juku-tests.js');
const mounts = (tests.match(/JUKU_GHOSTS\.mount\(/g) || []).length;
assert.strictEqual(mounts, 2, 'test screens mount games only on their two done screens');
const phases = read('js/juku-phases.js');
assert.ok(phases.includes("venue: 'lobby'") && phases.includes("venue: 'interval'"));
assert.ok(phases.includes("{ mode, venue: 'preview' }"), 'teacher tools can preview every mode');

console.log('Juku ghost games checks passed.');
