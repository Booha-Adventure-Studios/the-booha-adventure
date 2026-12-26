#!/usr/bin/env node
'use strict';

// Forest Hub: this week in the middle, last and next week beside it, and the
// nine games on the Maze button.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { readFamily } = require('./lib/source-family.cjs');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const index = readFamily('index.html');
const css = read('theme/hub-forest.css');
const verify = read('verify.sh');

assert.match(index, /isCurrent:true/, 'week data must identify the current week');
assert.match(index, /const currentWeek = weekData\.find\(wk => wk\.isCurrent\)/, 'the Hub selects one current week');
assert.match(index, /class="hubWeekLayout"[\s\S]*?id="hubPrevWeekBtn"[\s\S]*?id="weekCards" class="hubCurrentWeekMount"[\s\S]*?id="hubNextWeekBtn"/);
assert.match(index, /setHubWeekTab\('hubPrevWeekBtn', weekData\[0\], 'last week'\)/);
assert.match(index, /setHubWeekTab\('hubNextWeekBtn', weekData\[2\], 'next week'\)/);
assert.match(index, /card\.className = 'weekCardOpen';[\s\S]*?navigateToCurriculum\(currentWeek\.weekId, savedCurr\);/, "the week's name still opens this week's study page");
assert.match(index, /card\.setAttribute\('aria-label'/);

// Nine segments and a line that changes at 9 / 9.
const vm = require('vm');
const start = index.indexOf('function renderMazeProgress('), end = index.indexOf('function renderHub()', start);
assert.ok(start > 0 && end > start);
const nodes = { hubProgress: { innerHTML: '' }, hubProgressHint: { textContent: '' } };
const ctx = { document: { getElementById: id => nodes[id] || null } };
vm.runInNewContext(index.slice(start, end) + '\nthis.run = renderMazeProgress;', ctx);
ctx.run(4);
assert.strictEqual((nodes.hubProgress.innerHTML.match(/hubProgressSegment/g) || []).length, 9);
assert.strictEqual((nodes.hubProgress.innerHTML.match(/is-complete/g) || []).length, 4);
assert.match(nodes.hubProgressHint.textContent, /^4 \/ 9 · 9つで/);
ctx.run(9);
assert.match(nodes.hubProgressHint.textContent, /^9 \/ 9 · せかいが ひらいた/);
assert.match(index, /const completed = hubWeeklyCompletedFor\(activeTab\);[\s\S]*?renderMazeProgress\(completed\);/, 'the count is for the saved class');

assert.match(verify, /tests\/index-week-card-audit\.cjs/, 'verify.sh runs this audit');
console.log('Forest Hub weeks passed: three weeks open their study pages, and the Maze button shows the nine games.');
