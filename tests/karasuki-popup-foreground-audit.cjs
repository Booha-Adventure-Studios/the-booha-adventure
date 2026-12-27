#!/usr/bin/env node
'use strict';

// Pass 20I: Wanderer celebrations have one clear action in the foreground,
// while Nuppi gets a distinct black-and-pink character treatment.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const card = fs.readFileSync(path.join(root, 'js', 'utsu-card.js'), 'utf8');
const karasuki = fs.readFileSync(path.join(root, 'js', 'karasuki.js'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'verify.sh'), 'utf8');

assert(!card.includes('utsu-celebration-close'), 'Wanderer celebration cards must not render a competing X control');
assert(/utsu-celebration-copy"><h2[\s\S]*utsu-celebration-action/.test(card), 'the celebration action must live inside the foreground copy layer');
assert(card.includes('card.classList.toggle(\'is-copy-overlay\', opts.copyOverlay === true)'), 'celebration cards must be able to opt into the foreground layer');
assert(card.includes('action.onclick = dismiss'), 'the primary celebration action must remain the dismissal path');

const visitors = fs.readFileSync(path.join(root, 'js', 'karasuki-visitors.js'), 'utf8');
const nuppi = visitors.slice(visitors.indexOf('function nuppi('), visitors.indexOf('function visitor('));
assert(nuppi.includes("color: '#ff77c8'"), 'Nuppi keeps her pink light, in the dark, without a box');
assert(nuppi.includes("tag: 'Nuppi says"), 'Nuppi speaks as a character, not a generic log');
assert(nuppi.includes('ヌーピーからの ひとこと'), 'Nuppi keeps her Japanese identity label');
assert(nuppi.includes('nuppi-2.webp'), 'Nuppi comes up close in her second pose');
assert(/function openNuppiPop\(\)[\s\S]{0,700}VISITORS\.nuppi\(/.test(karasuki), 'tapping Nuppi opens it');
assert(verify.includes('tests/karasuki-popup-foreground-audit.cjs'), 'verify.sh must run the foreground/Nuppi audit');

console.log('Karasuki 20I popup audit passed: Wanderer actions stay in front without an X control, and Nuppi speaks up close in her pink light.');
