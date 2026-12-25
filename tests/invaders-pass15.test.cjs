#!/usr/bin/env node
'use strict';

// Booha Invaders pass 15: the sound made in code.
// Runs the real files with a pretend audio context that writes down every
// voice, so these check what would be heard and when.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const NAMES = ['data', 'sound', 'songs', 'march', 'pop', 'hud', 'boo', 'rooms', 'dark', 'flip', 'bugs', 'poopika', 'king', 'giant', 'ending', 'engine'].map(n => `js/invaders-${n}.js`);
const page = read('booha_invaders.html');

function game() {
  const noop = () => {};
  let now = 1000, frame = null, timers = [];
  const heard = [];                     // { at, f, noise } for every voice
  const param = () => ({ value: 0, first: null,
    setValueAtTime(v) { if (this.first == null) this.first = v; },
    exponentialRampToValueAtTime: noop, setTargetAtTime(v) { this.target = v; }, cancelScheduledValues: noop });
  const node = extra => Object.assign({ connect: noop, disconnect: noop }, extra);
  const source = noise => {
    const n = node({ frequency: param(), playbackRate: param(), type: '',
      start(at) { heard.push({ at, f: n.frequency.first, noise }); }, stop(at) { timers.push({ f: () => n.onended && n.onended(), at: at * 1000 }); } });
    return n;
  };
  const context = {
    state: 'running', sampleRate: 100, get currentTime() { return now / 1000; }, destination: node(), resume: () => Promise.resolve(),
    createGain: () => node({ gain: param() }), createOscillator: () => source(false), createBufferSource: () => source(true),
    createBiquadFilter: () => node({ frequency: param(), Q: param() }), createStereoPanner: () => node({ pan: param() }),
    createDynamicsCompressor: () => node({ threshold: param(), ratio: param(), knee: param(), attack: param(), release: param() }),
    createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) })
  };
  const paint = new Proxy({}, {
    get: (t, k) => k in t ? t[k] : k === 'measureText' ? () => ({ width: 50 })
      : /Gradient/.test(String(k)) ? () => ({ addColorStop: noop }) : noop,
    set: (t, k, v) => { t[k] = v; return true; }
  });
  const element = () => ({
    style: {}, addEventListener: noop, appendChild: noop, querySelector: () => ({}), getContext: () => paint,
    getBoundingClientRect: () => ({ width: 1180, height: 820 }), pause: noop, play: () => Promise.resolve()
  });
  const elements = {};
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
    history: { pushState: noop }, location: { href: '' }, screen: {}, localStorage: { getItem: () => null, setItem: noop },
    InvadersArt: {}, Image: function () {}, audioFiles: [], BoohaSFX: { context: () => context, setVolume: noop }
  };
  box.Audio = function (src) { box.audioFiles.push(src); return element(); };
  box.window = box;
  vm.createContext(box);
  NAMES.forEach(file => vm.runInContext(read(file), box));   // one at a time, like a browser
  const run = code => vm.runInContext(code, box);
  run('requestAnimationFrame(tick); startInvadersRun(false);');
  return {
    run, box, heard, context,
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
const quiet = 'bugs.length=0; bugShots.length=0; booShots.length=0; candies.length=0; droppers.length=0; dropperTimer=99; WS.spawnTimer=99; WS.phase="run"; booAutoCD=99;';

// One shared context for the whole app, and no recorded track for the waves.
{
  const g = game();
  assert.ok(g.run('audioCtx') === g.context, 'uses the app\'s shared audio context');
  assert.deepStrictEqual(g.box.audioFiles, [], 'no recorded music is downloaded');
}

// Every sound the engine asks for exists, and each one makes a sound.
{
  const g = game();
  const asked = new Set([...NAMES.map(read).join('\n').matchAll(/playSfx\("(\w+)"/g)].map(m => m[1]));
  ['hit', 'boss', 'sugar', ...JSON.parse(g.run('JSON.stringify(CANDY_TYPES)'))].forEach(k => asked.add(k));
  for (const kind of asked) {
    assert.ok(g.run(`typeof SFX.${kind} === 'function'`), `missing sound: ${kind}`);
    g.run('voicesNow=0; lastPlayed={};');
    const before = g.heard.length;
    g.run(`SFX.${kind}(1, 300)`);
    assert.ok(g.heard.length > before, `${kind} is silent`);
  }
}

// Kills climb: every step of a streak is higher than the one before.
{
  const g = game();
  const notes = JSON.parse(g.run('JSON.stringify([1,2,3,4,5,6,7,8,9,10,11,12].map(killPitch))'));
  notes.slice(1).forEach((n, i) => assert.ok(n > notes[i]));
  assert.ok(g.run('killPitch(200)') <= 93, 'and stay within hearing on a long streak');
}

// The march plays in waves, speeds up as bugs fall, and stops when it should.
{
  const g = game();
  g.play(2, () => { g.run(quiet); });
  assert.ok(g.heard.length > 8, 'the march is playing');
  const tempo = killed => g.run(`WS.groupIdx=2; WS.targetCount=8; WS.killed=${killed}; marchTempo()`);
  assert.ok(tempo(5) > tempo(0), 'faster as bugs fall');
  const count = (setup, seconds = 1.5) => {
    g.run('voicesNow=0;'); g.run(setup); g.play(0.3); const n = g.heard.length; g.play(seconds); return g.heard.length - n;
  };
  assert.strictEqual(count('paused=true'), 0, 'silent while paused');
  assert.ok((g.run('paused=false'), g.play(1, () => { g.run(quiet); }), g.heard.length) > 0);
  assert.strictEqual(count('muted=true'), 0, 'silent when the sound is off');
  g.run('muted=false; bossAlive=true;');
  assert.strictEqual(g.run('currentSong()'), 'bigDotty', 'a boss brings its own song');
  g.run('bossAlive=false; lives=0; player.energy=0;');
  g.play(3);
  const after = g.heard.length; g.play(2);
  assert.strictEqual(g.heard.length, after, 'silent after the game-over tune');
}

// A bigger streak brings in more of the band.
{
  const g = game();
  g.play(0.5);
  const bar = level => { g.run('voicesNow=0;'); g.run(`combo=${level};`); const n = g.heard.length; for (let s = 0; s < 8; s++) g.run(`voicesNow=0; playMarchStep(${s}, audioNow(), 0.25)`); return g.heard.length - n; };
  const plain = bar(0), tune = bar(8), drums = bar(16), choir = bar(31);
  assert.ok(plain < tune && tune < drums && drums < choir, `${plain} ${tune} ${drums} ${choir}`);
}

// Never more voices than an old iPad can take.
{
  const g = game();
  g.play(0.2);
  for (let i = 0; i < 200; i++) g.run('SFX.gold(1); SFX.kill(1, 200);');
  assert.ok(g.run('voicesNow <= SOUND_CONFIG.maxVoices'));
}

const order = ['data', 'art', 'sound', 'songs', 'march', 'boo', 'engine'].map(n => page.indexOf(`js/invaders-${n}.js`));
order.forEach((at, i) => assert.ok(at > 0 && (!i || at > order[i - 1]), 'scripts load in order'));

console.log('Booha Invaders pass 15 checks passed.');
