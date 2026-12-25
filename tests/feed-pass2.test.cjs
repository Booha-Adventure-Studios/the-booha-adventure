#!/usr/bin/env node
'use strict';
// Feed Booha pass 2: all sound is made in code. Effects (js/feed-sound.js),
// five songs (js/feed-songs.js) and the band that follows the game (js/feed-music.js).

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const page = read('feed_booha.html'), engine = read('js/feed_booha_1.js');

// A pretend audio clock that records every voice started on it.
const started = [], live = new Set();
const param = () => ({ value: 0, setValueAtTime(v) { assert.ok(Number.isFinite(v)); }, setTargetAtTime(v) { this.target = v; assert.ok(Number.isFinite(v)); },
  exponentialRampToValueAtTime(v) { assert.ok(v > 0 && Number.isFinite(v), 'ramps need a value above zero'); }, cancelScheduledValues() {} });
const node = extra => Object.assign({ connect() {}, disconnect() {} }, extra);
const source = () => { const s = node({ frequency: param(), start(t) { s.at = t; started.push(s); live.add(s); }, stop(t) { s.end = t; } }); return s; };
const ac = {
  currentTime: 0, state: 'running', sampleRate: 100, destination: {},
  createGain: () => node({ gain: param() }), createBiquadFilter: () => node({ frequency: param(), Q: param() }),
  createDynamicsCompressor: () => node({ threshold: param(), ratio: param(), knee: param(), attack: param(), release: param() }),
  createStereoPanner: () => node({ pan: param() }), createDelay: () => node({ delayTime: param() }),
  createBuffer: () => ({ getChannelData: () => new Float32Array(100) }), createOscillator: source, createBufferSource: source
};
function advance(seconds) {
  ac.currentTime += seconds;
  for (const s of [...live]) if (s.end != null && s.end <= ac.currentTime) { live.delete(s); if (s.onended) s.onended(); }
}
const window = { BoohaSFX: { context: () => ac } };
const box = { window, document: { addEventListener() {}, hidden: false }, Math, console };
vm.createContext(box);
for (const f of ['js/feed-sound.js', 'js/feed-songs.js', 'js/feed-music.js']) vm.runInContext(read(f), box);
const { FeedSound: S, FeedMusic: M } = window;

// 1) Every effect plays, ends, and gives its voices back.
S.wake();
for (const kind of S.kinds) {
  const before = started.length;
  S.play(kind, { x: 200, i: 3, pitch: 2, length: 130, seconds: 0.4, combo: 2, n: 1, stars: 3, streak: 3, hard: 0.5 });
  assert.ok(started.length > before, `${kind} makes a sound`);
  advance(4);
  assert.strictEqual(S.voices(), 0, `${kind} finishes`);
}

// 2) Every sound the engine asks for exists, and so does one for every popup word.
for (const m of engine.matchAll(/SOUND\.play\('(\w+)'/g)) assert.ok(S.kinds.includes(m[1]), `unknown sound: ${m[1]}`);
for (const k of ['yum', 'chomp', 'gulp', 'tasty', 'perfect', 'hot', 'boo', 'rush', 'booha', 'wild', 'chapter', 'close', 'miss']) assert.ok(S.kinds.includes(k), k);

// 3) The songs are complete.
assert.strictEqual(M.songs.length, 5, 'one song per room');
for (const s of M.songs) {
  assert.strictEqual(s.tune.length, s.steps * s.chords.length, `${s.name}: the tune fills every bar`);
  assert.ok(s.tune.every(n => n === 0 || (n >= 60 && n <= 92)), `${s.name}: every note is readable and in range`);
}

// 4) The band follows the streak, breathes, rests, and never piles up voices.
assert.deepStrictEqual([0, 1, 2, 3, 5, 7, 10, 40].map(M.layerOf), [0, 0, 1, 2, 3, 4, 5, 5]);
function play(seconds, state) {
  const before = started.length; let most = 0;
  for (let t = 0; t < seconds; t += 1 / 60) { M.tick(Object.assign({ playing: true, mood: 'play', room: 0, streak: 0 }, state)); most = Math.max(most, S.voices()); advance(1 / 60); }
  return { notes: started.length - before, most };
}
const quiet = play(8, { streak: 0 }), slow = M.state().tempo;
const busy = play(8, { streak: 10 });
assert.ok(quiet.notes > 20 && busy.notes > quiet.notes * 2, 'a long streak brings in more players');
assert.ok(M.state().tempo > slow, 'and a little more speed');
assert.ok(busy.most <= 48, `voices stay under the ceiling (${busy.most})`);
play(1.5, { mood: 'down' });
assert.ok(M.state().tempo < slow * 0.8, 'a miss winds the band down');
play(0.5, { mood: 'rest' });
assert.strictEqual(play(2, { mood: 'rest' }).notes, 0, 'the band stops for the fanfare');
play(1, { room: 2 }); assert.strictEqual(M.state().song, 2, 'a new room brings its own song');
play(1, { room: 7 }); assert.strictEqual(M.state().song, 2, 'rooms past the last one wrap around');

// 5) The falling whistle is one voice, and it always lets go.
const whistles = started.length;
for (let y = 200; y < 700; y += 10) S.fall(270, y);
assert.strictEqual(started.length - whistles, 2, 'one whistle and its wobble');
S.endFall(); assert.ok(!S.falling());

// 6) Sound off means off.
S.fall(270, 300); S.setMuted(true);
assert.ok(!S.falling(), 'the whistle stops');
const silent = started.length;
S.play('boo', {}); S.fall(270, 300); play(2, { streak: 10 });
assert.strictEqual(started.length, silent, 'nothing plays while the sound is off');

// 7) No recordings, and everything loads before the engine.
assert.ok(!fs.readdirSync(path.join(ROOT, 'assets/feed')).some(f => /\.(mp3|m4a|wav|ogg)$/.test(f)), 'assets/feed holds pictures only');
assert.ok(!/new Audio\(|\.mp3/.test(engine), 'the engine plays no audio files');
const order = ['booha-sfx', 'feed-sound', 'feed-songs', 'feed-music', 'feed-pop', 'feed_booha_1'].map(f => page.indexOf(`js/${f}.js"`));
assert.ok(order.every((at, i) => at > 0 && (!i || at > order[i - 1])), 'script order');
assert.ok(page.includes('id="soundBtn"') && /feedProgress\.soundOff/.test(engine), 'a sound button that remembers');

console.log('Feed Booha pass 2 test passed: effects, five songs, and a band that follows the streak');
