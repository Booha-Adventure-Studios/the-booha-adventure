#!/usr/bin/env node
'use strict';

// Booha Invaders pass 14: the BOO, candy from bugs, and the new art.
// Plays the real files in a small pretend browser with its own clock.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const FILES = ['js/invaders-data.js', 'js/invaders-sound.js', 'js/invaders-songs.js', 'js/invaders-march.js', 'js/invaders-pop.js', 'js/invaders-hud.js', 'js/invaders-boo.js', 'js/invaders-rooms.js', 'js/invaders-dark.js', 'js/invaders-flip.js', 'js/invaders-bugs.js', 'js/invaders-poopika.js', 'js/invaders-king.js', 'js/invaders-giant.js', 'js/invaders-ending.js', 'js/invaders-engine.js'];
const page = read('booha_invaders.html');

function game() {
  const noop = () => {};
  const paint = new Proxy({}, {
    get: (t, k) => k in t ? t[k]
      : k === 'measureText' ? () => ({ width: 50 })
      : /Gradient/.test(String(k)) ? () => ({ addColorStop: noop }) : noop,
    set: (t, k, v) => { t[k] = v; return true; }
  });
  const element = () => {
    const on = {};
    return {
      style: {}, on, addEventListener: (type, f) => { on[type] = f; }, appendChild: noop, querySelector: () => ({}),
      getContext: () => paint, getBoundingClientRect: () => ({ width: 1180, height: 820 }),
      setPointerCapture: noop, pause: noop, play: () => { box.plays++; return Promise.resolve(); }
    };
  };
  const elements = {};
  let now = 1000, frame = null, timers = [];
  const box = {
    plays: 0,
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
  FILES.forEach(file => vm.runInContext(read(file), box));   // one at a time, like a browser
  const run = code => vm.runInContext(code, box);
  run('requestAnimationFrame(tick); startInvadersRun(false);');
  return {
    run, box,
    touch: (type, x, y, id) => elements.mobileHoldControls.on[type]({ clientX: x, clientY: y, pointerId: id, preventDefault: noop }),
    wait: ms => { now += ms; },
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

const TWO_BUGS = `bugs.length=0; rocks.length=0; dropperTimer=99; WS.phase='run'; WS.targetCount=99; WS.spawned=99; WS.killed=0;
  spawnBug(); spawnBug(); bugs.forEach((b, i) => Object.assign(b, { tx:300+i*500, ty:120, x:300+i*500, y:120, enterT:9,
    shieldT:0, hasShotOnce:true, fireCD:99, hp:50, maxHp:50, diveCD:99 }));`;

// Not full: nothing happens, however often it is mashed.
{
  const g = game();
  g.run(`${TWO_BUGS} boo.charge=99;`);
  for (let i = 0; i < 20; i++) assert.strictEqual(g.run('tryBoo()'), false);
  assert.strictEqual(g.run('boo.charge'), 99, 'mashing costs and gains nothing');
}

// Full: shots turn around, a diving bug is knocked back, all bugs are stunned.
{
  const g = game();
  g.run(`${TWO_BUGS} boo.charge=100; booShots.length=0; booAutoCD=9;
    bugShots.push({ x:200, y:500, vx:0, vy:200, r:8, t:0, dead:false, dmg:10 }, { x:900, y:600, vx:0, vy:200, r:8, t:0, dead:false, dmg:10 });
    Object.assign(bugs[0], { diving:true, diveScale:1, diveVx:0, diveVy:300, y:400 });`);
  assert.strictEqual(g.run('tryBoo()'), true);
  assert.strictEqual(g.run('boo.charge'), 0);
  assert.strictEqual(g.run('tryBoo()'), false, 'one shout per full breath');
  let sent = 0;
  g.play(0.8, () => { sent = Math.max(sent, g.run('booShots.filter(s => s.isReturned).length')); });
  assert.ok(sent >= 2, 'both shots fly back');
  assert.strictEqual(g.run('bugShots.length'), 0, 'no bug shot is left');
  assert.strictEqual(g.run('bugs[0].diving'), false, 'the dive is broken off');
  assert.ok(g.run('bugs[1].stunT > 0'), 'bugs see stars');
  assert.strictEqual(g.run('player.energy'), 100);
  g.play(1.5);
  assert.ok(g.run('bugs.some(b => b.hp < 50)'), 'the returned shots hit the bugs');
}

// Breath comes from beaten bugs and from close shaves.
{
  const g = game();
  g.run(`${TWO_BUGS} boo.charge=0; bugs[0].hp=1; booShots.push({ x:330, y:150, vx:0, vy:-10, damage:1, hitBugs:[], dead:false }); updateProjectiles(1/60);`);
  assert.strictEqual(g.run('boo.charge'), g.run('BOO_CONFIG.perKill'));
  g.run(`boo.charge=0; player.hitIFrames=0; bugShots.length=0;
    bugShots.push({ x:player.x+player.w+20, y:player.y+player.h*0.5, vx:0, vy:100, r:8, t:0, dead:false });
    updateProjectiles(1/60); updateProjectiles(1/60);`);
  assert.strictEqual(g.run('boo.charge'), g.run('BOO_CONFIG.perNearMiss'), 'counted once per shot');
}

// Touch: a quick tap shouts, a drag only steers, a second finger shouts.
{
  const ready = `${TWO_BUGS} boo.charge=100; boo.waveR=0;`;
  const g = game();
  g.run(ready);
  g.touch('pointerdown', 500, 700, 1); g.wait(80); g.touch('pointerup', 503, 701, 1);
  assert.strictEqual(g.run('boo.used'), 1, 'tap');
  g.run(ready);
  g.touch('pointerdown', 500, 700, 1); g.wait(120); g.touch('pointermove', 640, 700, 1); g.touch('pointerup', 640, 700, 1);
  assert.strictEqual(g.run('boo.used'), 1, 'a drag is not a tap');
  g.touch('pointerdown', 500, 700, 1); g.touch('pointerdown', 900, 700, 2);
  assert.strictEqual(g.run('boo.used'), 2, 'second finger');
  g.touch('pointermove', 950, 700, 2); g.touch('pointerup', 950, 700, 2);
  assert.strictEqual(g.run('pointerX'), 500, 'the second finger never takes over the steering');
}

// Candy falls out of bugs, not from the sky; nearly beaten players get pink.
{
  const g = game();
  g.run(`${TWO_BUGS} candies.length=0; bugShots.length=0;`);
  g.play(15, () => { g.run('player.energy=100; booShots.length=0; bugShots.length=0;'); });
  assert.strictEqual(g.run('candies.length'), 0, 'waiting brings no candy');
  g.run('candyIn=1; player.energy=20; WS.wave=16; countTowardCandy(400, 200);');
  assert.strictEqual(g.run('candies.length'), 1);
  assert.strictEqual(g.run('candies[0].type'), 'pink');
}

// Losing the last energy and touching candy in the same moment is still a loss.
{
  const g = game();
  g.run(`lives=0; player.energy=0; candies.push({ x:player.x+player.w/2, y:player.y+10, vx:0, vy:0, fall:0, type:'pink', dead:false }); updateCandy(1/60);`);
  assert.strictEqual(g.run('player.energy'), 0, 'candy does not bring Booha back');
  g.play(0.1);
  assert.ok(g.run('!!gameOver'));
  assert.ok(!g.run('marchAllowed()'), 'no music over the score screen');
}

// A lone bug nobody shoots gets restless and dives, even on wave 1.
{
  const g = game();
  g.run(`${TWO_BUGS} bugs.length=1; bugs[0].diveCD=0; WS.wave=1;`);
  let dived = false;
  g.play(40, () => { g.run('booShots.length=0; bugShots.length=0; player.energy=100; candies.length=0;'); if (g.run('bugs[0] && bugs[0].diving')) { dived = true; return false; } });
  assert.ok(dived);
}

// Every picture the game asks for is in the repo.
{
  const box = {};
  vm.createContext(box);
  vm.runInContext(read('js/invaders-data.js') + ';this.paths = JSON.stringify(ASSET_PATHS); this.types = JSON.stringify(CANDY_TYPES);', box);
  const paths = JSON.parse(box.paths);
  const all = JSON.stringify(paths).match(/assets\/[^"]+\.webp/g);
  all.forEach(file => assert.ok(fs.existsSync(path.join(ROOT, file)), `missing art: ${file}`));
  assert.deepStrictEqual(Object.keys(paths.candies).sort(), JSON.parse(box.types).sort(), 'each candy has a picture');
}

assert.ok(page.indexOf('js/invaders-boo.js') > 0 && page.indexOf('js/invaders-boo.js') < page.indexOf('js/invaders-engine.js'), 'the BOO loads before the engine');

console.log('Booha Invaders pass 14 checks passed.');
