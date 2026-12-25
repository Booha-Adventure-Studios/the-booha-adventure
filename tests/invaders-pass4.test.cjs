#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const engine = fs.readFileSync(path.join(ROOT, 'js/invaders-engine.js'), 'utf8');

// Pass 18: all music is made in code, so nothing has to load or be retried.
// A tap or coming back to the page only wakes the sound.
assert.doesNotMatch(engine, /new Audio\(/);
assert.match(engine, /retryAudioFromGesture = \(\) => \{[\s\S]{0,80}ensureAudio\(\);/);

const banner = engine.slice(engine.indexOf('function drawWaveBanner'), engine.indexOf('function drawBossCinematic'));
assert.doesNotMatch(banner, /Legacy full-screen card/);
assert.doesNotMatch(banner, /createLinearGradient/);
assert.match(banner, /BOSS INCOMING/);

const boot = engine.slice(engine.indexOf('function startInvadersRun'), engine.indexOf('const retryAudioFromGesture'));
// Pass 13: losing shows the score screen, so a run no longer warms up the video.
assert.doesNotMatch(boot, /endVideoEl/);
assert.match(boot, /startWave\(1\)/);
assert.match(boot, /restoreInvadersCheckpoint\(\)/);

const end = engine.slice(engine.indexOf('function endRun'), engine.indexOf('function tick'));
assert.match(end, /finishInvadersRun\(thisRun\.won\);\n\s*gameOver = /);

console.log('Booha Invaders pass 4 checks passed.');
