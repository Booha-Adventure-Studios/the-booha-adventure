#!/usr/bin/env node
'use strict';

// Booha Invaders pass 21: the bars, Game Over and win screen
// (js/invaders-hud.js). Every button is on the screen, big enough for a finger,
// and none covers another. Plays the real files in a small pretend browser.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const NAMES = ['data', 'sound', 'songs', 'march', 'pop', 'hud', 'boo', 'rooms', 'dark', 'flip', 'bugs', 'poopika', 'king', 'giant', 'ending', 'engine'].map(n => `js/invaders-${n}.js`);
const page = read('booha_invaders.html');

function game(coarse = true) {
  const noop = () => {};
  let now = 1000, frame = null, timers = [];
  const heard = [], ears = { made: 0, hears: 0.1 };
  const param = () => ({ value: 0, first: null, setValueAtTime(v) { if (this.first == null) this.first = v; },
    exponentialRampToValueAtTime: noop, setTargetAtTime(v) { this.target = v; }, cancelScheduledValues: noop });
  const node = extra => Object.assign({ connect: noop, disconnect: noop }, extra);
  const source = noise => {
    const n = node({ frequency: param(), playbackRate: param(), type: '', start() { heard.push({ f: n.frequency.first, noise }); },
      stop(at) { timers.push({ f: () => n.onended && n.onended(), at: at * 1000 }); } });
    return n;
  };
  const context = { state: 'running', sampleRate: 100, get currentTime() { return now / 1000; }, destination: node(), resume: () => Promise.resolve(),
    createGain: () => node({ gain: param() }), createOscillator: () => source(false), createBufferSource: () => source(true),
    createBiquadFilter: () => node({ frequency: param(), Q: param() }), createStereoPanner: () => node({ pan: param() }),
    createDynamicsCompressor: () => node({ threshold: param(), ratio: param(), knee: param(), attack: param(), release: param() }),
    createAnalyser: () => { ears.made++; return node({ fftSize: 0, getFloatTimeDomainData(out) { out.fill(ears.hears); } }); },
    createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }) };
  const paint = new Proxy({}, {
    get: (t, k) => k in t ? t[k] : k === 'measureText' ? () => ({ width: 50 }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: noop }) : noop,
    set: (t, k, v) => { t[k] = v; return true; } });
  const element = () => {
    const events = {};
    return { hidden: true, style: {}, addEventListener: (type, fn) => (events[type] ||= []).push(fn),
      click() { (events.click || []).forEach(fn => fn({})); }, appendChild: noop, querySelector: () => ({}),
      getContext: () => paint, getBoundingClientRect: () => ({ width: 1180, height: 820 }) };
  };
  const elements = {}, events = {};
  const box = { console: { log: noop, warn: e => { throw e; }, error: noop },
    document: { getElementById: id => elements[id] || (elements[id] = element()), createElement: element, head: element(), body: element(), documentElement: element(), addEventListener: noop, dispatchEvent: noop },
    CustomEvent: function () {},
    innerWidth: 1180, innerHeight: 820, devicePixelRatio: 1, matchMedia: () => ({ matches: coarse }), getComputedStyle: () => ({ getPropertyValue: () => '0' }), addEventListener: (type, fn) => (events[type] ||= []).push(fn),
    requestAnimationFrame: f => { frame = f; }, performance: { now: () => now },
    setTimeout: (f, ms = 0) => { timers.push({ f, at: now + ms }); return timers.length; }, clearTimeout: noop,
    history: { pushState: noop }, location: { href: '', search: '', reloads: 0, reload() { this.reloads++; } }, screen: {}, localStorage: { getItem: () => null, setItem: noop },
    InvadersArt: {}, Image: function () {}, Audio: function () { throw new Error('no recorded music'); }, BoohaSFX: { context: () => context } };
  box.window = box;
  vm.createContext(box);
  NAMES.forEach(file => vm.runInContext(read(file), box));   // one at a time, like a browser
  const run = code => vm.runInContext(code, box);
  run('requestAnimationFrame(tick); startInvadersRun(false);');
  return { run, box, heard, ears, context, elements, events, play(seconds, each) {
    for (let i = 0; i < seconds * 60; i++) {
      now += 1000 / 60;
      const due = timers.filter(t => t.at <= now);
      timers = timers.filter(t => t.at > now);
      due.forEach(t => t.f());
      const f = frame; frame = null; if (each) each(); f(now);
    }
  } };
}


