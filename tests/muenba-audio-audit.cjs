#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js', 'muenba.js'), 'utf8');
const page = fs.readFileSync(path.join(root, 'muenba.html'), 'utf8');
const music = fs.readFileSync(path.join(root, 'js', 'muenba-music.js'), 'utf8');

// The mp3 players are gone: the band and the rhythm hits are made in js/muenba-music.js
// (tests/muenba-music.test.cjs plays them). Only the six screams are recordings.
for (const filename of ['Muenba_BGM.mp3', 'rhythm.mp3', 'get.mp3', 'miss.mp3', 'muenba_dance.mp3']) {
  assert(!fs.existsSync(path.join(root, 'assets', 'img', 'muenba', filename)), `${filename} is no longer used`);
  assert(!source.includes(filename) && !music.includes(filename), `nothing may ask for ${filename}`);
}
assert(!/new Audio\(/.test(source), 'Muenba must not open audio elements of its own');
assert(source.includes('const MUSIC = window.MuenbaMusic ||'), 'Muenba must still open if the music file does not load');
assert(source.includes("if (result === 'miss') MUSIC.miss();\n    else MUSIC.hit(captureSession?.rhythm?.combo);"), 'hits climb with the combo');
assert(source.includes('MUSIC.dance(true);') && source.includes('MUSIC.dance(false);'), 'the party starts and stops');
assert(source.includes('MUSIC.park();'), 'leaving Muenba must put the music away');
assert(source.includes('window.AudioContext || window.webkitAudioContext'), 'reading cues must support Web Audio where available');
assert(source.includes('function getCaseAudioContext()'), 'reading audio context must be initialized lazily');
assert(source.includes('if (!caseAudioContext || (shared && shared !== caseAudioContext))'), 'reading audio context is kept, and replaced only when the shared one is');
assert(source.includes('function playCaseWordCue(isKeyword = false)'), 'word sweep must have a dedicated reading cue');
assert(source.includes('function playCaseUnlockCue()'), 'opening CHECK must have a dedicated unlock cue');
assert(source.includes('function playCaseSolvedCue()'), 'solved cases must have a dedicated success cue');
assert(source.includes('return !REDUCED_MOTION;'), 'reading cues must respect reduced-motion preference');
assert(source.includes('playCaseWordCue(caseSweepWordIsKeyword(current.textContent, keywords))'), 'word cues must fire as each sweep word is revealed');
assert(source.includes('playCaseUnlockCue();'), 'unlock cue must fire when the comprehension check opens');
assert(source.includes('playCaseSolvedCue();'), 'solved cards must trigger the success cue');
assert(source.includes('window.UtsuSfx && window.UtsuSfx.startDangerScreamSamples'), 'danger screams must use the shared authored sample scheduler');
assert(source.includes('window.UtsuSfx && window.UtsuSfx.stopDangerScreamSamples'), 'danger screams must stop through the shared authored sample scheduler');
assert(page.includes('<script src="js/booha-sfx.js"></script>'), 'Muenba must load the shared tap-unlock audio engine');
assert(source.includes('function getMuenbaAudioContext()'), 'rhythm audio must have a context that is not tied to reduced motion');
assert(source.includes("if (st !== 'running' && st !== 'closed'"), "iPad 'interrupted' state must also be resumed");

console.log('Muenba audio audit passed: no mp3 music, a band and hits made in code, authored danger audio, and 18F reading cues.');
