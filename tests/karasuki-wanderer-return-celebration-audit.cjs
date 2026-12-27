#!/usr/bin/env node
'use strict';

// Pass 20C: returning Wanderers receive a stable welcome-back celebration.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js', 'karasuki.js'), 'utf8');
const meet = fs.readFileSync(path.join(root, 'js', 'karasuki-meet.js'), 'utf8');

const visitFlow = source.slice(source.indexOf('function openWandererPop(w)'), source.indexOf('function openWandererStory('));
assert(visitFlow.length > 0, 'the visit flow must exist');
assert(visitFlow.includes("hello: !!visit && visit.popupKind === 'return'"), 'the first visit in a new week must say hello again');
assert(visitFlow.includes('jpHTML: UtsuFurigana.sentence(comment.jp'), 'his line must use the shared furigana renderer');
assert(meet.includes('Hello again!'), 'the bubble needs the English welcome');
assert(meet.includes('えたね！'), 'the bubble needs the Japanese welcome');
assert(meet.includes('onStory()'), 'a tap on the bubble must open his story');
console.log('Karasuki Wanderer return audit passed: a new week starts with Hello again, in both languages, where he stands.');
