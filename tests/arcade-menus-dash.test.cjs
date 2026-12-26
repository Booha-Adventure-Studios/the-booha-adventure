#!/usr/bin/env node
'use strict';
// Booha Dash's menus, played through the real page markup, menu and controller.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const page = read('booha-dash/play.html');
const markup = page.slice(page.indexOf('<body>'));

function element(hidden) {
  const classes = new Set(), handlers = {}, style = {};
  return {
    hidden, attributes: {}, children: [], text: '',
    style: Object.assign(style, { setProperty(k, v) { style[k] = v; } }),
    classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c), toggle: (c, on) => { if (on) classes.add(c); else classes.delete(c); } },
    setAttribute(k, v) { this.attributes[k] = v; },
    addEventListener(type, fn) { (handlers[type] ||= []).push(fn); },
    click() { (handlers.click || []).forEach(fn => fn({})); },
    append(...kids) { this.children.push(...kids); },
    replaceChildren(...kids) { this.text = ''; this.children = kids; },
    focus() {}, blur() {},
    set textContent(v) { this.text = v; this.children = []; },
    get textContent() { return this.text + this.children.map(k => k.textContent).join(''); }
  };
}

function open({ search = '', storage = {}, score = {}, date = Date.now() } = {}) {
  const ids = {}, listeners = {}, windowListeners = {};
  let dateMs = Number(date);
  class TestDate extends Date {
    constructor(...args) { super(...(args.length ? args : [dateMs])); }
    static now() { return dateMs; }
  }
  for (const [all, id] of markup.matchAll(/<\w+\b[^>]*?\sid="([\w-]+)"[^>]*>/g)) ids[id] = element(/\shidden(?=[\s>])/.test(all));
  let now = 0, frame, timers = [];
  const document = {
    hidden: false,
    documentElement: { classList: { contains: () => false } },
    getElementById: id => ids[id] || null,
    createElement: () => element(false),
    createTextNode: text => ({ textContent: text }),
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); }
  };
  const entry = Object.assign({ highScore: 0, attempts: 0 }, score);
  const music = { muted: false, context: null, start() {}, straighten() {}, hello() {}, pause() {}, tick() {}, event() {}, setMuted(v) { this.muted = v; } };
  const window = {
    BOOHA_READY: true, addEventListener(type, fn) { (windowListeners[type] ||= []).push(fn); },
    location: { search, href: 'here', reloads: 0, reload() { this.reloads++; } },
    BoohaAdventure: {
      unlocks: { isBonusGameUnlocked: () => true },
      scores: { getEntry: () => entry, submit(id, points) { entry.attempts++; entry.highScore = Math.max(entry.highScore, points); } }
    },
    localStorage: { getItem: k => k in storage ? storage[k] : null, setItem(k, v) { storage[k] = v; } },
    BoohaDashMusic: { createMusic: () => music },
    BoohaDashDraw: { createView: () => ({ reset() {}, draw() {}, event() {}, resize() {}, road: 0.86 }) }
  };
  const ctx = { window, document, URLSearchParams, Date: TestDate, console, performance: { now: () => now }, requestAnimationFrame(fn) { frame = fn; }, setTimeout(fn, ms) { timers.push([now + ms, fn]); return timers.length; }, clearTimeout() {} };
  vm.createContext(ctx);
  for (const file of ['booha-dash/dash-course.js', 'booha-dash/dash-engine.js', 'js/arcade-menu.js', 'booha-dash/dash-menu.js', 'booha-dash/dash-main.js']) vm.runInContext(read(file), ctx, { filename: file });
  return {
    ids, dash: window.BoohaDash, music, window, storage, entry,
    step(n) {
      for (let i = 0; i < n; i++) {
        now += 50;
        const due = timers.filter(t => t[0] <= now);
        timers = timers.filter(t => t[0] > now);
        due.forEach(t => t[1]());
        frame(now);
      }
    },
    tapScreen(options = {}) { listeners.pointerdown.forEach(fn => fn({ pointerId: 1, button: 0, isPrimary: true, cancelable: false, target: { closest: () => null }, ...options })); },
    pointerEnd(type, pointerId) { listeners[type].forEach(fn => fn({ pointerId })); },
    key(code, options = {}) {
      let prevented = false;
      listeners.keydown.forEach(fn => fn({ code, preventDefault() { prevented = true; }, target: { closest: () => null }, ...options }));
      return prevented;
    },
    keyUp(code) { listeners.keyup.forEach(fn => fn({ code })); },
    windowEvent(type) { windowListeners[type].forEach(fn => fn()); },
    setDate(date) { dateMs = Number(date); },
    hide() { document.hidden = true; listeners.visibilitychange.forEach(fn => fn()); document.hidden = false; },
    die(points) { this.dash.run.state.score = points; this.dash.run.state.status = 'dead'; this.step(12); },
    showing: () => ['start', 'pause', 'over', 'help', 'ask'].filter(id => !ids[id].hidden).join()
  };
}

