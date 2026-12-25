#!/usr/bin/env node
'use strict';

// The reading challenge deals its choices, notices mashing, and every find of
// a memory is counted for life while the quest starts fresh each week.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const reading = read('js/utsuroba-reading.js');
const world = read('js/utsuroba.js');
const cut = (source, from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));

const { deal, redeal } = vm.runInNewContext(`${cut(reading, '    const deals = {};', '    const later = ')}; ({ deal, redeal })`);
const firsts = new Set();
for (let i = 0; i < 300; i += 1) {
  redeal(0);
  const order = [...deal(0, 3)];
  assert.deepStrictEqual([...order].sort(), [0, 1, 2]);
  assert.notDeepStrictEqual(order, [0, 1, 2], 'never handed out already in order');
  assert.deepStrictEqual([...deal(0, 3)], order, 'kept while the player thinks');
  firsts.add(order[0]);
}
assert.strictEqual(firsts.size, 3, 'the right answer can be anywhere');
assert.match(cut(reading, 'function orderScreen(', 'function lineScreen('), /deal\(key, texts\.length\)[\s\S]*redeal\(key\);/, 'cards to order are dealt, and again after a mistake');
assert.match(cut(reading, 'function meaningScreen(', 'function advanceQuestion('), /deal\(questionIndex, question\.choices\.length\)[\s\S]*redeal\(questionIndex\);/, 'so are meanings');
assert.match(reading, /if \(mine !== session \|\| event\.target\.closest\('\.rd-close'\) \|\| !mash\.tap\(\)\) return;\s*close\(\);\s*opts\.onMash\(\);/);
assert.match(cut(world, 'function startReadingChallenge(', 'function showWrongMemoryMsg'), /onMash: \(\) => \{ if \(questIsCurrent\(\)\) boohaEndsQuest\(drifter\.id\); \}/);
assert.doesNotMatch(cut(world, 'async function openReadingReview(', 'function recordReadingReview('), /onMash/, 'a quiet review has no quest to end');

const count = vm.runInNewContext(`(${cut(world, '  function memoryFoundCount(', '\n\n  function sameReadingQuest(')})`);
assert.strictEqual(count(undefined), 0);
assert.strictEqual(count({ tiers: { start: {}, deep: {} } }), 2, 'older saves start from what is known');
assert.strictEqual(count({ found: 7, tiers: { start: {} } }), 7);
assert.match(world, /echoRecord\.found = memoryFoundCount\(echoRecord\) \+ 1;/);
assert.match(read('utsuroba-profile.html'), /Found × \$\{timesFound\(utsu, drifter\)\}/);

console.log('Utsuroba reading shuffle tests passed.');
