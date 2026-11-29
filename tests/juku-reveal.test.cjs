#!/usr/bin/env node
// CommonJS on purpose: the Desktop parent project declares ESM globally.
// Juku results reveal: tiers by total, plays once per report, shows only
// what the report already says, saves nothing, loads in the right order.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

const context = { window: {}, document: {}, console, Math, Set, performance: { now: () => 0 } };
context.window.window = context.window;
vm.createContext(context);
vm.runInContext(read('js/juku-reveal.js'), context, { filename: 'js/juku-reveal.js' });
const R = context.window.JUKU_REVEAL;

const tier = n => R.tierFor(n).key;
assert.strictEqual(tier(0), 'try');
assert.strictEqual(tier(49), 'try');
assert.strictEqual(tier(50), 'keep');
assert.strictEqual(tier(69), 'keep');
assert.strictEqual(tier(70), 'great');
assert.strictEqual(tier(89), 'great');
assert.strictEqual(tier(90), 'amazing');
assert.strictEqual(tier(99), 'amazing');
assert.strictEqual(tier(100), 'perfect');
assert.ok(R.TIERS.every(t => t.jp && t.en && t.pose), 'every tier has words and a Booha pose');
['booha_ghost.webp', 'booha_ghost_dance_sway.webp', 'booha_ghost_dance_wave.webp',
 'booha_ghost_dance_arms_up.webp'].forEach(f =>
  assert.ok(fs.existsSync(path.join(ROOT, 'assets/img', f)), `${f} exists`));

assert.strictEqual(R.play({ total: null, totalEl: {} }), false, 'no score, no reveal');
assert.strictEqual(R.play(null), false);

const src = read('js/juku-reveal.js');
assert.ok(!/localStorage|sessionStorage|patchWeek|BoohaSync|weekRecord/.test(src),
  'the reveal reads nothing and saves nothing');
assert.ok(src.includes('shown.has(opts.key)'), 'each report plays once per page');
assert.ok(src.includes("addEventListener('pointerdown', onSkip)"), 'tap to skip');
assert.ok(src.includes('prefers-reduced-motion'), 'calm fallback for reduced motion');

const results = read('js/juku-results.js');
assert.ok(results.includes("revealResults(taskEl.querySelector('.juku-results'), `class|"),
  'class results use the reveal');
assert.ok(results.includes("revealResults(taskEl.querySelector('.juku-practice-results'), `practice|"),
  'practice results use the reveal');

const sfx = read('js/juku-sfx.js');
['tally(', 'bar(', 'tier('].forEach(n => assert.ok(sfx.includes(n), `reveal sound ${n}`));

const html = read('juku.html');
const order = ["'js/juku-sfx.js'", "'js/juku-reveal.js'", "'js/juku-results.js'"].map(x => html.indexOf(x));
assert.ok(order.every(i => i > 0) && order[0] < order[1] && order[1] < order[2],
  'sounds, then the reveal, then the results');

console.log('Juku reveal checks passed.');
