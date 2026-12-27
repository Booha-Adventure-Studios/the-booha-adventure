#!/usr/bin/env node
'use strict';
/* What opens this week (js/core/week-rules.js), with the real save, score and
   unlock code.
   Worlds: at least 1 star in each of the nine games of one class.
   Arcade: at least 2 stars in each, all three Blitz, and that day's Daily
   Check, in any order and on any page; then open until Sunday. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');

class CustomEvt extends Event { constructor(type, init = {}) { super(type, init); this.detail = init.detail; } }
const HUB = ['js/core/adventure-core.js', 'js/core/save-file.js', 'js/core/week-rules.js'];
const WORLD = HUB.concat('js/core/game-registry.js', 'js/core/score-system.js', 'js/core/unlock-system.js');

// One page on one day. `kept` is the device's storage, carried between pages.
function page(day, kept, files = WORLD) {
  const storage = {
    getItem: k => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = String(v); }, removeItem: k => { delete kept[k]; },
    key: i => Object.keys(kept)[i], get length() { return Object.keys(kept).length; },
  };
  const now = new Date(`${day}T12:00:00+09:00`).getTime(), later = [];
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const document = new EventTarget();
  Object.assign(document, { readyState: 'complete', getElementById: () => null, querySelector: () => null, documentElement: { dataset: {} } });
  const w = new EventTarget();
  Object.assign(w, {
    localStorage: storage, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, document, CustomEvent: CustomEvt, Event, Date: Clock, Intl, URLSearchParams,
    location: { pathname: '/', search: '' }, navigator: {}, setTimeout: (fn, ms) => (ms ? 0 : later.push(fn))   /* only the ones due at once */, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    console: { log() {}, warn() {}, error: console.error },
  });
  w.window = w;
  vm.createContext(w);
  ['js/calendar.js'].concat(files).forEach(file => vm.runInContext(read(file), w, { filename: file }));
  w.BoohaAdventure.init();
  const settle = () => { while (later.length) later.shift()(); };
  settle();
  const S = w.BoohaAdventure.save, week = () => w.CALENDAR.getCurriculumWeekOccurrenceKey(w.CALENDAR.getCurrentCurriculumWeek());
  return {
    rules: w.BoohaWeekRules, unlocks: w.BoohaUnlockSystem, week: week(), load: () => S.load(),
    arcade: () => !!(S.load().weekly.unlockedBonusGames || {}).booha_invaders,
    play(ids, score) { ids.forEach(id => document.dispatchEvent(new CustomEvt('booha:gameEnd', { detail: { saveId: id, score, completed: true } }))); settle(); },
    blitz(types, curr = 'pb') {
      types.forEach(type => {
        const meta = S.load().meta, blitz = meta.blitz && meta.blitz.weeklyKey === week() ? meta.blitz : { weeklyKey: week(), weekly: {} };
        blitz.weekly[type] = Object.assign({}, blitz.weekly[type], { [curr]: 60000 });
        S.patch('meta', { blitz });
      });
      settle();
    },
    daily(st = 'done') { S.patch('meta', { checkIn: Object.assign({}, S.load().meta.checkIn, { [day]: { st, pct: 0 } }) }); settle(); },
  };
}
const student = () => ({ booha_userid: 'student1' });
const nine = curr => ['vocab_tap', 'spell_word', 'vocab_speed', 'sentence_tap', 'sentence_order', 'sentence_speed', 'say_word', 'say_sentence', 'ask_question'].map(id => `${curr}:${id}`);
const BLITZ = ['vocab', 'sentences', 'questions'];
const MON = '2026-12-28', TUE = '2026-12-29', SAT = '2027-01-02', SUN = '2027-01-03';

// ── Worlds: a star in each of the nine, and all four agree ───────────────
{
  const p = page(MON, student());
  const open = () => [p.unlocks.isWeeklyWorldGateOpen(), p.unlocks.isMuenbaUnlocked(), p.unlocks.isGrimmerglenUnlocked()];
  p.play(nine('pb'), 0);
  assert.strictEqual(p.load().weekly.completedGames['pb:vocab_speed'], true, 'the games do call these finished');
  assert.deepStrictEqual(open(), [false, false, false], 'nine games at 0% open nothing');
  assert.strictEqual(p.rules.bestCleared(), 0, 'and light nothing');
  p.play(nine('pb').slice(0, 8), 40);
  assert.deepStrictEqual(open(), [false, false, false], 'eight is not nine');
  p.play(['pb-extra:booha_bites', 'br:vocab_tap', 'bonus:booha_blocks'], 100);
  assert.strictEqual(p.rules.bestCleared(), 8, 'extra games, arcade games and other classes do not help');
  p.play(nine('pb').slice(8), 40);
  assert.deepStrictEqual(open(), [true, true, true], 'one star in each opens them all, with no Daily Check');
  assert.strictEqual(p.rules.bestCleared(), 9, 'nine lights and open doors go together');
  assert.strictEqual(p.arcade(), false, 'one star is not enough for the arcade');
}

