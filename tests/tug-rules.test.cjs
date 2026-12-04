#!/usr/bin/env node
'use strict';

// Beatrix's Tug-o-War rules (Dec 2026): first right answer pulls the rope,
// 5 notches wins, a miss is 1 s dizzy, 3 misses in a row = stung and OUT,
// honey cards pull 2, time up off-centre = that side wins, dead centre =
// Spelling Bee tiebreak, Mister Happy plays at the Liar Machine speeds.
const assert = require('assert');
const path = require('path');
global.window = global;
require(path.join(__dirname, '..', 'js', 'tug-rules.js'));
const R = global.TugRules;

assert.strictEqual(R.NOTCHES_TO_WIN, 5);
assert.strictEqual(R.MISS_LIMIT, 3);
assert.strictEqual(R.DIZZY_MS, 1000);
assert.strictEqual(R.HONEY_PULL, 2);

const words = ['bag', 'bed', 'back', 'bat', 'cat', 'cake', 'snow', 'sled', 'tree', 'star', 'bell', 'gift'];
const cards = words.map((w, i) => ({ en: w, jp: 'j' + i, hira: 'h' + i, mp3: 'v' + i + '.mp3' }));

// ── Deck ──
const d1 = R.buildDeck(cards, 1234), d2 = R.buildDeck(cards, 1234);
assert.deepStrictEqual(d1, d2, 'same seed, same deck for both players and rematches');
assert.strictEqual(d1.length, R.DECK_SIZE);
d1.forEach((c, i) => {
  assert.strictEqual(c.id, i);
  assert.strictEqual(c.choices.length, R.CHOICES, '4 answers');
  assert.strictEqual(c.choices[c.answer], c.en, 'answer index points at the right word');
  assert.strictEqual(new Set(c.choices).size, R.CHOICES, 'no duplicate answers');
  if (i) assert.notStrictEqual(c.jp, d1[i - 1].jp, 'never the same card twice in a row');
  if (i && c.honey) assert(!d1[i - 1].honey, 'never two honey cards in a row');
});
assert(!d1[0].honey, 'the first card is never honey');
// Honey about 1 in 6 over many decks.
let honey = 0, total = 0;
for (let s = 1; s <= 200; s++) R.buildDeck(cards, s).forEach(c => { total++; if (c.honey) honey++; });
const rate = honey / total;
assert(rate > 0.10 && rate < 0.19, 'honey rate near 1 in 6, got ' + rate.toFixed(3));
// Answers on the left and right equally often (no position tell).
const pos = [0, 0, 0, 0];
for (let s = 1; s <= 100; s++) R.buildDeck(cards, s).forEach(c => pos[c.answer]++);
pos.forEach(n => assert(n > 1200 && n < 1800, 'answer position spread: ' + pos));

// A second valid answer for the same Japanese word is never a decoy.
const dupes = cards.concat([{ en: 'handbag', jp: 'j0' }, { en: 'purse／pouch', jp: 'j0' }]);
for (let s = 1; s <= 50; s++) R.buildDeck(dupes, s).filter(c => c.jp === 'j0').forEach(c => {
  const decoys = c.choices.filter((_, i) => i !== c.answer);
  ['bag', 'handbag', 'purse／pouch'].forEach(v => { if (v !== c.en) assert(!decoys.includes(v), 'valid answer used as decoy: ' + v); });
});
assert(R.isValidAnswer(R.validAnswers(dupes), 'j0', 'pouch'), 'alternatives split on ／');

// A tiny week still deals; a week with no safe decoys deals nothing and stops.
assert.strictEqual(R.buildDeck(cards.slice(0, 4), 7).length, R.DECK_SIZE);
assert.strictEqual(R.buildDeck([{ en: 'a', jp: 'x' }, { en: 'b', jp: 'x' }], 7).length, 0);

// ── Match ──
function match(deck) { return R.newMatch({ mode: '2p', deck: deck || d1, p1Name: 'HANA', p2Name: 'CLASSMATE' }); }
const wrongOf = c => (c.answer + 1) % 4;

