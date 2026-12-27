#!/usr/bin/env node
'use strict';

// Hub sounds (js/hub-sound.js): mashing makes no barrage, buttons are never
// blocked, earned sounds always ring, and homework clips play one at a time.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const src = read('js/hub-sound.js');
const index = read('index.html');

let now = 1000, timers = [], rung = 0, starts = 0, el = null, refuse = false;
function advance(ms) {
  const end = now + ms;
  for (;;) {
    const next = timers.filter(t => t.at <= end).sort((a, b) => a.at - b.at)[0];
    if (!next) break;
    timers.splice(timers.indexOf(next), 1); now = next.at; next.fn();
  }
  now = end;
}
const sb = {
  window: { DailyCheckSound: { voices(make) { rung += 1; let notes = 0; const v = () => { notes += 1; }; make({ bell: v, note: v, gust: v }); assert.ok(notes, 'a sound has notes'); return true; } } },
  document: { createElement() { el = { on: {}, addEventListener(t, f) { this.on[t] = f; }, emit(t) { this.on[t] && this.on[t](); }, pause() { this.emit('pause'); }, play() { starts += 1; return refuse ? Promise.reject(new Error('no')) : Promise.resolve(); } }; return el; } },
  Date: { now: () => now }, setTimeout: (fn, ms) => { timers.push({ fn, at: now + ms }); return timers.length; }
};
vm.runInNewContext(src, sb);
const S = sb.window.BoohaHubSound;
const count = fn => { const before = rung; fn(); return rung - before; };

// Every name index.html uses exists here.
const used = new Set([...index.matchAll(/playIndexSfx\('(\w+)'\)/g)].map(m => m[1]));
assert.ok(used.size >= 8);
used.forEach(name => assert.ok(S.names.includes(name), `hub sound "${name}" exists`));

// No silent button: one that asks for no sound gets one, one that asked gets no second.
{
  const list = [];
  const d = { on: null, addEventListener(t, f) { if (t === 'click') this.on = f; }, createElement: sb.document.createElement };
  let clock = 1e6; const later = [];
  const w = { window: { DailyCheckSound: { voices(_, key) { list.push(key); return true; } } }, document: d, Date: { now: () => clock }, setTimeout: f => later.push(f) };
  vm.runInNewContext(src, w);
  const button = (id, o = {}) => ({ id, disabled: !!o.disabled, matches: q => q.split(', ').includes('#' + id), closest(q) { return q.startsWith('button') ? this : o.away ? null : {}; } });
  const tap = (b, own) => { clock += 5000; list.length = 0; d.on({ target: b }); if (own) w.window.BoohaHubSound.play(own); later.splice(0).forEach(f => f()); return list.join(); };
  assert.strictEqual(tap(button('homeworkProjectorNext')), 'hub:buttonPress');
  assert.strictEqual(tap(button('homeworkProjectorClose')), 'hub:panelClose');
  assert.strictEqual(tap(button('mazeBtn'), 'hubPrimary'), 'hub:hubPrimary');
  assert.strictEqual(tap(button('blitz-pause', { away: true })), '', 'games and the Daily Check keep their own sounds');
  assert.strictEqual(tap(button('hubRecordsBtn', { disabled: true })), '');
}
for (const [what, from] of [['the week buttons', 'function navigateToCurriculum('], ['the links', 'function leaveHubByLink(']]) {
  const at = index.indexOf(from);
  assert.ok(at > 0 && index.slice(at, at + 1400).includes("playIndexSfx('hubPrimary')"), `${what} sound before leaving`);
}
{
  const wait = Number(/const LEAVE_MS = (\d+);/.exec(index)[1]), ends = Number(/const ENTER  = \{ ms: (\d+)/.exec(src)[1]);
  assert.ok(wait >= ends + 150, 'the next page waits for the whole sound');
  assert.strictEqual((index.match(/\}, LEAVE_MS\);/g) || []).length, 3, 'the Maze, the weeks and the links');
  assert.ok(!/const (?:TAP|OPEN|CLOSE|CHOOSE|ENTER|START) .*gust/.test(src), 'buttons are bells only');
}
assert.match(index, /hubMazeNavigationStarted = hubCurriculumNavigationStarted = false;/, 'a kept page works again after Back');

// One at a time, across different buttons.
assert.strictEqual(count(() => { S.play('panelOpen'); S.play('panelClose'); S.play('buttonPress'); }), 1, 'switching buttons does not get around the limit');
advance(1000);
assert.strictEqual(count(() => S.play('panelClose')), 1, 'a normal tap a second later is heard');
advance(5000);