// ── Arcade: each part is needed ──────────────────────────────────────────
const parts = { stars: p => p.play(nine('pb'), 70), blitz: p => p.blitz(BLITZ), daily: p => p.daily() };
for (const missing of Object.keys(parts)) {
  const p = page(MON, student());
  Object.keys(parts).filter(k => k !== missing).forEach(k => parts[k](p));
  assert.strictEqual(p.arcade(), false, `without the ${missing} the arcade stays shut`);
}
{
  const p = page(MON, student());
  parts.stars(p); p.blitz(['vocab', 'sentences']); p.blitz(['questions'], 'br'); p.daily('skip');
  assert.strictEqual(p.arcade(), false, 'three Blitz across two classes, or a skipped check, is not done');
  const a = p.rules.arcade();
  assert.deepStrictEqual([a.games, a.blitz, a.daily], [9, 2, false], 'and it can say what is missing');
}

// ── Arcade: any order opens it ───────────────────────────────────────────
for (const order of [['stars', 'blitz', 'daily'], ['stars', 'daily', 'blitz'], ['blitz', 'stars', 'daily'], ['blitz', 'daily', 'stars'], ['daily', 'stars', 'blitz'], ['daily', 'blitz', 'stars']]) {
  const kept = student();
  // Games are played on their own page; Blitz and the Daily Check on the Hub, without the score system.
  order.forEach(k => parts[k](page(MON, kept, k === 'stars' ? WORLD : HUB)));
  const p = page(TUE, kept);
  assert.strictEqual(p.arcade(), true, `${order.join(', ')}: open, and still open the next day without a new check`);
  p.rules.ARCADE_GAMES.forEach(id => assert.ok(p.unlocks.isBonusGameUnlocked(id), `${id} too`));
}

// ── It must be the check of the day it is finished ───────────────────────
{
  const kept = student();
  const mon = page(MON, kept); parts.daily(mon); parts.blitz(mon);
  const tue = page(TUE, kept); parts.stars(tue);
  assert.strictEqual(tue.arcade(), false, "yesterday's check does not open it");
  parts.daily(tue);
  assert.strictEqual(tue.arcade(), true, "today's does");
  assert.strictEqual(page(SAT, kept).arcade(), true, 'open until Saturday night');
  const sun = page(SUN, kept);
  assert.strictEqual(sun.arcade(), false, 'and shut again on Sunday');
  assert.strictEqual(sun.unlocks.isWeeklyWorldGateOpen(), false, 'the worlds too');
  parts.daily(sun);
  assert.strictEqual(sun.arcade(), false, "last week's stars and Blitz are not carried over");
}

// ── An arcade opened under the old rule stays open this week ─────────────
{
  const kept = student();
  const p = page(MON, kept);
  const old = p.load(); old.weekly.unlockedBonusGames = { booha_invaders: true };
  kept[Object.keys(kept).find(k => k.startsWith('booha_save'))] = JSON.stringify(old);
  const again = page(TUE, kept);
  assert.ok(again.unlocks.isBonusGameUnlocked('booha_invaders') && again.unlocks.isBonusGameUnlocked('akiya'));
}

// ── Every page that asks loads the rules, after the save, before the rest ─
const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('.html')).concat('booha-dash/play.html', ...['pb', 'br', 'bc'].map(c => `curriculum/${c}/games-index.html`));
let asked = 0;
for (const file of pages) {
  const src = read(file), find = f => src.indexOf(`${f}"></script>`), at = find('js/core/week-rules.js');
  const asks = ['js/core/unlock-system.js', 'js/menu-core.js', 'js/maze-week-card.js', 'js/ui/profile-game.js', 'js/ui/bonus-games.js'].map(find).filter(i => i >= 0);
  if (file !== 'index.html' && !asks.length) continue;
  asked += 1;
  assert.ok(at > find('js/core/save-file.js') && asks.every(i => at < i), `${file}: week-rules.js after the save, before what uses it`);
}
assert.ok(asked >= 22, `only ${asked} pages checked`);
assert.ok(!read('index.html').includes('js/core/score-system.js"'), 'the Hub must not load score-system.js: each Blitz clear would be counted as a Maze game');

console.log('week-rules: ok');
