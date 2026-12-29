#!/usr/bin/env node
'use strict';

// On some Macs, live Web Audio in Safari runs but is not heard. There the profile
// shows, the tap sounds and Akiya must be played as audio files (js/booha-sfx.js).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const later = ms => new Promise(resolve => setTimeout(resolve, ms));

const SHOWS = [['home-shows', 'HomeShowsSFX', S => { S.log(5); }], ['home-shows', 'HomeShowsSFX', S => { S.moon(); }], ['muenba-fog', 'MuenbaFogSFX'], ['grimmerglen-garden', 'GlenGardenSFX'],
  ['utsuroba-lantern', 'UtsurobaLanternSFX'], ['arcade-counter', 'ArcadeCounterSFX'], ['millersburg-notebook', 'MillersburgNotebookSFX', S => { S.show(3); }]];

function page(files) {
  const w = { live: 0, notes: 0, tapes: [], playing: [], gone: 0, tapped: true, console, setTimeout, clearTimeout, Date };
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const context = () => {
    const c = { state: 'running', currentTime: 0, sampleRate: 100, createBuffer: (_, n) => ({ getChannelData: () => new Float32Array(n) }) };
    const node = () => ({ gain: param(), frequency: param(), detune: param(), Q: param(), pan: param(), delayTime: param(), connect() {}, disconnect() {}, start() { w.notes++; }, stop() {} });
    c.destination = node();
    ['Gain', 'DynamicsCompressor', 'Oscillator', 'BiquadFilter', 'BufferSource', 'StereoPanner', 'Delay'].forEach(k => { c[`create${k}`] = node; });
    return c;
  };
  const live = context();
  w.document = { hidden: false, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} };
  w.localStorage = { getItem: () => null, setItem() {} };
  w.URL = { revokeObjectURL() { w.gone++; } };
  w.BoohaSFX = {
    filesOnly: () => files, isRunning: () => w.tapped,
    context() { w.live++; return live; },
    recorder(seconds) { const tape = { seconds, context: context(), file: async () => `blob:${w.tapes.length}` }; w.tapes.push(tape); return tape; },
    playFile(url, o) { const el = { volume: o.volume === undefined ? 1 : o.volume, paused: false }; const h = { el, loop: !!o.loop, stop() { h.stopped = true; }, pause() { el.paused = true; }, resume: async () => { el.paused = false; } }; w.playing.push(h); return h; },
  };
  w.window = w; vm.createContext(w);
  w.load = file => vm.runInContext(read(file), w);
  return w;
}

(async () => {
  for (const [file, name, play] of SHOWS) {
    const w = page(true); w.load('js/ui/sound-day.js'); w.load(`js/ui/${file}-sfx.js`);
    const S = w[name];
    w.tapped = false; assert.strictEqual(S.awake(), false, `${file}: waits for a tap`);
    w.tapped = true; assert.strictEqual(S.awake(), true);
    assert.strictEqual(w.tapes.length, 0, 'asking makes no file');
    (play || (s => s.show()))(S);
    await later(20);
    assert.strictEqual(w.tapes.length, 1, `${file}: a whole show is one file`);
    assert.ok(w.notes > 20 && w.tapes[0].seconds > 11, file);
    assert.strictEqual(w.playing.length, 1); assert.strictEqual(w.live, 0, `${file}: nothing live`);
    if (S.showing) assert.strictEqual(S.showing(), true);
    S.duck(true); await later(220);
    assert.strictEqual(w.playing[0].stopped, true, `${file}: a medal speaks, the show stops`); assert.strictEqual(w.gone, 1);
    S.duck(false); S.set(false); assert.strictEqual(S.awake(), false);

    const other = page(false); other.load('js/ui/sound-day.js'); other.load(`js/ui/${file}-sfx.js`);
    (play || (s => s.show()))(other[name]); await later(5);
    assert.ok(other.live > 0 && other.notes > 20 && !other.tapes.length, `${file}: live everywhere else`);
  }

  const taps = page(true); taps.load('js/ui/tap-sfx.js');
  assert.strictEqual(taps.BoohaTapSfx.play('equip'), true); await later(5);
  assert.strictEqual(taps.playing.length, 1); assert.strictEqual(taps.live, 0);

  const a = page(true); a.load('js/akiya-sound.js'); const A = a.BoohaAkiyaSound;
  A.play('knock'); assert.strictEqual(a.tapes.length, 0, 'silent until the first tap');
  A.wake(); A.wake(); await later(5);
  assert.strictEqual(a.playing.length, 1); assert.strictEqual(a.playing[0].loop, true, 'one bed, for ever');
  A.play('knock'); A.play('tune'); await later(5); assert.strictEqual(a.playing.length, 3);
  A.hush(40); assert.ok(a.playing.every(h => h.el.volume === 0), 'the house holds its breath');
  await later(70); assert.strictEqual(a.playing[0].el.volume, 1);
  A.setMuted(true); assert.strictEqual(a.playing[0].el.volume, 0); A.play('knock'); await later(5); assert.strictEqual(a.playing.length, 3);
  A.setMuted(false); A.rest(); assert.strictEqual(a.playing[0].el.paused, true); A.wake(); assert.strictEqual(a.playing[0].el.paused, false);
  assert.strictEqual(a.live, 0);
  const akiya = read('akiya.html'); assert.ok(akiya.indexOf('js/booha-sfx.js') > 0 && akiya.indexOf('js/booha-sfx.js') < akiya.indexOf('js/akiya-sound.js'));
  console.log('PASS Mac Safari: profile shows, taps and Akiya play as files');
})().catch(error => { console.error(error); process.exitCode = 1; });

