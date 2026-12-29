#!/usr/bin/env node
'use strict';
// Booha Invaders saves by itself. Pass 9's SAVE buttons and the save panel are gone
// (arcade menus, last pass); the adventure's save panel lives on the profile page.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const page = read('booha_invaders.html'), engine = read('js/invaders-engine.js'), css = read('theme/invaders.css');

assert.doesNotMatch(page + css + engine + read('js/invaders-hud.js') + read('js/invaders-menu.js'), /BoohaSaveMenu|save-ui\.css|save-menu\.js|booha-z-panel|セーブ/);
assert.match(engine, /saveInvadersCheckpoint\(/, 'the engine still keeps the run');
assert.doesNotMatch(read('adventure-profile.html'), /save-menu/, 'the app saves on its own: no save disk');
assert.match(read('adventure-profile.html'), /id="btn-show-code"[\s\S]*id="btn-export"/, 'the Memory Code and the backup file stay in the profile');

console.log('Booha Invaders pass 9 checks passed.');
