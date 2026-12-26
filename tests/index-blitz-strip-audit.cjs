#!/usr/bin/env node
'use strict';

// Forest Hub: three Blitz globes. Dark = not cleared this week, lit = cleared.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { readFamily } = require('./lib/source-family.cjs');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const index = readFamily('index.html');
const css = read('theme/hub-forest.css');
const verify = read('verify.sh');

assert.match(index, /let activeTab = window\.BoohaCurriculum/, 'Blitz starts from the saved class');
assert.match(index, /getWeeklyScore\?\.\(activeTab, weekId\)/, 'a globe checks the saved class and this week');
assert.match(index, /btn\.classList\.add\('is-record'\);\s*btn\.querySelector\('\.blitzState'\)\.textContent = '✓ クリア';/, 'a cleared globe says so');
assert.match(index, /<span class="blitzState">あそぶ ›<\/span>/, 'an uncleared one says play');
assert.match(css, /\.blitzOrb img \{[^}]*opacity: \.34;/, 'dark until cleared');
assert.match(css, /\.blitzMedal\.is-record \.blitzOrb img \{ opacity: 1; \}/, 'lit when cleared');
assert.match(css, /\.blitzMedal\.is-record \.blitzState \{ background: #1f7a4d;/);
for (const orb of ['globe-words', 'globe-sentences', 'globe-questions']) {
  assert.ok(index.includes(`orb: '${orb}'`));
  assert.ok(fs.statSync(path.join(root, 'assets/img/blitz', `${orb}.webp`)).size < 30 * 1024, `${orb} stays small`);
}
assert.match(index, /state\.textContent = 'まってね…';[\s\S]*?state\.textContent = stateText;/, 'loading changes the label, never the globe');
assert.match(index, /loadBlitzEngines\(\)\.then\(\(\) => \{[\s\S]*?renderPills\(\)/, 'globes repaint after the engines load');
assert.match(index, /getElementById\('hubRecordsBtn'\)\.onclick = async[\s\S]*?openRecordsPanel/, 'Records keeps its panel');
assert.match(index, /arcade\.classList\.toggle\('is-perfect-week', perfectWeek\)/);
assert.match(css, /content: " · PERFECT WEEK ✦"/, 'a perfect week is named');

assert.match(verify, /tests\/index-blitz-strip-audit\.cjs/, 'verify.sh runs this audit');
console.log('Forest Hub Blitz passed: globes, clear states, loading, Records and Perfect Week are wired.');