const SIZES = [[1180, 820], [1024, 768], [844, 390], [667, 375], [1440, 900], [700, 900]];
const LOSE = 'lives=0; player.energy=0;';
function checkButtons(g, names, w, h, where) {
  const list = names.map(n => ({ n, ...JSON.parse(g.run(`JSON.stringify(${n})`)) }));
  for (const b of list) {
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= w && b.y + b.h <= h, `${where} ${w}x${h}: ${b.n} is on the screen ${JSON.stringify(b)}`);
    assert.ok(b.w >= 44 && b.h >= 42, `${where} ${w}x${h}: ${b.n} fits a finger`);
  }
  for (const a of list) for (const b of list) {
    if (a === b) continue;
    assert.ok(a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5, `${where} ${w}x${h}: ${a.n} covers ${b.n}`);
  }
}
for (const [w, h] of SIZES) {
  const g = game(w > h);
  Object.assign(g.box, { innerWidth: w, innerHeight: h });
  g.play(0.5);
  checkButtons(g, ['PAUSE_BTN'], w, h, 'playing');
  g.run(`startWave(8); ${LOSE}`); g.play(2);
  checkButtons(g, ['OVER_RETRY_BTN', 'OVER_FIRST_BTN', 'OVER_EXIT_BTN'], w, h, 'game over');
  g.run('startInvadersRun(false); startEnding();'); g.play(4);
  checkButtons(g, ['END_BTNS.secret', 'END_BTNS.more', 'END_BTNS.exit'], w, h, 'win');
}

// The lost part of the bar stays white for a moment, then drains. A new life
// and a new run start with a full, quiet bar.
{
  const g = game();
  g.play(0.3);
  g.run('player.energy = 60;'); g.play(0.04);
  assert.ok(g.run('hud.trail > hud.energy + 20'), 'the hit shows');
  g.play(2, () => g.run('player.energy = 60; player.hurtT = 0;'));
  assert.ok(g.run('hud.trail <= 60.01'), 'and drains');
  g.run('player.energy = 5;'); g.play(0.1); g.run('player.energy = 100;'); g.play(0.1);
  assert.strictEqual(g.run('hud.trail'), 100);
  g.run('player.energy = 20;'); g.play(0.1); g.run('resetGame()');
  assert.ok(g.run('hud.trail === 100 && hud.energy === 100'));
}

// The marks on the boss bar are where the engine changes its mood.
{
  const engine = read('js/invaders-engine.js'), hudFile = read('js/invaders-hud.js');
  assert.match(engine, /b\.phase === 1 && pct <= 0\.60/);
  assert.match(engine, /b\.phase === 2 && pct <= 0\.25/);
  assert.match(hudFile, /side, \[0\.25, 0\.6\]\)/);
  assert.ok(page.indexOf('js/invaders-pop.js') < page.indexOf('js/invaders-hud.js') && page.indexOf('js/invaders-hud.js') < page.indexOf('js/invaders-engine.js'));
}


// Expiry freezes a live attempt, even if the next occurrence is already open.
{
  const g = game();
  let week = 'first';
  g.box.ArcadeMenu = { unlocked: () => true };
  g.box.CALENDAR = { getCurrentCurriculumWeek: () => week, getCurriculumWeekOccurrenceKey: w => w };
  g.run('startInvadersRun(false)');
  week = 'second';
  g.play(1.2);
  assert.strictEqual(g.box.location.reloads, 1);
  assert.ok(g.run('accessExpired && paused'));
  const t = g.run('stageTime');
  g.play(1);
  assert.strictEqual(g.run('stageTime'), t);
  assert.strictEqual(g.run('saveInvadersCheckpoint("expired")'), false);
  assert.strictEqual(g.run('finishInvadersRun(false)'), false);
}

// Rotating and losing window focus cannot leave the game running or steering.
{
  const g = game();
  Object.assign(g.box, { innerWidth: 390, innerHeight: 844 });
  g.run('updateOrientationGate(); setPaused(false)');
  const t = g.run('stageTime');
  g.play(0.5);
  assert.ok(g.run('paused'));
  assert.strictEqual(g.run('stageTime'), t);
  Object.assign(g.box,{ innerWidth: 844, innerHeight: 390 });
  g.run('updateOrientationGate(); setPaused(false); keys.add("ArrowRight"); pointerDown=true; pointerX=100; dragId=1; tapStart={};');
  for (const fn of g.events.blur) fn();
  assert.ok(g.run('paused && !keys.size && !pointerDown && pointerX===null && dragId===null && tapStart===null'));
}

