#!/usr/bin/env node
'use strict';

// Liar Machine pass 5 (Dec 2026): carnival hand-off (one PASS IT! screen
// with the time or hits to beat), results with confetti and the Machine
// either wrecked ("NO FAIR!!") or gloating when nobody beat it, and the
// stained-glass iris between screens (as in Mister Happy's Snap).
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'liar_machine.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'js', 'liar-machine.js'), 'utf8');
const fn = (name) => { const i = js.indexOf(`function ${name}(`); assert(i >= 0, name); return js.slice(i, js.indexOf('\n}\n', i) + 2); };

// Hand-off.
const pass = html.slice(html.indexOf('<div id="screen-pass"'), html.indexOf('<!-- GAME -->'));
assert(pass.includes('room-bg') && pass.includes('PASS IT!') && pass.includes('ともだちに わたしてね'), 'carnival PASS IT!');
assert(pass.includes('lm-pass-arrow') && pass.includes('id="pass-target-sub"'), 'arrow and ghost line');
assert(/class="candy c-pink" id="pass-ready"/.test(pass), 'candy READY button');
assert(/btn\.disabled = true;[\s\S]*900/.test(fn('showPass')), 'leftover taps ignored for a moment');

// Results.
const res = html.slice(html.indexOf('<div id="screen-result"'), html.indexOf('<!-- RECORDS MODAL -->'));
assert(res.includes('id="confetti"') && res.includes('id="result-machine"') && res.includes('id="result-bubble"'), 'confetti, Machine, bubble');
assert(res.includes('REMATCH') && res.includes('startDuel()'), 'REMATCH');
assert(!res.includes('—') && !/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(res), 'no em dashes or emoji');
const show = fn('showResult');
assert(/const machineWon = \(STATE\.vsCpu && winner === 'p2'\) \|\| \(!p1\.wrecked && !p2\.wrecked\)/.test(show), 'who the Machine beat');
assert(show.includes('NO FAIR!!') && show.includes('ずるい') && show.includes('I WIN!') && show.includes('NOBODY BEAT ME!'), 'the Machine moans or gloats');
assert(show.includes("'wrecked'") && show.includes("'gloating'"), 'wrecked lean or gloating bounce');
assert(/confetti/.test(show), 'confetti in the winner\'s colour');

// Iris.
assert(/<div id="iris" aria-hidden="true"><\/div>/.test(html), 'iris starts open in markup');
assert(/#iris\.close \{[^}]*circle\(75%/.test(html) && /-webkit-clip-path/.test(html) && /repeating-conic-gradient/.test(html), 'stained-glass iris');
const s = fn('showScreen');
assert(s.includes('reducedMotion()') && s.includes("swapScreen(id); return;") && s.includes("sfx('whoosh')"), 'iris with whoosh; instant for reduced motion');
assert(!/sfx\('whoosh'\)/.test(fn('showPass')), 'no double whoosh on the hand-off');

console.log('Liar results test passed: carnival hand-off, results with a wrecked or gloating Machine, iris transitions.');
