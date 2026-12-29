#!/usr/bin/env node
'use strict';
// Grimmerglen played without a browser: the real js/grimmerglen.js, js/grimmerglen-data.js, js/grimmerglen-stories.js,
// js/grimmerglen-maker.js and js/core/save-file.js on a small stand-in for the page. The daydream itself is a stand-in, too: the
// test ends each one as a student would (finished, left in the middle, failed) and looks at what is saved and what comes next.
// Then the real js/grimmerglen-sound.js: music that fails is tried again.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

/* anything a canvas or an audio graph is asked for */
const anything = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'then' ? undefined : k in t ? t[k] : anything()), set: () => true, apply: () => anything() });
class El {
  constructor(tag = 'div') { this.tagName = tag; this.style = { setProperty() {} }; this.dataset = {}; this.on = {}; this.kids = {}; this.html = ''; const c = this.names = new Set(); this.classList = { add: n => c.add(n), remove: n => c.delete(n), contains: n => c.has(n), toggle: (n, v) => (v ? c.add(n) : c.delete(n)) }; this.complete = false; this.naturalWidth = 0; }
  set innerHTML(h) { this.html = h; this.kids = {}; } get innerHTML() { return this.html; }
  querySelector(s) { const id = /^#([\w-]+)$/.exec(s); if (!id) return s.startsWith('.') ? (this.kids[s] = this.kids[s] || new El()) : null; return this.html.includes(`id="${id[1]}"`) ? (this.kids[s] = this.kids[s] || new El()) : null; }
  querySelectorAll() { return []; } addEventListener(t, f) { (this.on[t] = this.on[t] || []).push(f); } removeEventListener() {}
  fire(type, more = {}) { (this.on[type] || []).forEach(f => f(Object.assign({ target: this, preventDefault() {}, stopPropagation() {}, closest: () => null }, more))); }
  appendChild(e) { return e; } append() {} prepend() {} replaceChildren() {} setAttribute() {} removeAttribute() {} getAttribute() { return null; } focus() {} remove() {} closest() { return null; } getContext() { return anything(); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 1536, height: 1024, right: 1536, bottom: 1024 }; } play() { return Promise.resolve(); } pause() {} load() {}
}

const USER = 'grimmerglen-world-student', disk = { booha_userid: USER };
function page({ query = '', voice = null } = {}) {
  let now = 5000; const made = [], plays = [], music = [], timers = [], doc = new El('document');
  Object.assign(doc, { body: new El('body'), head: new El('head'), documentElement: new El('html'), hidden: false, createElement: t => { const e = new El(t); made.push(e); return e; }, getElementById: id => made.map(e => e.querySelector('#' + id)).find(Boolean) || null, dispatchEvent() {} });
  const w = { document: doc, console: Object.assign({}, console, { warn() {}, log() {} }), innerWidth: 1180, innerHeight: 820, devicePixelRatio: 1, navigator: { maxTouchPoints: 0 }, location: { search: query, href: 'grimmerglen.html', pathname: '/grimmerglen.html', hostname: 'localhost' }, matchMedia: () => ({ matches: false, addEventListener() {} }),
    localStorage: { getItem: k => (k in disk ? disk[k] : null), setItem: (k, v) => { disk[k] = String(v); }, removeItem: k => { delete disk[k]; } }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, requestAnimationFrame: () => 1, cancelAnimationFrame() {}, setTimeout: (f, ms) => { timers.push([now + (ms || 0), f]); return timers.length; }, clearTimeout() {}, performance: { now: () => now }, URLSearchParams, Date, Math, Promise, Event: class {}, CustomEvent: class {}, Image: function () { return new El('img'); }, Audio: function () { return new El('audio'); },
    BoohaAdventure: { registerSystem(n, api) { if (n === 'saveFile') { this.save = api; w.BoohaSaveFile = w.BoohaSaveFile || api; } } }, BoohaPerformance: { create: () => ({ sample() {}, getTier: () => 'high', shouldRender: () => false, pause() {}, metrics: () => ({}), enableOverlay() {} }) }, BoohaUnlockSystem: { isGrimmerglenUnlocked: () => true },
    GrimmerglenSound: { music: k => { music.push(k); }, fetch: () => Promise.resolve(true), canSpeak: () => !!voice, say: () => ({ sec: 3.3, done: voice || Promise.resolve() }) }, BOOHA_READY: true };
  w.window = w; vm.createContext(w);
  ['js/core/save-file.js', 'js/grimmerglen-data.js', 'js/grimmerglen-stories.js', 'js/grimmerglen-maker.js'].forEach(f => vm.runInContext(read(f), w, { filename: f }));
  let bubble = null; w.GrimmerglenMaker = Object.assign({}, w.GrimmerglenMaker, { bubble: (stage, room, saved, tap) => { bubble = { room, saved, tap }; } });
  w.GrimmerglenDaydream = { has: t => !!w.GrimmerglenStories.MEMORIES[t], play: o => new Promise(end => plays.push({ o, end: async how => { end(how); await settle(); now += 2000; } })) };
  vm.runInContext(read('js/grimmerglen.js'), w, { filename: 'js/grimmerglen.js' });
  const stage = made.find(e => e.id === 'grimmerglen-stage'), panel = made.find(e => e.id === 'grimmerglen-marietta-panel');
  assert.ok(stage && panel, 'the world is built');
  return { w, plays, music, panel, stage, bubble: () => bubble, last: () => plays[plays.length - 1],
    wait: ms => { now += ms; timers.sort((a, b) => a[0] - b[0]); while (timers.length && timers[0][0] <= now) timers.shift()[1](); },
    tapMarietta: () => { now += 2000; stage.fire('click', { clientX: 434, clientY: 504 }); }, press: id => { const b = panel.querySelector('#' + id); assert.ok(b, `the button ${id} is there`); b.fire('click'); }, has: id => !!panel.querySelector('#' + id), open: () => panel.names.has('open'),
    save: () => w.BoohaAdventure.save.load(), week: () => w.BoohaAdventure.save.load().weekly.worlds.grimmerglen };
}
const found = (p, type, tier = 'start') => (p.week().tierProgress[tier].objects[type] || { found: 0 }).found;

