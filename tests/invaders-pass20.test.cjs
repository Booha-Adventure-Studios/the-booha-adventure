#!/usr/bin/env node
'use strict';

// Booha Invaders pass 20: sound that cannot stay dead, and the new start screen.
// Plays the real files in a small pretend browser with its own clock.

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
  const element = () => ({ style: {}, addEventListener: noop, appendChild: noop, querySelector: () => ({}), getContext: () => paint, getBoundingClientRect: () => ({ width: 1180, height: 820 }) });
  const elements = {};
  const box = { console: { log: noop, warn: e => { throw e; }, error: noop },
    document: { getElementById: id => elements[id] || (elements[id] = element()), createElement: element, head: element(), body: element(), documentElement: element(), addEventListener: noop },
    innerWidth: 1180, innerHeight: 820, devicePixelRatio: 1, matchMedia: () => ({ matches: true }), getComputedStyle: () => ({ getPropertyValue: () => '0' }), addEventListener: noop,
    requestAnimationFrame: f => { frame = f; }, performance: { now: () => now },
    setTimeout: (f, ms = 0) => { timers.push({ f, at: now + ms }); return timers.length; }, clearTimeout: noop,
    history: { pushState: noop }, location: { href: '', search: '' }, screen: {}, localStorage: { getItem: () => null, setItem: noop },
    InvadersArt: {}, Image: function () {}, Audio: function () { throw new Error('no recorded music'); }, BoohaSFX: { context: () => context } };
  box.window = box;
  vm.createContext(box);
  NAMES.forEach(file => vm.runInContext(read(file), box));   // one at a time, like a browser
  const run = code => vm.runInContext(code, box);
  run('requestAnimationFrame(tick); startInvadersRun(false);');
  return { run, box, heard, ears, context, play(seconds, each) {
    for (let i = 0; i < seconds * 60; i++) {
      now += 1000 / 60;
      const due = timers.filter(t => t.at <= now);
      timers = timers.filter(t => t.at > now);
      due.forEach(t => t.f());
      const f = frame; frame = null; if (each) each(); f(now);
    }
  } };
}

// Nothing with a memory sits in the shared sound path: a filter there kept one
// broken number and silenced a whole boss fight (Safari).
{
  const march = read('js/invaders-march.js'), sound = read('js/invaders-sound.js');
  assert.doesNotMatch(march, /createBiquadFilter/);
  const build = sound.slice(sound.indexOf('function buildAudio'), sound.indexOf('// \u2500\u2500 The safety net'));
  assert.ok(build.length > 200);
  assert.doesNotMatch(build, /createBiquadFilter/);
}

// A healthy game is left alone; a broken or dead one is built again and plays on.
{
  const g = game();
  g.play(3);
  assert.strictEqual(g.ears.made, 1, 'no rebuild while all is well');
  g.ears.hears = NaN; g.play(0.5); g.ears.hears = 0.1;
  assert.strictEqual(g.ears.made, 2, 'a broken number: rebuilt within about half a second');
  const before = g.heard.length; g.play(2);
  assert.ok(g.heard.length > before && g.run('march.playing'), 'and the band plays on');
  g.ears.hears = 0;
  g.play(3, () => g.run('voicesNow = Math.max(voicesNow, 5)'));
  assert.ok(g.ears.made > 2, 'dead silence while voices sound: rebuilt too');
}
{
  const g = game();
  g.ears.hears = 0; g.run('toggleMute()'); g.play(3, () => g.run('voicesNow = 5'));
  assert.strictEqual(g.ears.made, 1, 'sound off is not a fault');
}

// Voices that never report their end are forgotten.
{
  const g = game();
  g.play(0.2); g.run('paused = true; voicesNow = SOUND_CONFIG.maxVoices;'); g.play(4);
  assert.strictEqual(g.run('voicesNow'), 0);
}

// During a phone call nothing piles up, and it all comes back.
{
  const g = game();
  g.play(1);
  g.context.state = 'interrupted';
  const before = g.heard.length;
  g.run('playSfx("pink"); playBooShout(); playWeaponUpgrade(3);'); g.play(1);
  assert.strictEqual(g.heard.length, before);
  g.context.state = 'running'; g.play(1);
  assert.ok(g.heard.length > before);
}

// Effects leave room for the tune, and the BOO only makes it step back.
{
  const g = game();
  g.play(0.2);
  g.run('voicesNow = SOUND_CONFIG.maxVoices - SOUND_CONFIG.keptForMusic;');
  let n = g.heard.length; g.run('note({ f: 300 })'); assert.strictEqual(g.heard.length, n);
  g.run('note({ f: 300, out: march.gain })'); assert.strictEqual(g.heard.length, n + 1);
  assert.ok(g.run('SOUND_CONFIG.duckTo') >= 0.4);
}

// The start screen: every button is there, nothing scrolls, and the engine
// picks which one is big.
{
  for (const id of ['startBtn', 'invadersContinueBtn', 'invadersSaveMenuBtn', 'howToBtn', 'howCloseBtn', 'howCard', 'startSoundBtn', 'startExitBtn', 'invadersSaveStatus']) {
    assert.strictEqual(page.split(`id="${id}"`).length, 2, id);
  }
  assert.ok(page.indexOf('src="js/invaders-menu.js"') > page.indexOf('src="js/invaders-engine.js"'), 'the menu shares the engine\'s names');
  assert.match(read('js/invaders-engine.js'), /toggle\("has-save", saved\)/);
  const start = page.slice(page.indexOf('id="startOverlay"'), page.indexOf('id="tiltOverlay"'));
  for (const [, file] of start.matchAll(/src="\.\/([^"]+)"/g)) assert.ok(fs.existsSync(path.join(ROOT, file)), file);
  assert.strictEqual((start.match(/class="how-pic/g) || []).length, 6);
}

console.log('Booha Invaders pass 20 checks passed.');
