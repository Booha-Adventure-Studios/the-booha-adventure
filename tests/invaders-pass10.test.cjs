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

// UI: SAVE and MUTE share one row (not a 4th stacked full-width row) so
// the already-tight pause menu doesn't get pushed further past short
// landscape viewport heights.
assert.match(engine, /const PAUSE_MUTE_BTN = \{ x: 0, y: 0, w: 0, h: 0 \}/);
const hudFile = fs.readFileSync(path.join(ROOT, 'js/invaders-hud.js'), 'utf8');   // the screens moved here in pass 21
const pauseDraw = hudFile.slice(hudFile.indexOf('function drawPauseOverlay'), hudFile.indexOf('function getStarRating'));
assert.match(pauseDraw, /setBtn\(PAUSE_SAVE_BTN, x, saveY, rowW, low\)/, 'save button must share the row (half width)');
assert.match(pauseDraw, /setBtn\(PAUSE_MUTE_BTN, x \+ rowW \+ 16\*k, saveY, rowW, low\)/, 'mute button must be on the same row as save');
assert.match(pauseDraw, /muted \? "SOUND OFF" : "SOUND ON"/);
assert.match(pauseDraw, /muted \? "サウンド オフ" : "サウンド オン"/);
// Exit must still stack below the shared save/mute row, not a 4th row.
assert.match(pauseDraw, /setBtn\(PAUSE_EXIT_BTN, x, saveY \+ low \+ step,/);

// Both pointerdown paths (canvas + mobileHoldControls) must wire the mute
// hit-test, calling toggleMute() without unpausing/exiting.
const muteHandlers = engine.match(/if \(e\.clientX>=mt\.x&&e\.clientX<=mt\.x\+mt\.w&&e\.clientY>=mt\.y&&e\.clientY<=mt\.y\+mt\.h\) \{\n\s*toggleMute\(\);\n\s*return;\n\s*\}/g);
assert.strictEqual(muteHandlers ? muteHandlers.length : 0, 2, 'mute hit-test must be wired in both the canvas and mobileHoldControls pointerdown handlers');

console.log('Booha Invaders pass 10 checks passed.');
