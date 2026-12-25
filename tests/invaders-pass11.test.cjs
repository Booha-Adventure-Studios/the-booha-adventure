#!/usr/bin/env node
'use strict';

// Pass 11 gave the wave card and the boss banner one shared fade. Pass 19 moved
// both into js/invaders-pop.js, where every message shares one set of rules
// (tests/invaders-pass19.test.cjs plays them). What still belongs to the engine:

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const engine = fs.readFileSync(path.join(ROOT, 'js/invaders-engine.js'), 'utf8');

assert.doesNotMatch(engine, /function (drawWaveBanner|drawMilestone|drawRewardToast|announceEnvelope)\(/, 'no second way to show a message');

// MILESTONE_LIFETIME decides how long the golden light after a boss stays.
assert.match(engine, /const MILESTONE_LIFETIME = 3\.5/);
assert.match(engine, /if \(milestoneAnim\.t > MILESTONE_LIFETIME\) milestoneAnim\.active = false/);

// The card behind Poopika's words.
assert.match(engine, /function drawAnnounceCard\(x, y, w, h, r, fillStyle, strokeStyle, lineWidth\)/);

console.log('Booha Invaders pass 11 checks passed.');
