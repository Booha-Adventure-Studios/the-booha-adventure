#!/usr/bin/env node
'use strict';
// Booha Destruction pass 2: every sound and song is made in code, and the words
// that pop up. A pretend sound system checks every number the kit gives it: one
// bad number can silence a whole game in Safari.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const page = read('booha_destruction.html'), engine = read('js/destruction_1.js');
const FILES = ['destruction-sound', 'destruction-songs', 'destruction-music', 'destruction-pop'];

// 1) No recordings left, and the page loads the kit before the engine.
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(f => f.isDirectory() ? walk(path.join(dir, f.name)) : [f.name]);
assert.deepStrictEqual(walk(path.join(ROOT, 'assets/destruction')).filter(f => /\.(mp3|m4a|wav|ogg)$/.test(f)), [], 'no sound files');
[page, engine, ...FILES.map(f => read(`js/${f}.js`))].forEach(src => assert.ok(!/\.mp3|decodeAudioData|createMediaElement/.test(src)));
assert.ok(!/createOscillator|new AudioC/.test(engine), 'the engine makes no sound itself');
const order = ['booha-sfx', ...FILES, 'destruction_1'].map(f => page.indexOf(`src="./js/${f}.js"`));
assert.ok(order.every((at, i) => at > 0 && (!i || at > order[i - 1])), 'load order');
for (const font of (page + read("theme/destruction.css") + read("theme/arcade-menu.css")).match(/assets\/fonts\/[\w-]+\.woff2/g)) assert.ok(fs.existsSync(path.join(ROOT, font)), font);

// 2) A pretend sound system.
let clock = 0, started = [], wave = 0;
const good = (n, what) => assert.ok(Number.isFinite(n), `${what} got ${n}`);
const knob = () => {
  const k = { _v: 0, get value() { return this._v; }, set value(n) { good(n, 'a knob'); this._v = n; }, cancelScheduledValues() {} };
  k.setValueAtTime = (n, t) => { good(n, 'a knob'); good(t, 'a time'); k._v = n; };
  k.exponentialRampToValueAtTime = (n, t) => { assert.ok(n > 0, 'a glide needs a number above zero'); k.setValueAtTime(n, t); };
  k.setTargetAtTime = (n, t) => k.setValueAtTime(n, t);
  return k;
};
const node = kind => ({ kind, connect(to) { assert.ok(to, 'plugged into something'); return to; }, disconnect() {}, frequency: knob(), gain: knob(), Q: knob(), pan: knob(),
  threshold: knob(), ratio: knob(), knee: knob(), attack: knob(), release: knob(),
  start(at) { this.at = at == null ? clock : at; good(this.at, 'a start'); if (kind !== 'lfo') started.push(this); },
  stop(at) { good(at, 'a stop'); this.end = at; }, getFloatTimeDomainData(d) { d.fill(wave); } });
const audio = { state: 'running', sampleRate: 100, get currentTime() { return clock; }, destination: node('end'), resume: () => Promise.resolve(), suspend: () => Promise.resolve(),
  createGain: () => node('gain'), createOscillator: () => node('osc'), createBufferSource: () => node('noise'), createBiquadFilter: () => node('filter'),
  createDynamicsCompressor: () => node('limiter'), createStereoPanner: () => node('pan'), createAnalyser: () => node('ear'), createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }) };
const pass = seconds => { clock += seconds; started.filter(n => n.end <= clock && !n.over).forEach(n => { n.over = true; if (n.onended) n.onended(); }); };

const window = { BoohaSFX: { context: () => audio }, matchMedia: () => ({ matches: false }) };
const context = vm.createContext({ window, document: { addEventListener() {} }, console, Float32Array });
FILES.forEach(f => vm.runInContext(read(`js/${f}.js`), context));
const { DestructionSound: S, DestructionMusic: M, DestructionPop: P } = window;

// 3) Every sound plays, and every ghost has its own voice and its own way out.
const listen = (kind, o) => { pass(5); started = []; S.play(kind, o); assert.ok(started.length, `${kind} ${o.who || o.mat || ''} is heard`);
  return started.map(n => [n.kind, Math.round(n.frequency._v), (n.end - n.at).toFixed(2)].join()).join('|'); };
