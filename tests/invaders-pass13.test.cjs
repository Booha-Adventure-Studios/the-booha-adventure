#!/usr/bin/env node
'use strict';

// Booha Invaders pass 13: the rules, checked by playing.
// Runs the real data and engine files in a small pretend browser with its
// own clock, so these check what happens, not how the code is worded.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const engine = read('js/invaders-engine.js');
const page = read('booha_invaders.html');

function game() {
  const noop = () => {};
  const paint = new Proxy({}, {
    get: (t, k) => k in t ? t[k]
      : k === 'measureText' ? () => ({ width: 50 })
      : /Gradient/.test(String(k)) ? () => ({ addColorStop: noop }) : noop,
    set: (t, k, v) => { t[k] = v; return true; }
  });
  const element = () => ({
    style: {}, addEventListener: noop, appendChild: noop, querySelector: () => ({}),
    getContext: () => paint, getBoundingClientRect: () => ({ width: 1180, height: 820 }),
    pause: noop, play: () => Promise.resolve()
  });
  const elements = {};
  let now = 1000, frame = null, timers = [];
  const box = {
    console: { log: noop, warn: e => { throw e; }, error: noop },
    document: {
      getElementById: id => elements[id] || (elements[id] = element()), createElement: element,
      head: element(), body: element(), documentElement: element(), addEventListener: noop
    },
    innerWidth: 1180, innerHeight: 820, devicePixelRatio: 1, matchMedia: () => ({ matches: true }),
    getComputedStyle: () => ({ getPropertyValue: () => '0' }), addEventListener: noop,
    requestAnimationFrame: f => { frame = f; }, performance: { now: () => now },
    setTimeout: (f, ms = 0) => { timers.push({ f, at: now + ms }); return timers.length; }, clearTimeout: noop,
    history: { pushState: noop }, location: { href: '' }, screen: {},
    localStorage: { getItem: () => null, setItem: noop },
    InvadersArt: {}, Image: function () {}, Audio: function () { return element(); }
  };
  box.window = box;
  vm.createContext(box);
  // One file at a time, in page order, the way a browser does it.
  for (const code of [read('js/invaders-data.js'), read('js/invaders-sound.js'), read('js/invaders-songs.js'), read('js/invaders-march.js'), read('js/invaders-pop.js'), read('js/invaders-hud.js'), read('js/invaders-boo.js'), read('js/invaders-rooms.js'), read('js/invaders-dark.js'), read('js/invaders-flip.js'), read('js/invaders-bugs.js'), read('js/invaders-poopika.js'), read('js/invaders-king.js'), read('js/invaders-giant.js'), read('js/invaders-ending.js'), engine]) vm.runInContext(code, box);
  const run = code => vm.runInContext(code, box);
  run('requestAnimationFrame(tick); startInvadersRun(false);');
  return {
    run,
    play(seconds, each) {
      for (let i = 0; i < seconds * 60; i++) {
        now += 1000 / 60;
        const due = timers.filter(t => t.at <= now);
        timers = timers.filter(t => t.at > now);
        due.forEach(t => t.f());
        const f = frame; frame = null; f(now);
        if (each && each() === false) return;
      }
    }
  };
}

// One settled bug at the top, right above Booha.
const ONE_BUG = `bugs.length=0; WS.phase='run'; WS.targetCount=99; WS.spawned=99; WS.killed=0; spawnBug();
  Object.assign(bugs[0], { tx:560, ty:120, x:560, y:120, enterT:9, shieldT:0, hasShotOnce:true, fireCD:99, hp:999, maxHp:999 });`;

// Moving keeps the weapon you earned.
{
  const g = game();
  g.run('combo=8; playerMoving=true; booShots.length=0; fireBooShot();');
  assert.strictEqual(g.run('booShots.length'), 3, 'spread still fires three shots while moving');
}

// A dive really reaches Booha, and gives a warning first.
{
  const g = game();
  g.run(`startWave(3); ${ONE_BUG} rocks.length=0; dropperTimer=99; bugs[0].diveCD=0;`);
  let warned = false, touched = false;
  g.play(4, () => {
    g.run('bugShots.length=0; booShots.length=0; candies.length=0;');
    if (g.run('bugs[0] && !bugs[0].diving && bugs[0].diveWind > 0')) warned = true;
    if (g.run('player.energy < 100')) { touched = true; return false; }
  });
  assert.ok(warned, 'the bug shivers before it dives');
  assert.ok(touched, 'a dive hits a Booha who does not move');
}

