#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const page = fs.readFileSync(path.join(ROOT, 'adventure-profile.html'), 'utf8');
const source = fs.readFileSync(path.join(ROOT, 'js/karasuki.js'), 'utf8');

assert.match(page, /href="karasuki\.html\?from=profile"/, 'Adventure profile back button should identify a profile return');
assert.match(source, /const firstVisit = !previous\.firstFoundAt/, 'first discovery should be detected before incrementing visits');
assert.match(source, /const popupKind = firstVisit \? 'discovery' : weeklyReturn \? 'return' : 'story';/, 'the first time ever, a new week, or any other time');
assert.match(source, /openWandererStory\(w, !!visit && visit\.popupKind === 'discovery'\)/, 'the first time ever he comes up close');
assert.match(source, /hello: !!visit && visit\.popupKind === 'return'/, 'in a new week he says hello again');
assert.match(source, /window\.KarasukiWoke\.start\(/, 'on arrival the forest shows what woke up since last time');
for (const key of ['karasuki', 'utsuroba', 'muenba', 'grimmerglen', 'booha_bonus', 'happy_house']) {
  assert.ok(source.includes(`sessionStorage.getItem('${key}_return_room')`), `${key}: coming back puts Booha at the door he left by`);
}

console.log('Karasuki arrival tests passed.');
