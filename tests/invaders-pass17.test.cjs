#!/usr/bin/env node
'use strict';

// Booha Invaders pass 17: Lights Out, Upside Down, Giant Booha, King Dotty,
// the ending, and Retry from the last room.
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

const CLEAR = `bugs.length=0; bugShots.length=0; booShots.length=0; candies.length=0; rocks.length=0; dropperTimer=99; activeFriends.length=0;
  WS.phase='run'; WS.targetCount=99; WS.spawned=99; WS.killed=0;`;
const lose = 'lives=0; player.energy=0;';

// Four rooms, then round again.
{
  const g = game();
  assert.deepStrictEqual([1, 6, 11, 16, 21].map(w => g.run(`roomForWave(${w}).id`)), ['forest', 'mirror', 'dark', 'flip', 'forest']);
  assert.deepStrictEqual([1, 5, 6, 10, 13, 20, 21].map(w => g.run(`roomStart(${w})`)), [1, 1, 6, 6, 11, 16, 21]);
}

// Lights Out: hits light bugs up, a BOO lights the room, the boss dims the lamp.
{
  const g = game();
  g.run(`startWave(11); ${CLEAR}`);
  assert.ok(g.run('lightsOut()'));
  g.run('lightUp(100, 100, 1);');
  assert.strictEqual(g.run('dark.sparks.length'), 1);
  g.run('boo.poseT=0.5; updateDark(1/60);');
  assert.ok(g.run('dark.brightT > 1'));
  g.run('bossAlive=true; dark.blowIn=0; boo.poseT=0;');
  g.run('for (let i=0;i<60;i++) updateDark(1/60);');
  assert.ok(g.run('dark.lamp < 0.6'), 'the boss blows the light down');
  g.run('bossAlive=false; startWave(1); lightUp(1,1);');
  assert.strictEqual(g.run('dark.sparks.length'), 0, 'only in the dark room');
}

// Upside Down: warned first, only the picture turns, and other rooms are upright.
{
  const g = game();
  g.run(`startWave(16); ${CLEAR} flip.nextIn=0;`);
  const stay = () => g.run('bugs.length=0; player.energy=100; WS.killed=0; flip.nextIn=Math.max(flip.nextIn, 5);');
  g.run('updateFlip(1/60);');
  assert.ok(g.run('flip.warnT > 0 && flip.turn === 1'), 'a warning before anything moves');
  const y = g.run('player.y');
  g.play(3, stay);
  assert.ok(g.run('worldTurned() && flip.turn === -1'));
  assert.strictEqual(g.run('player.y'), y, 'the game itself does not turn');
  assert.ok(g.run('screenY(player.y) < H()*0.3'), 'Booha is seen hanging at the top');
  g.run(`startWave(21); ${CLEAR}`);
  g.play(1, stay);
  assert.strictEqual(g.run('flipScale()'), 1);
}

// Giant Booha: nothing hurts him, he eats bugs, burps, and shrinks again.
{
  const g = game();
  g.run(`startWave(3); ${CLEAR} for (let i=0;i<5;i++) { spawnBug(); Object.assign(bugs[i], { job:undefined, tx:100+i*200, x:100+i*200, y:120, enterT:9, shieldT:0, hasShotOnce:true }); }
    startGiant(); hurtPlayer(50, SHAKE_CONFIG.bugHit, 'slime');`);
  g.play(0.1);
  g.run("hurtPlayer(50, SHAKE_CONFIG.bugHit, 'slime')");
  const energy = g.run('player.energy');
  g.play(4.5, () => { g.run('booShots.length=0; candies.length=0; WS.targetCount=99;'); });
  assert.ok(g.run('giant.eaten') >= 5, 'he ate them all');
  assert.strictEqual(g.run('player.energy'), energy);
  g.play(3.5, () => { g.run('booShots.length=0; candies.length=0;'); });
  assert.ok(!g.run('giantOn()') && g.run('giant.size') < 1.1);
}

// One giant candy is certain in every room.
{
  const g = game();
  g.run(`startWave(8); ${CLEAR} WS.groupIdx=2; GIANT_CONFIG.luck=0; countTowardCandy(400, 200); candies.length=0; countTowardCandy(400, 200);`);
  assert.strictEqual(g.run("WS.giantWave"), 8);
  assert.ok(!g.run("candies.some(c => c.type === 'giant')"), 'and only one');
}

