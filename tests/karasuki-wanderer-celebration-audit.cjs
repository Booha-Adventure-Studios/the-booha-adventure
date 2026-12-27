#!/usr/bin/env node
'use strict';

// Pass 20B: first-visit Wanderer discovery uses the stable celebration card.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js', 'karasuki.js'), 'utf8');
const meet = fs.readFileSync(path.join(root, 'js', 'karasuki-meet.js'), 'utf8');

const meeting = source.slice(source.indexOf('function openWandererStory('), source.indexOf('function closeWandererPop()'));
assert(meeting.length > 0, 'the meeting must exist');
assert(meeting.includes('MEET.open('), 'a first discovery opens the meeting (js/karasuki-meet.js), not a card on top of a card');
assert(meeting.includes('WANDERER_FURIGANA[w.name]'), 'the meeting must reuse the authored Wanderer furigana map');
assert(meeting.includes("setWandererProtection(w, 'popup', true)"), 'his pictures stay in memory while he is up close');
assert(meet.includes('New Wanderer found!'), 'a first discovery must say so');
assert(meet.includes('aria-labelledby'), 'the meeting must be announced by his name');
console.log('Karasuki Wanderer discovery audit passed: one meeting with his picture, name and furigana.');
