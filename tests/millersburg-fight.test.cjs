#!/usr/bin/env node
'use strict';

// Millersburg Pass 7 (Dec 2026): October fights. Colorful zaps and pops
// (looks only), the Booha meter (starts at 4% per power level, fills with
// takedowns), summon() sends Booha for 5 seconds, October's voice lines,
// the call banner that holds the fight, and the page wiring.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const E = loadClassicScript(path.join(root, 'js/millersburg-encounter.js'));
const H = loadClassicScript(path.join(root, 'js/millersburg-horde.js'));
const F = loadClassicScript(path.join(root, 'js/millersburg-fight.js'));

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// 1. Zaps: each has its own color and size; the looks never change the fight.
{
  const h = H.createHorde({ weapon: E.weaponFor(10), rng: seeded(9) });
  const s = h.spawn('town');
  s.x = h.state.player.x + 250; s.y = h.state.player.y;
  for (let i = 0; i < 6; i++) h.step(50, null);
  assert(h.state.bullets.length > 0);
  h.state.bullets.forEach((bl) => {
    assert(H.ZAP_COLORS.includes(bl.color), 'zap color from the lantern set');
    assert(bl.size >= 0.8 && bl.size <= 1.5 && bl.wiggle > 0, 'size and wiggle vary');
  });
  const run = () => {
    const f = H.createHorde({ weapon: E.weaponFor(6), rng: seeded(21) });
    while (f.state.status === 'playing') f.step(50, { dx: Math.sin(f.state.timeMs / 700), dy: Math.cos(f.state.timeMs / 900) });
    return [f.state.status, f.state.timeMs, f.state.kills];
  };
  assert.deepStrictEqual(run(), run(), 'same seed, same fight: the random looks do not touch the rules');
  assert(h.state.pops.length <= 60);
}

// 2. Booha meter: starts by power, fills with takedowns, says ready once.
{
  assert.strictEqual(H.createHorde({ weapon: E.weaponFor(0) }).state.helper.charge, 0);
  assert.strictEqual(H.createHorde({ weapon: E.weaponFor(10) }).state.helper.charge, 10 * H.START_CHARGE_PER_POWER);
  const h = H.createHorde({ weapon: E.weaponFor(10), rng: seeded(3) });
  assert.strictEqual(h.summon(), false, 'not before the meter is full');
  let ready = 0;
  let guard = 0;
  while (h.state.helper.charge < 1 && h.state.status === 'playing' && guard++ < 4000) {
    const b = h.state.player;
    const s = h.spawn('town');
    if (s) { s.x = b.x + 200; s.y = b.y; }
    h.step(50, null);
    h.state.scarecrows.forEach((x) => { if (Math.hypot(x.x - b.x, x.y - b.y) < 120) x.x = b.x + 220; });
    ready += h.takeEvents().filter((e) => e === 'boohaReady').length;
  }
  assert.strictEqual(h.state.helper.charge, 1, 'the meter fills');
  assert(h.state.kills >= Math.ceil((1 - 0.4) * H.CHARGE_KILLS), 'it takes real takedowns');
  assert.strictEqual(ready, 1, '"ready" once');

  // 3. Summon: Booha smashes what he touches, cannot be called twice, leaves on time.
  assert.strictEqual(h.summon(), true);
  assert.strictEqual(h.state.helper.active, true);
  assert.strictEqual(h.state.helper.charge, 0);
  assert.strictEqual(h.summon(), false, 'not while he is out');
  assert(h.takeEvents().includes('summon'));
  h.state.scarecrows.length = 0;
  const near = h.spawn('farm');
  near.x = h.state.helper.x + 10; near.y = h.state.helper.y;
  const killsBefore = h.state.kills;
  h.step(20, null);
  assert(h.state.kills > killsBefore, 'Booha takes a scarecrow down on touch (farm: 2 hits in one)');
  assert(h.takeEvents().includes('smash'));
  const keeper = h.spawn('groundskeeper');
  keeper.x = 2000; keeper.y = 2000;
  for (let t = 0; t < H.HELPER_MS + 100 && h.state.helper.active; t += 50) {
    h.state.scarecrows.forEach((x) => { if (x !== keeper) x.dead = true; });
    h.step(50, null);
  }
  assert.strictEqual(h.state.helper.active, false, 'he leaves after his time');
  assert(h.takeEvents().includes('helperGone'));
  assert.strictEqual(h.state.helper.charge, 0, 'takedowns by Booha do not refill the meter');
}

// 4. "Watch out" fires once per approach, not every frame.
{
  const h = H.createHorde({ weapon: E.weaponFor(0), rng: seeded(4) });
  h.step(10, null);
  h.takeEvents();
  const s = h.spawn('town');
  s.speed = 0;
  s.x = h.state.player.x + h.state.player.r + s.r + 30; s.y = h.state.player.y;
  h.step(20, null); h.step(20, null); h.step(20, null);
  assert.strictEqual(h.takeEvents().filter((e) => e === 'close').length, 1);
}