// Failed page writes must never submit points; a recoverable failure can retry.
{
  const g = game(), state = { pageState: {} }, submitted = [];
  let fail = true;
  g.box.BoohaSaveFile = { key: () => 'student', load: () => JSON.parse(JSON.stringify(state)),
    patch: (section, update) => { if (fail) return false; Object.assign(state[section], update); return true; } };
  g.box.BoohaScoreSystem = { submit: (...args) => {
    if (!g.box.BoohaSaveFile.patch('pageState', args[2].progress.pageState)) return false;
    submitted.push(args);
    return true;
  } };
  g.run('score=1234; lives=0; player.energy=0; endRun()');
  assert.strictEqual(submitted.length, 0);
  assert.ok(g.run('resultSaveFailed'));
  assert.strictEqual(g.elements.invadersSaveNotice.hidden, false);
  fail = false;
  g.play(2.2);
  assert.strictEqual(submitted.length, 1);
  assert.strictEqual(state.pageState.booha_invaders.totalScore, 1234);
  assert.strictEqual(state.pageState.booha_invaders.totalRuns, 1);
  assert.ok(g.elements.invadersSaveNotice.hidden);
  g.run('finishInvadersRun(false)');
  assert.strictEqual(submitted.length, 1);
}

// The final boss saves before the celebration. Restoring the next wave and
// finishing the extended run preserves one attempt and only adds new points.
{
  const g=game(), state={ pageState:{}, scores:{}, weekly:{}, meta:{ allTimeStars:0 } };
  let failCommit = false;
  const api = { key: () => 'student', load: () => JSON.parse(JSON.stringify(state)),
    patch: (section, update) => { Object.assign(state[section], JSON.parse(JSON.stringify(update))); return true; },
    save: data => { if (failCommit) return false; Object.assign(state, JSON.parse(JSON.stringify(data))); return true; } };
  g.box.BoohaSaveFile = api;
  g.box.BoohaAdventure = { save:api, registry:{ starsForScore: () => 3 }, registerSystem() {} };
  vm.runInContext(read('js/core/score-system.js'), g.box);
  g.run('startInvadersRun(false); startWave(FINAL_WAVE); score=5000; totalKills=20; WS.phase="boss"; bugs.length=0;');
  const before = JSON.stringify(state);
  failCommit = true;
  g.run('updateWaveSystem(0.02)');
  assert.strictEqual(JSON.stringify(state), before, 'failed result leaves both the checkpoint and profile untouched');
  assert.ok(g.run('resultSaveFailed && !victoryRecorded'));
  failCommit = false;
  g.run('saveInvadersVictory()');
  const earned = g.run('score');
  const victory = state.pageState.booha_invaders;
  assert.ok(victory.lastRun.completed && victory.checkpoint.won && victory.checkpoint.victoryRecorded);
  assert.strictEqual(victory.checkpoint.wave, g.run('FINAL_WAVE + 1'));
  assert.strictEqual(victory.totalScore, earned);
  assert.strictEqual(state.scores['bonus:booha_invaders'].attempts, 1);
  g.run('startEnding()');
  assert.ok(g.elements['ending-more'].hidden);
  g.run('ending.t=4; drawEnding()');
  for (const id of ['secret', 'more', 'exit']) assert.ok(!g.elements['ending-' + id].hidden);
  // A native button's keyboard activation dispatches the same click event.
  g.elements['ending-more'].click();
  assert.ok(!g.run('ending.on'));
  assert.ok(g.elements['ending-more'].hidden);
  g.run('startInvadersRun(true); score+=900; totalKills+=3; endRun()');
  const total = state.pageState.booha_invaders;
  const score = state.scores['bonus:booha_invaders'];
  assert.strictEqual(total.totalRuns, 1);
  assert.strictEqual(total.totalScore, earned + 900);
  assert.strictEqual(total.totalKills, 23);
  assert.strictEqual(score.totalScore, earned + 900);
  assert.strictEqual(score.attempts, 1);
  assert.strictEqual(score.recentRuns.length, 1);
  assert.ok(score.completed);
}

console.log('Booha Invaders pass 21 checks passed.');
