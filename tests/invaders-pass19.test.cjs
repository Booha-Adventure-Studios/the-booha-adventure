#!/usr/bin/env node
'use strict';

// Booha Invaders pass 19: every popup word comes from js/invaders-pop.js, one big
// message at a time, in the game's own two fonts.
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

const big = g => g.run('pops.big && pops.big.kind');

// A new wave announces itself once, then gets out of the way.
{
  const g = game();
  const seen = [];
  g.play(4, () => { const k = big(g); if (k && seen[seen.length - 1] !== k) seen.push(k); });
  assert.strictEqual(seen[0], 'wave');
  assert.ok(!seen.slice(1).includes('wave'), 'only once');
}

// A streak: one message with its bonus, and the bonus is still scored.
{
  const g = game();
  g.run(`${CLEAR} clearPops(); score=0; combo=4; registerKill(10, 100, 100);`);
  assert.strictEqual(g.run('pops.big.en + pops.big.bonus'), '5 STREAK!+50');
  assert.strictEqual(g.run('score'), 65);
  assert.strictEqual(g.run('window._scorePopups.length'), 1, 'the bonus is not shown twice');
}

// Importance: a friend waits, a streak never covers a boss, a clear lets a fresh streak land.
{
  const g = game();
  g.run(`${CLEAR} clearPops(); popBoss(BOSS_NAMES.king); popStreak(10, 100, 1); popFriend('Blue-Boo joined!', 'ブルー');`);
  assert.strictEqual(big(g), 'boss');
  g.run('for (let i=0;i<60*2.6;i++) updatePops(1/60);');
  assert.strictEqual(big(g), 'friend', 'and then the friend is introduced');
  g.run(`clearPops(); popStreak(10, 100, 1); popWaveClear(75);`);
  assert.strictEqual(big(g), 'streak');
  g.run('for (let i=0;i<60;i++) updatePops(1/60);');
  assert.strictEqual(big(g), 'clear');
}

// After a boss there is one message, with the bonus.
{
  const g = game();
  g.run(`startWave(5); ${CLEAR} clearPops(); awardWaveClear();`);
  assert.strictEqual(big(g), null);
  g.run('triggerMilestone(5);');
  assert.strictEqual(g.run('pops.big.en'), 'BOSS DOWN!');
  assert.match(g.run('pops.big.bonus'), /^\+\d+$/);
}

// A new room shows its name and hint instead of the wave number.
{
  const g = game();
  g.run('startWave(6);');
  const seen = new Set();
  g.play(3, () => { if (big(g)) seen.add(big(g)); g.run('player.energy=100'); });
  assert.ok(seen.has('room') && !seen.has('wave'));
}

// Words beside Booha stay on the screen, and a new run starts clean.
{
  const g = game();
  g.run(`player.x=0; popSide('BUG BOMB!', 'ぜんぶ', 'gold'); drawPops();`);
  assert.strictEqual(g.run('pops.side.side'), 1, 'toward the middle');
  g.run('popShout(); resetGame();');
  assert.ok(g.run('!pops.big && !pops.side && !pops.shout && !pops.waiting.length'));
}

// The fonts: in the app, loaded by the page's stylesheet, no outside server.
{
  const css = read('theme/arcade-menu.css');
  assert.ok(page.includes('./theme/arcade-menu.css'));
  for (const file of ['lilita-one-400.woff2', 'mochiy-pop-one-kana.woff2']) {
    assert.ok(css.includes(`../assets/fonts/${file}`) && fs.existsSync(path.join(ROOT, 'assets/fonts', file)), file);
  }
  for (const file of ['lilita-one-OFL.txt', 'mochiy-pop-one-OFL.txt']) assert.ok(fs.existsSync(path.join(ROOT, 'assets/fonts', file)), file);
  assert.doesNotMatch(css + page, /fonts\.googleapis/);
  assert.ok(page.indexOf('js/invaders-pop.js') > 0 && page.indexOf('js/invaders-pop.js') < page.indexOf('js/invaders-engine.js'));
}

console.log('Booha Invaders pass 19 checks passed.');
