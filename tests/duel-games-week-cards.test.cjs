#!/usr/bin/env node
'use strict';

// Duel games use this week's cards (Dec 2026): the Liar Machine, the Snap
// Test and the Tug-o-War each take the current curriculum week's 15 cards
// from the month file (a 5th calendar week repeats Week 4), so a duel never
// shows words from weeks the class hasn't reached. Decoys and lies come
// from the same 15.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const liar = read('js/liar-machine.js');
const snap = read('mister_happys_snap.html');
const tug = read('js/tug-o-war.js');

// Each loader slices the week before anything else sees the cards.
assert(/return weekCards\(list\)\.map\(/.test(liar), 'Liar Machine loads the week');
assert(/return weekCards\(Array\.isArray\(data\)/.test(snap), 'Snap Test loads the week');
assert(/list\.slice\(start, start \+ CARDS_PER_WEEK\)/.test(tug), 'Tug-o-War loads the week');

// The Liar Machine and Snap Test share one weekCards rule; run it.
function extract(src) {
  const i = src.indexOf('const CARDS_PER_WEEK = 15;');
  const j = src.indexOf('async function loadContent()', i);
  assert(i >= 0 && j > i, 'weekCards defined before loadContent');
  return src.slice(i, j);
}
const month = Array.from({ length: 60 }, (_, i) => ({ en: 'w' + i, jp: 'j' + i }));
for (const [name, src] of [['Liar Machine', liar], ['Snap Test', snap]]) {
  const box = { window: {}, Math, Number };
  vm.createContext(box);
  vm.runInContext(extract(src) + '\n;this.weekCards = weekCards;', box);
  const at = (n) => { box.window.CALENDAR = { getCurrentCurriculumWeek: () => ({ weekNumber: n }) }; return box.weekCards(month).map(c => c.en); };
  assert.deepStrictEqual(at(1), month.slice(0, 15).map(c => c.en), `${name}: week 1`);
  assert.deepStrictEqual(at(3), month.slice(30, 45).map(c => c.en), `${name}: week 3`);
  assert.deepStrictEqual(at(5), month.slice(45, 60).map(c => c.en), `${name}: a 5th week repeats week 4`);
  box.window.CALENDAR = undefined;
  assert.deepStrictEqual(box.weekCards(month).map(c => c.en), month.slice(0, 15).map(c => c.en), `${name}: no calendar, week 1`);
}

// Liar Machine: 15 cards still deal a full 18-card deck, no repeat in a
// row, and every lie uses another of the week's words.
global.window = global;
require(path.join(root, 'js', 'liar-rules.js'));
const week = month.slice(15, 30);
const deck = global.LiarRules.buildDeck(week, 77);
assert.strictEqual(deck.length, global.LiarRules.DECK_SIZE, 'full deck from one week');
for (let i = 1; i < deck.length; i++) assert.notStrictEqual(deck[i].en, deck[i - 1].en, 'no repeat in a row');
deck.forEach(p => { assert(week.some(c => c.en === p.en)); assert(week.some(c => c.jp === p.jp), 'lies come from the week'); });

// Snap Test: a week is exactly enough (it needs 15).
assert(/cards\.length < 15/.test(snap), 'Snap still needs 15');

// Every real month file holds 4 weeks of 15 for every mode the duels use.
for (const curr of ['pb', 'br', 'bc']) {
  for (const m of fs.readdirSync(path.join(root, 'content', curr))) {
    for (const mode of ['vocab', 'sentences', 'questions']) {
      const f = path.join(root, 'content', curr, m, mode + '.json');
      if (!fs.existsSync(f)) continue;
      const d = JSON.parse(fs.readFileSync(f, 'utf8'));
      const list = Array.isArray(d) ? d : (d.cards || d.items || []);
      assert(list.length >= 60, `${curr}/${m}/${mode}: 4 weeks of 15`);
    }
  }
}

console.log("Duel games week cards passed: Liar Machine, Snap Test and Tug-o-War use this week's 15 cards.");
