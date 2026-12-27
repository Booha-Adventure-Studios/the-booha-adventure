#!/usr/bin/env node
'use strict';

// "Something woke up" (js/karasuki-woke.js): told once for each new number of
// cleared games this week, after any popup has closed, and never in the preview.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function load(weekly, forced = null) {
  const jobs = [], held = [], saves = [];
  let el = null, refreshed = 0;
  const window = {
    KarasukiSteps: { forced: () => forced, hold: n => held.push(n) },
    KarasukiAtmos: { refreshVitality: () => { refreshed += 1; } },
    BoohaAdventure: { save: { load: () => ({ weekly }), patchDeep: (section, key, value) => { saves.push([section, key, value]); weekly[key] = Object.assign({}, value); } } },
    document: {
      head: { appendChild() {} }, body: { appendChild(e) { el = e; } },
      createElement: () => ({ className: '', innerHTML: '', setAttribute() {}, offsetWidth: 0 }),
    },
    setInterval: fn => jobs.push({ fn, every: true }), clearInterval: id => { if (id) jobs[id - 1].dead = true; },
    setTimeout: fn => jobs.push({ fn }), clearTimeout: id => { if (id) jobs[id - 1].dead = true; },
  };
  const page = { window };
  vm.createContext(page);
  vm.runInContext(read('js/core/week-rules.js'), page);
  vm.runInContext(read('js/karasuki-woke.js'), page);
  const tick = () => jobs.slice().forEach(j => { if (j.dead) return; if (!j.every) j.dead = true; j.fn(); });
  return { window, held, saves, tick, el: () => el, refreshed: () => refreshed };
}
const games = (n, extra = {}) => Object.assign(Object.fromEntries(Array.from({ length: n }, (_, i) => [`br:g${i}`, 1])), extra);

// ── Three games cleared, nothing told yet ────────────────────────────────
let busy = true;
const weekly = { gameStars: games(3, { 'br-extra:booha_bites': 3, 'br:nostar': 0, 'pb:other': 2 }) };
const a = load(weekly);
a.window.KarasukiWoke.start({ busy: () => busy });
assert.deepStrictEqual(a.held, [0], 'the forest stays as Booha left it');
for (let i = 0; i < 10; i++) a.tick();
assert.strictEqual(a.el(), null, 'it waits behind the turn screen and popups');
busy = false;
for (let i = 0; i < 4; i++) a.tick();
assert.match(a.el().innerHTML, /aria-label="3 things woke up"/, 'extra games, games with no star and other classes do not count');
assert.match(a.el().innerHTML, /Someone is standing beside a tree\./);
assert.strictEqual(a.saves.length, 1);
assert.strictEqual(a.saves[0][1], 'karasukiWoke');
assert.strictEqual(weekly.karasukiWoke.games, 3);
a.tick();
assert.deepStrictEqual(a.held, [0, null], 'then it wakes');
assert.strictEqual(a.refreshed(), 1);

// ── Told once, then again for the next game, and nothing in the preview ──
const b = load(weekly);
b.window.KarasukiWoke.start({ busy: () => false });
assert.deepStrictEqual(b.held, []);
weekly.gameStars = games(4);
const c = load(weekly);
c.window.KarasukiWoke.start({ busy: () => false });
for (let i = 0; i < 4; i++) c.tick();
assert.match(c.el().innerHTML, /aria-label="Something woke up"/);
const d = load({ gameStars: games(9) }, 5);
d.window.KarasukiWoke.start({ busy: () => false });
assert.ok(!d.held.length && !d.saves.length, 'the preview never touches the save');

// ── Nine games: the arcade rule is said here too ─────────────────────────
for (const [awake, words] of [[true, /The arcade games are awake too/], [false, /2 stars in all nine games, all 3 Blitz, and today’s Daily Check/]]) {
  const e = load({ gameStars: games(9) });
  e.window.KarasukiWoke.start({ busy: () => false, arcadeAwake: () => awake });
  for (let i = 0; i < 4; i++) e.tick();
  assert.match(e.el().innerHTML, words);
}

// ── A new week starts again ──────────────────────────────────────────────
const save = read('js/core/save-file.js');
const reset = save.slice(save.indexOf('function resetWeekly('), save.indexOf('function resetWeekly(') + 3000);
assert.match(reset, /data\.weekly = \{/, 'the weekly reset replaces the whole bucket');
assert.doesNotMatch(reset, /karasukiWoke/, 'so what was told is forgotten with it');

const page = read('karasuki.html'), world = read('js/karasuki.js');
const at = f => page.indexOf(`<script src="js/${f}"></script>`);
assert.ok(at('karasuki-steps.js') > 0 && at('karasuki-steps.js') < at('karasuki-woke.js') && at('karasuki-woke.js') < at('karasuki.js'), 'script order');
assert.ok(world.indexOf('KarasukiWoke.start(') < world.indexOf('updateTrailHud(); renderInitialRoom();'), 'before the first room is drawn');

console.log('Karasuki woke passed: waits, tells once, counts honestly, starts again each week.');