// The start screen: only its buttons do something.
let g = open();
assert.equal(g.showing(), 'start');
assert.equal(g.ids.startTitle.attributes['aria-label'], 'BOOHA DASH');
assert.ok(g.ids.startStats.hidden, 'a new player sees no zeros');
assert.ok(g.ids.hud.hidden);
g.tapScreen();
assert.equal(g.dash.screen, 'start', 'a tap beside the buttons starts nothing');
g.ids.startHelpBtn.click();
assert.equal(g.showing(), 'help');
g.key('Space');
assert.equal(g.dash.screen, 'start', 'nothing starts behind How to Play');
g.ids.helpCloseBtn.click();
assert.equal(g.showing(), 'start');

// Pause holds everything, and closing How to Play comes back to it.
g.ids.startBtn.click();
assert.equal(g.dash.screen, 'play');
assert.equal(g.showing(), '');
assert.ok(!g.ids.hud.hidden);
g.dash.run.state.score = 500; g.dash.run.state.streak = 7;
g.ids.pauseBtn.click();
assert.equal(g.showing(), 'pause');
assert.match(g.ids.pauseStats.textContent, /500SCORE.*7STREAK/);
g.tapScreen();
assert.equal(g.dash.screen, 'pause', 'a tap beside the buttons does not resume');
g.ids.pauseHelpBtn.click(); g.ids.helpCloseBtn.click();
assert.equal(g.showing(), 'pause');

// A score is never thrown away without asking.
const run = g.dash.run;
g.ids.restartBtn.click();
assert.equal(g.showing(), 'ask');
g.ids.askNoBtn.click();
assert.equal(g.showing(), 'pause');
assert.equal(g.dash.run, run, 'still the same run');
g.ids.pauseExitBtn.click();
assert.equal(g.showing(), 'ask');
assert.equal(g.window.location.href, 'here');
g.key('Escape');
assert.equal(g.showing(), 'pause', 'Escape closes the question, not the pause');
g.ids.resumeBtn.click();
assert.equal(g.dash.screen, 'play');
g.hide();
assert.equal(g.dash.screen, 'pause', 'leaving the app pauses');
g.ids.restartBtn.click(); g.ids.askYesBtn.click();
assert.equal(g.dash.screen, 'play');
assert.notEqual(g.dash.run, run);
assert.equal(g.entry.attempts, 0, 'a run that was thrown away is not counted');

// Nothing to lose: no question.
g.ids.pauseBtn.click(); g.ids.restartBtn.click();
assert.equal(g.dash.screen, 'play');

// Game over sleeps for a moment, so a jumping finger can't skip the score.
g.die(900);
assert.equal(g.showing(), 'over');
assert.ok(g.ids.over.classList.contains('is-waking'));
g.ids.againBtn.click(); g.ids.overExitBtn.click();
assert.equal(g.dash.screen, 'over');
assert.equal(g.window.location.href, 'here');
g.step(20);
assert.ok(!g.ids.over.classList.contains('is-waking'));
g.ids.againBtn.click();
assert.equal(g.dash.screen, 'play');
g.die(4000);
assert.equal(g.ids.overTitle.attributes['aria-label'], 'NEW BEST!');
assert.ok(g.ids.over.classList.contains('is-best'));

// Exit goes back to where the player came from.
g.step(20); g.ids.overExitBtn.click();
assert.equal(g.window.location.href, '../adventure-profile.html#arcade');
g = open({ search: '?from=karasuki', score: { highScore: 1200, attempts: 3 } });
assert.match(g.ids.startStats.textContent, /1,200BEST.*3RUNS/);
g.ids.startExitBtn.click();
assert.equal(g.window.location.href, '../karasuki.html?room=room_11');

// Sound is remembered, and both sound buttons agree.
g.ids.startSoundBtn.click();
assert.ok(g.music.muted);
g = open({ storage: g.storage });
assert.ok(g.music.muted, 'still off on the next visit');
assert.ok(g.ids.startSoundBtn.classList.contains('is-off') && g.ids.pauseSoundBtn.classList.contains('is-off'));
assert.match(g.ids.pauseSoundBtn.textContent, /^SOUND OFF/);

