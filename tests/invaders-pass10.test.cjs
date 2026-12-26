#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const engine = fs.readFileSync(path.join(ROOT, 'js/invaders-engine.js'), 'utf8');

// A persisted, per-game mute preference (mirrors Booha Destruction's
// per-game localStorage key, not a shared/global one).
assert.match(engine, /const INVADERS_MUTE_KEY = "booha_invaders_muted"/);
assert.match(engine, /let muted = false/);
assert.match(engine, /function readMutePreference\(\)/);
assert.match(engine, /readMutePreference\(\);/);

const toggleFn = (() => {
  const from = engine.indexOf('function toggleMute()');
  assert.notStrictEqual(from, -1, 'missing toggleMute()');
  const to = engine.indexOf('\n}', from);
  return engine.slice(from, to);
})();
assert.match(toggleFn, /localStorage\?\.setItem\(INVADERS_MUTE_KEY/, 'toggleMute must persist the preference');
assert.match(toggleFn, /if \(!muted\) ensureAudio\(\)/);
assert.match(toggleFn, /audioOut\.gain\.value = muted \? 0 : SOUND_CONFIG\.master/, 'mute silences active effects and music through their common output');
const sound = fs.readFileSync(path.join(ROOT, 'js/invaders-sound.js'), 'utf8');
const march = fs.readFileSync(path.join(ROOT, 'js/invaders-march.js'), 'utf8');
assert.match(sound, /audioOut\.gain\.value = muted \? 0 : SOUND_CONFIG\.master/, 'initial audio respects persisted mute');
assert.match(sound, /function playSfx\([^)]*\) \{\s*if \(muted \|\| !SFX\[kind\]\) return;/);
assert.match(march, /function marchAllowed\(\) \{\s*return started && !paused && !muted/);

// The two sound buttons: tests/arcade-menus-finish.test.cjs.

console.log('Booha Invaders pass 10 checks passed.');
