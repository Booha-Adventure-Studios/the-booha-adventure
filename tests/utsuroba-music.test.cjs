#!/usr/bin/env node
'use strict';

// Utsuroba's music (js/utsuroba-music.js), made in code. How it is played, live or
// as files in Safari on a Mac, is js/booha-band.js, tested in karasuki-music.test.cjs.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

const booked = [];
const param = () => new Proxy({ value: 0 }, { get: (o, k) => (k === 'value' ? o.value : (v, t) => { assert.ok(Number.isFinite(v), String(k)); if (t !== undefined) assert.ok(t >= 0); }), set: (o, k, v) => { o[k] = v; return true; } });
const node = () => ({ gain: param(), frequency: param(), detune: param(), Q: param(), pan: param(), threshold: param(), ratio: param(), knee: param(), attack: param(), release: param(),
  connect() {}, disconnect() {}, start(t) { booked.push(t); }, stop() {} });
const ac = { sampleRate: 100, createBuffer: (_, n) => ({ getChannelData: () => new Float32Array(n) }) };
['Gain', 'DynamicsCompressor', 'Convolver', 'Oscillator', 'BiquadFilter', 'BufferSource', 'StereoPanner', 'Analyser'].forEach(k => { ac[`create${k}`] = node; });

const w = {}; w.window = w; vm.createContext(w);
let options = null;
w.document = {}; w.BoohaBand = { create: o => { options = o; return { play(size) { options.size = size; }, park() {}, state: () => ({}) }; } };
vm.runInContext(read('js/utsuroba-music.js'), w);
vm.runInContext(read('js/utsuroba-data.js'), w);
const M = w.UtsurobaMusic, T = M.tune;

assert.strictEqual(M.BARS.length, 48);
assert.strictEqual(T.STEPS, 48 * T.BAR);
assert.strictEqual(T.STEPS % T.PIECE, 0, 'files are made in whole pieces');
M.BARS.forEach(name => assert.strictEqual(M.CHORDS[name].length, 4, name));
assert.strictEqual(M.TUNE.length, 32, 'the ghost sings from bar 9 to the fall');
M.TUNE.forEach((bar, b) => { let end = 0; bar.forEach(([at, , len]) => { assert.ok(at >= end, `line ${b + 1} overlaps`); end = at + len; }); assert.ok(end <= T.BAR, `line ${b + 1} is too long`); });

// Every Drifter in the world has an instrument, and each one makes the band bigger.
assert.deepStrictEqual([...M.FRIENDS].sort(), [...w.UTSUROBA_DATA.drifters].map(d => d.id).sort());
let friends = [], level = 1;
M.follow({ friends: () => friends, level: () => level });
M.play(); assert.strictEqual(options.size(), 0);
const kit = T.build(ac, node()); let last = 0;
for (let size = 0; size <= 6; size++) {
  friends = M.FRIENDS.slice(0, size);
  booked.length = 0;
  for (let n = 0; n < T.STEPS; n++) T.step(kit, n, n, size);
  assert.ok(booked.length > last, `${size} friends: a bigger band`);
  last = booked.length;
}
friends = ['ph', 'ks', 'ph', 'nobody'];
assert.strictEqual(options.size(), 2, 'twice is once, and strangers do not play');
assert.strictEqual(T.CAST(1), 'ph'); assert.strictEqual(T.CAST(2), 'ph+ks', 'in the order they came');
level = 0; assert.strictEqual(options.level(), 0);

// In the world.
const html = read('utsuroba.html'), world = read('js/utsuroba.js');
const at = f => html.indexOf(`<script src="js/${f}"></script>`);
assert.ok(at('booha-sfx.js') > 0 && at('booha-sfx.js') < at('booha-band.js') && at('booha-band.js') < at('utsuroba-music.js') && at('utsuroba-music.js') < at('utsuroba.js'), 'script order');
assert.doesNotMatch(world, /utsuroba-music\.mp3/);
assert.strictEqual((world.match(/\n    restUtsurobaMusic\(\);/g) || []).length, 2, 'silent for a reading and for the dance');
assert.strictEqual((world.match(/MUSIC\.park\(\);/g) || []).length, 2, 'Karasuki and Akiya');
assert.match(world, /level: \(\) => \(musicResting \? 0 : musicLevel\)/);
assert.match(read('js/core/intro-config.js'), /lines: \['UTSUROBA'\][^\n]*\n\s*sting: 'utsuroba'/);
assert.match(read('js/core/intro-stings.js'), /\n    utsuroba\(c, out\) \{/);
console.log('PASS Utsuroba music: 48 bars, six Drifters');