// King Dotty: calls a few helpers; they vanish with him; then the ending.
{
  const g = game();
  g.run(`startWave(20); ${CLEAR} WS.phase='boss'; bossAlive=true; spawnKing(); Object.assign(bugs[0], { enterT:9, shieldT:0, y:bugs[0].ty, callIn:0 });`);
  g.play(16, () => { g.run('player.energy=100; player.hitIFrames=9; booShots.length=0; boo.charge=0; bugs[0].hp=bugs[0].maxHp;'); });
  const helpers = g.run('bugs.length - 1');
  assert.ok(helpers >= 1 && helpers <= g.run('KING_CONFIG.maxHelpers'), `${helpers} helpers`);
  g.run('bugs[0].hp=1; booShots.push({ x:bugs[0].x+bugs[0].w/2, y:bugs[0].y+bugs[0].h/2, vx:0, vy:-1, damage:5, hitBugs:[], dead:false });');
  g.play(6, () => { g.run('player.energy=100;'); });
  assert.ok(g.run('ending.on && thisRun.won'), 'beating him wins the game');
  assert.strictEqual(g.run('WS.wave'), 20);

  // Buttons wake up after a moment. The secret leads back, and Keep Playing goes on.
  assert.ok(g.run('endingReady()') || (g.play(3), g.run('endingReady()')));
  g.run('tapEnding(END_BTNS.secret.x+5, END_BTNS.secret.y+5);');
  assert.ok(!g.run('ending.playing') && g.run('ending.on'), 'without the intro player the buttons still work (the outro itself: pass 18)');
  g.run('tapEnding(END_BTNS.more.x+5, END_BTNS.more.y+5);');
  assert.ok(!g.run('ending.on') && g.run('WS.wave') === 21);
  g.run('WS.wave=25; WS.phase="run_done"; WS.phaseT=9; WS.bossDown=false;');
  g.play(0.1);
  assert.ok(!g.run('ending.on') && g.run('WS.wave') === 26, 'the ending comes once');
}

// Retry starts at the room you reached; only runs from wave 1 set a high score.
{
  const g = game();
  g.run(`startWave(8); score=5000; highScore=100; ${lose}`);
  g.play(1.5);
  assert.ok(g.run('gameOver.newHigh'), 'a run from wave 1 counts');
  g.run('tapGameOver(OVER_RETRY_BTN.x+5, OVER_RETRY_BTN.y+5);');
  assert.ok(g.run('WS.wave === 6 && score === 0 && lives === 3 && !thisRun.full'), 'back at the door of Mirror Hall');
  g.run(`score=99999; ${lose}`);
  g.play(1.5);
  assert.ok(!g.run('gameOver.newHigh') && g.run('highScore') === 5000, 'a room run does not');
  g.run('tapGameOver(OVER_FIRST_BTN.x+5, OVER_FIRST_BTN.y+5);');
  assert.ok(g.run('WS.wave === 1 && thisRun.full'), 'Start Over goes to wave 1');
  g.run(lose);
  g.play(1.5);
  g.run('tapGameOver(OVER_FIRST_BTN.x+1, OVER_RETRY_BTN.y+5);');
  assert.strictEqual(g.run('OVER_FIRST_BTN.w'), 0, 'no third button in the first room');
}

// A lost run is still there tomorrow: the title screen offers that room.
{
  const g = game();
  const store = {};
  g.box.BoohaSaveFile = { key: () => 'k', load: () => ({ pageState: store }), patch: (_, v) => Object.assign(store, JSON.parse(JSON.stringify(v))) };
  g.box.BoohaScoreSystem = { submit: (_id, _score, opts) => g.box.BoohaSaveFile.patch('pageState', opts.progress.pageState) };
  g.run(`startWave(13); score=700; ${lose}`);
  g.play(1);
  const saved = store.booha_invaders;
  assert.ok(saved.active && saved.checkpoint.wave === 11 && saved.checkpoint.full === false);
  g.run('startInvadersRun(true)');
  assert.ok(g.run('WS.wave === 11 && !thisRun.full && lives === 3'));
}

// A room can bring its own Dotty; without one it borrows the normal one.
{
  const g = game();
  g.run("startWave(6); IMG.bugNormal={ id:'plain' }; IMG.dotty={ mirror:{ normal:{ id:'own' } } };");
  assert.strictEqual(g.run("dottyArt('normal').id"), 'own');
  g.run('startWave(11);');
  assert.strictEqual(g.run("dottyArt('normal').id"), 'plain');
}

const order = ['rooms', 'dark', 'flip', 'bugs', 'poopika', 'king', 'giant', 'ending', 'engine'].map(n => page.indexOf(`js/invaders-${n}.js`));
order.forEach((at, i) => assert.ok(at > 0 && (!i || at > order[i - 1]), 'scripts load in order'));

console.log('Booha Invaders pass 17 checks passed.');
