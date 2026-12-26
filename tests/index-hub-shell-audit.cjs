#!/usr/bin/env node
'use strict';

// Forest Hub: what is on the page, in reading order, and every button's job.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { readFamily } = require('./lib/source-family.cjs');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const index = readFamily('index.html');
const css = read('theme/hub-forest.css');
const verify = read('verify.sh');

const hub = index.slice(index.indexOf('<section id="hubScene"'), index.indexOf('<!-- ── Curriculum picker ── -->'));
const order = ['id="alog-icon-btn"', 'id="juku-icon-btn"', 'id="pwa-install-btn"', 'class="hubHeading"', 'id="playerGreeting"', 'id="hubCurriculumBtn"',
  'id="hubOrnamentBanner"', 'id="hubPrevWeekBtn"', 'id="weekCards"', 'id="hubNextWeekBtn"', 'id="hubDcReminder"', 'id="hubBlitzMount"',
  'id="mazeBtn"', 'id="hubHomeworkBtn"', 'id="hubRecordsBtn"'];
order.reduce((from, part) => {
  const at = hub.indexOf(part);
  assert.ok(at > from, `${part} is on the Hub, in order`);
  return at;
}, -1);
assert.ok(index.indexOf('theme/hub.css"') < index.indexOf('theme/hub-forest.css"') && index.indexOf('theme/hub-forest.css"') < index.indexOf('theme/hub-panels.css"'), 'the Hub sheet loads between base and panels');
assert.match(hub, /<nav class="hubUtilityNav" aria-label="Adventure links">/);
assert.match(hub, /href="profile\.html" id="alog-icon-btn"[\s\S]*?data-medal-badge hidden/, 'the Adventure Log keeps its new-medal badge');
assert.match(index, /function updateHubCurriculumButton\(\)[\s\S]*?BoohaCurriculum\?\.get/, 'the class button shows the saved class');
assert.match(index, /hubCurriculumBtn[\s\S]*?openPicker\('', '', '', '', \{ mode: 'change' \}\)/, 'and opens the class picker');
assert.match(index, /const blitzMount = document\.getElementById\('hubBlitzMount'\)[\s\S]*?blitzMount\.appendChild\(arcade\)/, 'Blitz mounts on the Hub');
assert.match(css, /\.hubUtilityBtn, \.hubCurriculumBtn, \.hubWeekTab, \.weekCardOpen, \.hubRecordsBtn \{[^}]*min-height: 56px;[^}]*border: 2px solid var\(--hf-line\);/, 'things that open look like buttons');
assert.match(css, /\.weekCardOpen:focus-visible,[\s\S]*?outline: 3px solid #fff;/, 'keyboard focus is visible');

// Not done: the sign hangs in the middle of the Hub, and it opens the check.
assert.match(hub, /<button id="hubDcReminder" class="hubDcReminder" type="button" hidden>/);
assert.match(index, /btn\.hidden = !window\.BOOHA_READY \|\| dailyCheckState\(\) === 'done';/);
assert.match(index, /getElementById\('hubDcReminder'\)\.addEventListener\('click'[\s\S]*?launchDailyCheck\(\{ onDone: back, onCancel: back \}\)/);
assert.match(index, /const back = \(\) => \{ renderDailyCheckOpening\(\); renderOrnamentBanner\(\); \};/, 'the new charm hangs after the check closes');
assert.match(css, /grid-template-areas:\s*"head head head"\s*"strand strand strand"\s*"week week week"\s*"sign sign sign"\s*"blitz maze desk";/);

assert.match(verify, /tests\/index-hub-shell-audit\.cjs/, 'verify.sh runs this audit');
console.log('Forest Hub shell passed: everything is on the page, in order, and still does its job.');
