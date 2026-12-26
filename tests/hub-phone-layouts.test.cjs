#!/usr/bin/env node
'use strict';

// Forest Hub layouts: iPad sideways (default), iPad upright, phone upright,
// phone sideways, projector. CSS only; the markup never moves. Checked in Chrome
// at 1180x820, 1024x700, 820x1180, 768x954, 390x844, 360x640, 844x390, 667x375
// and 1920x1000.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { readFamily } = require('./lib/source-family.cjs');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const index = readFamily('index.html');
const css = read('theme/hub-forest.css');
const verify = read('verify.sh');

function media(query) {
  const start = css.indexOf(`@media ${query} {`);
  assert.ok(start >= 0, `${query} exists`);
  let depth = 0, i = css.indexOf('{', start);
  for (; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) break;
  }
  return { start, css: css.slice(start, i + 1) };
}
const tall = media('(orientation: portrait), (max-width: 899px)');
const phone = media('(max-width: 600px) and (orientation: portrait)');
const side = media('(orientation: landscape) and (max-height: 500px) and (max-width: 999px)');
media('(min-width: 1500px) and (min-height: 860px)');
assert.ok(tall.start < phone.start && phone.start < side.start, 'the smaller screens win');

const areas = ['head', 'strand', 'week', 'sign', 'maze', 'blitz', 'desk'];
for (const [name, block] of Object.entries({ tall, phone, side })) {
  const grid = block.css.match(/grid-template-areas:([^;]+);/)[1];
  areas.forEach(area => assert.ok(grid.includes(area), `${name}: ${area} has a place`));
}
assert.match(tall.css, /"maze maze"\s*"blitz desk"/, 'iPad upright: the Maze is wide and in the middle');
assert.match(phone.css, /"head" "strand" "sign" "week" "maze"/, 'phone: the check, then the Maze, before anything else');
assert.match(side.css, /"head maze" "strand blitz" "sign blitz" "week desk"/, 'phone sideways: the Maze is on the first screen');

// Touch-sized everywhere.
assert.match(phone.css, /\.hubUtilityBtn, \.hubCurriculumBtn, \.hubWeekTab, \.hubRecordsBtn \{ min-height: 48px;/);
assert.match(side.css, /\.hubRecordsBtn, \.weekCardOpen \{ min-height: 44px;/);
assert.match(side.css, /\.hubHomeworkBtn \{ min-height: 46px;/);
assert.doesNotMatch(tall.css + phone.css + side.css, /animation|@keyframes/, 'layouts add no motion');

console.log('hub layouts: ok');
