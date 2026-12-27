#!/usr/bin/env node
'use strict';

// Intro videos play once per curriculum week (Nov 2026): first visit of the
// week plays, later visits that week skip straight on. Wired to the calendar
// (occurrenceKey) and stored per student in weekly.introsSeen.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// 1. Runtime behaviour of the helper.
function load({ week = '2026-11-08|november-w2', withSave = true } = {}) {
  const data = { weekly: {} };
  const save = {
    load: () => JSON.parse(JSON.stringify(data)),
    patchDeep: (section, key, obj) => { data[section][key] = Object.assign(data[section][key] || {}, obj); return true; },
  };
  const ctx = { CALENDAR: { getCurrentCurriculumWeek: () => ({ occurrenceKey: ctx.__week }) }, __week: week, Object, JSON };
  if (withSave) ctx.BoohaAdventure = { save };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('js/core/intro-videos.js'), ctx);
  return { V: ctx.BoohaIntroVideos, ctx, data };
}
{
  const { V, ctx, data } = load();
  assert.deepStrictEqual([...V.IDS], ['hub', 'maze', 'karasuki', 'happyHouse', 'utsuroba', 'muenba', 'millersburg', 'grimmerglen', 'akiya', 'talkHouse']);
  for (const id of V.IDS) assert.strictEqual(V.shouldPlay(id), true, `${id}: plays on the first visit of the week`);
  assert.strictEqual(V.markSeen('maze'), true);
  assert.strictEqual(V.shouldPlay('maze'), false, 'skipped later the same week');
  assert.strictEqual(V.shouldPlay('hub'), true, 'each video is tracked on its own');
  assert.strictEqual(data.weekly.introsSeen.maze, '2026-11-08|november-w2', 'stored per student with the week key');
  ctx.__week = '2026-11-15|november-w3';
  assert.strictEqual(V.shouldPlay('maze'), true, 'plays again in the new week even before a reset');
  assert.strictEqual(V.markSeen('not-an-intro'), false, 'unknown ids are ignored');
}
{
  const { V } = load({ withSave: false });
  assert.strictEqual(V.shouldPlay('hub'), true, 'no save: videos simply play');
  assert.strictEqual(V.markSeen('hub'), false);
}
{
  const { V } = load({ week: null });
  assert.strictEqual(V.shouldPlay('hub'), true, 'no calendar week: videos simply play');
}

// 2. The weekly reset clears it.
const saveFile = read('js/core/save-file.js');
assert.strictEqual((saveFile.match(/introsSeen: +\{\}/g) || []).length, 3, 'introsSeen is in the default, repaired and reset weekly shapes');

// 3. Every intro consults the helper before playing, and is marked seen only
//    after it played or was skipped (result !== 'error'), so a failed load
//    never costs the student that week's intro.
const index = read('index.html');
assert.match(index, /ghostWrap\.classList\.add\('flyAway'\);\s*\/\/[^\n]*\n\s*if \(window\.BoohaIntroVideos && !BoohaIntroVideos\.shouldPlay\('hub'\)\) \{ goToHub\(\); return; \}/,
  'hub: not due goes straight to the hub');
assert.match(index, /const result = await introPlayer\.play\('hub'\);[\s\S]{0,120}if \(result !== 'error' && window\.BoohaIntroVideos\) BoohaIntroVideos\.markSeen\('hub'\);/, 'hub: marked seen after it plays');

