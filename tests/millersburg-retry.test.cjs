#!/usr/bin/env node
'use strict';

// Millersburg (Dec 2026): two fixes.
// 1. Arena touch: the fight's drag handler reads October from
//    horde.state.player. Pass 7 renamed the fighter from booha to player but
//    the handler still read state.booha, so every touch or mouse press on the
//    arena threw and she only moved with the arrow keys (fine on a Mac, stuck
//    on an iPad).
// 2. A missed question gets another try. The miss still counts (no power,
//    streak reset, miss history as before); the right answer is not shown
//    until the student finds it, then the next question comes.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const js = read('js/millersburg.js');
const slice = (src, from, to) => src.slice(src.indexOf(from), to ? src.indexOf(to, src.indexOf(from)) : undefined);

// 1. The fighter is state.player everywhere; nothing reads state.booha.
{
  const files = fs.readdirSync(path.join(root, 'js')).filter((f) => /^millersburg.*\.js$/.test(f));
  files.forEach((f) => assert(!/state\.booha\b/.test(read(`js/${f}`)), `js/${f}: no state.booha (the fighter is state.player)`));
  const wire = slice(js, 'function wire()', 'function init()');
  const down = slice(wire, "c.addEventListener('pointerdown'", "c.addEventListener('pointermove'");
  assert(/const b = horde\.state\.player;/.test(down), 'arena drag starts from October (state.player)');
  assert(/drag = \{ fx: at\.targetX, fy: at\.targetY, bx: b\.x, by: b\.y \};/.test(down), 'drag remembers where she started');
  const H = read('js/millersburg-horde.js');
  assert(/player: \{\s*x: world\.width \/ 2, y: world\.height \/ 2/.test(H), 'horde names the fighter player');
}

// 2. A miss: scored once, the right answer stays hidden, the other answers reopen.
{
  const choose = slice(js, 'function choose(', 'function nextAfterAnswer(');
  assert(/if \(retry\) \{ chooseAgain\(i\); return; \}/.test(choose), 'a pick during a retry goes to chooseAgain');
  assert(choose.indexOf('if (retry)') < choose.indexOf('if (encounter.done) return;'), 'the last question can be retried (encounter already done)');
  assert(/if \(j === i\) b\.classList\.add\(result\.correct \? 'is-right' : 'is-wrong'\);/.test(choose), 'only the picked answer is marked');
  assert(!/answerIndex\) b\.classList\.add\('is-right'\)/.test(choose), 'a miss does not reveal the right answer');
  assert(/'Not quite\. Try again\.'/.test(choose), 'tells the student to try again');
  assert(/retry = \{ item, result, tried: \[i\] \};/.test(choose), 'remembers the missed question');
  assert(/b\.disabled = retry\.tried\.includes\(j\);/.test(choose), 'answers already picked stay closed');
  assert(/streak = result\.correct \? streak \+ 1 : 0;/.test(choose), 'a miss still breaks the streak');
  assert.strictEqual((js.match(/encounter\.answer\(/g) || []).length, 1, 'each question is scored once, on the first pick');
}

// 3. The retry itself changes nothing in the score and moves on when found.
{
  const again = slice(js, 'function chooseAgain(', 'function renderPower(');
  ['encounter.answer(', 'renderPower(', 'FX.bolt(', 'streak', 'saveHistory(history); showPower'].forEach((k) =>
    assert(!again.includes(k), `retry does not touch: ${k}`));
  assert(/if \(tried\.includes\(i\)\) return;/.test(again), 'a closed answer does nothing');
  assert(/tried\.push\(i\);/.test(again) && /sfx\('miss'\);/.test(again), 'another wrong pick closes that answer');
  assert(/retry = null;/.test(again) && /setTimeout\(\(\) => nextAfterAnswer\(result\), FOUND_MS\);/.test(again), 'the right answer moves on');
  const next = slice(js, 'function nextAfterAnswer(', 'function chooseAgain(');
  assert(/if \(result\.done\) \{ S\.saveHistory\(history\); S\.recordQuiz\(encounter\.correct\); showPower\(\); \}/.test(next), 'the last question still goes to the power screen');
}

// 4. A retry never leaks into the next question or encounter, and Listen replays the missed one.
{
  const start = slice(js, 'function startEncounter()', 'function itemAudio(');
  assert(/retry = null;/.test(start), 'a new encounter clears a retry');
  const render = slice(js, 'function renderQuestion(', 'function playQuestion(');
  assert(/retry = null;/.test(render), 'a new question clears a retry');
  assert(/const item = retry \? retry\.item : encounter && encounter\.current\(\);/.test(js), 'Listen replays the missed question');
}

console.log('Millersburg retry test passed: arena drag reads state.player, a miss is scored once and retried without revealing the answer, the retry changes no score, and clears with each question.');
