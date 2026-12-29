#!/usr/bin/env node
// October's notebook, the Millersburg profile: records that never go down,
// medals, the menu link on every profile, and sound that waits for a tap.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function town(start) {
  let section = Object.assign({}, start);
  const win = {
    console, Date,
    BoohaSaveFile: { load: () => ({ millersburg: JSON.parse(JSON.stringify(section)) }), patch: (_, p) => { Object.assign(section, p); return true; } },
    BoohaAdventure: { save: { load: () => ({ millersburg: section }) } }
  };
  win.window = win;
  win.localStorage = { getItem: () => null };
  vm.createContext(win);
  vm.runInContext(read('js/millersburg-save.js'), win);
  vm.runInContext(read('js/core/trophy-case.js'), win);
  return { S: win.BoohaMillersburgSave, medal: id => win.BoohaTrophies.evaluate('br').items.find(t => t.id === `millersburg:${id}`) };
}

/* ── the longest run of weeks survives a missed week ── */
{
  const { S, medal } = town({});
  ['2026-12-06|december-w1', '2026-12-13|december-w2'].forEach(k => S.markFieldBoss(k));
  assert.strictEqual(S.read().bestStreak, 2);
  assert.strictEqual(medal('regular').on, true, 'two weeks in a row earns the medal');
  S.markFieldBoss('2026-12-27|december-w4');
  assert.deepStrictEqual([S.read().weekStreak, S.read().bestStreak], [1, 2], 'a missed week restarts the run, never the best');
  assert.strictEqual(medal('regular').on, true, 'and never takes the medal back');
}
assert.strictEqual(town({ weekStreak: 4 }).S.read().bestStreak, 4, 'a save from before bestStreak keeps its run');

/* ── medals: tiers, and each celebrated once ── */
{
  const { S, medal } = town({ dawns: 5, bestKills: 49, perfects: 1, weeksCleared: 3 });
  assert.strictEqual(medal('dawn').tier, 2);
  assert.strictEqual(medal('straw').on, false, '49 is one short');
  assert.strictEqual(medal('perfect').tier, 1);
  assert.strictEqual(medal('hero').tier, 2);
  S.markMedalsSeen({ 'millersburg:dawn': 2, junk: 9 });
  S.markMedalsSeen({ 'millersburg:hero': 1 });
  assert.deepStrictEqual(Object.assign({}, S.read().seenMedals), { 'millersburg:dawn': 2, 'millersburg:hero': 1 });
}

/* ── every profile links to it, with the shared menu styles ── */
const PAGES = ['profile', 'adventure-profile', 'utsuroba-profile', 'muenba-profile', 'grimmerglen-profile', 'millersburg-profile', 'arcade-profile'];
PAGES.forEach(p => {
  const html = read(`${p}.html`);
  assert(html.includes('href="millersburg-profile.html"') && html.includes('logo-millersburg.webp'), `${p} links to October's notebook`);
  ['log', 'adventure', 'arcade', 'utsuroba', 'muenba', 'grimmerglen', 'millersburg'].forEach(w =>
    assert(html.includes(`<span class="pn-orb ${w}"><img src="assets/img/profile/logo-${w}.webp"`), `${p} shows the ${w} logo from the matching set`));
  assert(html.includes('theme/profile-network.css'), `${p} wraps its menu on a phone`);
  assert(html.includes('js/ui/world-portals.js'), `${p} opens and locks the links`);
});

/* ── the menu link stays open once she has welcomed the student ── */
{
  const open = (millersburg, gate) => {
    const link = { dataset: {}, classList: { toggle(_, v) { link.locked = v; } }, querySelector: () => null, getAttribute: () => 'x', setAttribute() {}, removeAttribute() {} };
    const win = { BOOHA_READY: true, BoohaSaveFile: { load: () => ({ millersburg }) }, BoohaUnlockSystem: { isWeeklyWorldGateOpen: () => gate } };
    win.window = win;
    win.document = { getElementById: id => (id === 'pnet-millersburg' ? link : null), addEventListener() {} };
    vm.createContext(win);
    vm.runInContext(read('js/ui/world-portals.js'), win);
    return !link.locked;
  };
  assert.strictEqual(open({ welcomed: true }, false), true, 'permanent records open in any week');
  assert.strictEqual(open({}, false), false, 'locked before the first visit');
  assert.strictEqual(open({}, true), true, 'the weekly gate opens it too');
}

/* ── from town and back ── */
const page = read('millersburg-profile.html');
const js = read('js/ui/millersburg-notebook.js');
assert(read('millersburg.html').includes('id="mb-notebook-full"') && /WorldReturn\.mark\('millersburg', roomId\)/.test(read('js/millersburg.js')));
assert(/returnHref\('millersburg'\)/.test(js), 'the page offers the way back');
Array.from(js.matchAll(/\$\('([a-z-]+)'\)/g), m => m[1]).forEach(id => assert(page.includes(`id="${id}"`), `the page has #${id}`));

/* ── sound: after a tap only, with a switch ── */
const sfx = read('js/ui/millersburg-notebook-sfx.js');
assert(!/new (window\.)?(webkit)?AudioContext/.test(sfx), 'one shared audio context');
assert(/volume\.context\(\)/.test(sfx) && /state === 'running'/.test(read('js/ui/sound-day.js')), 'silent until a tap has started the audio');
assert(/document\.hidden/.test(sfx), 'silent in the background');
assert(!page.includes('sound-toggle'), 'the show just plays');
assert(/prefers-reduced-motion/.test(js) && /prefers-reduced-motion/.test(read('theme/millersburg-profile.css')), 'reduced motion is respected');
assert(!/\(\?<[=!]/.test(js + sfx), 'no regex lookbehind (older iPads)');

['millersburg-profile.html', 'theme/millersburg-profile.css', 'theme/profile-network.css', 'js/ui/millersburg-notebook.js', 'js/ui/millersburg-notebook-sfx.js']
  .forEach(f => assert(read('sw.js').includes('`${BASE}/' + f + '`'), `${f} works offline`));

console.log('Millersburg profile: permanent records, medals once, menu links, way back, and polite sound.');
