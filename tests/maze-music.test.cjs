#!/usr/bin/env node
'use strict';
/* The Maze's music and sounds: cooldowns only, never a punishment. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');

function page() {
  const booked = [], heard = {}, timers = [];
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
  const node = () => ({ gain: param(), frequency: param(), Q: param(), pan: param(), threshold: param(), ratio: param(), knee: param(), attack: param(), release: param(),
    connect() {}, start(t) { booked.push(t); }, stop() {} });
  const ac = { state: 'running', currentTime: 0, sampleRate: 100, destination: node(), resume: () => Promise.resolve(),
    createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }) };
  ['Gain', 'DynamicsCompressor', 'Convolver', 'Oscillator', 'BiquadFilter', 'BufferSource', 'StereoPanner'].forEach(k => { ac[`create${k}`] = node; });
  const clock = { now: 1e6 }, on = { show: false, letter: false };
  const w = { BoohaSFX: { context: () => ac }, setInterval: f => timers.push(f), addEventListener() {}, Date: { now: () => clock.now },
    document: { hidden: false, addEventListener: (t, f) => { heard[t] = f; }, querySelector: q => (q === '.th-show' ? on.show : on.letter) || null } };
  w.window = w; vm.createContext(w); vm.runInContext(read('js/maze-music.js'), w);
  const wait = ms => { for (let i = 0; i < ms; i += 60) { clock.now += 60; ac.currentTime += 0.06; timers.forEach(f => f()); } };
  return { M: w.BoohaMazeMusic, w, ac, booked, heard, on, clock, wait };
}

// Every sound plays to its end and rests; tapping on and on never locks it.
{
  const p = page();
  for (const name of p.M.names) {
    const s = p.M.SOUNDS[name];
    assert.ok(p.M.sound(name, 3), name);
    if (s.always) continue;
    p.clock.now += s.ms - 1;
    assert.strictEqual(p.M.sound(name, 3), false, `${name}: heard to its end first`);
  }
  p.clock.now += 1e5;
  const at = [];
  for (let i = 0; i < 400; i++) { if (p.M.sound('choose')) at.push(p.clock.now); p.clock.now += 50; }
  const gap = p.M.SOUNDS.choose.ms + 400;
  at.slice(1).forEach((t, i) => assert.ok(t - at[i] >= gap && t - at[i] <= gap + 50, 'a steady cooldown, however long they tap'));
  assert.doesNotMatch(read('js/maze-music.js'), /angry|maxTaps/i);
}
// The band: 32 bars, and each cleared game adds something.
{
  const p = page();
  assert.strictEqual(p.M.TUNE.length, p.M.BARS.length);
  p.M.TUNE.forEach((bar, i) => assert.strictEqual(bar.length, 8, `bar ${i + 1}`));
  const kit = p.M.build(p.ac, p.ac.destination);
  let last = 0;
  for (let games = 0; games <= 9; games++) {
    p.booked.length = 0;
    for (let n = 0; n < p.M.STEPS; n++) p.M.step(kit, n, n, games);
    assert.ok(p.booked.length > last, `${games} games: a bigger band`);
    last = p.booked.length;
  }
}
// It waits for the Daily Check and the house's show, and goes quiet under a letter.
{
  const p = page();
  p.wait(300); assert.strictEqual(p.M.state().playing, false, 'nothing before the Maze opens');
  p.M.play(() => 4); p.wait(600);
  assert.strictEqual(p.M.state().loud, 1); assert.ok(p.booked.length > 0);
  p.heard['booha:dailyCheckVisibility']({ detail: { open: true } }); p.wait(120);
  assert.strictEqual(p.M.state().playing, false, 'silent during the Daily Check');
  p.booked.length = 0; p.wait(600); assert.strictEqual(p.booked.length, 0);
  p.heard['booha:dailyCheckVisibility']({ detail: { open: false } }); p.wait(120);
  assert.strictEqual(p.M.state().loud, 1);
  p.on.letter = true; p.wait(120); assert.ok(p.M.state().loud > 0 && p.M.state().loud < 0.3, 'quiet under the voice');
  p.on.letter = false; p.on.show = true; p.wait(120); assert.strictEqual(p.M.state().loud, 0);
  p.on.show = false; p.wait(120);
  p.w.document.hidden = true; p.wait(120); assert.strictEqual(p.M.state().playing, false, 'silent in the background');
  assert.strictEqual(p.M.sound('close'), false);
  p.w.document.hidden = false;
  // An interrupted iPad books nothing, so nothing bursts out later.
  p.ac.state = 'interrupted'; p.booked.length = 0; p.wait(600); assert.strictEqual(p.booked.length, 0);
  p.ac.state = 'running'; p.wait(120); assert.strictEqual(p.M.state().playing, true);
  p.M.stop(); assert.strictEqual(p.M.state().loud, 0);
}
// Every sound the pages ask for exists.
{
  const names = page().M.names;
  const asked = ['maze.html', 'js/maze-week-card.js', 'js/core/maze-world-entrances.js'].flatMap(f =>
    [...read(f).matchAll(/(?:MUSIC|BoohaMazeMusic)\.sound\(([^;]*)\)|say\('(\w+)'\)/g)].flatMap(m => m[2] ? [m[2]] : [...m[1].matchAll(/'(\w+)'/g)].map(x => x[1])));
  assert.ok(asked.length > 12);
  asked.forEach(n => assert.ok(names.includes(n), n));
}
console.log('maze-music: ok');