// The speaker button says what it does, and the teacher's DEV switch replays
// shows and intros on every page load without using anything up.
{
  const boot = dev => {
    const saved = [], store = {}, w = { console, Date, setTimeout, clearTimeout, sessionStorage: { getItem: k => (dev && k === 'booha_dev_worlds' ? '1' : null) } };
    w.localStorage = { getItem: k => store[k] ?? null, setItem(k, v) { store[k] = v; } };
    const element = () => ({ style: {}, attrs: {}, offsetWidth: 200, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, f) { this[t] = f; }, appendChild(c) { this.child = c; }, getBoundingClientRect: () => ({ left: 300, width: 44, bottom: 60 }) });
    w.bubbles = [];
    w.document = { hidden: false, documentElement: { clientWidth: 375 }, createElement: element, body: { appendChild: b => w.bubbles.push(b) }, addEventListener() {} };
    w.CALENDAR = { getTodayKey: () => 'd1', getCurrentCurriculumWeek: () => ({ occurrenceKey: 'w1' }) };
    w.BoohaAdventure = { save: { load: () => ({ weekly: { introsSeen: { utsuroba: 'w1' } } }), patchDeep: (...a) => { saved.push(a); return true; } } };
    w.window = w; w.saved = saved; w.store = store; w.element = element; vm.createContext(w);
    ['js/ui/sound-day.js', 'js/core/intro-videos.js'].forEach(f => vm.runInContext(read(f), w));
    return w;
  };
  const student = boot(false), teacher = boot(true);
  assert.strictEqual(student.BoohaIntroVideos.shouldPlay('utsuroba'), false);
  assert.strictEqual(teacher.BoohaIntroVideos.shouldPlay('utsuroba'), true, 'DEV: intros play again');
  teacher.BoohaIntroVideos.markSeen('muenba'); assert.strictEqual(teacher.saved.length, 0, 'DEV: nothing is marked as seen');
  student.BoohaIntroVideos.markSeen('muenba'); assert.strictEqual(student.saved.length, 1);
  teacher.BoohaSoundDay.mark('show:log'); assert.strictEqual(teacher.BoohaSoundDay.heard('show:log'), true); assert.deepStrictEqual(teacher.store, {}, 'DEV: the day is not used up');

  let on = true; const el = student.element(), SFX = { isOn: () => on, set(v) { on = v; } }, seen = [];
  student.BoohaSoundDay.button(el, 'log', SFX, v => seen.push(v));
  assert.strictEqual(el.attrs['aria-pressed'], 'true');
  el.click(); assert.strictEqual(on, false); assert.strictEqual(student.bubbles[0].textContent, 'Sound off');
  el.click(); assert.match(student.bubbles[0].textContent, /Here comes the show/);
  student.BoohaSoundDay.mark('show:log'); el.click(); el.click(); assert.match(student.bubbles[0].textContent, /tomorrow/);
  assert.match(student.bubbles[0].child.textContent, /あした/); assert.strictEqual(student.bubbles.length, 1); assert.deepStrictEqual(seen, [false, true, false, true]);
}
