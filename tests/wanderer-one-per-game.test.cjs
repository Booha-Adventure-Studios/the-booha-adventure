#!/usr/bin/env node
'use strict';
/* One Wanderer per game per week (js/core/score-system.js).
   Runs the real save and score code with real game endings. A first play
   gives a Wanderer at any score, 0 included; playing the same game again that
   week never gives another; a different game still does; a new week starts again. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');

class CustomEvt extends Event { constructor(type, init = {}) { super(type, init); this.detail = init.detail; } }

function app(today, kept = { booha_userid: 'student1' }) {
  const storage = {
    getItem: k => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = String(v); }, removeItem: k => { delete kept[k]; },
    key: i => Object.keys(kept)[i], get length() { return Object.keys(kept).length; },
  };
  const now = new Date(`${today}T12:00:00+09:00`).getTime();
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const document = new EventTarget();
  Object.assign(document, { readyState: 'complete', getElementById: () => null, querySelector: () => null, documentElement: { dataset: {} } });
  const w = new EventTarget();
  Object.assign(w, {
    localStorage: storage, sessionStorage: storage, document, CustomEvent: CustomEvt, Event, Date: Clock, Intl, URLSearchParams,
    location: { pathname: '/game.html', search: '' }, navigator: {}, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    console: { log() {}, warn() {}, error: console.error },
  });
  w.window = w;
  vm.createContext(w);
  for (const file of ['js/calendar.js', 'js/core/adventure-core.js', 'js/core/save-file.js', 'js/core/game-registry.js',
    'js/core/score-system.js', 'js/core/unlock-system.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), w, { filename: file });
  }
  w.BoohaAdventure.init();
  return {
    kept,
    play: (saveId, score) => document.dispatchEvent(new CustomEvt('booha:gameEnd', { detail: { saveId, score, completed: score >= 40 } })),
    wanderers: () => Array.from(w.BoohaAdventure.save.load().weekly.wanderers || []),
  };
}

for (const score of [0, 10, 40, 100]) {
  const a = app('2026-12-28');
  assert.strictEqual(a.wanderers().length, 0, 'a new week starts with none');
  for (let i = 0; i < 5; i += 1) a.play('pb:vocab_tap', score);
  assert.strictEqual(a.wanderers().length, 1, `five plays at ${score}% give one Wanderer`);
}

{
  const a = app('2026-12-28');
  a.play('pb:vocab_tap', 0);
  a.play('pb:vocab_tap', 90);
  assert.strictEqual(a.wanderers().length, 1, 'a better score after 0% is still the same game');
  a.play('pb:spell_word', 0);
  assert.strictEqual(a.wanderers().length, 2, 'a different game gives another');
  assert.strictEqual(new Set(a.wanderers()).size, 2, 'and it is somebody new');

  const next = app('2027-01-04', a.kept);
  assert.strictEqual(next.wanderers().length, 0, 'the new week starts again');
  next.play('pb:vocab_tap', 0);
  next.play('pb:vocab_tap', 0);
  assert.strictEqual(next.wanderers().length, 1, 'the same game gives one again next week');
}

console.log('wanderer-one-per-game: ok');
