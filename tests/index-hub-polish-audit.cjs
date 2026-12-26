#!/usr/bin/env node
'use strict';

// Forest Hub: lettering, season colors, the Maze button's states, and less motion.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { readFamily } = require('./lib/source-family.cjs');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const index = readFamily('index.html');
const css = read('theme/hub-forest.css');
const verify = read('verify.sh');

assert.match(css, /font-family: 'BoohaHubTitle'; font-weight: 900;[^}]*cinzel-900\.woff2/, 'the intro lettering');
assert.ok(!/Bowlby/.test(css), 'no arcade lettering on the Hub');
assert.match(css, /html\[data-season="christmas"\] \{ --hf-maze:/);
assert.match(css, /html\[data-season="winter"\]\s+\{ --hf-line: [^;]+; --hf-maze:/);
assert.match(css, /html\[data-season="halloween"\] \{ --hf-line: [^;]+; --hf-maze:/);
assert.ok(!/20\d\d-\d\d/.test(css), 'season dates live in the calendar only');
assert.match(index, /mazeButton\.classList\.toggle\('is-open', mazeAvailable\)/, 'the Maze glows while games remain');
assert.match(index, /mazeButton\.classList\.toggle\('is-complete', !mazeAvailable\)/);
assert.match(css, /\.mazeCta\.is-complete \{ background: linear-gradient\(180deg, #2b8a58/, 'and turns green at 9 / 9');
assert.match(css, /\.mazeCta\.has-new-friend \{/, 'a new friend shows on it');
assert.match(index, /classList\.add\('hub-low-power'\)/);
assert.match(index, /classList\.add\('hub-reduced-motion'\)/);

// Every looping animation has an off switch, and only transform/opacity move.
const looping = [...css.matchAll(/([^{}]+)\{[^{}]*animation: (\w+) [^;]*infinite;/g)].map(m => m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim().replace('.is-open', ''));
assert.ok(looping.length >= 4);
const off = css.slice(css.indexOf('/* ══ Less motion ══ */'));
looping.forEach(sel => {
  assert.ok(off.includes(`html.hub-reduced-motion ${sel}`) && off.includes(`html.hub-low-power ${sel}`), `${sel} stops`);
  assert.ok(off.slice(off.indexOf('@media (prefers-reduced-motion')).includes(sel));
});
for (const [, body] of css.matchAll(/@keyframes \w+ \{((?:[^{}]*\{[^{}]*\})+)\s*\}/g)) {
  (body.match(/([a-z-]+)\s*:/g) || []).forEach(p => assert.ok(/^(transform|opacity)/.test(p), `only transform and opacity move (${p})`));
}
assert.ok(!/backdrop-filter/.test(css), 'no blur behind panels (slow on older iPads)');

assert.match(verify, /tests\/index-hub-polish-audit\.cjs/, 'verify.sh runs this audit');
console.log('Forest Hub polish passed: lettering, season colors, Maze states and motion switches.');
