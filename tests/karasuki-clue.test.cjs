#!/usr/bin/env node
'use strict';

// Voiced memory clues in Karasuki: the shared scene, the wiring to boxes, music
// and the mash rule, and a recording for every clue (also in utsuroba-voice).
const assert = require('assert');
const fs = require('fs');
const path = require('path');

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
assert.match(world, /if \(next && clue\) clue\.prepare\(quest\.active, next\.text\);/, 'the next clue is fetched on the way');
assert.doesNotMatch(world, /orb-panel|finishOrbTypewriter/, 'the old popup is gone');

assert.match(clue, /look: 'memory'/);
assert.match(clue, /const taken = current; close\(\); d\.onTake\(taken\);/, 'the popup is closed before the reward appears');
assert.match(clue, /Voice\.endQuest\(d\.weekly\(data\), drifterId\);\s*d\.writeSave\(data\);/);
assert.match(scene, /\.is-memory\.can-replay \.us-title\{opacity:1;\}/, 'the sentence is alone until it has been said');
assert.match(world, /#rotate-overlay\{[^}]*z-index:10005;/, 'the turn-your-device screen covers the clue');

console.log('Karasuki clue tests passed.');