// The physical death frame commits the score immediately, before Pause, the
// result animation, or page navigation can interrupt it.
g = open(); g.ids.startBtn.click();
{
  const r = g.dash.run, hazard = r.objects().find(o => o.type === 'low');
  r.state.beat = hazard.b - 0.05; r.state.energy = 1; r.state.score = 1234;
  g.step(2);
  assert.equal(r.state.status, 'dead');
  assert.equal(g.entry.attempts, 1);
  assert.equal(g.entry.highScore, 1234);
  assert.equal(g.dash.screen, 'play', 'still showing the death animation');
  g.ids.pauseBtn.click();
  assert.equal(g.dash.screen, 'over');
  assert.equal(g.entry.attempts, 1);
  g.step(30); g.windowEvent('pagehide');
  assert.equal(g.entry.attempts, 1, 'the animation and pagehide cannot submit again');
}
g = open(); g.ids.startBtn.click();
g.dash.run.state.status = 'dead'; g.dash.run.state.score = 567;
g.windowEvent('pagehide');
assert.equal(g.entry.attempts, 1, 'pagehide also records a finished run');
assert.equal(g.entry.highScore, 567);

// A primary touch owns its hold, and unrelated releases cannot cancel it.
g = open(); g.ids.startBtn.click(); g.dash.run.state.mode = 'float';
g.tapScreen(); assert.equal(g.dash.run.state.held, true);
g.tapScreen({ isPrimary: false, pointerId: 2 });
g.pointerEnd('pointerup', 2); g.pointerEnd('pointercancel', 2); g.keyUp('Space');
assert.equal(g.dash.run.state.held, true);
g.pointerEnd('pointerup', 1); assert.equal(g.dash.run.state.held, false);
g.tapScreen(); g.windowEvent('blur'); assert.equal(g.dash.run.state.held, false);
g.tapScreen(); g.pointerEnd('lostpointercapture', 1); assert.equal(g.dash.run.state.held, false);
g.key('Space'); g.pointerEnd('pointerup', 1); g.keyUp('ArrowUp');
assert.equal(g.dash.run.state.held, true, 'a keyboard hold has its own owner');
g.keyUp('Space'); assert.equal(g.dash.run.state.held, false);

// Secondary mouse buttons never jump; focused controls keep native Space.
g = open(); g.ids.startBtn.click();
g.tapScreen({ button: 2 }); assert.equal(g.dash.run.state.air, false);
assert.equal(g.key('Space', { target: { closest: () => ({}) } }), false);
assert.equal(g.dash.run.state.air, false);
g.ids.pauseBtn.click(); assert.equal(g.dash.screen, 'pause');
g.ids.resumeBtn.click(); assert.equal(g.key('Space'), true);
assert.equal(g.dash.run.state.air, true);

// An open page cannot use its old Sunday unlock during the next course.
g = open({ date: new Date('2026-12-26T14:59:59Z') });
g.setDate(new Date('2026-12-26T15:00:00Z'));
g.ids.startBtn.click();
assert.equal(g.dash.screen, 'start'); assert.equal(g.window.location.reloads, 1);
g.step(4); assert.equal(g.window.location.reloads, 1, 'reload requested only once');
g = open({ date: new Date('2026-12-26T14:59:59Z') }); g.ids.startBtn.click();
const beforeWeek = g.dash.run.state.beat;
g.setDate(new Date('2026-12-26T15:00:00Z')); g.step(2);
assert.equal(g.dash.run.state.beat, beforeWeek, 'the old run cannot advance');
assert.equal(g.window.location.reloads, 1);
assert.equal(g.entry.attempts, 0);
g = open(); g.window.BoohaAdventure.unlocks.isBonusGameUnlocked = () => false;
g.ids.startBtn.click(); assert.equal(g.dash.screen, 'start');
assert.equal(g.window.location.href, '../index.html');
g = open(); g.window.CALENDAR = { getCurrentCurriculumWeek: () => ({}), getCurriculumWeekOccurrenceKey: () => 'new-week' };
g.window.BoohaAdventure.save = { load: () => ({ meta: { lastWeeklyKey: 'old-week' } }) };
g.ids.startBtn.click(); assert.equal(g.dash.screen, 'start', 'a failed weekly save reset cannot unlock play');

// The shared Japanese font holds kana and only a few kanji.
const words = markup + read('booha-dash/dash-menu.js') + read('booha-dash/dash-main.js');
assert.doesNotMatch(words, /[\u4e00-\u9fff]/, 'kana only in the menus');
const css = read('theme/arcade-menu.css');
for (const [, file] of css.matchAll(/url\("([^"]+)"\)/g)) assert.ok(fs.existsSync(path.join(ROOT, 'theme', file)), file);
for (const [, file] of page.matchAll(/(?:src|href)="([^"?#]+\.(?:webp|css|js))"/g)) assert.ok(fs.existsSync(path.join(ROOT, 'booha-dash', file)), file);
assert.doesNotMatch(page + css, /fonts\.googleapis/);

console.log('Arcade menus, Booha Dash: start, Pause, game over, questions, How to Play, sound and exits passed.');
