#!/usr/bin/env node
// CommonJS on purpose: the Desktop parent project declares ESM globally.
// Juku sounds: neutral (never right/wrong), quiet during clips and the
// reading round, classroom-low, cooldown on smashed buttons.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

let voices = 0;
const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
const node = extra => Object.assign({ connect() {}, disconnect() {}, start() {}, stop() {} }, extra);
const ctx = {
  state: 'running', currentTime: 0, sampleRate: 8000, destination: {},
  createOscillator() { voices++; return node({ type: 'sine', frequency: param() }); },
  createGain() { return node({ gain: param() }); },
  createBuffer(ch, n) { return { getChannelData: () => new Float32Array(n) }; },
  createBufferSource() { voices++; return node({ buffer: null }); },
  createBiquadFilter() { return node({ type: '', Q: param(), frequency: param() }); }
};
const body = { dataset: {} };
const context = {
  window: {}, document: { body }, console, Date, Math, Set, Number, Object,
  setTimeout: () => 0
};
context.window.window = context.window;
context.window.BoohaSFX = { context: () => ctx };
context.window.JUKU_CONFIG = { sound: { enabled: true, volume: 0.45 } };
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/juku-sfx.js'), 'utf8'), context,
  { filename: 'js/juku-sfx.js' });
const S = context.window.BoohaJukuSfx;
let clock = 1e12;
context.Date = { now: () => clock };
const tick = () => { clock += 1000; };

for (const name of S.names) {
  tick();
  assert.strictEqual(S.play(name, 2), true, `${name} plays on a running context`);
}
assert.ok(voices > 0);
assert.ok(!S.names.some(n => /right|wrong|correct|error|fail|buzz/i.test(n)),
  'there are no right/wrong sounds');

// Cooldown: a smashed tile gives one pop, not a barrage.
tick();
assert.strictEqual(S.play('place', 0), true);
assert.strictEqual(S.play('place', 1), false, 'the same sound cannot repeat within the cooldown');

// Silent while a clip plays; back once it ends or pauses.
const clip = { paused: false, ended: false };
S.track(clip);
tick();
assert.strictEqual(S.play('lock'), false, 'no cue over a word or sentence clip');
clip.ended = true;
tick();
assert.strictEqual(S.play('lock'), true, 'cues return when the clip ends');
const replaced = { paused: undefined };     // a clip whose state is unknown is not "playing"
S.track(replaced);
tick();
assert.strictEqual(S.play('pick'), true);

// Silent during the reading round.
body.dataset.jukuPhase = 'reading';
tick();
assert.strictEqual(S.play('phase'), false, 'no cue while students read aloud');
body.dataset.jukuPhase = 'order';

// Off switch, and nothing before the first tap unlocks audio.
context.window.JUKU_CONFIG.sound.enabled = false;
tick();
assert.strictEqual(S.play('phase'), false);
context.window.JUKU_CONFIG.sound.enabled = true;
ctx.state = 'suspended';
tick();
assert.strictEqual(S.play('phase'), false, 'no sound until the shared context runs');
ctx.state = 'running';

// Wiring: neutral lock-in, shared engine first, clips tracked.
const tests = fs.readFileSync(path.join(ROOT, 'js/juku-tests.js'), 'utf8');
assert.ok(!/ok\s*\?\s*sfx|sfx\([^)]*\bok\b/.test(tests), 'no sound depends on correctness');
assert.strictEqual((tests.match(/new Audio\(opts\.audioUrl\)/g) || []).length,
  (tests.match(/trackClip\(new Audio\(opts\.audioUrl\)\)/g) || []).length,
  'every question clip is tracked');
const html = fs.readFileSync(path.join(ROOT, 'juku.html'), 'utf8');
assert.ok(html.indexOf("'js/booha-sfx.js'") > 0 &&
  html.indexOf("'js/booha-sfx.js'") < html.indexOf("'js/juku-sfx.js'"),
  'the shared sound engine loads before the juku sounds');
assert.ok(context.window.JUKU_CONFIG.sound.volume <= 0.6, 'classroom-low level');
const cfgSrc = fs.readFileSync(path.join(ROOT, 'js/juku-config.js'), 'utf8');
assert.ok(/sound:\s*{\s*enabled:\s*true,\s*volume:\s*0\.\d+/.test(cfgSrc));

// The look is neutral too: the lock-in stamp and the progress dots never
// depend on correctness.
const stampSites = tests.match(/lockStamp\(\);/g) || [];
assert.strictEqual(stampSites.length, (tests.match(/sfx\('lock'\)/g) || []).length,
  'the OK stamp appears exactly where the neutral lock sound plays');
const dots = tests.slice(tests.indexOf('function itemCountHTML'), tests.indexOf('function lockStamp'));
assert.ok(dots && !/\bok\b|correct/.test(dots), 'progress dots show position only');
assert.ok(!/ok\s*\?[^:]*lockStamp/.test(tests), 'no stamp depends on correctness');
const page = fs.readFileSync(path.join(ROOT, 'juku.html'), 'utf8');
assert.ok(page.includes('.juku-stamp') && page.includes('justify-content: safe center'),
  'stamp styles exist and tall test pages scroll instead of clipping');

console.log('Juku sound checks passed.');