const roster = [...engine.matchAll(/\{ id:'(\w+)', name:/g)].map(m => m[1]);
assert.strictEqual(roster.length, 10);
for (const kind of S.kinds) for (const mat of ['cracker', 'bell', 'bubble', 'jelly', 'whoopee', 'hiccup']) listen(kind, { mat, who: 'booha', k: 0.5, hard: 0.5, n: 4, i: 2, x: 700, to: 900 });
for (const kind of ['shout', 'leave']) {
  const heard = roster.map(who => listen(kind, { who, x: 700 }));
  assert.strictEqual(new Set(heard).size, 10, `ten different ways to ${kind}`);
}
[...engine.matchAll(/Sound\.play\('(\w+)'/g)].forEach(m => assert.ok(S.kinds.includes(m[1]), `the kit knows ${m[1]}`));
assert.deepStrictEqual([...S.ghosts].sort(), [...roster].sort());
// A collapse can't use every voice: the band keeps some.
pass(5); for (let i = 0; i < 60; i++) { clock += 0.029; S.play('break', { mat: 'bubble', n: i, x: 700 }); }
assert.ok(S.voices() <= 34, `${S.voices()} voices in a collapse`);

// 4) Five songs of sixteen bars, every word a note.
assert.strictEqual(M.songs.length, 5);
M.songs.forEach(song => {
  assert.strictEqual(song.chords.length, 16); assert.strictEqual(song.tune.length, 128);
  song.tune.forEach(n => assert.ok(n === 0 || (n > 55 && n < 91), `${song.name}: ${n}`));
});
const play = (state, seconds) => { const from = started.length; for (let t = 0; t < seconds; t += 1 / 30) { pass(1 / 30); M.tick(Object.assign({ on: true, mood: 'play', song: 0, pct: 0 }, state)); } return started.length - from; };
pass(5); started = [];
const quiet = play({ pct: 0 }, 8), loud = play({ pct: 95 }, 8);
assert.ok(loud > quiet * 1.8, `the band grows as the tower falls (${quiet} to ${loud} notes)`);
const speed = M.state().tempo; play({ pct: 95, hurry: true }, 4); assert.ok(M.state().tempo > speed * 1.1, 'the last ghost hurries the band');
assert.strictEqual(play({ mood: 'rest' }, 3), 0, 'silent for the fanfare');

// 5) Broken sound is built again, and the band comes back.
wave = NaN; S.check(1000); wave = 0.1; S.check(1001);
assert.ok(play({}, 4) > 10, 'music after a rebuild');
S.setMuted(true); assert.strictEqual(play({}, 2), 0, 'mute stops the band'); S.setMuted(false);

// 6) Words: only the biggest news, and Japanese the font file can draw.
Object.entries(P.EVENTS).forEach(([kind, e]) => assert.ok(/^[ぁ-ゖァ-ヺー！ ]+$/.test(e.jp), `${kind}: ${e.jp} stays in kana`));
assert.deepStrictEqual([1, 2, 3, 4, 5, 8, 9, 12].map(P.wordForCount), ['', '', 'crash', '', 'smash', 'kaboom', '', 'mayhem']);
const letters = []; let thumps = 0;
P.init({ sounds: { letter: i => letters.push(i), word: () => { thumps++; } } });
P.say('crash'); P.say('smash'); assert.strictEqual(P.state().active, 'smash');
P.say('miss'); assert.strictEqual(P.state().active, 'smash', 'a small word never cuts off a big one');
P.say('last'); assert.deepStrictEqual([...P.state().waiting], ['last']);
for (let i = 0; i < 70; i++) P.update(1 / 60);
assert.strictEqual(letters.slice(0, 6).join(''), '012345'); assert.ok(thumps >= 1);
assert.strictEqual(P.state().active, 'last', 'the patient word has its turn');
P.say('won'); P.clear(); assert.strictEqual(P.state().active, null);

console.log('Booha Destruction pass 2 test passed: sounds, ten voices, five songs, rebuilt sound and pop words');
