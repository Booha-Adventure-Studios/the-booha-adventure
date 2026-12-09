#!/usr/bin/env node
'use strict';

// Millersburg audio pass 2 (Dec 2026): October's waiting lines belong to one
// fight. "Go, Booha, go!" plays when the call clip ends, only if the call
// played through and the same fight is on with Booha still out. A line
// frees the voice when its clip ends, so a short call no longer blocks
// "go". "New best!" is dropped when the student leaves the result screen
// or starts another fight; the page cancels on every screen change.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const F = loadClassicScript(path.join(root, 'js/millersburg-fight.js'));

function rig() {
  let t = 0;
  const played = [];
  const timers = [];
  const el = () => ({ hidden: true, disabled: true, style: {}, classList: { add() {}, remove() {}, toggle() {} }, offsetWidth: 1 });
  const ui = F.createFightUI({
    play: (url, then) => played.push({ url, then }),
    url: (f) => f,
    now: () => t,
    helperMs: 5000,
    setTimeout: (fn, ms) => { const x = { fn, at: t + ms, live: true }; timers.push(x); return x; },
    clearTimeout: (x) => { if (x) x.live = false; },
    els: { button: el(), fill: el(), banner: el(), bannerImg: el() }
  });
  const horde = {
    state: { status: 'playing', helper: { charge: 1, active: false, msLeft: 0 } },
    summon() { this.state.helper.active = true; this.state.helper.charge = 0; this.state.helper.msLeft = 5000; return true; }
  };
  return {
    ui, horde, played,
    last: () => played[played.length - 1],
    tick(ms) { t += ms; timers.filter((x) => x.live && x.at <= t).forEach((x) => { x.live = false; x.fn(); }); }
  };
}
const isGo = (p) => p && p.url === 'october-go.mp3';

// 1. A short call clip ends early: go still plays (the voice is free).
{
  const r = rig();
  r.ui.start();
  r.ui.summon(r.horde);
  assert.strictEqual(r.last().url, 'october-call.mp3');
  r.tick(600);
  r.last().then({ failed: false });
  assert(isGo(r.last()), 'go right after the call, even before LINE_MS');
  assert.strictEqual(r.ui.frame(r.horde), true, 'the fight still holds for the banner');
}

// 2. A failed call drops go.
{
  const r = rig();
  r.ui.start();
  r.ui.summon(r.horde);
  r.last().then({ failed: true });
  assert(!isGo(r.last()));
}

// 3. The fight ended, or Booha is no longer out: go is dropped.
{
  const r = rig();
  r.ui.start();
  r.ui.summon(r.horde);
  const call = r.last();
  r.ui.end('caught');
  call.then({ failed: false });
  assert(!r.played.some(isGo), 'no go after the fight ended');
}
{
  const r = rig();
  r.ui.start();
  r.ui.summon(r.horde);
  r.horde.state.helper.active = false;
  r.last().then({ failed: false });
  assert(!r.played.some(isGo), 'no go once Booha has left');
}
{
  const r = rig();
  r.ui.start();
  r.ui.summon(r.horde);
  const call = r.last();
  r.ui.start();
  call.then({ failed: false });
  assert(!r.played.some(isGo), 'no go into the next fight');
}

// 4. No clock: frame() never says go on its own.
{
  const r = rig();
  r.ui.start();
  r.ui.summon(r.horde);
  for (let i = 0; i < 100; i++) { r.tick(50); r.ui.frame(r.horde); }
  assert(!r.played.some(isGo), 'go waits for the call to end');
  assert.strictEqual(F.GO_AFTER_MS, undefined);
}

// 5. New best: plays on the result screen, dropped by cancel() or a new fight.
{
  const r = rig();
  r.ui.start();
  r.ui.end('dawn');
  r.ui.best(2000);
  r.tick(2000);
  assert.strictEqual(r.last().url, 'october-best.mp3', 'new best plays');
}
{
  const r = rig();
  r.ui.start();
  r.ui.end('dawn');
  r.ui.best(2000);
  r.tick(500);
  r.ui.cancel();
  r.tick(5000);
  assert(!r.played.some((p) => p.url === 'october-best.mp3'), 'leaving the result screen drops it');
}
{
  const r = rig();
  r.ui.start();
  r.ui.end('caught');
  r.ui.best(1700);
  r.ui.start();
  r.tick(5000);
  assert(!r.played.some((p) => p.url === 'october-best.mp3'), 'a new fight drops it');
}

// 6. A line that is cut off never reports, and a stale end does not free
//    the voice for a newer line.
{
  const r = rig();
  r.ui.start();
  r.ui.say('watch');
  const watch = r.last();
  r.ui.say('call');
  watch.then({ failed: false });
  assert.strictEqual(r.ui.say('ready'), false, 'the call still holds the voice');
}

// 7. Page wiring.
{
  const js = read('js/millersburg.js');
  const src = read('js/millersburg-fight.js');
  assert(/play: \(url, then\) => playSequence\(\[url\], \{ then \}\)/.test(js), 'clip ends reach the fight voice');
  const show = js.slice(js.indexOf('function show(name)'), js.indexOf('/* ── Images'));
  assert(/if \(fightUI && name !== 'fight' && name !== 'result'\) fightUI\.cancel\(\);/.test(show), 'one cleanup point on screen changes');
  assert(!/goAt|GO_AFTER_MS/.test(src), 'no clock for go');
  for (const f of ['js/millersburg-fight.js', 'js/millersburg.js']) {
    const s = read(f);
    assert(!s.includes('—'), `${f}: no em dashes`);
    assert(!/\p{Extended_Pictographic}/u.test(s), `${f}: no emoji`);
  }
}

console.log('Millersburg fight voice test passed: go follows a finished call in the same fight, lines free the voice when they end, new best dropped on leaving or a new fight, one cleanup point.');