// A masher: eight taps a second for five seconds.
let heard = count(() => { for (let i = 0; i < 40; i += 1) { S.play(i % 2 ? 'panelOpen' : 'panelClose'); advance(125); } });
assert.ok(heard <= 2, `five seconds of mashing makes one or two sounds, not ${heard}`);
assert.ok(S.isSilent());
assert.strictEqual(count(() => S.earned('charm')), 1, 'an earned charm rings even then');
advance(2000);
assert.strictEqual(count(() => S.play('hubPrimary')), 0, 'not calm yet');
advance(3100);
assert.strictEqual(count(() => S.play('buttonPress')), 1, 'three calm seconds bring the sounds back');
assert.strictEqual(count(() => S.play('hubPrimary')), 1, 'leaving the Hub is heard right after another tap');
advance(9000);

// Homework voice.
(async () => {
  const states = [];
  const say = () => S.say('a.mp3', s => states.push(s));
  assert.ok(say());
  el.emit('playing');
  for (let i = 0; i < 30; i += 1) { say(); advance(50); }
  assert.strictEqual(starts, 1, 'mashing never restarts or swaps a clip');
  assert.strictEqual(count(() => S.play('buttonPress')), 0, 'the Hub is quiet while the voice speaks');
  el.emit('pause'); el.emit('ended');
  assert.strictEqual(S.clipState(), 'rest');
  advance(1400); assert.ok(!say(), 'it rests');
  advance(200); assert.ok(say(), 'then it can play again');
  assert.deepStrictEqual(states.slice(0, 4), ['starting', 'playing', 'rest', 'idle']);
  el.emit('error');
  assert.ok(say(), 'a broken clip can be tried again at once');
  advance(2600); assert.ok(say(), 'so can one that never starts');
  el.emit('playing'); S.hush();
  assert.strictEqual(S.clipState(), 'rest', 'closing the list stops the voice');
  advance(1600);
  refuse = true; assert.ok(say()); await new Promise(r => setImmediate(r));
  assert.strictEqual(S.clipState(), 'idle', 'a refused clip lets go');

  assert.ok(index.indexOf('src="js/daily-check-sound.js"') > 0 && index.indexOf('src="js/daily-check-sound.js"') < index.indexOf('src="js/hub-sound.js"') && index.includes('window.BoohaHubSound.play(name)'));
  assert.ok(!/new Audio\(|\.mp3/.test(src), 'no sound files');
  console.log('Hub sound passed: one sound at a time, mashing goes silent, buttons and earned sounds stay, homework clips play to the end.');
})().catch(e => { console.error(e); process.exit(1); });

// Production file mode: play the same Hub and Daily Check recipes without a live context.
(async () => {
  let rendered = 0, played = [], notes = 0;
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = () => ({
    gain: param(), frequency: param(), Q: param(), threshold: param(), ratio: param(), knee: param(), attack: param(), release: param(),
    connect() {}, start() { notes++; }, stop() {},
  });
  function Offline(channels, length, rate) {
    this.currentTime = 0; this.sampleRate = rate; this.destination = node();
    this.createBuffer = (_, n) => ({ getChannelData: () => new Float32Array(n) });
    for (const kind of ['DynamicsCompressor', 'Gain', 'Oscillator', 'BufferSource', 'BiquadFilter']) this[`create${kind}`] = node;
    this.startRendering = async () => ({ numberOfChannels: channels, length, sampleRate: rate, getChannelData: () => new Float32Array(length) });
  }
  const w = {
    document: { readyState: 'complete', addEventListener() {} },
    OfflineAudioContext: Offline,
    BoohaSFX: {
      filesOnly: () => true, context: () => { throw new Error('unexpected live audio'); },
      toFile(buffer) { assert.ok(buffer.length > 0); assert.ok(buffer.length < 96000); return `blob:${++rendered}`; },
      playFile(url) { played.push(url); },
    },
    console, Date,
  };
  w.window = w; vm.createContext(w);
  vm.runInContext(read('js/daily-check-sound.js'), w);
  vm.runInContext(src, w);
  const flush = () => new Promise(resolve => setImmediate(resolve));
  await flush(); // all finite recipes have been prepared
  const before = rendered;
  assert.ok(notes > 0);
  assert.ok(w.BoohaHubSound.play('buttonPress'));
  assert.ok(w.DailyCheckSound.play('right', 3));
  assert.strictEqual(played.length, 2, 'prepared files play inside the click');
  await flush();
  assert.strictEqual(played.length, 2);
  assert.strictEqual(rendered, before, 'cached sound files are reused');
  w.DailyCheckSound.quiet(true);
  assert.strictEqual(w.DailyCheckSound.play('right', 3), false);
  assert.ok(w.BoohaHubSound.earned('charm'));
  await flush();
  assert.strictEqual(played.length, 3, 'earned Hub sounds bypass the check hush');
  console.log('Hub and Daily Check file playback passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