// Right answer pulls toward the player and deals the next card to both.
let m = match();
let c = R.currentCard(m);
let r = R.answer(m, 'p1', c.id, c.answer, 1000);
assert.strictEqual(r.result, 'right');
assert.strictEqual(m.rope, c.honey ? 2 : 1);
assert.strictEqual(m.cardIndex, 1);
// The other player's late tap on the old card is ignored.
assert.strictEqual(R.answer(m, 'p2', c.id, c.answer, 1001).result, 'stale');
assert.strictEqual(m.rope, c.honey ? 2 : 1, 'a stale tap changes nothing');

// Honey card pulls 2.
const plain = d1.map(x => Object.assign({}, x, { honey: false }));
const honeyDeck = plain.map((x, i) => Object.assign({}, x, { honey: i === 0 }));
m = match(honeyDeck);
c = R.currentCard(m);
r = R.answer(m, 'p2', c.id, c.answer, 500);
assert.strictEqual(r.pull, 2); assert.strictEqual(r.honey, true); assert.strictEqual(m.rope, -2);
assert.strictEqual(m.p2.honey, 1);

// Five notches wins.
m = match(plain);
for (let i = 0; i < 5; i++) { c = R.currentCard(m); r = R.answer(m, 'p2', c.id, c.answer, 1000 * (i + 1)); }
assert(r.won && m.over); assert.strictEqual(m.winner, 'p2'); assert.strictEqual(m.reason, 'pulled');
assert.strictEqual(m.rope, -5);
assert.strictEqual(R.answer(m, 'p1', R.currentCard(m).id, 0, 9000).result, 'over', 'no taps after the end');

// Back and forth: rope is net pulls.
m = match(plain);
[['p1', 1], ['p2', 2], ['p2', 3], ['p1', 4]].forEach(([w, t]) => { c = R.currentCard(m); R.answer(m, w, c.id, c.answer, t * 1000); });
assert.strictEqual(m.rope, 0); assert(!m.over);

// A miss: dizzy for 1 s, the card stays, the other player can still take it.
m = match(plain);
c = R.currentCard(m);
r = R.answer(m, 'p1', c.id, wrongOf(c), 1000);
assert.strictEqual(r.result, 'wrong'); assert.strictEqual(r.misses, 1); assert.strictEqual(m.cardIndex, 0);
assert.strictEqual(R.answer(m, 'p1', c.id, c.answer, 1500).result, 'dizzy', 'dizzy blocks taps for 1 s');
assert.strictEqual(m.p1.missStreak, 1, 'a dizzy tap is not another miss');
assert.strictEqual(R.answer(m, 'p2', c.id, c.answer, 1600).result, 'right', 'the other player is not frozen');
// After 1 s the player can answer again; a right answer resets the miss count.
c = R.currentCard(m);
assert.strictEqual(R.answer(m, 'p1', c.id, c.answer, 2000).result, 'right');
assert.strictEqual(m.p1.missStreak, 0);

// Three misses in a row: stung, OUT, the other player wins.
m = match(plain);
c = R.currentCard(m);
R.answer(m, 'p2', c.id, wrongOf(c), 1000);
R.answer(m, 'p2', c.id, wrongOf(c), 2000);
assert(!m.over);
r = R.answer(m, 'p2', c.id, wrongOf(c), 3000);
assert(r.sting); assert(m.over); assert(m.p2.out);
assert.strictEqual(m.winner, 'p1'); assert.strictEqual(m.reason, 'stung');
// Misses that are not in a row never sting.
m = match(plain);
for (let i = 0; i < 6; i++) {
  c = R.currentCard(m);
  R.answer(m, 'p1', c.id, wrongOf(c), i * 3000);
  R.answer(m, 'p1', c.id, wrongOf(c), i * 3000 + 1100);
  R.answer(m, 'p2', c.id, c.answer, i * 3000 + 1200);
  c = R.currentCard(m);
  R.answer(m, 'p1', c.id, c.answer, i * 3000 + 2300);
}
assert(!m.p1.out, '2 misses then a right answer, over and over, is not OUT');

// ── Mashing vs answering (why 3 in a row) ──
// A masher tapping at random (1 in 4 right) is stung fast; a student who is
// right 80% of the time is rarely stung over a whole round.
function stungRate(acc, taps, trials) {
  let rng = R.mulberry32(42), stung = 0;
  for (let t = 0; t < trials; t++) {
    let streak = 0;
    for (let i = 0; i < taps; i++) { if (rng() < acc) streak = 0; else if (++streak >= 3) { stung++; break; } }
  }
  return stung / trials;
}
assert(stungRate(0.25, 10, 4000) > 0.75, 'a random masher is usually stung within 10 taps');
assert(stungRate(0.8, 20, 4000) < 0.15, 'an 80% student is rarely stung over 20 answers');

