#!/usr/bin/env node
'use strict';

// Millersburg Pass 5 (Dec 2026): a brighter, livelier listening test.
// The room shows through the questions, each answer has its own lantern
// color, answers stay locked until the question audio has played once,
// a right answer sends a spark to the power meter and builds a streak,
// a wrong one makes the scarecrow grin. Music is off for the whole test and
// comes back when the fight starts. Booha is drawn smaller in the fight.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const js = read('js/millersburg.js');
const css = read('theme/millersburg.css');
const page = read('millersburg.html');
const slice = (src, from, to) => src.slice(src.indexOf(from), to ? src.indexOf(to, src.indexOf(from)) : undefined);

// 1. Effects module: loads without a DOM, and a spark that cannot fly still
//    reports that it landed (so the power meter is never left behind).
{
  const FX = loadClassicScript(path.join(root, 'js/millersburg-quiz-fx.js'));
  ['leaves', 'bolt', 'burst'].forEach((k) => assert.strictEqual(typeof FX[k], 'function', `FX.${k}`));
  assert(FX.COLORS.length >= 4, 'lantern colors');
  let landed = 0;
  FX.bolt(null, null, () => { landed++; });
  assert.strictEqual(landed, 1, 'bolt without elements calls done at once');
  FX.burst(null, 5);
  FX.leaves(null, 5);
}

// 2. Page loads the effects before the page script, and has the streak badge.
{
  const fx = page.indexOf('<script src="./js/millersburg-quiz-fx.js"></script>');
  assert(fx > 0 && fx < page.indexOf('<script src="./js/millersburg.js"></script>'), 'effects load before millersburg.js');
  assert(page.includes('id="mb-quiz-streak"'), 'streak badge');
}

// 3. Answers wait for the question audio. Since the audio pass (Dec 2026)
//    only the question's own sequence unlocks them; the queue and its stall
//    timers live in js/millersburg-audio.js (tests/millersburg-audio.test.cjs).
{
  const render = slice(js, 'function renderQuestion(', 'function playQuestion(');
  assert(/if \(autoplay\) \{ lockChoices\(\); playQuestion\(item\); \}/.test(render), 'lock, then play the question');
  const pq = slice(js, 'function playQuestion(', 'function lockChoices(');
  assert(/kind: 'question'/.test(pq) && /releaseChoices\(\);/.test(pq), 'the question sequence unlocks');
  assert(/if \(answering \|\| choicesLocked \|\| !encounter \|\| tiles\) return;/.test(js), 'no answer while locked');
  assert(/if \(!tiles \|\| answering \|\| choicesLocked \|\| !encounter/.test(js), 'no tile taps while locked');
  const release = slice(js, 'function releaseChoices()', 'function renderStreak()');
  assert(/if \(!choicesLocked\) return;/.test(release), 'release does nothing after an answer (buttons stay disabled)');
}

// 4. Reactions: spark to the meter, streak, flinch and grin, quiz sounds.
{
  const choose = slice(js, 'function choose(', 'function renderPower(');
  assert(/streak = result\.correct \? streak \+ 1 : 0;/.test(choose), 'streak counts right answers in a row');
  assert(/face\.classList\.add\(result\.correct \? 'is-hit' : 'is-grin'\);/.test(choose), 'flinch or grin');
  assert(/FX\.bolt\(buttons\[i\], target, land\)/.test(choose), 'spark flies from the answer to the meter');
  assert(/renderPower\(\$\('mb-quiz-power'\), result\.power, true\)/.test(choose), 'the pip lights when the spark lands');
  assert(/el\.hidden = streak < 2;/.test(js), 'streak shows from two in a row');
  const SFX = read('js/millersburg-sfx.js');
  ['zap()', 'charge()', 'miss()'].forEach((k) => assert(SFX.includes(`    ${k} {`), `sound ${k}`));
}

// 5. Music: off from the first question to the fight, and nothing restarts it early.
{
  const start = slice(js, 'function startEncounter()', 'function itemAudio(');
  assert(/holdMusic\(true\);/.test(start), 'music stops for the test');
  const fight = slice(js, 'function startFight()', 'function keyInput()');
  assert(fight.indexOf('holdMusic(false);') > 0 && fight.indexOf('holdMusic(false);') < fight.indexOf("sharedUrl('hereTheyCome')"),
    'music comes back with Here they come');
  assert(/musicOn = true;\s*if \(musicHeld\) return Promise\.resolve\(\);/.test(js), 'the first tap does not start music during the test');
  assert(/else if \(!musicHeld\) music\.play\(\)/.test(js), 'coming back from the background does not start music during the test');
}

// 6. Look: the room shows through, colors work on older iPads, motion can be turned off.
{
  const overlay = js.match(/linear-gradient\(rgba\(14,9,5,(\.\d+)\), rgba\(14,9,5,(\.\d+)\)\)/);
  assert(overlay && Number(overlay[1]) <= 0.4 && Number(overlay[2]) <= 0.7, 'lighter layer over the room');
  const code = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert(!/color-mix\(/.test(code), 'no color-mix() (older iPads drop the whole rule)');
  assert(/row\.style\.setProperty\('--accent-soft', soft\);/.test(js), 'answer tints set as plain colors');
  const still = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  ['.mb-scarecrow-face.is-grin', '.mb-streak', '.mb-pips i', '.mb-choice', '.mb-feedback.is-listen', '.mb-leaves']
    .forEach((sel) => assert(still.includes(sel), `reduced motion covers ${sel}`));
  for (const f of ['js/millersburg-quiz-fx.js', 'js/millersburg.js', 'theme/millersburg.css']) {
    const src = read(f);
    assert(!src.includes('—'), `${f}: no em dashes`);
    assert(!/\p{Extended_Pictographic}/u.test(src), `${f}: no emoji`);
  }
}

// 7. The fighter's touch size is unchanged (Pass 7: October replaced the
//    drawn-smaller Booha; see tests/millersburg-fight.test.cjs).
{
  const H = read('js/millersburg-horde.js');
  assert(/const PLAYER_R = 16;/.test(H), 'touch size unchanged');
}

console.log('Millersburg quiz screen test passed: room shows through, answers locked until the question plays, spark, streak, flinch and grin, music off for the test.');
