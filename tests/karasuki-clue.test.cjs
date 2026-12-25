#!/usr/bin/env node
'use strict';

// Voiced memory clues in Karasuki: the shared scene, the wiring to boxes, music
// and the mash rule, and a recording for every clue (also in utsuroba-voice).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const loadClassicScript = require('./helpers/load-classic-script.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const world = read('js/karasuki.js');
const clue = read('js/karasuki-clue.js');
const scene = read('js/utsuroba-conversation.js');
const page = read('karasuki.html');

const order = ['booha-sfx.js', 'utsu-furigana.js', 'core/media-config.js', 'talk-house-rules.js', 'utsuroba-voice-lines.js',
  'utsuroba-voice.js', 'utsuroba-conversation.js', 'karasuki-clue.js', 'karasuki.js'].map(file => page.indexOf(`<script src="js/${file}"></script>`));
assert.ok(order.every((at, i) => at > (i ? order[i - 1] : 0)), 'karasuki.html loads the voice files in order, before the world');

const wiring = world.slice(world.indexOf('function injectOrbPanel()'), world.indexOf('function doCollect(orb)'));
assert.match(wiring, /onTake: doCollect,/, 'taking the clue moves the trail on');
assert.match(wiring, /if \(low\) musicHush\.hush\(\); else musicHush\.lift\(\);/, 'the music steps aside for the voice');
assert.match(wiring, /onQuestEnded\(\) \{\s*invalidateQuestCache\(\);[\s\S]*weeklyOrbs = buildWeeklyOrbs\(\);\s*updateTrailHud\(\);/,
  'a quest ended by mashing takes its box and trail off the map');
assert.match(world, /if \(pageHidden\) \{\s*if \(clue\) clue\.hidden\(\);/, 'no voice from a hidden page');
assert.match(world, /if \(next && clue\) clue\.prepare\(weeklyOrbs, quest\.active\);/, 'the next clue is fetched on the way');
assert.doesNotMatch(world, /orb-panel|finishOrbTypewriter/, 'the old popup is gone');

assert.match(clue, /look: 'memory'/);
assert.match(clue, /const taken = current; close\(\); d\.onTake\(taken\);/, 'the popup is closed before the reward appears');
assert.match(clue, /Voice\.endQuest\(d\.weekly\(data\), drifterId\);\s*d\.writeSave\(data\);/);
assert.match(scene, /\.is-memory\.can-replay \.us-title\{opacity:1;\}/, 'the sentence is alone until it has been said');
assert.match(world, /#rotate-overlay\{[^}]*z-index:10005;/, 'the turn-your-device screen covers the clue');

/* Two boxes: the clue and a false memory. */
const { falseClue, falseVoice } = loadClassicScript(path.join(__dirname, '..', 'js', 'karasuki-clue.js'));
const trails = ['ks', 'nto', 'cg'].map(id => ({ drifterId: id, trail: [0, 1, 2].map(step => ({ text: `${id}${step}` })) }));
for (let pick = 0; pick <= 1; pick += 0.05) {
  const one = falseClue(trails, 'nto', 1, pick, 0);
  assert.ok(['ks1', 'cg1'].includes(one.entry.text), 'somebody else, at the same step');
  assert.notStrictEqual(falseClue(trails, 'nto', 1, pick, 1).from, one.from, 'and somebody new after a wrong one');
}
assert.strictEqual(falseClue([trails[1]], 'nto', 0, 0.5, 0), null, 'one true box when no other story is loaded');
assert.match(clue, /if \(orb\.falseFrom\) \{ refuse\(drifter, look, button\); return; \}/, 'a false clue is never collected');
assert.match(clue, /from: orb\.falseFrom, fx: falseVoice, fresh: true/, 'it is always listened to, through the effect');
assert.match(scene, /if \(result === 'heard' && !line\.fresh\) d\.markHeard/, "and never marks another Drifter's line as heard");
assert.match(world, /onFalse\(\) \{\s*saveDrifterQuest\(\{ falseTaken:[^\n]*\n\s*weeklyOrbs = buildWeeklyOrbs\(\);/, 'a wrong one deals new boxes');
const Voice = loadClassicScript(path.join(__dirname, '..', 'js', 'utsuroba-voice.js'));
const LINES = loadClassicScript(path.join(__dirname, '..', 'js', 'utsuroba-voice-lines.js'));
for (const id of Object.keys(LINES)) assert.ok(Voice.fileFor(LINES, id, "Sorry… this isn't for me."), `${id} can refuse`);
let stopped = 0;
const node = () => ({ connect() {}, disconnect() {}, start() {}, stop() { stopped += 1; }, gain: {}, frequency: {}, delayTime: {} });
const effect = falseVoice({ createGain: node, createBiquadFilter: node, createDelay: node, createOscillator: node });
assert.ok(effect.input && effect.output);
effect.stop();
assert.strictEqual(stopped, 1, 'the waver ends with the voice');

console.log('Karasuki clue tests passed.');