// 5. Voice and banner (js/millersburg-fight.js) with a fake clock and player.
{
  let t = 0;
  const played = [];
  const ends = [];
  const el = () => ({ hidden: true, disabled: true, style: {}, classList: { add() {}, remove() {}, toggle() {} }, offsetWidth: 1 });
  const ui = F.createFightUI({
    play: (url, then) => { played.push(url); ends.push(then); }, url: (f) => `R2/${f}`, now: () => t, helperMs: H.HELPER_MS,
    els: { button: el(), fill: el(), banner: el(), bannerImg: el() }
  });
  ui.start();
  const files = F.allFiles();
  ['october-ready.mp3', 'october-call.mp3', 'october-go.mp3', 'october-nice-1.mp3', 'october-nice-2.mp3',
    'october-nice-3.mp3', 'october-watch-out.mp3', 'october-caught.mp3', 'october-dawn.mp3', 'october-best.mp3']
    .forEach((f) => assert(files.includes(f), `${f} is used`));

  // Takedowns: a "nice" line on every 5th, never two within 4 seconds.
  for (let i = 0; i < 4; i++) ui.events(['down']);
  assert.strictEqual(played.length, 0);
  ui.events(['down']);
  assert.strictEqual(played.length, 1);
  assert(/october-nice-\d\.mp3$/.test(played[0]));
  t += 2000;
  for (let i = 0; i < 5; i++) ui.events(['down']);
  assert.strictEqual(played.length, 1, 'nice waits its turn');

  // Priority: "watch out" waits for a playing line of its own rank, beats "nice".
  t += 5000;
  ui.events(['down', 'down', 'down', 'down', 'down']);
  const n = played.length;
  ui.events(['close']);
  assert.strictEqual(played.length, n + 1, 'watch out cuts in over nice');
  assert(/october-watch-out\.mp3$/.test(played[played.length - 1]));

  // Summon: call now, the fight holds, then "Go, Booha, go!".
  const horde = { state: { status: 'playing', helper: { charge: 1, active: false, msLeft: 0 } },
    summon() { this.state.helper.active = true; this.state.helper.charge = 0; this.state.helper.msLeft = H.HELPER_MS; return true; } };
  t += 100;
  assert.strictEqual(ui.summon(horde), true);
  assert(/october-call\.mp3$/.test(played[played.length - 1]), 'call cuts in over watch out');
  assert.strictEqual(ui.frame(horde), true, 'the fight holds while October calls');
  t += F.CALL_MS + 10;
  assert.strictEqual(ui.frame(horde), false, 'then goes on');
  ends[ends.length - 1]({ failed: false });
  assert(/october-go\.mp3$/.test(played[played.length - 1]), 'go when the call ends (pass 2: not on a clock)');
  assert.strictEqual(ui.summon({ summon: () => false, state: horde.state }), false, 'a refused summon says nothing');

  // The end: caught or dawn always speaks.
  t += 100;
  ui.end('caught');
  assert(/october-caught\.mp3$/.test(played[played.length - 1]));
  ui.end('dawn');
  assert(/october-dawn\.mp3$/.test(played[played.length - 1]));
}

// 6. Page wiring.
{
  const page = read('millersburg.html');
  const js = read('js/millersburg.js');
  const pos = (f) => page.indexOf(`<script src="./${f}"></script>`);
  assert(pos('js/core/save-file.js') < pos('js/core/booha-skins.js'), 'skins after the save file');
  assert(pos('js/millersburg-horde.js') < pos('js/millersburg-fight.js') && pos('js/millersburg-fight.js') < pos('js/millersburg.js'));
  ['mb-summon', 'mb-summon-fill', 'mb-call', 'mb-call-img', 'mb-result-img']
    .forEach((id) => assert(page.includes(`id="${id}"`), `#${id}`));
  ['october-fight.webp', 'october-caught.webp', 'october-call.webp', 'october-cheer.webp'].forEach((f) => {
    assert(js.includes(`assets/img/millersburg-encounters/${f}`), `${f} used`);
    assert(fs.existsSync(path.join(root, 'assets/img/millersburg-encounters', f)), `${f} on disk`);
  });
  assert(/window\.BoohaSkins\.asset\('karasuki'\)\) \|\| BOOHA_FALLBACK/.test(js), 'Booha in the student\'s skin');
  assert(/sprites\.october = image\(OCTOBER_ART\.fight\);/.test(js));
  assert(/\$\('mb-summon'\)\.addEventListener\('click', callBooha\);/.test(js), 'BOOHA button');
  assert(/e\.key === ' ' \|\| e\.key === 'b'/.test(js), 'Space or B on a keyboard');
  assert(/const holding = playing && fightUI \? fightUI\.frame\(horde\) : false;[\s\S]{0,120}if \(!holding\) horde\.step/.test(js), 'the fight holds for the call');
  assert(/if \(devMode\) \{\s*window\.BoohaMillersburgDev = \{/.test(js), 'the meter helper exists only with the dev unlock');
  assert(/cheer\.hidden = !won;/.test(js), 'October cheers at dawn');
  assert(page.includes('Drag anywhere to move October.'), 'power screen talks about October');
  assert(page.includes('かかしにぶつかると') && !page.includes('かかしをタップすると'), 'welcome: bump into a scarecrow, not tap');
  assert(page.includes('ブーハーを呼んで'), 'welcome mentions calling Booha');
  for (const f of ['js/millersburg-fight.js', 'js/millersburg-horde.js', 'js/millersburg-sfx.js', 'js/millersburg.js', 'millersburg.html', 'theme/millersburg.css']) {
    const src = read(f);
    assert(!src.includes('—'), `${f}: no em dashes`);
    assert(!/\p{Extended_Pictographic}/u.test(src.replace(/★/g, '')), `${f}: no emoji`);
  }
}

console.log('Millersburg fight test passed: zaps vary without changing the rules, Booha meter and summon, watch-out once per approach, October\'s lines by priority, the call holds the fight, page wiring.');