const maze = read('maze.html');
// The Maze's full opening follows the same weekly rule (Bryan, 2026-12-27);
// its wiring is checked in tests/maze-arrival.test.cjs.
assert.match(maze, /BoohaIntroVideos\.shouldPlay\('maze'\)/, 'maze: checks the weekly rule');
assert.match(maze, /BoohaIntroVideos\.markSeen\('maze'\)/, 'maze: marked seen when it ends');
{
  const start = maze.indexOf('function playKarasukiVideoAndGo(){');
  const body = maze.slice(start, maze.indexOf('\n}\n', start));
  assert.match(body, /const playIntro=introDue\('karasuki'\);/, 'karasuki: checks the weekly rule');
  assert.match(body, /if\(!introPlayer\)\{leaveNow\(\);return;\}/, 'karasuki: not due (or no player) goes straight on');
  assert.match(body, /introPlayer\.play\('karasuki'\)\.then\(result=>\{if\(result!=='error'\)introSeen\('karasuki'\);leaveNow\(\);\},leaveNow\);/, 'karasuki: marked seen after it plays');
  assert.strictEqual((body.match(/introSeen\(/g) || []).length, 1, 'karasuki: marked in one place only');
}
const kar = read('js/karasuki.js');
for (const [fn, id] of [['_playHappyHouseVideo', 'happyHouse'], ['_playUtsuobaIntroVideo', 'utsuroba'], ['_playMuenbaIntroVideo', 'muenba']]) {
  const start = kar.indexOf(`function ${fn}() {`);
  const head = kar.slice(start, start + 600);
  assert.match(head, new RegExp(`if \\(window\\.BoohaIntroVideos && !BoohaIntroVideos\\.shouldPlay\\('${id}'\\)\\) \\{\\s*window\\.location\\.href = `), `${id}: not due goes straight in`);
  assert.match(head, new RegExp(`_playPortalIntro\\('${id}'`), `${id}: plays through the portal intro helper`);
  assert.doesNotMatch(head, /markSeen/, `${id}: not marked before it plays`);
}
{
  const start = kar.indexOf('function _playPortalIntro(id, href) {');
  const helper = kar.slice(start, kar.indexOf('\n  }\n', start));
  assert.match(helper, /if \(!window\.BoohaIntroPlayer\) \{ go\(\); return; \}/, 'portals: no player opens the portal');
  assert.match(helper, /if \(result !== 'error' && window\.BoohaIntroVideos\) BoohaIntroVideos\.markSeen\(id\);\s*go\(\);\s*\}, go\);/, 'portals: marked seen after playing; a rejected play still opens the portal');
}
const grim = kar.slice(kar.indexOf('function enterGrimmerglen() {'), kar.indexOf('const GRIMMERGLEN_THEME'));
assert.match(grim, /!BoohaIntroVideos\.shouldPlay\('grimmerglen'\)\) \{ window\.location\.href = href; return; \}\s*_playPortalIntro\('grimmerglen', href\);/, 'grimmerglen: checks, then plays (marked after)');
const utsu = read('js/utsuroba.js');
const fam = utsu.slice(utsu.indexOf('function enterAkiya() {'), utsu.indexOf('function enterAkiya() {') + 1000);
assert.match(fam, /V && !V\.shouldPlay\('akiya'\)\)\) \{ go\(\); return; \}/, 'akiya: checks the weekly rule; no player goes straight in');
assert.match(fam, /P\.play\('akiya'\)\.then\(result => \{ if \(result !== 'error' && V\) V\.markSeen\('akiya'\); go\(\); \}, go\);/, 'akiya: marked seen after it plays');
const leave = maze.slice(maze.indexOf('function leaveForEntrance(ent){'), maze.indexOf('canvas.addEventListener', maze.indexOf('function leaveForEntrance(ent){')));
assert.match(leave, /introDue\(ent\.id\)/, 'millersburg: the courthouse door checks the weekly rule');
assert.match(leave, /intro\.play\(ent\.id\)\.then\(r=>\{if\(r!=='error'\)introSeen\(ent\.id\);go\(\);\},go\)/, 'millersburg: marked seen after it plays');

// 4. Pages load the helper after the save.
for (const page of ['index.html', 'maze.html', 'karasuki.html', 'utsuroba.html']) {
  const src = read(page);
  const a = src.search(/<script src="(\.\/)?js\/core\/save-file\.js"><\/script>/);
  const b = src.search(/<script src="(\.\/)?js\/core\/intro-videos\.js"><\/script>/);
  assert(a >= 0 && b > a, `${page} loads intro-videos.js after save-file.js`);
}

// The Invaders end screen is not an intro and is untouched.
assert.doesNotMatch(read('js/invaders-engine.js'), /BoohaIntroVideos/, 'end screens are not intros');

console.log('Intro videos weekly passed: 9 intros play on the first visit of the week, per student, reset with the calendar week.');
