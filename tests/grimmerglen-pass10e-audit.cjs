#!/usr/bin/env node
'use strict';

// Pass 10E: memory clues stay private until the weekly quest is accepted,
// and found objects brighten.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const profile = fs.readFileSync(path.join(root, 'grimmerglen-profile.html'), 'utf8');
const runtime = fs.readFileSync(path.join(root, 'js', 'grimmerglen.js'), 'utf8');
const saveFile = fs.readFileSync(path.join(root, 'js', 'core', 'save-file.js'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'verify.sh'), 'utf8');

assert.match(profile, /memoryQuestAccepted/, 'profile must read weekly quest acceptance');
assert.match(profile, /memory-locked-state/, 'profile must show a locked state before quest acceptance');
assert.match(profile, /data-found="\$\{weeklyFound > 0\}"/, 'profile must mark each memory art by weekly found state');
assert.match(profile, /memory-card\[data-found="false"\] \.memory-art/, 'unfound memory art must be dimmed');
assert.match(profile, /memory-card\[data-found="true"\] \.memory-art/, 'found memory art must be restored');

assert.match(saveFile, /memoryQuestAccepted: false/, 'weekly schema must default the quest acceptance flag to false');
assert.match(runtime, /world\.memoryQuestAccepted === undefined/, 'runtime schema must normalize the quest acceptance flag');
assert.match(runtime, /writeGrimmerglenWeekly\(\{ memoryQuestAccepted: true \}\)/, 'accepting Marietta\'s quest must persist weekly visibility');

assert.match(verify, /tests\/grimmerglen-pass10e-audit\.cjs/, 'verify.sh must run the Pass 10E audit');

console.log('Grimmerglen Pass 10E audit passed: quest-gated memories and found-state dimming are wired.');
