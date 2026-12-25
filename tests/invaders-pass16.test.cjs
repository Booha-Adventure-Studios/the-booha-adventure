#!/usr/bin/env node
'use strict';

// Booha Invaders pass 16: Mirror Hall, Poopika, and the bugs with a job.
// Plays the real files in a small pretend browser with its own clock.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const FILES = ['js/invaders-data.js', 'js/invaders-sound.js', 'js/invaders-songs.js', 'js/invaders-march.js', 'js/invaders-pop.js', 'js/invaders-hud.js', 'js/invaders-boo.js', 'js/invaders-rooms.js', 'js/invaders-dark.js', 'js/invaders-flip.js', 'js/invaders-bugs.js', 'js/invaders-poopika.js', 'js/invaders-king.js', 'js/invaders-giant.js', 'js/invaders-ending.js', 'js/invaders-engine.js'];
const page = read('booha_invaders.html');

function game(search = '') {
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
    history: { pushState: noop }, location: { href: '', search }, screen: {},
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

const IN_HALL = `startWave(8); bugs.length=0; candies.length=0; rocks.length=0; dropperTimer=99; activeFriends.length=0;
  WS.phase='run'; WS.targetCount=99; WS.spawned=99; WS.killed=0;`;
const hire = (job, x = 560) => `{ const keep = pickBugJob; pickBugJob = () => '${job}'; spawnBug(); pickBugJob = keep;
  const b = bugs[bugs.length-1]; Object.assign(b, { tx:${x}, ty:150, x:${x}, y:150, enterT:9, shieldT:0, hasShotOnce:true }); }`;
const POOPIKA = `startWave(10); bugs.length=0; rocks.length=0; activeFriends.length=0; WS.phase='boss'; bossAlive=true; spawnPoopika();
  Object.assign(bugs[0], { enterT:9, shieldT:0, y:bugs[0].ty, fireCD:99, sayIn:99 });`;

// Rooms follow the waves, and come round again.
{
  const g = game();
  const at = w => g.run(`roomForWave(${w}).id`);
  assert.deepStrictEqual([1, 5, 6, 10, 11, 16].map(at), ['forest', 'forest', 'mirror', 'mirror', 'dark', 'flip']);
  g.run('startWave(6)');
  assert.ok(g.run('inMirrorHall() && room.titleT > 0'), 'the hall announces itself');
  g.run('resetGame(); startWave(1);');
  assert.ok(!g.run('inMirrorHall()'), 'a new run starts in the forest');
}

// The reflection: opposite side, same shots; it breaks, Booha is unhurt, it comes back.
{
  const g = game();
  g.run(`${IN_HALL} player.x=100; booShots.length=0; combo=0; fireBooShot();`);
  assert.strictEqual(g.run('booShots.length'), 2);
  assert.ok(Math.abs(g.run('booShots[0].x + booShots[1].x') - 1180) < 0.001, 'shots mirror each other');
  g.run(`bugShots.push({ x:reflectionX()+player.w/2, y:player.y+player.h/2, vx:0, vy:1, r:8, t:0, dead:false, dmg:10 }); updateProjectiles(1/60);`);
  assert.strictEqual(g.run('player.energy'), 100);
  assert.ok(!g.run('reflectionWhole()'), 'a shot breaks it');
  g.run('booShots.length=0; fireBooShot();');
  assert.strictEqual(g.run('booShots.length'), 1, 'a broken reflection does not fire');
  g.play(5.5, () => { g.run('bugShots.length=0; droppers.length=0;'); });
  assert.ok(g.run('reflectionWhole()'), 'it mends');
  g.run(`startWave(3); booShots.length=0; combo=0; timedWeapon.remaining=0; fireBooShot();`);
  assert.strictEqual(g.run('booShots.length'), 1, 'no reflection outside the hall');
}

// Umbrella: blocks from below, folds to spit, loses it to a BOO.
{
  const g = game();
  g.run(`${IN_HALL} ${hire('umbrella')}`);
  const shoot = extra => g.run(`{ const b=bugs[0], hp=b.hp; b.shieldT=0; booShots.length=0;
    booShots.push({ x:b.x+b.w/2, y:b.y+b.h/2, vx:0, vy:-100, damage:1, hitBugs:[], dead:false, ${extra} }); updateProjectiles(1/60); const d=hp-b.hp; b.hp=hp; d }`);
  g.run('bugs[0].hp=50;');
  assert.strictEqual(shoot(''), 0, 'blocked');
  assert.strictEqual(shoot('isPiercing:true, pierce:2'), 1, 'piercing shots go through');
  g.run('booTouches(bugs[0]);');
  assert.strictEqual(shoot(''), 1, 'no umbrella after a BOO');
}

// Thief: grabs falling candy, gives back better candy, and leaves by herself.
{
  const g = game();
  g.run(`${IN_HALL} ${hire('thief')} candies.push({ x:700, y:260, vx:0, vy:0, fall:0, type:'pink', dead:false });`);
  g.play(3, () => { g.run('booShots.length=0; bugShots.length=0;'); });
  assert.strictEqual(g.run('bugs[0].loot'), 2, 'she took it');
  g.run('candies.length=0; jobBugBeaten(bugs[0]);');
  assert.strictEqual(g.run('candies.length'), 2);
  assert.ok(g.run('candies.every(c => BUG_JOBS.thief.drops.includes(c.type))'));
  g.run('candies.length=0;');
  const before = g.run('WS.killed');
  g.play(16, () => { g.run('booShots.length=0; bugShots.length=0; candies.length=0; player.energy=100;'); });
  assert.strictEqual(g.run('WS.killed'), before + 1, 'an escaped thief never holds up the wave');
}

// Conductor: the others wait, then shoot together; without her they are confused.
{
  const g = game();
  g.run(`${IN_HALL} ${hire('conductor')} for (let i=0;i<6;i++) { spawnBug(); Object.assign(bugs[bugs.length-1], { job:undefined, tx:100+i*160, ty:300, enterT:9, shieldT:0, hasShotOnce:true, fireCD:0, diveCD:99 }); }`);
  let most = 0;
  g.play(9, () => { g.run('booShots.length=0; player.energy=100; player.hitIFrames=9;'); most = Math.max(most, g.run('bugShots.length')); g.run('bugShots.length=0;'); });
  assert.ok(most >= 5, `one volley, not single shots (${most})`);
  g.run('jobBugBeaten(bugs[0]);');
  assert.ok(g.run('bugs.slice(1).every(b => b.stunT > 0)'));
}

// Poopika: staring makes her big, ugly and tough; the mirror is the way in.
{
  const g = game();
  g.run(POOPIKA);
  const small = g.run('bugs[0].h');
  g.play(3, () => { g.run('player.x = bugs[0].x + bugs[0].w/2 - player.w/2; player.energy=100; booShots.length=0; bugs[0].swapIn=99;'); });
  assert.ok(g.run('bugs[0].ugly') && g.run('bugs[0].h') > small * 1.3, 'stared at: big and ugly');
  assert.ok(g.run('shotPower(bugs[0], {})') < 1 && g.run('shotPower(bugs[0], { fromMirror:true })') > 1);
  g.play(4, () => { g.run('player.x = bugs[0].x > W()/2 ? 0 : W()-player.w; player.energy=100; booShots.length=0; bugs[0].swapIn=99;'); });
  assert.ok(!g.run('bugs[0].ugly'), 'left alone: cute again');
}

// Her switch trades places without a jump under the finger, and warns first.
{
  const g = game();
  g.run(`${POOPIKA} bugs[0].phase=2; player.x=100; pointerX=130; dragOffsetX=0; bugs[0].swapIn=0;`);
  g.play(0.1, () => { g.run('booShots.length=0;'); });
  assert.ok(g.run('bugs[0].swapT > 0'), 'a warning first');
  g.run('player.x=100; pointerX=100+player.w/2; dragOffsetX=0; swapWithReflection();');
  assert.ok(Math.abs(g.run('player.x') - (1180 - 100 - g.run('player.w'))) < 0.001);
  const x = g.run('player.x'); g.play(0.3, () => { g.run('bugs[0].swapT=0; bugs[0].swapIn=99;'); });
  assert.ok(Math.abs(g.run('player.x') - x) < 2, 'the finger keeps its grip');
}

// Beating her ends the fight like any boss.
{
  const g = game();
  g.run(`${POOPIKA} bugs[0].hp=1; booShots.push({ x:bugs[0].x+bugs[0].w/2, y:bugs[0].y+bugs[0].h/2, vx:0, vy:-1, damage:1, hitBugs:[], dead:false, fromMirror:true });`);
  g.play(6, () => { g.run('player.energy=100;'); });
  assert.strictEqual(g.run('WS.wave'), 11);
  assert.ok(!g.run('inMirrorHall()'));
}

// ?wave= is only a look around: it saves nothing.
{
  const g = game('?wave=6');
  assert.strictEqual(g.run('WS.wave'), 6);
  assert.strictEqual(g.run('saveInvadersCheckpoint("x")'), false);
  assert.strictEqual(g.run('finishInvadersRun(false); runStartedAt > 0'), true, 'the run is not counted');
  assert.strictEqual(game('').run('WS.wave'), 1);
}

// The art is there, and the scripts load before the engine.
{
  const box = {};
  vm.createContext(box);
  vm.runInContext(read('js/invaders-data.js') + ';this.paths = JSON.stringify(ASSET_PATHS);', box);
  JSON.stringify(JSON.parse(box.paths)).match(/assets\/[^"]+\.webp/g).forEach(f => assert.ok(fs.existsSync(path.join(ROOT, f)), `missing art: ${f}`));
  ['rooms', 'bugs', 'poopika'].forEach(n => assert.ok(page.indexOf(`js/invaders-${n}.js`) > 0 && page.indexOf(`js/invaders-${n}.js`) < page.indexOf('js/invaders-engine.js')));
}

console.log('Booha Invaders pass 16 checks passed.');