// A dodged dive leaves by the bottom and comes back to its place.
{
  const g = game();
  g.run(`startWave(3); ${ONE_BUG} dropperTimer=99; bugs[0].diveCD=0;`);
  let below = false;
  g.play(5, () => {
    g.run('bugShots.length=0; booShots.length=0; candies.length=0; if (bugs[0].diving) player.x=20; bugs[0].diveCD=Math.max(bugs[0].diveCD, bugs[0].diveT||0);');
    if (g.run('bugs[0].y > player.y')) below = true;
    if (below && g.run('!bugs[0].diving && bugs[0].enterT >= bugs[0].enterDur')) return false;
  });
  assert.ok(below, 'the dive goes past Booha');
  assert.ok(g.run('bugs[0].y < 300'), 'and the bug returns to the top');
}

// Difficulty comes from the wave, not from how long the game has been open.
{
  const g = game();
  const at = (wave, seconds) => g.run(`WS.wave=${wave}; WS.skillMult=1; stageTime=${seconds}; waveFireCooldown(WS.wave)`);
  assert.strictEqual(at(1, 0), at(1, 500), 'time alone changes nothing');
  assert.ok(at(15, 0) < at(1, 0), 'later waves shoot more often');
  assert.ok(!/fireRamp|stageTime - 1/.test(engine), 'no clock-based ramp is left');
}

// Pink candy helps: faster fire, and nothing extra for the enemy.
{
  const g = game();
  const wait = boost => g.run(`combo=0; booAutoCD=0; player.boost=${boost}; updateFiring(0); booAutoCD`);
  assert.ok(wait(3) < wait(0), 'three pink candies fire faster');
  assert.ok(!/boost >= 3\)\s*(targetMult|base)/.test(engine), 'and do not speed up the bugs');
}

// The shield stops every kind of hit, once.
{
  const g = game();
  g.run('player.hitIFrames=0; playerShield=8; hurtPlayer(22, SHAKE_CONFIG.dropperPlayer, "boss");');
  assert.strictEqual(g.run('player.energy'), 100, 'no energy lost');
  assert.strictEqual(g.run('playerShield'), 0, 'the shield is used up');
  assert.strictEqual((engine.match(/lives--/g) || []).length, 1, 'all damage goes through hurtPlayer');
}

// Bosses hit at least as hard as a normal bug.
{
  const g = game();
  assert.ok(g.run('WS.wave=5; bugs.length=0; spawnBossDotty(); bugs[0].shotDmg') >= 10);
}

// Beating a boss is celebrated, then the next wave starts.
{
  const g = game();
  g.run(`WS.wave=5; WS.phase='boss'; bossAlive=true; bugs.length=0;`);
  let party = false;
  g.play(6, () => { if (g.run('milestoneAnim.active')) party = true; });
  assert.ok(party, 'the boss banner shows');
  assert.strictEqual(g.run('WS.wave'), 6, 'and wave 6 begins');
}

// The streak waits while there is nothing to shoot.
{
  const g = game();
  g.run(`bugs.length=0; combo=9; comboTimer=1;`);
  g.run('for (let i=0;i<200;i++) { bugs.length=0; update(1/60); }');
  assert.strictEqual(g.run('combo'), 9);
}

// Losing shows the score with a retry; early taps are ignored.
{
  const g = game();
  g.run('score=500; lives=0; player.energy=0;');
  g.play(0.2);
  assert.ok(g.run('!!gameOver && gameOver.newHigh'), 'game over, with the new best noticed');
  g.run('tapGameOver(OVER_RETRY_BTN.x+5, OVER_RETRY_BTN.y+5)');
  assert.ok(g.run('!!gameOver'), 'a frantic tap does not skip the screen');
  g.play(1.2);
  g.run('tapGameOver(OVER_RETRY_BTN.x+5, OVER_RETRY_BTN.y+5)');
  assert.ok(g.run('!gameOver && lives===3 && score===0 && WS.wave===1'), 'retry starts a fresh run');
}

// iPads ignore ctx.filter, so nothing may depend on it.
assert.ok(!/ctx\.filter/.test(engine), 'no canvas filters');
assert.ok(page.indexOf('js/invaders-art.js') > 0 && page.indexOf('js/invaders-art.js') < page.indexOf('js/invaders-engine.js'), 'art helper loads before the engine');
assert.ok(!/<video/.test(page), 'the ending is an outro on the intro player, not a video (pass 18)');

// No emoji in the game or on its title page.
const shown = (engine + page).replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '');
assert.ok(!/[\u{1F000}-\u{1FAFF}]/u.test(shown), 'no emoji');

console.log('Booha Invaders pass 13 checks passed.');