(async () => {
  /* the first meeting: her welcome, whole, before anything else */
  let p = page(); p.tapMarietta(); assert.strictEqual(p.plays.length, 1); assert.strictEqual(p.last().o.welcome, true, 'the first tap plays her welcome'); assert.ok(!p.open());
  await p.last().end('left'); assert.ok(!p.week().mariettaIntroSeen, 'left in the middle: not counted'); p.tapMarietta(); assert.strictEqual(p.last().o.welcome, true, 'so it is offered again');
  await p.last().end('done'); assert.ok(p.week().mariettaIntroSeen && p.save().grimmerglen.mariettaIntroEverSeen); assert.ok(p.open() && p.has('mg-help-btn') && !p.has('mg-make-btn'), 'then her card, without the maker yet'); assert.ok(!p.week().memoryQuestAccepted);

  /* a daydream, interrupted: the steps stay */
  p.press('mg-help-btn'); assert.ok(p.week().memoryQuestAccepted && !p.open()); let d = p.last(), first = d.o.type; assert.ok(p.w.GrimmerglenStories.MEMORIES[first]); assert.deepStrictEqual([d.o.from, d.o.tier, d.o.finale, d.o.welcome], [0, 'start', false, false]);
  assert.strictEqual(d.o.count()[0], 0); assert.ok(d.o.onStep() && d.o.onStep()); assert.strictEqual(found(p, first), 2); await d.end('left'); assert.ok(p.music[p.music.length - 1].startsWith('tune'), 'the garden plays on');
  assert.strictEqual(p.save().grimmerglen.cluesReturnedTotal, 2); assert.strictEqual(p.save().grimmerglen.memoriesRestoredTotal, 0);
  p = page(); p.tapMarietta(); assert.ok(p.open() && p.plays.length === 0, 'the page is loaded again: no second welcome'); p.press('mg-help-btn'); d = p.last(); assert.deepStrictEqual([d.o.type, d.o.from], [first, 2], 'the same daydream goes on where it stopped');
  d.o.onStep(); assert.ok(d.o.onStep(), 'a step too many changes nothing'); assert.ok(d.o.kept()); assert.strictEqual(found(p, first), 3); assert.deepStrictEqual([...d.o.count()], [1, 8]); assert.ok(!d.o.canMake());
  assert.strictEqual(p.save().grimmerglen.cluesReturnedTotal, 3); assert.strictEqual(p.save().grimmerglen.memoriesRestoredTotal, 1); assert.strictEqual(p.save().grimmerglen.reviewTiers[first], 'start'); const phrase = String(p.w.GrimmerglenStories.MEMORIES[first].phrase); await d.end('done'); assert.ok(!p.music[p.music.length - 1].split(' ').includes(phrase), 'its phrase is back in the tune');

  /* it could not load: the world goes on, and she can be asked again */
  p.tapMarietta();
  const play = p.w.GrimmerglenDaydream.play, report = p.w.console.error;
  p.w.console.error = () => {};
  p.w.GrimmerglenDaydream.play = () => Promise.reject(new Error('load failed'));
  p.press('mg-help-btn'); await settle();
  p.w.GrimmerglenDaydream.play = play; p.w.console.error = report;
  p.tapMarietta(); assert.ok(p.open(), 'a rejected initialization releases the world');
  p.press('mg-help-btn'); d = p.last(); const second = d.o.type; assert.notStrictEqual(second, first); await d.end('failed'); assert.ok(!p.open()); p.tapMarietta(); p.press('mg-help-btn'); assert.strictEqual(p.last().o.type, second, 'still the same memory'); assert.strictEqual(found(p, second), 0);

  /* two are back: the maker opens; a step that was not saved is tried again at the end */
  d = p.last(); d.o.onStep(); const keep = p.w.BoohaSaveFile.save; p.w.BoohaSaveFile = Object.assign({}, p.w.BoohaSaveFile, { save: () => false }); assert.ok(!d.o.onStep()); p.w.BoohaSaveFile = Object.assign({}, p.w.BoohaSaveFile, { save: keep }); d.o.onStep(); assert.strictEqual(found(p, second), 2); assert.ok(d.o.kept()); assert.strictEqual(found(p, second), 3); assert.ok(d.o.canMake());
  await d.end('make'); d = p.last(); assert.ok(d.o.maker && !d.o.maker.saved, 'from the end card into the maker'); assert.strictEqual(d.o.maker.keep({ w: 'booha', d: 'sang', p: '08' }, d.o.maker.destination()), 'room_10'); assert.strictEqual(d.o.maker.keep({ w: 'october', d: 'hid', p: '06' }, d.o.maker.destination()), 'room_11'); await d.end('done');
  assert.strictEqual(JSON.stringify(p.week().daydreams.room_10), JSON.stringify({ n: 1, w: 'booha', d: 'sang', p: '08' })); assert.strictEqual(found(p, second), 3, 'making one changes no memory'); p.tapMarietta(); assert.ok(p.has('mg-make-btn'));
  p = page({ query: '?room=room_10' }); assert.strictEqual(p.bubble().room, 'room_10'); assert.strictEqual(p.bubble().saved.d, 'sang'); p.bubble().tap(); assert.strictEqual(p.last().o.maker.saved.w, 'booha', 'the bubble shows it again'); const maker = p.last().o.maker, destination = maker.destination(); assert.strictEqual(destination.saved.w, 'booha'); assert.strictEqual(maker.keep({ w: 'marietta', d: 'flew', p: '07' }, destination), 'room_10', 'a confirmed new one stays in this bubble'); assert.strictEqual(maker.keep({ w: 'booha', d: 'sang', p: '08' }, destination), null, 'a stale confirmation cannot overwrite a newer dream'); await p.last().end('done');

  /* practice saves nothing; another level has its own week */
  { const before = JSON.stringify(p.week()), q = page({ query: '?dev=1&daydream=ball&level=deep' }); if (q.plays.length) { d = q.last(); assert.strictEqual(d.o.tier, 'deep'); d.o.onStep(); d.o.kept(); assert.ok(!d.o.canMake()); await d.end('done'); } assert.strictEqual(JSON.stringify(q.week()), before, 'a practice changes nothing'); }
  { const data = p.save(); data.grimmerglen.memoryTier = 'case'; p.w.BoohaAdventure.save.save(data); p = page(); p.tapMarietta(); p.press('mg-help-btn'); d = p.last(); assert.strictEqual(d.o.tier, 'case'); assert.strictEqual(d.o.count()[0], 0, 'the tune of this level is empty still'); assert.ok(d.o.canMake(), 'but the maker stays open'); d.o.onStep(); assert.strictEqual(found(p, d.o.type, 'case'), 1); await d.end('left'); }

  /* all eight: the last dance, again and again */
  { const data = p.save(), g = data.weekly.worlds.grimmerglen.tierProgress.case; Object.keys(p.w.GrimmerglenStories.MEMORIES).forEach(t => { g.objects[t] = { found: 3 }; }); p.w.BoohaAdventure.save.save(data); p = page(); p.tapMarietta(); assert.match(p.panel.html, /Let's dance!/); p.press('mg-help-btn'); assert.strictEqual(p.last().o.finale, true); assert.strictEqual(p.last().o.tune(), 'tune', 'nothing is missing from the tune'); await p.last().end('done'); }

  /* a new week: empty bubbles, the totals stay, and she only asks if you want her story again */
  p.w.BoohaAdventure.save.resetWeekly('2027-01-03|january-w1'); p = page(); assert.ok(!p.week().daydreams && found(p, first) === 0); assert.ok(p.save().grimmerglen.memoriesRestoredTotal >= 2); p.tapMarietta(); assert.ok(p.open() && p.has('mg-replay-yes-btn') && !p.has('mg-help-btn')); p.press('mg-replay-yes-btn'); assert.strictEqual(p.last().o.welcome, true); await p.last().end('done'); assert.ok(p.has('mg-help-btn'));

  /* leaving: her goodbye is heard to its end */
  { let said; p = page({ voice: new Promise(r => { said = r; }) }); p.tapMarietta(); p.press('mg-leave-btn'); p.wait(9000); await settle(); assert.strictEqual(p.w.location.href, 'grimmerglen.html', 'not before she has finished'); said(); await settle(); assert.strictEqual(p.w.location.href, 'karasuki.html'); }

  /* what she says after a daydream, once */
  { const w = { console }; w.window = w; vm.createContext(w); vm.runInContext(read('js/grimmerglen-stories.js') + read('js/grimmerglen-daydream.js'), w); const { news } = w.GrimmerglenDaydream;
    assert.deepStrictEqual([news(3, 4, 8, true), news(4, 4, 8, true), news(4, 5, 8, true), news(1, 2, 8, true), news(1, 2, 8, false), news(2, 2, 8, true), news(7, 8, 8, true), news(8, 8, 8, false)], ['half', '', '', 'make-open', '', '', 'finale', ''], 'four is told when it becomes four; a practice changes nothing and tells nothing');
    const { MEMORIES, textOf, clips } = w.GrimmerglenStories; Object.keys(MEMORIES).forEach(m => ['starter', 'case', 'deep'].forEach(l => clips(m, l).forEach(c => { const name = /^(guide|react)\//.test(c) ? c.split('/')[1] : c; assert.ok(textOf(name).length > 2 && !/[[\]]/.test(textOf(name)), `without her voice, ${c} can be read`); }))); }

  /* the music: a failure is not the end of it */
  { let fail = 1, running = 0; const taps = [], warned = [];
    class Param { setValueAtTime() {} linearRampToValueAtTime() {} exponentialRampToValueAtTime() {} setTargetAtTime() {} } const node = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'connect' || k === 'start' || k === 'stop' ? () => { if (k === 'start') running++; } : (t[k] = new Param())), set: (t, k, v) => { t[k] = v; return true; } });
    const buffer = (c, n, r) => ({ duration: n / r, sampleRate: r, length: n, getChannelData: () => new Float32Array(Math.min(n, 64)) }), ctx = () => ({ currentTime: 0, sampleRate: 32000, destination: {}, createGain: node, createDynamicsCompressor: node, createConvolver: node, createDelay: node, createOscillator: node, createBufferSource: node, createBiquadFilter: node, createStereoPanner: node, createBuffer: buffer });
    let live = ctx(); class Offline { constructor(c, n, r) { Object.assign(this, ctx()); this.n = n; } startRendering() { if (fail > 0) { fail--; return Promise.reject(new Error('no memory')); } return Promise.resolve(buffer(2, this.n, 32000)); } }
    const w = { console: Object.assign({}, console, { warn: (...a) => warned.push(a.join(' ')) }), document: { hidden: false, addEventListener() {} }, performance, setInterval() {}, setTimeout, setImmediate, Promise, OfflineAudioContext: Offline, URL, addEventListener: (t, f) => taps.push([t, f]), BoohaSFX: { filesOnly: () => false, context: () => live, buffer: () => null, isRunning: () => true, unlock() {}, load: () => Promise.resolve(false) } };
    w.window = w; vm.createContext(w); vm.runInContext(read('js/grimmerglen-stories.js') + read('js/grimmerglen-sound.js'), w); const S = w.GrimmerglenSound, tap = () => taps.filter(([t]) => t === 'pointerdown').forEach(([, f]) => f()), rest = () => new Promise(r => setTimeout(r, 60));
    assert.strictEqual(await S.music('tune 1', .7), false, 'it says that it did not start'); assert.ok(!S.sounding() && warned.length === 1); tap(); await rest(); assert.ok(S.sounding(), 'the next tap brings it back'); const starts = running; tap(); await rest(); assert.strictEqual(running, starts, 'a tap does nothing while it plays');
    live = ctx(); assert.ok(!S.sounding(), 'the audio context was lost'); tap(); await rest(); assert.ok(S.sounding() && running > starts, 'and it starts in the new one'); await S.music(null); tap(); await rest(); assert.ok(!S.sounding(), 'stopped on purpose stays stopped');
    const again = Promise.all([S.music('bed'), S.music('bed')]); const before = running; await again; assert.ok(S.sounding()); assert.ok(S.say('hello').sec > 2.5, 'without her voice there is time to read'); }
  console.log('grimmerglen-world: ok');
})().catch(error => { console.error(error); process.exitCode = 1; });
