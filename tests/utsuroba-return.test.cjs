#!/usr/bin/env node
'use strict';

// The memory return: how long the clues take, the Drifter's dance, and the
// order of the reward (clues, remembering, dance, thank-you).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const { lengthMs, dancePose } = loadClassicScript(path.join(__dirname, '..', 'js', 'utsuroba-return.js'));

assert.ok(lengthMs(3) > 6000 && lengthMs(3) < 9000, 'three clues can be read, and it does not drag');
assert.ok(lengthMs(0) < 2500, 'no clues: straight to the Drifter');

const seen = new Set();
let flips = 0;
for (let t = 0; t < 10; t += 0.05) {
  const pose = dancePose(t, false, false);
  seen.add(pose.key);
  if (pose.flip) flips += 1;
  assert.ok(Math.abs(pose.lean) < 0.08, 'a rock, not a fall');
}
assert.deepStrictEqual([...seen].sort(), ['sprite2', 'spriteDanceA', 'spriteDanceB', 'spriteReacting'], 'real dance steps, a greeting and a glad face');
assert.ok(flips > 40 && flips < 160, 'the Drifter turns both ways');
assert.strictEqual(dancePose(-0.01, false, false).key, 'spriteDanceA', 'a frame from just before the dance is still a pose');
assert.match(fs.readFileSync(path.join(__dirname, '..', 'js/utsuroba.js'), 'utf8'), /const elapsed = Math\.max\(0, now - state\.celebrateSpinStart\) \/ 1000;/, "and Booha's too");
assert.deepStrictEqual(dancePose(4, true, false), { key: 'spriteReacting', flip: false, lean: 0 }, 'one pose while it settles');
assert.strictEqual(dancePose(3.1, false, true).lean, 0, 'reduced motion: poses only');

const world = read('js/utsuroba.js');
const scene = read('js/utsuroba-conversation.js');
const between = (from, to) => world.slice(world.indexOf(from), world.indexOf(to, world.indexOf(from)));
assert.strictEqual(world.match(/if \(completeMemory\(drifter\.id, quest\.memIdx, quest\)\)/g).length, 2);
assert.strictEqual(world.match(/returnMemory\(drifter, quest, \{ convergenceBeat \}\);/g).length, 2, 'every finished quest is rewarded, after it is saved');
const reward = between('function returnMemory(', 'function closeDrifterPanel()');
assert.match(reward, /UTSUROBA_EPISODES_RESOLVE\?\.\(quest\.episodeId, quest\.readingDifficulty\)/, "the clues are the quest's own level");
assert.match(reward, /UTSUROBA_LEGACY_DIALOGUE\?\.\[drifter\.id\]\?\.restored/, 'the Drifter says what came back');
assert.match(reward, /afterDrifterScene = \(\) => startCelebration\(drifter, options\);/);
assert.match(between('function closeDrifterPanel()', 'function persistQuestPatch'), /afterDrifterScene = null;\s*if \(then\) then\(\);/,
  'however the scene closes, the dance follows once');
assert.match(world, /if \(!state\.celebrating && !drifterPanelOpen\) state\.inputLocked = false;/, 'the world stays locked during the dance');
assert.match(scene, /if \(!view\.calmTaps && d\.mash\.tap\(\)\)/, 'excited tapping is not mashing');
assert.match(world, /releaseUtsurobaImage\(drifterImgs\[drifter\.id\]\.danceA\);\s*releaseUtsurobaImage\(drifterImgs\[drifter\.id\]\.danceB\);/, 'dance art leaves memory');
const page = read('utsuroba.html');
assert.ok(page.indexOf('js/utsuroba-return.js') > 0 && page.indexOf('js/utsuroba-return.js') < page.indexOf('js/utsuroba.js"'));

console.log('Utsuroba memory return tests passed.');
