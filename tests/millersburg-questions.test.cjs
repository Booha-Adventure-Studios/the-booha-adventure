#!/usr/bin/env node
'use strict';

// Millersburg Pass 2 (Dec 2026): the question generator. Checks every month's
// bank, then builds rounds with a seeded random source: right sentences for the
// week, no repeats, choices shuffled with their own recordings, all three
// question types, misses coming back more often, and audio URLs that carry
// the month.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');

const root = path.join(__dirname, '..');
const Q = loadClassicScript(path.join(root, 'js/millersburg-questions.js'));
const E = loadClassicScript(path.join(root, 'js/millersburg-encounter.js'));

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// 1. Every ready month has a valid bank on disk.
const banks = {};
for (const [monthSlug, folder] of Object.entries(Q.MONTH_FOLDERS)) {
  const file = path.join(root, Q.bankUrl(folder));
  assert(fs.existsSync(file), `${monthSlug}: ${Q.bankUrl(folder)} exists`);
  const bank = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepStrictEqual(Q.validateBank(bank), [], `${monthSlug}: bank is valid`);
  banks[folder] = bank;
}
assert.deepStrictEqual(Object.keys(banks).sort(), ['dec', 'feb', 'jan']);

// validateBank catches the mistakes that would break a round.
{
  const broken = JSON.parse(JSON.stringify(banks.dec));
  broken.questions[0].choice_audio.pop();
  broken.questions[1].answer_index = 7;
  broken.questions[2].audio = 'mb_s99.mp3';
  const errors = Q.validateBank(broken).join('\n');
  assert.match(errors, /choice_audio must match choices/);
  assert.match(errors, /answer_index out of range/);
  assert.match(errors, /audio should be mb_s03\.mp3/);
}

// 2. Months and URLs: the month is in every audio path.
assert.strictEqual(Q.monthFolder('december'), 'dec');
assert.strictEqual(Q.isMonthReady('march'), false, 'a month without a bank keeps Millersburg closed');
assert.strictEqual(Q.audioUrl('https://r2.test/audio-2027', 'jan', 'mb_s01.mp3'),
  'https://r2.test/audio-2027/jan/millersburg/mb_s01.mp3');
assert.strictEqual(Q.sharedAudioUrl('https://r2.test/audio-2027', 'whichSentence'),
  'https://r2.test/audio-2027/shared/millersburg/which-sentence.mp3');
assert.deepStrictEqual(Object.values(Q.SHARED_LINES).sort(), [
  'booha-powered-up.mp3', 'correct.mp3', 'here-they-come.mp3', 'listen.mp3', 'not-quite.mp3', 'which-sentence.mp3',
]);

// 3. Rounds for every month and week.
for (const [folder, bank] of Object.entries(banks)) {
  const byId = new Map(bank.questions.map((q, i) => [q.id, { q, week: Math.floor(i / 10) + 1 }]));
  const choiceAudio = new Map();
  bank.questions.forEach((q) => q.choices.forEach((c, j) => choiceAudio.set(q.choice_audio[j], c)));

  for (let week = 1; week <= 4; week++) {
    for (let seed = 1; seed <= 30; seed++) {
      const round = Q.buildRound({ bank, week, rng: seeded(seed * 97 + week) });
      const label = `${folder} week ${week} seed ${seed}`;
      assert.strictEqual(round.length, 10, `${label}: 10 questions`);
      assert.strictEqual(new Set(round.map((i) => i.id)).size, 10, `${label}: no sentence twice`);

      const weeks = round.map((i) => byId.get(i.id).week);
      assert(weeks.every((w) => w <= week), `${label}: nothing from a later week`);
      const current = weeks.filter((w) => w === week).length;
      assert.strictEqual(current, week === 1 ? 10 : 6, `${label}: this week's share`);

      round.forEach((item) => {
        const { q } = byId.get(item.id);
        assert.strictEqual(item.sentenceAudio, q.audio, `${label}: ${item.id} plays its own sentence`);
        assert.strictEqual(item.choices.filter((c) => c.correct).length, 1, `${label}: ${item.id} has one right answer`);
        assert(Q.isCorrect(item, item.answerIndex), `${label}: answerIndex points at the right answer`);
        assert.strictEqual(new Set(item.choices.map((c) => c.text)).size, item.choices.length, `${label}: ${item.id} choices differ`);
        if (item.type === 'comprehension') {
          assert.strictEqual(item.prompt, q.question);
          assert.strictEqual(item.promptAudio, q.question_audio);
          assert.strictEqual(item.choices.find((c) => c.correct).text, q.choices[q.answer_index]);
          item.choices.forEach((c) => assert.strictEqual(choiceAudio.get(c.audio), c.text,
            `${label}: ${item.id} "${c.text}" keeps its own recording after the shuffle`));
          assert.strictEqual(item.reading, false);
        } else if (item.type === 'which-sentence') {
          assert.strictEqual(item.prompt, Q.WHICH_SENTENCE_PROMPT);
          assert.strictEqual(item.promptAudio, 'which-sentence.mp3');
          assert.strictEqual(item.choices.find((c) => c.correct).text, q.transcript);
          item.choices.forEach((c) => {
            const src = bank.questions.find((o) => o.transcript === c.text);
            assert(src && src.audio === c.audio, `${label}: ${item.id} each sentence choice plays its own clip`);
          });
          assert.strictEqual(item.reading, false);
        } else {
          assert.strictEqual(item.type, 'missing-word');
          assert.strictEqual(item.reading, true);
          const answer = item.choices.find((c) => c.correct).text;
          assert.strictEqual(item.prompt.replace(Q.BLANK, answer), q.transcript, `${label}: ${item.id} blank fills back to the sentence`);
          assert(/^[a-z]+$/.test(answer), `${label}: ${item.id} blank is a lower-case word`);
          item.choices.forEach((c) => assert(/^[a-z]+$/.test(c.text), `${label}: ${item.id} "${c.text}" no capitals to give it away`));
        }
      });
    }
  }
}

