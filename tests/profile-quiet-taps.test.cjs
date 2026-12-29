#!/usr/bin/env node
// Profile pages in class: taps are silent, sound is earned or once a day.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

const WORLDS = [
  ['arcade', 'js/ui/arcade-counter.js', 'js/ui/arcade-counter-sfx.js', 'ArcadeCounterSFX', ['coin', 'motor', 'pop', 'prize', 'grab', 'show']],
  ['millersburg', 'js/ui/millersburg-notebook.js', 'js/ui/millersburg-notebook-sfx.js', 'MillersburgNotebookSFX', ['pluck', 'roll', 'stamp', 'tick', 'medal', 'show']],
  ['muenba', 'js/ui/muenba-fog.js', 'js/ui/muenba-fog-sfx.js', 'MuenbaFogSFX', ['show']],
  ['utsuroba', 'js/ui/utsuroba-lantern.js', 'js/ui/utsuroba-lantern-sfx.js', 'UtsurobaLanternSFX', ['show']],
  ['grimmerglen', 'js/ui/grimmerglen-garden.js', 'js/ui/grimmerglen-garden-sfx.js', 'GlenGardenSFX', ['show']]
];

function browser() {
  const store = {}, timers = [], listeners = [];
  let state = 'suspended', started = 0, longest = 0;
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime(v) { assert(v > 0, 'ramps never reach zero'); }, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = () => ({ connect() {}, disconnect() {}, gain: param(), frequency: param(), delayTime: param(), start(t) { started++; longest = Math.max(longest, t || 0); }, stop() {} });
  const context = {
    get state() { return state; }, currentTime: 0, sampleRate: 8000, destination: {},
    createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }),
    createGain: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node, createDynamicsCompressor: node, createDelay: node
  };
  const win = {
    console, Date, BoohaSFX: { context: () => context }, CALENDAR: { getTodayKey: () => win.day }, day: '2026-12-29',
    document: { hidden: false, addEventListener: (type, fn) => listeners.push(fn), removeEventListener: (type, fn) => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); } },
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem(k, v) { store[k] = v; } },
    setTimeout: fn => { timers.push(fn); }
  };
  win.window = win;
  vm.createContext(win);
  vm.runInContext(read('js/ui/sound-day.js'), win);
  return {
    win, store, wake: () => { state = 'running'; },
    tap(link) { listeners.slice().forEach(fn => fn({ target: { closest: () => (link ? {} : null) } })); for (let i = 0; i < 60 && timers.length; i++) timers.splice(0).forEach(fn => fn()); },
    count(play) { started = longest = 0; play(); return started; }, longest: () => longest
  };
}

for (const [world, pageJs, sfxJs, name, allowed] of WORLDS) {
  const b = browser();
  vm.runInContext(read(sfxJs), b.win);
  const SFX = b.win[name], html = read(`${world}-profile.html`), js = read(pageJs);

  // Every sound the page asks for is on the short list of earned ones.
  const asked = [...new Set(Array.from(js.matchAll(/SFX\.([a-z]\w*)/g), m => m[1]))].filter(f => !['isOn', 'set', 'duck', 'showing'].includes(f));
  asked.forEach(f => assert(allowed.includes(f), `${world}: "${f}" is not an earned sound`));
  assert(!/setInterval/.test(read(sfxJs)), `${world}: no background loop`);
  assert(html.indexOf('js/ui/sound-day.js') > 0 && html.indexOf('js/ui/sound-day.js') < html.indexOf(sfxJs), `${world}: load order`);

  assert.strictEqual(b.count(SFX.show), 0, `${world}: silent before a tap`);
  b.wake();
  assert(b.count(SFX.show) > 40, `${world}: a rich show`);
  assert(b.longest() > 7 && b.longest() < 11, `${world}: about nine seconds (${b.longest()})`);
  SFX.set(false);
  assert.strictEqual(b.count(SFX.show), 0, `${world}: the switch turns it off`);
}

// Utsuroba's lantern: lit by the show, still lit when the page is opened again.
const lantern = read('js/ui/utsuroba-lantern.js'), archive = read('utsuroba-profile.html');
assert(/heard\('show:utsuroba'\)\) art\.classList\.add\('is-lit'\)/.test(lantern), 'the lantern stays lit all day');
assert(/\(\) => !sheet\.hidden\)/.test(lantern) && archive.includes('id="memory-sheet"'), 'the show waits while a memory is open');
assert(/prefers-reduced-motion/.test(lantern) && !/BoohaSaveFile|localStorage/.test(lantern), 'calm for reduced motion, and never writes to the save');
['theme/utsuroba-profile.css', 'js/ui/utsuroba-lantern.js', 'js/ui/utsuroba-lantern-sfx.js'].forEach(f => assert(archive.includes(f) && read('sw.js').includes(`\${BASE}/${f}`), `${f} is on the page and works offline`));

