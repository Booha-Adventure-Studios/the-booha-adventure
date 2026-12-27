#!/usr/bin/env node
'use strict';

// Pass 20H: Wanderer copy stays readable in front of large art, and the
// four-figure Observer card keeps its deliberately slime-green identity.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const card = fs.readFileSync(path.join(root, 'js', 'utsu-card.js'), 'utf8');
const karasuki = fs.readFileSync(path.join(root, 'js', 'karasuki.js'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'verify.sh'), 'utf8');

assert(card.includes('.utsu-celebration-copy{position:relative;z-index:4'), 'celebration copy needs a foreground stacking layer');
assert(card.includes('.utsu-celebration-card.is-copy-overlay .utsu-celebration-copy'), 'overlay styling must be opt-in for the Wanderer cards');
assert(card.includes('background:linear-gradient(180deg,rgba(4,14,11,.92),rgba(4,10,8,.80))'), 'foreground copy needs a readable dark glow surface');
assert(card.includes('width:100%;height:100%;object-fit:contain'), 'all Wanderer portraits must share a constrained contain frame');
assert(card.includes('width:min(340px,74vw);height:min(360px,42vh)'), 'desktop portrait frame must preserve the large shared scale');
assert(card.includes('width:min(230px,60vw,100%);height:min(220px,30vh,30dvh)'), 'mobile portrait frame must remain large but screen-safe');

const visitors = fs.readFileSync(path.join(root, 'js', 'karasuki-visitors.js'), 'utf8');
const observers = visitors.slice(visitors.indexOf('function observer('), visitors.indexOf('function nuppiGift('));
assert(observers.includes("alt: 'The Observers: four"), 'Observer artwork alt text must reflect the four-figure group');
assert(observers.includes("name: 'The Observers'"), 'Observer heading must use the plural group name');
assert(observers.includes('</ruby>たち'), 'Observer Japanese heading must match the plural group');
assert(observers.includes("color: '#a3e635'"), 'the Observers keep their slime-green light');
assert(verify.includes('tests/karasuki-celebration-visual-audit.cjs'), 'verify.sh must run the visual integration audit');

console.log('Karasuki 20H visual audit passed: Wanderer copy overlays the art safely, portrait scale is normalized, and the Observer group uses a spooky slime-green treatment.');
