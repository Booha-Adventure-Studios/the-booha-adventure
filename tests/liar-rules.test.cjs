#!/usr/bin/env node
'use strict';

// Liar Machine rules (Dec 2026): Smash the Liar Machine. 12 right calls
// wreck it, 3 hearts, being fooled repairs a hit, a false alarm only costs
// a heart, fastest wreck wins, the Machine's 1-player ghost usually finishes.
const assert = require('assert');
const path = require('path');
global.window = global;
require(path.join(__dirname, '..', 'js', 'liar-rules.js'));
const R = global.LiarRules;

assert.strictEqual(R.HITS_TO_WRECK, 12);
assert.strictEqual(R.HEARTS, 3);

const cards = Array.from({ length: 15 }, (_, i) => ({ en: 'w' + i, jp: 'j' + i, hira: 'h' + i }));

// Deck: same seed = same deck (both players share it), mix of truths and lies.
const d1 = R.buildDeck(cards, 1234), d2 = R.buildDeck(cards, 1234);
assert.deepStrictEqual(d1, d2, 'same seed, same deck');
assert.strictEqual(d1.length, R.DECK_SIZE, 'enough cards for the longest possible run');
assert(d1.some(p => p.isLiar) && d1.some(p => !p.isLiar), 'truths and lies');
d1.forEach(p => {
  const src = cards.find(c => c.en === p.en);
  if (p.isLiar) assert.notStrictEqual(p.jp, src.jp, 'a lie shows a different meaning');
  else assert.strictEqual(p.jp, src.jp, 'a truth shows the real meaning');
});
// A small week still deals a full deck, never the same card twice in a row.
const small = R.buildDeck(cards.slice(0, 6), 9);
assert.strictEqual(small.length, R.DECK_SIZE);
for (let i = 1; i < small.length; i++) assert.notStrictEqual(small[i].en, small[i - 1].en, 'no repeat in a row');

const lie = { en: 'cat', jp: 'いぬ', isLiar: true };
const truth = { en: 'cat', jp: 'ねこ', isLiar: false };

// Right calls are hits; combo counts up.
let run = R.newRun('HANA');
assert.strictEqual(R.applyAnswer(run, lie, true, 1000), 'caught');
assert.strictEqual(R.applyAnswer(run, truth, false, 2000), 'confirmed');
assert.strictEqual(run.hits, 2); assert.strictEqual(run.combo, 2); assert.strictEqual(run.caught, 1);

// Fooled: lose a heart AND the Machine repairs a hit.
assert.strictEqual(R.applyAnswer(run, lie, false, 3000), 'fooled');
assert.strictEqual(run.hits, 1); assert.strictEqual(run.hearts, 2); assert.strictEqual(run.combo, 0);
// False alarm: lose a heart, no repair.
assert.strictEqual(R.applyAnswer(run, truth, true, 4000), 'falseAlarm');
assert.strictEqual(run.hits, 1); assert.strictEqual(run.hearts, 1);
// Repairs never go below zero.
const r0 = R.newRun('X'); R.applyAnswer(r0, lie, false, 10);
assert.strictEqual(r0.hits, 0);

// 12 hits wreck it; the time is the wreck time.
run = R.newRun('HANA');
for (let i = 1; i <= 12; i++) R.applyAnswer(run, truth, false, i * 1000);
assert(run.done && run.wrecked); assert.strictEqual(run.timeMs, 12000);
assert.strictEqual(R.applyAnswer(run, truth, false, 99999), null, 'no answers after the run ends');

// Out of hearts ends the run unwrecked.
const out = R.newRun('B');
R.applyAnswer(out, truth, true, 1); R.applyAnswer(out, truth, true, 2); R.applyAnswer(out, truth, true, 3);
assert(out.done && !out.wrecked && out.hearts === 0);

// The longest possible run fits the deck: 12 hits + 2 repairs + 3 mistakes > answers needed.
const worst = R.newRun('W'); let n = 0;
[lie, lie].forEach(c => { R.applyAnswer(worst, c, false, ++n); });       // 2 fooled (repairs at 0)
for (let i = 0; i < 12; i++) R.applyAnswer(worst, truth, false, ++n);     // 12 hits
assert(worst.done && worst.wrecked && worst.answered <= R.DECK_SIZE);

// Ghost: hits at any moment of a recorded run.
const ev = [{ t: 0, hits: 0 }, { t: 1000, hits: 1 }, { t: 2500, hits: 2 }];
assert.strictEqual(R.hitsAt(ev, 500), 0); assert.strictEqual(R.hitsAt(ev, 1000), 1); assert.strictEqual(R.hitsAt(ev, 9000), 2);

// Winner.
const mk = (o) => Object.assign(R.newRun('x'), o);
assert.strictEqual(R.decideWinner(mk({ wrecked: true, timeMs: 30000 }), mk({ wrecked: true, timeMs: 31000 })).winner, 'p1', 'faster wins');
assert.strictEqual(R.decideWinner(mk({ wrecked: false, hits: 11 }), mk({ wrecked: true, timeMs: 90000 })).winner, 'p2', 'wrecking beats not wrecking');
assert.strictEqual(R.decideWinner(mk({ wrecked: false, hits: 7 }), mk({ wrecked: false, hits: 4 })).winner, 'p1', 'neither: more hits');
assert.strictEqual(R.decideWinner(mk({ wrecked: false, hits: 4 }), mk({ wrecked: false, hits: 4 })).winner, 'draw');

// The Machine's ghost: usually finishes, slower when sleepy.
const median = (k) => {
  const ts = []; let w = 0;
  for (let s = 0; s < 200; s++) { const g = R.simulateCpuRun(R.buildDeck(cards, s), k, 'M', s); if (g.wrecked) { w++; ts.push(g.timeMs); } }
  ts.sort((a, b) => a - b);
  return { w, med: ts[ts.length >> 1] };
};
const s = median('sleepy'), a = median('alert'), g = median('genius');
assert(s.w >= 160 && a.w >= 170 && g.w >= 185, 'the Machine usually wrecks itself');
assert(s.med > a.med && a.med > g.med, 'SLEEPY slower than ALERT slower than GENIUS');
assert.deepStrictEqual(R.simulateCpuRun(d1, 'alert', 'M', 5), R.simulateCpuRun(d1, 'alert', 'M', 5), 'ghost is repeatable for a duel');

console.log(`Liar rules test passed: 12 hits / 3 hearts / repairs / ghost (Machine medians ${(s.med/1000).toFixed(0)}s, ${(a.med/1000).toFixed(0)}s, ${(g.med/1000).toFixed(0)}s).`);