// ── Once per student per day ───────────────────────────────────────────
const b = browser(), day = () => b.win.BoohaSoundDay;
let shows = 0, busy = false, on = true, awake = false;
const SFX = { isOn: () => on, awake: () => on && awake };
const open = () => day().opening('w', SFX, () => { shows++; }, () => busy);
open();
b.tap();
assert.strictEqual(shows, 0, 'asleep: nothing is used up');
awake = true; on = false; b.tap();
assert.strictEqual(shows, 0, 'sound off: nothing is used up');
on = true; busy = true; b.tap();
assert.strictEqual(shows, 0, 'it waits while something else is speaking');
busy = false; b.tap(true);
assert.strictEqual(shows, 0, 'not when leaving the page');
for (let i = 0; i < 50; i++) b.tap();
assert.strictEqual(shows, 1, 'fifty taps, one show');
open(); b.tap();
assert.strictEqual(shows, 1, 'coming back the same day is quiet');
b.store.booha_userid = 'other'; open(); b.tap();
assert.strictEqual(shows, 2, 'another student on this iPad gets their own');
b.win.day = '2026-12-30'; open(); b.tap();
assert.strictEqual(shows, 3, 'and tomorrow it plays again');
assert(!/yesterday|2026-12-29/.test(b.store[day().KEY]), 'old days are not kept');
assert(!/save|Save\(/.test(read('js/ui/sound-day.js').replace(/\/\*[\s\S]*?\*\//g, '')), 'nothing goes in the save');

// ── The Log and the Adventure page ─────────────────────────────────────
for (const file of ['profile-game', 'adventure-log', 'adventure-collection', 'karasuki-binder', 'world-portals'])
  assert(!/tapSfx|TapSfx|UtsuSfx|createOscillator|SFX/.test(read(`js/ui/${file}.js`)), `${file}: taps are silent`);
assert(/a\.is-locked:not\(\[href\]\) \{ pointer-events: auto;/.test(read('theme/profile-network.css')), 'a locked world feels a real finger');
const closet = read('js/ui/adventure-game.js'), adventure = read('adventure-profile.html');
assert.deepStrictEqual(Array.from(closet.matchAll(/taps\.play\('(\w+)'\)/g), m => m[1]), ['equip'], 'the closet has one sound');
assert(/!day\.heard\('skin'\) && taps\.play\('equip'\)\) day\.mark\('skin'\)/.test(closet), 'once a day, and not used up in silence');
assert(adventure.indexOf('js/ui/sound-day.js') > 0 && !adventure.includes('utsu-sfx.js') && !read('profile.html').includes('tap-sfx.js'), 'pages load only the sounds they use');

// Each has a short show of its own, and one switch covers both pages.
{
  const h = browser(), log = read('profile.html');
  vm.runInContext(read('js/ui/home-shows-sfx.js'), h.win);
  const SFX = h.win.HomeShowsSFX, shows = read('js/ui/home-shows.js');
  const plays = { 'Log, new level': () => SFX.log(1), 'Log, nearly there': () => SFX.log(10), Adventure: () => SFX.moon() };
  for (const [name, play] of Object.entries(plays)) assert.strictEqual(h.count(play), 0, `${name}: silent before a tap`);
  h.wake();
  for (const [name, play] of Object.entries(plays)) {
    assert(h.count(play) > 40, `${name}: a rich show`);
    assert(h.longest() > 4 && h.longest() < 7, `${name}: short (${h.longest()})`);
  }
  SFX.set(false);
  for (const [name, play] of Object.entries(plays)) assert.strictEqual(h.count(play), 0, `${name}: the switch turns it off`);
  const asked = [...new Set(Array.from(shows.matchAll(/SFX\.([a-z]\w*)\(/g), m => m[1]))].sort();
  assert.deepStrictEqual(asked, ['isOn', 'log', 'moon', 'set'], 'nothing else makes a sound');
  assert(!/setInterval/.test(shows + read('js/ui/home-shows-sfx.js')) && !/BoohaSaveFile|localStorage/.test(shows), 'no loops, and never writes to the save');
  assert(/prefers-reduced-motion/.test(shows), 'calm for reduced motion');
  assert(/\.pg-back, \.dc-today-action, \.pg-sum-go/.test(shows) && read('js/ui/profile-game.js').includes("'.pg-sum-go'") && log.includes('class="pg-back"'), 'the show waits when a button leaves the page or starts a lesson');
  assert(/HomeShowsSFX && !window\.HomeShowsSFX\.isOn\(\)\) return;/.test(read('js/ui/medal-toast.js')), 'the switch covers medal jingles too');
  for (const html of [log, adventure]) {
    assert(html.includes('id="sound-toggle"') && html.includes('theme/home-shows.css'), 'the page has the switch');
    const order = ['js/booha-sfx.js', 'js/ui/home-shows-sfx.js', 'js/ui/home-shows.js'].map(f => html.indexOf(f));
    assert(order[0] > 0 && order[0] < order[1] && order[1] < order[2] && html.indexOf('js/ui/sound-day.js') < order[1], 'load order');
  }
  ['theme/home-shows.css', 'js/ui/home-shows.js', 'js/ui/home-shows-sfx.js'].forEach(f => assert(read('sw.js').includes(`\${BASE}/${f}`), `${f} works offline`));
}

console.log('PASS quiet taps: seven pages, one show a day each');
