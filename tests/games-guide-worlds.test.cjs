#!/usr/bin/env node
'use strict';

// The earned guide in the English games (js/ui/guide.js) and the moment the
// worlds open (js/ui/worlds-open.js), run with a small stand-in page.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const onDisk = src => fs.existsSync(path.join(root, src.replace('/the-booha-adventure/', '')));

/* the guide */
{
  const roles = { static: 'static', danceSway: 'dance_sway', danceWave: 'dance_wave', danceArmsUp: 'dance_arms_up' };
  let on = null;
  const w = { Image: class {}, BoohaSkins: {
    selectedId: () => on, get: id => (id ? { name: 'Quillock Booha', nameJp: 'クウィラック・ブーハー' } : null),
    asset: (world, role) => (on ? `assets/skins/quillock_booha/${roles[role]}.webp` : null) } };
  w.window = w; vm.createContext(w); vm.runInContext(read('js/ui/guide.js'), w);
  const G = w.BoohaGuide, poses = ['still', 'sway', 'wave', 'cheer'];
  assert.strictEqual(G.earned(), null);
  poses.forEach(p => { assert.match(G.art(p), /assets\/img\/booha_ghost/, 'nothing earned: the yellow Booha'); assert(onDisk(G.art(p)), G.art(p)); });
  on = 'quillock';
  assert.strictEqual(G.earned().name, 'Quillock Booha');
  poses.forEach(p => { assert.match(G.art(p), /^\/the-booha-adventure\/assets\/skins\/quillock_booha\//, 'a full address, also from inside curriculum/'); assert(onDisk(G.art(p)), G.art(p)); });
  const img = { getAttribute() { return this.src; } };
  G.show(img, 'wave'); img.onerror();
  assert.match(img.src, /booha_ghost_dance_wave/, 'a missing picture becomes the yellow Booha');
  delete w.BoohaSkins;
  assert.strictEqual(G.earned(), null, 'the page still works if the skins file did not load');
  assert.match(G.art('still'), /booha_ghost/);
}

/* the worlds open */
async function play({ stars, told = false, month = 'december', menu = false, leave = false }) {
  const on = {}, timers = [], opened = [];
  const save = { weekly: Object.assign({ gameStars: stars }, told ? { worldsOpen: { told: true } } : {}) };
  const kid = () => ({ classList: { add() {}, contains: () => false }, addEventListener() {}, focus() {}, style: {}, setAttribute() {}, querySelector: () => kid(), querySelectorAll: () => [] });
  const card = { isConnected: true, classList: { contains: () => false } };
  const doc = {
    head: { appendChild() {} }, activeElement: null, getElementById: () => null,
    body: { classList: { contains: c => menu && c === 'bmenu' }, appendChild: e => opened.push(e) },
    createElement: () => kid(), addEventListener: (t, f) => { on[t] = f; },
    querySelector: s => (s === '.bsc-card' && !menu ? card : null),
  };
  const w = { document: doc, BOOHA_READY: menu, URLSearchParams, addEventListener() {}, removeEventListener() {},
    setTimeout: f => { timers.push(f); return 1; }, clearTimeout() {}, setInterval: f => { timers.push(f); return 1; }, clearInterval() {},
    BoohaMotion: { reduced: () => true }, CALENDAR: { getCurrentCurriculumWeek: () => ({ monthSlug: month }) },
    BoohaMillersburgQuestions: { isMonthReady: m => m === 'december' },
    BoohaAdventure: { save: { load: () => save, patchDeep: (a, b, c) => { save[a][b] = Object.assign(save[a][b] || {}, c); return true; } } } };
  w.window = w; vm.createContext(w);
  vm.runInContext(read('js/core/week-rules.js'), w); vm.runInContext(read('js/ui/worlds-open.js'), w);
  const run = async () => { for (let i = 0; i < 6; i++) { timers.splice(0).forEach(f => f()); await new Promise(r => setImmediate(r)); } };
  if (!menu) { on['booha:scoreSubmitted'](); if (leave) card.isConnected = false; }
  await run();
  if (!menu) { on['booha:scoreSubmitted'](); await run(); }   // the next game, same week
  return { save, times: opened.length, html: opened[0] ? opened[0].innerHTML : '' };
}
const nine = n => Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`br:g${i}`, i < n ? 1 : 0]));

(async () => {
  let r = await play({ stars: nine(8) });
  assert.strictEqual(r.times, 0, 'eight games: not yet');
  assert.strictEqual(r.save.weekly.worldsOpen, undefined);
  r = await play({ stars: nine(9) });
  assert.strictEqual(r.times, 1, 'nine: told, and only once');
  assert.strictEqual(r.save.weekly.worldsOpen.told, true);
  ['Utsuroba', 'Muenba', 'Grimmerglen', 'Millersburg'].forEach(n => assert(r.html.includes(`<b>${n}</b>`), n));
  r = await play({ stars: nine(9), told: true });
  assert.strictEqual(r.times, 0, 'already told this week');
  r = await play({ stars: nine(9), leave: true });
  assert.strictEqual(r.times, 0, 'the student left the score card first');
  assert.strictEqual(r.save.weekly.worldsOpen, undefined, 'so it is not marked as told');
  r = await play({ stars: nine(9), menu: true });
  assert.strictEqual(r.times, 1, 'the menu tells them');
  r = await play({ stars: nine(9), month: 'march' });
  assert(!r.html.includes('Millersburg') && r.html.includes('Muenba'), 'a door that is shut this month does not light up');

  const save = read('js/core/save-file.js');
  assert.doesNotMatch(save.slice(save.indexOf('data.weekly = {')), /worldsOpen/, 'the Sunday reset forgets it');
  assert.match(read('js/millersburg-questions.js'), /root\.BoohaMillersburgQuestions|window\.BoohaMillersburgQuestions/);
  ['utsuroba', 'muenba', 'grimmerglen', 'millersburg'].forEach(n => assert(onDisk(`assets/img/profile/logo-${n}.webp`)));

  /* pages */
  for (const page of ['game.html', 'curriculum/pb/games-index.html', 'curriculum/br/games-index.html', 'curriculum/bc/games-index.html']) {
    const html = read(page), at = f => { const i = html.indexOf(`/the-booha-adventure/js/${f}`); assert(i > 0, `${page} loads ${f}`); return i; };
    assert(at('core/save-file.js') < at('core/booha-skins.js') && at('core/booha-skins.js') < at('ui/guide.js') && at('core/week-rules.js') < at('ui/worlds-open.js'), page);
  }

  /* the listening games: sentences two by two on a sideways iPad */
  const skin = read('theme/game-skin.css');
  assert.match(skin, /@media \(min-width: 700px\) and \(max-height: 900px\) \{[\s\S]{0,400}:is\(\.sas-choices, \.aq-choices\) \{ display: grid; grid-template-columns: 1fr 1fr;/);
  assert.match(read('js/ui/daily-check-reminder.js'), /body\.bmenu #' \+ ID \+ '\{left:auto;right:/, 'the reminder is not on the menu title');

  console.log('Games guide and worlds passed: the earned guide everywhere or yellow Booha; the worlds opening told once a week, never early.');
})().catch(e => { console.error(e); process.exit(1); });
