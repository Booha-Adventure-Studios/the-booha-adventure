#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const engine = fs.readFileSync(path.join(ROOT, 'js/invaders-engine.js'), 'utf8');

const sound = fs.readFileSync(path.join(ROOT, 'js/invaders-sound.js'), 'utf8');

// Candy pickups use the shared Web Audio context with a bounded number of
// voices and a distinct effect for each candy (including sugar rush).
assert.match(engine, /playSfx\(c\.type === "pink" && player\.boost === 2 \? "sugar" : c\.type\)/);
for (const type of ['pink', 'blue', 'star', 'gold', 'green', 'giant', 'sugar']) {
  assert.match(sound, new RegExp(`\\b${type}\\(`), `missing pickup sound: ${type}`);
}
assert.match(sound, /window\.BoohaSFX\?\.context\?\.\(\)/);
assert.match(sound, /voicesNow >= SOUND_CONFIG\.maxVoices/);
assert.match(sound, /source\.onended = \(\) => \{ voicesNow = Math\.max\(0, voicesNow - 1\)/);
assert.doesNotMatch(engine + sound, /candySfxPool|new Audio\(|cloneNode\(/);

console.log('Booha Invaders pass 8 checks passed.');