// 4. Every sentence can be asked all three ways (or two, where no word can be blanked).
for (const [folder, bank] of Object.entries(banks)) {
  const blankable = bank.questions.filter((q) => Q.canBlank(q)).length;
  assert(blankable >= 36, `${folder}: most sentences can be a missing-word question (${blankable}/40)`);
}

// 5. Types rotate: after a sentence has been asked one way, the next round asks it another way.
{
  const bank = banks.dec;
  let history = {};
  const typesById = {};
  for (let r = 0; r < 3; r++) {
    const round = Q.buildRound({ bank, week: 1, history, rng: seeded(500 + r) });
    round.forEach((item) => {
      (typesById[item.id] = typesById[item.id] || []).push(item.type);
      history = Q.recordAnswer(history, item, true);
    });
  }
  Object.entries(typesById).forEach(([id, types]) => {
    const q = bank.questions.find((x) => x.id === id);
    const expected = Q.canBlank(q) ? 3 : 2;
    assert.strictEqual(new Set(types).size, Math.min(expected, types.length), `${id}: three week 1 rounds use ${expected} different types (${types})`);
  });
}

// 6. Reading-only questions can be turned off for non-readers.
{
  const round = Q.buildRound({ bank: banks.jan, week: 3, includeReading: false, rng: seeded(9) });
  assert(round.every((i) => i.type !== 'missing-word'), 'includeReading:false leaves out missing-word');
}

// 7. Misses come back: a sentence missed three times from week 1 is picked
//    in week 4 far more often than an untouched week 1 sentence.
{
  const bank = banks.feb;
  const missed = bank.questions[0];
  const plain = bank.questions[1];
  let history = {};
  for (let i = 0; i < 3; i++) history = Q.recordAnswer(history, { id: missed.id, type: 'comprehension' }, false);
  let missedCount = 0;
  let plainCount = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const ids = Q.buildRound({ bank, week: 4, history, rng: seeded(seed) }).map((i) => i.id);
    if (ids.includes(missed.id)) missedCount++;
    if (ids.includes(plain.id)) plainCount++;
  }
  assert(missedCount > plainCount * 2, `missed sentence returns more often (${missedCount} vs ${plainCount} in 400 rounds)`);

  // A right answer pays a miss back, never below zero.
  let h = Q.recordAnswer({}, { id: 'x', type: 'which-sentence' }, true);
  assert.strictEqual(h.x.misses, 0);
  h = Q.recordAnswer(h, { id: 'x', type: 'which-sentence' }, false);
  h = Q.recordAnswer(h, { id: 'x', type: 'comprehension' }, true);
  assert.deepStrictEqual(h.x, { misses: 0, types: { 'which-sentence': 2, comprehension: 1 } });
}

// 8. Weeks outside 1-4 clamp (calendar keeps a fifth week on Week 4).
{
  const ids = Q.buildRound({ bank: banks.dec, week: 5, rng: seeded(3) }).map((i) => i.id);
  assert.strictEqual(ids.length, 10);
}

// Pass C: each scarecrow asks its own kind of question.
{
  const want = {
    corn: ['comprehension', 'which-sentence'], farm: ['missing-word'],
    town: ['word-order'], groundskeeper: ['spell']
  };
  for (const name of Object.keys(banks)) {
    for (let week = 1; week <= 4; week++) {
      for (const kind of Object.keys(want)) {
        const round = Q.buildRound({ bank: banks[name], week, kind, rng: seeded(week * 7 + kind.length) });
        assert.strictEqual(round.length, 10);
        round.forEach((item) => {
          assert(want[kind].includes(item.type) || item.type === 'comprehension', `${name} w${week} ${kind}: ${item.type}`);
          if (item.tiles) {
            assert(item.tiles.length <= Q.MAX_ORDER_TILES + 2, 'never too many tiles');
            const pool = item.tiles.slice();
            item.answer.forEach((piece) => {
              const k = pool.indexOf(piece);
              assert(k >= 0, `${item.id}: every answer piece has a tile`);
              pool.splice(k, 1);
            });
          }
          if (item.type === 'word-order') {
            assert(item.tiles.length <= Q.MAX_ORDER_TILES, 'at most 8 word tiles');
            const words = item.given.concat(item.answer).join(' ') + item.end;
            assert.strictEqual(words, item.transcript.trim(), `${item.id}: the words rebuild the sentence`);
          }
          if (item.type === 'spell') {
            assert.strictEqual(item.answer.join(''), item.answerWord);
            assert(item.prompt.includes(Q.BLANK) && !item.prompt.toLowerCase().includes(` ${item.answerWord} `), 'the word is blanked');
            assert.strictEqual(item.tiles.length, item.answer.length + 2, 'two extra letters');
          }
        });
      }
    }
  }
  // No kind: the old mix, so nothing else changes.
  const mix = Q.buildRound({ bank: banks.dec, week: 1, rng: seeded(4) });
  assert(mix.every((i) => !['word-order', 'spell'].includes(i.type)), 'no kind keeps the old mix');
  // Tile answers score through answerAs.
  const enc = E.createEncounter(Q.buildRound({ bank: banks.dec, week: 1, kind: 'town', rng: seeded(5) }));
  assert.strictEqual(enc.answerAs(true).power, 1, 'a clean build earns power');
  assert.strictEqual(enc.answerAs(false).power, 1, 'a build with a mistake earns none');
}

console.log('Millersburg question test passed: 3 valid banks, rounds for every week, three question types, choice audio pairing, type rotation, miss weighting, month URLs.');