// ── Time up and the Spelling Bee ──
m = match(plain); m.rope = 2; R.timeUp(m, cards, 1, 90000);
assert(m.over); assert.strictEqual(m.winner, 'p1'); assert.strictEqual(m.reason, 'time');
m = match(plain); m.rope = -1; R.timeUp(m, cards, 1, 90000);
assert.strictEqual(m.winner, 'p2');
m = match(plain); R.timeUp(m, cards, 1, 90000);
assert(!m.over && m.tiebreak && m.tiebreak.word, 'dead centre: Spelling Bee');
const t = m.tiebreak;
assert(/^[a-z]{3,8}$/.test(t.word)); assert(t.mp3, 'the word has its recording');
assert.strictEqual(t.tiles.length, t.word.length + 2, 'its letters plus 2 extra');
const left = t.tiles.slice();
t.word.split('').forEach(l => { const k = left.indexOf(l); assert(k >= 0, 'a tile for every letter: ' + l); left.splice(k, 1); });
left.forEach(l => assert(!t.word.includes(l), 'extra tiles are letters not in the word'));
assert.strictEqual(R.answer(m, 'p1', R.currentCard(m).id, R.currentCard(m).answer, 90100).result, 'over', 'no answer taps in the tiebreak');
// Spell it: wrong letter = dizzy, no sting; first to finish wins.
const wrongLetter = t.tiles.find(l => l !== t.word[0]);
assert.strictEqual(R.spellTap(m, 'p2', wrongLetter, 91000).result, 'wrong');
assert.strictEqual(R.spellTap(m, 'p2', t.word[0], 91500).result, 'dizzy');
for (let i = 0; i < t.word.length; i++) r = R.spellTap(m, 'p1', t.word[i], 92000 + i * 300);
assert(r.won); assert.strictEqual(m.winner, 'p1'); assert.strictEqual(m.reason, 'spelled');
assert(!m.p2.out, 'a spelling slip never stings');
// Phrases and words without a recording are never the spelling word.
const noWord = [{ en: 'family dinner', jp: 'a', mp3: 'x.mp3' }, { en: 'cake', jp: 'b' }, { en: "New Year's Eve", jp: 'c', mp3: 'y.mp3' }];
assert.strictEqual(R.buildSpelling(noWord, 3), null);
// No spellable word: sudden death, the next right answer wins.
m = match(plain); R.timeUp(m, noWord, 1, 90000);
assert(m.tiebreak.sudden);
c = R.currentCard(m);
assert.strictEqual(R.suddenAnswer(m, 'p2', c.id, wrongOf(c), 90500).result, 'wrong');
assert(!m.over && m.tiebreak.sudden, 'a miss in sudden death keeps it going');
r = R.suddenAnswer(m, 'p1', c.id, c.answer, 90600);
assert(r.won); assert.strictEqual(m.winner, 'p1'); assert.strictEqual(m.reason, 'sudden');

// ── Mister Happy ──
const c0 = d1[0];
assert.deepStrictEqual(R.cpuTurn(c0, 'alert', 9), R.cpuTurn(c0, 'alert', 9), 'seeded: rematch plays the same');
['sleepy', 'alert', 'genius'].forEach(level => {
  let ms = 0, right = 0;
  d1.forEach(card => { const p = R.cpuTurn(card, level, 77); ms += p.delayMs; if (p.right) right++; assert(p.delayMs >= 700);
    assert.strictEqual(p.choice === card.answer, p.right, 'his tap matches whether he is right'); });
  const avg = ms / d1.length, prof = R.CPU_PROFILES[level];
  assert(Math.abs(avg - prof.avgMs) < prof.jitterMs, level + ' speed near ' + prof.avgMs + ', got ' + avg);
  assert(right / d1.length > 0.85, level + ' is mostly right');
});
const slow = d1.reduce((s, x) => s + R.cpuTurn(x, 'sleepy', 3).delayMs, 0);
const fast = d1.reduce((s, x) => s + R.cpuTurn(x, 'genius', 3).delayMs, 0);
assert(fast < slow, 'genius is faster than sleepy');

console.log('tug-rules: ok');
