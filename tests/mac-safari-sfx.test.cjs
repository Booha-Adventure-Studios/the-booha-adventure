#!/usr/bin/env node
'use strict';

// Safari on a Mac may run Web Audio silently. There the ding, the voice clips
// (js/booha-sfx.js play) and the popup sounds (js/utsu-sfx.js) are played as
// files. Everywhere else nothing changes.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(resolve => setImmediate(resolve)); };

function page(files) {
  const live = [], played = [], revoked = [], timers = [], offline = [];
  let blobs = 0;
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} });
  const context = started => {
    const node = () => ({ gain: param(), frequency: param(), Q: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), playbackRate: param(),
      connect() {}, disconnect() {}, start() { started.push(1); }, stop() {} });
    const c = { state: 'running', currentTime: 0, sampleRate: 100, destination: {}, resume: () => Promise.resolve(), addEventListener() {},
      createBuffer: (ch, n, rate) => ({ length: n, sampleRate: rate, getChannelData: () => new Float32Array(n) }),
      decodeAudioData: (_, ok) => ok({ duration: 2, length: 200, sampleRate: 100, numberOfChannels: 1, getChannelData: () => new Float32Array(200) }) };
    ['Gain', 'Oscillator', 'BiquadFilter', 'BufferSource', 'DynamicsCompressor'].forEach(k => { c[`create${k}`] = node; });
    return c;
  };
  class Audio {
    constructor() { this.volume = 1; }
    set src(v) { this._src = v; } get src() { return this._src; }
    play() { played.push(this); this.at = this._src; return Promise.resolve(); }
    pause() {} load() {} removeAttribute() { this._src = ''; } addEventListener() {} removeEventListener() {}
  }
  const w = {
    Audio, Blob, Date, console: { warn() {}, error() {} }, performance: { now: () => 0 },
    URL: { createObjectURL: () => `blob:${++blobs}`, revokeObjectURL: url => revoked.push(url) },
    navigator: { userAgent: '', maxTouchPoints: 0 }, location: { search: files ? '?sound=files' : '?sound=live' },
    document: { addEventListener() {}, removeEventListener() {}, createElement: () => ({}) }, addEventListener() {},
    fetch: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }),
    AudioContext: function () { return context(live); },
    OfflineAudioContext: function (ch, n, rate) { const c = context(offline); c.sampleRate = rate; c.startRendering = async () => ({ numberOfChannels: ch, length: n, sampleRate: rate, getChannelData: () => new Float32Array(n) }); return c; },
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimeout: id => { if (id) timers[id - 1].f = null; },
  };
  w.window = w; vm.createContext(w);
  vm.runInContext(read('js/booha-sfx.js'), w); vm.runInContext(read('js/utsu-sfx.js'), w);
  const heard = () => played.filter(el => /^blob:/.test(el.at || ''));
  return { w, S: w.BoohaSFX, U: w.UtsuSfx, live, offline, played, heard, revoked, timers };
}

(async () => {
  // ── Everywhere else: live, as before ───────────────────────────────────
  {
    const p = page(false);
    await p.S.load('ding', 'ding.mp3');
    const before = p.live.length;
    assert.strictEqual(p.S.play('ding', { volume: 0.5 }), 2);
    p.U.popupOpen(); await flush();
    assert.ok(p.live.length >= before + 3, 'the ding and both notes of the popup');
    assert.strictEqual(p.played.length, 0, 'no files');
  }
  // ── Safari on a Mac: the ding and the voices ───────────────────────────
  {
    const p = page(true);
    assert.strictEqual(p.S.filesOnly(), true);
    await p.S.load('ding', 'ding.mp3');
    let ended = 0;
    assert.strictEqual(p.S.play('ding', { volume: 0.5, rate: 2, onEnd: () => { ended += 1; } }), 1, 'its length, as before');
    assert.strictEqual(p.heard().length, 1, 'started inside the tap, not later');
    const el = p.heard()[0];
    await flush();
    assert.strictEqual(el.volume, 0.5); assert.strictEqual(el.playbackRate, 2); assert.strictEqual(el.preservesPitch, false, 'faster is higher');
    assert.strictEqual(ended, 0); el.onended(); assert.strictEqual(ended, 1, 'the answer chain goes on');
    // The same player is used again: the speed must not stick.
    p.S.play('ding'); await flush();
    assert.strictEqual(p.heard().at(-1).playbackRate, 1);
    p.S.stop('ding');
    // A file that never ends cannot hold a game.
    let late = 0; p.S.play('ding', { onEnd: () => { late += 1; } }); await flush();
    p.timers.filter(t => t.f && t.ms === 4500).forEach(t => t.f()); assert.strictEqual(late, 1);
    // A false memory's voice goes through its effect first.
    let made = 0; const n = p.heard().length;
    p.S.play('ding', { fx: c => { made += 1; return { input: c.createGain(), output: c.createGain(), stop() {} }; } });
    await flush();
    assert.strictEqual(made, 1); assert.strictEqual(p.heard().length, n + 1);
    // An effect that fails still lets the voice speak.
    p.S.play('ding', { fx: () => { throw new Error('no'); } }); await flush();
    assert.strictEqual(p.heard().length, n + 2);
    p.S.unload('ding'); assert.ok(p.revoked.length > 0, 'the file is let go');
    // A voice waits for this before it speaks.
    p.S.prime(); await flush(); assert.strictEqual(p.S.isRunning(), true);
  }
  // ── Safari on a Mac: the popup sounds ──────────────────────────────────
  {
    const p = page(true), names = Object.keys(p.U);
    for (const name of names.filter(n => !/Scream/.test(n))) {
      const before = p.heard().length;
      p.U[name](); await flush();
      assert.strictEqual(p.heard().length, before + 1, name);
    }
    assert.ok(names.length > 30);
    assert.strictEqual(p.live.length, 0, 'nothing is played live');
    const notes = p.offline.length;
    p.U.popupOpen(); await flush();
    assert.strictEqual(p.offline.length, notes, 'made once, played again');
  }
  console.log('mac-safari-sfx: ok');
})().catch(error => { console.error(error); process.exitCode = 1; });
